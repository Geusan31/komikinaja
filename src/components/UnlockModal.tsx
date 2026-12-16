import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Coins, Unlock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getCoinBalance, unlockChapter } from '../services/wallet';
import type { CreatorChapter } from '../services/creatorComics';

/**
 * Modal konfirmasi pembelian chapter premium.
 *
 * Dipakai bersama oleh halaman detail komik dan mode baca agar alurnya
 * konsisten: pembaca melihat harga & saldo, lalu konfirmasi sebelum koin
 * dipotong. Guest diarahkan login, saldo kurang diarahkan ke dompet.
 */
interface UnlockModalProps {
  chapter: CreatorChapter;
  comicId: string;
  comicTitle: string;
  creatorId?: string;
  onClose: () => void;
  onUnlocked: () => void;
}

export const UnlockModal: React.FC<UnlockModalProps> = ({
  chapter,
  comicId,
  comicTitle,
  creatorId,
  onClose,
  onUnlocked,
}) => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const unlockTimer = useRef<number | null>(null);

  const price = chapter.priceCoins ?? 0;
  const insufficient = balance !== null && balance < price;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getCoinBalance(user.id).then((b) => {
      if (!cancelled) setBalance(b);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(
    () => () => {
      if (unlockTimer.current !== null) window.clearTimeout(unlockTimer.current);
    },
    [],
  );

  const handleLogin = () => {
    const next = `${window.location.pathname}${window.location.search}`;
    navigate(`/login?next=${encodeURIComponent(next)}`);
  };

  const handleUnlock = async () => {
    if (!user) {
      handleLogin();
      return;
    }
    setLoading(true);
    setError('');
    const result = await unlockChapter(
      user.id,
      comicId,
      comicTitle,
      chapter.id,
      chapter.number,
      price,
      creatorId,
    );
    setLoading(false);
    if (result.success) {
      setSuccess(true);
      unlockTimer.current = window.setTimeout(() => onUnlocked(), 700);
    } else {
      setError(result.error || 'Gagal membuka chapter.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-modal-title"
    >
      <div className="bg-background rounded-xl border border-primary/20 p-6 w-full max-w-sm shadow-xl flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 id="unlock-modal-title" className="font-heading font-bold text-primary text-base">
            {t('detail.unlockConfirmTitle')}
          </h2>
          <button
            onClick={onClose}
            className="text-ink-muted hover:text-ink cursor-pointer min-w-10 min-h-10 flex items-center justify-center rounded-lg"
            aria-label={t('detail.cancel')}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {success ? (
          <div className="flex flex-col items-center gap-3 text-center py-4">
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Unlock size={24} className="text-primary" aria-hidden="true" />
            </div>
            <p className="font-heading font-bold text-primary text-base">{t('read.unlockSuccess')}</p>
          </div>
        ) : (
          <>
            <p className="text-sm text-ink leading-relaxed">
              {t('detail.unlockConfirmDesc', {
                chapter: chapter.number,
                coins: price,
              })}
            </p>

            <div className="bg-surface border border-primary/15 rounded-lg p-3 flex items-center justify-between gap-2">
              <span className="text-xs text-ink-muted flex items-center gap-1.5">
                <Coins size={13} aria-hidden="true" /> {t('read.priceLabel')}
              </span>
              <span className="font-heading font-bold text-ink">{price} {t('common.coinUnit')}</span>
            </div>

            {user && balance !== null && (
              <div className="flex items-center justify-between text-xs text-ink-muted px-1">
                <span>{t('read.balanceLabel')}</span>
                <span
                  className={`font-bold flex items-center gap-1 ${insufficient ? 'text-red-500' : 'text-ink'}`}
                >
                  <Coins size={13} aria-hidden="true" /> {balance} Koin
                </span>
              </div>
            )}

            {!user && (
              <p className="text-xs text-ink-muted bg-surface border border-[var(--color-line)] rounded-lg p-3">
                {t('read.loginToUnlockHint')}
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="text-red-500 text-xs bg-red-500/10 rounded-md p-2.5 border border-red-500/30 font-medium"
              >
                {error}
                {insufficient && <span className="block mt-1">{t('read.insufficientCoins')}</span>}
              </p>
            )}

            <div className="flex gap-3 pt-1">
              <button
                onClick={onClose}
                className="flex-1 py-2.5 border border-primary/30 text-primary font-semibold rounded-md text-xs hover:bg-primary/5 transition-colors cursor-pointer"
              >
                {t('detail.cancel')}
              </button>
              {!user ? (
                <button
                  onClick={handleLogin}
                  className="flex-1 py-2.5 bg-primary text-white font-semibold rounded-md text-xs hover:bg-primary-hover transition-colors cursor-pointer"
                >
                  {t('read.loginToUnlock')}
                </button>
              ) : insufficient ? (
                <button
                  onClick={() => navigate('/wallet')}
                  className="flex-1 py-2.5 bg-primary text-white font-semibold rounded-md text-xs hover:bg-primary-hover transition-colors cursor-pointer"
                >
                  {t('detail.goToWallet')}
                </button>
              ) : (
                <button
                  onClick={handleUnlock}
                  disabled={loading || balance === null}
                  className="flex-1 py-2.5 bg-primary text-white font-semibold rounded-md text-xs disabled:opacity-50 hover:bg-primary-hover transition-colors cursor-pointer"
                >
                  {loading ? t('common.loading') : t('detail.confirmUnlock', { coins: price })}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
