"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createContext, runInContext } = require("node:vm");
const OrbitModel = require("../docs/model.js");

const baseline = { altitudeKm: 400, massKg: 100, areaM2: 1, cd: 2.2, densityScale: 1 };
const bounds = { altitudeKm: [180, 800], massKg: [1, 5000], areaM2: [.01, 50], cd: [1, 4], densityScale: [.25, 4] };

// Run the same controls, calculations and CSV exporter as the page. Zero-size
// plots skip layout and drawing. Capture the download without file or network I/O.
function lab() {
  const noop = () => {};
  const nodes = new Map();
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, {
      value: "", clientWidth: 0, clientHeight: 0, style: { setProperty: noop },
      classList: { toggle: noop }, setAttribute: noop, insertAdjacentHTML: noop,
      add: noop, addEventListener: noop, click: noop
    });
    return nodes.get(id);
  }
  let csv;
  const context = createContext({
    document: { getElementById: node, createElement: node, querySelectorAll: () => [], addEventListener: noop },
    window: { addEventListener: noop }, Option: function () {}, ResizeObserver: class { observe() {} },
    cancelAnimationFrame: noop, setTimeout: noop, OrbitModel, Blob,
    URL: { createObjectURL(blob) { csv = blob; return "blob:test"; } }
  });
  for (const file of ["app.js", "plots.js"]) {
    runInContext(readFileSync(require.resolve("../docs/" + file), "utf8"), context, { filename: file });
  }
  async function rows() {
    csv = undefined;
    node("exportButton").onclick();
    const [header, ...lines] = (await csv.text()).trim().split(/\r?\n/);
    const names = header.split(",");
    return lines.map(line => {
      const values = line.split(",");
      assert.equal(values.length, names.length);
      return Object.fromEntries(names.map((name, i) => [name, values[i]]));
    });
  }
  return { node, rows, context };
}

test("each experiment varies one input, including at both limits, and exports the simulator's results", async () => {
  const { node, rows, context } = lab();
  for (const [key, [min, max]] of Object.entries(bounds)) {
    const direction = key === "massKg" || key === "altitudeKm" ? 1 : -1;
    node("variable").value = key;
    context.showStudy(true);
    for (const base of [baseline[key], min, max]) {
      context.readControl(key, base, true);
      const data = await rows();
      const reference = OrbitModel.simulate({ ...baseline, [key]: base });
      const settings = data.map(row => ({
        altitudeKm: +row.initial_altitude_km, massKg: +row.mass_kg,
        areaM2: +row.area_m2, cd: +row.cd, densityScale: +row.density_scale
      }));
      const values = settings.map(p => p[key]);
      assert.ok(values.length >= 2);
      assert.deepEqual(values, [...new Set(values)].sort((a, b) => a - b));
      assert.ok(values.includes(base) && values[0] >= min && values.at(-1) <= max);
      data.forEach((row, i) => {
        const config = { ...baseline, [key]: values[i] };
        assert.deepEqual(settings[i], config);
        const run = OrbitModel.simulate(config);
        assert.equal(+row.lifetime_days, run.lifetimeDays);
        assert.equal(+row.orbits, run.orbits);
        assert.equal(+row.relative_lifetime, run.lifetimeDays / reference.lifetimeDays);
        assert.equal(row.rapid_descent_under_10_orbits, String(run.orbits < 10));
        if (i) assert.equal(Math.sign(row.lifetime_days - data[i - 1].lifetime_days), direction);
      });
    }
    context.loadPreset("small");
  }
});

test("a pinned trajectory survives changes and an experiment round trip", async () => {
  const { node, rows, context } = lab();
  const original = await rows();
  node("pin").onclick();
  context.readControl("areaM2", 2, true);
  node("variable").value = "massKg";
  context.showStudy(true);
  context.showStudy(false);
  const data = await rows();
  const current = data.filter(row => row.run === "current");
  const pinned = data.filter(row => row.run === "pinned");
  assert.deepEqual(pinned, original.map(row => ({ ...row, run: "pinned" })));
  assert.equal(+current.at(-1).altitude_km, 120);
  assert.equal(+current.at(-1).elapsed_days, +pinned.at(-1).elapsed_days / 2);
  node("pin").onclick();
  assert.deepEqual(await rows(), current);
});
