import { useId } from 'react';
import './logo.css';

interface LogoProps {
  decorative?: boolean;
  className?: string;
}

export function Logo({ decorative = false, className = '' }: LogoProps) {
  const titleId = useId();
  const classes = ['ink-logo', className].filter(Boolean).join(' ');

  return (
    <span className={classes} aria-hidden={decorative || undefined}>
      <svg
        className="ink-logo__aperture"
        viewBox="0 0 40 40"
        fill="none"
        role={decorative ? undefined : 'img'}
        aria-labelledby={decorative ? undefined : titleId}
        aria-hidden={decorative ? true : undefined}
        focusable="false"
      >
        {!decorative && <title id={titleId}>墨光 INKGLOW 光圈标志</title>}
        <path d="M5 16V11Q5 5 11 5H16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M24 5H29Q35 5 35 11V16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M35 24V29Q35 35 29 35H24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M16 35H11Q5 35 5 29V24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="20" cy="20" r="4.2" fill="var(--color-accent)" />
      </svg>
      <span className="ink-logo__wordmark" aria-hidden={decorative || undefined}>
        <span className="ink-logo__zh">墨光</span>
        <span className="ink-logo__en">INKGLOW</span>
      </span>
    </span>
  );
}
