# How the orbital decay model works

**What controls the time for a satellite to fall from a circular orbit to 120 km?** The model balances drag against orbital energy loss. It uses a fixed atmospheric profile so you can isolate the effects of altitude, mass, projected area and drag coefficient. The reported lifetime ends at a chosen 120 km boundary. The model does not predict the time or location of an impact.

## Why the orbit shrinks

Let `h` be height above a spherical Earth and `a = R + h` the orbital radius. In a circular orbit this radius also equals the semimajor axis. All equations here use metres, kilograms and seconds.

| Symbol | Meaning | Value or unit |
| --- | --- | --- |
| R | Rounded mean Earth radius | 6,371,000 m |
| μ | Earth gravitational parameter | 3.98600435507 × 10¹⁴ m³/s² |
| m | Satellite mass | kg |
| A | Area presented to the flow | m² |
| Cᴅ | Drag coefficient | dimensionless |
| B | Ballistic coefficient, m / (Cᴅ A) | kg/m² |
| ρ | Local atmospheric mass density | kg/m³ |

The Earth constants come from NASA JPL's [planetary radii](https://ssd.jpl.nasa.gov/planets/phys_par.html) and [astrodynamic parameters](https://ssd.jpl.nasa.gov/astro_par.html). Ignoring motion of the air, the orbital speed `v` is also the speed through the atmosphere. Drag removes energy at the rate `D v`, where `D` is the magnitude of the drag force.

```text
v = √(μ/a)                     circular speed
P = 2πa/v                      orbital period
D = ½ ρ Cᴅ A v²                drag force
E = −μm / (2a)                 total orbital energy

dE/dt = (μm / 2a²) da/dt = −D v
da/dt = dh/dt = −ρ √(μa) / B
```

This result follows the circular-orbit approximation in [Embry-Riddle's Astrodynamics & Spaceflight, equation 154](https://eaglepubs.erau.edu/introductiontoaerospaceflightvehicles/chapter/astronautics/). Drag acts against the velocity. As the orbit shrinks, gravity converts potential energy into kinetic energy, so the speed of the new circular orbit is higher even though the total energy is lower.

## Atmosphere

The reference profile uses 69 mass densities at geometric altitudes from 120 to 800 km every 10 km. The data in [model.js](docs/model.js) come from [PDAS Table 1, SI units](https://www.pdas.com/bigtables.html), a numerical implementation of the [U.S. Standard Atmosphere, 1976](https://ntrs.nasa.gov/citations/19770009539). The standard represents idealized steady conditions under moderate solar activity.

Between heights `h₀` and `h₁`, interpolate the logarithm of density. Equivalently,

```text
f = (h − h₀) / (h₁ − h₀)
ρ(h) = densityScale × ρ₀ × (ρ₁/ρ₀)^f
```

This gives an exponential profile in each layer, with no density jumps at layer boundaries. The multiplier applies at every altitude. A setting of 2 doubles the local density throughout the entire run. It is a sensitivity experiment, with no calibration to a particular solar storm or date.

## Computing elapsed time and revolutions

Because the height decreases continuously, the solver can integrate in height. With `L = ρ √(μa) / B` the **positive** local altitude loss rate, a drop of `Δh` contributes

```text
elapsed time = integral of 1/L       from lower to upper height
revolutions  = integral of 1/(L P)   from lower to upper height
```

Each integral uses Simpson's rule, `Δh × (g_lower + 4 g_mid + g_upper) / 6`. Each interval spans at most 500 m by default. The solver divides each atmospheric layer separately so a step never crosses a change in density slope. The last sample is exactly 120 km. This keeps the steep final part of the curve resolved without a long series of short fixed time steps.

The chart can sample arbitrary elapsed times. A binary search finds adjacent points, then cubic Hermite interpolation uses their known height and revolution derivatives. The model recalculates speed, period, density and loss rate at the interpolated altitude. Times beyond the simulated interval return the nearest endpoint.

## Worked example

For a 100 kg satellite presenting 1 m² with Cᴅ = 2.2, the ballistic coefficient is 45.45 kg/m². Starting at 400 km with the reference atmosphere, the calculation gives approximately **187 days** and **2,946 revolutions** to the boundary.

| Altitude | Elapsed days | Days remaining | Local loss rate (m/day) |
| ---: | ---: | ---: | ---: |
| 400 km | 0.00 | 187.07 | 277 |
| 350 km | 119.17 | 67.90 | 689 |
| 300 km | 165.41 | 21.67 | 1,878 |
| 250 km | 181.47 | 5.61 | 5,928 |
| 200 km | 186.09 | 0.98 | 24,716 |

The first 50 km take about 64% of the total time. By 200 km the model has less than a day left. Local loss rates express an instantaneous slope in convenient units. The satellite would encounter much denser air before it could spend a full day at the 200 km rate.

At any fixed starting altitude the lifetime scales exactly as `m / (Cᴅ A × densityScale)` in this model. Doubling the area to 2 m² halves the estimate to 93.5 days. The same lifetime would follow from doubling the density everywhere, so a lifetime measurement alone cannot distinguish the two effects. The [sensitivity study](FINDINGS.md) compares this prediction with runs at several starting altitudes, areas and densities.

## Numerical checks

Run `node --test tests/model.test.js` in this folder. The [tests](tests/model.test.js) check the calculation in several independent ways.

- **Atmospheric data.** Ten reference densities agree within 0.2% with [NASA/TP-2007-214904, Table A-6-3](https://ntrs.nasa.gov/api/citations/20070022273/downloads/20070022273.pdf#page=536). The NASA table gives g/cm³, so multiply by 1,000 for kg/m³. This checks transcription and units against another tabulation of the same standard.
- **Exact solution.** Replace the atmosphere with a constant density. With initial and final radii `a_i` and `a_f`, direct integration gives `t = 2B(√a_i − √a_f) / (ρ √μ)` and `N = B(1/a_f − 1/a_i) / (2πρ)`. Both numerical results agree within 10⁻¹² relative error in the test case.
- **Step refinement.** In the 400 km example, steps of 5, 2.5 and 1.25 km give successive differences that shrink by a factor of about 16, as expected from fourth-order quadrature. Refining the default step from 500 to 250 m changes the lifetime by about 0.000056 seconds. This measures numerical convergence only.
- **Physical trends.** Elapsed time, accumulated revolutions and circular speed rise while height and period fall. The tests cover parameter scaling, fractional starting altitudes, extreme inputs, endpoint behavior and invalid values.

A separate [direct integration of position and velocity](VERIFICATION.md) tests how the circular-orbit approximation affects the crossing time and descent rate. Run it with `node verify.js`.

## Interpreting the limits

The biggest uncertainty is the atmosphere. Solar and geomagnetic activity, latitude and local time can change density considerably. The [Australian Bureau of Meteorology's orbital decay guide](https://sws.bom.gov.au/Category/Educational/Space%20Weather/Space%20Weather%20Effects/SatelliteOrbitalDecayCalculations.pdf) explains the role of space weather. Multi-year extrapolations here assume the same density profile forever. They are useful for comparing scenarios, with little basis for a specific calendar date.

The orbit must remain nearly circular and change slowly during a revolution. In the example, multiplying the local decay rate by the orbital period gives about 18 m lost per revolution at 400 km and 12 km at 150 km. Once that loss approaches the distance over which density changes appreciably, the approximation breaks down. This can happen early for large areas and very small masses. A lifetime under one orbit is a warning that the model is outside its useful regime.

The model holds mass, orientation, area and drag coefficient constant. It omits eccentricity, atmospheric rotation, winds, gravity harmonics, thrust, breakup and heating. Numerical convergence cannot establish accuracy for an actual spacecraft. A useful extension would compare historical mean orbital heights during a period without maneuvers against a model driven by contemporaneous space weather.

## Reusing the engine

The same script exposes `globalThis.OrbitModel` in a browser and a CommonJS module in Node. No network access or packages are needed.

```js
const { simulate, atTime, densityAt } = require("./docs/model.js");
const result = simulate({
  altitudeKm: 400, massKg: 100, areaM2: 1, cd: 2.2, densityScale: 1
});
console.log(result.lifetimeDays, result.orbits, result.ballisticCoefficient);
console.log(atTime(result, 30));  // state at day 30
console.log(densityAt(400));      // unscaled density, kg/m³
```

| Input | Supported interval |
| --- | ---: |
| altitudeKm | 180–800 km |
| massKg | 1–5,000 kg |
| areaM2 | 0.01–50 m² |
| cd | 1–4 |
| densityScale | 0.25–4 |

Each entry in `result.points` contains elapsed `days`, `altitudeKm`, `speedKmS`, `periodMin`, `densityKgM3`, positive `lossMDay` and cumulative `orbits`. The optional second argument to `simulate` accepts `stepKm` from 0.05 to 10 for convergence studies and a `densityProfile(hKm)` function for the constant-density test. Interpolation of density between saved samples assumes an exponential profile within each interval.
