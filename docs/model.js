// Orbital decay for a slowly shrinking circular orbit. See MODEL.md for the
// derivation, units, data provenance and limits of this approximation.
(function () {
  "use strict";

  const MU = 3.98600435507e14; // Earth's GM, m^3/s^2 (JPL DE440)
  const EARTH_RADIUS_M = 6371000;
  const SECONDS_PER_DAY = 86400;
  const STOP_KM = 120;
  const LAYER_KM = 10;

  // U.S. Standard Atmosphere 1976, PDAS Table 1, mass density in kg/m^3.
  // Read left to right, in 10 km increments, starting at each row label.
  const DENSITY = [
    /* 120 km */ 2.2199e-08, 8.1494e-09, 3.8313e-09, 2.0752e-09, 1.2336e-09,
    /* 170 km */ 7.8155e-10, 5.1940e-10, 3.5807e-10, 2.5407e-10, 1.8456e-10,
    /* 220 km */ 1.3671e-10, 1.0290e-10, 7.8550e-11, 6.0706e-11, 4.7420e-11,
    /* 270 km */ 3.7382e-11, 2.9710e-11, 2.3783e-11, 1.9159e-11, 1.5519e-11,
    /* 320 km */ 1.2634e-11, 1.0333e-11, 8.4886e-12, 7.0011e-12, 5.7954e-12,
    /* 370 km */ 4.8132e-12, 4.0093e-12, 3.3484e-12, 2.8028e-12, 2.3507e-12,
    /* 420 km */ 1.9752e-12, 1.6626e-12, 1.4020e-12, 1.1843e-12, 1.0020e-12,
    /* 470 km */ 8.4913e-13, 7.2070e-13, 6.1261e-13, 5.2148e-13, 4.4454e-13,
    /* 520 km */ 3.7949e-13, 3.2446e-13, 2.7785e-13, 2.3832e-13, 2.0477e-13,
    /* 570 km */ 1.7625e-13, 1.5199e-13, 1.3131e-13, 1.1367e-13, 9.8597e-14,
    /* 620 km */ 8.5710e-14, 7.4678e-14, 6.5225e-14, 5.7114e-14, 5.0147e-14,
    /* 670 km */ 4.4154e-14, 3.8993e-14, 3.4542e-14, 3.0698e-14, 2.7374e-14,
    /* 720 km */ 2.4491e-14, 2.1987e-14, 1.9805e-14, 1.7900e-14, 1.6233e-14,
    /* 770 km */ 1.4771e-14, 1.3487e-14, 1.2356e-14, 1.1358e-14,
  ];

  function check(name, value, min, max) {
    if (!Number.isFinite(value) || value < min || value > max) {
      throw new RangeError(name + " must be a finite number from " + min + " to " + max);
    }
  }

  function densityAt(altitudeKm) {
    check("altitudeKm", altitudeKm, STOP_KM, 800);
    const index = (altitudeKm - STOP_KM) / LAYER_KM;
    const i = Math.floor(index);
    if (index === i) return DENSITY[i];
    // Interpolating log(rho) gives an exponential profile within a layer.
    return DENSITY[i] * (DENSITY[i + 1] / DENSITY[i]) ** (index - i);
  }

  function state(altitudeKm, densityKgM3, ballisticCoefficient) {
    const a = EARTH_RADIUS_M + altitudeKm * 1000;
    const speed = Math.sqrt(MU / a);
    const lossMS = densityKgM3 * Math.sqrt(MU * a) / ballisticCoefficient;
    return {
      days: 0, altitudeKm, speedKmS: speed / 1000,
      periodMin: (2 * Math.PI * a / speed) / 60,
      densityKgM3, lossMDay: lossMS * SECONDS_PER_DAY, orbits: 0,
    };
  }

  // Integrate with altitude as the independent variable. This resolves the
  // fast final descent without requiring millions of equal time steps.
  function simulate(config, { stepKm = 0.5, densityProfile = densityAt } = {}) {
    const { altitudeKm, massKg, areaM2, cd, densityScale } = config;
    check("altitudeKm", altitudeKm, 180, 800);
    check("massKg", massKg, 1, 5000);
    check("areaM2", areaM2, 0.01, 50);
    check("cd", cd, 1, 4);
    check("densityScale", densityScale, 0.25, 4);
    check("stepKm", stepKm, 0.05, 10);

    const ballisticCoefficient = massKg / (cd * areaM2);
    function sample(h) {
      const rho = densityProfile(h) * densityScale;
      if (!(rho > 0) || !Number.isFinite(rho)) {
        throw new RangeError("Atmospheric density must be positive and finite");
      }
      return state(h, rho, ballisticCoefficient);
    }

    let start = sample(altitudeKm);
    const points = [start];
    while (start.altitudeKm > STOP_KM) {
      // Always land on a table knot. No Simpson interval crosses a change
      // in the density slope, even with a fractional starting altitude.
      const top = start.altitudeKm;
      const bottom = (Math.ceil(top / LAYER_KM) - 1) * LAYER_KM;
      const count = Math.ceil((top - bottom) / stepKm);
      const deltaKm = (top - bottom) / count;
      for (let i = 1; i <= count; i++) {
        const end = sample(i === count ? bottom : top - i * deltaKm);
        const mid = sample((start.altitudeKm + end.altitudeKm) / 2);
        // Simpson weights for dt = |dh| / loss and dN = dt / period.
        const w = deltaKm * 1000 / 6;
        const d0 = w / start.lossMDay;
        const dm = 4 * w / mid.lossMDay;
        const d1 = w / end.lossMDay;
        end.days = start.days + (d0 + dm + d1);
        end.orbits = start.orbits + 1440 * (
          d0 / start.periodMin + dm / mid.periodMin + d1 / end.periodMin
        );
        points.push(end);
        start = end;
      }
    }
    return { points, lifetimeDays: start.days, orbits: start.orbits, ballisticCoefficient };
  }

  // Read a point on the curve without rerunning the integration. Clamp
  // times outside the modeled interval to its first or last sample.
  function atTime(result, days) {
    if (!Number.isFinite(days)) throw new RangeError("days must be finite");
    const { points, lifetimeDays, ballisticCoefficient } = result;
    let lo = 0, hi = points.length - 1;
    if (days <= 0) return { ...points[lo] };
    if (days >= lifetimeDays) return { ...points[hi] };
    while (hi - lo > 1) {
      const middle = Math.floor((lo + hi) / 2);
      if (points[middle].days <= days) lo = middle;
      else hi = middle;
    }
    const p = points[lo], q = points[hi];
    if (days === p.days) return { ...p };
    const dt = q.days - p.days;
    const u = (days - p.days) / dt;
    // Cubic Hermite interpolation uses known derivatives at both samples.
    function interpolate(y0, y1, slope0, slope1) {
      return y0 + u * u * (3 - 2 * u) * (y1 - y0)
        + dt * u * (1 - u) * ((1 - u) * slope0 - u * slope1);
    }
    const h = interpolate(p.altitudeKm, q.altitudeKm, -p.lossMDay / 1000, -q.lossMDay / 1000);
    const fraction = (h - p.altitudeKm) / (q.altitudeKm - p.altitudeKm);
    const rho = p.densityKgM3 * (q.densityKgM3 / p.densityKgM3) ** fraction;
    const point = state(h, rho, ballisticCoefficient);
    point.days = days;
    point.orbits = interpolate(p.orbits, q.orbits, 1440 / p.periodMin, 1440 / q.periodMin);
    return point;
  }

  const api = Object.freeze({ simulate, atTime, densityAt });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else globalThis.OrbitModel = api;
})();
