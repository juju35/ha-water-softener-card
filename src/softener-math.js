// ---------------------------------------------------------------------------
// Water softener model, autonomous history analytics and device auto-detection
// ---------------------------------------------------------------------------
import { clamp, domainOf, num, t, toNum, valid } from "./helpers.js";

export const DAY_MS = 86400000;
export const HISTORY_DAYS = 30;
export const WATER_CHART_DAYS = 14;
export const REGEN_MERGE_MS = 2 * 3600 * 1000;
export const WATER_PERIODS = new Set(["since_regen", "today", "total"]);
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

// The history of a salt entity, without what `salt_valid` did not confirm: a false zero is no salt used (#21). The two
// sensors may change a moment apart; before the first known validity, the readings are kept.
const SALT_VALID_LAG_MS = 5000;
const saltPoints = (rowsByEntity, config, entity) => {
  if (!isEntityId(entity)) return [];
  const pts = normalizeHistoryRows(rowsByEntity?.[entity.trim()]);
  const told = isEntityId(config.salt_valid) ? rowsByEntity?.[config.salt_valid.trim()] : null;
  if (!told?.length) return pts;
  const validity = told
    .map((r) => ({ ts: r.lu !== undefined ? r.lu * 1000 : Date.parse(r.last_updated || r.last_changed || ""), on: (r.s ?? r.state) === "on" }))
    .filter((v) => Number.isFinite(v.ts))
    .sort((a, b) => a.ts - b.ts);
  // Both in time order: one pass over each, whatever their length.
  let last = -1;
  return pts.filter((p) => {
    while (validity[last + 1]?.ts <= p.ts + SALT_VALID_LAG_MS) last++;
    return validity[last]?.on !== false;
  });
};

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

export const toCubicMeters = (val, unit = "L") => {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return null;
  const u = String(unit || "L").trim().toLowerCase();
  if (u === "m³" || u === "m3") return Number(val);
  if (u === "l") return Number(val) / 1000;
  if (u === "gal" || u === "us_gal") return Number(val) * 0.00378541;
  return null;
};

const computeSaltDroppedWindow = (pts, startMs, endMs, minSpanDays) => {
  const nums = pts.filter((p) => p.num !== null && p.ts >= startMs && p.ts <= endMs);
  if (nums.length < 2) return null;
  const first = nums[0];
  const last = nums[nums.length - 1];
  const spanDays = (last.ts - first.ts) / DAY_MS;
  if (spanDays < minSpanDays || first.ts - startMs > 5 * DAY_MS || endMs - last.ts > 5 * DAY_MS) return null;
  let dropped = 0;
  for (let i = 1; i < nums.length; i++) {
    if (nums[i].ts - nums[i - 1].ts > 14 * DAY_MS) return null;
    if (nums[i].num < nums[i - 1].num) dropped += nums[i - 1].num - nums[i].num;
  }
  return dropped > 0 ? { dropped, spanDays } : null;
};

export const computeDailyWaterHistory = (rowsByEntity = {}, config = {}, now = Date.now(), fallbackUnit = "L") => {
  let entity = null;
  let mode = null;
  if (isEntityId(config.water_today)) {
    entity = config.water_today.trim();
    mode = "today";
  } else if (isEntityId(config.water) && (config.water_period === "today" || config.water_period === "total")) {
    entity = config.water.trim();
    mode = config.water_period;
  }
  if (!entity) return null;
  const pts = normalizeHistoryRows(rowsByEntity[entity]).filter((p) => p.num !== null);
  if (!pts.length) return null;

  const todayStart = startOfLocalDay(now);
  const firstStart = todayStart - (WATER_CHART_DAYS - 1) * DAY_MS;
  const days = [];
  let prevTotalPt = pts.filter((p) => p.ts < firstStart && p.ts >= firstStart - 2 * DAY_MS).at(-1) || null;

  for (let i = 0; i < WATER_CHART_DAYS; i++) {
    const dayStartMs = firstStart + i * DAY_MS;
    const dayEndMs = dayStartMs + DAY_MS;
    const dayPts = pts.filter((p) => p.ts >= dayStartMs && p.ts < dayEndMs);
    if (mode === "today") {
      // Drop pre-reset carryover samples from yesterday right after midnight.
      let startIdx = 0;
      for (let j = 1; j < dayPts.length; j++) {
        if (dayPts[j].ts - dayStartMs < 2 * 3600000 && dayPts[j].num < dayPts[j - 1].num * 0.5) startIdx = j;
      }
      const clean = dayPts.slice(startIdx);
      if (clean.length) {
        const val = Math.max(0, Math.round(Math.max(...clean.map((p) => p.num)) * 100) / 100);
        days.push({ dayStartMs, value: val, missing: false, isToday: i === WATER_CHART_DAYS - 1 });
      } else {
        days.push({ dayStartMs, value: null, missing: true, isToday: i === WATER_CHART_DAYS - 1 });
      }
    } else {
      let delta = 0;
      let prev = prevTotalPt && dayStartMs - prevTotalPt.ts <= 2 * DAY_MS ? prevTotalPt.num : null;
      let samples = 0;
      for (const p of dayPts) {
        if (prev !== null) {
          if (p.num >= prev) delta += p.num - prev;
          samples += 1;
        }
        prev = p.num;
      }
      if (dayPts.length) prevTotalPt = dayPts[dayPts.length - 1];
      if (dayPts.length && samples > 0) {
        days.push({ dayStartMs, value: Math.max(0, Math.round(delta * 100) / 100), missing: false, isToday: i === WATER_CHART_DAYS - 1 });
      } else {
        days.push({ dayStartMs, value: null, missing: true, isToday: i === WATER_CHART_DAYS - 1 });
      }
    }
  }
  if (!days.some((d) => !d.missing)) return null;
  return { days, mode, unit: fallbackUnit };
};

export const computeSaltPerCubicMeter = ({
  saltConsumptionField,
  water30dField,
  dailyWater,
  waterUnit,
  saltKgPts,
  now,
}) => {
  if (saltConsumptionField.entity) {
    return {
      configured: true,
      available: saltConsumptionField.available,
      value: saltConsumptionField.value,
      unit: saltConsumptionField.unit || "kg/m³",
      periodDays: null,
    };
  }
  if (!saltKgPts.length) return null;

  if (water30dField.entity && water30dField.available && water30dField.value > 0) {
    const volM3 = toCubicMeters(water30dField.value, water30dField.unit || "L");
    const drop = volM3 > 0 ? computeSaltDroppedWindow(saltKgPts, now - 30 * DAY_MS, now, 25) : null;
    if (drop) {
      return {
        configured: false,
        available: true,
        value: Math.round((drop.dropped / volM3) * 100) / 100,
        unit: "kg/m³",
        periodDays: 30,
      };
    }
  }

  if (dailyWater?.days?.length) {
    const streak = [];
    for (let i = dailyWater.days.length - 1; i >= 0; i--) {
      if (dailyWater.days[i].missing) {
        if (streak.length) break;
        continue;
      }
      streak.unshift(dailyWater.days[i]);
    }
    if (streak.length >= 7) {
      const volSum = streak.reduce((acc, d) => acc + d.value, 0);
      const volM3 = toCubicMeters(volSum, dailyWater.unit || waterUnit);
      const startMs = streak[0].dayStartMs;
      const endMs = Math.min(now, streak[streak.length - 1].dayStartMs + DAY_MS);
      const drop = volM3 > 0 ? computeSaltDroppedWindow(saltKgPts, startMs, endMs, Math.max(6, streak.length - 1)) : null;
      if (drop) {
        return {
          configured: false,
          available: true,
          value: Math.round((drop.dropped / volM3) * 100) / 100,
          unit: "kg/m³",
          periodDays: streak.length,
        };
      }
    }
  }
  return null;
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

  const weightPts = saltPoints(rowsByEntity, config, config.salt_weight);
  const levelPts = saltPoints(rowsByEntity, config, config.salt_level);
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

// A duration as a number of seconds, "HH:MM:SS" or { days, hours, minutes, seconds }: in ms, null when there is none.
const spanMs = (v) => {
  let s = null;
  if (typeof v === "number") s = v;
  else if (typeof v === "string" && v.trim()) s = v.trim().split(":").reduce((n, part) => n * 60 + Number(part), 0);
  else if (v && typeof v === "object") s = Number(v.days || 0) * 86400 + Number(v.hours || 0) * 3600 + Number(v.minutes || 0) * 60 + Number(v.seconds || 0);
  return Number.isFinite(s) && s > 0 ? s * 1000 : null;
};

/** The last reading of the salt (#21): its date (ms, null when not told) — that of `salt_updated`, else of the salt
 *  sensor's own last report — and whether it is older than `salt_max_age`. Without that option, never. */
export const saltReading = (hass, config = {}, now = Date.now()) => {
  const maxAge = spanMs(config.salt_max_age);
  const own = [config.salt_weight, config.salt_level].filter(isEntityId).map((id) => hass?.states?.[id.trim()]).filter(valid);
  if (maxAge === null || !own.length) return { at: null, stale: false };
  let at;
  if (isEntityId(config.salt_updated)) {
    const told = hass?.states?.[config.salt_updated.trim()];
    at = valid(told) && toNum(told.state) === null ? parseDateMs(told.state, now) : null;
  } else at = Math.min(...own.map((s) => Date.parse(s.last_reported || s.last_updated || "")));
  if (!Number.isFinite(at)) at = null;
  return { at, stale: at === null || now - at > maxAge };
};

/** Whether `salt_valid` does not confirm the salt reading: only its `on` does. Without that option, never (#21). */
const saltNotValid = (hass, config) =>
  !!config.salt_valid && [config.salt_weight, config.salt_level].some(isEntityId) && hass?.states?.[String(config.salt_valid).trim()]?.state !== "on";

// What the salt entities are worth: weighed or gauged in the tank, worked out, or typed in and counted down.
const SALT_SOURCES = new Set(["measured", "estimated", "declared"]);

export const computeSoftenerModel = (hass, config = {}, rowsByEntity = null, now = Date.now()) => {
  const title = config.name || t(hass, config, "default_title");
  const bagSize = Math.max(1, toNum(config.bag_size) ?? DEFAULT_BAG_SIZE);

  const levelField = resolveField(hass, config.salt_level);
  const weightField = resolveField(hass, config.salt_weight);
  const alarmField = resolveField(hass, config.salt_alarm);
  const saltAlarm = isTruthyState(alarmField.raw);
  // A reserve the device counts down, or a guess, does not tell that the tank is empty (#2).
  const saltSource = SALT_SOURCES.has(config.salt_source) ? config.salt_source : "measured";
  const autonomyField = resolveField(hass, config.autonomy);
  const nextRefillField = resolveField(hass, config.next_refill);
  const regensField = resolveField(hass, config.regenerations);
  const activeField = resolveField(hass, config.regeneration_active);
  const overdueField = resolveField(hass, config.regeneration_overdue);
  const waterField = resolveField(hass, config.water);
  const waterTodayField = resolveField(hass, config.water_today);
  const water7dField = resolveField(hass, config.water_7d);
  const water30dField = resolveField(hass, config.water_30d);
  const hardnessInField = resolveField(hass, config.hardness_in);
  const hardnessOutField = resolveField(hass, config.hardness_out);
  const pressureField = resolveField(hass, config.pressure);
  const saltConsumptionField = resolveField(hass, config.salt_consumption);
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

  // Too old to be believed: shown as to confirm, and nothing is worked out from it (#21).
  const { at: saltReadAt, stale: saltStale } = saltReading(hass, config, now);
  // Not confirmed by its own sensor, the figure is worth nothing, whatever its age: left out.
  const saltInvalid = saltNotValid(hass, config);
  const saltRead = pct !== null || saltKg !== null;
  if (saltInvalid) pct = saltKg = null;

  let autonomyDays = autonomyField.value !== null ? Math.max(0, Math.round(autonomyField.value)) : null;
  if (autonomyDays === null && !saltStale) {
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

  const waterPeriod = WATER_PERIODS.has(config.water_period) ? config.water_period : null;
  const waterConfigured = !!waterField.entity;
  const waterUnavailable = waterConfigured && !waterField.available;
  const waterValue = waterField.value;
  const waterUnit = waterField.unit || "L";
  const saltConfigured = !!(levelField.entity || weightField.entity);
  const saltUnavailable = saltConfigured && pct === null && saltKg === null;
  // Neither the reserve nor the alarm answers: the water still counted does not make the softener ready (#2).
  const saltUnknown = (saltConfigured || !!alarmField.entity) && pct === null && saltKg === null && !alarmField.available;
  // More salt than the tank holds, as told by its capacity: one of the two is wrong (#2).
  const saltOverTank = !saltStale && saltKg !== null && toNum(config.capacity_kg) > 0 && saltKg > capacityKg;
  const regenCount = regensField.value !== null ? Math.round(regensField.value) : hist.regen30dCount > 0 ? hist.regen30dCount : null;
  const regenCountIs30d = regensField.value === null && regenCount !== null;

  const waterChartUnit = waterTodayField.entity ? waterTodayField.unit || waterUnit : waterUnit;
  const dailyWater = computeDailyWaterHistory(rowsByEntity || {}, config, now, waterChartUnit);

  const weightHistPts = saltPoints(rowsByEntity, config, config.salt_weight).filter((p) => p.num !== null);
  const levelHistPts = saltPoints(rowsByEntity, config, config.salt_level).filter((p) => p.num !== null);
  const saltKgPts = weightHistPts.length
    ? weightHistPts
    : toNum(config.capacity_kg) > 0
      ? levelHistPts.map((p) => ({ ...p, num: (p.num / 100) * Number(config.capacity_kg) }))
      : [];

  const saltEfficiency = computeSaltPerCubicMeter({
    saltConsumptionField,
    water30dField,
    dailyWater,
    waterUnit,
    saltKgPts,
    now,
  });

  const warningPct = toNum(config.thresholds?.warning ?? config.thresholds?.warning_pct) ?? DEFAULT_WARNING_PCT;
  const criticalPct = toNum(config.thresholds?.critical ?? config.thresholds?.critical_pct) ?? DEFAULT_CRITICAL_PCT;

  const hasAny =
    saltRead ||
    waterValue !== null ||
    waterTodayField.value !== null ||
    water7dField.value !== null ||
    water30dField.value !== null ||
    hardnessInField.value !== null ||
    hardnessOutField.value !== null ||
    pressureField.value !== null ||
    saltConsumptionField.value !== null ||
    regenCount !== null ||
    powerW !== null ||
    isRegenerating ||
    alarmField.available ||
    isOverdue;

  let status = "ok";
  let statusText = t(hass, config, "st_ok");
  if (!hasAny) {
    status = "no_data";
    statusText = t(hass, config, "st_no_data");
  } else if (isRegenerating) {
    status = "regen";
    statusText = t(hass, config, "st_regenerating");
  } else if (saltAlarm) {
    status = "crit";
    statusText = t(hass, config, "salt_alarm");
  } else if (!saltStale && saltSource !== "measured" && pct !== null && pct <= criticalPct) {
    status = "warn";
    statusText = t(hass, config, "salt_check");
  } else if (!saltStale && pct !== null && pct === 0) {
    status = "crit";
    statusText = t(hass, config, "st_empty");
  } else if (!saltStale && pct !== null && pct <= criticalPct) {
    status = "crit";
    statusText = t(hass, config, "st_salt_critical");
  } else if (isOverdue) {
    status = "warn";
    statusText = t(hass, config, "st_regen_overdue");
  } else if (saltInvalid || saltStale) {
    status = "no_data";
    statusText = t(hass, config, saltInvalid ? "st_salt_invalid" : "st_salt_confirm");
  } else if (pct !== null && pct <= warningPct) {
    status = "warn";
    statusText = t(hass, config, "st_salt_low");
  } else if (saltUnknown) {
    status = "no_data";
    statusText = t(hass, config, "st_salt_unknown");
  } else if (saltOverTank) {
    status = "warn";
    statusText = t(hass, config, "salt_check");
  }

  const moreInfoEntity =
    levelField.entity || weightField.entity || waterField.entity || powerField.entity || regensField.entity || activeField.entity || null;

  return {
    title,
    customIcon: typeof config.icon === "string" && config.icon.includes(":") ? config.icon : null,
    pct,
    saltKg,
    saltConfigured,
    saltUnavailable,
    saltUnknown,
    saltOverTank,
    saltSource,
    saltStale,
    saltInvalid,
    saltReadAt,
    // Said on the mini card too, in place of its figures.
    saltAlert: saltAlarm || saltInvalid || saltStale || saltOverTank || (saltSource !== "measured" && pct !== null && pct <= criticalPct),
    bagSize,
    capacityKg,
    autonomyDays,
    nextRefillMs,
    lastRegenMs,
    lastRegenDays,
    avgIntervalDays,
    waterValue,
    waterUnit,
    waterPeriod,
    waterConfigured,
    waterUnavailable,
    waterTotals: {
      today: waterTodayField,
      d7: water7dField,
      d30: water30dField,
    },
    dailyWater,
    hardnessIn: hardnessInField,
    hardnessOut: hardnessOutField,
    pressure: pressureField,
    saltEfficiency,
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
      alarm: alarmField,
      water: waterField,
      autonomy: autonomyField,
      nextRefill: nextRefillField,
      lastRegen: lastRegenField,
      regens: regensField,
      active: activeField,
      power: powerField,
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
    } else if (!found.pressure && (dc === "pressure" || unit === "bar" || unit === "psi" || unit === "kpa" || /(pressure|pression)/.test(hay))) {
      found.pressure = id;
    } else if (!found.hardness_in && /(hardness|duret[eé]|th)\b/.test(hay) && /(in|raw|entree|entrée|brut)/.test(hay)) {
      found.hardness_in = id;
    } else if (!found.hardness_out && /(hardness|duret[eé]|th)\b/.test(hay) && /(out|soft|sortie|adouci)/.test(hay)) {
      found.hardness_out = id;
    } else if (!found.water_today && (dc === "water" || unit === "l" || unit === "m³" || unit === "m3") && /(today|daily|jour|aujourd)/.test(hay)) {
      found.water_today = id;
    } else if (!found.water_7d && (dc === "water" || unit === "l" || unit === "m³" || unit === "m3") && /(7\s*d|7\s*j|week|semaine)/.test(hay)) {
      found.water_7d = id;
    } else if (!found.water_30d && (dc === "water" || unit === "l" || unit === "m³" || unit === "m3") && /(30\s*d|30\s*j|month|mois)/.test(hay)) {
      found.water_30d = id;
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
