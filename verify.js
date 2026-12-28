// Independent time-domain calculation for the cases in VERIFICATION.md.
// Run with Node.js. There are no external packages, data files or network calls.
"use strict";

const { densityAt, simulate } = require("./docs/model.js");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MU = 3.98600435507e14; // m³/s²
const R = 6371000;          // m
const STOP_R = R + 120000;
const DAY = 86400;
const STEPS = [5, 2.5, 1.25]; // seconds
const craft = { massKg: 100, areaM2: 1, cd: 2.2, densityScale: 1 };

const radius = s => Math.sqrt(s[0] * s[0] + s[1] * s[1]);
const semimajorAxis = s => 1 / (2 / radius(s) - (s[2] ** 2 + s[3] ** 2) / MU);

// State components are x, y, vx, vy in SI units. The same density function
// is used in both models, so their numerical comparison isolates dynamics.
function propagator({ altitudeKm, massKg, areaM2, cd, densityScale }) {
  const r0 = R + 1000 * altitudeKm;
  const dragFactor = 0.5 * cd * areaM2 / massKg * densityScale;
  const state = new Float64Array([r0, 0, 0, Math.sqrt(MU / r0)]);

  function derivative(s, out) {
    const r = radius(s);
    const speed = Math.sqrt(s[2] * s[2] + s[3] * s[3]);
    // A trial step can extend below the table. Only retain states up to the
    // first crossing, located by re-integrating the final fractional step.
    const h = Math.max(120, Math.min(800, (r - R) / 1000));
    const gravity = -MU / (r * r * r);
    const drag = dragFactor === 0 ? 0 : -dragFactor * densityAt(h) * speed;
    out[0] = s[2];
    out[1] = s[3];
    out[2] = gravity * s[0] + drag * s[2];
    out[3] = gravity * s[1] + drag * s[3];
  }

  // Reuse storage across millions of classical fourth-order Runge–Kutta steps.
  const [k1, k2, k3, k4, trial] = Array.from({ length: 5 }, () => new Float64Array(4));
  function stage(k, dt, out) {
    for (let j = 0; j < 4; j++) trial[j] = state[j] + k[j] * dt;
    derivative(trial, out);
  }
  function step(dt) {
    derivative(state, k1);
    stage(k1, dt / 2, k2);
    stage(k2, dt / 2, k3);
    stage(k3, dt, k4);
    for (let j = 0; j < 4; j++) {
      state[j] += dt / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]);
    }
  }
  return { state, step };
}

function crossing(config, dt) {
  const { state, step } = propagator(config);
  const previous = new Float64Array(4);
  for (let t = 0; t < 500 * DAY; t += dt) {
    previous.set(state);
    step(dt);
    if (radius(state) > STOP_R) continue;
    let lo = 0, hi = dt;
    while (hi - lo > 1e-6) {
      const mid = (lo + hi) / 2;
      state.set(previous);
      step(mid);
      if (radius(state) > STOP_R) lo = mid;
      else hi = mid;
    }
    const lastStep = (lo + hi) / 2;
    state.set(previous);
    step(lastStep);
    return {
      seconds: t + lastStep,
      equivalentAltitudeKm: (semimajorAxis(state) - R) / 1000,
      radialVelocityMS: (state[0] * state[2] + state[1] * state[3]) / radius(state),
    };
  }
  throw new Error("No crossing in 500 days for the verification case");
}

function compare(altitudeKm) {
  const config = { ...craft, altitudeKm };
  const circular = simulate(config);
  const mean = circular.lifetimeDays * DAY;
  const runs = STEPS.map(dt => crossing(config, dt));
  const [coarse, mid, fine] = runs.map(run => run.seconds);
  return {
    start_km: altitudeKm,
    averaged_days: mean / DAY,
    rk4_5s_days: coarse / DAY,
    rk4_2p5s_days: mid / DAY,
    rk4_1p25s_days: fine / DAY,
    abs_5_to_2p5_s: Math.abs(coarse - mid),
    abs_2p5_to_1p25_s: Math.abs(mid - fine),
    rk4_minus_average_min: (fine - mean) / 60,
    difference_pct: 100 * (fine - mean) / mean,
    rk4_a_minus_earth_radius_at_stop_km: runs[2].equivalentAltitudeKm,
    rk4_radial_speed_at_stop_m_s: -runs[2].radialVelocityMS,
    averaged_loss_at_stop_m_s: circular.points.at(-1).lossMDay / DAY,
  };
}

function run() {
  const rows = [250, 300, 400].map(compare);
  console.table(rows.map(r => ({
    "Start km": r.start_km,
    "Circular d": r.averaged_days.toFixed(6),
    "RK4 d (1.25s)": r.rk4_1p25s_days.toFixed(6),
    "|5 vs 2.5| s": r.abs_5_to_2p5_s.toFixed(5),
    "|2.5 vs 1.25| s": r.abs_2p5_to_1p25_s.toFixed(5),
    "RK4 lag min": r.rk4_minus_average_min.toFixed(3),
    "Diff %": r.difference_pct.toFixed(5),
  })));
  const baseline = rows.at(-1);
  console.log("At 120 km for the 400 km case, downward rates are",
    baseline.rk4_radial_speed_at_stop_m_s.toFixed(2), "m/s (RK4) and",
    baseline.averaged_loss_at_stop_m_s.toFixed(2), "m/s (circular model).");

  // A circular orbit with drag disabled should conserve orbital energy.
  const { state, step } = propagator({ ...craft, altitudeKm: 400, densityScale: 0 });
  const a0 = semimajorAxis(state);
  for (let t = 0; t < 188 * DAY; t += STEPS[2]) step(STEPS[2]);
  const drift = semimajorAxis(state) - a0;
  console.log("Vacuum control, 400 km over 188 days. Final change in semimajor axis (m)", drift.toExponential(4));
  assert.ok(Math.abs(drift) < 0.01, "Vacuum control drifted by over 1 cm");
  for (const r of rows) {
    assert.ok(r.abs_2p5_to_1p25_s < 1, "Fine-step crossing times differ by more than 1 s");
    assert.ok(Math.abs(r.difference_pct) < 1, "Models differ by more than 1% for a reference case");
  }
  if (process.argv.includes("--csv")) {
    const folder = path.join(__dirname, "experiments");
    fs.mkdirSync(folder, { recursive: true });
    const csv = [Object.keys(rows[0]), ...rows.map(r => Object.values(r))];
    fs.writeFileSync(path.join(folder, "verification.csv"), csv.map(r => r.join(",")).join("\n") + "\n");
  }
}

if (require.main === module) run();
