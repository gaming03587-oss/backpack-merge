import type { ItemId } from '../types';

let defsInjected = false;

export function ensureItemArtDefs(): void {
  if (defsInjected || typeof document === 'undefined') return;
  if (document.getElementById('bm-item-art-defs')) {
    defsInjected = true;
    return;
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('id', 'bm-item-art-defs');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.style.pointerEvents = 'none';
  svg.innerHTML = `
    <defs>
      <linearGradient id="bm-steel-l" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#e3ddd0"/>
        <stop offset="48%" stop-color="#a5adb8"/>
        <stop offset="100%" stop-color="#65707d"/>
      </linearGradient>
      <linearGradient id="bm-steel-d" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#707c8a"/>
        <stop offset="55%" stop-color="#434d59"/>
        <stop offset="100%" stop-color="#242a30"/>
      </linearGradient>
      <linearGradient id="bm-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f5d67f"/>
        <stop offset="45%" stop-color="#c48e2c"/>
        <stop offset="100%" stop-color="#69430e"/>
      </linearGradient>
      <linearGradient id="bm-wood" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#966033"/>
        <stop offset="55%" stop-color="#61391a"/>
        <stop offset="100%" stop-color="#331c0b"/>
      </linearGradient>
      <linearGradient id="bm-leather" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#7a4323"/>
        <stop offset="100%" stop-color="#381a0b"/>
      </linearGradient>
      <linearGradient id="bm-shield-face" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#3f6b94"/>
        <stop offset="55%" stop-color="#23405e"/>
        <stop offset="100%" stop-color="#132436"/>
      </linearGradient>
      <linearGradient id="bm-aegis-face" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f7dc88"/>
        <stop offset="45%" stop-color="#c78b2a"/>
        <stop offset="100%" stop-color="#6e3e0c"/>
      </linearGradient>
      <linearGradient id="bm-potion-red" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e84d45"/>
        <stop offset="48%" stop-color="#a61e19"/>
        <stop offset="100%" stop-color="#520b0b"/>
      </linearGradient>
      <linearGradient id="bm-blood-liq" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ff4778"/>
        <stop offset="45%" stop-color="#a81340"/>
        <stop offset="100%" stop-color="#45051b"/>
      </linearGradient>
      <radialGradient id="bm-potion-glass" cx="30%" cy="28%" r="68%">
        <stop offset="0%" stop-color="#f0d2c8" stop-opacity="0.32"/>
        <stop offset="55%" stop-color="#7a2c2c" stop-opacity="0.1"/>
        <stop offset="100%" stop-color="#1f0606" stop-opacity="0.48"/>
      </radialGradient>
      <radialGradient id="bm-poison-orb" cx="35%" cy="32%" r="66%">
        <stop offset="0%" stop-color="#b5f5b9"/>
        <stop offset="42%" stop-color="#42bd4c"/>
        <stop offset="82%" stop-color="#1a6323"/>
        <stop offset="100%" stop-color="#0b2e10"/>
      </radialGradient>
      <linearGradient id="bm-venom-blade" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#9ff5a6"/>
        <stop offset="45%" stop-color="#3ab549"/>
        <stop offset="100%" stop-color="#144d1d"/>
      </linearGradient>
      <linearGradient id="bm-fire-blade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff0a6"/>
        <stop offset="40%" stop-color="#ff8c24"/>
        <stop offset="85%" stop-color="#cc2e14"/>
        <stop offset="100%" stop-color="#6b1008"/>
      </linearGradient>
      <radialGradient id="bm-fire-core" cx="44%" cy="42%" r="58%">
        <stop offset="0%" stop-color="#fff4b8"/>
        <stop offset="38%" stop-color="#ff9926"/>
        <stop offset="74%" stop-color="#cc3314"/>
        <stop offset="100%" stop-color="#4d0b06"/>
      </radialGradient>
      <linearGradient id="bm-rune-stone" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5a4769"/>
        <stop offset="55%" stop-color="#362840"/>
        <stop offset="100%" stop-color="#1c1324"/>
      </linearGradient>
      <linearGradient id="bm-ruby" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#eb6a63"/>
        <stop offset="50%" stop-color="#b01e19"/>
        <stop offset="100%" stop-color="#4d0909"/>
      </linearGradient>
      <linearGradient id="bm-ivory" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f7efe1"/>
        <stop offset="55%" stop-color="#ccb99d"/>
        <stop offset="100%" stop-color="#7d6452"/>
      </linearGradient>
      <linearGradient id="bm-edge" x1="0" y1="0" x2="0.35" y2="1">
        <stop stop-color="#fff5d6"/>
        <stop offset=".36" stop-color="#c1d6e5"/>
        <stop offset=".48" stop-color="#fffef5"/>
        <stop offset="1" stop-color="#8da2b6"/>
      </linearGradient>
      <radialGradient id="bm-amber-halo">
        <stop stop-color="#ffac32" stop-opacity=".54"/>
        <stop offset="1" stop-color="#ff7614" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="bm-venom-halo">
        <stop stop-color="#63ee73" stop-opacity=".5"/>
        <stop offset="1" stop-color="#42bd4c" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="bm-blood-halo">
        <stop stop-color="#ff2744" stop-opacity=".55"/>
        <stop offset="1" stop-color="#cd1734" stop-opacity="0"/>
      </radialGradient>
    </defs>
  `;
  document.body.appendChild(svg);
  defsInjected = true;
}

const INK = '#160d07';

/**
 * Единый стилизованный векторный арт для всех 16 предметов.
 * ViewBox соответствует реальной форме предмета в сетке:
 * - 1×1: 64×64
 * - 1×2 (вертикальные): 64×128
 * - 2×1 (горизонтальные): 128×64
 * - 2×2 (крупные): 128×128
 */
export function getItemArtSvg(defId: ItemId): string {
  switch (defId) {
    /* ==================== 1×2 ВЕРТИКАЛЬНЫЕ ==================== */
    case 'sword':
      return `<svg class="item-svg item-svg-tall" viewBox="0 0 64 128" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <polygon points="32,8 23,24 25,86 32,86" fill="url(#bm-steel-l)" stroke-width="2"/>
          <polygon points="32,8 41,24 39,86 32,86" fill="url(#bm-steel-d)" stroke-width="2"/>
          <line x1="32" y1="18" x2="32" y2="82" stroke="#ebe4d5" stroke-width="1.4" opacity="0.6"/>
          <path d="M12 84 L52 84 C55 84 55 92 50 92 L14 92 C9 92 9 84 12 84 Z" fill="url(#bm-gold)" stroke-width="2"/>
          <circle cx="32" cy="88" r="3.6" fill="url(#bm-ruby)" stroke-width="1.4"/>
          <rect x="28" y="92" width="8" height="20" rx="2" fill="url(#bm-leather)" stroke-width="2"/>
          <circle cx="32" cy="116" r="6" fill="url(#bm-gold)" stroke-width="2"/>
          <path d="M32 11L25 25L27 82" stroke="url(#bm-edge)" stroke-width="2.4" fill="none"/>
          <path d="M26 42l12-10v9L26 51zm0 14 12-10v3L26 59z" fill="#edfaff" stroke="none" opacity=".34"/>
          <path d="M13 86h13m12 0h12" stroke="#ffe59a" stroke-width="2"/>
          <circle cx="31" cy="87" r="1.3" fill="#ffd7a3" stroke="none"/>
          <path d="M29 98l6-2m-6 8 6-2m-6 8 6-2" stroke="#cf9054" stroke-width="1.7"/>
          <path d="M29 115q1-3 5-2" stroke="#ffedaa" stroke-width="1.8" fill="none"/>
        </g>
      </svg>`;

    case 'flame_blade':
      return `<svg class="item-svg item-svg-tall" viewBox="0 0 64 128" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <ellipse cx="32" cy="48" rx="24" ry="40" fill="url(#bm-amber-halo)"/>
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M22 78 C12 62 18 44 22 30 C16 38 14 26 24 14 C28 10 30 6 32 6 C35 12 42 18 40 28 C46 24 50 38 44 50 C50 56 48 70 42 78 Z" fill="#d94214" stroke-width="1.6" opacity="0.85"/>
          <polygon points="32,10 23,26 25,84 32,84" fill="url(#bm-fire-blade)" stroke-width="2"/>
          <polygon points="32,10 41,26 39,84 32,84" fill="#b3240e" stroke-width="2"/>
          <line x1="32" y1="18" x2="32" y2="80" stroke="#fff2b3" stroke-width="2" opacity="0.8"/>
          <path d="M11 83 L24 80 L32 84 L40 80 L53 83 L48 92 L16 92 Z" fill="url(#bm-gold)" stroke-width="2"/>
          <circle cx="32" cy="87" r="4" fill="url(#bm-fire-core)" stroke-width="1.4"/>
          <rect x="28" y="92" width="8" height="20" rx="2" fill="url(#bm-leather)" stroke-width="2"/>
          <circle cx="32" cy="116" r="6" fill="url(#bm-gold)" stroke-width="2"/>
          <path d="M22 65Q14 52 21 41Q19 50 22 51M43 69Q48 60 43 53L42 61M43 44L45 33L42 38" fill="#ffb02d" stroke="none"/>
          <path d="M25 29L32 14L27 43L26 74" fill="#ffe875" stroke="none"/>
          <path d="M15 85l9-2 4 2m9 0 4-2 8 2" stroke="#ffed91" stroke-width="2" fill="none"/>
          <path d="M29 98l6-2m-6 8 6-2m-6 8 6-2" stroke="#cf9054" stroke-width="1.7"/>
          <path d="M29 115q1-3 5-2" stroke="#ffedaa" stroke-width="1.8" fill="none"/>
        </g>
      </svg>`;

    case 'shield':
      return `<svg class="item-svg item-svg-tall" viewBox="0 0 64 128" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M32 10 L10 22 L10 74 C10 98 20 112 32 118 C44 112 54 98 54 74 L54 22 Z" fill="url(#bm-steel-d)" stroke-width="2.2"/>
          <path d="M32 15 L14 25 L14 73 C14 94 22 107 32 112 C42 107 50 94 50 73 L50 25 Z" fill="url(#bm-gold)" stroke-width="1.5"/>
          <path d="M32 20 L18 28 L18 72 C18 90 24 101 32 106 C40 101 46 90 46 72 L46 28 Z" fill="url(#bm-shield-face)" stroke-width="1.6"/>
          <path d="M32 20 L32 106 C40 101 46 90 46 72 L46 28 Z" fill="#0b1624" opacity="0.38" stroke="none"/>
          <path d="M32 24 L32 101 M21 58 L43 58" stroke="#c99332" stroke-width="3" opacity="0.6"/>
          <circle cx="32" cy="58" r="9" fill="url(#bm-gold)" stroke-width="1.8"/>
          <circle cx="32" cy="58" r="3.8" fill="url(#bm-steel-l)" stroke-width="1.2"/>
        </g>
      </svg>`;

    case 'poison_staff':
      return `<svg class="item-svg item-svg-tall" viewBox="0 0 64 128" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="34" cy="28" r="28" fill="url(#bm-venom-halo)"/>
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M29 120 C31 94 31 68 33 42" stroke="${INK}" stroke-width="10"/>
          <path d="M29 120 C31 94 31 68 33 42" stroke="url(#bm-wood)" stroke-width="6"/>
          <path d="M22 44 C14 32 18 12 33 10 C48 10 52 28 44 40 C38 48 27 48 22 44" fill="none" stroke="${INK}" stroke-width="8"/>
          <path d="M22 44 C14 32 18 12 33 10 C48 10 52 28 44 40 C38 48 27 48 22 44" fill="none" stroke="url(#bm-wood)" stroke-width="4.5"/>
          <circle cx="34" cy="27" r="11" fill="url(#bm-poison-orb)" stroke-width="2"/>
          <circle cx="30" cy="23" r="3" fill="#c7fccb" stroke="none" opacity="0.72"/>
          <rect x="27" y="44" width="11" height="5" rx="2" fill="url(#bm-gold)" stroke-width="1.6"/>
          <circle cx="29" cy="120" r="4.5" fill="url(#bm-gold)" stroke-width="1.8"/>
          <path d="M19 32Q16 14 32 9M30 53L28 114" stroke="#d79550" stroke-width="2" fill="none"/>
          <path d="M27 54h10M26 83l8 1m-8 12 8 1" stroke="#f6c965" stroke-width="3"/>
          <path d="M27 87l6 2m-6 2 6 2" stroke="#bf7640" stroke-width="2"/>
          <path d="M35 35Q42 35 42 27" stroke="#79f47c" stroke-width="2" fill="none"/>
        </g>
      </svg>`;

    case 'bow':
      return `<svg class="item-svg item-svg-tall" viewBox="0 0 64 128" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M22 12 C52 28 52 100 22 116" fill="none" stroke="${INK}" stroke-width="10"/>
          <path d="M22 12 C52 28 52 100 22 116" fill="none" stroke="url(#bm-wood)" stroke-width="6"/>
          <line x1="22" y1="14" x2="22" y2="114" stroke="#d1c2a7" stroke-width="1.8"/>
          <circle cx="22" cy="13" r="3.2" fill="url(#bm-gold)" stroke-width="1.5"/>
          <circle cx="22" cy="115" r="3.2" fill="url(#bm-gold)" stroke-width="1.5"/>
          <rect x="40" y="56" width="8" height="16" rx="3" fill="url(#bm-leather)" stroke-width="1.8"/>
          <rect x="12" y="62.4" width="42" height="3.2" fill="url(#bm-gold)" stroke="none"/>
          <polygon points="60,64 49,58 51,64 49,70" fill="url(#bm-steel-l)" stroke-width="1.7"/>
          <polygon points="8,64 18,58 15,64 18,70" fill="#b82c25" stroke-width="1.3"/>
          <path d="M26 17Q39 28 42 52M42 76Q39 101 26 111" fill="none" stroke="#d68c49" stroke-width="2.5"/>
          <path d="M38 35l5-2m-5 60 5 2M41 54h7m-7 20h7" stroke="#ffd076" stroke-width="3"/>
          <path d="M17 63H49" stroke="#ffe194" stroke-width="1.6"/>
          <path d="M51 60L59 64H52Z" fill="#fff" stroke="none"/>
        </g>
      </svg>`;

    /* ==================== 2×1 ГОРИЗОНТАЛЬНЫЕ ==================== */
    case 'axe':
      return `<svg class="item-svg item-svg-wide" viewBox="0 0 128 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <line x1="14" y1="34" x2="108" y2="34" stroke="${INK}" stroke-width="10"/>
          <rect x="14" y="31" width="94" height="6" fill="url(#bm-wood)" stroke="none"/>
          <path d="M74 10 C94 8 112 18 114 34 C112 50 94 58 74 56 C80 46 82 20 74 10 Z" fill="url(#bm-steel-d)" stroke-width="2.2"/>
          <path d="M96 12 C108 16 114 25 114 34 C114 43 108 51 96 55 C103 45 103 22 96 12 Z" fill="url(#bm-steel-l)" stroke-width="1.6"/>
          <path d="M76 22 C64 20 56 26 54 34 C56 42 64 48 76 46 Z" fill="url(#bm-steel-d)" stroke-width="2"/>
          <rect x="74" y="25" width="12" height="18" rx="2.5" fill="url(#bm-gold)" stroke-width="1.8"/>
          <rect x="22" y="29" width="16" height="10" rx="2" fill="url(#bm-leather)" stroke-width="1.6"/>
          <circle cx="13" cy="34" r="5" fill="url(#bm-gold)" stroke-width="1.8"/>
          <path d="M99 15Q126 34 99 52Q119 34 99 15" fill="url(#bm-edge)" stroke="none"/>
          <path d="M79 12Q96 13 99 22L82 18ZM57 33Q61 24 72 24L72 27Z" fill="#adc2ce" stroke="none"/>
          <path d="M27 31l-2 6m8-6-2 6m9-5h12" stroke="#d49252" stroke-width="1.8"/>
          <circle cx="80" cy="34" r="3" fill="#ffe199" stroke-width="1.5"/>
        </g>
      </svg>`;

    /* ==================== 2×2 КРУПНЫЕ ==================== */
    case 'greatsword':
      return `<svg class="item-svg item-svg-big" viewBox="0 0 128 128" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="64" cy="64" r="62" fill="url(#bm-amber-halo)" opacity=".55"/>
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <polygon points="112,14 86,20 34,72 48,86 102,32" fill="url(#bm-steel-l)" stroke-width="2.8"/>
          <polygon points="112,14 102,32 48,86 58,96 110,44" fill="url(#bm-steel-d)" stroke-width="2.8"/>
          <line x1="98" y1="28" x2="52" y2="74" stroke="#f7f2e4" stroke-width="2.2" opacity="0.65"/>
          <path d="M22 62 L66 106 C70 110 62 116 56 112 L16 72 C12 68 18 58 22 62 Z" fill="url(#bm-gold)" stroke-width="2.8"/>
          <circle cx="42" cy="86" r="6.5" fill="url(#bm-ruby)" stroke-width="2"/>
          <line x1="34" y1="94" x2="16" y2="112" stroke="${INK}" stroke-width="13"/>
          <line x1="34" y1="94" x2="16" y2="112" stroke="url(#bm-leather)" stroke-width="8"/>
          <circle cx="15" cy="113" r="8" fill="url(#bm-gold)" stroke-width="2.6"/>
          <path d="M38 72L87 23L108 17L89 27L41 75Z" fill="url(#bm-edge)" stroke="none"/>
          <path d="M66 43L83 54L90 47L73 36ZM61 48L78 59L80 57L63 46Z" fill="#fffdfa" opacity=".34" stroke="none"/>
          <path d="M21 65L36 80M49 92L63 106" stroke="#ffe393" stroke-width="3"/>
          <path d="M22 102l5 2m0-7 5 2" stroke="#ca8950" stroke-width="2.3"/>
          <circle cx="40" cy="84" r="2" fill="#ffdbb4" stroke="none"/>
        </g>
      </svg>`;

    case 'aegis':
      return `<svg class="item-svg item-svg-big" viewBox="0 0 128 128" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="64" cy="64" r="50" fill="#f5cc66" opacity="0.2"/>
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M64 10 L18 28 L18 68 C18 98 38 114 64 120 C90 114 110 98 110 68 L110 28 Z" fill="url(#bm-gold)" stroke-width="3"/>
          <path d="M64 18 L26 33 L26 67 C26 92 43 106 64 112 C85 106 102 92 102 67 L102 33 Z" fill="url(#bm-aegis-face)" stroke-width="2.2"/>
          <path d="M64 18 L64 112 C85 106 102 92 102 67 L102 33 Z" fill="#522c06" opacity="0.28" stroke="none"/>
          <path d="M64 28 L42 54 L56 54 L56 96 L72 96 L72 54 L86 54 Z" fill="#fff3c4" opacity="0.72" stroke-width="2"/>
          <circle cx="64" cy="60" r="13" fill="url(#bm-ruby)" stroke-width="2.4"/>
          <circle cx="60" cy="56" r="4" fill="#ffb8b3" stroke="none" opacity="0.7"/>
        </g>
      </svg>`;

    /* ==================== 1×1 КВАДРАТНЫЕ ==================== */
    case 'dagger':
      return `<svg class="item-svg" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M51 11 C42 13 31 22 23 34 L27 38 C36 28 45 20 51 11 Z" fill="url(#bm-steel-l)" stroke-width="1.9"/>
          <path d="M51 11 C45 20 36 28 27 38 L31 41 C41 32 49 23 51 11 Z" fill="url(#bm-steel-d)" stroke-width="1.9"/>
          <path d="M19 32 C23 35 28 40 32 45 L29 47 C24 43 20 39 17 35 Z" fill="url(#bm-gold)" stroke-width="1.9"/>
          <path d="M22 42 L11 53" stroke="${INK}" stroke-width="7.4"/>
          <path d="M22 42 L11 53" stroke="url(#bm-leather)" stroke-width="4.4"/>
          <circle cx="11" cy="53" r="3.8" fill="url(#bm-poison-orb)" stroke-width="1.5"/>
          <path d="M24.5 34Q35 19 48 13L38 21L26 36Z" fill="url(#bm-edge)" stroke="none"/>
          <path d="M31 27L37 29L40 26L34 24Z" fill="#fff" opacity=".36" stroke="none"/>
          <path d="M19 34L29 44M15 46l3 1m0-4 3 1" stroke="#ffda87" stroke-width="1.2"/>
        </g>
      </svg>`;

    case 'venom_fang':
      return `<svg class="item-svg" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="34" cy="30" r="29" fill="url(#bm-venom-halo)"/>
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M53 9 C42 12 31 21 22 33 L28 39 C38 29 47 21 53 9 Z" fill="url(#bm-venom-blade)" stroke-width="2"/>
          <path d="M46 16 C39 22 32 28 26 35" stroke="#d4ffd9" stroke-width="1.5" opacity="0.7" fill="none"/>
          <path d="M18 31 L33 46 L29 49 L15 35 Z" fill="url(#bm-gold)" stroke-width="1.8"/>
          <path d="M21 43 L11 53" stroke="${INK}" stroke-width="7.4"/>
          <path d="M21 43 L11 53" stroke="url(#bm-leather)" stroke-width="4.4"/>
          <circle cx="48" cy="24" r="2.6" fill="#70ff7c" stroke-width="1"/>
          <circle cx="44" cy="33" r="2" fill="#70ff7c" stroke-width="1"/>
          <path d="M24 33Q34 19 50 11L38 21L26 35Z" fill="#bcffaf" stroke="none"/>
          <path d="M19 33L31 45M14 47l3 1m0-4 3 1" stroke="#ffe295" stroke-width="1.3"/>
          <circle cx="11" cy="53" r="3.4" fill="url(#bm-poison-orb)" stroke-width="1.5"/>
        </g>
      </svg>`;

    case 'potion':
      return `<svg class="item-svg" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <rect x="25" y="7" width="14" height="8" rx="2.5" fill="url(#bm-wood)" stroke-width="1.8"/>
          <rect x="23" y="14" width="18" height="4.5" rx="2" fill="url(#bm-gold)" stroke-width="1.6"/>
          <path d="M26 18.5 L38 18.5 L38 24 L49 38 C53 45 48 56 38 56 L26 56 C16 56 11 45 15 38 L26 24 Z" fill="#241213" stroke-width="2"/>
          <path d="M18 39 C24 36 30 41 37 38 C42 36 46 38 47.5 40 C50 45.5 46 53 38 53 L26 53 C18 53 14.5 45.5 18 39 Z" fill="url(#bm-potion-red)" stroke="none"/>
          <path d="M26 18.5 L38 18.5 L38 24 L49 38 C53 45 48 56 38 56 L26 56 C16 56 11 45 15 38 L26 24 Z" fill="url(#bm-potion-glass)" stroke-width="1.9"/>
          <path d="M21 41 C19.5 44.5 21.5 48.5 24.5 49.5" fill="none" stroke="#f0a8a3" stroke-width="2.2" opacity="0.5"/>
        </g>
      </svg>`;

    case 'blood_elixir':
      return `<svg class="item-svg" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="32" cy="36" r="22" fill="#e02664" opacity="0.25"/>
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M18 14 C23 11 28 13 32 16 C36 13 41 11 46 14 L42 20 L22 20 Z" fill="url(#bm-gold)" stroke-width="1.8"/>
          <polygon points="24,20 40,20 51,38 38,57 26,57 13,38" fill="#240b16" stroke-width="2"/>
          <polygon points="16,38 48,38 37,54 27,54" fill="url(#bm-blood-liq)" stroke="none"/>
          <polygon points="24,20 40,20 51,38 38,57 26,57 13,38" fill="url(#bm-potion-glass)" stroke-width="1.9"/>
          <circle cx="32" cy="44" r="3.5" fill="#ff8ab0" stroke="none" opacity="0.72"/>
        </g>
      </svg>`;

    case 'power_rune':
      return `<svg class="item-svg" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="32" cy="32" r="22" fill="#e8b848" opacity="0.18"/>
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <polygon points="32,6 52,22 46,54 18,54 12,22" fill="url(#bm-rune-stone)" stroke-width="2"/>
          <polygon points="32,6 52,22 46,54 32,54" fill="#100917" opacity="0.35" stroke="none"/>
          <path d="M32 16 L32 47 M22 26 L32 16 L42 26 M23 39 L32 47 L41 39 M25 32.5 L39 32.5" fill="none" stroke="#1b1221" stroke-width="5"/>
          <path d="M32 16 L32 47 M22 26 L32 16 L42 26 M23 39 L32 47 L41 39 M25 32.5 L39 32.5" fill="none" stroke="url(#bm-gold)" stroke-width="2.8"/>
          <circle cx="32" cy="32.5" r="2.6" fill="#fff0b8" stroke="none"/>
        </g>
      </svg>`;

    case 'helm':
      return `<svg class="item-svg" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M16 32 C16 15 24 9 32 9 C40 9 48 15 48 32 L50 48 L39 54 L32 51 L25 54 L14 48 Z" fill="url(#bm-steel-d)" stroke-width="2"/>
          <path d="M19 30 C19 16 25 11 32 11 C36 11 38 14 38 30 L32 49 L18 46 Z" fill="url(#bm-steel-l)" stroke-width="1.2"/>
          <path d="M32 8 L32 52" stroke="url(#bm-gold)" stroke-width="3.2"/>
          <path d="M19 29 L45 29 L43 35 L34 36 L34 45 L30 45 L30 36 L21 35 Z" fill="#120b08" stroke-width="1.5"/>
          <path d="M15 31 L49 31" stroke="url(#bm-gold)" stroke-width="2"/>
        </g>
      </svg>`;

    case 'vamp_fang':
      return `<svg class="item-svg" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="32" cy="34" r="30" fill="url(#bm-blood-halo)"/>
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M22 14 C25 32 29 45 37 56 C41 44 42 29 40 14 C35 12 27 12 22 14 Z" fill="url(#bm-ivory)" stroke-width="2"/>
          <path d="M31 38 C33 44 35 50 37 56 C39 49 40 42 40 36 C37 38 34 38 31 38 Z" fill="url(#bm-potion-red)" stroke="none"/>
          <path d="M20 15 C25 11 37 11 42 15 L40 23 C35 20 27 20 22 23 Z" fill="url(#bm-steel-d)" stroke-width="1.8"/>
          <circle cx="31" cy="17" r="3.2" fill="url(#bm-ruby)" stroke-width="1.4"/>
          <path d="M26 23Q29 36 34 43L29 23Z" fill="#fff6d8" stroke="none"/>
          <path d="M22 15l5-1m8 0 5 1" stroke="#f8cb79" stroke-width="1.5"/>
          <circle cx="30" cy="16" r="1" stroke="none" fill="#ffdfc7"/>
        </g>
      </svg>`;

    case 'fire_orb':
      return `<svg class="item-svg" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="32" cy="34" r="31" fill="url(#bm-amber-halo)"/>
        <g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
          <path d="M18 39 C12 28 20 18 26 14 C25 21 29 22 32 10 C39 17 44 21 43 27 C49 24 52 33 46 42 C41 51 23 51 18 39 Z" fill="#d94214" stroke-width="1.8"/>
          <circle cx="32" cy="35" r="15" fill="url(#bm-fire-core)" stroke-width="2"/>
          <path d="M26 30 C28 24 35 24 37 30 C39 36 33 41 28 38" fill="none" stroke="#fff5c2" stroke-width="2" opacity="0.72"/>
          <circle cx="20" cy="18" r="2" fill="#ffcc4d" stroke="none"/>
          <circle cx="46" cy="16" r="1.6" fill="#ff9e3d" stroke="none"/>
          <path d="M19 26L24 19L24 22M30 19L33 14L38 20" fill="#ffbb34" stroke="none"/>
          <path d="M21 34Q22 26 30 24M35 47Q42 45 44 38" stroke="#ffc450" fill="none" stroke-width="1.6"/>
          <circle cx="26" cy="29" r="2.1" fill="#fffae4" stroke="none"/>
        </g>
      </svg>`;
  }
}
