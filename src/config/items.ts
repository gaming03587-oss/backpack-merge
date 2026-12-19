import type { ItemDef, ItemId, PlacedItem } from '../types';

export const WEAPON_IDS: ReadonlySet<ItemId> = new Set([
  'sword',
  'dagger',
  'axe',
  'bow',
]);

export function isWeapon(id: ItemId): boolean {
  return WEAPON_IDS.has(id);
}

export const ITEMS: Record<ItemId, ItemDef> = {
  sword: {
    id: 'sword',
    name: 'Меч',
    category: 'weapon',
    shopCost: 4,
    cooldown: 1.4,
    baseValue: 8,
    critChance: 0.05,
    critMult: 1.5,
    synergy: {
      id: 'sword_formation',
      description: '+20% урона за соседний Щит или Меч',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => n.defId === 'shield' || n.defId === 'sword',
        ).length;
        return count > 0 ? { dmgPct: count * 0.2 } : {};
      },
    },
  },
  dagger: {
    id: 'dagger',
    name: 'Кинжал',
    category: 'weapon',
    shopCost: 4,
    cooldown: 0.7,
    baseValue: 4,
    critChance: 0.2,
    critMult: 1.5,
    synergy: {
      id: 'dagger_flurry',
      description: '-10% КД (до -40%) за соседний Кинжал или Посох яда',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => n.defId === 'dagger' || n.defId === 'poison_staff',
        ).length;
        if (count === 0) return {};
        const reduction = Math.min(0.4, count * 0.1);
        return { cdMult: 1 - reduction };
      },
    },
  },
  axe: {
    id: 'axe',
    name: 'Топор',
    category: 'weapon',
    shopCost: 5,
    cooldown: 2.4,
    baseValue: 16,
    critChance: 0.15,
    critMult: 2.0,
    synergy: {
      id: 'axe_lone',
      description: '+35% урона, если рядом нет другого оружия',
      calcBonus: (_self, neighbors) => {
        const hasWeaponNeighbor = neighbors.some((n) => isWeapon(n.defId));
        return !hasWeaponNeighbor ? { dmgPct: 0.35 } : {};
      },
    },
  },
  shield: {
    id: 'shield',
    name: 'Щит',
    category: 'armor',
    shopCost: 4,
    cooldown: 2.3,
    baseValue: 8,
    critChance: 0,
    critMult: 1,
    synergy: {
      id: 'shield_guard',
      description: 'Старт боя: +броня • +25% брони за каждое соседнее оружие',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter((n) => isWeapon(n.defId)).length;
        return count > 0 ? { defPct: count * 0.25 } : {};
      },
    },
  },
  potion: {
    id: 'potion',
    name: 'Зелье',
    category: 'consumable',
    shopCost: 4,
    cooldown: 2.5,
    baseValue: 9,
    critChance: 0,
    critMult: 1,
    synergy: {
      id: 'potion_brew',
      description: '+25% хила за соседний Щит или Посох яда',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => n.defId === 'shield' || n.defId === 'poison_staff',
        ).length;
        return count > 0 ? { defPct: count * 0.25 } : {};
      },
    },
  },
  poison_staff: {
    id: 'poison_staff',
    name: 'Посох яда',
    category: 'magic',
    shopCost: 5,
    cooldown: 1.8,
    baseValue: 3,
    critChance: 0,
    critMult: 1,
    synergy: {
      id: 'poison_catalyst',
      description: '+1 стак яда (макс. +3) за соседнее Зелье или Кинжал',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => n.defId === 'potion' || n.defId === 'dagger',
        ).length;
        const extra = Math.min(3, count);
        return extra > 0 ? { extraPoison: extra } : {};
      },
    },
  },
  bow: {
    id: 'bow',
    name: 'Лук',
    category: 'weapon',
    shopCost: 5,
    cooldown: 1.6,
    baseValue: 10,
    critChance: 0.25,
    critMult: 1.75,
    synergy: {
      id: 'bow_range',
      description: '+15% крита за каждую пустую соседнюю клетку',
      calcBonus: (_self, _neighbors, emptyOrthogonal) => {
        return emptyOrthogonal > 0 ? { critBonus: emptyOrthogonal * 0.15 } : {};
      },
    },
  },
  power_rune: {
    id: 'power_rune',
    name: 'Руна силы',
    category: 'rune',
    shopCost: 6,
    cooldown: 0,
    baseValue: 18,
    critChance: 0,
    critMult: 1,
    synergy: {
      id: 'rune_aura',
      description: 'Раздаёт соседям +18%×ур. к урону, броне и хилу',
      calcBonus: (_self: PlacedItem, _neighbors: PlacedItem[]) => ({}),
    },
  },
};

export const ALL_ITEM_IDS: ItemId[] = Object.keys(ITEMS) as ItemId[];

/**
 * Веса выпадения в магазине по цене:
 * цена 4g — 60% (4 предмета по 15%)
 * цена 5g — 30% (3 предмета по 10%)
 * цена 6g — 10% (1 предмет 10%)
 */
export const SHOP_WEIGHTS: { id: ItemId; weight: number }[] = [
  { id: 'sword', weight: 15 },
  { id: 'dagger', weight: 15 },
  { id: 'shield', weight: 15 },
  { id: 'potion', weight: 15 },
  { id: 'axe', weight: 10 },
  { id: 'poison_staff', weight: 10 },
  { id: 'bow', weight: 10 },
  { id: 'power_rune', weight: 10 },
];
