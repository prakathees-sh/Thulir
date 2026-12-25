export const NATURE_BACKGROUND_STORAGE_KEY = 'thulir-nature-background-previous';

export const NATURE_BACKGROUNDS = [
  { id: 'misty-forest-mountains', src: new URL('../assets/nature/misty-mountain-plantations.webp', import.meta.url).href, focalPoint: '50% 48%', overlay: 'forest' },
  { id: 'lush-agricultural-fields', src: new URL('../assets/nature/agricultural-fields.webp', import.meta.url).href, focalPoint: '50% 52%', overlay: 'forest' },
  { id: 'emerald-waterfalls', src: new URL('../assets/nature/emerald-kodaikanal-waterfall.webp', import.meta.url).href, focalPoint: '52% 45%', overlay: 'forest' },
  { id: 'dense-tropical-forest', src: new URL('../assets/nature/dense-tamil-forest.webp', import.meta.url).href, focalPoint: '50% 45%', overlay: 'forest' },
  { id: 'sunlight-through-canopy', src: new URL('../assets/nature/forest-canopy-sunlight.webp', import.meta.url).href, focalPoint: '50% 38%', overlay: 'forest' },
  { id: 'green-valleys', src: new URL('../assets/nature/green-valley-sunrise.webp', import.meta.url).href, focalPoint: '50% 44%', overlay: 'forest' },
  { id: 'mist-covered-hills', src: new URL('../assets/nature/misty-munnar-hills.webp', import.meta.url).href, focalPoint: '52% 42%', overlay: 'forest' },
  { id: 'river-landscape', src: new URL('../assets/nature/nagercoil-river.webp', import.meta.url).href, focalPoint: '50% 54%', overlay: 'forest' },
  { id: 'forest-sunrise', src: new URL('../assets/nature/western-ghats-sunrise.webp', import.meta.url).href, focalPoint: '48% 42%', overlay: 'forest' },
  { id: 'mountain-ridges', src: new URL('../assets/nature/munnar-ridges.webp', import.meta.url).href, focalPoint: '50% 48%', overlay: 'forest' },
];

export const getRenderableNatureBackground = (asset, imageFailed) => (imageFailed ? null : asset);

export function selectNatureBackground({ backgrounds = NATURE_BACKGROUNDS, storage, random = Math.random } = {}) {
  if (!backgrounds.length) return null;
  let previousId = null;
  try { previousId = storage?.getItem(NATURE_BACKGROUND_STORAGE_KEY) || null; } catch { /* storage may be unavailable */ }
  const candidates = backgrounds.length > 1 ? backgrounds.filter((item) => item.id !== previousId) : backgrounds;
  const index = Math.min(candidates.length - 1, Math.floor(Math.max(0, random()) * candidates.length));
  const selected = candidates[index];
  try { storage?.setItem(NATURE_BACKGROUND_STORAGE_KEY, selected.id); } catch { /* keep the current page usable */ }
  return selected;
}

let selectedForThisLoad;
export function getSelectedNatureBackground() {
  if (selectedForThisLoad === undefined) {
    let storage;
    try { storage = globalThis.localStorage; } catch { storage = undefined; }
    selectedForThisLoad = selectNatureBackground({ storage });
  }
  return selectedForThisLoad;
}
