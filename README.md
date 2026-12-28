# OrbitLab

[Explore the 3D website](https://lostden.github.io/orbitlab/) · [Open the simulator](https://lostden.github.io/orbitlab/#simulator) · [Read the research brief](docs/orbitlab-report.pdf)

**How long can a satellite stay in low Earth orbit without thrust?** OrbitLab models the slow loss of orbital energy due to atmospheric drag. Scroll from 400 km down to 120 km, rotate the spacecraft, or switch to the globe to see how the orbit changes.

## Run an experiment

1. Choose **Small satellite** and pin the reference curve. The initial altitude is 400 km, mass is 100 kg, projected area is 1 m² and drag coefficient is 2.2.
2. Double the projected area. The estimated lifetime drops from 187.1 days to 93.5 days. Try doubling the density instead.
3. Open **Experiments** to vary a single input. Load any row into the simulator, scrub the timeline or export a CSV.

![Controlled simulations of the effects of altitude, area and density](experiments/lifetime.svg)

## Physics and numerical checks

The model treats the orbit as a succession of circles. It interpolates the logarithm of density in the U.S. Standard Atmosphere 1976 and uses Simpson’s rule to compute the time required to descend each altitude interval. A separate fourth-order Runge–Kutta calculation tracks position and velocity directly. Both calculations stop at 120 km.

| Resource | Contents |
| --- | --- |
| [Model](MODEL.md) | Derivation, equations, numerical method, assumptions and sources |
| [Study](FINDINGS.md) | Results and interpretation of 46 controlled simulations |
| [Verification](VERIFICATION.md) | Comparison with direct orbital integration and step-size checks |
| [Trajectory](experiments/baseline.csv) · [Study](experiments/sensitivity.csv) · [Checks](experiments/verification.csv) | Raw numerical results |

These are educational estimates. The orbit ring and spacecraft exaggerate size, altitude and motion to illustrate the descent. The satellite marker follows a representative orbit. The model omits variable space weather, rotations of the atmosphere, thrust, fragmentation and impact dynamics. It cannot forecast a real landing or reentry date.

## Local development

The website lives in [docs](docs), which GitHub Pages serves from the main branch. It has no runtime package installation or API keys. Run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` and open [the local page](http://127.0.0.1:8000/). Alternatively, run `node portable.cjs` to produce one offline HTML file with the textures embedded.

Use Node.js 18.3 or newer to reproduce the research. The commands below use only built-in modules.

```sh
node check.cjs
node --test tests/model.test.js
node experiment.js
node experiment.js --study
node verify.js --csv
```

The last two commands regenerate the study and verification outputs in `experiments/`. The site includes a snapshot of the study in `docs/study.csv`. Update the snapshot and report if you change the model.

## Visuals

The procedural [satellite](docs/satellite.js) and [Earth renderer](docs/space.js) use [Three.js](docs/assets/Three-LICENSE.txt). NASA Earth Observatory and NASA GIBS imagery from different dates provides the surface, city lights and clouds. See the [image credits](docs/maps/credits.txt) and [Inter font license](docs/assets/Inter-LICENSE.txt). If WebGL is unavailable, the site uses a generated Earth illustration and a vector spacecraft while the numerical controls remain available.
