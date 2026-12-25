import { useTranslation } from 'react-i18next';
import { Cpu, FileText, Layers3, Leaf, Recycle, ShieldAlert } from 'lucide-react';
import { FACILITY_MAP_CATEGORIES, FACILITY_NEUTRAL_COLOR } from '../../config/facilityCategories.js';

const ICONS = { organic: Leaf, paper: FileText, plastic: Recycle, hazardous: ShieldAlert, electronic: Cpu };

export default function WasteCategoryLegend({ className = '' }) {
  const { t } = useTranslation();
  return (
    <details className={`rounded-card border border-border-subtle bg-surface/95 text-charcoal-800 shadow-card backdrop-blur-sm ${className}`}>
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
        <MapLegendMark color={FACILITY_NEUTRAL_COLOR} />
        {t('facilities.mapLegend', 'Map legend')}
      </summary>
      <ul className="grid gap-2 border-t border-border-subtle px-3 py-3 text-xs sm:grid-cols-2">
        {FACILITY_MAP_CATEGORIES.map((category) => {
          const Icon = ICONS[category.icon];
          return <li key={category.value} className="flex min-w-0 items-center gap-2"><MapLegendMark color={category.color} /><Icon className="h-4 w-4 shrink-0" aria-hidden="true"/><span className="break-words">{t(category.labelKey, category.value)}</span></li>;
        })}
        <li className="flex min-w-0 items-center gap-2"><MapLegendMark color={FACILITY_NEUTRAL_COLOR}/><Layers3 className="h-4 w-4 shrink-0" aria-hidden="true"/><span>{t('facilities.multipleCategories', 'Multiple categories')}</span></li>
      </ul>
      <p className="border-t border-border-subtle px-3 py-2 text-[10px] leading-relaxed text-charcoal-500">{t('facilities.mapColorNote', 'Marker colors are interface cues, not official waste standards.')}</p>
    </details>
  );
}

function MapLegendMark({ color }) {
  return <span className="flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden="true"><span className="h-3.5 w-3.5 rotate-45 border-2 border-white shadow-sm" style={{ backgroundColor: color }}/></span>;
}
