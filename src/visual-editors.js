// ---------------------------------------------------------------------------
// Visual editors (ha-form) with device/plug entity auto-detection
// ---------------------------------------------------------------------------
import { LANGUAGES } from "./core.js";
import { lang, t } from "./helpers.js";
import {
  DEFAULT_BAG_SIZE,
  DEFAULT_CRITICAL_PCT,
  DEFAULT_POWER_THRESHOLD,
  DEFAULT_WARNING_PCT,
  detectDeviceEntities,
} from "./softener-math.js";

const NUMBER_OR_SENSOR = { domain: ["input_number", "sensor"] };
const BUTTON_OR_SCRIPT = { domain: ["script", "input_button", "button"] };

export class WaterSoftenerEditorBase extends HTMLElement {
  static defaults() {
    return {
      bag_size: DEFAULT_BAG_SIZE,
      power_threshold: DEFAULT_POWER_THRESHOLD,
      illustration_theme: "auto",
      language: "",
      water_period: "",
      salt_source: "measured",
      show_history: true,
      show_water_chart: true,
      animations: true,
      compact: false,
    };
  }

  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _tr(k) {
    return t(this._hass, this._config, k);
  }

  _flatten(config) {
    const { thresholds, refill_action, ...rest } = config;
    const actionVal = typeof refill_action === "string" ? refill_action : refill_action?.action || refill_action?.service || "";
    return {
      ...this.constructor.defaults(),
      ...rest,
      refill_script: actionVal,
      warning: thresholds?.warning ?? DEFAULT_WARNING_PCT,
      critical: thresholds?.critical ?? DEFAULT_CRITICAL_PCT,
    };
  }

  _unflatten(raw) {
    const defaults = this.constructor.defaults();
    const out = { ...raw };
    const warn = out.warning;
    const crit = out.critical;
    const refillScript = out.refill_script;
    delete out.warning;
    delete out.critical;
    delete out.refill_script;
    delete out.device_id;

    for (const [k, v] of Object.entries(out)) {
      // The duration field gives zeros once emptied.
      if ((k === "salt_max_age" && v && typeof v === "object" && !Object.values(v).some(Number)) || v === "" || v === undefined || v === null || (k in defaults && v === defaults[k])) delete out[k];
    }

    if (refillScript) {
      const prevData = typeof this._config?.refill_action === "object" ? this._config.refill_action.data : undefined;
      out.refill_action = prevData ? { action: refillScript, data: prevData } : { action: refillScript };
    } else {
      delete out.refill_action;
    }

    const th = {};
    if (warn !== undefined && warn !== null && warn !== "" && Number(warn) !== DEFAULT_WARNING_PCT) th.warning = Number(warn);
    if (crit !== undefined && crit !== null && crit !== "" && Number(crit) !== DEFAULT_CRITICAL_PCT) th.critical = Number(crit);
    if (Object.keys(th).length) out.thresholds = th;
    return out;
  }

  _schema() {
    const tr = (k) => this._tr(k);
    return [
      { name: "name", selector: { text: {} } },
      { name: "device_id", selector: { device: {} } },
      { name: "salt_level", selector: { entity: NUMBER_OR_SENSOR } },
      { name: "salt_weight", selector: { entity: NUMBER_OR_SENSOR } },
      {
        name: "salt_source",
        selector: { select: { mode: "dropdown", options: ["measured", "estimated", "declared"].map((value) => ({ value, label: tr(`salt_source_${value}`) })) } },
      },
      { name: "salt_alarm", selector: { entity: { domain: ["binary_sensor", "input_boolean"] } } },
      { name: "salt_updated", selector: { entity: { domain: ["sensor", "input_datetime"] } } },
      { name: "salt_max_age", selector: { duration: { enable_day: true } } },
      { name: "salt_valid", selector: { entity: { domain: "binary_sensor" } } },
      { name: "power", selector: { entity: { domain: "sensor" } } },
      { name: "water", selector: { entity: { domain: "sensor" } } },
      {
        name: "water_period",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "", label: tr("water_period_auto") },
              { value: "since_regen", label: tr("water_period_since_regen_full") },
              { value: "today", label: tr("water_period_today_full") },
              { value: "total", label: tr("water_period_total_full") },
            ],
          },
        },
      },
      {
        type: "expandable",
        name: "",
        flatten: true,
        title: tr("ed_water_section"),
        icon: "mdi:water-check",
        schema: [
          { name: "water_today", selector: { entity: NUMBER_OR_SENSOR } },
          { name: "water_7d", selector: { entity: NUMBER_OR_SENSOR } },
          { name: "water_30d", selector: { entity: NUMBER_OR_SENSOR } },
          { name: "hardness_in", selector: { entity: NUMBER_OR_SENSOR } },
          { name: "hardness_out", selector: { entity: NUMBER_OR_SENSOR } },
          { name: "pressure", selector: { entity: NUMBER_OR_SENSOR } },
          { name: "salt_consumption", selector: { entity: NUMBER_OR_SENSOR } },
          { name: "ro_produced", selector: { entity: NUMBER_OR_SENSOR } },
          { name: "tds_in", selector: { entity: NUMBER_OR_SENSOR } },
          { name: "tds_out", selector: { entity: NUMBER_OR_SENSOR } },
        ],
      },
      {
        type: "expandable",
        name: "",
        flatten: true,
        title: tr("ed_regen_section"),
        icon: "mdi:water-sync",
        schema: [
          { name: "regeneration_active", selector: { entity: { domain: ["binary_sensor", "input_boolean", "switch"] } } },
          { name: "regeneration_overdue", selector: { entity: { domain: ["binary_sensor", "input_boolean"] } } },
          { name: "regenerations", selector: { entity: { domain: ["counter", "sensor", "input_number"] } } },
          { name: "autonomy", selector: { entity: { domain: "sensor" } } },
          { name: "next_refill", selector: { entity: { domain: "sensor" } } },
          { name: "power_threshold", selector: { number: { min: 1, max: 500, mode: "box" } } },
        ],
      },
      {
        type: "expandable",
        name: "",
        flatten: true,
        title: tr("ed_refill_section"),
        icon: "mdi:sack",
        schema: [
          { name: "refill_script", selector: { entity: BUTTON_OR_SCRIPT } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "bag_size", selector: { number: { min: 1, max: 100, mode: "box" } } },
              { name: "capacity_kg", selector: { number: { min: 1, max: 500, mode: "box" } } },
              { name: "warning", selector: { number: { min: 1, max: 99, mode: "box" } } },
              { name: "critical", selector: { number: { min: 0, max: 99, mode: "box" } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        flatten: true,
        title: tr("ed_appearance"),
        icon: "mdi:palette",
        schema: [
          { name: "icon", selector: { icon: {} } },
          ...this._extraAppearance(),
          { name: "illustration_theme", selector: { select: { mode: "dropdown", options: ["auto", "day", "night"].map((v) => ({ value: v, label: tr(`theme_${v}`) })) } } },
          {
            name: "language",
            selector: { select: { mode: "dropdown", options: [{ value: "", label: tr("lang_auto") }, ...LANGUAGES.map(([value, label]) => ({ value, label }))] } },
          },
        ],
      },
    ];
  }

  _extraAppearance() {
    return [
      {
        type: "grid",
        name: "",
        schema: ["show_history", "show_water_chart", "animations", "compact"].map((name) => ({ name, selector: { boolean: {} } })),
      },
    ];
  }

  _applyDeviceDetection(raw) {
    const devId = raw?.device_id;
    if (!devId || devId === this._lastDeviceId) return raw;
    this._lastDeviceId = devId;
    const detected = detectDeviceEntities(this._hass, devId);
    const merged = { ...raw };
    for (const [k, entityId] of Object.entries(detected)) {
      if (!merged[k]) merged[k] = entityId;
    }
    return merged;
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const raw = this._applyDeviceDetection(ev.detail.value || {});
        const config = this._unflatten(raw);
        this._config = config;
        this._dataFor = config;
        this._form.data = this._flatten(config);
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    if (this._dataFor !== this._config) {
      this._dataFor = this._config;
      this._form.data = this._flatten(this._config);
    }
    const schema = this._schema();
    const key = JSON.stringify([lang(this._hass, this._config), schema]);
    if (this._schemaKey !== key) {
      this._schemaKey = key;
      this._form.computeLabel = (s) => (this._tr(`ed_${s.name}`) !== `ed_${s.name}` ? this._tr(`ed_${s.name}`) : this._tr(s.name));
      this._form.computeHelper = (s) => {
        const hk = `ed_${s.name}_helper`;
        const v = this._tr(hk);
        return v !== hk ? v : undefined;
      };
      this._form.schema = schema;
    }
  }
}

export class WaterSoftenerCardEditor extends WaterSoftenerEditorBase {}

export class WaterSoftenerMiniCardEditor extends WaterSoftenerEditorBase {
  static defaults() {
    return { ...WaterSoftenerEditorBase.defaults(), zoom: true };
  }

  _extraAppearance() {
    return [
      {
        type: "grid",
        name: "",
        schema: ["zoom", "show_history", "show_water_chart", "animations"].map((name) => ({ name, selector: { boolean: {} } })),
      },
    ];
  }
}
