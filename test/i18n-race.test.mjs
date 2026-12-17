// Ensures on-demand language loading handles race conditions and retries gracefully.
import assert from "node:assert/strict";
import { mkdtempSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { splitI18n } from "../scripts/i18n-split.mjs";

const STEM = "water-softener-card";
const NS = "__i18n_water_softener_card";
const CARD = `
const T = {
  en: { hi: "Hello" },
  fr: { hi: "Bonjour" },
  de: { hi: "Hallo" },
  es: { hi: "Hola" },
  it: { hi: "Ciao" },
};
class Card extends HTMLElement {
  setConfig(config) { this.config = { ...config }; this.render(); }
  set hass(hass) { this._hass = hass; this.render(); }
  render() {
    const l = this.config?.language || this._hass?.locale?.language || "en";
    this.text = (T[l] || T.en).hi;
  }
}
customElements.define("race-card", Card);
`;

const dirs = [];
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

const page = ({ lang = "", missing = [] } = {}) => {
  const dir = mkdtempSync(`${tmpdir()}/i18n-race-`);
  dirs.push(dir);
  const { code } = splitI18n(CARD, { stem: STEM, version: "1.0.0", outDir: dir });
  for (const l of missing) renameSync(`${dir}/${STEM}.i18n.${l}.js`, `${dir}/${STEM}.i18n.${l}.js.off`);
  const registry = new Map();
  const timers = [];
  const context = {
    HTMLElement: class {},
    WeakRef,
    Promise,
    Set,
    Symbol,
    JSON,
    URL,
    customElements: { get: (n) => registry.get(n), define: (n, c) => registry.set(n, c) },
    document: { documentElement: { lang, children: [] }, currentScript: null, querySelectorAll: () => [] },
    performance: { getEntriesByType: () => [{ name: pathToFileURL(`${dir}/${STEM}.js`).href }] },
    localStorage: { getItem: () => null },
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
    console: { warn() {}, info() {}, log() {} },
  };
  vm.createContext(context);
  vm.runInContext(`${code}\n;${NS}`, context, { importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  };
  const make = () => new (registry.get("race-card"))();
  return { dir, timers, settle, make };
};

test("a card drawn in English while its language loads is redrawn once loaded", async () => {
  const p = page();
  const card = p.make();
  card.setConfig({ language: "fr" });
  assert.equal(card.text, "Hello");
  await p.settle();
  assert.equal(card.text, "Bonjour");
});

test("a failed language file retries with exponential backoff", async () => {
  const p = page({ missing: ["fr"] });
  const card = p.make();
  card.setConfig({ language: "fr" });
  await p.settle();
  assert.equal(card.text, "Hello");
  assert.equal(p.timers.length, 1);
  assert.equal(p.timers[0].ms, 1000);
  renameSync(`${p.dir}/${STEM}.i18n.fr.js.off`, `${p.dir}/${STEM}.i18n.fr.js`);
  p.timers.shift().fn();
  await p.settle();
  assert.equal(card.text, "Bonjour");
});
