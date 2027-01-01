import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/I18nProvider';
import { useCreditsContext, type UpgradeReason } from './credits-context';

const PLANS = [
  {
    id: 'light',
    name: 'credits.planLightName',
    description: 'credits.planLightDesc',
  },
  {
    id: 'standard',
    name: 'credits.planStandardName',
    description: 'credits.planStandardDesc',
  },
  {
    id: 'pro',
    name: 'credits.planProName',
    description: 'credits.planProDesc',
  },
] as const;

function UpgradeDialogContent({ reason }: { reason: UpgradeReason }) {
  const { t } = useI18n();
  const { balance, closeUpgrade } = useCreditsContext();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const previousOverflowRef = useRef('');

  useEffect(() => {
    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    previousOverflowRef.current = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    titleRef.current?.focus();

    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeUpgrade();
    };
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = previousOverflowRef.current;
      const target = restoreFocusRef.current;
      if (target?.isConnected) target.focus();
    };
  }, [closeUpgrade]);

  const handleOverlayClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) closeUpgrade();
  };

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;

    const focusable = [closeButtonRef.current, backButtonRef.current].filter(
      (element): element is HTMLButtonElement => element !== null,
    );
    if (focusable.length === 0) {
      event.preventDefault();
      titleRef.current?.focus();
      return;
    }

    event.preventDefault();
    const currentIndex = focusable.indexOf(document.activeElement as HTMLButtonElement);
    if (event.shiftKey) {
      const nextIndex = currentIndex <= 0 ? focusable.length - 1 : currentIndex - 1;
      focusable[nextIndex].focus();
    } else {
      const nextIndex =
        currentIndex < 0 || currentIndex === focusable.length - 1 ? 0 : currentIndex + 1;
      focusable[nextIndex].focus();
    }
  };

  const titleKey =
    reason === 'insufficient'
      ? 'credits.upgradeTitleInsufficient'
      : 'credits.upgradeTitleManual';
  const leadKey =
    reason === 'insufficient'
      ? 'credits.upgradeLeadInsufficient'
      : 'credits.upgradeLeadManual';
  const balanceLabel =
    reason === 'insufficient'
      ? t('credits.zeroBalance')
      : balance === null
        ? t('credits.balanceUnavailable')
        : t('credits.currentBalance', { count: balance });

  return (
    <div className="credits-overlay" onClick={handleOverlayClick}>
      <div
        className="credits-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-dialog-title"
        aria-describedby="upgrade-dialog-lead"
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
      >
        <button
          className="credits-dialog-close"
          ref={closeButtonRef}
          type="button"
          aria-label={t('common.close')}
          onClick={closeUpgrade}
        >
          <span aria-hidden="true">×</span>
        </button>

        <div className="credits-dialog-heading">
          <span className="credits-dialog-spark" aria-hidden="true">✦</span>
          <p className="credits-dialog-kicker">{t('credits.plansTitle')}</p>
          <h2 id="upgrade-dialog-title" ref={titleRef} tabIndex={-1}>
            {t(titleKey)}
          </h2>
          <p id="upgrade-dialog-lead" className="credits-dialog-lead">
            {t(leadKey)}
          </p>
        </div>

        <ul className="credits-facts" aria-label={t('credits.plansTitle')}>
          <li className="credits-fact credits-fact-balance">
            <span className="credits-fact-icon" aria-hidden="true">◈</span>
            <span>{balanceLabel}</span>
          </li>
          <li className="credits-fact">
            <span className="credits-fact-dot" aria-hidden="true" />
            <span>{t('credits.perImage')}</span>
          </li>
          <li className="credits-fact">
            <span className="credits-fact-dot" aria-hidden="true" />
            <span>{t('credits.refundPolicy')}</span>
          </li>
        </ul>

        <div className="credits-plans">
          {PLANS.map((plan) => (
            <article
              className={`credits-plan${plan.id === 'standard' ? ' is-featured' : ''}`}
              key={plan.id}
            >
              <div className="credits-plan-mark" aria-hidden="true">
                {plan.id === 'light' ? '◇' : plan.id === 'standard' ? '◆' : '✦'}
              </div>
              <h3>{t(plan.name)}</h3>
              <p>{t(plan.description)}</p>
              <button type="button" disabled>
                {t('credits.comingSoon')}
              </button>
            </article>
          ))}
        </div>

        <div className="credits-dialog-footer">
          <button
            className="credits-dialog-back"
            ref={backButtonRef}
            type="button"
            onClick={closeUpgrade}
          >
            {t('credits.back')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function UpgradeDialog() {
  const { upgradeReason } = useCreditsContext();
  if (!upgradeReason) return null;
  return createPortal(<UpgradeDialogContent reason={upgradeReason} />, document.body);
}
