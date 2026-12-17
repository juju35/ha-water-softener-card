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

export const regenConfig = {
  ...baseConfig,
  regeneration_active: "binary_sensor.softener_regenerating_on",
  power: "sensor.softener_plug_power_active",
};
