import type { HeroClassId, ItemId } from '../types';

export interface HeroStartItem {
  defId: ItemId;
  col: number;
  row: number;
}

export interface HeroClassDef {
  id: HeroClassId;
  accentColor: string;
  bonusMaxHp: number;
  bonusStartGold: number;
  startArmor: number;
  critChanceBonus: number;
  weaponCdMult: number;
  startEnemyPoison: number;
  poisonHealPctBonus: number;
  startItems: HeroStartItem[];
}

export const HERO_CLASS_ORDER: readonly HeroClassId[] = [
  'knight',
  'rogue',
  'alchemist',
];

export const HERO_CLASSES: Record<HeroClassId, HeroClassDef> = {
  knight: {
    id: 'knight',
    accentColor: '#e5b54f',
    bonusMaxHp: 20,
    bonusStartGold: 0,
    startArmor: 12,
    critChanceBonus: 0,
    weaponCdMult: 1,
    startEnemyPoison: 0,
    poisonHealPctBonus: 0,
    startItems: [
      { defId: 'sword', col: 0, row: 0 },
      { defId: 'shield', col: 1, row: 0 },
    ],
  },
  rogue: {
    id: 'rogue',
    accentColor: '#66d9a0',
    bonusMaxHp: 0,
    bonusStartGold: 3,
    startArmor: 0,
    critChanceBonus: 0.12,
    weaponCdMult: 0.9,
    startEnemyPoison: 0,
    poisonHealPctBonus: 0,
    startItems: [
      { defId: 'dagger', col: 0, row: 1 },
      { defId: 'dagger', col: 1, row: 1 },
    ],
  },
  alchemist: {
    id: 'alchemist',
    accentColor: '#a875ff',
    bonusMaxHp: 15,
    bonusStartGold: 1,
    startArmor: 0,
    critChanceBonus: 0,
    weaponCdMult: 1,
    startEnemyPoison: 3,
    poisonHealPctBonus: 0.2,
    startItems: [
      { defId: 'poison_staff', col: 0, row: 0 },
      { defId: 'potion', col: 1, row: 0 },
    ],
  },
};

export function getHeroClass(id?: HeroClassId): HeroClassDef {
  if (id && Object.prototype.hasOwnProperty.call(HERO_CLASSES, id)) {
    return HERO_CLASSES[id];
  }
  return HERO_CLASSES.knight;
}
