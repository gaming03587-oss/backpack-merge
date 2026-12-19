import type { ModifierId } from '../types';

export type ModifierTag = 'offense' | 'defense' | 'tempo' | 'crit' | 'poison' | 'vitality' | 'economy';

export interface ModifierDef {
  id: ModifierId;
  tag: ModifierTag;
  maxStacks: number;
  accent: string;
}

export const MODIFIERS: Record<ModifierId, ModifierDef> = {
  blood_edge: {
    id: 'blood_edge',
    tag: 'offense',
    maxStacks: 99,
    accent: '#d96b4f',
  },
  iron_bulwark: {
    id: 'iron_bulwark',
    tag: 'defense',
    maxStacks: 99,
    accent: '#6394c4',
  },
  swift_hands: {
    id: 'swift_hands',
    tag: 'tempo',
    maxStacks: 3,
    accent: '#e5b54f',
  },
  keen_eye: {
    id: 'keen_eye',
    tag: 'crit',
    maxStacks: 4,
    accent: '#e08b3e',
  },
  venom_vial: {
    id: 'venom_vial',
    tag: 'poison',
    maxStacks: 4,
    accent: '#5fb865',
  },
  titan_heart: {
    id: 'titan_heart',
    tag: 'vitality',
    maxStacks: 99,
    accent: '#d45555',
  },
  bastion_start: {
    id: 'bastion_start',
    tag: 'defense',
    maxStacks: 99,
    accent: '#7aa6cf',
  },
  vampiric_strikes: {
    id: 'vampiric_strikes',
    tag: 'crit',
    maxStacks: 3,
    accent: '#c94c68',
  },
  thorns_mail: {
    id: 'thorns_mail',
    tag: 'defense',
    maxStacks: 4,
    accent: '#a88463',
  },
  merchant_favor: {
    id: 'merchant_favor',
    tag: 'economy',
    maxStacks: 3,
    accent: '#e5b54f',
  },
};

export const MODIFIER_ORDER: readonly ModifierId[] = [
  'blood_edge',
  'iron_bulwark',
  'swift_hands',
  'keen_eye',
  'venom_vial',
  'titan_heart',
  'bastion_start',
  'vampiric_strikes',
  'thorns_mail',
  'merchant_favor',
];

export type ModifierMap = Partial<Record<ModifierId, number>>;

export interface AggregatedModifiers {
  dmgPct: number;
  defPct: number;
  cdMult: number;
  critChance: number;
  critMultBonus: number;
  extraPoison: number;
  startEnemyPoison: number;
  bonusMaxHp: number;
  startArmorHpPct: number;
  critHealHpPct: number;
  thornsAtkPct: number;
  winGoldBonus: number;
  rerollDiscount: number;
}

export function getModifierCount(modifiers: ModifierMap | undefined, id: ModifierId): number {
  if (!modifiers) return 0;
  return Math.max(0, modifiers[id] ?? 0);
}

export function aggregateModifiers(modifiers?: ModifierMap): AggregatedModifiers {
  const bloodEdge = getModifierCount(modifiers, 'blood_edge');
  const ironBulwark = getModifierCount(modifiers, 'iron_bulwark');
  const swiftHands = getModifierCount(modifiers, 'swift_hands');
  const keenEye = getModifierCount(modifiers, 'keen_eye');
  const venomVial = getModifierCount(modifiers, 'venom_vial');
  const titanHeart = getModifierCount(modifiers, 'titan_heart');
  const bastionStart = getModifierCount(modifiers, 'bastion_start');
  const vampiric = getModifierCount(modifiers, 'vampiric_strikes');
  const thorns = getModifierCount(modifiers, 'thorns_mail');
  const merchant = getModifierCount(modifiers, 'merchant_favor');

  return {
    dmgPct: bloodEdge * 0.14,
    defPct: ironBulwark * 0.16,
    cdMult: Math.max(0.75, 1 - swiftHands * 0.07),
    critChance: keenEye * 0.08,
    critMultBonus: keenEye * 0.2,
    extraPoison: venomVial * 2,
    startEnemyPoison: venomVial * 4,
    bonusMaxHp: titanHeart * 35,
    startArmorHpPct: bastionStart * 0.18,
    critHealHpPct: vampiric * 0.05,
    thornsAtkPct: thorns * 0.12,
    winGoldBonus: merchant * 4,
    rerollDiscount: merchant * 1,
  };
}

/** Выбирает 3 разных доступных модификатора на выбор после зачистки локации */
export function rollModifierChoices(
  currentModifiers: ModifierMap | undefined,
  count = 3,
): ModifierId[] {
  const pool = MODIFIER_ORDER.filter(
    (id) => getModifierCount(currentModifiers, id) < MODIFIERS[id].maxStacks,
  );
  // Перемешивание Фишера — Йетса
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}
