import type { BiomeId } from '../config/biomes';

const backdropCache = new Map<string, HTMLImageElement | null>();

function loadImage(key: string, src: string): void {
  if (backdropCache.has(key)) return;
  backdropCache.set(key, null);
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    backdropCache.set(key, img);
  };
  img.onerror = () => {
    backdropCache.set(key, null);
  };
  img.src = src;
}

export function preloadBattleAssets(): void {
  loadImage('kit', './assets/kit.webp');
  loadImage('rig', './assets/rig.webp');
  loadImage('tavern', './assets/bg/tavern.jpg');
  loadImage('crypt', './assets/bg/crypt.jpg');
  loadImage('forest', './assets/bg/forest.jpg');
  loadImage('citadel', './assets/bg/citadel.jpg');
  loadImage('menu_cover', './assets/bg/menu_cover.jpg');
}

export function getBackdropImage(biome: BiomeId): HTMLImageElement | null {
  const img = backdropCache.get(biome) ?? null;
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

export function getRigAtlas(): HTMLImageElement | null {
  return backdropCache.get('rig') ?? null;
}

export function getGearAtlas(): HTMLImageElement | null {
  return backdropCache.get('kit') ?? null;
}
