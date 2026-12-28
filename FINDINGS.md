# What controls a satellite’s orbital lifetime?

A 100 kg satellite starting at 400 km takes **187 days** to reach 120 km in this model. It spends **119 days on the first 50 km** of descent and less than one day on the final 80 km. That difference explains why a straight-line estimate from the initial decay rate is misleading.

![Modeled lifetime increases from 5.6 days at 250 km to 5,717 days at 600 km. At 400 km doubling area or density halves lifetime.](experiments/lifetime.svg)

## Experimental design

How much does the time to 120 km change if we vary starting altitude, projected area per unit mass or atmospheric density? The hypothesis is that higher orbits last longer because the air is thinner, while doubling area or density halves lifetime.

The reference satellite starts in a circular orbit at 400 km with mass 100 kg, projected area 1 m² and drag coefficient 2.2. The reference atmosphere uses a fixed [U.S. Standard Atmosphere 1976 profile](MODEL.md). Each of the 45 other runs changes one input.

| Variable | Values tested | Held fixed |
| --- | --- | --- |
| Starting altitude | 250 to 600 km in 10 km steps | Spacecraft and atmosphere |
| Projected area | 0.5, 0.75, 1.25, 1.5 and 2 m² | Mass, drag coefficient, altitude and atmosphere |
| Density multiplier | 0.5, 0.75, 1.25, 1.5 and 2 | Spacecraft and starting altitude |

The solver integrates the time required to descend through successive altitude intervals of at most 0.5 km using Simpson’s rule. The endpoint is a chosen altitude threshold. The model does not follow atmospheric entry or determine when debris might reach the ground.

## Results

| Starting altitude | Initial altitude loss | Time to 120 km | Relative to 400 km |
| ---: | ---: | ---: | ---: |
| 300 km | 1,878 m/day | 21.7 days | 0.116× |
| 350 km | 689 m/day | 67.9 days | 0.363× |
| 400 km | 277 m/day | 187.1 days | 1.00× |
| 450 km | 117 m/day | 474.1 days | 2.53× |
| 500 km | 51.9 m/day | 1,135 days | 6.07× |

**The same 50 km increase has different effects at different altitudes.** Moving the starting point from 350 to 400 km adds 119 days. Moving it from 400 to 450 km adds 287 days. In the thinner air above 400 km, the satellite loses altitude more slowly.

**Decay accelerates as the satellite descends.** At a constant 276.8 m/day, the 280 km descent would take about 1,012 days. The modeled rate reaches 1,878 m/day at 300 km. By then, 88.4% of the modeled lifetime has elapsed even though the satellite has descended only 36% of the distance.

**Area and density have matching effects.** Doubling the area-to-mass ratio from 0.010 to 0.020 m²/kg, or doubling density at every altitude, cuts the 400 km lifetime to 93.5 days. Halving either increases it to 374.1 days. The [decay equation](MODEL.md) makes the loss rate proportional to the product of density, drag coefficient and area divided by mass. A constant factor multiplying that rate divides the time spent in every layer by the same factor. The matching results check the implementation. They also show why lifetime alone cannot distinguish a larger projected area from denser air.

## How to interpret these estimates

The runs are deterministic simulations. The two density extremes illustrate sensitivity and carry no assigned probability. A real satellite can change orientation, encounter time-varying density or use thrust. The circular-orbit assumption becomes less reliable as the descent accelerates. Long lifetime estimates are especially sensitive to assuming the same atmosphere over many years. See [the model notes](MODEL.md) for details and sources.

## Reproduce the study

Run these commands in the project folder with Node.js 18.3 or newer. No packages are required.

```sh
node experiment.js
node experiment.js --study
node experiment.js --altitude 450 --mass 100 --area 1.5 --cd 2.2 --density 1 --csv run.csv
node experiment.js --help
```

The first command prints the reference case. The second regenerates [all 46 cases](experiments/sensitivity.csv), the [reference trajectory](experiments/baseline.csv) and the [vector figure](experiments/lifetime.svg). The third runs a custom case and writes a new CSV. It should report about 316 days, or two thirds of the 450 km result above. Choose an unused filename for each custom run.

Trajectory rows are spaced by altitude. Use `elapsed_days` for the horizontal axis of a time plot. The `altitude_loss_m_day` column gives the instantaneous magnitude of the loss, and `orbits` counts elapsed revolutions including fractions. Extra CSV digits support numerical comparisons without implying comparable physical accuracy.
