/*
 * Water Softener Card for Home Assistant
 * https://github.com/juju35/ha-water-softener-card
 *
 * Illustrated Lovelace cards to track a water softener: salt level and remaining weight,
 * autonomy and next refill date, last regeneration and average interval, treated water,
 * 30-day regeneration timeline, smart-plug regeneration animation, refill action, and
 * visual editor with device entity auto-detection.
 */

export const VERSION = "__VERSION__";

export const ICONS = {
  softener: "M12,2C12,2 6,8.5 6,13.5A6,6 0 0,0 12,19.5A6,6 0 0,0 18,13.5C18,8.5 12,2 12,2M12,17.5A4,4 0 0,1 8,13.5C8,11.2 10.1,7.8 12,5.3C13.9,7.8 16,11.2 16,13.5A4,4 0 0,1 12,17.5M6,21H18V23H6V21Z",
  salt: "M12,2L17.5,7.5L12,13L6.5,7.5L12,2M6.5,10.5L12,16L17.5,10.5L19,12L12,19L5,12L6.5,10.5M5,20H19V22H5V20Z",
  plus: "M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z",
  expand: "M10,21V19H6.41L10.91,14.5L9.5,13.09L5,17.59V14H3V21H10M14.5,10.91L19,6.41V10H21V3H14V5H17.59L13.09,9.5L14.5,10.91Z",
  close: "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z",
  undo: "M12.5,8C9.85,8 7.45,9 5.6,10.6L2,7V16H11L7.38,12.38C8.77,11.22 10.54,10.5 12.5,10.5C16.04,10.5 19.05,12.81 20.1,16L22.47,15.22C21.08,11.03 17.15,8 12.5,8Z",
  check: "M9,20.42L2.79,14.21L5.62,11.38L9,14.77L18.88,4.88L21.71,7.71L9,20.42Z",
};

export const LANGUAGES = [
  ["en", "English"],
  ["fr", "Français"],
  ["de", "Deutsch"],
  ["es", "Español"],
  ["sr", "Српски"],
  ["sr-Latn", "Srpski (latinica)"],
  ["it", "Italiano"],
  ["nl", "Nederlands"],
  ["pt", "Português (Portugal)"],
  ["pl", "Polski"],
  ["ro", "Română"],
  ["da", "Dansk"],
  ["sv", "Svenska"],
  ["bg", "Български"],
  ["ru", "Русский"],
  ["uk", "Українська"],
  ["hu", "Magyar"],
  ["sk", "Slovenčina"],
  ["cs", "Čeština"],
  ["sl", "Slovenščina"],
  ["lv", "Latviešu"],
  ["el", "Ελληνικά"],
];

// Status pill placement shared across ha-* cards: beside the title when both fit in full,
// else on its own line under the subtitle, else dot alone on the title row.
export const wsTextWidth = (el) => {
  let w = 0;
  try {
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(el);
    w = range.getBoundingClientRect().width;
  } catch {
    // Fallback to box measurements below when Range is unavailable.
  }
  return Math.max(w, el.scrollWidth > el.clientWidth ? el.scrollWidth : el.getBoundingClientRect().width);
};

export const wsPlacePill = (head, row, ground, edge = Infinity) => {
  if (!head) return;
  head.removeAttribute("data-wrap");
  head.removeAttribute("data-dot");
  const pill = row.querySelector(":scope > .pill");
  const text = pill?.querySelector(".ink");
  if (!text?.getBoundingClientRect || text.getBoundingClientRect().width <= 1) return;
  const name = row.querySelector(".name");
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  const title = name ? wsTextWidth(name) + gap : 0;
  if (title + pill.getBoundingClientRect().width <= row.getBoundingClientRect().width + 0.05 && pill.getBoundingClientRect().right <= edge) return;
  head.setAttribute("data-wrap", "");
  const box = row.parentElement.getBoundingClientRect();
  const frame = head.getBoundingClientRect();
  const out = ground && (box.bottom > ground.getBoundingClientRect().top + 0.5 || box.top < frame.top - 0.5);
  if (wsTextWidth(text) > text.getBoundingClientRect().width + 0.05 || out) {
    head.removeAttribute("data-wrap");
    head.setAttribute("data-dot", "");
  }
};
