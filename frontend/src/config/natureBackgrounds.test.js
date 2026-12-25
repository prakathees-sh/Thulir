import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getRenderableNatureBackground, NATURE_BACKGROUNDS, NATURE_BACKGROUND_STORAGE_KEY, selectNatureBackground } from './natureBackgrounds.js';

describe('Thulir nature background selection', () => {
  it('selects from the ten curated assets and avoids the immediately previous image', () => {
    const stored = new Map([[NATURE_BACKGROUND_STORAGE_KEY, NATURE_BACKGROUNDS[0].id]]);
    const storage = { getItem: (key) => stored.get(key), setItem: (key, value) => stored.set(key, value) };
    const selected = selectNatureBackground({ storage, random: () => 0 });
    assert.equal(NATURE_BACKGROUNDS.length, 10);
    assert.notEqual(selected.id, NATURE_BACKGROUNDS[0].id);
    assert.equal(stored.get(NATURE_BACKGROUND_STORAGE_KEY), selected.id);
  });

  it('still returns an image when local storage reads or writes fail', () => {
    const storage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    assert.equal(selectNatureBackground({ storage, random: () => 0.5 }).id, NATURE_BACKGROUNDS[5].id);
  });

  it('returns null for an empty manifest and handles a one-image manifest', () => {
    assert.equal(selectNatureBackground({ backgrounds: [] }), null);
    const only = [{ id: 'only', src: '/only.webp' }];
    assert.equal(selectNatureBackground({ backgrounds: only, random: () => 0.99 }), only[0]);
  });

  it('removes a failed decorative image so the forest fallback remains visible', () => {
    const asset = NATURE_BACKGROUNDS[0];
    assert.equal(getRenderableNatureBackground(asset, false), asset);
    assert.equal(getRenderableNatureBackground(asset, true), null);
  });
});
