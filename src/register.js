// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------
import { pickerDefine } from "./card-picker.js";
import { WaterSoftenerCard, WaterSoftenerMiniCard } from "./cards.js";
import { VERSION } from "./core.js";
import { WaterSoftenerCardEditor, WaterSoftenerMiniCardEditor } from "./visual-editors.js";

export const define = (name, cls) => {
  if (!customElements.get(name)) pickerDefine(name, cls);
};

define("water-softener-card", WaterSoftenerCard);
define("water-softener-mini-card", WaterSoftenerMiniCard);
define("water-softener-card-editor", WaterSoftenerCardEditor);
define("water-softener-mini-card-editor", WaterSoftenerMiniCardEditor);

window.customCards = window.customCards || [];
for (const card of [
  {
    type: "water-softener-card",
    name: "Water Softener Card",
    description: "Illustrated salt brine tank, autonomy, regeneration history strip, smart-plug regeneration animation and one-tap refill tracking.",
  },
  {
    type: "water-softener-mini-card",
    name: "Water Softener Mini Card",
    description: "Compact salt ring gauge, autonomy and last regeneration on two lines, with quick refill action and zoom to the full card.",
  },
]) {
  if (!window.customCards.some((c) => c.type === card.type)) {
    window.customCards.push({ ...card, preview: true, documentationURL: "https://github.com/juju35/ha-water-softener-card" });
  }
}

console.info(`%c WATER-SOFTENER-CARD %c v${VERSION} `, "color: white; background: #0284c7; font-weight: 700;", "color: #0284c7; background: white; font-weight: 700;");
