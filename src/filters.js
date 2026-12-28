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
  sediment: "M14,12V19.88C14.04,20.18 13.94,20.5 13.71,20.71C13.32,21.1 12.69,21.1 12.3,20.71L10.29,18.7C10.06,18.47 9.96,18.16 10,17.87V12H9.97L4.21,4.62C3.87,4.19 3.95,3.56 4.38,3.22C4.57,3.08 4.78,3 5,3V3H19V3C19.22,3 19.43,3.08 19.62,3.22C20.05,3.56 20.13,4.19 19.79,4.62L14.03,12H14Z",
  carbon: "M15,19.88C15.04,20.18 14.94,20.5 14.71,20.71C14.32,21.1 13.69,21.1 13.3,20.71L9.29,16.7C9.06,16.47 8.96,16.16 9,15.87V10.75L4.21,4.62C3.87,4.19 3.95,3.56 4.38,3.22C4.57,3.08 4.78,3 5,3V3H19V3C19.22,3 19.43,3.08 19.62,3.22C20.05,3.56 20.13,4.19 19.79,4.62L15,10.75V19.88M7.04,5L11,10.06V15.58L13,17.58V10.05L16.96,5H7.04Z",
  membrane: "M21.75 16.25L17 21L14.25 18L15.41 16.84L17 18.43L20.59 14.84L21.75 16.25M17.62 12C16.31 8.1 12 3.25 12 3.25S6 10 6 14C6 17.31 8.69 20 12 20H12.34C12.12 19.36 12 18.7 12 18C12 14.82 14.5 12.22 17.62 12Z",
  remineralizer: "M12 18C12 18.7 12.12 19.36 12.34 20C12.23 20 12.12 20 12 20C8.69 20 6 17.31 6 14C6 10 12 3.25 12 3.25S16.31 8.1 17.62 12C16.93 12.06 16.28 12.22 15.67 12.47C15 10.68 13.5 8.33 12 6.39C10 8.96 8 12.23 8 14C8 16.21 9.79 18 12 18M19 17V14H17V17H14V19H17V22H19V19H22V17H19Z",
  uv: "M12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,2L14.39,5.42C13.65,5.15 12.84,5 12,5C11.16,5 10.35,5.15 9.61,5.42L12,2M3.34,7L7.5,6.65C6.9,7.16 6.36,7.78 5.94,8.5C5.5,9.24 5.25,10 5.11,10.79L3.34,7M3.36,17L5.12,13.23C5.26,14 5.53,14.78 5.95,15.5C6.37,16.24 6.91,16.86 7.5,17.37L3.36,17M20.65,7L18.88,10.79C18.74,10 18.47,9.23 18.05,8.5C17.63,7.78 17.1,7.15 16.5,6.64L20.65,7M20.64,17L16.5,17.36C17.09,16.85 17.62,16.22 18.04,15.5C18.46,14.77 18.73,14 18.87,13.21L20.64,17M12,22L9.59,18.56C10.33,18.83 11.14,19 12,19C12.82,19 13.63,18.83 14.37,18.56L12,22Z",
  other: "M14,12V19.88C14.04,20.18 13.94,20.5 13.71,20.71C13.32,21.1 12.69,21.1 12.3,20.71L10.29,18.7C10.06,18.47 9.96,18.16 10,17.87V12H9.97L4.21,4.62C3.87,4.19 3.95,3.56 4.38,3.22C4.57,3.08 4.78,3 5,3V3H19V3C19.22,3 19.43,3.08 19.62,3.22C20.05,3.56 20.13,4.19 19.79,4.62L14.03,12H14Z",
};
export const MONTH_DAYS = 30.44;
// Below these, a filter is to change (red) or will be soon (amber): life left, and days left.
export const FILTER_DUE = { life: 0.15, days: 0 };
export const FILTER_SOON = { life: 0.5, days: 30 };

// What only a softener has: with filters and none of these, the card is about the filters alone.
const SOFTENER_KEYS = ["salt_level", "salt_weight", "salt_alarm", "autonomy", "next_refill", "refill_action", "regenerations", "regeneration_active", "regeneration_overdue", "last_regeneration", "avg_interval", "power", "salt_consumption", "hardness_in", "hardness_out"];
export const filtersOnly = (config = {}) => Array.isArray(config.filters) && config.filters.length > 0 && !SOFTENER_KEYS.some((k) => config[k]);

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

// When a filter is to change and soon to change. Once `thresholds` gives one, only those given count: a share of 120
// days and a number of days before the end would contradict each other. The end itself always counts.
export const filterLimits = (hass, raw) => {
  const th = raw && typeof raw === "object" ? raw : {};
  const read = (k) => fAmount(hass, th[k]);
  const [soonDays, soonLife, dueDays, dueLife] = ["soon_days", "soon_life", "due_days", "due_life"].map(read);
  if ([soonDays, soonLife, dueDays, dueLife].every((v) => v === null)) return { due: FILTER_DUE, soon: FILTER_SOON };
  return {
    due: { life: dueLife === null ? 0 : dueLife / 100, days: dueDays ?? 0 },
    soon: { life: soonLife === null ? 0 : soonLife / 100, days: soonDays ?? 0 },
  };
};

export const filterLevel = (life, daysLeft, { due, soon } = { due: FILTER_DUE, soon: FILTER_SOON }) => {
  if (life === null && daysLeft === null) return "none";
  if ((life !== null && life <= due.life) || (daysLeft !== null && daysLeft <= due.days)) return "due";
  if ((life !== null && life <= soon.life) || (daysLeft !== null && daysLeft <= soon.days)) return "soon";
  return "ok";
};

// One filter's life: the share left (0 to 1), the litres used and its capacity, the fitting day, the estimated end
// day and the days left, and its level (ok, soon, due, none).
export const computeFilter = (hass, raw, index, { now = Date.now(), tz } = {}) => {
  const f = raw && typeof raw === "object" ? raw : {};
  const type = FILTER_TYPES.includes(f.type) ? f.type : "other";
  const today = wsToday(now, tz);
  const cap = fLitres(fAmount(hass, f.capacity_l), fUnitOf(hass, f.capacity_l, "L"));
  const used = fLitres(fAmount(hass, f.flow), fUnitOf(hass, f.flow, "L"));
  const months = fAmount(hass, f.months);
  // Its lifetime in days: `days`, else `months`.
  const days = fAmount(hass, f.days) ?? (months > 0 ? months * MONTH_DAYS : null);
  const stock = fAmount(hass, f.stock);
  const installed = wsDay(hass, f.installed, tz);
  const elapsed = installed !== null ? Math.max(0, Math.round((today - installed) / DAY_MS)) : null;
  const lifeEntity = isEntityId(f.life) ? num(hass?.states?.[f.life.trim()]) : null;

  const byVol = cap > 0 && used !== null ? 1 - used / cap : null;
  const byTime = days > 0 && elapsed !== null ? 1 - elapsed / days : null;
  let life = lifeEntity !== null ? lifeEntity / 100 : [byVol, byTime].filter((v) => v !== null).reduce((a, b) => (a === null ? b : Math.min(a, b)), null);
  if (life !== null) life = Math.max(0, Math.min(1, life));

  const ends = [];
  if (days > 0 && installed !== null) ends.push(installed + Math.round(days) * DAY_MS);
  if (cap > 0 && used !== null && elapsed > 0 && used > 0) ends.push(today + Math.round((cap - used) / (used / elapsed)) * DAY_MS);
  const end = ends.length ? Math.min(...ends) : null;
  const daysLeft = end !== null ? Math.round((end - today) / DAY_MS) : null;

  const entities = [f.flow, f.installed, f.life, f.action, f.stock].filter(isEntityId).map((s) => s.trim());
  return {
    index,
    type,
    name: f.name || null,
    icon: f.icon || null,
    flowEntity: isEntityId(f.flow) ? f.flow.trim() : null,
    cap,
    used,
    days,
    installed,
    life,
    end,
    daysLeft,
    level: filterLevel(life, daysLeft, filterLimits(hass, f.thresholds)),
    stock,
    stockEntity: isEntityId(f.stock) ? f.stock.trim() : null,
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
  const read = (id) => {
    if (!id) return null;
    const a = hass?.states?.[id]?.attributes || {};
    return { entity: id, value: num(hass?.states?.[id]), unit: a.unit_of_measurement || "", period: a.meter_period || null };
  };
  const [produced, tdsIn, tdsOut] = ids.map(read);
  const removed = tdsIn?.value > 0 && tdsOut?.value !== null && tdsOut?.value !== undefined ? Math.max(0, Math.min(100, (1 - tdsOut.value / tdsIn.value) * 100)) : null;
  return { produced, tdsIn, tdsOut, removed };
};

export const filterWatchedIds = (config = {}) => [
  ...(Array.isArray(config.filters) ? config.filters : []).flatMap((f) => [f?.flow, f?.installed, f?.life, f?.action, f?.stock, f?.days, f?.months, f?.capacity_l, ...(f?.thresholds && typeof f.thresholds === "object" ? Object.values(f.thresholds) : [])]),
  config.ro_produced,
  config.tds_in,
  config.tds_out,
].filter(isEntityId);

// ---------------------------------------------------------------------------
// Rendering (tr: the card's translation function; fmt: { num, date, vol })
// ---------------------------------------------------------------------------
export const filterName = (f, tr) => f.name || tr(`filter_${f.type}`);
// The short name used in the banner's sub-line and on the button: the type's own name, or the given name for "other".
export const filterShortName = (f, tr) => (f.type === "other" ? f.name || tr("filter_other") : tr(`filter_${f.type}`));
const FILTER_LEVEL_CLASS = { due: "crit", soon: "warn", ok: "ok", none: "no_data" };

export const filterDetail = (f, tr, fmt) => {
  const parts = [];
  if (f.used !== null && f.cap > 0) parts.push(tr("filter_used", { used: fmt.num(f.used), cap: fmt.vol(f.cap) }));
  if (f.level === "due") parts.push(tr("filter_change_now"));
  else if (f.daysLeft !== null) {
    parts.push(f.daysLeft >= 60 ? tr("filter_months_left", { n: fmt.num(Math.round(f.daysLeft / MONTH_DAYS)) }) : tr("filter_days_left", { n: fmt.num(f.daysLeft) }));
    if (f.level === "soon" && f.end !== null) parts.push(fmt.date(f.end));
  } else if (f.installed !== null) parts.push(tr("filter_fitted", { date: fmt.date(f.installed) }));
  if (f.stock !== null) parts.push(tr("filter_stock_n", { n: fmt.num(f.stock) }));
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

// "Change the sediment filter": one sentence per type (for the grammar of each language), the name for "other".
export const filterDueTitle = (f, tr) => (f.type === "other" ? tr("filter_to_change", { name: filterShortName(f, tr) }) : tr(`filter_due_${f.type}`));

export const filtersDueCount = (filters) => filters.filter((f) => f.level === "due").length;

export const renderFilterBanner = (filters, tr, fmt, icon) => {
  const due = filters.find((f) => f.level === "due");
  if (!due) return "";
  const others = filtersDueCount(filters) - 1;
  const title = filterDueTitle(due, tr);
  const sub = [
    due.used !== null && due.cap > 0
      ? tr("filter_banner_used", { used: fmt.vol(due.used), cap: fmt.num(due.cap) })
      : due.installed !== null
        ? tr("filter_fitted", { date: fmt.date(due.installed) })
        : null,
    others > 0 ? tr("filter_others_due", { n: fmt.num(others) }) : filters.length > 1 ? tr("filter_others_follow") : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return `
    <div class="fbanner" role="status">
      <span class="fpas">${icon(FILTER_ICONS[due.type])}</span>
      <div><div class="fbt">${esc(title)}</div>${sub ? `<div class="fbs">${esc(sub)}</div>` : ""}</div>
    </div>`;
};

export const renderFilters = (filters, tr, fmt, icon) => {
  if (!filters.length) return "";
  return `
    <div class="fsec">
      <div class="fhead"><span class="fsect">${esc(tr("filters_title"))}</span><span>${esc(tr("filters_by_life"))}</span></div>
      ${filters.map((f) => filterRowHtml(f, tr, fmt, icon)).join("")}
    </div>`;
};

// A utility_meter's cycle, shown under the water produced.
const RO_PERIODS = { daily: "ro_today", weekly: "ro_this_week", monthly: "ro_this_month", yearly: "ro_this_year" };

export const renderRo = (ro, tr, fmt, tile) => {
  if (!ro) return "";
  const v = (x) => (x ? (x.value === null ? "—" : `${fmt.num(x.value)}${x.unit ? ` ${x.unit}` : ""}`) : null);
  const tiles = [];
  if (ro.produced) {
    const period = RO_PERIODS[ro.produced.period];
    tiles.push(tile({ label: tr("ro_produced"), value: v(ro.produced), note: period ? tr(period) : "", entity: ro.produced.entity, unavailable: ro.produced.value === null }));
  }
  if (ro.tdsIn) tiles.push(tile({ label: tr("tds_in"), value: v(ro.tdsIn), entity: ro.tdsIn.entity, unavailable: ro.tdsIn.value === null }));
  if (ro.tdsOut)
    tiles.push(
      tile({
        label: tr("tds_out"),
        value: v(ro.tdsOut),
        note: ro.removed !== null ? tr("tds_removed", { p: fmt.num(Math.round(ro.removed)) }) : "",
        good: ro.removed !== null && ro.removed >= 90,
        entity: ro.tdsOut.entity,
        unavailable: ro.tdsOut.value === null,
      }),
    );
  return `
    <div class="fro">
      <div class="fhead"><span class="fsect">${esc(tr("ro_title"))}</span></div>
      <div class="sub-grid">${tiles.join("")}</div>
    </div>`;
};

// « in 100 days », « Today », « 3 d ago ».
const filterWhen = (n, tr, fmt) => (n > 0 ? tr("filter_in_days", { n: fmt.num(n) }) : n === 0 ? tr("today") : tr("days_ago", { d: fmt.num(-n) }));

// The card without a softener: the tiles of its first filter to change.
export const renderFilterTiles = (f, tr, fmt, tile) => {
  const hl = f.level === "due" || f.level === "soon";
  const tiles = [
    { label: tr("filter_life"), value: f.life === null ? "—" : `${fmt.num(Math.round(f.life * 100))} %`, note: f.days > 0 ? tr("filter_of_days", { n: fmt.num(Math.round(f.days)) }) : "", entity: f.moreInfo, hl },
    { label: tr("filter_change_on"), value: f.end === null ? "—" : fmt.date(f.end), note: f.daysLeft === null ? "" : filterWhen(f.daysLeft, tr, fmt), entity: f.installedEntity, hl },
  ];
  if (f.used !== null) tiles.push({ label: tr("filter_litres"), value: fmt.vol(f.used), note: f.cap > 0 ? tr("filter_of", { v: fmt.vol(f.cap) }) : "", entity: f.flowEntity });
  if (f.stock !== null) tiles.push({ label: tr("filter_stock"), value: fmt.num(f.stock), note: tr(f.stock > 0 ? "filter_stock_next" : "filter_stock_order"), entity: f.stockEntity, unavailable: f.stock <= 0 });
  return `<div class="grid">${tiles.map(tile).join("")}</div>`;
};

// The "filter changed" button: for the first filter to change soon, when it has an action or a fitting date to set.
export const renderFilterAction = (filters, tr, icon, checkPath) => {
  const f = filters.find((x) => (x.level === "due" || x.level === "soon") && (x.action || x.installedEntity));
  if (!f) return "";
  return `<button class="btn" data-act="filter-changed" data-idx="${f.index}">${icon(checkPath)}${esc(tr("filter_changed", { name: filterShortName(f, tr) }))}</button>`;
};
