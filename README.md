# OrbitLab

[Explore the 3D website](https://lostden.github.io/orbitlab/) · [Open the simulator](https://lostden.github.io/orbitlab/#simulator) · [Read the research report](docs/orbitlab-report.pdf)

**How long can a satellite stay in low Earth orbit without thrust?** OrbitLab models the slow loss of orbital energy due to atmospheric drag. Scroll from 400 km through atmospheric entry, use **Play descent** to follow the entire flight, or [jump to the breakup](https://lostden.github.io/orbitlab/#reentry). Scroll back up to inspect how the components separate.

## Run an experiment

1. Choose **Small satellite** and pin the reference curve. The initial altitude is 400 km, mass is 100 kg, projected area is 1 m² and drag coefficient is 2.2.
2. Double the projected area. The estimated lifetime drops from 187.1 days to 93.5 days. Try doubling the density instead.
3. Open [Experiments](https://lostden.github.io/orbitlab/#experiments) and choose the variable to investigate. Click a point or a row to compare it against the baseline. **Open in simulator** carries that configuration into the flight view.

In **Simulator**, select a reading beneath the spacecraft to change the chart. Click the curve or scrub the timeline to inspect the spacecraft at that time. The altitude scale, spacecraft and readings use the same sample. On smaller screens **Inputs** opens the editor. On **Experiments**, use **Edit baseline** to change the reference run.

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
node --test
node experiment.js
node experiment.js --study
node verify.js --csv
```

The last two commands regenerate the study and verification outputs in `experiments/`. The site includes a snapshot of the study in `docs/study.csv`. Update the snapshot and report if you change the model.

To rebuild the [PDF report](docs/orbitlab-report.pdf) from the CSVs, run `python report.py` with Python 3, ReportLab and Times New Roman. The script uses the Windows fonts folder by default. Use `--fonts PATH` for another folder containing `times.ttf`, `timesbd.ttf` and `timesi.ttf`.

## The tracking shot

A single scroll position controls the [camera track and readout](docs/descent.js), the captions and the [3D scene](docs/space.js). From 400 to 120 km the clock interpolates the computed reference samples. The scroll distance is deliberately nonlinear in time. At 120 km the clock switches to “Illustration” and the orbital model stops.

The second half is a possible reentry, based on [ESA observations of recovered debris](https://reentry.esoc.esa.int/home/recovereddebris). Weak attachments such as solar array hinges can fail near 100 km. The central structure often breaks up near 75–80 km. In this particular illustration the last pieces burn away. Real hardware can survive. The animation does not compute temperatures, loads, fragmentation thresholds or impact points.

The [spacecraft](docs/satellite.js) has six detachable panels and five other assemblies. Each has a local pivot, a separation interval and a spin axis. [Plasma wakes](docs/plasma.js) attach to their world positions. Tests check reversibility, finite transforms, attachment and the boundary between the simulation and the illustration.

## Visuals

The procedural [satellite](docs/satellite.js) and [Earth renderer](docs/space.js) use [Three.js](docs/assets/Three-LICENSE.txt). NASA Earth Observatory and NASA GIBS imagery from different dates provides the surface, city lights and clouds. See the [image credits](docs/maps/credits.txt), [Inter font license](docs/assets/Inter-LICENSE.txt) and [Newsreader license](docs/assets/Newsreader-LICENSE.txt). If WebGL is unavailable, the site uses a generated Earth illustration and a vector spacecraft while the numerical controls remain available.

The [OrbitLab symbol](docs/mark.svg) uses two cuts inspired by the steepening altitude curve in the reference run. The [lettering](docs/assets/wordmark.svg) is drawn as SVG paths. The [Logo Design skill](https://github.com/kaankiziltug/logo-design-skill) informed the shape and legibility tests.

### Design references

- [Production Type’s Newsreader](https://github.com/productiontype/Newsreader) supplies the locally hosted variable typeface for story and research headings, distributed through [Fontsource](https://github.com/fontsource/fontsource).
- [Drei’s ScrollControls](https://github.com/pmndrs/drei/blob/master/src/web/ScrollControls.tsx) inspired the time-based smoothing and speed limit for fast scrolls. The implementation here uses native browser scrolling and a short interpolator.
- [NASA Open MCT](https://github.com/nasa/openmct) informed the shared time reference for the altitude and elapsed-time displays. All values on this site come from the educational model or the labelled animation.

The last two projects are design references. The page loads neither library and makes no requests to external services during the animation.

### Interactive figures

The [lab](docs/app.js) uses the existing model and [local SVG renderer](docs/plots.js). Only the current chart is drawn. The playback marker moves without rebuilding the curve. The experiment diagram, numeric comparison and table all refer to the same selected row. The altitude scale in the flight view spans 120 km to the chosen initial altitude. Drag controls use a linear or logarithmic scale, with a numeric field for precise adjustments.

[Interface Design](https://github.com/Dammyjay93/interface-design) informed the layout and controls. The [D3 Data Visualization skill](https://github.com/openai/plugins/tree/main/plugins/build-web-data-visualization/skills/d3-data-visualization) informed the annotations, responsive chart measurements and linked table selection. The site uses its own SVG code and has no D3 runtime dependency.
