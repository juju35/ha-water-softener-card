// ---------------------------------------------------------------------------
// Water softener model, autonomous history analytics and device auto-detection
// ---------------------------------------------------------------------------
import { clamp, domainOf, num, t, toNum, valid } from "./helpers.js";

export const DAY_MS = 86400000;
export const HISTORY_DAYS = 30;
export const REGEN_MERGE_MS = 2 * 3600 * 1000;
export const DEFAULT_WARNING_PCT = 30;
export const DEFAULT_CRITICAL_PCT = 15;
export const DEFAULT_BAG_SIZE = 25;
export const DEFAULT_POWER_THRESHOLD = 5;

const ENTITY_ID_RE = /^[a-z0-9_]+\.[a-z0-9_]+$/;
export const isEntityId = (v) => typeof v === "string" && ENTITY_ID_RE.test(v.trim());
export const isTruthyState = (raw) => ["on", "true", "1", "active", "regenerating", "yes"].includes(String(raw ?? "").trim().toLowerCase());

export const startOfLocalDay = (ms) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0).getTime();
};

export const resolveField = (hass, rawValue, fallback = null) => {
  if (isEntityId(rawValue)) {
    const id = rawValue.trim();
    const st = hass?.states?.[id];
    const v = num(st);
    return {
      entity: id,
      stateObj: st || null,
      value: v,
      raw: valid(st) ? String(st.state) : null,
      unit: st?.attributes?.unit_of_measurement || "",
      writable: domainOf(id) === "input_number",
      step: toNum(st?.attributes?.step) ?? 1,
      min: toNum(st?.attributes?.min) ?? 0,
      max: toNum(st?.attributes?.max),
      available: valid(st),
    };
  }
  const n = toNum(rawValue);
  if (n !== null) {
    return { entity: null, stateObj: null, value: n, raw: String(n), unit: "", writable: false, step: 1, min: 0, max: null, available: true };
  }
  return { entity: null, stateObj: null, value: fallback, raw: null, unit: "", writable: false, step: 1, min: 0, max: null, available: false };
};

export const parseDateMs = (raw, now) => {
  if (raw === null || raw === undefined || raw === "") return null;
  const s = String(raw).trim();
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12, 0, 0).getTime();
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) return parsed;
  const n = toNum(s);
  if (n !== null && n >= 0) return now + n * DAY_MS;
  return null;
};

// Extracts [ts, raw, num] sorted ascending from HA history/history_during_period rows.
export const normalizeHistoryRows = (rows) =>
  (rows || [])
    .map((r) => {
      const ts = r.lu !== undefined ? r.lu * 1000 : Date.parse(r.last_updated || r.last_changed || "");
      const raw = r.s ?? r.state;
      return { ts, raw, num: toNum(raw) };
    })
    .filter((p) => Number.isFinite(p.ts) && p.raw !== undefined && p.raw !== null && !["unknown", "unavailable", ""].includes(String(p.raw)))
    .sort((a, b) => a.ts - b.ts);

const mergeCloseEvents = (timestamps, mergeMs = REGEN_MERGE_MS) => {
  const out = [];
  for (const ts of timestamps) {
    if (!out.length || ts - out[out.length - 1] >= mergeMs) out.push(ts);
  }
  return out;
};

const extractBinaryRegens = (pts) => {
  const hits = [];
  let wasOn = false;
  for (const p of pts) {
    const on = isTruthyState(p.raw);
    if (on && !wasOn) hits.push(p.ts);
    wasOn = on;
  }
  return mergeCloseEvents(hits);
};

const extractCounterRegens = (pts) => {
  const hits = [];
  let prev = null;
  for (const p of pts) {
    if (p.num === null) continue;
    if (prev !== null && p.num > prev) {
      const delta = Math.max(1, Math.min(5, Math.round(p.num - prev)));
      for (let i = 0; i < delta; i++) hits.push(p.ts);
    }
    prev = p.num;
  }
  return hits;
};

const extractPowerRegens = (pts, threshold) => {
  const hits = [];
  let above = false;
  for (const p of pts) {
    if (p.num === null) continue;
    const isHigh = p.num >= threshold;
    if (isHigh && !above) hits.push(p.ts);
    above = isHigh;
  }
  return mergeCloseEvents(hits);
};

const computeSaltConsumptionRate = (pts, now) => {
  if (!pts.length) return null;
  const nums = pts.filter((p) => p.num !== null);
  if (nums.length < 2) return null;
  let dropped = 0;
  let prev = nums[0].num;
  for (let i = 1; i < nums.length; i++) {
    const cur = nums[i].num;
    if (cur < prev) dropped += prev - cur;
    prev = cur;
  }
  const spanDays = (now - nums[0].ts) / DAY_MS;
  if (dropped <= 0 || spanDays < 1) return null;
  return dropped / spanDays;
};

export const analyzeSoftenerHistory = (rowsByEntity = {}, config = {}, { now = Date.now(), isRegenerating = false } = {}) => {
  const powerThreshold = toNum(config.power_threshold) ?? DEFAULT_POWER_THRESHOLD;
  const activePts = isEntityId(config.regeneration_active) ? normalizeHistoryRows(rowsByEntity[config.regeneration_active.trim()]) : [];
  const counterPts = isEntityId(config.regenerations) ? normalizeHistoryRows(rowsByEntity[config.regenerations.trim()]) : [];
  const powerPts = isEntityId(config.power) ? normalizeHistoryRows(rowsByEntity[config.power.trim()]) : [];

  let regenEvents = [];
  if (activePts.length) regenEvents = extractBinaryRegens(activePts);
  else if (counterPts.length) regenEvents = extractCounterRegens(counterPts);
  else if (powerPts.length) regenEvents = extractPowerRegens(powerPts, powerThreshold);

  const todayStart = startOfLocalDay(now);
  const firstStart = todayStart - (HISTORY_DAYS - 1) * DAY_MS;
  const timeline30d = Array.from({ length: HISTORY_DAYS }, (_, i) => ({
    dayStartMs: firstStart + i * DAY_MS,
    count: 0,
    active: false,
    regenerating: false,
    isToday: i === HISTORY_DAYS - 1,
  }));

  let regen30dCount = 0;
  for (const ts of regenEvents) {
    const idx = Math.floor((startOfLocalDay(ts) - firstStart) / DAY_MS);
    if (idx >= 0 && idx < HISTORY_DAYS) {
      timeline30d[idx].count += 1;
      timeline30d[idx].active = true;
      regen30dCount += 1;
    }
  }
  if (isRegenerating) {
    timeline30d[HISTORY_DAYS - 1].active = true;
    timeline30d[HISTORY_DAYS - 1].regenerating = true;
  }

  const lastEventMs = regenEvents.length ? regenEvents[regenEvents.length - 1] : isRegenerating ? now : null;
  let avgIntervalDays = null;
  if (regenEvents.length >= 2) {
    const span = regenEvents[regenEvents.length - 1] - regenEvents[0];
    avgIntervalDays = Math.round((span / (regenEvents.length - 1) / DAY_MS) * 10) / 10;
  }

  const weightPts = isEntityId(config.salt_weight) ? normalizeHistoryRows(rowsByEntity[config.salt_weight.trim()]) : [];
  const levelPts = isEntityId(config.salt_level) ? normalizeHistoryRows(rowsByEntity[config.salt_level.trim()]) : [];
  const weightPerDay = computeSaltConsumptionRate(weightPts, now);
  const levelPerDay = computeSaltConsumptionRate(levelPts, now);

  return {
    timeline30d,
    regen30dCount,
    lastEventMs,
    avgIntervalDays,
    weightPerDay,
    levelPerDay,
  };
};

export const formatRelativeDays = (hass, config, days) => {
  if (days === null || days === undefined) return "—";
  if (days <= 0) return t(hass, config, "today");
  if (days === 1) return t(hass, config, "yesterday");
  return t(hass, config, "days_ago", { d: days });
};

export const computeSoftenerModel = (hass, config = {}, rowsByEntity = null, now = Date.now()) => {
  const title = config.name || t(hass, config, "default_title");
  const bagSize = Math.max(1, toNum(config.bag_size) ?? DEFAULT_BAG_SIZE);

  const levelField = resolveField(hass, config.salt_level);
  const weightField = resolveField(hass, config.salt_weight);
  const autonomyField = resolveField(hass, config.autonomy);
  const nextRefillField = resolveField(hass, config.next_refill);
  const regensField = resolveField(hass, config.regenerations);
  const activeField = resolveField(hass, config.regeneration_active);
  const overdueField = resolveField(hass, config.regeneration_overdue);
  const waterField = resolveField(hass, config.water);
  const powerField = resolveField(hass, config.power);
  const lastRegenField = resolveField(hass, config.last_regeneration);
  const avgIntervalField = resolveField(hass, config.avg_interval);

  const capacityKg = toNum(config.capacity_kg) ?? (weightField.max && weightField.max > 0 ? weightField.max : Math.max(50, bagSize * 2));
  const powerW = powerField.value;
  const powerThreshold = toNum(config.power_threshold) ?? DEFAULT_POWER_THRESHOLD;
  const isRegenerating = isTruthyState(activeField.raw) || (powerW !== null && powerW >= powerThreshold);

  const hist = analyzeSoftenerHistory(rowsByEntity || {}, config, { now, isRegenerating });

  let pct = levelField.value !== null ? clamp(Math.round(levelField.value), 0, 100) : null;
  let saltKg = weightField.value !== null ? Math.max(0, Math.round(weightField.value * 10) / 10) : null;
  if (pct === null && saltKg !== null && capacityKg > 0) {
    pct = clamp(Math.round((saltKg / capacityKg) * 100), 0, 100);
  }
  if (saltKg === null && pct !== null && toNum(config.capacity_kg) !== null) {
    saltKg = Math.round((pct / 100) * capacityKg * 10) / 10;
  }

  let autonomyDays = autonomyField.value !== null ? Math.max(0, Math.round(autonomyField.value)) : null;
  if (autonomyDays === null) {
    if (saltKg !== null && hist.weightPerDay && hist.weightPerDay > 0) {
      autonomyDays = Math.max(0, Math.round(saltKg / hist.weightPerDay));
    } else if (pct !== null && hist.levelPerDay && hist.levelPerDay > 0) {
      autonomyDays = Math.max(0, Math.round(pct / hist.levelPerDay));
    }
  }

  let nextRefillMs = parseDateMs(nextRefillField.raw, now);
  if (nextRefillMs === null && autonomyDays !== null) {
    nextRefillMs = now + autonomyDays * DAY_MS;
  }

  const lastRegenMs = parseDateMs(lastRegenField.raw, now) ?? hist.lastEventMs;
  const lastRegenDays = lastRegenMs !== null ? Math.max(0, Math.floor((startOfLocalDay(now) - startOfLocalDay(lastRegenMs)) / DAY_MS)) : null;
  const avgIntervalDays = avgIntervalField.value !== null ? Math.round(avgIntervalField.value * 10) / 10 : hist.avgIntervalDays;

  const overdueDaysLimit = toNum(config.overdue_days);
  const isOverdue = isTruthyState(overdueField.raw) || (overdueDaysLimit !== null && lastRegenDays !== null && lastRegenDays > overdueDaysLimit);

  const waterValue = waterField.value;
  const waterUnit = waterField.unit || "L";
  const regenCount = regensField.value !== null ? Math.round(regensField.value) : hist.regen30dCount > 0 ? hist.regen30dCount : null;
  const regenCountIs30d = regensField.value === null && regenCount !== null;

  const warningPct = toNum(config.thresholds?.warning ?? config.thresholds?.warning_pct) ?? DEFAULT_WARNING_PCT;
  const criticalPct = toNum(config.thresholds?.critical ?? config.thresholds?.critical_pct) ?? DEFAULT_CRITICAL_PCT;

  const hasAny =
    pct !== null ||
    saltKg !== null ||
    waterValue !== null ||
    regenCount !== null ||
    powerW !== null ||
    isRegenerating ||
    isOverdue;

  let status = "ok";
  let statusText = t(hass, config, "st_ok");
  if (!hasAny) {
    status = "no_data";
    statusText = t(hass, config, "st_no_data");
  } else if (isRegenerating) {
    status = "regen";
    statusText = t(hass, config, "st_regenerating");
  } else if (pct !== null && pct === 0) {
    status = "crit";
    statusText = t(hass, config, "st_empty");
  } else if (pct !== null && pct <= criticalPct) {
    status = "crit";
    statusText = t(hass, config, "st_salt_critical");
  } else if (isOverdue) {
    status = "warn";
    statusText = t(hass, config, "st_regen_overdue");
  } else if (pct !== null && pct <= warningPct) {
    status = "warn";
    statusText = t(hass, config, "st_salt_low");
  }

  const moreInfoEntity =
    levelField.entity || weightField.entity || waterField.entity || powerField.entity || regensField.entity || activeField.entity || null;

  return {
    title,
    customIcon: typeof config.icon === "string" && config.icon.includes(":") ? config.icon : null,
    pct,
    saltKg,
    bagSize,
    capacityKg,
    autonomyDays,
    nextRefillMs,
    lastRegenMs,
    lastRegenDays,
    avgIntervalDays,
    waterValue,
    waterUnit,
    regenCount,
    regenCountIs30d,
    powerW,
    isRegenerating,
    isOverdue,
    status,
    statusText,
    timeline30d: hist.timeline30d,
    regen30dCount: hist.regen30dCount,
    moreInfoEntity,
    fields: {
      level: levelField,
      weight: weightField,
    },
  };
};

// Inspects all entities belonging to a Home Assistant device (e.g. a smart plug or softener device)
// and suggests matching configuration keys for the visual editor.
export const detectDeviceEntities = (hass, deviceId) => {
  if (!hass || !deviceId) return {};
  const entries = Object.values(hass.entities || {}).filter((e) => e?.device_id === deviceId && !e.disabled_by);
  const found = {};

  for (const entry of entries) {
    const id = entry.entity_id;
    const st = hass.states?.[id];
    if (!st) continue;
    const dom = domainOf(id);
    const dc = st.attributes?.device_class || "";
    const unit = String(st.attributes?.unit_of_measurement || "").toLowerCase();
    const hay = `${id} ${st.attributes?.friendly_name || ""}`.toLowerCase();

    if (!found.power && (dc === "power" || unit === "w" || unit === "kw")) {
      found.power = id;
    } else if (!found.water && (dc === "water" || unit === "l" || unit === "m³" || unit === "m3" || /(water|eau)/.test(hay))) {
      found.water = id;
    } else if (!found.regeneration_overdue && dom === "binary_sensor" && /(overdue|retard)/.test(hay)) {
      found.regeneration_overdue = id;
    } else if (!found.regeneration_active && dom === "binary_sensor" && /(regen|active|en_cours)/.test(hay)) {
      found.regeneration_active = id;
    } else if (!found.regenerations && (dom === "counter" || (dom === "sensor" && /regen/.test(hay) && toNum(st.state) !== null))) {
      found.regenerations = id;
    } else if (!found.next_refill && (dc === "date" || /(refill|recharge)/.test(hay))) {
      found.next_refill = id;
    } else if (!found.autonomy && /autonom/.test(hay)) {
      found.autonomy = id;
    } else if (!found.salt_weight && (unit === "kg" || /(salt.*kg|salt.*weight|poids.*sel)/.test(hay))) {
      found.salt_weight = id;
    } else if (!found.salt_level && (unit === "%" || /(salt.*level|niveau.*sel|salt_pct)/.test(hay))) {
      found.salt_level = id;
    }
  }

  return found;
};
