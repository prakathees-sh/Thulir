export const FACILITY_MAP_CATEGORIES = [
  { value: 'Organic Waste', labelKey: 'categories.Organic Waste', color: '#15803d', tone: 'green', icon: 'organic' },
  { value: 'Paper and Cardboard', labelKey: 'categories.Paper and Cardboard', color: '#2563eb', tone: 'blue', icon: 'paper' },
  { value: 'Plastic Waste', labelKey: 'categories.Plastic Waste', color: '#ca8a04', tone: 'yellow', icon: 'plastic' },
  { value: 'Hazardous Waste', labelKey: 'categories.Hazardous Waste', color: '#dc2626', tone: 'red', icon: 'hazardous' },
  { value: 'Electronic Waste', labelKey: 'categories.Electronic Waste', color: '#7e22ce', tone: 'purple', icon: 'electronic' },
];

export const FACILITY_NEUTRAL_COLOR = '#64748b';

const categoryByValue = new Map(FACILITY_MAP_CATEGORIES.map((category) => [category.value, category]));
const legacyCategoryAliases = new Map([
  ['organic', 'Organic Waste'],
  ['hazardous', 'Hazardous Waste'],
  ['e_waste', 'Electronic Waste'],
  ['Battery Waste', 'Electronic Waste'],
  ['Used Oil', 'Hazardous Waste'],
]);

export const getFacilityCategory = (material) =>
  categoryByValue.get(legacyCategoryAliases.get(material) || material) || null;

export const getFacilityMarkerColor = (acceptedMaterials = []) => {
  if (acceptedMaterials.length !== 1) return FACILITY_NEUTRAL_COLOR;
  return getFacilityCategory(acceptedMaterials[0])?.color || FACILITY_NEUTRAL_COLOR;
};

export const getFacilityFilterValues = (selected) => {
  if (!selected.length) return null;
  return new Set(selected);
};

export const filterFacilitiesByMaterials = (facilities, selected) => {
  const filters = getFacilityFilterValues(selected);
  if (!filters) return facilities;
  return facilities.filter((site) => site.acceptedMaterials.some((material) => filters.has(getFacilityCategory(material)?.value || material)));
};
