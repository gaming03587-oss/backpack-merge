import type { HeroClassId } from '../types';
import { getRigAtlas } from './sprites';

// Common silhouette and lighting keep the three class badges legible at 48px.
const portraits: Record<HeroClassId, string> = {
  knight: `
    <path fill="#ad3028" d="M37 24Q22 1 57 4Q81 6 76 35L68 24L69 31Q59 13 48 20Z"/>
    <path fill="#f66b3c" stroke="none" d="M35 14Q50 -2 69 12Q52 5 35 14"/>
    <path fill="#566275" d="M4 82L9 64L28 55H56L75 64L80 82M20 46V32Q22 17 42 17Q62 17 64 32V48L53 64H31Z"/>
    <path fill="#c6d6dd" d="M20 39V32Q23 17 42 17V42ZM7 73L10 64L28 57L33 66Z"/>
    <path fill="#192132" d="M16 33L42 38L68 33L64 47L42 54L20 47Z"/>
    <path fill="#ffd477" stroke="none" d="M22 39L38 42V45L24 43ZM62 39L46 42V45L60 43Z"/>
    <path fill="#8995a2" d="M19 46L42 50L65 46L60 62L42 73L24 62Z"/>
    <path fill="#e4eced" stroke="none" d="M22 48L42 52V70L26 61Z"/>
    <path fill="#eab349" d="M38 17L42 13L46 17L45 47L42 53L39 47Z"/>
    <path d="M29 53L30 59M35 55L36 63M49 55L48 63M55 53L54 59"/>
    <path stroke="#ffca64" d="M8 75L30 68M76 75L54 68"/>`,
  rogue: `
    <path fill="#24443a" d="M4 82L12 64L27 57L58 57L74 65L80 82"/>
    <path fill="#25715d" d="M10 60L17 32Q22 9 44 6L65 19L75 60L52 72L30 70Z"/>
    <path fill="#53b087" stroke="none" d="M13 57L20 32Q24 12 44 8L31 26L26 46Z"/>
    <path fill="#101a22" stroke="#90d5a4" d="M19 52Q24 35 43 23Q63 37 66 54L49 68H33Z"/>
    <path fill="#ffda91" stroke="none" d="M26 40L39 44L37 48L30 47ZM59 40L46 44L48 48L55 47Z"/>
    <path fill="#325466" d="M25 54L42 48L61 54L53 68L38 72Z"/>
    <path fill="#378270" d="M15 54L42 64L66 52L61 69L38 79L19 68Z"/>
    <path stroke="#83dcaa" d="M20 59L40 67L58 60"/>
    <path fill="#f5bd59" d="M55 68L62 60L69 68L62 76Z"/>
    <path fill="#b9e8e4" d="M8 80L3 44L22 76Z"/>`,
  alchemist: `
    <path fill="#593e88" d="M6 82L17 64L12 46L34 51L63 47L72 66L78 82"/>
    <path fill="#c7865c" d="M21 37L24 55L42 69L60 54L63 32Z"/>
    <path fill="#e3d8fb" d="M18 45L10 30L21 31L15 14L32 20L42 4L49 18L67 10L63 25L75 24L64 48L55 32L39 27L27 33Z"/>
    <path fill="#f6edff" d="M22 49L34 57L42 51L51 57L61 49L55 65L42 76L29 66Z"/>
    <path stroke="#ffc362" stroke-width="5" d="M18 39H66"/>
    <g fill="#4e2c70" stroke="#efae54"><circle cx="30" cy="40" r="11"/><circle cx="54" cy="40" r="11"/></g>
    <path stroke="#eac2ff" stroke-width="4" d="M26 40L31 35M50 40L55 35"/>
    <path fill="#73e8b3" d="M10 54H20V63L29 75L26 81H5L2 75L11 63Z"/>
    <path stroke="#eaffce" d="M9 73L12 69"/>`,
};

export function heroPortrait(id: HeroClassId): string {
  const slot = { knight: 0, rogue: 1, alchemist: 2 }[id];
  if (!getRigAtlas()) {
    return `<svg class="hero-portrait" viewBox="0 0 84 82" aria-hidden="true">
    <g stroke="#19111a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${portraits[id]}</g>
  </svg>`;
  }
  return `<svg class="hero-portrait" viewBox="0 0 84 82" aria-hidden="true">
    <svg x="0" y="0" width="84" height="82" viewBox="${slot * 160 + 2} 2 156 188" preserveAspectRatio="xMidYMid slice">
      <image href="./assets/rig.webp" width="640" height="1152"/>
    </svg>
  </svg>`;
}
