"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { simulate, densityAt, atTime } = require("../docs/model.js");

const baseline = { altitudeKm: 400, massKg: 100, areaM2: 1, cd: 2.2, densityScale: 1 };
const run = (changes, options) => simulate({ ...baseline, ...changes }, options);
function close(actual, reference, tolerance = 1e-10) {
  assert.ok(Math.abs(actual / reference - 1) < tolerance,
    `Expected ${actual} to be within ${tolerance} relative error of ${reference}`);
}

test("offline browser script and CommonJS exports give identical results", () => {
  const context = {};
  runInNewContext(readFileSync(require.resolve("../docs/model.js"), "utf8"), context);
  assert.equal(context.OrbitModel.simulate(baseline).lifetimeDays, run().lifetimeDays);
});

test("atmosphere agrees with NASA table A-6-3 to 0.2% and interpolates in log density", () => {
  // Independent published values in g/cm³, converted to kg/m³ below. See MODEL.md.
  const table = [
    [120, 2.222e-11], [140, 3.831e-12], [160, 1.233e-12], [180, 5.194e-13],
    [200, 2.541e-13], [300, 1.916e-14], [400, 2.803e-15], [500, 5.215e-16],
    [600, 1.137e-16], [800, 1.136e-17],
  ];
  for (const [h, rho] of table) close(densityAt(h), rho * 1000, 0.002);
  for (let h = 120; h < 800; h += 10) {
    assert.ok(densityAt(h) > densityAt(h + 10));
    close(densityAt(h + 5), Math.sqrt(densityAt(h) * densityAt(h + 10)));
  }
});

test("constant density reproduces exact time and orbit count", () => {
  const rho = 1e-11;
  const B = 100 / 2.2;
  const mu = 3.98600435507e14;
  const initial = 6771000;
  const final = 6491000;
  const seconds = 2 * B * (Math.sqrt(initial) - Math.sqrt(final)) / (rho * Math.sqrt(mu));
  const orbits = B * (1 / final - 1 / initial) / (2 * Math.PI * rho);
  const result = run({}, { densityProfile: () => rho });
  close(result.lifetimeDays, seconds / 86400, 1e-12);
  close(result.orbits, orbits, 1e-12);
  const half = atTime(result, result.lifetimeDays / 2);
  close(half.altitudeKm, ((Math.sqrt(initial) + Math.sqrt(final)) / 2) ** 2 / 1000 - 6371);
});

test("400 km regression values and point units", () => {
  const result = run();
  const first = result.points[0];
  close(result.ballisticCoefficient, 45.45454545, 1e-8);
  close(first.speedKmS, 7.672599, 1e-6);
  close(first.periodMin, 92.414252, 1e-6);
  close(first.lossMDay, 276.773065, 1e-6);
  close(result.lifetimeDays, 187.074915, 1e-7);
  close(result.orbits, 2945.666891, 1e-7);
  close(result.lifetimeDays - result.points.find(p => p.altitudeKm === 300).days,
    run({ altitudeKm: 300 }).lifetimeDays);
});

test("doubling mass doubles lifetime while doubling area, Cd or density halves it", () => {
  const standard = run({ cd: 2 });
  for (const [change, ratio] of [
    [{ massKg: 200 }, 2], [{ areaM2: 2 }, 0.5], [{ cd: 4 }, 0.5],
    [{ densityScale: 2 }, 0.5], [{ areaM2: 5, massKg: 500 }, 1],
  ]) {
    const other = run({ cd: 2, ...change });
    close(other.lifetimeDays, ratio * standard.lifetimeDays);
    close(other.orbits, ratio * standard.orbits);
    close(other.points[0].lossMDay, standard.points[0].lossMDay / ratio);
  }
});

test("time and orbit count converge at fourth order as altitude step halves", () => {
  const results = [5, 2.5, 1.25, 0.5, 0.25].map(stepKm => run({}, { stepKm }));
  for (const field of ["lifetimeDays", "orbits"]) {
    const [a, b, c, standard, refined] = results.map(result => result[field]);
    close((a - b) / (b - c), 16, 0.01);
    close(standard, refined, 1e-10);
  }
});

test("trajectory remains ordered through exactly 120 km, including extremes and fractional starts", () => {
  const inputs = [
    { altitudeKm: 180, massKg: 1, areaM2: 50, cd: 4, densityScale: 4 },
    { altitudeKm: 800, massKg: 5000, areaM2: 0.01, cd: 1, densityScale: 0.25 },
    { altitudeKm: 351.017 },
  ];
  for (const config of inputs) {
    const { points, orbits, lifetimeDays } = run(config);
    assert.equal(points[0].days, 0);
    assert.equal(points[0].orbits, 0);
    assert.equal(points[0].altitudeKm, config.altitudeKm);
    assert.equal(points.at(-1).days, lifetimeDays);
    assert.equal(points.at(-1).orbits, orbits);
    assert.equal(points.at(-1).altitudeKm, 120);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      assert.ok(Object.values(b).every(Number.isFinite));
      assert.ok(a.days < b.days && a.orbits < b.orbits);
      assert.ok(a.altitudeKm > b.altitudeKm && a.periodMin > b.periodMin);
      assert.ok(a.speedKmS < b.speedKmS && a.densityKgM3 < b.densityKgM3);
      assert.ok(a.lossMDay < b.lossMDay);
    }
  }
});

test("sampling respects endpoints, physical state and the rapid final descent", () => {
  const result = run({ densityScale: 1.5 });
  const { points, lifetimeDays } = result;
  assert.deepEqual(atTime(result, -1), points[0]);
  assert.deepEqual(atTime(result, lifetimeDays + 1), points.at(-1));
  assert.deepEqual(atTime(result, points[100].days), points[100]);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const days = (a.days + b.days) / 2;
    const sample = atTime(result, days);
    assert.equal(sample.days, days);
    assert.ok(a.altitudeKm > sample.altitudeKm && sample.altitudeKm > b.altitudeKm);
    assert.ok(a.orbits < sample.orbits && sample.orbits < b.orbits);
    close(sample.densityKgM3, 1.5 * densityAt(sample.altitudeKm));
  }
});

test("invalid values cannot silently become simulated trajectories", () => {
  for (const change of [
    { altitudeKm: 179.9 }, { altitudeKm: 800.1 }, { areaM2: 0 }, { areaM2: 51 },
    { massKg: -5 }, { massKg: 5001 }, { massKg: "20" }, { cd: 0 }, { cd: 4.1 },
    { densityScale: NaN }, { densityScale: 0.2 }, { densityScale: Infinity },
  ]) assert.throws(() => run(change), RangeError);
  assert.throws(() => run({}, { stepKm: 0 }), RangeError);
  assert.throws(() => run({}, { densityProfile: () => -1 }), RangeError);
  assert.throws(() => densityAt(119), RangeError);
  assert.throws(() => densityAt(801), RangeError);
  assert.throws(() => atTime(run(), NaN), RangeError);
});
