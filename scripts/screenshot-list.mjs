// README screenshots (PNG) and animations (GIF) rendered by scripts/screenshots.mjs into screenshots/.
// Every capture has a twin in the opposite theme showing the exact same state.
import { baseConfig, confirmConfig, critConfig, declaredConfig, filtersConfig, regenConfig, sinkConfig, sinkSoonConfig, warnConfig } from "./mock-states.mjs";

const pair = (base, other = "dark") => [
  { ...base, theme: other === "dark" ? "light" : "dark" },
  { ...base, file: `${base.file}-${other}`, theme: other === "dark" ? "dark" : "light" },
];

export const shots = [
  ...pair({ file: "card", type: "water-softener-card", width: 460, config: baseConfig }),
  ...pair({ file: "card-warn", type: "water-softener-card", width: 460, config: warnConfig }),
  ...pair({ file: "card-crit", type: "water-softener-card", width: 460, config: critConfig }),
  ...pair({ file: "card-declared", type: "water-softener-card", width: 460, config: declaredConfig }),
  ...pair({ file: "card-confirm", type: "water-softener-card", width: 460, config: confirmConfig }),
  ...pair({ file: "card-regen", type: "water-softener-card", width: 460, config: regenConfig }),
  ...pair({ file: "card-filters", type: "water-softener-card", width: 460, config: filtersConfig }),
  ...pair({ file: "filter-only", type: "water-softener-card", width: 460, config: sinkConfig }),
  ...pair({ file: "filter-only-soon", type: "water-softener-card", width: 460, config: sinkSoonConfig }),
  ...pair({ file: "filter-only-mini", type: "water-softener-mini-card", width: 380, config: sinkConfig }),
  ...pair({ file: "card-narrow", type: "water-softener-card", width: 238, config: warnConfig }),
  ...pair({ file: "mini-card", type: "water-softener-mini-card", width: 380, config: baseConfig }),
  ...pair({ file: "mini-card-zoom", type: "water-softener-mini-card", width: 460, config: warnConfig, clicks: ["[data-zoom]"] }),
];

export const gifs = [
  ...pair({ file: "regen", type: "water-softener-card", width: 460, config: regenConfig, scene: true }),
];
