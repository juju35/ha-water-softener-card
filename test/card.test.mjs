import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const {
  STRINGS,
  LANGUAGES,
  computeSoftenerModel,
  analyzeSoftenerHistory,
  detectDeviceEntities,
  softenerArtSvg,
  ringGaugeSvg,
  WaterSoftenerCard,
  WaterSoftenerMiniCard,
  WaterSoftenerCardEditor,
  WaterSoftenerMiniCardEditor,
} = load();

const DAY = 86400000;
const NOW = Date.UTC(2026, 1, 18, 12, 0, 0);
const st = (state, attrs = {}) => ({ state: String(state), attributes: attrs, last_updated: new Date(NOW).toISOString() });
const hassOf = (states = {}, extra = {}) => ({
  states,
  language: "en",
  locale: { language: "en" },
  config: { currency: "€" },
  themes: { darkMode: false },
  ...extra,
});

const plain = (v) => JSON.parse(JSON.stringify(v));
const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("all 22 languages are present with identical keys and placeholders", () => {
  const langs = LANGUAGES.map(([code]) => code);
  assert.equal(langs.length, 22);
  const enKeys = Object.keys(STRINGS.en).sort();
  for (const code of langs) {
    assert.ok(STRINGS[code], `missing language ${code}`);
    assert.deepEqual(Object.keys(STRINGS[code]).sort(), enKeys, `key mismatch in ${code}`);
    for (const k of enKeys) {
      assert.deepEqual(placeholders(STRINGS[code][k]), placeholders(STRINGS.en[k]), `placeholder mismatch in ${code}.${k}`);
    }
  }
});

test("artwork draws cleanly across salt levels and regeneration states", () => {
  for (const isRegenerating of [false, true]) {
    for (const pct of [0, 15, 65, 100, null]) {
      const svg = softenerArtSvg({ pct, isRegenerating });
      assert.match(svg, /^<svg class="art-svg"/);
      assert.ok(!svg.includes("undefined") && !svg.includes("NaN"), `${isRegenerating} ${pct}`);
      if (isRegenerating) assert.match(svg, /ws-flow/);
      else assert.doesNotMatch(svg, /ws-flow/);
    }
  }
  const ring = ringGaugeSvg(64);
  assert.match(ring, /stroke-dasharray="60\.3 94\.2"/);
});

test("computes model from explicit sensors and thresholds", () => {
  const hass = hassOf({
    "sensor.softener_salt_level": st(24, { unit_of_measurement: "%" }),
    "input_number.softener_salt_kg": st(12, { min: 0, max: 50, step: 1, unit_of_measurement: "kg" }),
    "sensor.softener_autonomy_days": st(18, { unit_of_measurement: "d" }),
    "sensor.softener_next_refill": st("2026-03-08"),
    "counter.softener_regenerations": st(14),
    "binary_sensor.softener_regenerating": st("off"),
    "binary_sensor.softener_regeneration_overdue": st("off"),
    "sensor.softener_water": st(1420, { unit_of_measurement: "L" }),
    "sensor.softener_plug_power": st(1.2, { unit_of_measurement: "W" }),
  });

  const model = computeSoftenerModel(
    hass,
    {
      name: "Softener",
      salt_level: "sensor.softener_salt_level",
      salt_weight: "input_number.softener_salt_kg",
      autonomy: "sensor.softener_autonomy_days",
      next_refill: "sensor.softener_next_refill",
      regenerations: "counter.softener_regenerations",
      regeneration_active: "binary_sensor.softener_regenerating",
      regeneration_overdue: "binary_sensor.softener_regeneration_overdue",
      water: "sensor.softener_water",
      power: "sensor.softener_plug_power",
      thresholds: { warning: 30, critical: 15 },
    },
    null,
    NOW,
  );

  assert.equal(model.pct, 24);
  assert.equal(model.saltKg, 12);
  assert.equal(model.autonomyDays, 18);
  assert.equal(model.waterValue, 1420);
  assert.equal(model.regenCount, 14);
  assert.equal(model.isRegenerating, false);
  assert.equal(model.status, "warn");
  assert.equal(model.moreInfoEntity, "sensor.softener_salt_level");
});

test("derives 30-day regenerations, average interval, last regen and autonomy from smart plug power and weight history", () => {
  const powerRows = [];
  // Regenerations at -24d, -16d, -8d, -2d (average interval = (22 / 3) = 7.3 days)
  for (const d of [24, 16, 8, 2]) {
    const t0 = NOW - d * DAY;
    powerRows.push({ s: "1.0", lu: Math.floor((t0 - 600000) / 1000) });
    powerRows.push({ s: "22.5", lu: Math.floor(t0 / 1000) });
    powerRows.push({ s: "18.0", lu: Math.floor((t0 + 1800000) / 1000) });
    powerRows.push({ s: "1.1", lu: Math.floor((t0 + 3600000) / 1000) });
  }
  const weightRows = [
    { s: "45", lu: Math.floor((NOW - 20 * DAY) / 1000) },
    { s: "25", lu: Math.floor(NOW / 1000) }, // 20 kg consumed in 20 days = 1 kg/day
  ];

  const cfg = {
    salt_weight: "input_number.salt_kg",
    power: "sensor.plug_power",
    capacity_kg: 50,
  };
  const hist = analyzeSoftenerHistory(
    { "sensor.plug_power": powerRows, "input_number.salt_kg": weightRows },
    cfg,
    { now: NOW, isRegenerating: false },
  );

  assert.equal(hist.timeline30d.length, 30);
  assert.equal(hist.regen30dCount, 4);
  assert.ok(Math.abs(hist.avgIntervalDays - 7.3) < 0.2);

  const hass = hassOf({
    "input_number.salt_kg": st(25, { min: 0, max: 50, step: 1, unit_of_measurement: "kg" }),
    "sensor.plug_power": st(24, { unit_of_measurement: "W" }), // active regeneration right now
  });

  const model = computeSoftenerModel(hass, cfg, { "sensor.plug_power": powerRows, "input_number.salt_kg": weightRows }, NOW);
  assert.equal(model.pct, 50);
  assert.equal(model.autonomyDays, 25);
  assert.equal(model.isRegenerating, true);
  assert.equal(model.status, "regen");
});

test("overdue binary sensor triggers warning status when salt is healthy", () => {
  const hass = hassOf({
    "sensor.salt": st(70),
    "binary_sensor.overdue": st("on"),
  });
  const model = computeSoftenerModel(
    hass,
    { salt_level: "sensor.salt", regeneration_overdue: "binary_sensor.overdue" },
    null,
    NOW,
  );
  assert.equal(model.isOverdue, true);
  assert.equal(model.status, "warn");
});

test("refill calls configured script with kg and bags, or updates input_number directly with undo", () => {
  const calls = [];
  const hass = hassOf(
    {
      "input_number.salt_kg": st(15, { min: 0, max: 50, step: 1, unit_of_measurement: "kg" }),
      "script.softener_refill": st("off"),
    },
    { callService: (domain, service, data) => calls.push({ domain, service, data }) },
  );

  // With script refill_action
  const cardWithScript = new WaterSoftenerCard();
  cardWithScript.setConfig({
    salt_weight: "input_number.salt_kg",
    bag_size: 25,
    refill_action: { action: "script.softener_refill" },
  });
  cardWithScript.hass = hass;
  cardWithScript._openRefill();
  assert.equal(cardWithScript._refillOpen, true);
  assert.equal(cardWithScript._refillKg, 25);
  cardWithScript._confirmRefill();
  assert.deepEqual(plain(calls.pop()), {
    domain: "script",
    service: "turn_on",
    data: { entity_id: "script.softener_refill", variables: { kg: 25, bags: 1 } },
  });

  // Autonomous input_number update + undo
  const cardDirect = new WaterSoftenerCard();
  cardDirect.setConfig({ salt_weight: "input_number.salt_kg", bag_size: 25 });
  cardDirect.hass = hass;
  cardDirect._openRefill();
  cardDirect._refillKg = 25;
  cardDirect._confirmRefill();
  assert.deepEqual(plain(calls.pop()), {
    domain: "input_number",
    service: "set_value",
    data: { entity_id: "input_number.salt_kg", value: 40 },
  });
  assert.ok(cardDirect._undo);
  cardDirect._undoLast();
  assert.deepEqual(plain(calls.pop()), {
    domain: "input_number",
    service: "set_value",
    data: { entity_id: "input_number.salt_kg", value: 15 },
  });
});

test("tapping gauge dispatches hass-more-info for salt entity", () => {
  const hass = hassOf({ "sensor.salt_level": st(64) });
  const card = new WaterSoftenerCard();
  card.setConfig({ salt_level: "sensor.salt_level" });
  card.hass = hass;
  card._openMoreInfo("sensor.salt_level");
  assert.equal(card.events[0].type, "hass-more-info");
  assert.deepEqual(plain(card.events[0].detail), { entityId: "sensor.salt_level" });
});

test("mini card renders ring gauge and expands full card via zoom", () => {
  const hass = hassOf({ "sensor.salt": st(64) });
  const mini = new WaterSoftenerMiniCard();
  mini.setConfig({ salt_level: "sensor.salt", bag_size: 25 });
  mini.hass = hass;
  assert.match(mini.shadowRoot.innerHTML, /64%/);
  assert.doesNotMatch(mini.shadowRoot.innerHTML, /class="popup"/);

  mini._expanded = true;
  mini._render();
  assert.match(mini.shadowRoot.innerHTML, /class="popup"/);
  mini._onOutside();
  assert.equal(mini._expanded, false);
});

test("visual editor flattens thresholds and auto-detects device entities", () => {
  const editor = new WaterSoftenerCardEditor();
  editor.setConfig({
    name: "Softener",
    salt_level: "sensor.salt",
    refill_action: { action: "script.refill" },
    thresholds: { warning: 35, critical: 10 },
  });
  const flat = editor._flatten(editor._config);
  assert.equal(flat.warning, 35);
  assert.equal(flat.critical, 10);
  assert.equal(flat.refill_script, "script.refill");

  const back = editor._unflatten({
    ...flat,
    bag_size: 25,
    warning: 30,
    critical: 12,
  });
  assert.equal(back.bag_size, undefined);
  assert.deepEqual(plain(back.thresholds), { critical: 12 });
  assert.deepEqual(plain(back.refill_action), { action: "script.refill" });

  const hass = hassOf(
    {
      "sensor.plug_power": st(12, { device_class: "power", unit_of_measurement: "W" }),
      "sensor.softener_water": st(820, { device_class: "water", unit_of_measurement: "L" }),
      "binary_sensor.softener_regenerating": st("on", { friendly_name: "Regenerating" }),
    },
    {
      entities: {
        "sensor.plug_power": { entity_id: "sensor.plug_power", device_id: "dev1" },
        "sensor.softener_water": { entity_id: "sensor.softener_water", device_id: "dev1" },
        "binary_sensor.softener_regenerating": { entity_id: "binary_sensor.softener_regenerating", device_id: "dev1" },
      },
    },
  );
  const detected = detectDeviceEntities(hass, "dev1");
  assert.deepEqual(plain(detected), {
    power: "sensor.plug_power",
    water: "sensor.softener_water",
    regeneration_active: "binary_sensor.softener_regenerating",
  });

  const miniEditor = new WaterSoftenerMiniCardEditor();
  assert.equal(miniEditor.constructor.defaults().zoom, true);
});

test("water_period labels water tile and partial outage keeps salt stock while flagging missing water", () => {
  const hass = hassOf({
    "sensor.softener_salt_level": st(72, { unit_of_measurement: "%" }),
    "input_number.softener_salt_kg": st(36, { min: 0, max: 50, step: 1, unit_of_measurement: "kg" }),
    "sensor.softener_water": st("unavailable", { unit_of_measurement: "L" }),
    "counter.softener_regenerations": st(9),
  });

  const card = new WaterSoftenerCard();
  card.setConfig({
    salt_level: "sensor.softener_salt_level",
    salt_weight: "input_number.softener_salt_kg",
    water: "sensor.softener_water",
    water_period: "since_regen",
    regenerations: "counter.softener_regenerations",
  });
  card.hass = hass;
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /class="full ok"/);
  assert.match(html, /72 %/);
  assert.match(html, /Water · Since regen/);
  assert.match(html, /Since last regeneration/);
  assert.match(html, /Unavailable/);
  assert.doesNotMatch(html, /0 L/);

  const mini = new WaterSoftenerMiniCard();
  mini.setConfig({
    salt_level: "sensor.softener_salt_level",
    water: "sensor.softener_water",
    water_period: "today",
  });
  mini.hass = hass;
  assert.match(mini.shadowRoot.innerHTML, /72%/);
  assert.match(mini.shadowRoot.innerHTML, /Water: —/);
  assert.doesNotMatch(mini.shadowRoot.innerHTML, /0 L/);
});

test("optional water totals, hardness, pressure and daily water chart render only when configured", () => {
  const baseCard = new WaterSoftenerCard();
  baseCard.setConfig({ salt_level: "sensor.salt" });
  baseCard.hass = hassOf({ "sensor.salt": st(60) });
  assert.doesNotMatch(baseCard.shadowRoot.innerHTML, /class="sub-grid"/);
  assert.doesNotMatch(baseCard.shadowRoot.innerHTML, /class="wbars"/);

  const hass = hassOf({
    "sensor.salt": st(60),
    "sensor.water_today": st(185, { unit_of_measurement: "L" }),
    "sensor.water_7d": st(1120, { unit_of_measurement: "L" }),
    "sensor.water_30d": st("unavailable", { unit_of_measurement: "L" }),
    "sensor.hardness_in": st(32, { unit_of_measurement: "°f" }),
    "sensor.hardness_out": st(6, { unit_of_measurement: "°f" }),
    "sensor.pressure": st(3.4, { unit_of_measurement: "bar" }),
  });

  const now = Date.now();
  const d0 = new Date(now);
  const localMidnight = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate(), 0, 0, 0).getTime();
  const waterTodayRows = [
    // Yesterday (day -1)
    { s: "210", lu: Math.floor((localMidnight - 6 * 3600000) / 1000) },
    // Today: stale carryover at 00:02 before midnight reset to 12 L, then 185 L
    { s: "210", lu: Math.floor((localMidnight + 120000) / 1000) },
    { s: "12", lu: Math.floor((localMidnight + 1800000) / 1000) },
    { s: "185", lu: Math.floor(now / 1000) },
  ];

  const card = new WaterSoftenerCard();
  card.setConfig({
    salt_level: "sensor.salt",
    water: "sensor.water_today",
    water_period: "today",
    water_today: "sensor.water_today",
    water_7d: "sensor.water_7d",
    water_30d: "sensor.water_30d",
    hardness_in: "sensor.hardness_in",
    hardness_out: "sensor.hardness_out",
    pressure: "sensor.pressure",
  });
  card._history.rowsByEntity = { "sensor.water_today": waterTodayRows };
  card.hass = hass;
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /185 L/);
  assert.match(html, /1,120 L/);
  assert.match(html, /Unavailable/);
  assert.match(html, /32 °f → 6 °f/);
  assert.match(html, /3\.4 bar/);
  assert.match(html, /class="wbars"/);
  assert.match(html, /class="wbar-miss"/);
});

test("salt efficiency in kg/m³ ignores refills and requires complete data with positive volume", () => {
  const weightRows = [
    { s: "30", lu: Math.floor((NOW - 28 * DAY) / 1000) },
    { s: "20", lu: Math.floor((NOW - 15 * DAY) / 1000) }, // -10 kg
    { s: "45", lu: Math.floor((NOW - 14 * DAY) / 1000) }, // +25 kg refill (ignored!)
    { s: "39", lu: Math.floor((NOW - 7 * DAY) / 1000) }, // -6 kg
    { s: "35", lu: Math.floor(NOW / 1000) }, // -4 kg => total consumed = 20 kg
  ];

  const cfg = {
    salt_weight: "input_number.salt_kg",
    water_30d: "sensor.water_30d",
  };
  const rows = { "input_number.salt_kg": weightRows };

  // Positive 30d volume (10 m³ = 10000 L) => 20 / 10 = 2.00 kg/m³
  const okModel = computeSoftenerModel(
    hassOf({ "input_number.salt_kg": st(35, { unit_of_measurement: "kg" }), "sensor.water_30d": st(10000, { unit_of_measurement: "L" }) }),
    cfg,
    rows,
    NOW,
  );
  assert.equal(okModel.saltEfficiency?.value, 2);
  assert.equal(okModel.saltEfficiency?.unit, "kg/m³");
  assert.equal(okModel.saltEfficiency?.periodDays, 30);

  // Zero volume => omitted (no division by zero or bogus value)
  const zeroModel = computeSoftenerModel(
    hassOf({ "input_number.salt_kg": st(35, { unit_of_measurement: "kg" }), "sensor.water_30d": st(0, { unit_of_measurement: "L" }) }),
    cfg,
    rows,
    NOW,
  );
  assert.equal(zeroModel.saltEfficiency, null);

  // Missing/unavailable 30d water => omitted
  const missModel = computeSoftenerModel(
    hassOf({ "input_number.salt_kg": st(35, { unit_of_measurement: "kg" }), "sensor.water_30d": st("unavailable", { unit_of_measurement: "L" }) }),
    cfg,
    rows,
    NOW,
  );
  assert.equal(missModel.saltEfficiency, null);
});
