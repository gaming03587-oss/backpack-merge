import { getGearAtlas, getRelicAtlas, getRigAtlas } from './sprites';
import type { BiomeId } from '../config/biomes';
import type { HeroClassId } from '../types';
import { roundRectPath, type ArenaLight } from './biomeBackdrops';

const INK = '#160d07';

export type AttackStyle = 'slash' | 'stab' | 'cleave' | 'cast' | 'shoot';

export type RigWeaponKind =
  | 'sword'
  | 'dagger'
  | 'greatsword'
  | 'axe'
  | 'bow'
  | 'scimitar'
  | 'club'
  | 'cleaver'
  | 'ember_blade'
  | 'frost_blade'
  | 'staff';

export interface FighterDrawParams {
  x: number;
  y: number;
  isHero: boolean;
  heroClass?: HeroClassId;
  isBoss: boolean;
  biome: BiomeId;
  wave?: number;
  animTime: number; // continuous render-rate clock (60–144 FPS)
  attackPhase: number; // 0 = idle, 0..1 = windup -> strike -> recover
  attackStyle: AttackStyle;
  recoil: number; // 0..1 hit knockback
  block: number; // 0..1 shield raise
  hitFlash: number; // 0..1 brief white flash
  death: number; // 0..1 collapse to ground when hp <= 0
  hasArmor: boolean;
  isPoisoned: boolean;
  weaponOverride?: RigWeaponKind;
  hasShieldOverride?: boolean;
  aegis?: boolean;
  focus?: 'fire_orb' | 'venom_fang' | 'vamp_fang';
  scale?: number;
  light: ArenaLight;
  reduced: boolean;
}

interface RigPose {
  pelvisX: number;
  pelvisY: number;
  pelvisRot: number;
  torsoRot: number;
  headRot: number;
  fHip: number;
  fKnee: number;
  bHip: number;
  bKnee: number;
  fShoulder: number;
  fElbow: number;
  wrist: number;
  bShoulder: number;
  bElbow: number;
  capeSway: number;
  wingFlap: number;
  tailWag: number;
  airLift: number;
}

interface FighterSpec {
  heroClass?: HeroClassId;
  id:
    | 'hero'
    | 'goblin'
    | 'skeleton'
    | 'brute'
    | 'demon'
    | 'goblin_boss'
    | 'crypt_boss'
    | 'forest_boss'
    | 'citadel_boss';
  torsoW: number;
  torsoH: number;
  legLen: number;
  armLen: number;
  headR: number;
  skin: string;
  torsoTop: string;
  torsoBot: string;
  limb: string;
  limbDark: string;
  boot: string;
  armor?: string;
  capeTop?: string;
  capeBot?: string;
  eyeColor: string;
  weapon: RigWeaponKind;
  hasShield?: boolean;
  hasBackpack?: boolean;
  hasWings?: boolean;
  hasTail?: boolean;
  hovers?: boolean;
}

export function getEnemyArchetype(biome: BiomeId, wave?: number): 'goblin' | 'skeleton' | 'brute' | 'demon' {
  // Индекс волны внутри текущей 5-волновой локации (0..3 для обычных волн, стабилен на всех Кругах)
  const slot = (Math.max(1, wave ?? 1) - 1) % 5;
  if (biome === 'tavern') {
    return slot === 1 || slot === 3 ? 'brute' : 'goblin';
  }
  if (biome === 'crypt') {
    return slot === 2 ? 'demon' : 'skeleton';
  }
  if (biome === 'forest') {
    if (slot === 1) return 'brute';
    if (slot === 2) return 'demon';
    return 'goblin';
  }
  // citadel
  return slot === 1 || slot === 3 ? 'brute' : 'demon';
}

function getSpec(
  isHero: boolean,
  isBoss: boolean,
  biome: BiomeId,
  wave?: number,
  heroClass?: HeroClassId,
): FighterSpec {
  if (isHero) {
    if (heroClass === 'rogue') {
      return {
        id: 'hero',
        heroClass,
        torsoW: 30,
        torsoH: 36,
        legLen: 16,
        armLen: 15,
        headR: 15,
        skin: '#e8bc96',
        torsoTop: '#1f5946',
        torsoBot: '#0f2b22',
        limb: '#1b4739',
        limbDark: '#0e2920',
        boot: '#1d1b1a',
        armor: '#3e544d',
        capeTop: '#246b53',
        capeBot: '#0d261e',
        eyeColor: '#76f7be',
        weapon: 'dagger',
        hasShield: false,
        hasBackpack: true,
      };
    }
    if (heroClass === 'alchemist') {
      return {
        id: 'hero',
        heroClass,
        torsoW: 32,
        torsoH: 38,
        legLen: 15,
        armLen: 15,
        headR: 15,
        skin: '#e6c2a0',
        torsoTop: '#56317a',
        torsoBot: '#29143d',
        limb: '#462666',
        limbDark: '#261238',
        boot: '#2b1b12',
        armor: '#9c7838',
        capeTop: '#6b3896',
        capeBot: '#240f36',
        eyeColor: '#8cff75',
        weapon: 'staff',
        hasShield: false,
        hasBackpack: true,
      };
    }
    return {
      id: 'hero',
      torsoW: 34,
      torsoH: 38,
      legLen: 15,
      armLen: 15,
      headR: 15.5,
      skin: '#e8bc96',
      torsoTop: '#b0342b',
      torsoBot: '#611813',
      limb: '#8f2922',
      limbDark: '#591611',
      boot: '#331e11',
      armor: '#8fa0b0',
      capeTop: '#9e2620',
      capeBot: '#4a0e0b',
      eyeColor: '#1a110b',
      weapon: 'sword',
      hasShield: true,
      hasBackpack: true,
    };
  }
  if (isBoss) {
    if (biome === 'tavern') {
      return {
        id: 'goblin_boss',
        torsoW: 48,
        torsoH: 44,
        legLen: 16,
        armLen: 19,
        headR: 17,
        skin: '#73994b',
        torsoTop: '#634022',
        torsoBot: '#331c0b',
        limb: '#678c42',
        limbDark: '#47632b',
        boot: '#29170b',
        capeTop: '#7a2020',
        capeBot: '#2e0909',
        eyeColor: '#ffcc40',
        weapon: 'cleaver',
      };
    }
    if (biome === 'crypt') {
      return {
        id: 'crypt_boss',
        torsoW: 42,
        torsoH: 46,
        legLen: 18,
        armLen: 18,
        headR: 16,
        skin: '#dce2e8',
        torsoTop: '#31475c',
        torsoBot: '#15212e',
        limb: '#2b3e52',
        limbDark: '#172330',
        boot: '#18222e',
        armor: '#4e6c87',
        capeTop: '#1d4c63',
        capeBot: '#091821',
        eyeColor: '#63f2ff',
        weapon: 'frost_blade',
        hasShield: true,
      };
    }
    if (biome === 'forest') {
      return {
        id: 'forest_boss',
        torsoW: 36,
        torsoH: 48,
        legLen: 14,
        armLen: 18,
        headR: 16.5,
        skin: '#e8e0cc',
        torsoTop: '#1d4a33',
        torsoBot: '#0b2116',
        limb: '#183d2a',
        limbDark: '#0e261a',
        boot: '#0d2116',
        eyeColor: '#66f073',
        weapon: 'staff',
        hovers: true,
      };
    }
    return {
      id: 'citadel_boss',
      torsoW: 46,
      torsoH: 46,
      legLen: 18,
      armLen: 20,
      headR: 16.5,
      skin: '#3d1c23',
      torsoTop: '#52252e',
      torsoBot: '#1f0c10',
      limb: '#451f27',
      limbDark: '#260f14',
      boot: '#1c0c10',
      capeTop: '#6b161c',
      capeBot: '#210507',
      eyeColor: '#ffaa2b',
      weapon: 'ember_blade',
      hasWings: true,
      hasTail: true,
    };
  }
  const arch = getEnemyArchetype(biome, wave);
  if (arch === 'goblin') {
    return {
      id: 'goblin',
      torsoW: 28,
      torsoH: 30,
      legLen: 12,
      armLen: 13,
      headR: 13.5,
      skin: '#7fa650',
      torsoTop: '#704422',
      torsoBot: '#381e0c',
      limb: '#709445',
      limbDark: '#4f6b2e',
      boot: '#301c0e',
      eyeColor: '#ffd04d',
      weapon: 'dagger',
    };
  }
  if (arch === 'skeleton') {
    return {
      id: 'skeleton',
      torsoW: 26,
      torsoH: 36,
      legLen: 15,
      armLen: 15,
      headR: 14,
      skin: '#e0e4e8',
      torsoTop: '#242b33',
      torsoBot: '#13181f',
      limb: '#cfd5db',
      limbDark: '#8f99a3',
      boot: '#3b444f',
      capeTop: '#36475e',
      capeBot: '#17202e',
      eyeColor: '#5cf2ff',
      weapon: 'scimitar',
    };
  }
  if (arch === 'brute') {
    return {
      id: 'brute',
      torsoW: 42,
      torsoH: 38,
      legLen: 14,
      armLen: 17,
      headR: 15,
      skin: '#5f8a52',
      torsoTop: '#567d4a',
      torsoBot: '#2b4224',
      limb: '#547a48',
      limbDark: '#395730',
      boot: '#291b10',
      eyeColor: '#ff9c33',
      weapon: 'club',
    };
  }
  return {
    id: 'demon',
    torsoW: 36,
    torsoH: 40,
    legLen: 16,
    armLen: 16,
    headR: 15,
    skin: '#3d1e24',
    torsoTop: '#4a262e',
    torsoBot: '#1f0e12',
    limb: '#3d1e25',
    limbDark: '#241015',
    boot: '#1a0d10',
    capeTop: '#66161c',
    capeBot: '#210608',
    eyeColor: '#ffaa2b',
    weapon: 'ember_blade',
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function computeRigPose(p: FighterDrawParams, spec: FighterSpec): RigPose {
  const t = p.animTime + (p.isHero ? 0 : 1.73);
  const breath = Math.sin(t * 3.6);
  const sway = Math.cos(t * 1.8);

  const standHipY = -(spec.legLen * 1.82);
  let pose: RigPose = {
    pelvisX: sway * 1.2,
    pelvisY: standHipY + breath * 1.15 + (spec.hovers ? -12 + Math.sin(t * 2.8) * 6 : 0),
    pelvisRot: sway * 0.02,
    torsoRot: 0.04 + breath * 0.035,
    headRot: -0.02 - breath * 0.03,
    fHip: 0.05 - breath * 0.05,
    fKnee: 0.4 + breath * 0.08,
    bHip: -0.52 + breath * 0.04,
    bKnee: 0.46 + breath * 0.06,
    fShoulder: -0.45 + breath * 0.06,
    fElbow: -0.65 - breath * 0.08,
    wrist: spec.weapon === 'staff' ? -0.06 : 0.04,
    bShoulder: 0.35 - breath * 0.05,
    bElbow: -0.75 + breath * 0.06,
    capeSway: Math.sin(t * 4.5) * 0.28 + Math.cos(t * 2.7) * 0.12,
    wingFlap: Math.sin(t * 5.0),
    tailWag: Math.sin(t * 3.8),
    airLift: spec.hovers ? 0.35 : 0,
  };

  if (spec.weapon === 'axe' && p.isHero) {
    pose.fShoulder -= 0.27;
    pose.fElbow += 0.15;
    pose.wrist += 0.43;
  }

  // Articulated 3-phase attack (wind-up -> explosive strike -> follow-through)
  if (p.attackPhase > 0 && p.death < 0.05) {
    const a = p.attackPhase;
    const isHeavy = p.attackStyle === 'cleave' || spec.weapon === 'cleaver' || spec.weapon === 'club';
    const isStab = p.attackStyle === 'stab' || spec.weapon === 'dagger';
    const isCast = p.attackStyle === 'cast' || p.attackStyle === 'shoot' || spec.weapon === 'staff';

    let wind = 0;
    let hit = 0;
    if (a < 0.28) {
      wind = smoothstep(a / 0.28);
    } else if (a < 0.56) {
      const k = smoothstep((a - 0.28) / 0.28);
      wind = 1 - k;
      hit = k;
    } else {
      hit = 1 - smoothstep((a - 0.56) / 0.44);
    }

    // Plant the rear foot and open the leading knee across the stride.
    if (!isCast) {
      pose.fHip = lerp(pose.fHip, 0.68, hit);
      pose.fKnee = lerp(pose.fKnee, 0.18, hit);
      pose.bHip = lerp(pose.bHip, -1.02, hit);
      pose.bKnee = lerp(pose.bKnee, 0.72, hit);
    }

    if (isCast) {
      pose.torsoRot += -0.18 * wind + 0.22 * hit;
      pose.fShoulder = lerp(pose.fShoulder, -2.35, wind);
      pose.fShoulder = lerp(pose.fShoulder, -1.35, hit);
      pose.fElbow = lerp(pose.fElbow, -0.2, Math.max(wind, hit));
      pose.wrist = lerp(pose.wrist, 0.35, hit);
      pose.pelvisY -= 5 * wind;
      pose.airLift = Math.max(pose.airLift, wind * 0.35);
    } else if (isStab) {
      pose.pelvisX += -10 * wind + 38 * hit;
      pose.pelvisY += 4 * hit;
      pose.torsoRot += -0.12 * wind + 0.36 * hit;
      pose.fShoulder = lerp(pose.fShoulder, 0.75, wind);
      pose.fShoulder = lerp(pose.fShoulder, -1.45, hit);
      pose.fElbow = lerp(pose.fElbow, -1.65, wind);
      pose.fElbow = lerp(pose.fElbow, 0.05, hit);
      pose.wrist = lerp(pose.wrist, 0.9, hit);
      pose.bShoulder = lerp(pose.bShoulder, 0.95, hit);
      pose.capeSway -= 0.7 * hit;
    } else {
      // Slash or heavy overhead cleave
      const power = isHeavy ? 1.25 : 1.0;
      pose.pelvisX += -12 * wind + 32 * power * hit;
      pose.pelvisY += 5 * wind - 10 * (wind * (1 - wind) * 4) + 6 * hit;
      pose.torsoRot += -0.32 * power * wind + 0.42 * power * hit;
      pose.headRot += 0.14 * wind - 0.16 * hit;
      pose.fHip = lerp(pose.fHip, -0.1, wind);
      pose.fKnee = lerp(pose.fKnee, 0.65, wind);
      pose.bHip = lerp(pose.bHip, 0.55, wind);
      pose.fShoulder = lerp(pose.fShoulder, -2.32, wind);
      pose.fShoulder = lerp(pose.fShoulder, -1.24, hit);
      pose.fElbow = lerp(pose.fElbow, -0.42, wind);
      pose.fElbow = lerp(pose.fElbow, -0.1, hit);
      pose.wrist = lerp(pose.wrist, 1.06, wind);
      pose.wrist = lerp(pose.wrist, 0.91, hit);
      pose.bShoulder = lerp(pose.bShoulder, 1.05, hit);
      pose.capeSway -= 0.85 * hit;
      pose.airLift = Math.max(pose.airLift, Math.sin(a * Math.PI) * 0.45);
    }
  }

  // The string stays behind the grip and clear of the helmet.
  if (spec.weapon === 'bow') {
    const draw = Math.sin(Math.PI * p.attackPhase);
    pose.fShoulder = -1.05 - draw * 0.41 + breath * 0.04;
    pose.fElbow = -0.37 + draw * 0.24;
    pose.wrist = -Math.PI / 2 - pose.fShoulder - pose.fElbow - pose.torsoRot + 0.13 * (1 - draw);
  }

  // Shield brace animation
  if (p.block > 0 && p.death < 0.05) {
    const b = smoothstep(p.block);
    pose.torsoRot -= 0.12 * b;
    pose.pelvisY += 4 * b;
    pose.bShoulder = lerp(pose.bShoulder, -1.25, b);
    pose.bElbow = lerp(pose.bElbow, -0.55, b);
    pose.fKnee = lerp(pose.fKnee, 0.68, b);
  }

  // Hit recoil stagger
  if (p.recoil > 0 && p.death < 0.05) {
    const r = smoothstep(p.recoil);
    pose.pelvisX -= 11 * r;
    pose.pelvisY -= 3 * r;
    pose.torsoRot -= 0.34 * r;
    pose.headRot -= 0.42 * r;
    pose.fShoulder -= 0.55 * r;
    pose.fElbow -= 0.45 * r;
    pose.bShoulder += 0.55 * r;
    pose.fHip -= 0.25 * r;
    pose.capeSway += 0.75 * r;
  }

  // Smooth ragdoll-style death collapse
  if (p.death > 0) {
    const d = smoothstep(p.death);
    pose.pelvisX -= 22 * d;
    pose.pelvisY = lerp(pose.pelvisY, -10, d);
    pose.pelvisRot = -1.48 * d;
    pose.torsoRot = -0.22 * d;
    pose.headRot = 0.55 * Math.sin(d * Math.PI) - 0.35 * d;
    pose.fHip = 0.45 * d;
    pose.fKnee = 0.85 * d;
    pose.bHip = -0.25 * d;
    pose.bKnee = 0.35 * d;
    pose.fShoulder = -0.95 * d;
    pose.fElbow = 0.45 * d;
    pose.bShoulder = 0.75 * d;
    pose.bElbow = -0.35 * d;
    pose.airLift = 0;
  }

  return pose;
}

function drawGroundShadow(ctx: CanvasRenderingContext2D, rx: number, ry: number): void {
  ctx.save();
  ctx.translate(0, 3);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.79)');
  g.addColorStop(0.65, 'rgba(0, 0, 0, 0.36)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draws a rounded tapered bone segment from (0,0) down to (0,len) so hinge joints never show gaps. */
function drawBone(
  ctx: CanvasRenderingContext2D,
  len: number,
  wTop: number,
  wBot: number,
  fill: string,
  outline = 2.1,
): void {
  const rT = wTop / 2;
  const rB = wBot / 2;
  const form = ctx.createLinearGradient(-rT, 0, rT, 0);
  form.addColorStop(0, '#21152a');
  form.addColorStop(0.48, fill);
  form.addColorStop(0.78, fill);
  form.addColorStop(1, '#35202a');
  ctx.fillStyle = form;
  ctx.strokeStyle = INK;
  ctx.lineWidth = outline;
  ctx.beginPath();
  ctx.arc(0, 0, rT, Math.PI, 0);
  ctx.lineTo(rB, len);
  ctx.arc(0, len, rB, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

const HIP_SPREAD = 0.24;
const BOOT_BRACE = 0.38;

function drawLeg(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  hipRot: number,
  kneeRot: number,
  len: number,
  color: string,
  bootColor: string,
  thick: number,
  armored: boolean,
): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(hipRot);
  drawBone(ctx, len, thick, thick * 0.85, color);
  ctx.translate(0, len);
  ctx.rotate(kneeRot);
  const kit = getGearAtlas();
  if (kit) {
    // Brace the sole against the floor instead of rotating the toes through it.
    ctx.rotate(-(hipRot + kneeRot) * BOOT_BRACE);
    paintPart(ctx, kit, armored ? 1 : 0, -thick * 0.62, -4, thick * 1.65, len + 9);
    ctx.restore();
    return;
  }
  drawBone(ctx, len, thick * 0.85, thick * 0.72, bootColor);
  // Boot foot pointing forward (+X)
  ctx.fillStyle = '#a06c37';
  ctx.fillRect(-thick * 0.4, 3, thick * 0.8, 2);
  ctx.fillStyle = bootColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  roundRectPath(ctx, -thick * 0.38, len - 2, thick * 1.15, thick * 0.55, [2, 5, 3, 2]);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawWeapon(ctx: CanvasRenderingContext2D, kind: FighterSpec['weapon']): void {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'sword' || kind === 'greatsword' || kind === 'frost_blade') {
    const isFrost = kind === 'frost_blade';
    const len = isFrost ? 58 : 48;
    const g = ctx.createLinearGradient(-4, -len, 4, 0);
    g.addColorStop(0, isFrost ? '#c2fbff' : '#d6d0c4');
    g.addColorStop(0.5, isFrost ? '#4eb8d4' : '#8e9aa6');
    g.addColorStop(1, isFrost ? '#1e5066' : '#4a5561');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(5.5, -len + 10);
    ctx.lineTo(4.8, 0);
    ctx.lineTo(-4.8, 0);
    ctx.lineTo(-5.5, -len + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isFrost ? '#ceffff' : '#f8fcff';
    ctx.beginPath();
    ctx.moveTo(0, -len + 3);
    ctx.lineTo(3.9, -len + 11);
    ctx.lineTo(3, 0);
    ctx.lineTo(0, -3);
    ctx.fill();
    ctx.fillStyle = isFrost ? '#6e8ba3' : '#cf9a3a';
    ctx.beginPath();
    roundRectPath(ctx, -10, -2, 20, 5.5, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4f2c15';
    ctx.fillRect(-3, 3.5, 6, 9);
    ctx.strokeRect(-3, 3.5, 6, 9);
  } else if (kind === 'dagger' || kind === 'scimitar') {
    const len = kind === 'scimitar' ? 40 : 28;
    ctx.fillStyle = metal(ctx, 5, '#9aa6b2');
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.quadraticCurveTo(10, -len * 0.45, 2, -len);
    ctx.quadraticCurveTo(-5, -len * 0.55, -5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9c7238';
    ctx.fillRect(-7, -2, 12, 4.5);
    ctx.strokeRect(-7, -2, 12, 4.5);
  } else if (kind === 'club') {
    ctx.fillStyle = '#6e4220';
    ctx.beginPath();
    ctx.moveTo(-3.5, 2);
    ctx.lineTo(-9, -40);
    ctx.quadraticCurveTo(0, -48, 9, -40);
    ctx.lineTo(3.5, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b5bec7';
    for (const [sx, sy] of [
      [-7, -30],
      [7, -34],
      [-6, -18],
    ]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (kind === 'cleaver') {
    ctx.fillStyle = metal(ctx, 14, '#7e8a96');
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-4, -52);
    ctx.lineTo(18, -46);
    ctx.lineTo(14, -8);
    ctx.lineTo(4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#522f16';
    ctx.fillRect(-3.5, 0, 7, 12);
    ctx.strokeRect(-3.5, 0, 7, 12);
  } else if (kind === 'ember_blade') {
    const g = ctx.createLinearGradient(0, -56, 0, 0);
    g.addColorStop(0, '#ff882e');
    g.addColorStop(0.5, '#5e2329');
    g.addColorStop(1, '#241014');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-7, -54);
    ctx.lineTo(2, -42);
    ctx.lineTo(8, -50);
    ctx.lineTo(6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffb440';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, -49);
    ctx.lineTo(-2, -24);
    ctx.lineTo(3, -30);
    ctx.lineTo(1, -8);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#c98e2c';
    ctx.fillRect(-10, -2, 20, 5);
    ctx.strokeRect(-10, -2, 20, 5);
  } else if (kind === 'axe') {
    ctx.fillStyle = '#5c3518';
    ctx.fillRect(-2.8, -46, 5.6, 56);
    ctx.strokeRect(-2.8, -46, 5.6, 56);
    ctx.fillStyle = metal(ctx, 16, '#8b96a3');
    ctx.beginPath();
    ctx.moveTo(2, -42);
    ctx.quadraticCurveTo(22, -44, 20, -24);
    ctx.quadraticCurveTo(10, -24, 2, -31);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cf9a3a';
    ctx.fillRect(-4.5, -39, 9, 6);
    ctx.strokeRect(-4.5, -39, 9, 6);
  } else if (kind === 'bow') {
    ctx.strokeStyle = '#6e4220';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(-6, -24, 22, -1.15, 1.15);
    ctx.stroke();
    ctx.strokeStyle = '#b5a68e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(3, -44);
    ctx.lineTo(3, -4);
    ctx.stroke();
  } else if (kind === 'staff') {
    ctx.fillStyle = '#4f2f17';
    ctx.fillRect(-3, -52, 6, 68);
    ctx.strokeRect(-3, -52, 6, 68);
    glow(ctx, 0, -56, 16, '#7aff80');
    const orb = ctx.createRadialGradient(-3, -59, 1, 0, -56, 9);
    orb.addColorStop(0, '#eaffbc');
    orb.addColorStop(0.5, '#4fd65a');
    orb.addColorStop(1, '#114f43');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(0, -56, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b8ffbe';
    ctx.beginPath();
    ctx.arc(-2.5, -58.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawHead(ctx: CanvasRenderingContext2D, spec: FighterSpec, animTime: number): void {
  const r = spec.headR;
  const skin = ctx.createRadialGradient(r * 0.35, -r * 0.47, 1, 0, 0, r * 1.12);
  skin.addColorStop(0, spec.skin);
  skin.addColorStop(0.56, spec.skin);
  skin.addColorStop(1, '#29152a');
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;

  if (spec.heroClass === 'rogue') {
    // Layer the hood over the collar and keep the eye slit facing the opponent.
    const hood = ctx.createLinearGradient(-r, -r, r, 5);
    hood.addColorStop(0, '#182130');
    hood.addColorStop(0.5, spec.torsoTop);
    hood.addColorStop(1, '#193644');
    ctx.fillStyle = hood;
    ctx.beginPath();
    ctx.moveTo(-19, 12);
    ctx.quadraticCurveTo(-20, -16, 1, -22);
    ctx.quadraticCurveTo(20, -15, 18, 12);
    ctx.lineTo(-2, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111a21';
    ctx.strokeStyle = '#62c89a';
    ctx.beginPath();
    ctx.moveTo(6, -13);
    ctx.quadraticCurveTo(17, -6, 16, 9);
    ctx.lineTo(-9, 10);
    ctx.quadraticCurveTo(-9, -5, 6, -13);
    ctx.fill();
    ctx.stroke();
    glow(ctx, 6, -1, 10, spec.eyeColor);
    ctx.fillStyle = spec.eyeColor;
    ctx.fillRect(-3, -2, 6, 3);
    ctx.fillRect(9, -2, 5, 3);
    ctx.fillStyle = '#30505c';
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-10, 7);
    ctx.lineTo(6, 3);
    ctx.lineTo(17, 7);
    ctx.lineTo(7, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (spec.heroClass === 'alchemist') {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e5dcff';
    ctx.beginPath();
    ctx.moveTo(-14, 8);
    ctx.lineTo(-22, -9);
    ctx.lineTo(-14, -8);
    ctx.lineTo(-18, -21);
    ctx.lineTo(-6, -16);
    ctx.lineTo(-2, -26);
    ctx.lineTo(6, -17);
    ctx.lineTo(16, -22);
    ctx.lineTo(13, -12);
    ctx.lineTo(21, -13);
    ctx.lineTo(15, -5);
    ctx.lineTo(-5, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10, 5);
    ctx.lineTo(6, 9);
    ctx.lineTo(15, 6);
    ctx.lineTo(6, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#f2b555';
    ctx.lineWidth = 2.5;
    for (const x of [-1, 12]) {
      const glass = ctx.createRadialGradient(x - 2, -2, 1, x, 0, 6);
      glass.addColorStop(0, '#e7b6ff');
      glass.addColorStop(0.5, '#8243c7');
      glass.addColorStop(1, '#281333');
      ctx.fillStyle = glass;
      ctx.beginPath();
      ctx.arc(x, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f3dbff';
      ctx.fillRect(x - 3, -3, 3, 3);
    }
  } else if (spec.id === 'hero') {
    // Plume
    const pw = Math.sin(animTime * 6.5) * 3.5;
    ctx.fillStyle = '#c4352d';
    ctx.beginPath();
    ctx.moveTo(-2, -r - 2);
    ctx.quadraticCurveTo(-16, -r - 18, -24, -r - 4 + pw);
    ctx.quadraticCurveTo(-12, -r - 2, -5, -r + 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Face
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Steel helm
    const hg = ctx.createLinearGradient(0, -r - 2, 0, 4);
    hg.addColorStop(0, '#cfd8e0');
    hg.addColorStop(1, '#586878');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, -2.5, r + 1.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(r - 1, 2);
    ctx.quadraticCurveTo(4, -3, -r + 1, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.68;
    ctx.fillStyle = metal(ctx, r, '#a8bcd0');
    ctx.fillRect(-r - 2, -r - 6, r * 2 + 4, r + 12);
    ctx.restore();
    // Gold trim & nasal bar
    ctx.strokeStyle = '#cf9a3a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -2.5, r, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillStyle = '#b4c0cc';
    ctx.fillRect(5, -6, 3.6, 12);
    ctx.strokeRect(5, -6, 3.6, 12);
    // Deep eye slit and articulated cheek guard under the brow.
    ctx.fillStyle = '#271b23';
    ctx.beginPath();
    ctx.moveTo(-11, 1);
    ctx.lineTo(-4, 1);
    ctx.lineTo(-2, 12);
    ctx.lineTo(-9, 9);
    ctx.fill();
    ctx.fillStyle = metal(ctx, 9, '#94a3b8');
    ctx.fillRect(-10, 2, 5, 7);
    ctx.fillStyle = '#ffdb78';
    ctx.fillRect(-9, 3, 2, 2);
    // Eyes
    ctx.fillStyle = spec.eyeColor;
    ctx.fillRect(0.5, -1, 3, 3.6);
    ctx.fillRect(10, -1, 3, 3.6);
  } else if (spec.id === 'goblin' || spec.id === 'goblin_boss') {
    // Pointy ears
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -4);
    ctx.lineTo(-r * 1.75, -12);
    ctx.lineTo(-r * 0.7, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (spec.id === 'goblin_boss') {
      ctx.fillStyle = '#e0ab38';
      ctx.beginPath();
      ctx.moveTo(-r * 0.8, -r * 0.7);
      ctx.lineTo(-r, -r * 1.55);
      ctx.lineTo(-r * 0.3, -r);
      ctx.lineTo(0, -r * 1.7);
      ctx.lineTo(r * 0.3, -r);
      ctx.lineTo(r, -r * 1.55);
      ctx.lineTo(r * 0.8, -r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    glow(ctx, 6, -1, 10, spec.eyeColor);
    ctx.fillStyle = spec.eyeColor;
    ctx.beginPath();
    ctx.ellipse(2, -2, 3.4, 2.8, 0.2, 0, Math.PI * 2);
    ctx.ellipse(10, -2, 3.4, 2.8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a1a1e';
    ctx.beginPath();
    ctx.moveTo(-2, 4);
    ctx.quadraticCurveTo(6, 7, 13, 3);
    ctx.quadraticCurveTo(7, 12, -2, 4);
    ctx.fill();
    ctx.fillStyle = '#f2e8cf';
    ctx.fillRect(3, 5, 2.4, 3);
    ctx.fillRect(9, 4.5, 2.4, 3);
  } else if (spec.id === 'skeleton') {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    roundRectPath(ctx, -6, 5, 16, 8, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4e5b66';
    ctx.beginPath();
    ctx.arc(0, -5, r + 1, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0d161f';
    ctx.beginPath();
    ctx.arc(2, -1, 3.6, 0, Math.PI * 2);
    ctx.arc(10, -1, 3.6, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, 6, -1, 10, spec.eyeColor);
    ctx.fillStyle = spec.eyeColor;
    ctx.beginPath();
    ctx.arc(2.5, -1, 1.8, 0, Math.PI * 2);
    ctx.arc(10.5, -1, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.id === 'forest_boss') {
    // Antlers
    ctx.strokeStyle = '#d4c7ac';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -r);
    ctx.lineTo(-18, -r - 22);
    ctx.moveTo(-12, -r - 12);
    ctx.lineTo(-5, -r - 19);
    ctx.moveTo(6, -r);
    ctx.lineTo(18, -r - 22);
    ctx.moveTo(12, -r - 12);
    ctx.lineTo(5, -r - 19);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.fillStyle = '#143624';
    ctx.beginPath();
    ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(3, 1, r * 0.68, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    glow(ctx, 6, -1, 10, spec.eyeColor);
    ctx.fillStyle = spec.eyeColor;
    ctx.beginPath();
    ctx.arc(1, -1, 2.8, 0, Math.PI * 2);
    ctx.arc(8.5, -1, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Brute / Demon / Crypt Boss / Citadel Boss
    const hasHorns = spec.id === 'demon' || spec.id === 'crypt_boss' || spec.id === 'citadel_boss';
    if (hasHorns) {
      ctx.fillStyle = spec.id === 'crypt_boss' ? '#7a9ab5' : '#cf9a3a';
      ctx.beginPath();
      ctx.moveTo(-10, -r * 0.6);
      ctx.quadraticCurveTo(-24, -r * 1.8, -12, -r * 2.1);
      ctx.quadraticCurveTo(-11, -r * 1.1, -3, -r * 0.85);
      ctx.moveTo(8, -r * 0.6);
      ctx.quadraticCurveTo(22, -r * 1.8, 12, -r * 2.1);
      ctx.quadraticCurveTo(10, -r * 1.1, 2, -r * 0.85);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = spec.id === 'crypt_boss' ? metal(ctx, r, '#60819b') : skin;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (hasHorns) {
      // Recessed visor, cheek plates and a broken ridge above the brow.
      ctx.fillStyle = '#110c1e';
      ctx.beginPath();
      ctx.moveTo(-9, -7);
      ctx.lineTo(7, -4);
      ctx.lineTo(r, -7);
      ctx.lineTo(r - 2, 2);
      ctx.lineTo(7, 5);
      ctx.lineTo(-6, 1);
      ctx.fill();
      ctx.strokeStyle = spec.id === 'crypt_boss' ? '#aad8fa' : '#f39241';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r + 1, -9);
      ctx.lineTo(6, -5);
      ctx.lineTo(r, -8);
      ctx.moveTo(6, -5);
      ctx.lineTo(3, -r + 1);
      ctx.moveTo(-10, 1);
      ctx.lineTo(2, 7);
      ctx.lineTo(2, 13);
      ctx.stroke();
      ctx.fillStyle = '#201424';
      for (let j = 0; j < 3; j++) ctx.fillRect(5 + j * 3, 6, 1.5, 7 - j);
    }
    glow(ctx, 6, -1, 10, spec.eyeColor);
    ctx.fillStyle = spec.eyeColor;
    ctx.fillRect(1, -3.5, 5, 3.2);
    ctx.fillRect(9, -3.5, 5, 3.2);
    if (spec.id === 'brute') {
      ctx.fillStyle = '#f2e8cf';
      ctx.beginPath();
      ctx.moveTo(1, 9);
      ctx.lineTo(3.5, 2);
      ctx.lineTo(6, 9);
      ctx.moveTo(9, 9);
      ctx.lineTo(11.5, 2);
      ctx.lineTo(14, 9);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

// The top half of the atlas contains heads; the same slots three rows
// below contain the corresponding armor. Attach them to separate joints.
const rigSlots: Record<FighterSpec['id'], number> = {
  hero: 0,
  goblin: 3,
  skeleton: 4,
  brute: 5,
  demon: 6,
  goblin_boss: 7,
  crypt_boss: 8,
  forest_boss: 9,
  citadel_boss: 10,
};

function paintPart(
  ctx: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  index: number,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  ctx.drawImage(atlas, (index % 4) * 160 + 2, Math.floor(index / 4) * 192 + 2, 156, 188, x, y, width, height);
}

function drawFallbackTorso(ctx: CanvasRenderingContext2D, spec: FighterSpec): void {
  // Torso body shape
  const tg = ctx.createLinearGradient(0, -spec.torsoH, 0, 4);
  tg.addColorStop(0, spec.torsoTop);
  tg.addColorStop(1, spec.torsoBot);
  ctx.fillStyle = tg;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.3;
  if (spec.hovers) {
    ctx.beginPath();
    ctx.moveTo(-spec.torsoW * 0.45, -spec.torsoH);
    ctx.lineTo(-spec.torsoW * 0.72, 14);
    ctx.lineTo(-6, 7);
    ctx.lineTo(8, 15);
    ctx.lineTo(spec.torsoW * 0.65, 10);
    ctx.lineTo(spec.torsoW * 0.45, -spec.torsoH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    roundRectPath(ctx, -spec.torsoW / 2, -spec.torsoH, spec.torsoW, spec.torsoH + 4, [10, 10, 6, 6]);
    ctx.fill();
    ctx.stroke();
  }

  ctx.save();
  ctx.clip();
  const form = ctx.createLinearGradient(-spec.torsoW * 0.5, 0, spec.torsoW * 0.5, 0);
  form.addColorStop(0, '#100825a8');
  form.addColorStop(0.62, '#ffecbd24');
  form.addColorStop(1, '#140c2c80');
  ctx.fillStyle = form;
  ctx.fillRect(-spec.torsoW, -spec.torsoH, spec.torsoW * 2, spec.torsoH + 16);
  ctx.restore();

  // Torso accents (hero tabard / skeleton ribs / demon runes / belt)
  if (spec.id === 'hero') {
    ctx.fillStyle = '#d4a13d';
    ctx.fillRect(-3, -spec.torsoH + 2, 6, spec.torsoH - 2);
  } else if (spec.id === 'skeleton') {
    ctx.fillStyle = '#d8dde3';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      roundRectPath(ctx, -9, -spec.torsoH + 8 + i * 8, 18, 4.2, 2);
      ctx.fill();
    }
  } else if (spec.id === 'demon' || spec.id === 'citadel_boss' || spec.id === 'crypt_boss') {
    glow(ctx, 2, -spec.torsoH + 17, 15, spec.eyeColor);
    ctx.strokeStyle = spec.id === 'crypt_boss' ? '#63f2ff' : '#ff8c2b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(2, -spec.torsoH + 9);
    ctx.lineTo(2, -10);
    ctx.moveTo(-8, -spec.torsoH + 17);
    ctx.lineTo(12, -spec.torsoH + 17);
    ctx.stroke();
  }

  if (!spec.hovers) {
    ctx.fillStyle = '#24140a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-spec.torsoW / 2, -8, spec.torsoW, 7);
    ctx.strokeRect(-spec.torsoW / 2, -8, spec.torsoW, 7);
    ctx.fillStyle = '#cf9a3a';
    ctx.fillRect(-1, -9.5, 9, 9.5);
    ctx.strokeRect(-1, -9.5, 9, 9.5);
  }
}

function drawRig(ctx: CanvasRenderingContext2D, spec: FighterSpec, pose: RigPose, p: FighterDrawParams): void {
  const { animTime } = p;
  const relics = getRelicAtlas();
  const firstFoe = !p.isHero && !p.isBoss && (p.wave ?? 1) % 5 === 1;
  const wolf = firstFoe && p.biome === 'forest' && relics;
  const adept = firstFoe && p.biome === 'citadel' && relics;
  const legThick = Math.max(10, spec.torsoW * 0.34);
  const armThick = Math.max(8, spec.torsoW * 0.28);
  const hipSpread = spec.torsoW * HIP_SPREAD;
  const kit = getGearAtlas();
  const plated = spec.id === 'crypt_boss' || (spec.id === 'hero' && !spec.heroClass);

  ctx.save();
  ctx.translate(pose.pelvisX, pose.pelvisY);
  ctx.rotate(pose.pelvisRot);

  // 1. Segmented dragon tail (if any)
  if (spec.hasTail) {
    ctx.save();
    ctx.translate(-spec.torsoW * 0.4, 2);
    ctx.rotate(0.4 + pose.tailWag * 0.25);
    drawBone(ctx, 18, 9, 6.5, '#3b1c22', 2);
    ctx.translate(0, 18);
    ctx.rotate(0.6 + pose.tailWag * 0.35);
    drawBone(ctx, 16, 6.5, 3.5, '#2b1217', 2);
    ctx.restore();
  }

  // 2. Back hinged dragon wing
  if (spec.hasWings) {
    ctx.save();
    ctx.translate(-8, -spec.torsoH * 0.72);
    ctx.rotate(0.18 + pose.wingFlap * 0.19);
    if (kit) {
      paintPart(ctx, kit, 5, -63, -61, 69, 78);
    } else {
      const membrane = ctx.createLinearGradient(-18, -31, -32, 12);
      membrane.addColorStop(0, '#ff8536');
      membrane.addColorStop(0.26, '#af3021');
      membrane.addColorStop(1, '#340d24');
      ctx.fillStyle = membrane;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-19, -56, -63, -37);
      ctx.quadraticCurveTo(-48, -34, -59, -6);
      ctx.quadraticCurveTo(-39, -17, -43, 12);
      ctx.quadraticCurveTo(-23, 1, -17, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-59, -6);
      ctx.quadraticCurveTo(-48, -30, -24, -29);
      ctx.quadraticCurveTo(-40, -20, -43, 12);
      ctx.moveTo(-24, -29);
      ctx.lineTo(-14, 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Fluttering multi-curve cape
  if (spec.capeTop && spec.capeBot) {
    ctx.save();
    ctx.translate(-spec.torsoW * 0.32, -spec.torsoH + 4);
    ctx.rotate(0.08 + pose.capeSway * 0.72);
    if (kit) {
      const crimson = adept || spec.id === 'citadel_boss' || spec.id === 'goblin_boss' || (plated && spec.id === 'hero');
      paintPart(ctx, kit, crimson ? 6 : 7, -37, -2, 46, spec.torsoH + 22);
    } else {
      const cg = ctx.createLinearGradient(0, 0, 0, spec.torsoH + 22);
      cg.addColorStop(0, spec.capeTop);
      cg.addColorStop(1, spec.capeBot);
      ctx.fillStyle = cg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-18, spec.torsoH * 0.5, -24, spec.torsoH + 20);
      ctx.lineTo(-4, spec.torsoH + 15);
      ctx.lineTo(8, spec.torsoH + 19);
      ctx.lineTo(6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#100a2359';
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.quadraticCurveTo(-6, 30, -19, spec.torsoH + 16);
      ctx.lineTo(-6, spec.torsoH + 12);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Back leg (hip -> knee -> boot)
  if (!spec.hovers) {
    drawLeg(ctx, hipSpread, 2, pose.bHip, pose.bKnee, spec.legLen, spec.limbDark, spec.boot, legThick, plated);
  }

  // 5. Torso bone
  ctx.save();
  ctx.rotate(pose.torsoRot);

  // Back arm (shoulder -> elbow -> optional shield)
  ctx.save();
  ctx.translate(spec.torsoW * 0.32, -spec.torsoH + 9);
  ctx.rotate(pose.bShoulder);
  drawBone(ctx, spec.armLen, armThick, armThick * 0.85, spec.limbDark);
  ctx.translate(0, spec.armLen);
  ctx.rotate(pose.bElbow);
  drawBone(ctx, spec.armLen * 0.9, armThick * 0.85, armThick * 0.72, spec.armor ?? spec.limbDark);
  if (spec.hasShield) {
    ctx.translate(2, spec.armLen * 0.75);
    if (kit) {
      if (p.aegis && relics) paintPart(ctx, relics, 10, -18, -22, 38, 40);
      else paintPart(ctx, kit, 15, -13, -22, 27, 40);
    } else {
      ctx.fillStyle = spec.id === 'crypt_boss' ? '#2c4a63' : '#2e5780';
      ctx.strokeStyle = spec.id === 'crypt_boss' ? '#7a9ab5' : '#cf9a3a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 9.5, 14.5, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#cf9a3a';
      ctx.beginPath();
      ctx.arc(1, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Adventurer leather backpack (hero only)
  if (spec.hasBackpack) {
    if (kit) {
      paintPart(ctx, kit, 4, -spec.torsoW * 0.5 - 18, -spec.torsoH - 6, 28, 35);
    } else {
      const leather = ctx.createLinearGradient(-spec.torsoW / 2 - 14, 0, -spec.torsoW / 2, 0);
      leather.addColorStop(0, '#341713');
      leather.addColorStop(0.4, '#a35f2d');
      leather.addColorStop(1, '#462113');
      ctx.fillStyle = leather;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      roundRectPath(ctx, -spec.torsoW * 0.5 - 14, -spec.torsoH + 2, 18, 30, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b89a68';
      ctx.beginPath();
      roundRectPath(ctx, -spec.torsoW * 0.5 - 13, -spec.torsoH - 6, 15, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#cf9a3a';
      ctx.fillRect(-spec.torsoW * 0.5 - 7, -spec.torsoH + 12, 5, 5);
    }
  }

  const atlas = getRigAtlas();
  const slot = spec.heroClass === 'rogue' ? 1 : spec.heroClass === 'alchemist' ? 2 : rigSlots[spec.id];
  if (!atlas) drawFallbackTorso(ctx, spec);

  // Front leg (drawn over hip for natural overlap)
  if (!spec.hovers) {
    ctx.save();
    ctx.rotate(-pose.torsoRot);
    drawLeg(ctx, -hipSpread, 2, pose.fHip, pose.fKnee, spec.legLen, spec.limb, spec.boot, legThick, plated);
    ctx.restore();
  }

  if (atlas) {
    const width = spec.torsoW * (spec.hovers ? 1.45 : 1.16);
    const top = -spec.torsoH - 3;
    const hem = spec.hovers ? 19 : 11;
    if (wolf) paintPart(ctx, wolf, 13, -width * 0.62, top, width * 1.24, hem - top);
    else if (adept) paintPart(ctx, adept, 15, -width / 2, top, width, hem - top);
    else paintPart(ctx, atlas, slot + 12, -width / 2, top, width, hem - top);
    if (spec.hovers) glow(ctx, 6, top + 16, 15, '#62e667');
  }

  // 6. Head bone (neck hinge)
  ctx.save();
  ctx.translate(1, -spec.torsoH - spec.headR * 0.72);
  ctx.rotate(pose.headRot);
  if (atlas) {
    const r = spec.headR;
    const tall = slot >= 6 || slot === 0;
    const width = r * (tall ? 3.05 : 2.67);
    const height = r * (tall ? 3.36 : slot === 3 ? 2.35 : 2.76);
    const offset = slot === 0 ? -0.65 : slot === 3 || slot === 10 ? -0.45 : -0.51;
    if (wolf) paintPart(ctx, wolf, 12, -22, -24, 48, 45);
    else if (adept) paintPart(ctx, adept, 14, -width * 0.54, r - width, width, width);
    else paintPart(ctx, atlas, slot, width * offset, r * 1.05 - height, width, height);
  } else {
    drawHead(ctx, spec, animTime);
  }
  ctx.restore();

  // 7. Front arm (shoulder pauldron -> upper arm -> elbow -> forearm -> wrist -> weapon)
  ctx.save();
  ctx.translate(spec.torsoW * (spec.weapon === 'bow' ? 0.23 : -0.28), -spec.torsoH + 9);
  ctx.rotate(pose.fShoulder);
  if (kit) {
    paintPart(ctx, kit, 3, -armThick * 0.64, -2, armThick * 1.28, spec.armLen + 6);
  } else {
    drawBone(ctx, spec.armLen, armThick, armThick * 0.85, spec.limb);
  }
  if (atlas && !kit) {
    // Layered sleeve cuff covers the pivot without obscuring the painted pauldron.
    ctx.fillStyle = spec.armor ? metal(ctx, armThick, spec.armor) : spec.limbDark;
    ctx.beginPath();
    roundRectPath(ctx, -armThick * 0.66, 3, armThick * 1.32, 6, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d1a459';
    ctx.fillRect(-armThick * 0.5, 7, armThick, 1);
  }
  if (spec.armor && !atlas && !kit) {
    ctx.fillStyle = metal(ctx, armThick, spec.armor);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const radius = armThick * 1.13;
    ctx.arc(0, 0, radius, Math.PI, 2 * Math.PI);
    ctx.lineTo(radius + 1, 5);
    ctx.quadraticCurveTo(0, 10, -radius - 1, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = spec.heroClass === 'rogue' ? '#68dfba' : '#ffc45f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-radius, 3);
    ctx.quadraticCurveTo(0, 7, radius, 3);
    ctx.stroke();
    ctx.fillStyle = '#fff2be';
    ctx.fillRect(-radius * 0.6, 0, 2, 2);
  }
  ctx.translate(0, spec.armLen);
  ctx.rotate(pose.fElbow);
  if (kit) {
    paintPart(ctx, kit, plated ? 2 : 3, -armThick * 0.62, -3, armThick * 1.24, spec.armLen + 5);
  } else {
    drawBone(ctx, spec.armLen * 0.92, armThick * 0.85, armThick * 0.72, spec.armor ?? spec.limb);
  }
  ctx.translate(0, spec.armLen * 0.88);
  ctx.rotate(Math.PI * 0.5 + pose.wrist);
  const art = weaponArt[spec.weapon];
  const [frame, width, length, center, grip = 15] = art;
  const sheet = frame >= 16 ? relics : kit;
  if (kit && sheet) {
    if (relics && p.focus === 'fire_orb') {
      glow(ctx, 0, -17, 26, '#ff6314');
      paintPart(ctx, relics, 8, -13, -32, 26, 30);
    } else if (relics && p.focus) {
      ctx.save();
      ctx.rotate(Math.PI);
      paintPart(ctx, relics, p.focus === 'vamp_fang' ? 7 : 9, -10, -8, 17, 35);
      ctx.restore();
    } else if (!wolf) {
      if (spec.weapon === 'staff') glow(ctx, 0, -54, 22, '#9cff68');
      paintPart(ctx, sheet, frame % 16, -width * center, -length, width, length + grip);
    }
    ctx.save();
    ctx.rotate(-Math.PI * 0.5 - pose.wrist);
    paintPart(ctx, kit, 2, -6, -8, 12, 16);
    ctx.restore();
  } else {
    drawWeapon(ctx, spec.weapon);
    ctx.fillStyle = spec.armor ?? '#58382b';
    ctx.beginPath();
    roundRectPath(ctx, -5, 1, 10, 8, 3);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  if (spec.weapon === 'staff' && !p.focus) {
    ctx.globalCompositeOperation = 'source-atop';
    glow(ctx, 0, -56, 49, '#79ff89');
  }
  ctx.restore();

  ctx.restore(); // end torso
  ctx.restore(); // end pelvis
}

/* ==================== MATERIALS AND LIGHTING ==================== */
function metal(ctx: CanvasRenderingContext2D, width: number, base: string): CanvasGradient {
  const g = ctx.createLinearGradient(-width, -6, width, 4);
  g.addColorStop(0, '#283348');
  g.addColorStop(0.28, base);
  g.addColorStop(0.46, '#fffbea');
  g.addColorStop(0.52, base);
  g.addColorStop(0.56, '#38445b');
  g.addColorStop(0.94, base);
  g.addColorStop(1, '#fcf8de');
  return g;
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color + '9c');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

// Same joint chain as drawRig, sampled at sub-frame phases rather than relying
// on the previous frame. The trail therefore survives fast-forward and hit stop.
function weaponPoint(p: FighterDrawParams, spec: FighterSpec, phase: number, length: number) {
  const pose = computeRigPose({ ...p, attackPhase: phase }, spec);
  let angle = pose.pelvisRot + pose.torsoRot;
  let x = pose.pelvisX,
    y = pose.pelvisY;
  function move(dx: number, dy: number) {
    x += Math.cos(angle) * dx - Math.sin(angle) * dy;
    y += Math.sin(angle) * dx + Math.cos(angle) * dy;
  }
  move(-spec.torsoW * 0.28, -spec.torsoH + 9);
  angle += pose.fShoulder;
  move(0, spec.armLen);
  angle += pose.fElbow;
  move(0, spec.armLen * 0.88);
  angle += Math.PI * 0.5 + pose.wrist;
  move(0, -length);
  return { x, y };
}

// Atlas frame, rendered width, tip distance from the wrist, grip position.
const weaponArt: Record<RigWeaponKind, [number, number, number, number, number?]> = {
  sword: [8, 23, 48, 0.5],
  dagger: [9, 16, 28, 0.5],
  // Frames 16+ are in relics. Last value is length below the hand.
  scimitar: [19, 21, 43, 0.39],
  axe: [16, 40, 46, 0.5],
  bow: [17, 30, 36, 0.82, 36],
  greatsword: [18, 32, 57, 0.5, 17],
  ember_blade: [10, 25, 54, 0.5],
  frost_blade: [11, 25, 58, 0.5],
  staff: [12, 24, 66, 0.5],
  club: [13, 23, 44, 0.5],
  cleaver: [14, 29, 52, 0.28],
};

function drawTrail(ctx: CanvasRenderingContext2D, p: FighterDrawParams, spec: FighterSpec) {
  const a = p.attackPhase;
  if (
    p.reduced ||
    a < 0.1 ||
    a > 0.66 ||
    p.death ||
    spec.weapon === 'bow' ||
    spec.weapon === 'staff' ||
    p.attackStyle === 'shoot' ||
    p.attackStyle === 'cast'
  )
    return;
  const wind = a < 0.28;
  const start = Math.max(wind ? 0 : 0.28, a - (wind ? 0.09 : 0.16));
  const strength = wind ? 0.23 : 0.78 * clamp01((0.66 - a) / 0.12);
  const color =
    spec.weapon === 'ember_blade' ? '#ff8427' : spec.weapon === 'frost_blade' ? '#88efff' : p.light.rim;
  const length = weaponArt[spec.weapon][2];
  const samples = 20;
  const path = Array.from({ length: samples + 1 }, (_, i) =>
    weaponPoint(p, spec, lerp(start, a, i / samples), length),
  );
  const first = path[0],
    tip = path[samples];
  const fade = ctx.createLinearGradient(first.x, first.y, tip.x, tip.y);
  fade.addColorStop(0, color + '00');
  fade.addColorStop(0.7, color + 'bd');
  fade.addColorStop(1, color);
  ctx.save();
  ctx.fillStyle = fade;
  // Continuous tapered ribbons avoid bright seams between translucent strokes.
  for (const width of [length * 0.21, length * 0.1, 1.3]) {
    ctx.beginPath();
    for (const side of [-1, 1]) {
      for (let j = 0; j <= samples; j++) {
        const i = side === 1 ? samples - j : j;
        const before = path[Math.max(0, i - 1)],
          after = path[Math.min(samples, i + 1)];
        const dx = after.x - before.x,
          dy = after.y - before.y;
        const offset = (side * width * (i / samples)) / Math.max(0.01, Math.hypot(dx, dy));
        ctx.lineTo(path[i].x - dy * offset, path[i].y + dx * offset);
      }
    }
    ctx.globalAlpha = strength * (width === 1.3 ? 1 : 0.22);
    ctx.fill();
  }
  ctx.restore();
}

// Shared sequentially by both rigs. Reserve extra space above the head for the
// backswing and below the origin for the collapse, at two texels per rig unit.
const left = 144,
  above = 188,
  rigWidth = 288,
  rigHeight = 240;
function buffer() {
  const canvas = document.createElement('canvas');
  canvas.width = rigWidth * 2;
  canvas.height = rigHeight * 2;
  return canvas.getContext('2d');
}

let surface: CanvasRenderingContext2D | null;
let edge: CanvasRenderingContext2D | null;

function drawLitRig(
  ctx: CanvasRenderingContext2D,
  spec: FighterSpec,
  pose: RigPose,
  p: FighterDrawParams,
  facing: number,
) {
  const c = (surface ??= buffer());
  const e = (edge ??= buffer());
  if (!c || !e) {
    drawRig(ctx, spec, pose, p);
    return;
  }
  const { dx, dy, key, rim, bounce, intensity } = p.light;
  const lx = dx * facing;
  c.save();
  c.setTransform(2, 0, 0, 2, left * 2, above * 2);
  c.clearRect(-left, -above, rigWidth, rigHeight);
  drawRig(c, spec, pose, p);
  // Limit all light passes to the animated silhouette (including its weapon).
  c.globalCompositeOperation = 'source-atop';
  const cx = pose.pelvisX,
    cy = pose.pelvisY - spec.torsoH * 0.65;
  const keyLight = c.createLinearGradient(cx - lx * 43, cy - dy * 43, cx + lx * 43, cy + dy * 43);
  keyLight.addColorStop(0, '#110e2a99');
  keyLight.addColorStop(0.48, '#150c210d');
  keyLight.addColorStop(1, key + '32');
  c.globalAlpha = intensity;
  c.fillStyle = keyLight;
  c.fillRect(-left, -above, rigWidth, rigHeight);
  const reflection = c.createLinearGradient(0, -37, 0, 7);
  reflection.addColorStop(0, bounce + '00');
  reflection.addColorStop(1, bounce + '46');
  c.fillStyle = reflection;
  c.fillRect(-left, -37, rigWidth, rigHeight - above + 37);
  // Subtract a copy shifted away from the source to expose only the lit edge.
  e.save();
  e.globalCompositeOperation = 'copy';
  e.drawImage(c.canvas, 0, 0);
  e.globalCompositeOperation = 'destination-out';
  e.drawImage(c.canvas, -lx * 4.5, -dy * 4.5);
  e.globalCompositeOperation = 'source-in';
  e.fillStyle = rim;
  e.fillRect(0, 0, e.canvas.width, e.canvas.height);
  e.restore();
  c.globalAlpha = Math.min(0.94, 0.24 + intensity * 0.78);
  c.drawImage(e.canvas, -left, -above, rigWidth, rigHeight);
  if (p.hitFlash > 0.12) {
    c.globalAlpha = Math.min(0.72, p.hitFlash * 0.85);
    c.fillStyle = '#fff0d2';
    c.fillRect(-left, -above, rigWidth, rigHeight);
  }
  c.restore();
  ctx.drawImage(c.canvas, -left, -above, rigWidth, rigHeight);
}

export function drawFighterSprite(ctx: CanvasRenderingContext2D, p: FighterDrawParams): void {
  const baseSpec = getSpec(p.isHero, p.isBoss, p.biome, p.wave, p.heroClass);
  const spec: FighterSpec =
    p.weaponOverride !== undefined || p.hasShieldOverride !== undefined
      ? {
          ...baseSpec,
          weapon: p.weaponOverride ?? baseSpec.weapon,
          hasShield: p.hasShieldOverride ?? baseSpec.hasShield,
        }
      : baseSpec;
  const pose = computeRigPose(p, spec);
  const baseScale = (p.scale ?? 1) * (p.isBoss ? 1.12 : 1);
  const facing = p.isHero ? 1 : -1;

  ctx.save();
  ctx.translate(p.x, p.y);

  // The world-space stride is already in p.x. Project the articulated legs
  // onto the floor using the same hip spread and boot rotation as drawLeg.
  const soleX = (side: number, hip: number, knee: number) => {
    const angle = pose.pelvisRot;
    const shin = angle + (hip + knee) * (getGearAtlas() ? 1 - BOOT_BRACE : 1);
    return pose.pelvisX + side * spec.torsoW * HIP_SPREAD * Math.cos(angle) - 2 * Math.sin(angle)
      - spec.legLen * (Math.sin(angle + hip) + Math.sin(shin));
  };
  const front = soleX(-1, pose.fHip, pose.fKnee);
  const back = soleX(1, pose.bHip, pose.bKnee);
  const center = spec.hovers ? pose.pelvisX : (front + back) / 2;
  const shadowScale = Math.max(0.55, 1 - pose.airLift * 0.45);
  ctx.save();
  ctx.scale(baseScale * facing, baseScale);
  ctx.save();
  ctx.translate(center, 3);
  ctx.scale(1, 0.22);
  ctx.globalAlpha = p.light.intensity * 0.55;
  glow(ctx, 0, 0, 76, p.light.bounce);
  ctx.translate(-p.light.dx * facing * 12, 6);
  drawGroundShadow(ctx, 54, 30);
  ctx.restore();

  ctx.save();
  ctx.translate(center, spec.hovers ? 0 : 6);
  ctx.globalAlpha = Math.max(0.35, (1 - pose.airLift * 0.5) * (1 - p.death * 0.35));
  drawGroundShadow(ctx, (p.isBoss ? 46 : 36) * shadowScale, (p.isBoss ? 12 : 9) * shadowScale);
  ctx.restore();

  if (!spec.hovers && p.death < 0.1) {
    ctx.globalAlpha = 0.86 * (1 - pose.airLift);
    for (const x of [front, back]) {
      ctx.save();
      ctx.translate(x, 5);
      drawGroundShadow(ctx, 13, 3.6);
      ctx.restore();
    }
  }
  ctx.restore();

  // Armor shimmer aura
  if (p.hasArmor && p.death < 0.2) {
    const aura = ctx.createRadialGradient(0, -44 * baseScale, 6, 0, -44 * baseScale, 50 * baseScale);
    aura.addColorStop(0, 'rgba(104, 153, 204, 0)');
    aura.addColorStop(0.72, 'rgba(104, 153, 204, 0.22)');
    aura.addColorStop(1, 'rgba(104, 153, 204, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -44 * baseScale, 50 * baseScale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle green poison mist ring (fast — avoids offscreen canvas every frame)
  if (p.isPoisoned && p.death < 0.2) {
    const pAura = ctx.createRadialGradient(0, -36 * baseScale, 4, 0, -36 * baseScale, 40 * baseScale);
    pAura.addColorStop(0, 'rgba(78, 212, 92, 0.22)');
    pAura.addColorStop(1, 'rgba(78, 212, 92, 0)');
    ctx.fillStyle = pAura;
    ctx.beginPath();
    ctx.arc(0, -36 * baseScale, 40 * baseScale, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.scale(baseScale * facing, baseScale);

  drawTrail(ctx, p, spec);
  drawLitRig(ctx, spec, pose, p, facing);
  ctx.restore();
}

export function getEnemyPortraitSvg(biome: BiomeId, isBoss: boolean, wave?: number): string {
  const arch = getEnemyArchetype(biome, wave);
  const bg = isBoss
    ? biome === 'tavern'
      ? '#3a4a24'
      : biome === 'crypt'
        ? '#243a4d'
        : biome === 'forest'
          ? '#1f422b'
          : '#4d1b20'
    : arch === 'goblin'
      ? '#3a4a24'
      : arch === 'skeleton'
        ? '#243a4d'
        : arch === 'brute'
          ? '#2a4526'
          : '#451d24';
  const eye = isBoss
    ? biome === 'crypt'
      ? '#5cf2ff'
      : biome === 'forest'
        ? '#76ff7a'
        : biome === 'citadel'
          ? '#ff9e33'
          : '#ffd04d'
    : arch === 'skeleton'
      ? '#5cf2ff'
      : arch === 'brute'
        ? '#ff9c33'
        : arch === 'demon'
          ? '#ffaa2b'
          : '#ffd04d';
  const face =
    arch === 'skeleton' || (isBoss && biome === 'crypt')
      ? '#cfd6dc'
      : arch === 'demon' || (isBoss && biome === 'citadel')
        ? '#36191f'
        : '#6c9146';
  const rim = isBoss ? '#cf9a3a' : '#5e4934';
  const crown = isBoss
    ? `<polygon points="10,12 13,4 18,9 22,3 26,9 31,4 34,12" fill="#cf9a3a" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`
    : '';
  return `<svg class="foe-portrait${isBoss ? ' is-boss' : ''}" viewBox="0 0 44 44" aria-hidden="true">
    <rect x="2" y="2" width="40" height="40" rx="8" fill="${bg}" stroke="${rim}" stroke-width="2.2"/>
    ${crown}
    <circle cx="22" cy="${isBoss ? 25 : 23}" r="11" fill="${face}" stroke="${INK}" stroke-width="1.8"/>
    <ellipse cx="17.5" cy="${isBoss ? 24 : 22}" rx="2.6" ry="2.2" fill="${eye}"/>
    <ellipse cx="26.5" cy="${isBoss ? 24 : 22}" rx="2.6" ry="2.2" fill="${eye}"/>
    <path d="M16 ${isBoss ? 30 : 28} Q22 ${isBoss ? 34 : 31} 28 ${isBoss ? 30 : 28}" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}
