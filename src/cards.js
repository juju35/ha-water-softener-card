// ---------------------------------------------------------------------------
// Cards: WaterSoftenerCard and WaterSoftenerMiniCard
// ---------------------------------------------------------------------------
import { ringGaugeSvg, softenerArtSvg, softenerArtWidth } from "./artwork.js";
import { basementSvg, fitScene, sceneEdge, sinkSvg } from "./scene.js";
import { ICONS, wsPlacePill } from "./core.js";
import {
  computeFilters,
  computeRo,
  FILTER_ICONS,
  filterDueTitle,
  filterName,
  filterShortName,
  filtersDueCount,
  filtersOnly,
  filterWatchedIds,
  renderFilterAction,
  renderFilterBanner,
  renderFilters,
  renderFilterTiles,
  renderRo,
  wsToday,
} from "./filters.js";
import { clamp, domainOf, esc, fmtDateShort, fmtNum, intlLocale, lang, svgIcon, t } from "./helpers.js";
import { rcMorph } from "./in-place-redraw.js";
import {
  computeSoftenerModel,
  DAY_MS,
  formatRelativeDays,
  HISTORY_DAYS,
  isEntityId,
  isTruthyState,
  saltReading,
} from "./softener-math.js";
import { STYLE } from "./styles.js";

export const DIALOG_TAGS = new Set(["HA-MORE-INFO-DIALOG", "HA-DIALOG", "DIALOG"]);
export const isOutside = (card, ev) => {
  const path = ev.composedPath();
  return !path.includes(card) && !path.some((n) => DIALOG_TAGS.has(n.tagName));
};

export const watchOutside = (card, handler) => {
  let downOutside = false;
  const outside = (ev) => isOutside(card, ev);
  const onDown = (ev) => {
    downOutside = outside(ev);
  };
  const onUp = (ev) => {
    if (downOutside && outside(ev)) handler(ev);
    downOutside = false;
  };
  const onClick = (ev) => {
    if (ev.detail === 0 && outside(ev)) handler(ev);
  };
  const onKey = (ev) => {
    if (ev.key === "Escape") handler(ev);
  };
  return {
    on() {
      document.addEventListener("pointerdown", onDown, true);
      document.addEventListener("pointerup", onUp, true);
      document.addEventListener("click", onClick, true);
      document.addEventListener("keydown", onKey, true);
    },
    off() {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
    },
  };
};

export const HISTORY_TTL = 5 * 60 * 1000;

export class WaterSoftenerBase extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._outside = watchOutside(this, () => this._onOutside());
    this.shadowRoot.addEventListener("click", (ev) => this._onClick(ev));
    this.shadowRoot.addEventListener("keydown", (ev) => this._onKeydown(ev));
    this._history = { rowsByEntity: null, fetchedAt: 0, key: null, stateSig: null, pending: false };
    this._refillOpen = false;
    this._refillKg = null;
    this._undo = null;
    this._undoTick = null;
    this._expanded = false;
    this._onHide = () => this._commit();
  }

  setConfig(config) {
    this._commit();
    this._changed = null;
    this._config = { ...(config || {}) };
    this._sig = undefined;
    this._history.key = null;
    this._refillKg = null;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    const sig = this._signature();
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
  }

  get hass() {
    return this._hass;
  }

  connectedCallback() {
    if (this._hass) this._render();
    if (typeof ResizeObserver !== "function") return;
    this._resize ??= new ResizeObserver((entries) => {
      const w = entries[entries.length - 1].contentRect.width;
      if (w === this._fitWidth) return;
      this._fitWidth = w;
      cancelAnimationFrame(this._fitFrame);
      this._fitFrame = requestAnimationFrame(() => this._fitPill());
    });
    this._resize.observe(this);
    document.fonts?.ready?.then(() => this.isConnected && this._fitPill());
  }

  disconnectedCallback() {
    this._outside.off();
    this._commit();
    this._clearUndo();
    this._expanded = false;
    this._resize?.disconnect();
    this._fitWidth = undefined;
    if (this._fitFrame) cancelAnimationFrame(this._fitFrame);
  }

  _tr(k, vars) {
    return t(this._hass, this._config, k, vars);
  }

  _watchedIds() {
    const c = this._config || {};
    return [
      c.salt_level,
      c.salt_weight,
      c.salt_alarm,
      c.salt_updated,
      c.salt_valid,
      c.autonomy,
      c.next_refill,
      c.regenerations,
      c.regeneration_active,
      c.regeneration_overdue,
      c.water,
      c.water_today,
      c.water_7d,
      c.water_30d,
      c.hardness_in,
      c.hardness_out,
      c.pressure,
      c.salt_consumption,
      c.power,
      c.last_regeneration,
      c.avg_interval,
      ...filterWatchedIds(c),
    ].filter(isEntityId);
  }

  _historyEntities() {
    const c = this._config || {};
    const waterHist = isEntityId(c.water_today)
      ? c.water_today
      : isEntityId(c.water) && (c.water_period === "today" || c.water_period === "total")
        ? c.water
        : null;
    return [...new Set([c.regeneration_active, c.regenerations, c.power, c.salt_weight, c.salt_level, c.salt_valid, waterHist].filter(isEntityId).map((s) => s.trim()))];
  }

  _signature() {
    const h = this._hass;
    const c = this._config || {};
    const states = this._watchedIds()
      .map((id) => {
        const s = h?.states?.[id];
        return s ? `${id}=${s.state}:${s.last_updated}` : `${id}=`;
      })
      .join("|");
    // Home Assistant's words for a state come after the states themselves, once its translations are loaded.
    const alarm = h?.states?.[c.salt_alarm];
    return `${lang(h, c)}|${h?.themes?.darkMode ? 1 : 0}|${states}|${alarm ? this._stateText({ stateObj: alarm, available: true }) : ""}|${saltReading(h, c).stale}`;
  }

  _maybeFetchHistory() {
    const entities = this._historyEntities();
    if (!entities.length || typeof this._hass?.callWS !== "function") return;
    const key = entities.join(",");
    const stateSig = entities.map((id) => this._hass?.states?.[id]?.last_updated || "").join("|");
    const stale = Date.now() - this._history.fetchedAt > HISTORY_TTL;
    const changed = this._history.key !== key || this._history.stateSig !== stateSig;
    if (this._history.pending || (!stale && !changed && this._history.rowsByEntity !== null)) return;

    this._history.pending = true;
    const now = Date.now();
    const start = new Date(now - HISTORY_DAYS * DAY_MS).toISOString();
    const end = new Date(now).toISOString();
    this._hass
      .callWS({
        type: "history/history_during_period",
        start_time: start,
        end_time: end,
        entity_ids: entities,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      })
      .then((res) => {
        this._history = { rowsByEntity: res || {}, fetchedAt: Date.now(), key, stateSig, pending: false };
        this._render();
      })
      .catch(() => {
        this._history = { rowsByEntity: this._history.rowsByEntity || {}, fetchedAt: Date.now(), key, stateSig, pending: false };
      });
  }

  _isDark() {
    const mode = this._config?.illustration_theme || "auto";
    if (mode === "night") return true;
    if (mode === "day") return false;
    return !!this._hass?.themes?.darkMode;
  }

  _fitPill() {
    const heads = this.shadowRoot?.querySelectorAll(".hdr");
    if (!heads) return;
    for (const hdr of heads) {
      const head = hdr.querySelector(".head");
      const row = hdr.querySelector(".trow");
      const ground = hdr.querySelector(".ground");
      if (head && row) wsPlacePill(head, row, ground, sceneEdge(hdr));
    }
    fitScene(this.shadowRoot, ".titles :is(.name, .sub, .pill)", 1);
  }

  _onOutside() {
    if (this._expanded) {
      this._expanded = false;
      this._outside.off();
      this._render();
    }
  }

  _openMoreInfo(entityId) {
    if (!isEntityId(entityId)) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  _setNumber(field, value) {
    if (!field?.writable || !field.entity || !this._hass?.callService) return false;
    const min = field.min ?? 0;
    const max = field.max !== null && field.max !== undefined ? field.max : Infinity;
    const clamped = clamp(Math.round(value * 100) / 100, min, max);
    this._hass.callService("input_number", "set_value", { entity_id: field.entity, value: clamped });
    return true;
  }

  _runRefillAction(rawAction, { kg, bags }) {
    if (!this._hass?.callService || !rawAction) return false;
    const spec = typeof rawAction === "string" ? { action: rawAction } : rawAction;
    const act = String(spec.action || spec.service || "").trim();
    if (!act) return false;

    const target = spec.target && typeof spec.target === "object" ? spec.target : {};
    const extraData = spec.data && typeof spec.data === "object" ? spec.data : {};

    if (isEntityId(act)) {
      const dom = domainOf(act);
      if (dom === "input_button" || dom === "button") {
        this._hass.callService(dom, "press", { entity_id: act });
        return true;
      }
      if (dom === "script" && (act === "script.turn_on" || this._hass?.states?.[act])) {
        if (act === "script.turn_on") {
          this._hass.callService("script", "turn_on", { ...target, ...extraData });
        } else {
          this._hass.callService("script", "turn_on", { entity_id: act, variables: { kg, bags, ...extraData } });
        }
        return true;
      }
      const [sDom, sName] = act.split(".");
      this._hass.callService(sDom, sName, { ...target, ...extraData });
      return true;
    }
    return false;
  }

  // "Filter changed": its action (a button pressed, a script run with the filter's name), else its fitting date
  // (an input_datetime) set to today in Home Assistant's time zone.
  _filterChanged(index) {
    const f = this._filters().find((x) => x.index === index);
    if (!f || !this._hass?.callService) return;
    this._commit();
    const name = filterShortName(f, (k, v) => this._tr(k, v));
    const label = [this._tr("filter_changed", { name }), f.stock > 0 && this._tr("filter_stock_n", { n: fmtNum(f.stock - 1, 0, intlLocale(this._hass, this._config)) })].filter(Boolean).join(" · ");
    this._startUndo(label, null, null);
    // Done once the five seconds to undo are over (a script or a button can't be taken back), shown at once meanwhile.
    this._changed = { index, stock: f.stock > 0 ? f.stock - 1 : f.stock };
    this._undo.commit = () => this._saveFilterChange(f, name);
    window.addEventListener("pagehide", this._onHide);
    this._render();
  }

  // Carries out the change that waits for its undo to expire.
  _commit() {
    const commit = this._undo?.commit;
    if (!commit) return;
    this._clearUndo();
    commit();
  }

  _settled() {
    if (this._undo?.commit) return;
    this._changed = null;
    this._render();
  }

  _saveFilterChange(f, name) {
    // Shown as changed until its entities have followed, else the old state would flash back.
    clearTimeout(this._settle);
    this._settle = setTimeout(() => this._settled(), 3000);
    this._settle?.unref?.();
    this._resetFilterFlow(f);
    if (f.action) {
      const dom = domainOf(f.action);
      if (dom === "button" || dom === "input_button") this._hass.callService(dom, "press", { entity_id: f.action });
      else if (dom === "script") this._hass.callService("script", "turn_on", { entity_id: f.action, variables: { filter: name } });
      return;
    }
    // One cartridge less in stock; with an action, it is its own business.
    const dom = f.stock > 0 && f.stockEntity ? domainOf(f.stockEntity) : "";
    if (dom === "input_number" || dom === "number") this._hass.callService(dom, "set_value", { entity_id: f.stockEntity, value: f.stock - 1 });
    else if (dom === "counter") this._hass.callService("counter", "decrement", { entity_id: f.stockEntity });
    if (f.installedEntity) {
      const day = new Date(wsToday(Date.now(), this._hass?.config?.time_zone)).toISOString().slice(0, 10);
      this._hass.callService("input_datetime", "set_datetime", { entity_id: f.installedEntity, date: day });
    }
  }

  // A resettable flow meter goes back to zero with the change: a counter (counter.reset) or a utility meter
  // (utility_meter.reset); any other sensor is left alone and its count since the fitting day is the user's to keep.
  _resetFilterFlow(f) {
    const id = f.flowEntity;
    if (!id) return;
    const dom = domainOf(id);
    if (dom === "counter") this._hass.callService("counter", "reset", { entity_id: id });
    else if (dom === "sensor" && this._hass.states?.[id]?.attributes?.meter_period !== undefined)
      this._hass.callService("utility_meter", "reset", { entity_id: id });
  }

  // The header pill tells a filter to change when the softener itself is fine (the rest of the card keeps its colours).
  _withFilterStatus(model) {
    const n = filtersDueCount(this._filters());
    if (!n || (model.status !== "ok" && model.status !== "no_data")) return model;
    return { ...model, pillLevel: "warn", statusText: this._tr(n === 1 ? "filter_pill_one" : "filter_pill_many", { n: fmtNum(n, 0, intlLocale(this._hass, this._config)) }) };
  }

  _filters() {
    const tz = this._hass?.config?.time_zone;
    let config = this._config;
    // A filter just changed, not saved yet: as it will be.
    const { index: i, stock } = this._changed ?? {};
    if (config?.filters?.[i]) {
      const f = config.filters[i];
      const fresh = { ...f, installed: new Date(wsToday(Date.now(), tz)).toISOString().slice(0, 10), life: undefined, ...(f.flow ? { flow: 0 } : {}), ...(stock != null ? { stock } : {}) };
      config = { ...config, filters: config.filters.map((x, n) => (n === i ? fresh : x)) };
    }
    return computeFilters(this._hass, config, { now: Date.now(), tz: this._hass?.config?.time_zone });
  }

  // Number, date (a calendar day, shown as is) and volume formats for the filters' section.
  _filterFmt(locale) {
    return {
      num: (v) => fmtNum(v, 0, locale),
      vol: (l) => `${fmtNum(l, 0, locale)} L`,
      date: (ms) => {
        if (!Number.isFinite(ms)) return "—";
        try {
          return new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
        } catch {
          return new Date(ms).toISOString().slice(0, 10);
        }
      },
    };
  }

  // Without a softener, the card is about its first filter to change: its name, its life and its level.
  _withLeadFilter(model) {
    if (!filtersOnly(this._config)) return this._withFilterStatus(model);
    const lead = this._filters()[0];
    const empty = lead.level === "ok" && lead.stock !== null && lead.stock <= 0;
    const status = { due: "crit", soon: "warn", ok: "ok", none: "no_data" }[lead.level];
    return {
      ...model,
      lead,
      title: this._config.name || filterName(lead, (k, v) => this._tr(k, v)),
      pct: lead.life === null ? null : Math.round(lead.life * 100),
      moreInfoEntity: lead.moreInfo,
      status,
      pillLevel: empty ? "warn" : status,
      statusText: this._tr(empty ? "filter_stock_empty" : lead.level === "none" ? "st_no_data" : `filter_st_${lead.level}`),
    };
  }

  _renderFilterTiles(lead, locale) {
    return renderFilterTiles(lead, (k, v) => this._tr(k, v), this._filterFmt(locale), (o) => this._renderMiniTile(o));
  }

  _renderFilterSections(locale) {
    const filters = this._filters();
    const ro = computeRo(this._hass, this._config);
    if (!filters.length && !ro) return { banner: "", body: "", action: "" };
    const tr = (k, v) => this._tr(k, v);
    const fmt = this._filterFmt(locale);
    const icon = (path) => svgIcon(path);
    return {
      banner: renderFilterBanner(filters, tr, fmt, icon),
      body: renderFilters(filters, tr, fmt, icon) + renderRo(ro, tr, fmt, (o) => this._renderMiniTile(o)),
      action: renderFilterAction(filters, tr, icon, ICONS.check),
    };
  }

  _clearUndo() {
    window.removeEventListener?.("pagehide", this._onHide);
    if (this._undoTick) {
      clearInterval(this._undoTick);
      this._undoTick = null;
    }
    this._undo = null;
  }

  _startUndo(label, prevWeight, prevLevel) {
    this._commit();
    this._clearUndo();
    this._undo = { label, prevWeight, prevLevel, left: 5 };
    this._undoTick = setInterval(() => {
      if (!this._undo) return this._clearUndo();
      this._undo.left -= 1;
      if (this._undo.left <= 0 && this._undo.commit) this._commit();
      else if (this._undo.left <= 0) this._clearUndo();
      this._render();
    }, 1000);
  }

  _openRefill() {
    const model = computeSoftenerModel(this._hass, this._config, this._history.rowsByEntity);
    this._refillOpen = !this._refillOpen;
    if (this._refillOpen && (this._refillKg === null || this._refillKg <= 0)) {
      this._refillKg = model.bagSize;
    }
    this._render();
  }

  _confirmRefill() {
    const model = computeSoftenerModel(this._hass, this._config, this._history.rowsByEntity);
    const kg = Math.max(1, this._refillKg ?? model.bagSize);
    const bags = Math.round((kg / model.bagSize) * 100) / 100;

    if (this._config?.refill_action) {
      this._runRefillAction(this._config.refill_action, { kg, bags });
    } else {
      const prevWeight = model.fields.weight.writable ? model.fields.weight.value : null;
      const prevLevel = model.fields.level.writable ? model.fields.level.value : null;
      let changed = false;
      if (model.fields.weight.writable) {
        changed = this._setNumber(model.fields.weight, (prevWeight ?? 0) + kg) || changed;
      }
      if (model.fields.level.writable) {
        const deltaPct = Math.round((kg / model.capacityKg) * 100);
        changed = this._setNumber(model.fields.level, (prevLevel ?? 0) + deltaPct) || changed;
      }
      if (changed) {
        this._startUndo(this._tr("undo_refill", { kg }), prevWeight, prevLevel);
      }
    }
    this._refillOpen = false;
    this._render();
  }

  _undoLast() {
    if (!this._undo) return;
    if (this._undo.commit) {
      this._changed = null;
      this._clearUndo();
      this._render();
      return;
    }
    const model = computeSoftenerModel(this._hass, this._config, this._history.rowsByEntity);
    if (this._undo.prevWeight !== null && model.fields.weight.writable) {
      this._setNumber(model.fields.weight, this._undo.prevWeight);
    }
    if (this._undo.prevLevel !== null && model.fields.level.writable) {
      this._setNumber(model.fields.level, this._undo.prevLevel);
    }
    this._clearUndo();
    this._render();
  }

  _onKeydown(ev) {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    const btn = ev.target?.closest?.("[data-act]");
    if (!btn || btn.tagName === "BUTTON") return;
    ev.preventDefault();
    this._handleAct(btn);
  }

  _onClick(ev) {
    const btn = ev.target?.closest?.("[data-act]");
    if (!btn) return;
    this._handleAct(btn);
  }

  _handleAct(btn) {
    const act = btn.getAttribute("data-act");
    if (act === "more-info") {
      this._openMoreInfo(btn.getAttribute("data-entity"));
    } else if (act === "open-refill") {
      this._openRefill();
    } else if (act === "refill-step") {
      const dir = Number(btn.getAttribute("data-dir") || 0);
      const step = Number(btn.getAttribute("data-step") || 5);
      this._refillKg = clamp((this._refillKg ?? 25) + dir * step, 1, 500);
      this._render();
    } else if (act === "refill-set") {
      this._refillKg = clamp(Number(btn.getAttribute("data-kg") || 25), 1, 500);
      this._render();
    } else if (act === "refill-confirm") {
      this._confirmRefill();
    } else if (act === "refill-cancel") {
      this._refillOpen = false;
      this._render();
    } else if (act === "undo") {
      this._undoLast();
    } else if (act === "filter-changed") {
      this._filterChanged(Number(btn.getAttribute("data-idx")));
    } else if (act === "zoom") {
      this._expanded = true;
      this._outside.on();
      this._render();
    } else if (act === "close") {
      this._expanded = false;
      this._outside.off();
      this._render();
    }
  }

  _badgeIconHtml(model) {
    if (model.customIcon) return `<ha-icon icon="${esc(model.customIcon)}"></ha-icon>`;
    if (model.lead) return svgIcon(FILTER_ICONS[model.lead.type]);
    return svgIcon(ICONS.softener);
  }

  _renderHeader(model, locale, closeBtn = false) {
    const night = this._isDark() ? " night" : "";
    const { lead } = model;
    const parts = [];
    if (lead?.life !== null && lead?.life !== undefined) parts.push(`${fmtNum(lead.life * 100, 0, locale)} % ${this._tr("remaining")}`);
    if (lead?.daysLeft > 0) parts.push(`${fmtNum(lead.daysLeft, 0, locale)} ${this._tr("days_unit")}`);
    // A reserve above the tank is no percentage of it (#2).
    if (model.pct !== null && !lead && !model.saltOverTank) parts.push(`${fmtNum(model.pct, 0, locale)} %`);
    if (model.saltKg !== null) parts.push(`${fmtNum(model.saltKg, model.saltKg % 1 === 0 ? 0 : 1, locale)} kg`);
    if (model.saltStale && model.saltReadAt !== null) parts.push(this._tr("salt_read_on", { date: fmtDateShort(model.saltReadAt, locale) }));
    if (model.isRegenerating && model.powerW !== null) parts.push(`${fmtNum(model.powerW, 0, locale)} W`);
    // The pill says that the salt is unknown: what is still known goes under the name.
    if (!parts.length && (model.saltUnknown || model.saltInvalid) && model.waterValue !== null) parts.push(this._fmtVol(model.waterValue, model.waterUnit, locale));
    const sub = parts.length ? parts.join(" · ") : this._tr(model.saltInvalid ? "st_salt_unknown" : "st_no_data");
    const entityAttr = model.moreInfoEntity ? ` data-act="more-info" data-entity="${esc(model.moreInfoEntity)}" role="button" tabindex="0" title="${esc(this._tr("tap_more_info"))}"` : "";
    const animate = this._config?.animations !== false;
    const filters = this._filters();
    const ro = !!computeRo(this._hass, this._config);
    const artW = lead ? 150 : softenerArtWidth(filters, ro);

    return `
      <div class="hdr${night}${closeBtn ? " has-btn" : ""}${lead ? " sink" : artW > 114 ? " wide-art" : ""}" style="--ws-art:${artW}px">
        ${lead ? sinkSvg(lead, { night: !!night }) : `${basementSvg(model, artW, { animate, night: !!night })}
        <div class="scene${model.moreInfoEntity ? " clickable" : ""}"${entityAttr}>${softenerArtSvg(model, { animate, filters, ro })}</div>`}
        <div class="ground"></div>
        <div class="head">
          <div class="badge-icon${model.moreInfoEntity ? " clickable" : ""}"${entityAttr}>${this._badgeIconHtml(model)}</div>
          <div class="titles">
            <div class="trow">
              <div class="name">${esc(model.title)}</div>
              <div class="pill${model.pillLevel ? ` ${model.pillLevel}` : ""}" data-rc-keep="data-wrap data-dot">
                <span class="dot"></span>
                <span class="ink">${esc(model.statusText)}</span>
              </div>
            </div>
            <div class="sub">${esc(sub)}</div>
          </div>
        </div>
        ${closeBtn ? `<button class="rbtn" data-act="close" aria-label="${esc(this._tr("close"))}">${svgIcon(ICONS.close)}</button>` : ""}
      </div>
    `;
  }

  _moreInfoAttr(entityId) {
    return entityId ? ` data-act="more-info" data-entity="${esc(entityId)}" role="button" tabindex="0"` : "";
  }

  _fmtVol(value, unit, locale) {
    return `${fmtNum(value, unit === "m³" ? 2 : 0, locale)} ${unit}`;
  }

  _renderTiles(model, locale) {
    const counted = model.saltSource !== "measured";
    const saltVal =
      model.pct !== null && !((counted || model.saltOverTank) && model.saltKg !== null)
        ? `${fmtNum(model.pct, 0, locale)} %`
        : model.saltKg !== null
          ? `${fmtNum(model.saltKg, (counted || model.saltOverTank) && model.saltKg % 1 ? 1 : 0, locale)} kg`
          : "—";
    const saltNote =
      model.saltUnavailable && !model.saltInvalid
        ? this._tr("unavailable")
        : model.saltInvalid || model.saltStale
          ? [this._tr(model.saltInvalid ? "st_salt_invalid" : "st_salt_confirm"), model.saltStale && model.saltReadAt !== null && this._tr("salt_read_on", { date: fmtDateShort(model.saltReadAt, locale) })].filter(Boolean).join(" · ")
        : model.saltOverTank
          ? this._tr("salt_tank_max", { kg: fmtNum(model.capacityKg, model.capacityKg % 1 ? 1 : 0, locale) })
          : counted
          ? this._tr("salt_not_weighed")
          : model.saltKg !== null && model.pct !== null
          ? `${fmtNum(model.saltKg, model.saltKg % 1 === 0 ? 0 : 1, locale)} kg ${this._tr("remaining")}`
          : model.moreInfoEntity
            ? this._tr("tap_more_info")
            : "—";

    const autoEntity = model.fields.autonomy.entity || model.fields.nextRefill.entity;
    const autoUnavailable = !!autoEntity && model.autonomyDays === null && model.nextRefillMs === null;
    const autoVal = model.autonomyDays !== null ? `${fmtNum(model.autonomyDays, 0, locale)} ${this._tr("days_unit")}` : "—";
    const autoNote = autoUnavailable
      ? this._tr("unavailable")
      : model.nextRefillMs !== null
        ? this._tr("refill_on", { date: fmtDateShort(model.nextRefillMs, locale) })
        : "—";

    const lastEntity = model.fields.lastRegen.entity || model.fields.active.entity || model.fields.regens.entity || model.fields.power.entity;
    const lastVal = model.isRegenerating ? this._tr("in_progress") : formatRelativeDays(this._hass, this._config, model.lastRegenDays);
    const lastNote =
      model.avgIntervalDays !== null
        ? this._tr("avg_every", { d: fmtNum(model.avgIntervalDays, model.avgIntervalDays % 1 === 0 ? 0 : 1, locale) })
        : model.powerW !== null && model.isRegenerating
          ? `${fmtNum(model.powerW, 0, locale)} W`
          : "—";

    const showWater = model.waterConfigured || model.waterValue !== null;
    const waterLbl = showWater
      ? model.waterPeriod
        ? this._tr(`water_period_${model.waterPeriod}_lbl`)
        : this._tr("water_treated")
      : this._tr("regenerations");
    const waterTitle = model.waterPeriod ? ` title="${esc(this._tr(`water_period_${model.waterPeriod}_full`))}"` : "";
    const waterVal =
      model.waterValue !== null
        ? this._fmtVol(model.waterValue, model.waterUnit, locale)
        : model.waterConfigured
          ? "—"
          : model.regenCount !== null
            ? fmtNum(model.regenCount, 0, locale)
            : "—";
    const regenNote =
      model.regenCount !== null
        ? this._tr(model.regenCountIs30d ? "regens_30d_note" : "regens_total", { n: fmtNum(model.regenCount, 0, locale) })
        : null;
    const waterNote = model.waterUnavailable ? (regenNote ? `${this._tr("unavailable")} · ${regenNote}` : this._tr("unavailable")) : regenNote || "—";

    const hlSalt = model.status === "warn" || model.status === "crit" ? " hl" : "";
    const hlRegen = model.status === "regen" || model.isOverdue ? " hl" : "";
    const waterEntity = model.fields.water.entity || model.fields.regens.entity;

    // A tile without an entity nor a figure is left out.
    const { alarm } = model.fields;
    const tiles = [
      (model.saltConfigured || model.pct !== null || model.saltKg !== null) && `<div class="tile${hlSalt}${model.saltUnavailable || model.saltStale ? " na" : model.saltOverTank ? " over" : ""}${model.moreInfoEntity ? " clickable" : ""}"${this._moreInfoAttr(model.moreInfoEntity)}>
        <div class="lbl">${esc(this._tr(counted ? `salt_reserve_${model.saltSource}` : "salt_level"))}</div>
        <div class="val">${esc(saltVal)}</div>
        <div class="note">${esc(saltNote)}</div>
      </div>`,
      alarm.entity && this._renderMiniTile({ label: this._tr("salt_alarm"), value: this._stateText(alarm), entity: alarm.entity, unavailable: !alarm.available, hl: isTruthyState(alarm.raw) }),
      (autoEntity || model.autonomyDays !== null || model.nextRefillMs !== null) && `<div class="tile${autoUnavailable ? " na" : ""}${autoEntity ? " clickable" : ""}"${this._moreInfoAttr(autoEntity)}>
        <div class="lbl">${esc(this._tr("autonomy"))}</div>
        <div class="val">${esc(autoVal)}</div>
        <div class="note">${esc(autoNote)}</div>
      </div>`,
      (lastEntity || model.lastRegenDays !== null || model.avgIntervalDays !== null) && `<div class="tile${hlRegen}${lastEntity ? " clickable" : ""}"${this._moreInfoAttr(lastEntity)}>
        <div class="lbl">${esc(this._tr("last_regen"))}</div>
        <div class="val">${esc(lastVal)}</div>
        <div class="note">${esc(lastNote)}</div>
      </div>`,
      (waterEntity || model.waterValue !== null || model.regenCount !== null) && `<div class="tile${model.waterUnavailable ? " na" : ""}${waterEntity ? " clickable" : ""}"${this._moreInfoAttr(waterEntity)}>
        <div class="lbl"${waterTitle}>${esc(waterLbl)}</div>
        <div class="val">${esc(waterVal)}</div>
        <div class="note">${esc(waterNote)}</div>
      </div>`,
    ].filter(Boolean);
    return tiles.length ? `<div class="grid">${tiles.join("")}</div>` : "";
  }

  // The state of an entity in the words of Home Assistant.
  _stateText({ stateObj, available }) {
    if (!available) return "—";
    try {
      return this._hass.formatEntityState(stateObj);
    } catch (_e) {
      return stateObj.state.charAt(0).toUpperCase() + stateObj.state.slice(1);
    }
  }

  _renderMiniTile({ label, value, note, entity, unavailable = false, good = false, hl = false }) {
    return `
      <div class="tile${unavailable ? " na" : ""}${good ? " good" : ""}${hl ? " hl" : ""}${entity ? " clickable" : ""}"${this._moreInfoAttr(entity)}>
        <div class="lbl">${esc(label)}</div>
        <div class="val">${esc(value)}</div>
        ${note ? `<div class="note">${esc(note)}</div>` : ""}
      </div>
    `;
  }

  _renderExtendedMetrics(model, locale) {
    const volTiles = [];
    for (const [key, field] of [
      ["water_today_lbl", model.waterTotals.today],
      ["water_7d_lbl", model.waterTotals.d7],
      ["water_30d_lbl", model.waterTotals.d30],
    ]) {
      if (!field.entity) continue;
      const unit = field.unit || model.waterUnit || "L";
      const unavailable = !field.available;
      volTiles.push(
        this._renderMiniTile({
          label: this._tr(key),
          value: unavailable ? "—" : this._fmtVol(field.value, unit, locale),
          note: unavailable ? this._tr("unavailable") : "",
          entity: field.entity,
          unavailable,
        }),
      );
    }

    const qualityTiles = [];
    const { hardnessIn, hardnessOut, pressure, saltEfficiency } = model;
    if (hardnessIn.entity || hardnessOut.entity) {
      const fmtH = (f) => {
        if (!f.entity) return null;
        if (!f.available) return "—";
        const d = f.value % 1 === 0 ? 0 : 1;
        return `${fmtNum(f.value, d, locale)}${f.unit ? ` ${f.unit}` : ""}`;
      };
      const inTxt = fmtH(hardnessIn);
      const outTxt = fmtH(hardnessOut);
      const val = inTxt && outTxt ? `${inTxt} → ${outTxt}` : inTxt || outTxt || "—";
      const anyMiss = (hardnessIn.entity && !hardnessIn.available) || (hardnessOut.entity && !hardnessOut.available);
      qualityTiles.push(
        this._renderMiniTile({
          label: this._tr("hardness"),
          value: val,
          note: anyMiss ? this._tr("unavailable") : hardnessIn.entity && hardnessOut.entity ? this._tr("hardness_in_out") : "",
          entity: hardnessOut.entity || hardnessIn.entity,
          unavailable: anyMiss && (!hardnessIn.available && !hardnessOut.available),
        }),
      );
    }
    if (pressure.entity) {
      const unavailable = !pressure.available;
      const d = pressure.value !== null && Math.abs(pressure.value * 10 - Math.round(pressure.value * 10)) < 1e-6 ? 1 : 2;
      qualityTiles.push(
        this._renderMiniTile({
          label: this._tr("water_pressure"),
          value: unavailable ? "—" : `${fmtNum(pressure.value, d, locale)}${pressure.unit ? ` ${pressure.unit}` : ""}`,
          note: unavailable ? this._tr("unavailable") : "",
          entity: pressure.entity,
          unavailable,
        }),
      );
    }
    if (saltEfficiency) {
      const unavailable = !saltEfficiency.available;
      qualityTiles.push(
        this._renderMiniTile({
          label: this._tr("salt_efficiency"),
          value: unavailable ? "—" : `${fmtNum(saltEfficiency.value, 2, locale)} ${saltEfficiency.unit}`,
          note: unavailable ? this._tr("unavailable") : saltEfficiency.periodDays ? this._tr("over_days", { d: saltEfficiency.periodDays }) : "",
          entity: this._config?.salt_consumption || null,
          unavailable,
        }),
      );
    }

    return [
      volTiles.length ? `<div class="sub-grid">${volTiles.join("")}</div>` : "",
      qualityTiles.length ? `<div class="sub-grid">${qualityTiles.join("")}</div>` : "",
    ]
      .filter(Boolean)
      .join("");
  }

  _renderWaterChart(model, locale) {
    if (this._config?.compact || this._config?.show_water_chart === false || !model.dailyWater?.days?.length) return "";
    const { days, unit } = model.dailyWater;
    const validVals = days.filter((d) => !d.missing && d.value !== null).map((d) => d.value);
    if (!validVals.length) return "";
    const maxVal = Math.max(1, ...validVals);
    const cols = days
      .map((d) => {
        const tip = `${fmtDateShort(d.dayStartMs, locale)}: ${d.missing ? this._tr("unavailable") : this._fmtVol(d.value, unit, locale)}`;
        if (d.missing) return `<div class="wcol" title="${esc(tip)}"><span class="wbar-miss"></span></div>`;
        const h = Math.max(8, Math.round((d.value / maxVal) * 100));
        return `<div class="wcol" title="${esc(tip)}"><span class="wbar${d.isToday ? " today" : ""}" style="height:${h}%"></span></div>`;
      })
      .join("");
    const todayItem = days[days.length - 1];
    const headVal = todayItem && !todayItem.missing ? this._fmtVol(todayItem.value, unit, locale) : this._tr("unavailable");
    return `
      <div class="strip">
        <div class="strip-head"><span>${esc(this._tr("water_chart_14d"))}</span><strong>${esc(headVal)}</strong></div>
        <div class="wbars">${cols}</div>
        <div class="strip-ax"><span>${esc(this._tr("days_ago", { d: 14 }))}</span><span>${esc(this._tr("days_ago", { d: 7 }))}</span><span>${esc(this._tr("today"))}</span></div>
      </div>
    `;
  }

  _renderTimeline(model, locale) {
    if (this._config?.compact || this._config?.show_history === false) return "";
    const days = model.timeline30d || [];
    if (!days.length) return "";
    const countLabel =
      model.regen30dCount > 0
        ? this._tr("regens_30d_note", { n: model.regen30dCount })
        : this._tr("no_regen_30d");

    const dots = days
      .map((d) => {
        const cls = d.regenerating ? "day-dot now" : d.active ? "day-dot hit" : d.isToday ? "day-dot today" : "day-dot";
        const tip = `${fmtDateShort(d.dayStartMs, locale)}: ${d.active ? this._tr("regen_day") : "—"}`;
        return `<span class="${cls}" title="${esc(tip)}"></span>`;
      })
      .join("");

    return `
      <div class="strip">
        <div class="strip-head"><span>${esc(this._tr("history_30d"))}</span><strong>${esc(countLabel)}</strong></div>
        <div class="dots">${dots}</div>
        <div class="strip-ax"><span>${esc(this._tr("days_ago", { d: 30 }))}</span><span>${esc(this._tr("days_ago", { d: 15 }))}</span><span>${esc(this._tr("today"))}</span></div>
      </div>
    `;
  }

  _renderActions(model, extra = "") {
    const canRefill = !!this._config?.refill_action || model.fields.weight.writable || model.fields.level.writable;
    if (!canRefill && !extra) return "";

    return `
      <div class="actions">
        ${canRefill ? `<button class="btn primary" data-act="open-refill">${svgIcon(ICONS.plus)}${esc(this._tr("refill_btn"))}</button>` : ""}
        ${extra}
      </div>
    `;
  }

  _renderRefillDrawer(model) {
    if (!this._refillOpen) return "";
    const kg = this._refillKg ?? model.bagSize;
    const bags = Math.round((kg / model.bagSize) * 10) / 10;
    const bagText = `${bags} ${bags === 1 ? this._tr("bag_one") : this._tr("bag_many")}`;

    return `
      <div class="refill-box">
        <div class="refill-top">
          <span>${esc(this._tr("refill_title"))}</span>
          <span>${esc(`${kg} kg · ${bagText}`)}</span>
        </div>
        <div class="refill-row">
          <div class="refill-presets">
            <button class="btn sm" data-act="refill-set" data-kg="${model.bagSize}">+1 ${esc(this._tr("bag_one"))} (${model.bagSize} kg)</button>
            <button class="btn sm" data-act="refill-set" data-kg="${model.bagSize * 2}">+2 ${esc(this._tr("bag_many"))} (${model.bagSize * 2} kg)</button>
          </div>
          <div class="qstep">
            <button class="qbtn" data-act="refill-step" data-dir="-1" data-step="5" aria-label="${esc(this._tr("decrease"))}">−</button>
            <span class="qval">${esc(`${kg} kg`)}</span>
            <button class="qbtn" data-act="refill-step" data-dir="1" data-step="5" aria-label="${esc(this._tr("increase"))}">+</button>
          </div>
        </div>
        <div class="refill-acts">
          <button class="btn sm" data-act="refill-cancel">${esc(this._tr("cancel"))}</button>
          <button class="btn sm primary" data-act="refill-confirm">${svgIcon(ICONS.check)}${esc(this._tr("confirm"))}</button>
        </div>
      </div>
    `;
  }

  _renderUndoBar() {
    if (!this._undo) return "";
    return `
      <div class="bar-msg">
        <span>${esc(this._undo.label)}</span>
        <div class="btns">
          <button class="btn sm primary" data-act="undo">${svgIcon(ICONS.undo)}${esc(this._tr("undo", { s: this._undo.left }))}</button>
        </div>
      </div>
    `;
  }

  _renderFullCard(model, locale, { closeBtn = false } = {}) {
    const fl = this._renderFilterSections(locale);
    return `
      <ha-card class="full ${model.status}">
        ${this._renderHeader(model, locale, closeBtn)}
        <div class="body">
          ${fl.banner}
          ${model.lead ? this._renderFilterTiles(model.lead, locale) : this._renderTiles(model, locale)}
          ${this._renderExtendedMetrics(model, locale)}
          ${this._renderWaterChart(model, locale)}
          ${model.lead ? "" : this._renderTimeline(model, locale)}
          ${fl.body}
          ${this._renderActions(model, fl.action)}
          ${this._renderRefillDrawer(model)}
          ${this._renderUndoBar()}
        </div>
      </ha-card>
    `;
  }

  _applyHtml(html) {
    rcMorph(this.shadowRoot, `<style>${STYLE}</style>${html}`);
    this._fitPill();
  }

  _render() {
    if (!this._config) return;
    this._maybeFetchHistory();
    const locale = intlLocale(this._hass, this._config);
    const model = computeSoftenerModel(this._hass, this._config, this._history.rowsByEntity);
    this._applyHtml(this._view(this._withLeadFilter(model), locale));
  }
}

export class WaterSoftenerCard extends WaterSoftenerBase {
  static getConfigElement() {
    return document.createElement("water-softener-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {});
    const level = ids.find((id) => /(salt.*level|niveau.*sel|softener.*salt)/.test(id));
    const weight = ids.find((id) => /^input_number\..*(salt|sel|softener|adoucisseur)/.test(id));
    return {
      name: "Water softener",
      ...(level ? { salt_level: level } : {}),
      ...(weight ? { salt_weight: weight } : {}),
      bag_size: 25,
    };
  }

  _view(model, locale) {
    return this._renderFullCard(model, locale);
  }
}

export class WaterSoftenerMiniCard extends WaterSoftenerBase {
  static getConfigElement() {
    return document.createElement("water-softener-mini-card-editor");
  }

  static getStubConfig(hass) {
    return WaterSoftenerCard.getStubConfig(hass);
  }

  _view(model, locale) {
    // More than the tank holds: the weight as told, not a full tank (#2).
    const pctText = model.saltOverTank ? `${fmtNum(model.saltKg, 0, locale)} kg` : model.pct !== null ? `${model.pct}%` : "—";
    const badgeParts = [];
    if (model.saltKg !== null) badgeParts.push(`${fmtNum(model.saltKg, 0, locale)} kg`);
    if (model.autonomyDays !== null) badgeParts.push(`${fmtNum(model.autonomyDays, 0, locale)} ${this._tr("day_short")}`);
    const { lead } = model;
    if (lead?.daysLeft > 0) badgeParts.push(`${fmtNum(lead.daysLeft, 0, locale)} ${this._tr("day_short")}`);
    const statusBadge = model.isRegenerating || model.saltAlert ? model.statusText : badgeParts.join(" · ") || model.statusText;

    const subParts = [];
    if (model.saltStale && model.saltReadAt !== null) subParts.push(this._tr("salt_read_on", { date: fmtDateShort(model.saltReadAt, locale) }));
    if (model.lastRegenDays !== null) subParts.push(`${this._tr("last_regen_short")}: ${formatRelativeDays(this._hass, this._config, model.lastRegenDays)}`);
    if (model.waterValue !== null) subParts.push(this._fmtVol(model.waterValue, model.waterUnit, locale));
    else if (model.waterUnavailable) subParts.push(`${this._tr("water_short")}: —`);
    if (model.isOverdue) subParts.push(this._tr("st_regen_overdue"));
    if (lead && lead.level !== "due" && lead.end !== null) subParts.push(`${this._tr("filter_change_on")} ${this._filterFmt(locale).date(lead.end)}`);
    if (lead && lead.stock !== null) subParts.push(this._tr(lead.stock > 0 ? "filter_stock_n" : "filter_stock_empty", { n: fmtNum(lead.stock, 0, locale) }));
    const dueFilter = this._filters().find((f) => f.level === "due");
    if (dueFilter) subParts.unshift(filterDueTitle(dueFilter, (k, v) => this._tr(k, v)));

    const canRefill = !!this._config?.refill_action || model.fields.weight.writable || model.fields.level.writable;
    const showZoom = this._config?.zoom !== false;
    const ringAttr = model.moreInfoEntity ? ` data-act="more-info" data-entity="${esc(model.moreInfoEntity)}" role="button" tabindex="0"` : "";

    const miniCard = `
      <ha-card class="mini ${model.status}">
        <div class="mini-row">
          <div class="ring-wrap${model.moreInfoEntity ? " clickable" : ""}"${ringAttr}>
            ${ringGaugeSvg(model.saltOverTank || model.saltStale ? null : model.pct)}
            <span class="ring-pct">${esc(pctText)}</span>
          </div>
          <div class="mini-info">
            <div class="mini-top">
              <span class="mini-name">${esc(model.title)}</span>
              <span class="pill"><span class="dot"></span><span class="ink">${esc(statusBadge)}</span></span>
            </div>
            <div class="mini-sub">${esc(subParts.join(" · ") || model.statusText)}</div>
          </div>
          <div class="mini-acts">
            ${canRefill ? `<button class="btn sm primary" data-act="open-refill" aria-label="${esc(this._tr("refill_btn"))}">+${model.bagSize}</button>` : ""}
            ${showZoom ? `<button class="rbtn" data-act="zoom" data-zoom aria-label="${esc(this._tr("expand"))}">${svgIcon(ICONS.expand)}</button>` : ""}
          </div>
        </div>
        ${this._refillOpen || this._undo ? `<div class="mini-extra">${this._refillOpen ? this._renderRefillDrawer(model) : ""}${this._renderUndoBar()}</div>` : ""}
      </ha-card>
    `;

    if (!this._expanded) return miniCard;
    return `
      <div class="stack">
        ${miniCard}
        <div class="veil" data-act="close"></div>
        <div class="popup">${this._renderFullCard(model, locale, { closeBtn: true })}</div>
      </div>
    `;
  }
}
