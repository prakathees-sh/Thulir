export const ISSUE_CATEGORY_CONFIG = Object.freeze({
  overflowing_dustbin: { wasteCategory: 'Mixed Waste', priority: 'medium', organizationType: 'municipality', specialization: 'municipal_sanitation' },
  illegal_dumping: { wasteCategory: 'Other', priority: 'high', organizationType: 'municipality', specialization: 'municipal_sanitation' },
  recyclable_accumulation: { wasteCategory: 'Plastic Waste', priority: 'medium', organizationType: 'ngo', organizationTypes: ['ngo','municipality'], specialization: 'recycling' },
  organic_accumulation: { wasteCategory: 'Organic Waste', priority: 'medium', organizationType: 'municipality', organizationTypes: ['municipality','ngo'], specialization: 'organic_collection' },
  public_littering: { wasteCategory: 'Mixed Waste', priority: 'low', organizationType: 'municipality', organizationTypes: ['municipality','ngo'], specialization: 'public_cleanup' },
  hazardous_waste: { wasteCategory: 'Hazardous Waste', priority: 'critical', organizationType: 'municipality', specialization: 'authorized_hazardous' },
});

export const isIssueCategory = (value) => Object.hasOwn(ISSUE_CATEGORY_CONFIG, value);
