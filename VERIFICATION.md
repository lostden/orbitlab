# How much does the circular-orbit approximation change the result?

For the 400 km example, the satellite reached 120 km **14.43 minutes later** when we integrated its position and velocity directly. The shift was 0.00536% of the circular model’s 187.07-day lifetime. The two models gave quite different descent rates at the end.

Run this check locally in the project folder with Node.js. It uses one CPU process and no external packages or network calls.

```sh
node verify.js
```

Run `node verify.js --csv` to regenerate [the full numerical results](experiments/verification.csv).

## A controlled comparison

The satellite starts at circular speed with zero radial velocity. Each run uses a 100 kg mass, 1 m² projected area, drag coefficient 2.2 and the nominal density profile. Both models use the same spherical Earth and stationary atmosphere described in [the model notes](MODEL.md).

| Start (km) | Circular model (days) | Direct RK4 (days) | Extra time (min) | Difference (%) |
| ---: | ---: | ---: | ---: | ---: |
| 250 | 5.605413 | 5.615436 | 14.433 | 0.17881 |
| 300 | 21.668106 | 21.678129 | 14.434 | 0.04626 |
| 400 | 187.074915 | 187.084938 | 14.434 | 0.00536 |

The percentage uses the circular lifetime as its denominator. Extra digits make numerical comparisons reproducible. These checks cannot establish real-world prediction accuracy because both calculations share the same density assumptions.

## Two ways of tracking altitude

The simulator treats the shrinking orbit as a succession of circles. [The verification program](verify.js) instead tracks the two components of position **r** and velocity **v** in the orbital plane. With distance *r* = ‖**r**‖ and altitude *h* = *r* − *R*, its equations in SI units are

$$
\frac{d\mathbf r}{dt}=\mathbf v,\qquad
\frac{d\mathbf v}{dt}=-\frac{\mu}{r^3}\mathbf r
-\frac{C_D A}{2m}\rho(h)\lVert\mathbf v\rVert\mathbf v.
$$

The program advances these equations with fourth-order Runge–Kutta (RK4). It brackets the first crossing of 120 km and repeats the final step with shorter trial durations until the crossing bracket is narrower than a microsecond. Trial stages below 120 km use the density at the table boundary.

Drag removes orbital energy even while the satellite is still above the altitude of the circular orbit with that energy. In the 400 km run, when the actual altitude equals 120 km, the equivalent circular altitude computed from the instantaneous energy is only 112.51 km. This value comes from *a* − *R*, where *a* = (2/*r* − ‖**v**‖²/μ)⁻¹. The calculation stops at a physical altitude of 120 km.

At that crossing the direct model gives a downward speed of **13.43 m/s**. The circular model gives an altitude loss rate of **24.84 m/s** at the same height. All three runs share a similar final descent, which helps explain the similar time differences. A short final phase has little influence on total lifetime for a long-lived orbit.

## Step size and control checks

| Start (km) | Change from 5 s to 2.5 s steps | Change from 2.5 s to 1.25 s steps |
| ---: | ---: | ---: |
| 250 | 0.158 s | 0.011 s |
| 300 | 0.411 s | 0.024 s |
| 400 | 4.914 s | 0.204 s |

Each entry is the absolute change in the time of crossing. The lifetime table uses the 1.25 s run. The final refinement shifts the crossing by at most 0.204 s, much less than the roughly 866 s gap between the models. This convergence check does not bound all sources of error.

With drag switched off for 188 days at 400 km, the 1.25 s integrator changed the semimajor axis by about −0.000019 m on the test machine. A circular orbit in this gravity field should conserve its energy. The script exits with an error if this drift exceeds 1 cm, the last step refinement changes a crossing by 1 s or more, or the models differ by 1% or more in these three cases. These are regression checks specific to this experiment.
