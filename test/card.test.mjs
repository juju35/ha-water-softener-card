import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const {
  STRINGS,
  LANGUAGES,
  computeSoftenerModel,
  computeFilters,
  computeRo,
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

test("filters: life from litres and from the fitting date, whichever ends first, ranked by life left", () => {
  const hass = hassOf({
    "sensor.sed_l": st(1840, { unit_of_measurement: "L" }),
    "sensor.carbon_m3": st(0.5, { unit_of_measurement: "m³" }),
    "input_datetime.carbon_fit": st("2025-11-10", { has_date: true, year: 2025, month: 11, day: 10 }),
    "sensor.uv_life": st(70, { unit_of_measurement: "%" }),
  });
  const filters = plain(
    computeFilters(
      hass,
      {
        filters: [
          { type: "uv", life: "sensor.uv_life" },
          { type: "carbon", months: 6, installed: "input_datetime.carbon_fit", capacity_l: 4000, flow: "sensor.carbon_m3" },
          { type: "sediment", capacity_l: 2000, flow: "sensor.sed_l", months: 6, installed: "2026-01-20" },
          { name: "Mystery", type: "nope" },
        ],
      },
      { now: NOW, tz: "UTC" },
    ),
  );
  assert.deepEqual(
    filters.map((f) => [f.type, f.level]),
    [
      ["sediment", "due"],
      ["carbon", "soon"],
      ["uv", "ok"],
      ["other", "none"],
    ],
  );
  const [sed, carbon, uv] = filters;
  assert.ok(Math.abs(sed.life - 0.08) < 1e-9, "by litres: 160 of 2000 L left");
  // Carbon: 100 days of 6 months by date (0.45), 500 of 4000 L by litres (0.875): the date wins.
  assert.equal(carbon.used, 500, "m³ read in litres");
  assert.ok(Math.abs(carbon.life - (1 - 100 / (6 * 30.44))) < 1e-9);
  assert.equal(new Date(carbon.end).toISOString().slice(0, 10), "2026-05-12");
  assert.equal(uv.life, 0.7, "a life sensor wins");
  // 1840 L in 29 days: 160 L left at 63 L/day, about 3 days.
  assert.equal(sed.daysLeft, 3);
});

test("filters: the fitting day in Home Assistant's time zone", () => {
  // 23:30 UTC on 18 Feb is already 19 Feb in Auckland.
  const late = Date.UTC(2026, 1, 18, 23, 30);
  const [f] = plain(computeFilters(hassOf({}), { filters: [{ type: "carbon", months: 1, installed: "2026-02-18" }] }, { now: late, tz: "Pacific/Auckland" }));
  assert.equal(f.daysLeft, 30 - 1);
});

test("reverse osmosis: produced, TDS before and after, share removed", () => {
  const hass = hassOf({ "sensor.tds_in": st(310, { unit_of_measurement: "ppm" }), "sensor.tds_out": st(12, { unit_of_measurement: "ppm" }) });
  const ro = plain(computeRo(hass, { tds_in: "sensor.tds_in", tds_out: "sensor.tds_out" }));
  assert.equal(ro.produced, null);
  assert.equal(Math.round(ro.removed), 96);
  assert.equal(computeRo(hass, {}), null);
});

test("filters on the card: banner, ranked section, RO tiles, escaped names and the filter changed button", () => {
  const calls = [];
  const day = (d) => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
  const hass = hassOf(
    {
      "sensor.sed_l": st(1900, { unit_of_measurement: "L" }),
      "input_datetime.sed_fit": st(day(40), { has_date: true }),
      "script.carbon_done": st("off"),
      "sensor.tds_out": st(12, { unit_of_measurement: "ppm" }),
    },
    { callService: (domain, service, data) => calls.push({ domain, service, data }), config: { time_zone: "UTC" } },
  );
  const card = new WaterSoftenerCard();
  card.setConfig({
    filters: [
      { name: '<img src=x onerror="1">', type: "sediment", capacity_l: 2000, flow: "sensor.sed_l", installed: "input_datetime.sed_fit" },
      { type: "carbon", months: 6, installed: day(150), action: "script.carbon_done" },
    ],
    tds_out: "sensor.tds_out",
    salt_level: "sensor.salt",
  });
  card.hass = hass;
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /class="fbanner"/);
  assert.match(html, /Change the sediment filter/);
  assert.match(html, /1,900 L filtered of its 2,000 · the others follow/);
  assert.match(html, /class="fname">&lt;img src=x onerror=&quot;1&quot;&gt;</);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /class="pill warn"[^>]*>\s*<span class="dot"><\/span>\s*<span class="ink">Change 1 filter</);
  assert.match(html, /Sediment filter changed/);
  // The header draws one cartridge per filter, the one to change in the alert colour, and the RO reservoir.
  assert.equal((html.match(/class="ws-cart /g) || []).length, 2);
  assert.match(html, /class="ws-cart due"/);
  assert.match(html, /class="ws-ro"/);
  assert.match(html, /Reverse osmosis/);
  assert.match(html, /12 ppm/);
  assert.ok(html.indexOf("frow crit") < html.indexOf("frow warn"), "the one to change first");
  assert.match(html, /data-act="filter-changed" data-idx="0"/);
  // Its fitting date set to today; the carbon block's script gets the filter's name.
  card._filterChanged(0);
  assert.equal(calls.length, 0, "nothing before the undo expires");
  card._commit();
  assert.deepEqual(plain(calls.pop()), { domain: "input_datetime", service: "set_datetime", data: { entity_id: "input_datetime.sed_fit", date: new Date().toISOString().slice(0, 10) } });
  assert.equal(calls.length, 0, "a plain flow sensor is not reset");
  card._filterChanged(1);
  assert.equal(calls.length, 0, "nothing before the undo expires");
  card._commit();
  assert.deepEqual(plain(calls.pop()), { domain: "script", service: "turn_on", data: { entity_id: "script.carbon_done", variables: { filter: "Carbon block" } } });
  // Without filters nor RO sensors, nothing new shows.
  const plainCard = new WaterSoftenerCard();
  plainCard.setConfig({});
  plainCard.hass = hassOf({});
  assert.doesNotMatch(plainCard.shadowRoot.innerHTML, /class="(fbanner|fsec|fro|ws-cart[^"]*|ws-ro)"/);
});

test("filter changed: a counter or a utility meter flow goes back to zero, then the fitting date is set", () => {
  const calls = [];
  const hass = hassOf(
    {
      "counter.sed_l": st(1900),
      "sensor.carbon_l": st(800, { unit_of_measurement: "L", meter_period: "yearly" }),
      "input_datetime.sed_fit": st("2025-01-01", { has_date: true }),
      "input_datetime.carbon_fit": st("2025-01-01", { has_date: true }),
    },
    { callService: (domain, service, data) => calls.push({ domain, service, data }), config: { time_zone: "UTC" } },
  );
  const card = new WaterSoftenerCard();
  card.setConfig({
    filters: [
      { type: "sediment", capacity_l: 2000, flow: "counter.sed_l", installed: "input_datetime.sed_fit" },
      { type: "carbon", capacity_l: 1000, flow: "sensor.carbon_l", installed: "input_datetime.carbon_fit" },
    ],
  });
  card.hass = hass;
  const idx = (type) => card._filters().find((f) => f.type === type).index;
  card._filterChanged(idx("sediment"));
  assert.equal(calls.length, 0, "nothing before the undo expires");
  card._commit();
  assert.deepEqual(
    plain(calls.splice(0)).map((c) => [c.domain, c.service, c.data.entity_id]),
    [
      ["counter", "reset", "counter.sed_l"],
      ["input_datetime", "set_datetime", "input_datetime.sed_fit"],
    ],
  );
  card._filterChanged(idx("carbon"));
  assert.equal(calls.length, 0, "nothing before the undo expires");
  card._commit();
  assert.deepEqual(
    plain(calls.splice(0)).map((c) => [c.domain, c.service, c.data.entity_id]),
    [
      ["utility_meter", "reset", "sensor.carbon_l"],
      ["input_datetime", "set_datetime", "input_datetime.carbon_fit"],
    ],
  );
});

test("header art: the softener alone keeps its size, filters and RO widen it", () => {
  const art = softenerArtSvg;
  assert.match(art({ pct: 50 }), /viewBox="0 0 114 68"/);
  const svg = art({ pct: 50 }, { filters: [{ level: "ok" }, { level: "soon" }, { level: "due" }], ro: true });
  assert.match(svg, /viewBox="0 0 212 68"/);
  assert.equal((svg.match(/class="ws-cart /g) || []).length, 3);
  assert.match(svg, /class="ws-ro"/);
});

test("filters without a softener: the card is about the first one to change", () => {
  const day = (d) => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
  const draw = (config, states = {}, Card = WaterSoftenerCard) => {
    const card = new Card();
    card.setConfig(config);
    card.hass = hassOf(states, { config: { time_zone: "UTC" } });
    return card.shadowRoot.innerHTML.replace(/<style>[\s\S]*?<\/style>/, "");
  };
  const filter = { type: "other", name: "Cartridge", capacity_l: "input_number.cap", days: "input_number.days", flow: "sensor.l", installed: day(20), stock: "input_number.stock" };
  const states = { "input_number.cap": st(3, { unit_of_measurement: "m³" }), "input_number.days": st(120), "sensor.l": st(300, { unit_of_measurement: "L" }), "input_number.stock": st(2) };
  const html = draw({ filters: [filter] }, states);
  assert.match(html, /class="hdr[^"]* sink"/);
  assert.doesNotMatch(html, /Salt level|Regenerations|class="scene|SALT/);
  assert.match(html, /class="name">Cartridge</);
  assert.match(html, /class="ink">Good</);
  assert.match(html, /83 % left · 100 days/);
  assert.match(html, /Life left<\/div>\s*<div class="val">83 %<\/div>\s*<div class="note">of 120 days/);
  assert.match(html, /in 100 days/);
  assert.match(html, /300 L<\/div>\s*<div class="note">of 3,000 L/);
  assert.match(html, /Cartridges in stock<\/div>\s*<div class="val">2</);
  assert.match(draw({ filters: [filter] }, { ...states, "input_number.stock": st(0) }), /class="pill warn"[\s\S]*No spare cartridge[\s\S]*order one/);
  const mini = draw({ filters: [filter] }, states, WaterSoftenerMiniCard);
  assert.match(mini, /class="ring-pct">83%</);
  assert.match(mini, /100 d[\s\S]*Change on [\s\S]*2 in stock/);
  // The water meter alone does not make a softener; a salt sensor does.
  assert.match(draw({ filters: [filter], water_today: "sensor.l" }, states), / sink"/);
  assert.doesNotMatch(draw({ filters: [filter], salt_level: "sensor.salt" }, states), / sink"/);
  assert.doesNotMatch(draw({}), / sink"/);
});

test("filters: own thresholds replace the usual ones, the end always counts", () => {
  const at = (elapsed, thresholds) => {
    const installed = new Date(NOW - elapsed * DAY).toISOString().slice(0, 10);
    return plain(computeFilters(hassOf({ "input_number.warn": st(15) }), { filters: [{ days: 120, installed, thresholds }] }, { now: NOW, tz: "UTC" }))[0].level;
  };
  assert.deepEqual([at(50), at(60), at(103), at(120)], ["ok", "soon", "due", "due"]);
  const days = { soon_days: "input_number.warn" };
  assert.deepEqual([at(60, days), at(104, days), at(105, days), at(119, days), at(120, days)], ["ok", "ok", "soon", "soon", "due"]);
  assert.deepEqual([at(100, { soon_life: 20, due_life: 5 }), at(115, { soon_life: 20, due_life: 5 })], ["soon", "due"]);
});

test("filter changed: shown at once, undone in five seconds, saved when the card goes", () => {
  const calls = [];
  const states = { "input_datetime.fit": st("2025-01-01", { has_date: true }), "input_number.stock": st(2), "sensor.l": st(900, { unit_of_measurement: "L" }) };
  const card = new WaterSoftenerCard();
  card.setConfig({ filters: [{ name: "Cartridge", capacity_l: 1000, days: 120, flow: "sensor.l", installed: "input_datetime.fit", stock: "input_number.stock" }] });
  card.hass = hassOf(states, { callService: (domain, service, data) => calls.push([domain, service, data.entity_id, data.value ?? null]), config: { time_zone: "UTC" } });
  const html = () => card.shadowRoot.innerHTML;
  assert.match(html(), /class="ink">To change/);
  card._filterChanged(0);
  assert.match(html(), /100 % left · 120 days/);
  assert.match(html(), /Cartridge changed · 1 in stock/);
  card._undoLast();
  assert.match(html(), /class="ink">To change/);
  assert.deepEqual(calls, []);
  card._filterChanged(0);
  card.disconnectedCallback();
  assert.deepEqual(plain(calls.splice(0)), [["input_number", "set_value", "input_number.stock", 1], ["input_datetime", "set_datetime", "input_datetime.fit", null]]);
  assert.equal(card._undo, null);
});

test("filter changed: the old state does not flash back before the entities follow", () => {
  const states = { "input_datetime.fit": st("2025-01-01", { has_date: true }), "input_number.stock": st(2) };
  const card = new WaterSoftenerCard();
  card.setConfig({ filters: [{ name: "Cartridge", days: 120, installed: "input_datetime.fit", stock: "input_number.stock" }] });
  const update = (s) => (card.hass = hassOf(s, { callService: () => {}, config: { time_zone: "UTC" } }));
  update(states);
  const shown = () => /class="ink">To change/.test(card.shadowRoot.innerHTML);
  card._filterChanged(0);
  card._commit();
  card._render();
  assert.equal(shown(), false, "saved, not told by the entities yet");
  // The stock came first: not taken off twice.
  update({ ...states, "input_number.stock": st(1) });
  assert.equal(shown(), false);
  assert.match(card.shadowRoot.innerHTML, /<div class="val">1<\/div>/);
  card._settled();
  assert.equal(shown(), true, "what the entities say in the end");
});

test("a declared reserve at zero is to check, and the salt alarm has its own tile (#2)", () => {
  const states = (kg, alarm) => ({
    "sensor.kg": st(kg, { unit_of_measurement: "kg" }),
    "binary_sensor.alarm": st(alarm),
  });
  const model = (kg, alarm, config = {}) => computeSoftenerModel(hassOf(states(kg, alarm)), { salt_weight: "sensor.kg", ...config }, null, NOW);
  assert.equal(model(0, "off").statusText, "Out of salt");
  for (const salt_source of ["declared", "estimated"]) {
    const m = model(0, "off", { salt_source, salt_alarm: "binary_sensor.alarm" });
    assert.deepEqual([m.status, m.statusText, m.saltAlert], ["warn", "Check the salt", true]);
  }
  // The alarm speaks first, whatever the reserve says; unavailable, it says nothing.
  for (const salt_source of ["declared", "measured"]) assert.equal(model(40, "on", { salt_source, salt_alarm: "binary_sensor.alarm" }).statusText, "Salt alarm");
  assert.equal(model(40, "unavailable", { salt_alarm: "binary_sensor.alarm" }).status, "ok");
  assert.equal(model(40, "off", { salt_source: "constructor" }).saltSource, "measured");

  const card = new WaterSoftenerCard();
  card._config = { salt_weight: "sensor.kg", salt_source: "declared", salt_alarm: "binary_sensor.alarm" };
  card._hass = hassOf(states(0, "<b>on"));
  const tiles = card._renderTiles(computeSoftenerModel(card._hass, card._config, null, NOW), "en");
  assert.match(tiles, /Declared salt reserve[\s\S]*0 kg[\s\S]*Not weighed/);
  assert.match(tiles, /Salt alarm/);
  assert.doesNotMatch(tiles, /<b>/);
  // Home Assistant's translations load after the states: the tile is drawn again with them, and only then.
  const before = card._signature();
  assert.equal(card._signature(), before);
  card._hass = { ...card._hass, formatEntityState: () => "Problème" };
  assert.notEqual(card._signature(), before);
  // Nothing configured for them: no empty tile.
  assert.doesNotMatch(tiles, /Autonomy|Last regen|Regenerations/);
});

test("neither the reserve nor the alarm answers: the salt is unknown, not ready (#2)", () => {
  const config = { salt_weight: "sensor.kg", salt_alarm: "binary_sensor.alarm", water: "sensor.water" };
  const hass = (kg, alarm, water = 1420) => hassOf({ "sensor.kg": st(kg, { unit_of_measurement: "kg" }), "binary_sensor.alarm": st(alarm), "sensor.water": st(water, { unit_of_measurement: "L" }) });
  const model = (h, c = config) => computeSoftenerModel(h, c, null, NOW);
  for (const away of ["unavailable", "unknown"]) {
    const m = model(hass(away, away));
    assert.deepEqual([m.status, m.statusText], ["no_data", "Salt unknown"]);
  }
  assert.equal(model(hass("unavailable", "off")).statusText, "Ready", "the alarm still answers");
  assert.equal(model(hass(20, "unavailable")).statusText, "Ready", "the reserve still answers");
  assert.equal(model(hass("unavailable", "off"), { salt_weight: "sensor.kg", water: "sensor.water" }).statusText, "Salt unknown", "no alarm set");
  assert.equal(model(hass(20, "off"), { water: "sensor.water" }).statusText, "Ready", "no salt entity: nothing to know");
  assert.equal(model(hass("unavailable", "unavailable", "unavailable")).statusText, "No data");
  const card = new WaterSoftenerCard();
  card._config = config;
  card._hass = hass("unavailable", "unavailable");
  assert.match(card._renderHeader(model(card._hass), "en"), /Salt unknown[\s\S]*<div class="sub">1,420 L</);
});

test("a reserve above the tank's capacity: neither ready nor 100 %, on both cards (#2)", () => {
  const html = (Card, kg, states = {}, config = {}) => {
    const card = new Card();
    card._config = { salt_weight: "sensor.kg", capacity_kg: 42, ...config };
    card._hass = hassOf({ "sensor.kg": st(kg, { unit_of_measurement: "kg" }), ...states });
    const model = computeSoftenerModel(card._hass, card._config, null, NOW);
    return [model, Card === WaterSoftenerCard ? card._renderHeader(model, "en") : String(card._view(model, "en"))];
  };
  const [model, header] = html(WaterSoftenerCard, 51);
  assert.deepEqual([model.status, model.statusText], ["warn", "Check the salt"]);
  assert.match(header, /<div class="sub">51 kg</);
  const [, mini] = html(WaterSoftenerMiniCard, 51);
  assert.match(mini, /ring-pct">51 kg<[\s\S]*Check the salt/);
  assert.match(mini, /ring-val" stroke-dasharray="0\.0 /);
  for (const Card of [WaterSoftenerCard, WaterSoftenerMiniCard]) {
    assert.doesNotMatch(html(Card, 51)[1], /100 ?%/);
    assert.match(html(Card, 42)[1], /100 ?%/, "full is full");
  }
  // What matters more keeps its place
  const alarm = html(WaterSoftenerCard, 51, { "binary_sensor.alarm": st("on") }, { salt_alarm: "binary_sensor.alarm" })[0];
  assert.equal(alarm.status, "crit");
  assert.equal(html(WaterSoftenerCard, 51, { "binary_sensor.run": st("on") }, { regeneration_active: "binary_sensor.run" })[0].status, "regen");
});

test("a reserve above the tank's capacity is pointed out (#2)", () => {
  const tiles = (kg, config) => {
    const card = new WaterSoftenerCard();
    card._config = { salt_weight: "sensor.kg", ...config };
    card._hass = hassOf({ "sensor.kg": st(kg, { unit_of_measurement: "kg" }) });
    return card._renderTiles(computeSoftenerModel(card._hass, card._config, null, NOW), "en");
  };
  for (const salt_source of ["measured", "declared"]) assert.match(tiles(51, { capacity_kg: 42, salt_source }), /class="tile[^"]* over[\s\S]*51 kg[\s\S]*Tank: 42 kg max/);
  assert.match(tiles(42, { capacity_kg: 42 }), /100 %[\s\S]*42 kg left/, "full");
  assert.doesNotMatch(tiles(80, {}), /Tank:/, "a guessed capacity proves nothing");
});

test("salt_max_age: a reserve read too long ago is to confirm, not empty (#21)", () => {
  const ago = (days) => new Date(NOW - days * DAY).toISOString();
  const model = (kg, days, config = {}, states = {}, rows = null) =>
    computeSoftenerModel(
      hassOf({ "sensor.kg": { ...st(kg, { unit_of_measurement: "kg" }), last_updated: ago(days) }, "binary_sensor.alarm": st("off"), ...states }),
      { salt_weight: "sensor.kg", capacity_kg: 50, salt_alarm: "binary_sensor.alarm", ...config },
      rows,
      NOW,
    );
  const told = (m) => [m.status, m.statusText, m.saltStale];
  assert.deepEqual(told(model(0, 5)), ["crit", "Out of salt", false], "no limit by default");
  for (const salt_max_age of [172800, "172800", "48:00:00", { days: 2 }]) {
    assert.deepEqual(told(model(0, 5, { salt_max_age })), ["no_data", "Salt to confirm", true], JSON.stringify(salt_max_age));
    assert.deepEqual(told(model(0, 1, { salt_max_age })), ["crit", "Out of salt", false]);
  }
  for (const salt_max_age of [0, "", "often", null, {}]) assert.equal(model(0, 5, { salt_max_age }).saltStale, false);
  const limit = { salt_max_age: { days: 2 } };
  // Low, above the tank, declared: the same
  for (const [kg, more] of [[10, {}], [80, {}], [0, { salt_source: "declared" }], [40, {}]]) assert.equal(model(kg, 5, { ...limit, ...more }).statusText, "Salt to confirm");
  // The same value reported again is a reading
  assert.equal(model(0, 5, limit, { "sensor.kg": { ...st(0), last_updated: ago(5), last_reported: ago(0) } }).saltStale, false);
  // The date of another entity, whatever the sensor says; one that tells no date proves nothing
  const dated = { ...limit, salt_updated: "sensor.read" };
  assert.equal(model(0, 0, dated, { "sensor.read": st(ago(5)) }).saltStale, true);
  assert.equal(model(0, 5, dated, { "sensor.read": st(ago(1)) }).saltStale, false);
  for (const s of ["unavailable", "12", "soon"]) assert.deepEqual([model(0, 0, dated, { "sensor.read": st(s) }).saltStale, model(0, 0, dated, { "sensor.read": st(s) }).saltReadAt], [true, null], s);
  // An active alarm, a regeneration and an overdue one keep their place; no reserve at all is unknown
  assert.equal(model(0, 5, limit, { "binary_sensor.alarm": st("on") }).statusText, "Salt alarm");
  assert.equal(model(0, 5, { ...limit, regeneration_overdue: "binary_sensor.late" }, { "binary_sensor.late": st("on") }).status, "warn");
  assert.equal(model("unavailable", 5, limit).saltStale, false);
  // No autonomy from an old reserve; the softener's own is still shown
  const rows = { "sensor.kg": [30, 25, 20].map((s, i) => ({ s: String(s), lu: (NOW - (25 - i * 5) * DAY) / 1000 })) };
  assert.ok(model(20, 5, {}, {}, rows).autonomyDays > 0);
  assert.equal(model(20, 5, limit, {}, rows).autonomyDays, null);
  assert.equal(model(20, 5, { ...limit, autonomy: "sensor.left" }, { "sensor.left": st(9) }, rows).autonomyDays, 9);

  const old = model(0, 5, limit);
  const full = new WaterSoftenerCard();
  full._config = limit;
  full._hass = hassOf();
  assert.match(full._renderTiles(old, "en"), /class="tile na[\s\S]*Salt to confirm · Last reading Feb 13/);
  assert.match(full._renderHeader(old, "en"), /Salt to confirm[\s\S]*Last reading Feb 13/);
  const mini = new WaterSoftenerMiniCard();
  mini._config = limit;
  mini._hass = hassOf();
  assert.match(String(mini._view(old, "en")), /Salt to confirm[\s\S]*Last reading Feb 13/);
  // The card is drawn again once the reading gets too old
  full._hass = hassOf({ "sensor.kg": { ...st(3), last_updated: new Date(Date.now() - 60000).toISOString() } });
  const drawn = [3600, 5].map((salt_max_age) => {
    full._config = { salt_weight: "sensor.kg", salt_max_age };
    return full._signature();
  });
  assert.notEqual(...drawn);
  const ed = new WaterSoftenerCardEditor();
  assert.deepEqual(plain(ed._unflatten({ ...ed._flatten({}), salt_max_age: { days: 0, hours: 0, minutes: 0, seconds: 0 } })), {});
  assert.deepEqual(plain(ed._unflatten({ ...ed._flatten({}), salt_max_age: { days: 2, hours: 0 } })), { salt_max_age: { days: 2, hours: 0 } });
});

test("salt_valid: a reserve its sensor does not confirm is to check, a confirmed zero stays a zero (#21)", () => {
  const ago = (days) => new Date(NOW - days * DAY).toISOString();
  const base = { salt_weight: "sensor.kg", capacity_kg: 50, salt_valid: "binary_sensor.valid" };
  const hass = (kg, validity, states = {}) => hassOf({ "sensor.kg": st(kg, { unit_of_measurement: "kg" }), ...(validity === null ? {} : { "binary_sensor.valid": st(validity) }), ...states });
  const model = (kg, validity, config = {}, states = {}, rows = null) => computeSoftenerModel(hass(kg, validity, states), { ...base, ...config }, rows, NOW);
  const told = (m) => [m.status, m.statusText, m.pct, m.saltKg];
  assert.deepEqual(told(model(0, "on")), ["crit", "Out of salt", 0, 0]);
  assert.deepEqual(told(model(0, "off", { salt_valid: undefined })), ["crit", "Out of salt", 0, 0], "no option, no change");
  for (const validity of ["off", "unavailable", "unknown", null]) {
    for (const [kg, more] of [[0, {}], [10, {}], [40, {}], [80, {}], [0, { salt_source: "declared" }]]) assert.deepEqual(told(model(kg, validity, more)), ["no_data", "To check", null, null], `${validity} ${kg}`);
  }
  // Without a salt entity there is no reading to check; nothing read at all is still no data
  assert.equal(model(0, "off", { salt_weight: undefined, water: "sensor.water" }, { "sensor.water": st(5) }).statusText, "Ready");
  assert.equal(model("unavailable", "unavailable").statusText, "No data");
  // Together with the age: not confirmed comes first, confirmed but old is still to confirm
  const old = { salt_updated: "sensor.read", salt_max_age: { days: 2 } };
  const read = { "sensor.read": st(ago(5)) };
  assert.equal(model(0, "off", old, read).statusText, "To check");
  assert.equal(model(0, "on", old, read).statusText, "Salt to confirm");
  // The alarm speaks first in both cases, a regeneration and an overdue one keep their place
  for (const validity of ["on", "off"]) assert.equal(model(0, validity, { salt_alarm: "binary_sensor.alarm" }, { "binary_sensor.alarm": st("on") }).statusText, "Salt alarm");
  assert.equal(model(0, "off", { regeneration_active: "binary_sensor.run" }, { "binary_sensor.run": st("on") }).status, "regen");
  assert.equal(model(0, "off", { regeneration_overdue: "binary_sensor.late" }, { "binary_sensor.late": st("on") }).status, "warn");

  const shown = (Card, validity, more = {}, states = {}) => {
    const card = new Card();
    card._config = { ...base, ...more };
    card._hass = hass(0, validity, states);
    return String(card._view(computeSoftenerModel(card._hass, card._config, null, NOW), "en"));
  };
  const full = shown(WaterSoftenerCard, "off");
  assert.match(full, /To check[\s\S]*<div class="sub">Salt unknown<[\s\S]*class="tile na[\s\S]*<div class="val">—<\/div>\s*<div class="note">To check</);
  assert.doesNotMatch(full, /0 %|0 kg|Autonomy/);
  assert.match(shown(WaterSoftenerCard, "off", old, read), /class="note">To check · Last reading Feb 13</);
  assert.match(shown(WaterSoftenerCard, "off", { salt_alarm: "binary_sensor.alarm" }, { "binary_sensor.alarm": st("on") }), /class="ink">Salt alarm<[\s\S]*class="note">To check</);
  const mini = shown(WaterSoftenerMiniCard, "off");
  assert.match(mini, /ring-val" stroke-dasharray="0\.0 [\s\S]*ring-pct">—<[\s\S]*To check/);
  assert.match(shown(WaterSoftenerMiniCard, "on"), /ring-pct">0%<[\s\S]*Out of salt/);

  // Drawn again when the sensor changes
  const card = new WaterSoftenerCard();
  card._config = base;
  const drawn = ["on", "off"].map((validity) => {
    card._hass = hass(0, validity);
    return card._signature();
  });
  assert.notEqual(...drawn);
  const names = (fields) => fields.flatMap((f) => (f.schema ? names(f.schema) : f));
  for (const Editor of [WaterSoftenerCardEditor, WaterSoftenerMiniCardEditor]) {
    const ed = new Editor();
    assert.deepEqual(plain(names(ed._schema()).find((f) => f.name === "salt_valid")?.selector), { entity: { domain: "binary_sensor" } });
  }
});

test("salt_valid: false zeros of the history are no salt used (#21)", () => {
  const at = (days, s = 0) => (NOW - days * DAY) / 1000 + s;
  const base = { salt_weight: "sensor.kg", capacity_kg: 50, salt_valid: "binary_sensor.valid", autonomy: "" };
  const days = (validity, rows, state = "on") =>
    computeSoftenerModel(hassOf({ "sensor.kg": st(20), "binary_sensor.valid": st(state) }), base, { "sensor.kg": rows.map(([s, lu]) => ({ s, lu })), ...(validity ? { "binary_sensor.valid": validity.map(([s, lu]) => ({ s, lu })) } : {}) }, NOW).autonomyDays;
  const real = [["30", at(20)], ["25", at(10)], ["20", at(1)]];
  const failed = [["30", at(20)], ["0", at(15)], ["30", at(14)], ["25", at(10)], ["20", at(1)]];
  assert.equal(days(null, real), 40);
  assert.equal(days(null, failed), 10);
  for (const away of ["off", "unavailable", "unknown"]) {
    // The sensor tells a moment after the level
    assert.equal(days([["on", at(25)], [away, at(15, 2)], ["on", at(14)]], failed), 40, away);
  }
  assert.equal(days([["on", at(12)]], real), 40, "older than the sensor: kept");
  assert.equal(days([["on", at(25)], ["off", at(0.5)]], real, "off"), null, "not confirmed now: no autonomy");
});
