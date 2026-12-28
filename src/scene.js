// ---------------------------------------------------------------------------
// The room of the illustrated header: a tiled basement
// ---------------------------------------------------------------------------

const sceneR = (x, y, w, h, fill, r = 0, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${r ? ` rx="${r}"` : ""} ${extra}/>`;
const sceneP = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
const sceneL = (d, stroke, w = 1, extra = "") =>
  `<path d="${d}" stroke="${stroke}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const sceneO = (x, y, r, fill, extra = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const sceneSeq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");

// Behind the title, up to the softener (drawn apart, `artW` px wide, 10 px from the right end): bags of salt, a glass of
// clear water on a stool, the water pipe with its valve along the ceiling, down to the softener's head and out to the
// house. While the softener regenerates, water runs in the pipe.
export const basementSvg = (model, artW, { animate = true, night = false } = {}) => {
  const k = (day, dark) => (night ? dark : day);
  // The softener's valve head: 22 px in its drawing, 21 px under the ceiling
  const left = 590 - artW;
  const pipe = `M${left - 124} 8H${left + 18}V20`;
  const out = `M${left + 27} 20V8H600`;
  const sack = ([x, y]) =>
    sceneP(`M${x} ${y + 1}q-2 6 0 13h34q2 -7 0 -13q-17 -4 -34 0Z`, k("#fff", "#b9c5d1"), 'stroke="#b9c9d8" stroke-width=".8"') +
    sceneR(x + 7, y + 3, 20, 7.5, "#2f8fd8", 1) +
    `<text x="${x + 17}" y="${y + 9}" text-anchor="middle" font-size="5.8" font-weight="700" fill="#fff">SALT</text>`;
  const s = left - 34;
  return `<svg class="bg" viewBox="0 0 600 83" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    ${sceneL(`${pipe}${out}`, k("#5a9fd8", "#4f8fc8"), 4.5)}${sceneL(`M${left - 124} 7H${left + 14}M${left + 30} 7H600`, k("#bfe0fb", "#a9d0ff"), 1.2)}
    ${model.isRegenerating ? `<path class="${animate ? "ws-run" : ""}" d="${pipe}" fill="none" stroke="#e8f7ff" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="4 8"/>` : ""}
    ${sceneO(left - 40, 8, 5, "#e5383b")}${sceneL(`M${left - 45} 8h10M${left - 40} 3v10`, "#fff", 1)}
    ${[[left - 116, 69], [left - 79, 69], [left - 98, 56]].map(sack).join("")}
    ${sceneR(s, 60, 28, 3.5, k("#e3c49a", "#8b6a45"), 1)}${sceneL(`M${s + 4} 64L${s + 2} 82M${s + 24} 64L${s + 26} 82M${s + 3} 74H${s + 25}`, k("#c99a68", "#6b4d35"), 2.4)}
    ${sceneP(`M${s + 8} 45h12l-1.5 15h-9Z`, k("#dff3ff", "#8fb0c8"), 'stroke="#8fb8d0" stroke-width=".9"')}${sceneP(`M${s + 9} 50h10l-1 9.5h-8Z`, "#6cbcf5")}${sceneO(s + 12.5, 55, 0.9, "#fff", `class="${animate ? "ws-bub" : ""}"`)}${sceneO(s + 15.5, 53, 0.9, "#fff", `class="${animate ? "ws-bub late" : ""}"`)}
  </svg>`;
};

// Without a softener: under a kitchen sink, the cupboard open on its cartridge. The media gets darker as it wears out,
// the head takes the colour of its level.
export const sinkSvg = ({ level, life }, { night = false } = {}) => {
  const k = (day, dark) => (night ? dark : day);
  const head = { due: "#d64545", soon: "#e08a1e" }[level] ?? "#2f8fd8";
  const worn = (0.35 + 0.6 * (1 - (life ?? 1))).toFixed(2);
  const wood = k("#c3a67c", "#3f3124");
  const door = `fill="${k("#efdfc6", "#6d563f")}" stroke="${wood}"`;
  const steel = k("#a9b5c1", "#5b6b7c");
  return `<svg class="bg" viewBox="0 0 600 83" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    ${sceneR(200, 26, 400, 5, k("#c9ced6", "#59677a"))}${sceneR(200, 31, 400, 52, k("#e6d2b5", "#5a4633"))}
    <g transform="translate(370 0)">
      ${sceneL("M20 31V83M212 31V83", wood, 1.4)}${sceneR(80, 33, 114, 50, k("#b99b73", "#2a2019"))}
      <path d="M80 33l-22 6v44h22ZM194 33l22 6v44h-22Z" ${door}/>${sceneO(62, 58, 1.8, k("#8a6e49", "#c9a77a"))}${sceneO(212, 58, 1.8, k("#8a6e49", "#c9a77a"))}
      ${sceneP("M88 26h40v9q0 5-5 5H93q-5 0-5-5Z", k("#dfe5eb", "#8796a6"), `stroke="${steel}"`)}${sceneL("M108 40v9q0 5 5 5h12", k("#a9b5c1", "#7d8c9c"), 3.4)}
      ${sceneL("M108 26V11q0-6 6-6h4q5 0 5 6v3", k("#8fa0b1", "#b7c4d1"), 3.6)}${sceneL("M123 16v9", "#6cbcf5", 2.6)}
      ${sceneL("M186 83V44h-14M150 44h-8V30", k("#5a9fd8", "#4f8fc8"), 3)}
      ${sceneR(147, 38, 28, 9, head, 3)}${sceneR(150, 46, 22, 32, k("#eef6fc", "#33455a"), 7, `stroke="${k("#9fb6c9", "#6f8aa3")}" stroke-width="1.4"`)}
      ${sceneR(154, 50, 14, 23, k("#5b6b7c", "#9fb0c2"), 4, `opacity="${worn}"`)}${sceneL("M161 55v13", k("#fff", "#dfe9f3"), 1.2, 'stroke-dasharray="2 3" opacity=".7"')}
    </g>
  </svg>`;
};

// Where the picture starts, on the screen: a pill going past it on the title row takes its own line instead of covering
// the bags of salt. Infinity without a picture (hidden on a narrow card).
export const sceneEdge = (hdr) => {
  const box = hdr.querySelector(".bg")?.getBoundingClientRect?.();
  if (!box?.width) return Infinity;
  return box.right - (parseFloat(getComputedStyle(hdr).getPropertyValue("--ws-art")) + (hdr.classList?.contains("sink") ? 0 : 126)) * Math.max(box.width / 600, 1);
};

// The picture fades in right of the header's text, whatever its length and the card's width: --sf0 and --sf1 are where
// the fade starts and ends in the picture. `limit`: the share of the picture the text may cover at most.
export const fitScene = (root, text, limit) => {
  const banner = root?.querySelector?.(".hdr");
  const box = banner?.querySelector?.(".bg")?.getBoundingClientRect?.();
  if (!box?.width || !banner.style?.setProperty) return;
  let end = 0;
  for (const n of banner.querySelectorAll(text)) {
    const range = document.createRange();
    range.selectNodeContents(n);
    end = Math.max(end, Math.min(n.getBoundingClientRect().right, range.getBoundingClientRect().right));
  }
  const from = Math.round(Math.min(Math.max(end - box.left - 4, 0), box.width * limit));
  banner.style.setProperty("--sf0", `${from}px`);
  banner.style.setProperty("--sf1", `${from + Math.round(box.width * 0.15)}px`);
};
