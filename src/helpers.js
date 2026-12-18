// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
import { STRINGS } from "./i18n/strings.js";

export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const lang = (hass, config) => {
  const l = config?.language || (hass && (hass.locale?.language || hass.language)) || "en";
  return STRINGS[l] ? l : STRINGS[l.split("-")[0]] ? l.split("-")[0] : "en";
};

export const intlLocale = (hass, config) => {
  const l = lang(hass, config);
  const src = config?.language || (hass && (hass.locale?.language || hass.language)) || "";
  const out = src && src.split("-")[0] === l.split("-")[0] ? src : l;
  return out === "pt" ? "pt-PT" : out;
};

export const t = (hass, config, key, vars = {}) =>
  String(STRINGS[lang(hass, config)][key] ?? STRINGS.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");

export const valid = (s) => {
  if (!s) return false;
  const raw = String(s.state ?? "").trim().toLowerCase();
  return raw !== "" && raw !== "unknown" && raw !== "unavailable" && raw !== "none";
};

export const toNum = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const s = v.trim().replace(",", ".");
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) {
      const n = Number(s);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
};

export const num = (s) => (valid(s) ? toNum(s.state) : null);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const svgIcon = (path, cls = "") => `<svg class="icon${cls ? ` ${cls}` : ""}" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
export const domainOf = (id) => String(id || "").split(".")[0];

export const fmtNum = (v, digits, locale) =>
  v === null || v === undefined || !Number.isFinite(Number(v))
    ? "—"
    : Number(v).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const fmtDateShort = (ms, locale) => {
  if (!Number.isFinite(ms)) return "—";
  try {
    return new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short" });
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
};
