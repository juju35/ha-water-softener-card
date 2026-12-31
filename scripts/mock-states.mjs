// Mock Home Assistant states and history for screenshots and tests.
export const NOW = Date.UTC(2026, 1, 18, 14, 0, 0);
const DAY = 86400000;

const st = (state, attrs = {}) => ({
  state: String(state),
  attributes: attrs,
  last_updated: new Date(NOW).toISOString(),
});

export const states = {
  "sensor.softener_salt_level": st(64, { friendly_name: "Salt level", unit_of_measurement: "%" }),
  "sensor.softener_salt_warn": st(24, { friendly_name: "Salt level", unit_of_measurement: "%" }),
  "sensor.softener_salt_crit": st(10, { friendly_name: "Salt level", unit_of_measurement: "%" }),
  "input_number.softener_salt_kg": st(32, { friendly_name: "Salt weight", min: 0, max: 50, step: 1, unit_of_measurement: "kg" }),
  "input_number.softener_salt_kg_warn": st(12, { friendly_name: "Salt weight", min: 0, max: 50, step: 1, unit_of_measurement: "kg" }),
  "input_number.softener_salt_kg_crit": st(5, { friendly_name: "Salt weight", min: 0, max: 50, step: 1, unit_of_measurement: "kg" }),
  "sensor.softener_salt_read": st("2026-02-10T08:00:00+00:00", { friendly_name: "Salt read", device_class: "timestamp" }),
  "sensor.softener_declared_salt": st(0, { friendly_name: "Declared salt", unit_of_measurement: "kg" }),
  "binary_sensor.softener_salt_alarm": st("off", { friendly_name: "Salt alarm" }),
  "sensor.softener_autonomy_days": st(42, { friendly_name: "Autonomy", unit_of_measurement: "d" }),
  "sensor.softener_autonomy_warn": st(14, { friendly_name: "Autonomy", unit_of_measurement: "d" }),
  "sensor.softener_autonomy_crit": st(5, { friendly_name: "Autonomy", unit_of_measurement: "d" }),
  "sensor.softener_next_refill": st("2026-04-01"),
  "sensor.softener_next_refill_warn": st("2026-03-04"),
  "sensor.softener_next_refill_crit": st("2026-02-23"),
  "counter.softener_regenerations": st(18),
  "binary_sensor.softener_regenerating": st("off"),
  "binary_sensor.softener_regenerating_on": st("on"),
  "binary_sensor.softener_regeneration_overdue": st("off"),
  "sensor.softener_water": st(1420, { friendly_name: "Water treated", unit_of_measurement: "L" }),
  "sensor.softener_plug_power": st(1.1, { friendly_name: "Plug power", unit_of_measurement: "W" }),
  "sensor.softener_plug_power_active": st(22.4, { friendly_name: "Plug power", unit_of_measurement: "W" }),
  "script.softener_refill": st("off"),
  // Water filters beside the softener, and the reverse osmosis unit.
  "sensor.sediment_filter_litres": st(1760, { friendly_name: "Sediment filter litres", unit_of_measurement: "L" }),
  "input_datetime.sediment_filter_installed": st("2025-12-01", { friendly_name: "Sediment filter fitted", has_date: true, has_time: false, year: 2025, month: 12, day: 1 }),
  "input_datetime.carbon_filter_installed": st("2025-11-11", { friendly_name: "Carbon block fitted", has_date: true, has_time: false, year: 2025, month: 11, day: 11 }),
  // A drinking water filter under the sink, without a softener.
  "sensor.sink_filter_litres": st(412, { friendly_name: "Sink filter litres", unit_of_measurement: "L" }),
  "input_datetime.sink_filter_installed": st("2026-01-29", { friendly_name: "Sink filter fitted", has_date: true, has_time: false, year: 2026, month: 1, day: 29 }),
  "input_number.sink_filter_stock": st(2, { friendly_name: "Cartridges in stock", min: 0, max: 10, step: 1 }),
  "sensor.old_filter_litres": st(2710, { friendly_name: "Sink filter litres", unit_of_measurement: "L" }),
  "input_datetime.old_filter_installed": st("2025-10-31", { friendly_name: "Sink filter fitted", has_date: true, has_time: false, year: 2025, month: 10, day: 31 }),
  "input_number.empty_stock": st(0, { friendly_name: "Cartridges in stock", min: 0, max: 10, step: 1 }),
  "sensor.ro_produced_week": st(182, { friendly_name: "RO water this week", unit_of_measurement: "L", meter_period: "weekly" }),
  "sensor.ro_tds_in": st(310, { friendly_name: "TDS in", unit_of_measurement: "ppm" }),
  "sensor.ro_tds_out": st(12, { friendly_name: "TDS out", unit_of_measurement: "ppm" }),
};

export const history = () => {
  const regenRows = [];
  for (const d of [27, 20, 13, 6, 2]) {
    const t0 = NOW - d * DAY;
    regenRows.push({ s: "off", lu: Math.floor((t0 - 600000) / 1000) });
    regenRows.push({ s: "on", lu: Math.floor(t0 / 1000) });
    regenRows.push({ s: "off", lu: Math.floor((t0 + 3600000) / 1000) });
  }
  return {
    "binary_sensor.softener_regenerating": regenRows,
    "binary_sensor.softener_regenerating_on": [...regenRows, { s: "on", lu: Math.floor((NOW - 1200000) / 1000) }],
  };
};

export const baseConfig = {
  name: "Water softener",
  salt_level: "sensor.softener_salt_level",
  salt_weight: "input_number.softener_salt_kg",
  autonomy: "sensor.softener_autonomy_days",
  next_refill: "sensor.softener_next_refill",
  regenerations: "counter.softener_regenerations",
  regeneration_active: "binary_sensor.softener_regenerating",
  regeneration_overdue: "binary_sensor.softener_regeneration_overdue",
  water: "sensor.softener_water",
  power: "sensor.softener_plug_power",
  refill_action: { action: "script.softener_refill" },
  bag_size: 25,
  thresholds: { warning: 30, critical: 15 },
};

export const warnConfig = {
  ...baseConfig,
  salt_level: "sensor.softener_salt_warn",
  salt_weight: "input_number.softener_salt_kg_warn",
  autonomy: "sensor.softener_autonomy_warn",
  next_refill: "sensor.softener_next_refill_warn",
};

export const critConfig = {
  ...baseConfig,
  salt_level: "sensor.softener_salt_crit",
  salt_weight: "input_number.softener_salt_kg_crit",
  autonomy: "sensor.softener_autonomy_crit",
  next_refill: "sensor.softener_next_refill_crit",
};

// A reserve last read days ago: neither empty nor full, to confirm.
export const confirmConfig = {
  name: "Water softener",
  salt_weight: "sensor.softener_declared_salt",
  salt_updated: "sensor.softener_salt_read",
  salt_max_age: { days: 2 },
  salt_alarm: "binary_sensor.softener_salt_alarm",
  water: baseConfig.water,
  water_period: "since_regen",
  show_history: false,
};

// A reserve typed in and counted down by the device, with its own alarm, off: the tank is to look at.
export const declaredConfig = {
  name: "Water softener",
  salt_weight: "sensor.softener_declared_salt",
  salt_source: "declared",
  salt_alarm: "binary_sensor.softener_salt_alarm",
  water: baseConfig.water,
  water_period: "since_regen",
  show_history: false,
};

export const regenConfig = {
  ...baseConfig,
  regeneration_active: "binary_sensor.softener_regenerating_on",
  power: "sensor.softener_plug_power_active",
};

export const filtersConfig = {
  ...baseConfig,
  filters: [
    { type: "sediment", name: "Sediment filter · 5 µm", capacity_l: 2000, flow: "sensor.sediment_filter_litres", months: 6, installed: "input_datetime.sediment_filter_installed" },
    { type: "carbon", months: 6, installed: "input_datetime.carbon_filter_installed" },
    { type: "membrane", months: 24, installed: "2025-09-10" },
    { type: "remineralizer", months: 12, installed: "2025-09-29" },
  ],
  ro_produced: "sensor.ro_produced_week",
  tds_in: "sensor.ro_tds_in",
  tds_out: "sensor.ro_tds_out",
};

export const sinkConfig = {
  name: "Drinking water",
  filters: [{ type: "carbon", name: "Sink cartridge", capacity_l: 3000, days: 120, flow: "sensor.sink_filter_litres", installed: "input_datetime.sink_filter_installed", stock: "input_number.sink_filter_stock", thresholds: { soon_days: 15 } }],
};

export const sinkSoonConfig = {
  ...sinkConfig,
  filters: [{ ...sinkConfig.filters[0], flow: "sensor.old_filter_litres", installed: "input_datetime.old_filter_installed", stock: "input_number.empty_stock" }],
};
