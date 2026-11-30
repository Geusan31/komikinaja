import { supabase } from './supabase';

/**
 * Service mengikuti/mengikuti berhenti (tabel followers, A2).
 * Relasi bersifat per-author (bukan per-karya).
 */

/** Apakah pengguna yang login sedang mengikuti author ini? */
export const isFollowing = async (authorId: string): Promise<boolean> => {
  if (!supabase) return false;
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return false;

  const { data } = await supabase
    .from('followers')
    .select('id')
    .eq('follower_id', userId)
    .eq('author_id', authorId)
    .maybeSingle();
  return data !== null;
};

/** Ikuti author. */
export const followAuthor = async (authorId: string): Promise<{ error: string | null }> => {
  if (!supabase) return { error: 'Supabase belum dikonfigurasi.' };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login untuk mengikuti author.' };
  if (userId === authorId) return { error: 'Tidak bisa mengikuti diri sendiri.' };

  const { error } = await supabase
    .from('followers')
    .insert({ follower_id: userId, author_id: authorId });
  // code 23505 = sudah mengikuti (unique violation) — anggap sukses.
  if (error && error.code !== '23505') return { error: error.message };
  return { error: null };
};

/** Berhenti mengikuti author. */
export const unfollowAuthor = async (authorId: string): Promise<{ error: string | null }> => {
  if (!supabase) return { error: 'Supabase belum dikonfigurasi.' };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login.' };

  const { error } = await supabase
    .from('followers')
    .delete()
    .eq('follower_id', userId)
    .eq('author_id', authorId);
  if (error) return { error: error.message };
  return { error: null };
};

/** Daftar author yang diikuti pengguna yang login (id + nama). */
export const listFollowing = async (): Promise<{ authorId: string; username: string }[]> => {
  if (!supabase) return [];
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return [];

  const { data: rows, error } = await supabase
    .from('followers')
    .select('author_id')
    .eq('follower_id', userId);
  if (error) return [];
  const ids = Array.from(new Set((rows ?? []).map((r) => r.author_id as string).filter(Boolean)));
  if (ids.length === 0) return [];

  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, username')
    .in('id', ids);
  const nameMap = new Map((profiles ?? []).map((p) => [p.id as string, (p.username as string) ?? 'Kreator']));
  return ids.map((id) => ({ authorId: id, username: nameMap.get(id) ?? 'Kreator' }));
};

/** Jumlah follower seorang author. */
export const followerCount = async (authorId: string): Promise<number> => {
  if (!supabase) return 0;
  const { count } = await supabase
    .from('followers')
    .select('id', { count: 'exact', head: true })
    .eq('author_id', authorId);
  return count ?? 0;
};
