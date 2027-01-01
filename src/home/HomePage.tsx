import { Link } from 'react-router-dom';
import { OPTIONS, RATIOS, type ImageType, type RatioId } from '../../supabase/functions/_shared/prompt-core/index.ts';
import { renderDemoSvg } from '../../supabase/functions/_shared/provider.ts';
import { Logo } from '../components/Logo';
import { useI18n } from '../i18n/I18nProvider';
import './home.css';

interface GalleryEntry {
  imageType: ImageType;
  ratio: RatioId;
  slug: string;
}

const GALLERY_ENTRIES: readonly GalleryEntry[] = [
  { imageType: 'marketing_poster', ratio: '4:5', slug: 'poster' },
  { imageType: 'social_cover', ratio: '16:9', slug: 'cover' },
  { imageType: 'product_showcase', ratio: '1:1', slug: 'product' },
  { imageType: 'concept_illustration', ratio: '3:4', slug: 'concept' },
];

function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const ART = {
  hero: toDataUri(renderDemoSvg({ imageType: 'wallpaper_background', ratio: '4:5' })),
  gallery: GALLERY_ENTRIES.map((entry) => ({
    ...entry,
    ...RATIOS[entry.ratio],
    src: toDataUri(renderDemoSvg({ imageType: entry.imageType, ratio: entry.ratio })),
  })),
} as const;

function optionLabel(imageType: ImageType, locale: 'zh' | 'en'): string {
  return OPTIONS.imageType.find((item) => item.id === imageType)?.[locale] ?? imageType;
}

function scrollToHowItWorks() {
  const target = document.getElementById('how-it-works');
  if (!target) return;

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
}

export function HomePage() {
  const { t, locale, setLocale } = useI18n();

  return (
    <div className="home-page">
      <main id="main-content">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-hero__copy">
            <p className="home-eyebrow">
              <span className="home-eyebrow__spark" aria-hidden="true" />
              {t('home.eyebrow')}
            </p>
            <h1 id="home-title" className="home-title">
              {t('home.title')}
            </h1>
            <p className="home-lede">{t('home.subtitle')}</p>
            <div className="home-actions">
              <Link className="home-cta" to="/studio">
                {t('home.primaryCta')}
                <span className="home-cta__arrow" aria-hidden="true">↗</span>
              </Link>
              <button className="home-secondary-link" type="button" onClick={scrollToHowItWorks}>
                {t('home.secondaryCta')}
                <span aria-hidden="true">↓</span>
              </button>
            </div>
            <p className="home-trust-note">
              <span className="home-trust-note__line" aria-hidden="true" />
              {t('home.freeNote')}
            </p>
          </div>

          <figure className="home-hero-art">
            <img
              className="home-hero-art__image"
              src={ART.hero}
              alt={t('home.heroAlt')}
              width="1024"
              height="1280"
              decoding="async"
            />
            <figcaption className="home-hero-art__caption">
              <span className="home-art-badge">
                {t('home.demoLabel')} · {t('common.demoAsset')}
              </span>
              <span className="home-art-tag">✦ {t('home.floatingTags')}</span>
            </figcaption>
          </figure>
        </section>

        <section id="how-it-works" className="home-steps" aria-labelledby="home-steps-title">
          <div className="home-section-heading">
            <h2 id="home-steps-title">{t('home.stepsTitle')}</h2>
            <p>{t('home.stepsSubtitle')}</p>
          </div>
          <ol className="home-steps__list">
            <li className="home-step">
              <span className="home-step__line" aria-hidden="true" />
              <span className="home-step__number">01</span>
              <h3>{t('home.step1Title')}</h3>
              <p>{t('home.step1Desc')}</p>
            </li>
            <li className="home-step">
              <span className="home-step__line" aria-hidden="true" />
              <span className="home-step__number">02</span>
              <h3>{t('home.step2Title')}</h3>
              <p>{t('home.step2Desc')}</p>
            </li>
            <li className="home-step">
              <span className="home-step__line" aria-hidden="true" />
              <span className="home-step__number">03</span>
              <h3>{t('home.step3Title')}</h3>
              <p>{t('home.step3Desc')}</p>
            </li>
          </ol>
        </section>

        <section className="home-gallery" aria-labelledby="home-gallery-title">
          <div className="home-section-heading home-section-heading--gallery">
            <h2 id="home-gallery-title">{t('home.galleryTitle')}</h2>
            <p>{t('home.gallerySubtitle')}</p>
          </div>
          <div className="home-gallery__grid">
            {ART.gallery.map((item) => {
              const label = optionLabel(item.imageType, locale);
              return (
                <article key={item.imageType} className={`home-gallery-card home-gallery-card--${item.slug}`}>
                  <figure>
                    <img
                      src={item.src}
                      alt={t('home.galleryItemAlt', { type: label })}
                      width={item.width}
                      height={item.height}
                      loading="lazy"
                      decoding="async"
                    />
                    <figcaption>
                      <h3>{label}</h3>
                      <span>{t('common.demoAsset')}</span>
                    </figcaption>
                  </figure>
                </article>
              );
            })}
          </div>
        </section>

        <section className="home-closing" aria-labelledby="home-closing-title">
          <span className="home-closing__orb home-closing__orb--one" aria-hidden="true" />
          <span className="home-closing__orb home-closing__orb--two" aria-hidden="true" />
          <div className="home-closing__inner">
            <p className="home-eyebrow">{t('home.closingEyebrow')}</p>
            <h2 id="home-closing-title">{t('home.closingTitle')}</h2>
            <p>{t('home.closingSubtitle')}</p>
            <Link className="home-cta" to="/studio">
              {t('home.primaryCta')}
              <span className="home-cta__arrow" aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <div className="home-footer__inner">
          <div className="home-footer__brand">
            <Logo decorative />
            <p>{t('home.footerTagline')}</p>
          </div>
          <p className="home-footer__rights">{t('home.footerRights')}</p>
          <div className="home-footer__controls">
            <span className="home-demo-pill">
              <span aria-hidden="true">●</span> {t('common.demoMode')}
            </span>
            <button
              className="home-locale-button"
              type="button"
              aria-label={`${locale === 'zh' ? 'EN' : '中'} · ${t('nav.switchLanguage')}`}
              onClick={() => setLocale(locale === 'zh' ? 'en' : 'zh')}
            >
              {locale === 'zh' ? 'EN' : '中'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
