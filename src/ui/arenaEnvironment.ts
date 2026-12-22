import type { BiomeId } from '../config/biomes';

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };

const materials = {
  tavern: { air: '#372437', surface: '#74412b', edge: '#ffc575', dark: '#1b1010' },
  crypt: { air: '#183443', surface: '#354555', edge: '#97efed', dark: '#08131f' },
  forest: { air: '#163337', surface: '#334437', edge: '#bedc92', dark: '#07191d' },
  citadel: { air: '#482039', surface: '#3d2c39', edge: '#ff9252', dark: '#160e1b' },
};

function line(c: Ctx, color: string, thickness: number, ...points: number[]) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.strokeStyle = color;
  c.lineWidth = thickness;
  c.stroke();
}

function pool(c: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// Draw once at plate resolution. A local seed keeps grain stable across battles
// and doesn't consume any of the game's random sequence.
export function bakeStage(c: Ctx, id: BiomeId, w: number, h: number, floor: number, lamps: Point[]) {
  const m = materials[id];
  let seed = 127;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const back = floor - h * 0.055;
  const wood = id === 'tavern';
  c.save();
  c.fillStyle = m.air + '39';
  c.fillRect(0, 0, w, back);
  // Lower local contrast around silhouettes without blurring the painted masonry.
  for (const x of [0.28, 0.72]) pool(c, x * w, floor - h * 0.096, w * 0.24, h * 0.215, m.air + '67');
  c.save();
  c.beginPath();
  c.rect(0, back, w, h - back);
  c.clip();
  c.fillStyle = m.surface + (id === 'forest' ? '35' : wood ? '97' : '65');
  c.fillRect(0, back, w, h - back);
  const unit = Math.min(w * 0.23, h * 0.23);
  let y = back;
  for (let row = 0; y < h; row++) {
    const depth = 1 + (y - back) / (h * 0.155);
    const dy = h * (wood ? 0.025 : 0.041) * depth;
    const spread = unit * 1.8 * depth;
    const slope = dy / (h * 0.155 * depth);
    if (wood) {
      line(c, m.dark + 'bc', 1.8, 0, y, w, y);
      line(c, m.edge + '47', 1, 0, y + 1.6, w, y + 1.6);
      for (let x = w / 2 + (0.27 + (row % 3) * 0.17) * spread; x < w + spread; x += spread) {
        // Draw both sides of the perspective vanishing point.
        for (const sx of [x, w - x]) {
          const end = sx + (sx - w / 2) * slope;
          line(c, m.dark + 'bd', 1.5, sx, y, end, y + dy);
          line(c, m.edge + '42', 1, sx + 2, y, end + 2, y + dy);
          c.fillStyle = m.dark + 'ba';
          c.fillRect(sx + 7, y + dy * 0.43, 3, 2);
        }
      }
    }
    for (let i = 0; i < w / 6; i++) {
      const px = rand() * w,
        py = y + rand() * dy;
      const len = (wood ? 42 : 16) * rand() * depth;
      line(
        c,
        rand() > 0.5 ? m.edge + '15' : m.dark + '23',
        0.4 + rand() * depth,
        px,
        py,
        px + len,
        py + rand() * 2,
      );
    }
    y += dy;
  }
  for (const p of lamps) pool(c, p.x, back, w * 0.19, h * 0.21, m.edge + '58');
  const seam = c.createLinearGradient(0, back, 0, floor);
  seam.addColorStop(0, m.dark + '50');
  seam.addColorStop(0.54, m.dark + '00');
  c.fillStyle = seam;
  c.fillRect(0, back, w, floor - back);
  c.restore();

  // Edge silhouettes: timber braces, broken stone arches, pine boughs or basalt.
  const span = Math.min(w * 0.12, h * 0.15);
  c.globalAlpha = 0.63;
  for (const side of [1, -1]) {
    c.save();
    if (side < 0) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    c.fillStyle = m.dark;
    if (id === 'forest') {
      for (let j = 0; j < 7; j++) {
        c.save();
        c.translate(0, h * j * 0.034);
        c.rotate(0.15 + rand() * 0.65);
        const length = span * (1.9 - j * 0.23);
        line(c, m.dark, 6, 0, 0, length, 0);
        for (let i = 0; i < 42; i++) {
          const bx = (length * i) / 42;
          line(
            c,
            i % 5 ? m.dark : '#183636',
            3,
            bx,
            0,
            bx + span * 0.23,
            (1 - i / 48) * span * (i % 2 ? 0.32 : -0.24),
          );
        }
        c.restore();
      }
    } else if (id !== 'citadel') {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(span * 1.72, 0);
      if (wood) c.lineTo(span * 0.22, span * 1.32);
      else c.quadraticCurveTo(span * 0.18, span * 0.7, span * 0.22, span * 2.15);
      c.lineTo(0, h * 0.57);
      c.fill();
      if (wood) {
        line(c, '#472922', span * 0.16, span * 1.39, 0, 0, span * 1.21);
        line(c, m.edge + '6b', 2, span * 1.5, 0, 0, span * 1.31);
      } else {
        c.strokeStyle = m.edge + '42';
        c.lineWidth = 3;
        c.stroke();
      }
    }
    if (wood) {
      // A low rail and a pair of brass-bound posts instead of stone rubble indoors.
      c.fillStyle = '#160f11';
      c.beginPath();
      c.moveTo(0, h * 0.79);
      c.lineTo(w * 0.29, h);
      c.lineTo(0, h);
      c.fill();
      line(c, '#532f22', 5, 0, h * 0.79, w * 0.29, h);
      line(c, '#bd824656', 1, 0, h * 0.79 - 3, w * 0.29, h - 3);
      c.fillRect(0, h * 0.715, span * 0.52, h * 0.285);
      for (const y of [0.72, 0.81]) {
        c.fillStyle = '#392521';
        c.fillRect(0, h * y, span * 0.57, span * 0.13);
        line(c, '#b68b51a0', 1, 0, h * y, span * 0.57, h * y);
      }
    } else {
      for (let i = 0; i < 12; i++) {
        const px = i * span * 0.12,
          py = h * 0.84 + rand() * span * 0.45 + i * span * 0.17;
        const size = span * (0.18 + rand() * 0.21);
        c.fillStyle = i % 2 ? m.dark : '#14111a';
        c.beginPath();
        c.moveTo(px - size, h);
        c.lineTo(px - size, py + size * 0.65);
        c.lineTo(px, py - size * 0.54);
        c.lineTo(px + size * 0.7, py - size * 0.28);
        c.lineTo(px + size * 1.9, py + size * 1.8);
        c.lineTo(px + size * 2, h);
        c.fill();
        line(c, m.edge + '38', 1, px - size, py + size * 0.65, px, py - size * 0.54, px + size * 0.7, py - size * 0.28);
      }
    }
    if (id === 'forest') {
      for (let i = 0; i < 210; i++) {
        const px = rand() ** 2 * w * 0.22,
          py = back + rand() * h * 0.14;
        c.fillStyle = rand() > 0.5 ? '#8598609d' : '#1f382ec9';
        c.beginPath();
        c.moveTo(px - 2, py);
        c.lineTo(px + rand() * 10 - 4, py - rand() * 14);
        c.lineTo(px + 1, py);
        c.fill();
      }
    }
    c.restore();
  }
  c.restore();
}

function flame(c: Ctx, x: number, y: number, size: number, t: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  for (let i = 0; i < 3; i++) {
    const dx = Math.sin(t * 5 + i * 2.7) * 0.18;
    const top = 0.67 + 0.19 * Math.sin(t * 7 + i * 2);
    c.fillStyle = i === 2 ? '#fffacebd' : color + '98';
    c.beginPath();
    c.moveTo(-0.28, 0);
    c.bezierCurveTo(-0.5, -0.4, dx, -0.35, dx, -top);
    c.bezierCurveTo(0.12, -0.33, 0.58, -0.16, 0.22, 0);
    c.fill();
    c.scale(0.72, 0.74);
  }
  c.restore();
}

export function animateStage(
  c: Ctx,
  id: BiomeId,
  w: number,
  h: number,
  t: number,
  points: Point[],
  soft: HTMLCanvasElement,
) {
  const m = materials[id];
  const size = Math.min(w * 0.057, h * 0.045);
  c.save();
  if (id === 'tavern' || id === 'crypt') {
    for (const p of points) {
      if (p.x < -size || p.x > w + size) continue;
      if (id === 'tavern') {
        c.globalAlpha = 0.32;
        for (let j = -2; j <= 2; j++)
          flame(c, p.x + j * size * 0.31, p.y + h * 0.031, size * (1.37 - Math.abs(j) * 0.32), t + j, '#ff912a');
        c.globalAlpha = 1;
      } else flame(c, p.x, p.y + size * 0.15, size * 0.53, t + p.x * 0.03, '#60edff');
    }
  }
  for (const side of [1, -1]) {
    c.save();
    if (side < 0) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    if (id === 'tavern' || id === 'crypt') {
      c.globalAlpha = 0.68;
      c.translate(w * 0.082, 0);
      c.rotate(Math.sin(t * 1.14 + side) * 0.024);
      const drop = h * (side === 1 ? 0.287 : 0.226);
      line(c, m.dark, 4, 0, 0, 0, drop);
      line(c, m.edge + '62', 1, 1, 0, 1, drop);
      c.translate(0, drop);
      c.scale(size / 24, size / 24);
      c.drawImage(soft, -44, -32, 88, 88);
      c.fillStyle = m.dark;
      c.fillRect(-10, 0, 20, 28);
      c.fillStyle = m.edge;
      c.fillRect(-7, 4, 14, 19);
      c.fillStyle = '#fffee3';
      c.fillRect(-4, 8, 7, 12);
      line(c, m.dark, 3, 0, 1, 0, 25);
      line(c, m.dark, 5, -12, 1, 0, -6, 12, 1);
      line(c, m.edge, 1, -10, 25, 10, 25);
      line(c, m.dark, 4, -8, 28, 0, 34, 8, 28);
    } else if (id === 'citadel') {
      c.translate(w * 0.035, h * 0.61);
      c.scale(w * 0.001, h * 0.001);
      c.globalAlpha = 0.6 + 0.19 * Math.sin(t * 2 + side);
      for (const width of [8, 2]) {
        const color = width === 8 ? '#fa471c62' : '#ffaf58';
        line(c, color, width, 0, 0, 42, -8, 82, -23, 60, -38, 94, -43, 119, -52, 128, -75);
        line(c, color, width * 0.6, 82, -23, 109, -16, 132, -20);
      }
    } else {
      c.translate(w * 0.1, h * 0.514 - size * 0.56);
      c.scale(size / 25, size / 25);
      c.fillStyle = m.dark;
      c.beginPath();
      c.ellipse(0, 14, 24, 3, 0, 0, 2 * Math.PI);
      c.fill();
      c.beginPath();
      c.moveTo(-14, 14);
      c.lineTo(-9, -42);
      c.lineTo(1, -56);
      c.lineTo(10, -43);
      c.lineTo(14, 14);
      c.fill();
      line(c, '#537360', 2, 1, -54, 9, -42, 13, 12);
      c.globalAlpha = 0.58 + 0.24 * Math.sin(t * 1.7 + side);
      c.drawImage(soft, -31, -54, 62, 62);
      line(c, '#93ffba', 1.8, 0, 0, 0, -35, 6, -27, -6, -17, 0, -10);
    }
    c.restore();
  }
  c.restore();
}

type MarkKind = 'dust' | 'burn' | 'acid' | 'crack';
interface Mark {
  kind: MarkKind;
  at: number;
  age: number;
  life: number;
  seed: number;
}

export class FloorMarks {
  private marks: Mark[] = [];
  private stamps = new Map<string, HTMLCanvasElement>();
  private stamp(color: string) {
    let sprite = this.stamps.get(color);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = 96;
      sprite.height = 32;
      const brush = sprite.getContext('2d');
      if (brush) pool(brush, 48, 16, 48, 16, color);
      this.stamps.set(color, sprite);
    }
    return sprite;
  }
  clear() {
    this.marks.length = 0;
  }
  add(kind: MarkKind, at: number) {
    const life = kind === 'dust' ? 0.48 : kind === 'acid' ? 2.8 : 3.5;
    const seed = (this.marks.length + at) * 7.3;
    if (this.marks.length >= 12) this.marks.shift();
    this.marks.push({ kind, at, life, age: 0, seed });
  }

  draw(c: Ctx, w: number, floor: number, scale: number, dt: number, reduced: boolean) {
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const mark = this.marks[i];
      mark.age += dt;
      if (mark.age >= mark.life) {
        this.marks.splice(i, 1);
        continue;
      }
      const { kind, at, seed } = mark;
      if (reduced && kind === 'dust') continue;
      const progress = mark.age / mark.life;
      c.save();
      c.translate(w * at + Math.sin(seed) * 9, floor + 5);
      c.scale(scale, scale);
      c.globalAlpha = (1 - progress * progress) * 0.82;
      if (kind === 'crack') {
        c.scale(1, 0.31);
        for (let j = 0; j < 5; j++) {
          c.rotate(1.25);
          line(c, '#ecc99775', 2, 0, 1, 16, 6, 24, -1, 42 + 6 * Math.sin(seed + j), 2);
          line(c, '#150c17', 2, 0, 0, 16, 5, 24, -2, 42 + 6 * Math.sin(seed + j), 1);
        }
      } else if (kind === 'dust') {
        const dust = this.stamp('#ebc89580');
        for (let j = -2; j <= 2; j++)
          c.drawImage(
            dust,
            j * (8 + progress * 13) - 9,
            -progress * (12 + 6 * Math.sin(seed + j)) - 4,
            18,
            8 + progress * 9,
          );
      } else {
        const acid = kind === 'acid';
        c.drawImage(this.stamp(acid ? '#6aeb36bf' : '#100916ff'), -42, -10, 84, 20);
        for (let j = 0; j < 8; j++) {
          const x = Math.sin(j * 13 + seed) * 31,
            y = Math.cos(j * 7) * 4;
          line(c, acid ? '#a0ff5a' : '#ff7935', 1.3, x, y, x + 2 + (j % 5), y - 1);
        }
      }
      c.restore();
    }
  }
}
