/**
 * Transformers.js 3.8.1 ImageInput accepts a URL/string, Blob, canvas,
 * OffscreenCanvas, or RawImage. The waste flow keeps one stable input form:
 * the URL string already used to render the selected image in the browser.
 */
export function prepareClassifierInput(photo) {
  if (!photo || typeof photo.url !== 'string' || photo.url.length === 0) {
    throw new TypeError('Choose or capture an image before classification.');
  }
  return photo.url;
}
