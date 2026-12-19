export type BiomeId = 'tavern' | 'crypt' | 'forest' | 'citadel';

export interface BiomeDef {
  id: BiomeId;
  cssClass: string;
  accentColor: string;
}

export const BIOME_ORDER: readonly BiomeId[] = [
  'tavern',
  'crypt',
  'forest',
  'citadel',
];

export const WAVES_PER_BIOME = 5;
export const WAVES_PER_LOOP = BIOME_ORDER.length * WAVES_PER_BIOME; // 20

export const BIOMES: Record<BiomeId, BiomeDef> = {
  tavern: {
    id: 'tavern',
    cssClass: 'biome-tavern',
    accentColor: '#e5b54f',
  },
  crypt: {
    id: 'crypt',
    cssClass: 'biome-crypt',
    accentColor: '#76b5c5',
  },
  forest: {
    id: 'forest',
    cssClass: 'biome-forest',
    accentColor: '#6bbd7a',
  },
  citadel: {
    id: 'citadel',
    cssClass: 'biome-citadel',
    accentColor: '#e05b46',
  },
};

/** Номер круга (1, 2, 3...) для волны w >= 1 */
export function getLoopNumber(wave: number): number {
  return Math.floor(Math.max(0, wave - 1) / WAVES_PER_LOOP) + 1;
}

/** Волна внутри текущего круга (1..20) */
export function getWaveInLoop(wave: number): number {
  return ((Math.max(1, wave) - 1) % WAVES_PER_LOOP) + 1;
}

/** Выбор локации по номеру волны с бесконечным закольцовыванием */
export function getBiomeForWave(wave: number): BiomeDef {
  const inLoop = getWaveInLoop(wave);
  const idx = Math.floor((inLoop - 1) / WAVES_PER_BIOME) % BIOME_ORDER.length;
  return BIOMES[BIOME_ORDER[idx]];
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function formatLoopNumeral(loop: number): string {
  return loop >= 1 && loop <= ROMAN.length ? ROMAN[loop - 1] : String(loop);
}
