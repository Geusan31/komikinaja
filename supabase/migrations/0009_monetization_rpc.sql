-- ============================================================
-- KomikinAja — Migrasi 0009: RPC monetisasi (atomik & aman)
--
-- Latar belakang:
--   Tabel wallets/transactions/chapter_unlocks/creator_earnings/
--   support_messages sudah RLS aktif, tetapi hanya punya policy
--   SELECT. Akibatnya semua INSERT/UPDATE dari client ditolak
--   diam-diam dan pembelian chapter tidak pernah tercatat, sehingga
--   koin tidak pernah masuk ke kreator.
--
-- Solusi:
--   Semua mutasi saldo dilakukan lewat fungsi SECURITY DEFINER
--   (berjalan sebagai owner, melewati RLS) yang memvalidasi
--   auth.uid(), saldo, dan kepemilikan chapter secara atomik.
--
-- Jalankan di Supabase SQL Editor, atau via `supabase db push`.
-- ============================================================

-- ------------------------------------------------------------
-- Helper: pastikan wallet reader ada (modal demo awal 200 koin).
-- Tidak di-grant ke client; hanya dipakai fungsi definer di bawah.
-- ------------------------------------------------------------
create or replace function public.ensure_reader_wallet(
  p_user_id uuid,
  p_initial integer default 200
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
begin
  select balance_coins into v_balance
  from public.wallets
  where user_id = p_user_id and wallet_type = 'reader';

  if v_balance is null then
    insert into public.wallets (user_id, wallet_type, balance_coins)
    values (p_user_id, 'reader', greatest(coalesce(p_initial, 0), 0))
    on conflict (user_id, wallet_type) do nothing;

    select balance_coins into v_balance
    from public.wallets
    where user_id = p_user_id and wallet_type = 'reader';
  end if;

  return coalesce(v_balance, 0);
end;
$$;

revoke all on function public.ensure_reader_wallet(uuid, integer) from public;

-- ------------------------------------------------------------
-- 1. Buka chapter premium dengan koin.
--    Idempoten: kalau sudah pernah dibuka, tidak menagih lagi.
--    Author komik selalu gratis (tidak ditagih).
-- ------------------------------------------------------------
create or replace function public.unlock_chapter(p_chapter_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_chapter record;
  v_balance integer;
  v_new_balance integer;
  v_price integer;
  v_tx_id uuid := gen_random_uuid();
  v_unlock_id uuid;
  v_creator_net integer;
  v_platform integer;
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'error', 'Silakan masuk terlebih dahulu');
  end if;

  select ch.id, ch.comic_id, ch.is_premium, ch.price_coins,
         c.author_id, c.title as comic_title
    into v_chapter
  from public.chapters ch
  join public.comics c on c.id = ch.comic_id
  where ch.id::text = p_chapter_id;

  if not found then
    return jsonb_build_object('success', false, 'error', 'Chapter tidak ditemukan');
  end if;

  -- Author membaca karya sendiri secara gratis.
  if v_chapter.author_id = v_uid then
    return jsonb_build_object(
      'success', true,
      'newBalance', public.ensure_reader_wallet(v_uid),
      'owner', true
    );
  end if;

  -- Chapter gratis: tidak perlu transaksi.
  if not v_chapter.is_premium then
    return jsonb_build_object(
      'success', true,
      'newBalance', public.ensure_reader_wallet(v_uid)
    );
  end if;

  -- Sudah pernah dibuka? Jangan tagih dua kali.
  select id into v_unlock_id
  from public.chapter_unlocks
  where user_id = v_uid and chapter_id = p_chapter_id;

  if v_unlock_id is not null then
    select balance_coins into v_balance
    from public.wallets
    where user_id = v_uid and wallet_type = 'reader';

    return jsonb_build_object(
      'success', true,
      'newBalance', coalesce(v_balance, 0)
    );
  end if;

  v_price := greatest(coalesce(v_chapter.price_coins, 0), 0);

  -- Kunci baris wallet agar saldo tidak balapan.
  v_balance := public.ensure_reader_wallet(v_uid);

  select balance_coins into v_balance
  from public.wallets
  where user_id = v_uid and wallet_type = 'reader'
  for update;

  if v_balance < v_price then
    return jsonb_build_object(
      'success', false,
      'newBalance', v_balance,
      'error', format(
        'Saldo koin tidak mencukupi (Butuh %s koin, saldo kamu %s koin).',
        v_price, v_balance
      )
    );
  end if;

  v_new_balance := v_balance - v_price;

  update public.wallets
  set balance_coins = v_new_balance, updated_at = now()
  where user_id = v_uid and wallet_type = 'reader';

  -- coin_amount wajib > 0; chapter premium berharga 0 cukup dicatat unlock-nya.
  if v_price > 0 then
    insert into public.transactions (
      id, transaction_type, status, actor_user_id, recipient_user_id,
      comic_id, chapter_id, coin_amount, is_demo
    ) values (
      v_tx_id, 'chapter_purchase', 'succeeded', v_uid, v_chapter.author_id,
      v_chapter.comic_id::text, p_chapter_id, v_price, true
    );

    v_creator_net := floor(v_price * 0.7);
    v_platform := v_price - v_creator_net;

    insert into public.creator_earnings (
      creator_id, transaction_id, gross_coins, platform_fee_coins,
      creator_net_coins, status
    ) values (
      v_chapter.author_id, v_tx_id, v_price, v_platform,
      v_creator_net, 'available'
    );
  end if;

  insert into public.chapter_unlocks (user_id, chapter_id, transaction_id)
  values (v_uid, p_chapter_id, case when v_price > 0 then v_tx_id else null end)
  on conflict (user_id, chapter_id) do nothing;

  return jsonb_build_object('success', true, 'newBalance', v_new_balance);
exception
  when others then
    return jsonb_build_object('success', false, 'error', SQLERRM);
end;
$$;

revoke all on function public.unlock_chapter(text) from public;
grant execute on function public.unlock_chapter(text) to authenticated;

-- ------------------------------------------------------------
-- 2. Top-up koin demo (simulasi, tanpa pembayaran nyata).
--    Paket mengikuti COIN_PACKAGES di client.
-- ------------------------------------------------------------
create or replace function public.top_up_demo(p_package_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_coins integer;
  v_bonus integer := 0;
  v_price_idr integer := 0;
  v_total integer;
  v_new_balance integer;
  v_tx_id uuid := gen_random_uuid();
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'error', 'Silakan masuk terlebih dahulu');
  end if;

  case p_package_id
    when 'demo-pack-starter' then
      v_coins := 100; v_bonus := 0;   v_price_idr := 10000;
    when 'demo-pack-popular' then
      v_coins := 300; v_bonus := 20;  v_price_idr := 28000;
    when 'demo-pack-fan' then
      v_coins := 650; v_bonus := 50;  v_price_idr := 55000;
    when 'demo-pack-sultan' then
      v_coins := 1400; v_bonus := 150; v_price_idr := 110000;
    else
      return jsonb_build_object('success', false, 'error', 'Paket koin tidak dikenal');
  end case;

  v_total := v_coins + v_bonus;

  perform public.ensure_reader_wallet(v_uid);

  select balance_coins into v_new_balance
  from public.wallets
  where user_id = v_uid and wallet_type = 'reader'
  for update;

  v_new_balance := coalesce(v_new_balance, 0) + v_total;

  update public.wallets
  set balance_coins = v_new_balance, updated_at = now()
  where user_id = v_uid and wallet_type = 'reader';

  insert into public.transactions (
    id, transaction_type, status, actor_user_id, coin_amount,
    gross_amount_idr, is_demo, metadata
  ) values (
    v_tx_id, 'top_up', 'succeeded', v_uid, v_total,
    v_price_idr, true,
    jsonb_build_object('packageId', p_package_id, 'bonusCoins', v_bonus)
  );

  return jsonb_build_object('success', true, 'newBalance', v_new_balance);
exception
  when others then
    return jsonb_build_object('success', false, 'error', SQLERRM);
end;
$$;

revoke all on function public.top_up_demo(text) from public;
grant execute on function public.top_up_demo(text) to authenticated;

-- ------------------------------------------------------------
-- 3. Tip / dukungan untuk kreator (bagi hasil 70/30).
-- ------------------------------------------------------------
create or replace function public.send_tip(
  p_creator_id uuid,
  p_comic_id text default null,
  p_comic_title text default null,
  p_coin_amount integer default 0,
  p_message text default null,
  p_is_anonymous boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_balance integer;
  v_new_balance integer;
  v_tx_id uuid := gen_random_uuid();
  v_donor_name text;
  v_donor_avatar text;
  v_creator_net integer;
  v_platform integer;
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'error', 'Silakan masuk terlebih dahulu');
  end if;

  if p_creator_id is null then
    return jsonb_build_object('success', false, 'error', 'Kreator tidak ditemukan');
  end if;

  if v_uid = p_creator_id then
    return jsonb_build_object('success', false, 'error', 'Kreator tidak dapat memberi tip pada diri sendiri.');
  end if;

  if coalesce(p_coin_amount, 0) <= 0 then
    return jsonb_build_object('success', false, 'error', 'Jumlah koin harus lebih dari nol.');
  end if;

  v_balance := public.ensure_reader_wallet(v_uid);

  select balance_coins into v_balance
  from public.wallets
  where user_id = v_uid and wallet_type = 'reader'
  for update;

  if v_balance < p_coin_amount then
    return jsonb_build_object(
      'success', false,
      'newBalance', v_balance,
      'error', format(
        'Saldo koin tidak mencukupi (Butuh %s koin, saldo kamu %s koin).',
        p_coin_amount, v_balance
      )
    );
  end if;

  select username, avatar_url into v_donor_name, v_donor_avatar
  from public.profiles
  where id = v_uid;

  if p_is_anonymous then
    v_donor_name := 'Supporter Baik Hati';
    v_donor_avatar := null;
  end if;

  v_new_balance := v_balance - p_coin_amount;

  update public.wallets
  set balance_coins = v_new_balance, updated_at = now()
  where user_id = v_uid and wallet_type = 'reader';

  insert into public.transactions (
    id, transaction_type, status, actor_user_id, recipient_user_id,
    comic_id, coin_amount, is_demo
  ) values (
    v_tx_id, 'author_tip', 'succeeded', v_uid, p_creator_id,
    p_comic_id, p_coin_amount, true
  );

  insert into public.support_messages (
    transaction_id, donor_user_id, creator_id, comic_id,
    coin_amount, message, is_anonymous
  ) values (
    v_tx_id, v_uid, p_creator_id, p_comic_id,
    p_coin_amount, nullif(trim(coalesce(p_message, '')), ''), coalesce(p_is_anonymous, false)
  );

  v_creator_net := floor(p_coin_amount * 0.7);
  v_platform := p_coin_amount - v_creator_net;

  insert into public.creator_earnings (
    creator_id, transaction_id, gross_coins, platform_fee_coins,
    creator_net_coins, status
  ) values (
    p_creator_id, v_tx_id, p_coin_amount, v_platform,
    v_creator_net, 'available'
  );

  return jsonb_build_object('success', true, 'newBalance', v_new_balance);
exception
  when others then
    return jsonb_build_object('success', false, 'error', SQLERRM);
end;
$$;

revoke all on function public.send_tip(uuid, text, text, integer, text, boolean) from public;
grant execute on function public.send_tip(uuid, text, text, integer, text, boolean) to authenticated;

-- ------------------------------------------------------------
-- 4. Baca saldo & riwayat earning (memanfaatkan policy SELECT).
-- ------------------------------------------------------------
create or replace function public.get_my_coin_balance()
returns integer
language sql
security definer
set search_path = public
as $$
  select coalesce((
    select balance_coins from public.wallets
    where user_id = auth.uid() and wallet_type = 'reader'
  ), 0);
$$;

revoke all on function public.get_my_coin_balance() from public;
grant execute on function public.get_my_coin_balance() to authenticated;
