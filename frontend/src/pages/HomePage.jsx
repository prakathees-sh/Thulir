import { useTranslation } from 'react-i18next';
import { ArrowRight, Camera, CheckCircle2, ClipboardCheck } from 'lucide-react';
import Button from '../components/ui/Button.jsx';
import NatureBackground from '../components/backgrounds/NatureBackground.jsx';

const WORKFLOW_STEPS = [
  { number: '01', icon: Camera, title: 'landing.steps.step1Title', description: 'landing.steps.step1Desc' },
  { number: '02', icon: ClipboardCheck, title: 'landing.steps.step2Title', description: 'landing.steps.step2Desc' },
  { number: '03', icon: CheckCircle2, title: 'landing.steps.step3Title', description: 'landing.steps.step3Desc' },
];

function scrollToWorkflow() {
  const workflow = document.getElementById('how-thulir-works');
  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  workflow?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
}

export default function HomePage({ onSelectNav }) {
  const { t } = useTranslation();

  return (
    <div className="landing-page">
      <section className="landing-hero" aria-labelledby="landing-title">
        <NatureBackground variant="cinematic" />
        <div className="landing-hero-inner">
          <div className="landing-copy">
            <p className="landing-eyebrow"><span aria-hidden="true" />{t('landing.badge')}</p>
            <h1 id="landing-title" className="landing-title">
              <span className="landing-title-line landing-reveal landing-reveal-one">{t('landing.headlineFirst')}</span>
              <span className="landing-title-line landing-title-accent landing-reveal landing-reveal-two">{t('landing.headlineSecond')}</span>
            </h1>
            <p className="landing-description landing-reveal landing-reveal-three">{t('landing.subheadline')}</p>
            <div className="landing-actions landing-reveal landing-reveal-four">
              <Button variant="primary" size="lg" onClick={() => onSelectNav('report')} className="landing-primary">
                {t('landing.reportWaste')}<ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button variant="glass" size="lg" onClick={() => onSelectNav('companion')}>
                {t('landing.cleanGrow', 'Clean & Grow')}<ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <button type="button" className="landing-map-link" onClick={scrollToWorkflow}>
                {t('landing.exploreThulir')}<span aria-hidden="true">↓</span>
              </button>
            </div>
          </div>
          <div className="landing-side-note" aria-hidden="true">
            <span className="landing-side-rule" />
            <span>{t('landing.treeCaption')}</span>
          </div>
          <a className="landing-scroll-cue" href="#how-thulir-works" onClick={(event) => { event.preventDefault(); scrollToWorkflow(); }} aria-label={t('landing.exploreThulir')}>
            <span aria-hidden="true" />
          </a>
        </div>
      </section>

      <section id="how-thulir-works" className="landing-workflow" aria-labelledby="workflow-title">
        <div className="landing-workflow-inner">
          <header className="landing-workflow-heading">
            <p className="landing-section-kicker">{t('landing.badge')}</p>
            <h2 id="workflow-title">{t('landing.steps.title')}</h2>
            <p>{t('landing.steps.subtitle')}</p>
          </header>
          <ol className="landing-steps">
            {WORKFLOW_STEPS.map(({ number, icon: Icon, title, description }, index) => (
              <li key={number} className="landing-step">
                <div className="landing-step-topline">
                  <span className="landing-step-number">{number}</span>
                  {index < WORKFLOW_STEPS.length - 1 && <span className="landing-step-connector" aria-hidden="true" />}
                </div>
                <span className="landing-step-icon"><Icon aria-hidden="true" /></span>
                <h3>{t(title)}</h3>
                <p>{t(description)}</p>
              </li>
            ))}
          </ol>
          <div className="landing-workflow-cta">
            <p>{t('landing.ctaSubtitle')}</p>
            <Button variant="primary" onClick={() => onSelectNav('report')}>
              {t('landing.reportWaste')}<ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
