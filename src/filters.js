// ---------------------------------------------------------------------------
// Water filters and reverse osmosis: the cartridges beside the softener (YAML `filters` list), each with the life
// it has left from the litres it filtered (`flow` against `capacity_l`) and from the date it was fitted
// (`installed` plus `months`), whichever ends first; and the reverse osmosis unit's figures (`ro_produced`,
// `tds_in`, `tds_out`). Dates are calendar days in Home Assistant's time zone.
// ---------------------------------------------------------------------------
import { esc, num, toNum, valid } from "./helpers.js";
import { DAY_MS, isEntityId } from "./softener-math.js";

export const FILTER_TYPES = ["sediment", "carbon", "membrane", "remineralizer", "uv", "other"];
export const FILTER_ICONS = {
  sediment: "M3,2H21V4L14,11V19L10,22V11L3,4V2Z",
  carbon: "M3,2H21V4L14,11V19L10,22V11L3,4V2M6,4L11,9H13L18,4H6Z",
  membrane: "M12,3.25C12,3.25 6,10 6,14C6,17.32 8.69,20 12,20A6,6 0 0,0 18,14C18,10 12,3.25 12,3.25M14.47,9.97L15.53,11.03L9.53,17.03L8.47,15.97M9.75,10A1.25,1.25 0 0,1 11,11.25A1.25,1.25 0 0,1 9.75,12.5A1.25,1.25 0 0,1 8.5,11.25A1.25,1.25 0 0,1 9.75,10M14.25,14.5A1.25,1.25 0 0,1 15.5,15.75A1.25,1.25 0 0,1 14.25,17A1.25,1.25 0 0,1 13,15.75A1.25,1.25 0 0,1 14.25,14.5Z",
  remineralizer: "M12,3.25C12,3.25 6,10 6,14C6,17.32 8.69,20 12,20A6,6 0 0,0 18,14C18,10 12,3.25 12,3.25M13,15H11V13H9V11H11V9H13V11H15V13H13V15Z",
  uv: "M12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,2L14.39,5.42C13.65,5.15 12.84,5 12,5C11.16,5 10.35,5.15 9.61,5.42L12,2M3.34,7L7.5,6.65C6.9,7.16 6.36,7.78 5.94,8.5C5.5,9.24 5.25,10 5.11,10.79L3.34,7M3.36,17L5.12,13.23C5.26,14 5.53,14.78 5.95,15.5C6.37,16.24 6.91,16.86 7.5,17.37L3.36,17M20.65,7L18.88,10.79C18.74,10 18.47,9.23 18.05,8.5C17.63,7.78 17.1,7.15 16.5,6.64L20.65,7M20.64,17L16.5,17.36C17.09,16.85 17.62,16.22 18.04,15.5C18.46,14.77 18.73,14 18.87,13.21L20.64,17M12,22L9.59,18.56C10.33,18.83 11.14,19 12,19C12.82,19 13.63,18.83 14.37,18.56L12,22Z",
  other: "M3,2H21V4L14,11V19L10,22V11L3,4V2Z",
};
export const MONTH_DAYS = 30.44;
// Below these, a filter is to change (red) or will be soon (amber): life left, and days left.
export const FILTER_DUE = { life: 0.1, days: 0 };
export const FILTER_SOON = { life: 0.25, days: 30 };

// Today's calendar day in `tz` (Home Assistant's zone), as the UTC midnight of that date.
export const wsToday = (now, tz) => {
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", { timeZone: tz || undefined, year: "numeric", month: "2-digit", day: "2-digit" })
        .formatToParts(new Date(now))
        .map((x) => [x.type, x.value]),
    );
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day));
  } catch {
    const d = new Date(now);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
};

// A fitting date: "YYYY-MM-DD", a timestamp, or an entity (input_datetime with a date, a date or timestamp sensor),
// as the UTC midnight of its calendar day in `tz`.
export const wsDay = (hass, raw, tz) => {
  if (raw === null || raw === undefined || raw === "") return null;
  if (isEntityId(raw)) {
    const s = hass?.states?.[raw.trim()];
    if (!valid(s)) return null;
    const a = s.attributes || {};
    if (a.has_date && a.year) return Date.UTC(Number(a.year), Number(a.month) - 1, Number(a.day));
    return wsDay(hass, s.state, tz);
  }
  const txt = String(raw).trim();
  const m = txt.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const ms = Date.parse(txt);
  return Number.isFinite(ms) ? wsToday(ms, tz) : null;
};

const fAmount = (hass, v) => (isEntityId(v) ? num(hass?.states?.[v.trim()]) : toNum(v));
const fUnitOf = (hass, v, fallback) => (isEntityId(v) ? hass?.states?.[v.trim()]?.attributes?.unit_of_measurement || fallback : fallback);
// A volume in litres from its unit (m³, gal).
const fLitres = (v, unit) => {
  if (v === null) return null;
  const u = String(unit || "L").toLowerCase();
  if (u === "m³" || u === "m3") return v * 1000;
  if (u === "gal") return v * 3.785;
  return v;
};

export const filterLevel = (life, daysLeft) => {
  if (life === null && daysLeft === null) return "none";
  if ((life !== null && life <= FILTER_DUE.life) || (daysLeft !== null && daysLeft <= FILTER_DUE.days)) return "due";
  if ((life !== null && life <= FILTER_SOON.life) || (daysLeft !== null && daysLeft <= FILTER_SOON.days)) return "soon";
  return "ok";
};

// One filter's life: the share left (0 to 1), the litres used and its capacity, the fitting day, the estimated end
// day and the days left, and its level (ok, soon, due, none).
export const computeFilter = (hass, raw, index, { now = Date.now(), tz } = {}) => {
  const f = raw && typeof raw === "object" ? raw : {};
  const type = FILTER_TYPES.includes(f.type) ? f.type : "other";
  const today = wsToday(now, tz);
  const cap = toNum(f.capacity_l);
  const used = fLitres(fAmount(hass, f.flow), fUnitOf(hass, f.flow, "L"));
  const months = toNum(f.months);
  const installed = wsDay(hass, f.installed, tz);
  const elapsed = installed !== null ? Math.max(0, Math.round((today - installed) / DAY_MS)) : null;
  const lifeEntity = isEntityId(f.life) ? num(hass?.states?.[f.life.trim()]) : null;

  const byVol = cap > 0 && used !== null ? 1 - used / cap : null;
  const byTime = months > 0 && elapsed !== null ? 1 - elapsed / (months * MONTH_DAYS) : null;
  let life = lifeEntity !== null ? lifeEntity / 100 : [byVol, byTime].filter((v) => v !== null).reduce((a, b) => (a === null ? b : Math.min(a, b)), null);
  if (life !== null) life = Math.max(0, Math.min(1, life));

  const ends = [];
  if (months > 0 && installed !== null) ends.push(installed + Math.round(months * MONTH_DAYS) * DAY_MS);
  if (cap > 0 && used !== null && elapsed > 0 && used > 0) ends.push(today + Math.round((cap - used) / (used / elapsed)) * DAY_MS);
  const end = ends.length ? Math.min(...ends) : null;
  const daysLeft = end !== null ? Math.round((end - today) / DAY_MS) : null;

  const entities = [f.flow, f.installed, f.life, f.action].filter(isEntityId).map((s) => s.trim());
  return {
    index,
    type,
    name: f.name || null,
    icon: f.icon || null,
    cap,
    used,
    months,
    installed,
    life,
    end,
    daysLeft,
    level: filterLevel(life, daysLeft),
    action: isEntityId(f.action) ? f.action.trim() : null,
    installedEntity: isEntityId(f.installed) && f.installed.trim().startsWith("input_datetime.") ? f.installed.trim() : null,
    moreInfo: entities.find((e) => !e.startsWith("script.") && !e.startsWith("button.") && !e.startsWith("input_button.")) || null,
    entities,
  };
};

const FILTER_ORDER = { due: 0, soon: 1, ok: 2, none: 3 };
// Every filter of the config, the one with the least life left first.
export const computeFilters = (hass, config = {}, opts = {}) => {
  const list = Array.isArray(config.filters) ? config.filters : [];
  return list
    .map((f, i) => computeFilter(hass, f, i, opts))
    .sort((a, b) => FILTER_ORDER[a.level] - FILTER_ORDER[b.level] || (a.life ?? 2) - (b.life ?? 2) || a.index - b.index);
};

// The reverse osmosis unit: water produced, the TDS before and after, and the share removed.
export const computeRo = (hass, config = {}) => {
  const ids = ["ro_produced", "tds_in", "tds_out"].map((k) => (isEntityId(config[k]) ? config[k].trim() : null));
  if (!ids.some(Boolean)) return null;
  const read = (id) => (id ? { entity: id, value: num(hass?.states?.[id]), unit: hass?.states?.[id]?.attributes?.unit_of_measurement || "" } : null);
  const [produced, tdsIn, tdsOut] = ids.map(read);
  const removed = tdsIn?.value > 0 && tdsOut?.value !== null && tdsOut?.value !== undefined ? Math.max(0, Math.min(100, (1 - tdsOut.value / tdsIn.value) * 100)) : null;
  return { produced, tdsIn, tdsOut, removed };
};

export const filterWatchedIds = (config = {}) => [
  ...(Array.isArray(config.filters) ? config.filters : []).flatMap((f) => [f?.flow, f?.installed, f?.life, f?.action]),
  config.ro_produced,
  config.tds_in,
  config.tds_out,
].filter(isEntityId);

// ---------------------------------------------------------------------------
// Rendering (tr: the card's translation function; fmt: { num, date, vol })
// ---------------------------------------------------------------------------
export const filterName = (f, tr) => f.name || tr(`filter_${f.type}`);
const FILTER_LEVEL_CLASS = { due: "crit", soon: "warn", ok: "ok", none: "no_data" };

export const filterDetail = (f, tr, fmt) => {
  const parts = [];
  if (f.used !== null && f.cap > 0) parts.push(tr("filter_used", { used: fmt.vol(f.used), cap: fmt.vol(f.cap) }));
  if (f.level === "due") parts.push(tr("filter_change_now"));
  else if (f.daysLeft !== null) {
    const left = f.daysLeft >= 60 ? tr("filter_months_left", { n: fmt.num(Math.round(f.daysLeft / MONTH_DAYS)) }) : tr("filter_days_left", { n: fmt.num(f.daysLeft) });
    parts.push(`${left} · ${fmt.date(f.end)}`);
  } else if (f.installed !== null) parts.push(tr("filter_fitted", { date: fmt.date(f.installed) }));
  return parts.join(" · ") || "—";
};

const filterRowHtml = (f, tr, fmt, icon) => {
  const pct = f.life !== null ? Math.round(f.life * 100) : null;
  const more = f.moreInfo ? ` data-act="more-info" data-entity="${esc(f.moreInfo)}" role="button" tabindex="0"` : "";
  return `
    <div class="frow ${FILTER_LEVEL_CLASS[f.level]}${f.moreInfo ? " clickable" : ""}"${more}>
      <span class="fpas">${f.icon ? `<ha-icon icon="${esc(f.icon)}"></ha-icon>` : icon(FILTER_ICONS[f.type])}</span>
      <div class="fbody">
        <div class="ftop"><span class="fname">${esc(filterName(f, tr))}</span><span class="fpct">${pct !== null ? `${fmt.num(pct)} %` : "—"}</span></div>
        <div class="fbar"><span style="width:${pct ?? 0}%"></span></div>
        <div class="fnote">${esc(filterDetail(f, tr, fmt))}</div>
      </div>
    </div>`;
};

export const renderFilterBanner = (filters, tr, fmt, icon) => {
  const due = filters.find((f) => f.level === "due");
  if (!due) return "";
  const others = filters.filter((f) => f !== due && f.level === "due").length;
  const sub = [due.used !== null && due.cap > 0 ? tr("filter_used", { used: fmt.vol(due.used), cap: fmt.vol(due.cap) }) : due.installed !== null ? tr("filter_fitted", { date: fmt.date(due.installed) }) : null, others ? tr("filter_others_due", { n: others }) : null]
    .filter(Boolean)
    .join(" · ");
  return `
    <div class="fbanner" role="status">
      <span class="fpas">${icon(FILTER_ICONS[due.type])}</span>
      <div><div class="fbt">${esc(tr("filter_to_change", { name: filterName(due, tr) }))}</div>${sub ? `<div class="fbs">${esc(sub)}</div>` : ""}</div>
    </div>`;
};

export const renderFilters = (filters, tr, fmt, icon) => {
  if (!filters.length) return "";
  return `
    <div class="strip fsec">
      <div class="strip-head"><span>${esc(tr("filters_title"))}</span><span>${esc(tr("filters_by_life"))}</span></div>
      ${filters.map((f) => filterRowHtml(f, tr, fmt, icon)).join("")}
    </div>`;
};

export const renderRo = (ro, tr, fmt, tile) => {
  if (!ro) return "";
  const v = (x) => (x ? (x.value === null ? "—" : `${fmt.num(x.value)}${x.unit ? ` ${x.unit}` : ""}`) : null);
  const tiles = [];
  if (ro.produced) tiles.push(tile({ label: tr("ro_produced"), value: v(ro.produced), entity: ro.produced.entity, unavailable: ro.produced.value === null }));
  if (ro.tdsIn) tiles.push(tile({ label: tr("tds_in"), value: v(ro.tdsIn), entity: ro.tdsIn.entity, unavailable: ro.tdsIn.value === null }));
  if (ro.tdsOut)
    tiles.push(
      tile({
        label: tr("tds_out"),
        value: v(ro.tdsOut),
        note: ro.removed !== null ? tr("tds_removed", { p: fmt.num(Math.round(ro.removed)) }) : "",
        entity: ro.tdsOut.entity,
        unavailable: ro.tdsOut.value === null,
      }),
    );
  return `
    <div class="fro">
      <div class="strip-head"><span>${esc(tr("ro_title"))}</span></div>
      <div class="sub-grid">${tiles.join("")}</div>
    </div>`;
};

// The "filter changed" button: for the first filter to change soon, when it has an action or a fitting date to set.
export const renderFilterAction = (filters, tr, icon, checkPath) => {
  const f = filters.find((x) => (x.level === "due" || x.level === "soon") && (x.action || x.installedEntity));
  if (!f) return "";
  return `<button class="btn" data-act="filter-changed" data-idx="${f.index}">${icon(checkPath)}${esc(tr("filter_changed", { name: filterName(f, tr) }))}</button>`;
};
