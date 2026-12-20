// ---------------------------------------------------------------------------
// SVG illustrations: water softener (resin column + brine tank with salt bed)
// and mini-card progress ring
// ---------------------------------------------------------------------------
import { clamp } from "./helpers.js";

// Width of the header scene: the softener, then one cartridge per filter (up to 4) and the reverse osmosis reservoir.
export const WS_CART_STEP = 20;
export const softenerArtWidth = (filters = [], ro = false) => {
  const n = Math.min(filters.length, 4);
  return 114 + (n ? n * WS_CART_STEP + 2 : 0) + (ro ? 36 : 0);
};

// Filter cartridges beside the softener (light body, blue head, alert tint when due) and the reverse osmosis
// reservoir with its faucet.
const filterCartsSvg = (filters, ro) => {
  const n = Math.min(filters.length, 4);
  let x = 112;
  let out = "";
  if (n) {
    out += `<path d="M 106 21 H ${x + n * WS_CART_STEP - 4}" fill="none" stroke="var(--ws-pipe)" stroke-width="2.4" stroke-linecap="round"/>`;
    for (let i = 0; i < n; i++) {
      const f = filters[i];
      const lvl = f.level === "due" ? "due" : f.level === "soon" ? "soon" : "ok";
      out += `<g class="ws-cart ${lvl}">
        <rect x="${x}" y="24" width="16" height="40" rx="6" class="ws-cart-body" stroke-width="1.3"/>
        <rect x="${x - 2}" y="18" width="20" height="7" rx="2" class="ws-cart-head"/>
      </g>`;
      x += WS_CART_STEP;
    }
    x += 2;
  }
  if (ro) {
    const rx = n ? x : 112;
    out += `<g class="ws-ro">
      <rect x="${rx}" y="26" width="22" height="38" rx="11" fill="var(--ws-ro)" stroke="var(--ws-stroke)" stroke-width="1.3"/>
      <rect x="${rx + 1.5}" y="46" width="19" height="16.5" rx="9" fill="var(--ws-water)" opacity=".8"/>
      <path d="M ${rx + 26} 30 V 14 H ${rx + 32}" fill="none" stroke="var(--ws-pipe)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${rx + 33}" cy="17.5" r="2.2" fill="var(--ws-water)"/>
    </g>`;
  }
  return out;
};

export const softenerArtSvg = (model, { width, height = 68, animate = true, filters = [], ro = false } = {}) => {
  width = width ?? softenerArtWidth(filters, ro);
  const pct = model.pct === null ? 0 : clamp(model.pct, 0, 100);
  const regen = !!(model.isRegenerating && animate);
  // Resin column on the left (x=10..34), brine tank on the right (x=40..104)
  const tankX = 40;
  const tankY = 12;
  const tankW = 64;
  const tankH = 52;
  const innerH = tankH - 8;
  const saltH = Math.round((innerH * pct) / 100);
  const saltY = tankY + tankH - 4 - saltH;
  const clipId = "ws-brine-clip";

  const droplets = regen
    ? `
      <g class="ws-flow">
        <circle cx="22" cy="52" r="2.2" fill="var(--ws-water)" class="ws-d1"/>
        <circle cx="18" cy="40" r="1.8" fill="var(--ws-water)" class="ws-d2"/>
        <circle cx="26" cy="30" r="2.0" fill="var(--ws-water)" class="ws-d3"/>
      </g>
    `
    : "";

  // Subtle crystalline facets near the top of the salt bed
  const crystals =
    pct > 6
      ? `
      <polygon points="${tankX + 6},${saltY + 3} ${tankX + 14},${saltY} ${tankX + 20},${saltY + 4}" fill="var(--ws-salt-hi)" opacity="0.85"/>
      <polygon points="${tankX + 24},${saltY + 4} ${tankX + 33},${saltY - 1} ${tankX + 42},${saltY + 3}" fill="var(--ws-salt-hi)" opacity="0.75"/>
      <polygon points="${tankX + 44},${saltY + 3} ${tankX + 52},${saltY + 0.5} ${tankX + 58},${saltY + 4}" fill="var(--ws-salt-hi)" opacity="0.85"/>
    `
      : "";

  return `<svg class="art-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">
    <defs>
      <clipPath id="${clipId}">
        <rect x="${tankX + 3}" y="${tankY + 4}" width="${tankW - 6}" height="${innerH}" rx="4"/>
      </clipPath>
    </defs>

    <!-- Connecting pipe between valve head and brine tank -->
    <path d="M 30 14 H 46 V 20" fill="none" stroke="var(--ws-pipe)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>

    <!-- Resin cylinder & valve head -->
    <rect x="13" y="6" width="18" height="10" rx="3" fill="var(--ws-valve)" stroke="var(--ws-stroke)" stroke-width="1.2"/>
    <circle cx="22" cy="11" r="2.5" fill="${model.isRegenerating ? "var(--ws-water)" : "var(--ws-led)"}" class="${regen ? "ws-led-pulse" : ""}"/>
    <rect x="12" y="16" width="20" height="48" rx="6" fill="var(--ws-tank)" stroke="var(--ws-stroke)" stroke-width="1.4"/>
    <rect x="15" y="20" width="14" height="40" rx="4" fill="var(--ws-resin)" opacity="0.28"/>
    ${droplets}

    <!-- Brine tank lid -->
    <rect x="${tankX - 2}" y="${tankY - 4}" width="${tankW + 4}" height="6" rx="2.5" fill="var(--ws-valve)" stroke="var(--ws-stroke)" stroke-width="1.2"/>

    <!-- Brine tank body -->
    <rect x="${tankX}" y="${tankY}" width="${tankW}" height="${tankH}" rx="6" fill="var(--ws-tank)" stroke="var(--ws-stroke)" stroke-width="1.5"/>

    <!-- Salt bed fill -->
    <g clip-path="url(#${clipId})">
      ${
        pct > 0
          ? `
        <rect x="${tankX + 3}" y="${saltY}" width="${tankW - 6}" height="${saltH + 4}" fill="var(--ws-salt)"/>
        <rect x="${tankX + 3}" y="${saltY}" width="${tankW - 6}" height="3" fill="var(--ws-salt-hi)" opacity="0.7"/>
        ${crystals}
        <circle cx="${tankX + 16}" cy="${Math.min(tankY + tankH - 7, saltY + 10)}" r="1.2" fill="var(--ws-salt-dot)" opacity="0.45"/>
        <circle cx="${tankX + 36}" cy="${Math.min(tankY + tankH - 8, saltY + 14)}" r="1.4" fill="var(--ws-salt-dot)" opacity="0.4"/>
        <circle cx="${tankX + 49}" cy="${Math.min(tankY + tankH - 6, saltY + 8)}" r="1.1" fill="var(--ws-salt-dot)" opacity="0.45"/>
      `
          : ""
      }
    </g>

    <!-- Brine tank level guide ticks -->
    <line x1="${tankX + tankW - 11}" y1="${tankY + 16}" x2="${tankX + tankW - 5}" y2="${tankY + 16}" stroke="var(--ws-stroke)" stroke-width="1" opacity="0.45"/>
    <line x1="${tankX + tankW - 14}" y1="${tankY + 29}" x2="${tankX + tankW - 5}" y2="${tankY + 29}" stroke="var(--ws-stroke)" stroke-width="1" opacity="0.45"/>
    <line x1="${tankX + tankW - 11}" y1="${tankY + 42}" x2="${tankX + tankW - 5}" y2="${tankY + 42}" stroke="var(--ws-stroke)" stroke-width="1" opacity="0.45"/>
    ${filterCartsSvg(filters, ro)}
  </svg>`;
};

export const ringGaugeSvg = (pct) => {
  const r = 15;
  const circ = 2 * Math.PI * r;
  const val = pct === null ? 0 : clamp(pct, 0, 100);
  const dash = (val / 100) * circ;
  return `<svg width="40" height="40" viewBox="0 0 40 40" class="ring-svg" aria-hidden="true">
    <circle cx="20" cy="20" r="${r}" class="ring-track"/>
    <circle cx="20" cy="20" r="${r}" class="ring-val" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}"/>
  </svg>`;
};
