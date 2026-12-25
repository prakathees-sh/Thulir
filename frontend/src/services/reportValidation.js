export function validateReportFields({ issueCategory, description, estimatedWeightKg, imageFile, latitude, longitude }, issueCategories) {
  const errors = {};
  if (!issueCategories.some((item) => item.id === issueCategory)) errors.category = 'reportForm.validation.categoryRequired';
  if (description.trim().length < 10) errors.description = 'reportForm.validation.descriptionMin';
  if (estimatedWeightKg !== '' && (!Number.isFinite(Number(estimatedWeightKg)) || Number(estimatedWeightKg) < 0 || Number(estimatedWeightKg) > 100000)) errors.estimatedWeight = 'reportForm.validation.estimatedWeight';
  if (!imageFile) errors.image = 'reportForm.validation.photoRequired';
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) errors.location = 'reportForm.validation.locationRequired';
  return errors;
}

export function getConfirmedReport(response) {
  return response?.report?.id ? response.report : null;
}
