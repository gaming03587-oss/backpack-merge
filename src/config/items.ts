import type { ItemDef, ItemId, PlacedItem } from '../types';

export const WEAPON_IDS: ReadonlySet<ItemId> = new Set([
  'sword',
  'dagger',
  'axe',
  'bow',
  'vamp_fang',
  'fire_orb',
  'greatsword',
  'flame_blade',
  'venom_fang',
]);

export const ARMOR_IDS: ReadonlySet<ItemId> = new Set([
  'shield',
  'helm',
  'aegis',
]);

export const HEAL_IDS: ReadonlySet<ItemId> = new Set([
  'potion',
  'blood_elixir',
]);

export function isWeapon(id: ItemId): boolean {
  return WEAPON_IDS.has(id);
}

export function isArmor(id: ItemId): boolean {
  return ARMOR_IDS.has(id);
}

export function isHeal(id: ItemId): boolean {
  return HEAL_IDS.has(id);
}

export const ITEMS: Record<ItemId, ItemDef> = {
  sword: {
    id: 'sword',
    name: 'Меч',
    category: 'weapon',
    width: 1,
    height: 2,
    shopCost: 4,
    cooldown: 1.4,
    baseValue: 15,
    critChance: 0.08,
    critMult: 1.5,
    synergy: {
      id: 'sword_formation',
      description: '+20% урона за соседнюю Броню или Меч',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => isArmor(n.defId) || n.defId === 'sword' || n.defId === 'flame_blade',
        ).length;
        return count > 0 ? { dmgPct: count * 0.2 } : {};
      },
    },
  },
  dagger: {
    id: 'dagger',
    name: 'Кинжал',
    category: 'weapon',
    width: 1,
    height: 1,
    shopCost: 4,
    cooldown: 0.78,
    baseValue: 4,
    critChance: 0.2,
    critMult: 1.5,
    synergy: {
      id: 'dagger_flurry',
      description: '-10% КД (до -40%) за соседний Кинжал или Яд',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => n.defId === 'dagger' || n.defId === 'poison_staff' || n.defId === 'venom_fang',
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
    width: 2,
    height: 1,
    shopCost: 5,
    cooldown: 2.3,
    baseValue: 26,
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
    width: 1,
    height: 2,
    shopCost: 4,
    cooldown: 2.2,
    baseValue: 15,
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
    width: 1,
    height: 1,
    shopCost: 4,
    cooldown: 2.5,
    baseValue: 9,
    critChance: 0,
    critMult: 1,
    synergy: {
      id: 'potion_brew',
      description: '+25% хила за соседнюю Броню или Посох яда',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => isArmor(n.defId) || n.defId === 'poison_staff' || n.defId === 'blood_elixir',
        ).length;
        return count > 0 ? { defPct: count * 0.25 } : {};
      },
    },
  },
  poison_staff: {
    id: 'poison_staff',
    name: 'Посох яда',
    category: 'magic',
    width: 1,
    height: 2,
    shopCost: 5,
    cooldown: 1.7,
    baseValue: 5,
    critChance: 0,
    critMult: 1,
    synergy: {
      id: 'poison_catalyst',
      description: '+1 стак яда (макс. +3) за соседнее Зелье или Кинжал',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => isHeal(n.defId) || n.defId === 'dagger' || n.defId === 'venom_fang',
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
    width: 1,
    height: 2,
    shopCost: 5,
    cooldown: 1.6,
    baseValue: 17,
    critChance: 0.25,
    critMult: 1.75,
    synergy: {
      id: 'bow_range',
      description: '+12% крита за каждую пустую соседнюю клетку',
      calcBonus: (_self, _neighbors, emptyOrthogonal) => {
        return emptyOrthogonal > 0 ? { critBonus: emptyOrthogonal * 0.12 } : {};
      },
    },
  },
  power_rune: {
    id: 'power_rune',
    name: 'Руна силы',
    category: 'rune',
    width: 1,
    height: 1,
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

  /* === 4 НОВЫХ ПРЕДМЕТА ЛАВКИ === */
  helm: {
    id: 'helm',
    name: 'Шлем рыцаря',
    category: 'armor',
    width: 1,
    height: 1,
    shopCost: 4,
    cooldown: 2.3,
    baseValue: 7,
    critChance: 0,
    critMult: 1,
    synergy: {
      id: 'helm_bastion',
      description: 'Старт боя: +броня • +20% брони за соседнюю Броню или Зелье',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => isArmor(n.defId) || isHeal(n.defId),
        ).length;
        return count > 0 ? { defPct: count * 0.2 } : {};
      },
    },
  },
  vamp_fang: {
    id: 'vamp_fang',
    name: 'Клык вампира',
    category: 'weapon',
    width: 1,
    height: 1,
    shopCost: 5,
    cooldown: 1.35,
    baseValue: 6,
    critChance: 0.14,
    critMult: 1.6,
    lifestealPct: 0.45,
    synergy: {
      id: 'vamp_thirst',
      description: 'Вампиризм 45% • +25% урона за соседнее Зелье или Яд',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => isHeal(n.defId) || n.defId === 'poison_staff' || n.defId === 'venom_fang',
        ).length;
        return count > 0 ? { dmgPct: count * 0.25 } : {};
      },
    },
  },
  fire_orb: {
    id: 'fire_orb',
    name: 'Сфера огня',
    category: 'magic',
    width: 1,
    height: 1,
    shopCost: 5,
    cooldown: 1.75,
    baseValue: 9,
    critChance: 0.15,
    critMult: 1.7,
    armorPiercePct: 0.5,
    synergy: {
      id: 'fire_amplify',
      description: 'Пробивает 50% брони • +20% урона за соседнюю Руну или Оружие',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => n.defId === 'power_rune' || isWeapon(n.defId),
        ).length;
        return count > 0 ? { dmgPct: count * 0.2 } : {};
      },
    },
  },
  greatsword: {
    id: 'greatsword',
    name: 'Двуручник',
    category: 'weapon',
    width: 2,
    height: 2,
    shopCost: 7,
    cooldown: 2.1,
    baseValue: 48,
    critChance: 0.22,
    critMult: 2.0,
    synergy: {
      id: 'greatsword_might',
      description: 'Мощный 2×2 клинок • +15% урона за каждую соседнюю Броню или Руну',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => isArmor(n.defId) || n.defId === 'power_rune',
        ).length;
        return count > 0 ? { dmgPct: count * 0.15 } : {};
      },
    },
  },

  /* === 4 ЛЕГЕНДАРНЫХ КРАФТОВЫХ ПРЕДМЕТА === */
  flame_blade: {
    id: 'flame_blade',
    name: 'Огненный клинок',
    category: 'weapon',
    width: 1,
    height: 2,
    shopCost: 9,
    cooldown: 1.3,
    baseValue: 26,
    critChance: 0.22,
    critMult: 1.85,
    crafted: true,
    armorPiercePct: 0.4,
    synergy: {
      id: 'flame_blade_blaze',
      description: 'Крафт: пробивает 40% брони • +20% урона за соседнюю Броню или Руну',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => isArmor(n.defId) || n.defId === 'power_rune' || n.defId === 'fire_orb',
        ).length;
        return count > 0 ? { dmgPct: count * 0.2 } : {};
      },
    },
  },
  venom_fang: {
    id: 'venom_fang',
    name: 'Ядовитый клинок',
    category: 'weapon',
    width: 1,
    height: 1,
    shopCost: 9,
    cooldown: 0.9,
    baseValue: 7,
    critChance: 0.24,
    critMult: 1.7,
    crafted: true,
    bonusPoison: 2,
    synergy: {
      id: 'venom_fang_strike',
      description: 'Крафт: удар + яд • -12% КД за соседний Кинжал или Зелье',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => n.defId === 'dagger' || isHeal(n.defId) || n.defId === 'poison_staff',
        ).length;
        if (count === 0) return {};
        return { cdMult: Math.max(0.6, 1 - count * 0.12), extraPoison: Math.min(2, count) };
      },
    },
  },
  aegis: {
    id: 'aegis',
    name: 'Эгида света',
    category: 'armor',
    width: 2,
    height: 2,
    shopCost: 8,
    cooldown: 1.9,
    baseValue: 36,
    critChance: 0,
    critMult: 1,
    crafted: true,
    thornsPct: 0.3,
    synergy: {
      id: 'aegis_retribution',
      description: 'Крафт: старт +броня и шипы 30% • +18% брони за соседнее Оружие или Руну',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => isWeapon(n.defId) || n.defId === 'power_rune',
        ).length;
        return count > 0 ? { defPct: count * 0.18 } : {};
      },
    },
  },
  blood_elixir: {
    id: 'blood_elixir',
    name: 'Эликсир крови',
    category: 'consumable',
    width: 1,
    height: 1,
    shopCost: 9,
    cooldown: 2.0,
    baseValue: 15,
    critChance: 0,
    critMult: 1,
    crafted: true,
    drainRatio: 0.65,
    synergy: {
      id: 'blood_elixir_siphon',
      description: 'Крафт: хилит и вытягивает HP врага • +22% за соседний Яд или Броню',
      calcBonus: (_self, neighbors) => {
        const count = neighbors.filter(
          (n) => isArmor(n.defId) || n.defId === 'poison_staff' || n.defId === 'vamp_fang',
        ).length;
        return count > 0 ? { defPct: count * 0.22 } : {};
      },
    },
  },
};

export const ALL_ITEM_IDS: ItemId[] = Object.keys(ITEMS) as ItemId[];

/** Веса выпадения в магазине (12 базовых предметов; 4 крафтовых не продаются напрямую) */
export const SHOP_WEIGHTS: { id: ItemId; weight: number }[] = [
  { id: 'sword', weight: 13 },
  { id: 'dagger', weight: 13 },
  { id: 'shield', weight: 13 },
  { id: 'potion', weight: 12 },
  { id: 'helm', weight: 11 },
  { id: 'axe', weight: 9 },
  { id: 'poison_staff', weight: 9 },
  { id: 'bow', weight: 9 },
  { id: 'vamp_fang', weight: 8 },
  { id: 'fire_orb', weight: 8 },
  { id: 'power_rune', weight: 8 },
  { id: 'greatsword', weight: 6 },
];
