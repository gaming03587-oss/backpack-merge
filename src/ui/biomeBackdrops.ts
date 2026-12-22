import { bakeStage, animateStage } from './arenaEnvironment';
import { getBackdropImage } from './sprites';
import type { BiomeId } from '../config/biomes';

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: number | [number, number, number, number] = 0,
): void {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radii);
    return;
  }
  const maxR = Math.max(0, Math.min(Math.abs(w), Math.abs(h)) / 2);
  const clampR = (r: number) => Math.max(0, Math.min(r, maxR));
  const [tl, tr, br, bl] = Array.isArray(radii)
    ? [clampR(radii[0]), clampR(radii[1]), clampR(radii[2]), clampR(radii[3])]
    : [clampR(radii), clampR(radii), clampR(radii), clampR(radii)];

  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

export function drawBiomeBackdrop(
  ctx: CanvasRenderingContext2D,
  biome: BiomeId,
  w: number,
  h: number,
  floorY: number,
  elapsed: number,
): void {
  switch (biome) {
    case 'tavern':
      drawTavern(ctx, w, h, floorY, elapsed);
      break;
    case 'crypt':
      drawCrypt(ctx, w, h, floorY, elapsed);
      break;
    case 'forest':
      drawForest(ctx, w, h, floorY, elapsed);
      break;
    case 'citadel':
      drawCitadel(ctx, w, h, floorY, elapsed);
      break;
  }
}

/* ==================== 1. ТАВЕРНА ==================== */
function drawTavern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
  elapsed: number,
): void {
  const wallBottom = floorY - 12;

  const wallGrad = ctx.createLinearGradient(0, 0, 0, wallBottom);
  wallGrad.addColorStop(0, '#17100b');
  wallGrad.addColorStop(0.55, '#261b12');
  wallGrad.addColorStop(1, '#1d140e');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, wallBottom);

  // Доски стены
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.lineWidth = 1;
  for (let x = 44; x < w; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, wallBottom);
    ctx.stroke();
  }

  // Потолочная балка и угловые опоры
  ctx.fillStyle = '#140e0a';
  ctx.fillRect(0, 0, w, 26);
  ctx.fillRect(0, wallBottom - 10, w, 10);
  const colW = Math.max(18, w * 0.04);
  ctx.fillRect(0, 0, colW, wallBottom);
  ctx.fillRect(w - colW, 0, colW, wallBottom);

  // Подвесной фонарь под балкой -> кованая люстра со свечами
  const sway = Math.sin(elapsed * 1.15) * 4;
  const cx = w * 0.5 + sway;
  const cy = Math.min(82, h * 0.17);
  ctx.strokeStyle = '#120c08';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 22);
  ctx.lineTo(cx, cy);
  ctx.stroke();
  const ringW = Math.min(86, w * 0.18);
  ctx.strokeStyle = '#261d16';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 6, ringW / 2, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (const offset of [-0.82, -0.28, 0.28, 0.82]) {
    const fx = cx + (ringW / 2) * offset;
    const fy = cy + 2 + (Math.abs(offset) < 0.5 ? 4 : 0);
    const fl = Math.sin(elapsed * 8.5 + offset * 9) * 1.4;
    const halo = ctx.createRadialGradient(fx, fy - 4, 1, fx, fy - 4, 24);
    halo.addColorStop(0, 'rgba(255, 204, 102, 0.36)');
    halo.addColorStop(1, 'rgba(255, 170, 50, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(fx, fy - 4, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8dcc4';
    ctx.fillRect(fx - 1.5, fy - 3, 3, 6);
    ctx.fillStyle = '#ffcf5c';
    ctx.beginPath();
    ctx.ellipse(fx, fy - 6, 2.2, 3.8 + fl * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Гильдейское знамя на стене
  for (const bx of [w * 0.33, w * 0.67]) {
    const bw = Math.min(28, w * 0.055);
    const bh = Math.min(64, h * 0.14);
    const by = 40;
    ctx.fillStyle = '#4f1b19';
    ctx.beginPath();
    ctx.moveTo(bx - bw / 2, by);
    ctx.lineTo(bx + bw / 2, by);
    ctx.lineTo(bx + bw / 2, by + bh - 12);
    ctx.lineTo(bx, by + bh);
    ctx.lineTo(bx - bw / 2, by + bh - 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 164, 65, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#8c6a3e';
    ctx.fillRect(bx - bw / 2 - 4, by - 3, bw + 8, 4);
  }

  // Арочные окна с ночным небом и звёздами
  const winW = Math.min(54, w * 0.11);
  const winH = Math.min(72, h * 0.15);
  const winY = wallBottom - winH - 52;
  for (const wx of [w * 0.18, w * 0.82]) {
    const left = wx - winW / 2;
    ctx.save();
    ctx.beginPath();
    roundRectPath(ctx, left, winY, winW, winH, [winW / 2, winW / 2, 3, 3]);
    ctx.fillStyle = '#121a29';
    ctx.fill();
    ctx.strokeStyle = '#38271a';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Пара звёзд
    ctx.fillStyle = 'rgba(230, 238, 255, 0.5)';
    ctx.fillRect(wx - 10, winY + 18, 2, 2);
    ctx.fillRect(wx + 8, winY + 26, 1.5, 1.5);

    ctx.strokeStyle = '#291c12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx, winY + 2);
    ctx.lineTo(wx, winY + winH - 2);
    ctx.moveTo(left + 2, winY + winH * 0.55);
    ctx.lineTo(left + winW - 2, winY + winH * 0.55);
    ctx.stroke();
    ctx.restore();
  }

  // Каменный очаг по центру
  const hearthW = Math.min(96, w * 0.22);
  const hearthH = Math.min(78, h * 0.17);
  const hx = w * 0.5 - hearthW / 2;
  const hy = wallBottom - hearthH;

  ctx.fillStyle = '#221b17';
  ctx.fillRect(w * 0.5 - hearthW * 0.32, 26, hearthW * 0.64, hy - 22);
  ctx.fillStyle = '#2e2520';
  ctx.beginPath();
  roundRectPath(ctx, hx, hy, hearthW, hearthH, [6, 6, 0, 0]);
  ctx.fill();
  ctx.strokeStyle = '#40342c';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const fireW = hearthW * 0.58;
  const fireH = hearthH * 0.56;
  ctx.fillStyle = '#120c09';
  ctx.beginPath();
  roundRectPath(ctx, w * 0.5 - fireW / 2, wallBottom - fireH, fireW, fireH, [fireW / 2, fireW / 2, 0, 0]);
  ctx.fill();

  const flicker = Math.sin(elapsed * 7.5) * 2.5 + Math.cos(elapsed * 11) * 1.2;
  ctx.fillStyle = 'rgba(219, 108, 35, 0.74)';
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 12, wallBottom - 2);
  ctx.quadraticCurveTo(w * 0.5 - 4, wallBottom - 24 - flicker, w * 0.5, wallBottom - 28 - flicker);
  ctx.quadraticCurveTo(w * 0.5 + 10, wallBottom - 20, w * 0.5 + 12, wallBottom - 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(242, 193, 78, 0.82)';
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 6, wallBottom - 2);
  ctx.quadraticCurveTo(w * 0.5, wallBottom - 16 - flicker * 0.6, w * 0.5 + 6, wallBottom - 2);
  ctx.fill();

  // Полка с бутылками и бочка
  const shelfY = wallBottom - 36;
  ctx.fillStyle = '#1c130d';
  ctx.fillRect(w * 0.08, shelfY, Math.min(72, w * 0.16), 5);
  const bx0 = w * 0.08 + 10;
  ctx.fillStyle = '#2f3d2b';
  ctx.fillRect(bx0, shelfY - 14, 7, 14);
  ctx.fillRect(bx0 + 2, shelfY - 19, 3, 5);
  ctx.fillStyle = '#4f2c27';
  ctx.fillRect(bx0 + 13, shelfY - 12, 8, 12);
  ctx.fillRect(bx0 + 15.5, shelfY - 16, 3, 4);
  ctx.fillStyle = '#6b4c28';
  ctx.fillRect(bx0 + 27, shelfY - 9, 8, 9);

  const barrelX = w * 0.87;
  const barrelY = wallBottom - 30;
  ctx.fillStyle = '#2e1f15';
  ctx.beginPath();
  roundRectPath(ctx, barrelX - 13, barrelY, 26, 32, 6);
  ctx.fill();
  ctx.strokeStyle = '#17100b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(barrelX - 12, barrelY + 8);
  ctx.lineTo(barrelX + 12, barrelY + 8);
  ctx.moveTo(barrelX - 12, barrelY + 23);
  ctx.lineTo(barrelX + 12, barrelY + 23);
  ctx.stroke();

  // Перспективный дощатый пол
  const floorGrad = ctx.createLinearGradient(0, wallBottom, 0, h);
  floorGrad.addColorStop(0, '#302016');
  floorGrad.addColorStop(0.42, '#221710');
  floorGrad.addColorStop(1, '#100a06');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, wallBottom, w, h - wallBottom);

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.lineWidth = 1.2;
  for (let i = -7; i <= 7; i++) {
    const topX = w * 0.5 + i * (w * 0.085);
    const botX = w * 0.5 + i * (w * 0.165);
    ctx.beginPath();
    ctx.moveTo(topX, wallBottom);
    ctx.lineTo(botX, h);
    ctx.stroke();
  }
  for (let y = wallBottom + 18; y < h; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Тёплый отблеск очага и мягкая виньетка по краям
  const glowAlpha = 0.2 + Math.sin(elapsed * 5.2) * 0.025;
  const glow = ctx.createRadialGradient(w * 0.5, wallBottom - 8, 12, w * 0.5, floorY, w * 0.52);
  glow.addColorStop(0, `rgba(245, 158, 56, ${glowAlpha.toFixed(3)})`);
  glow.addColorStop(0.55, `rgba(196, 98, 28, ${(glowAlpha * 0.35).toFixed(3)})`);
  glow.addColorStop(1, 'rgba(235, 152, 58, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const edgeVig = ctx.createRadialGradient(w * 0.5, floorY - 24, Math.min(w, h) * 0.22, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  edgeVig.addColorStop(0, 'rgba(0,0,0,0)');
  edgeVig.addColorStop(1, 'rgba(8,5,3,0.58)');
  ctx.fillStyle = edgeVig;
  ctx.fillRect(0, 0, w, h);
}

/* ==================== 2. ЗАБЫТЫЙ СКЛЕП ==================== */
function drawCrypt(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
  elapsed: number,
): void {
  const wallBottom = floorY - 12;

  // Холодная каменная стена
  const wallGrad = ctx.createLinearGradient(0, 0, 0, wallBottom);
  wallGrad.addColorStop(0, '#0d1117');
  wallGrad.addColorStop(0.55, '#1a2029');
  wallGrad.addColorStop(1, '#13171e');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, wallBottom);

  // Каменная кладка (шахматные швы)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 1;
  const rowH = 26;
  const colW = 54;
  for (let row = 0; row * rowH < wallBottom; row++) {
    const y = row * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    const offset = (row % 2) * (colW / 2);
    for (let x = offset; x < w; x += colW) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, Math.min(wallBottom, y + rowH));
      ctx.stroke();
    }
  }

  // Три готические каменные арки в глубине
  const archW = Math.min(92, w * 0.22);
  const archH = Math.min(130, h * 0.28);
  const archY = wallBottom - archH;
  for (const ax of [w * 0.2, w * 0.5, w * 0.8]) {
    ctx.fillStyle = '#0b0e13';
    ctx.beginPath();
    roundRectPath(ctx, ax - archW / 2, archY, archW, archH, [archW / 2, archW / 2, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = '#2d3745';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Каменный саркофаг в центральной арке
  const sarcW = Math.min(64, archW * 0.72);
  ctx.fillStyle = '#232a34';
  ctx.fillRect(w * 0.5 - sarcW / 2, wallBottom - 26, sarcW, 26);
  ctx.fillStyle = '#2f3845';
  ctx.fillRect(w * 0.5 - sarcW / 2 - 4, wallBottom - 31, sarcW + 8, 6);

  // Свисающие железные цепи с лёгким покачиванием
  ctx.strokeStyle = '#2e3540';
  ctx.lineWidth = 2;
  for (const [cx, len, phase] of [
    [w * 0.12, 95, 0],
    [w * 0.34, 68, 1.4],
    [w * 0.67, 78, 2.6],
    [w * 0.89, 102, 0.8],
  ]) {
    const sway = Math.sin(elapsed * 1.1 + phase) * 4;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.quadraticCurveTo(cx + sway * 0.5, len * 0.5, cx + sway, len);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + sway, len + 4, 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Две кованые жаровни с холодным призрачным огнём
  const flicker = Math.sin(elapsed * 6.5) * 2.2;
  for (const bx of [w * 0.35, w * 0.65]) {
    const by = wallBottom - 28;
    // Тренога и чаша
    ctx.strokeStyle = '#1b2028';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx - 8, wallBottom);
    ctx.lineTo(bx - 4, by + 6);
    ctx.moveTo(bx + 8, wallBottom);
    ctx.lineTo(bx + 4, by + 6);
    ctx.stroke();
    ctx.fillStyle = '#252c36';
    ctx.beginPath();
    ctx.moveTo(bx - 12, by);
    ctx.lineTo(bx + 12, by);
    ctx.lineTo(bx + 8, by + 8);
    ctx.lineTo(bx - 8, by + 8);
    ctx.closePath();
    ctx.fill();

    // Призрачное пламя
    ctx.fillStyle = 'rgba(84, 186, 204, 0.65)';
    ctx.beginPath();
    ctx.moveTo(bx - 7, by);
    ctx.quadraticCurveTo(bx, by - 19 - flicker, bx + 7, by);
    ctx.fill();
    ctx.fillStyle = 'rgba(186, 240, 248, 0.78)';
    ctx.beginPath();
    ctx.moveTo(bx - 3.5, by);
    ctx.quadraticCurveTo(bx, by - 11 - flicker * 0.5, bx + 3.5, by);
    ctx.fill();

    // Холодный ореол
    const g = ctx.createRadialGradient(bx, by - 8, 4, bx, by, 72);
    g.addColorStop(0, 'rgba(92, 188, 209, 0.14)');
    g.addColorStop(1, 'rgba(92, 188, 209, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(bx - 75, by - 75, 150, 150);
  }

  // Каменные плиты пола
  const floorGrad = ctx.createLinearGradient(0, wallBottom, 0, h);
  floorGrad.addColorStop(0, '#1e242e');
  floorGrad.addColorStop(0.55, '#151921');
  floorGrad.addColorStop(1, '#0d1016');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, wallBottom, w, h - wallBottom);

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.lineWidth = 1;
  for (let y = wallBottom + 18; y < h; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Ползущий туман у пола
  const mistShift = Math.sin(elapsed * 0.7) * 18;
  const mist = ctx.createLinearGradient(0, wallBottom - 16, 0, floorY + 26);
  mist.addColorStop(0, 'rgba(130, 185, 205, 0)');
  mist.addColorStop(0.5, 'rgba(130, 185, 205, 0.08)');
  mist.addColorStop(1, 'rgba(130, 185, 205, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(mistShift - 20, wallBottom - 16, w + 40, floorY - wallBottom + 42);
}

/* ==================== 3. ТЁМНЫЙ ЛЕС ==================== */
function drawForest(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
  elapsed: number,
): void {
  const groundTop = floorY - 12;

  // Глубокое ночное небо
  const skyGrad = ctx.createLinearGradient(0, 0, 0, groundTop);
  skyGrad.addColorStop(0, '#0a1210');
  skyGrad.addColorStop(0.6, '#13221d');
  skyGrad.addColorStop(1, '#1a2c24');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, groundTop);

  // Луна и мягкий туманный ореол
  const moonX = w * 0.52;
  const moonY = Math.max(58, groundTop * 0.28);
  const halo = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 115);
  halo.addColorStop(0, 'rgba(216, 232, 214, 0.2)');
  halo.addColorStop(0.5, 'rgba(142, 186, 165, 0.07)');
  halo.addColorStop(1, 'rgba(142, 186, 165, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, groundTop);

  ctx.fillStyle = '#dde6d8';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 20, 0, Math.PI * 2);
  ctx.fill();

  // Дальний слой елей (в дымке)
  drawPineRow(ctx, w, groundTop, 11, 88, '#15251f', 0.5);
  // Средний слой елей
  drawPineRow(ctx, w, groundTop, 8, 120, '#0f1c17', 0.2);

  // Древний рунический обелиск на поляне
  const obX = w * 0.5;
  const obH = Math.min(76, h * 0.16);
  ctx.fillStyle = '#212b26';
  ctx.beginPath();
  ctx.moveTo(obX - 18, groundTop + 2);
  ctx.lineTo(obX - 13, groundTop - obH + 14);
  ctx.lineTo(obX, groundTop - obH);
  ctx.lineTo(obX + 14, groundTop - obH + 16);
  ctx.lineTo(obX + 18, groundTop + 2);
  ctx.closePath();
  ctx.fill();

  // Слабо пульсирующая руна на камне
  const runeAlpha = 0.28 + Math.sin(elapsed * 2.2) * 0.14;
  ctx.strokeStyle = `rgba(116, 214, 138, ${runeAlpha.toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(obX, groundTop - obH + 18);
  ctx.lineTo(obX, groundTop - 16);
  ctx.moveTo(obX - 6, groundTop - obH + 30);
  ctx.lineTo(obX, groundTop - obH + 22);
  ctx.lineTo(obX + 6, groundTop - obH + 30);
  ctx.stroke();

  // Ближние стволы по краям кадра (рамка глубины)
  ctx.fillStyle = '#09100d';
  ctx.fillRect(0, 0, Math.max(16, w * 0.045), groundTop + 8);
  ctx.fillRect(w - Math.max(16, w * 0.045), 0, Math.max(16, w * 0.045), groundTop + 8);

  // Мшистая лесная земля
  const floorGrad = ctx.createLinearGradient(0, groundTop, 0, h);
  floorGrad.addColorStop(0, '#1c2b1f');
  floorGrad.addColorStop(0.45, '#131d15');
  floorGrad.addColorStop(1, '#0b120d');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, groundTop, w, h - groundTop);

  // Корни и травинки на поляне
  ctx.strokeStyle = 'rgba(84, 128, 88, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, groundTop + 26);
  ctx.quadraticCurveTo(w * 0.18, groundTop + 18, w * 0.26, groundTop + 30);
  ctx.moveTo(w * 0.76, groundTop + 22);
  ctx.quadraticCurveTo(w * 0.85, groundTop + 14, w * 0.94, groundTop + 26);
  ctx.stroke();

  // Светлячки (детерминированный мягкий дрейф)
  for (let i = 0; i < 8; i++) {
    const rawFx = w * (0.14 + i * 0.11) + Math.sin(elapsed * (0.7 + i * 0.12) + i * 2) * 22;
    const fx = ((rawFx % w) + w) % w;
    const fy = groundTop - 18 - (i % 4) * 22 + Math.cos(elapsed * (0.9 + i * 0.1) + i) * 10;
    const alpha = 0.25 + (Math.sin(elapsed * 2.4 + i * 1.7) + 1) * 0.26;
    ctx.fillStyle = `rgba(182, 238, 134, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPineRow(
  ctx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  count: number,
  maxH: number,
  color: string,
  seedOffset: number,
): void {
  ctx.fillStyle = color;
  const step = w / count;
  for (let i = 0; i <= count; i++) {
    const x = i * step + Math.sin(i * 3.1 + seedOffset) * 14;
    const treeH = maxH * (0.68 + ((i * 37) % 10) * 0.035);
    const halfW = treeH * 0.26;
    ctx.beginPath();
    ctx.moveTo(x, baseY - treeH);
    ctx.lineTo(x + halfW, baseY + 2);
    ctx.lineTo(x - halfW, baseY + 2);
    ctx.closePath();
    ctx.fill();
  }
}

/* ==================== 4. ЦИТАДЕЛЬ БЕЗДНЫ ==================== */
function drawCitadel(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
  elapsed: number,
): void {
  const wallBottom = floorY - 12;

  // Обсидиановый зал с багровым заревом внизу
  const wallGrad = ctx.createLinearGradient(0, 0, 0, wallBottom);
  wallGrad.addColorStop(0, '#0d090a');
  wallGrad.addColorStop(0.58, '#1d1213');
  wallGrad.addColorStop(1, '#331514');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, wallBottom);

  // Центральная стрельчатая арка с багровым жаром за решёткой
  const gateW = Math.min(120, w * 0.28);
  const gateH = Math.min(138, h * 0.3);
  const gx = w * 0.5;
  const gy = wallBottom - gateH;

  const lavaGlow = ctx.createLinearGradient(0, gy, 0, wallBottom);
  lavaGlow.addColorStop(0, '#2e0d0c');
  lavaGlow.addColorStop(0.65, '#8a2319');
  lavaGlow.addColorStop(1, '#d95826');
  ctx.fillStyle = lavaGlow;
  ctx.beginPath();
  ctx.moveTo(gx - gateW / 2, wallBottom);
  ctx.lineTo(gx - gateW / 2, gy + gateW * 0.45);
  ctx.quadraticCurveTo(gx - gateW / 2, gy + 10, gx, gy);
  ctx.quadraticCurveTo(gx + gateW / 2, gy + 10, gx + gateW / 2, gy + gateW * 0.45);
  ctx.lineTo(gx + gateW / 2, wallBottom);
  ctx.closePath();
  ctx.fill();

  // Кованая решётка
  ctx.strokeStyle = '#140c0c';
  ctx.lineWidth = 3;
  const bars = 5;
  for (let i = 1; i < bars; i++) {
    const bx = gx - gateW / 2 + (gateW / bars) * i;
    ctx.beginPath();
    ctx.moveTo(bx, gy + 10);
    ctx.lineTo(bx, wallBottom);
    ctx.stroke();
  }
  for (let by = gy + 36; by < wallBottom; by += 28) {
    ctx.beginPath();
    ctx.moveTo(gx - gateW / 2, by);
    ctx.lineTo(gx + gateW / 2, by);
    ctx.stroke();
  }

  // Обсидиановые колонны
  ctx.fillStyle = '#161012';
  const pillarW = Math.max(22, w * 0.055);
  for (const px of [w * 0.14, w * 0.86 - pillarW]) {
    ctx.fillRect(px, 0, pillarW, wallBottom);
    ctx.strokeStyle = '#332022';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, 0, pillarW, wallBottom);
  }

  // Базальтовый пол
  const floorGrad = ctx.createLinearGradient(0, wallBottom, 0, h);
  floorGrad.addColorStop(0, '#1f1515');
  floorGrad.addColorStop(0.5, '#150e0f');
  floorGrad.addColorStop(1, '#0b0809');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, wallBottom, w, h - wallBottom);

  // Тлеющие трещины лавы в полу
  const lavaPulse = 0.45 + Math.sin(elapsed * 2.8) * 0.18;
  ctx.strokeStyle = `rgba(232, 92, 42, ${lavaPulse.toFixed(3)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.18, wallBottom + 24);
  ctx.lineTo(w * 0.32, wallBottom + 16);
  ctx.lineTo(w * 0.44, wallBottom + 32);
  ctx.moveTo(w * 0.58, wallBottom + 28);
  ctx.lineTo(w * 0.72, wallBottom + 18);
  ctx.lineTo(w * 0.84, wallBottom + 30);
  ctx.stroke();

  // Общий багровый контровой свет от портала
  const aura = ctx.createRadialGradient(w * 0.5, wallBottom, 16, w * 0.5, floorY, w * 0.5);
  aura.addColorStop(0, `rgba(224, 78, 42, ${(0.14 + Math.sin(elapsed * 3.5) * 0.03).toFixed(3)})`);
  aura.addColorStop(1, 'rgba(224, 78, 42, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  // Поднимающиеся искры пепла
  for (let i = 0; i < 12; i++) {
    const cycle = (elapsed * (0.22 + (i % 3) * 0.08) + i * 0.17) % 1;
    const ex = w * (0.1 + ((i * 73) % 80) / 100) + Math.sin(elapsed * 2 + i) * 12;
    const ey = floorY + 20 - cycle * (floorY + 30);
    const alpha = Math.sin(cycle * Math.PI) * 0.7;
    ctx.fillStyle = i % 2 === 0
      ? `rgba(242, 132, 68, ${alpha.toFixed(3)})`
      : `rgba(245, 200, 102, ${alpha.toFixed(3)})`;
    ctx.fillRect(ex, ey, 2.2, 2.2);
  }
}


interface Lighting {
  key: string;
  rim: string;
  bounce: string;
  // Painted horizon and emissive points in normalized image coordinates.
  horizon: number;
  sources: [number, number][];
}

export const lights: Record<BiomeId, Lighting> = {
  tavern: { key: '#ffac48', rim: '#fff1aa', bounce: '#f69042', horizon: 0.55, sources: [[0.713, 0.48]] },
  crypt: {
    key: '#60dfff',
    rim: '#c4ffff',
    bounce: '#56b6bd',
    horizon: 0.68,
    sources: [
      [0.287, 0.41],
      [0.713, 0.41],
      [0.415, 0.466],
      [0.585, 0.466],
    ],
  },
  forest: { key: '#aadaff', rim: '#e1ffff', bounce: '#9aca68', horizon: 0.68, sources: [[0.397, 0.07]] },
  citadel: { key: '#ff692a', rim: '#ffe589', bounce: '#ff5125', horizon: 0.72, sources: [[0.535, 0.59]] },
};

export interface ArenaLight {
  key: string;
  rim: string;
  bounce: string;
  dx: number;
  dy: number;
  intensity: number;
}

// One baked plate per active arena. Rebuild only on resize, biome change or image load.
export class ArenaBackdrop {
  private plate = document.createElement('canvas');
  private soft = document.createElement('canvas');
  private cacheKey = '';
  private points: { x: number; y: number }[] = [];

  private bake(id: BiomeId, img: HTMLImageElement | null, w: number, h: number, floor: number): void {
    const l = lights[id];
    const resolution = Math.min(1.5, window.devicePixelRatio || 1, 1600 / Math.max(w, h));
    this.plate.width = Math.ceil(w * resolution);
    this.plate.height = Math.ceil(h * resolution);
    const c = this.plate.getContext('2d')!;
    c.scale(this.plate.width / w, this.plate.height / h);
    if (img) {
      // Preserve architecture above the floor seam. Stretch only the receding floor
      // so feet never land on a wall when the painted plate is cropped to portrait.
      const seam = floor - h * 0.055;
      const cut = Math.round(img.naturalHeight * l.horizon);
      const scale = Math.max(w / img.naturalWidth, seam / cut, (h * 0.88) / img.naturalHeight);
      const width = img.naturalWidth * scale;
      // Use the spare crop in portrait to move the fire out from behind the enemy's head.
      const left = id === 'tavern' ? Math.max(w - width, w * 0.53 - width * l.sources[0][0]) : (w - width) / 2;
      const top = seam - cut * scale;
      c.drawImage(img, 0, 0, img.naturalWidth, cut, left, top, width, seam - top + 1);
      c.drawImage(img, 0, cut, img.naturalWidth, img.naturalHeight - cut, left, seam, width, h - seam);
      this.points = l.sources.map(([u, v]) => ({ x: left + u * width, y: top + v * img.naturalHeight * scale }));
    } else {
      drawBiomeBackdrop(c, id, w, h, floor, 0);
      this.points = (id === 'crypt' ? [0.35, 0.65] : [0.5]).map(u => ({
        x: w * u,
        y: id === 'forest' ? h * 0.14 : floor - 48,
      }));
    }
    bakeStage(c, id, w, h, floor, this.points);
    const shade = c.createRadialGradient(w / 2, floor, 0, w / 2, floor, Math.max(w, h) * 0.69);
    shade.addColorStop(0, '#100d190a');
    shade.addColorStop(0.64, '#100d195a');
    shade.addColorStop(1, '#08050dd9');
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    const veil = c.createLinearGradient(0, floor, 0, h);
    veil.addColorStop(0, '#0c081200');
    veil.addColorStop(0.5, '#0c081281');
    veil.addColorStop(1, '#09060bef');
    c.fillStyle = veil;
    c.fillRect(0, floor, w, h - floor);

    this.soft.width = this.soft.height = 128;
    const s = this.soft.getContext('2d')!;
    const falloff = s.createRadialGradient(64, 64, 0, 64, 64, 64);
    falloff.addColorStop(0, l.key);
    falloff.addColorStop(0.38, l.key + '75');
    falloff.addColorStop(1, l.key + '00');
    s.fillStyle = falloff;
    s.fillRect(0, 0, 128, 128);
  }

  draw(ctx: CanvasRenderingContext2D, id: BiomeId, w: number, h: number, floor: number, time: number) {
    const img = getBackdropImage(id);
    const key = [id, w, h, !!img, window.devicePixelRatio].join('/');
    if (key !== this.cacheKey) {
      this.bake(id, img, w, h, floor);
      this.cacheKey = key;
    }
    const l = lights[id];
    const drift = Math.sin(time * 0.39);
    const zoom = 1.018 + 0.003 * Math.sin(time * 0.58);
    const x = w * ((1 - zoom) / 2 + drift * 0.002);
    const y = floor * (1 - zoom);
    ctx.drawImage(this.plate, x, y, w * zoom, h * zoom);
    const pulse =
      id === 'forest' ? 0.92 + 0.06 * drift : 0.91 + 0.09 * Math.sin(time * 4.3) + 0.045 * Math.sin(time * 9.1);
    const points = this.points.map(p => ({ x: x + p.x * zoom, y: y + p.y * zoom }));
    ctx.save();
    const radius = Math.min(h * 0.29, w * 0.38);
    for (const p of points) {
      ctx.globalAlpha = 0.26 * pulse;
      ctx.drawImage(this.soft, p.x - radius, p.y - radius, 2 * radius, 2 * radius);
      // Slanted shafts follow the mist at a different speed. Keep the brightest area at the source.
      if (id === 'forest' || id === 'crypt') {
        const length = floor - p.y;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.transform(1, 0, (id === 'forest' ? 0.58 : 0.08) + drift * 0.035, 1, 0, 0);
        ctx.globalAlpha = id === 'forest' ? 0.22 : 0.1;
        ctx.drawImage(this.soft, -radius * 0.56, -length * 0.6, radius * 0.92, length * 1.72);
        ctx.drawImage(this.soft, radius * 0.19, -length * 0.41, radius * 0.28, length * 1.48);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    animateStage(ctx, id, w, h, time, points, this.soft);
    for (let i = 0; i < 5; i++) {
      const fx = w * (0.22 * i + 0.06 + 0.065 * Math.sin(time * 0.32 + i * 4));
      const fy = floor - h * (0.055 + 0.018 * Math.sin(time * 0.51 + i));
      ctx.globalAlpha = id === 'crypt' ? 0.21 : 0.12;
      ctx.drawImage(this.soft, fx - w * 0.38, fy - h * 0.077, w * 0.76, h * 0.154);
    }
    ctx.restore();

    return (at: number): ArenaLight => {
      const p = points.reduce((a, b) => (Math.abs(a.x - at) < Math.abs(b.x - at) ? a : b));
      const dx = p.x - at;
      const dy = Math.min(-32, p.y - floor + 55);
      const distance = Math.hypot(dx, dy);
      return {
        key: l.key,
        rim: l.rim,
        bounce: l.bounce,
        dx: dx / distance,
        dy: dy / distance,
        intensity: pulse * (1 - 0.38 * Math.min(1, distance / Math.max(w, h))),
      };
    };
  }

  foreground(ctx: CanvasRenderingContext2D, id: BiomeId, w: number, h: number, t: number): void {
    ctx.save();
    // A soft wisp crosses the boots, below the weapon and above the contact plane.
    ctx.globalAlpha = id === 'crypt' ? 0.14 : 0.065;
    ctx.drawImage(this.soft, w * (0.1 + 0.36 * Math.sin(t * 0.26)), h * 0.504, w * 0.86, h * 0.09);
    ctx.fillStyle = id === 'forest' ? '#dcffa3' : lights[id].rim;
    for (let i = 0; i < 18; i++) {
      const depth = 1 + (i % 3);
      const x = ((i * 157.3 + t * depth * 6) % (w + 32)) - 16;
      const y = h * 0.63 - ((i * 73.9 + t * depth * (id === 'citadel' ? 15 : 6)) % (h * 0.68));
      ctx.globalAlpha = 0.33 + 0.26 * Math.sin(i * 19 + t * 1.8);
      if (depth === 3) ctx.drawImage(this.soft, x - 9, y - 9, 18, 18);
      ctx.beginPath();
      ctx.ellipse(x, y, 0.5 * depth, (id === 'citadel' ? 1.1 : 0.6) * depth, 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
