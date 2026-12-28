#!/usr/bin/env node
'use strict';

// Run with Node.js 18.3 or newer. The browser and CLI share one physics model.
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { simulate } = require('./docs/model.js');

const baseline = { altitudeKm: 400, massKg: 100, areaM2: 1, cd: 2.2, densityScale: 1 };
const parameters = {
  altitude: 'altitudeKm', mass: 'massKg', area: 'areaM2', cd: 'cd', density: 'densityScale'
};

const usage = `Usage: node experiment.js [options]
  --altitude KM     Initial circular altitude (default 400)
  --mass KG         Satellite mass (default 100)
  --area M2         Projected area (default 1)
  --cd VALUE        Drag coefficient (default 2.2)
  --density FACTOR  Multiply the entire density profile (default 1)
  --csv PATH        Save a new trajectory CSV
  --study           Regenerate the bundled study with its fixed inputs
  --help            Show this message`;

// The trajectory uses the solver's altitude grid, so time spacing varies.
function trajectory(points) {
  const columns = ['elapsed_days', 'altitude_km', 'speed_km_s', 'period_min',
    'density_kg_m3', 'altitude_loss_m_day', 'orbits'];
  const rows = points.map(p => [p.days, p.altitudeKm, p.speedKmS, p.periodMin,
    p.densityKgM3, p.lossMDay, p.orbits]);
  return csv(columns, rows);
}

function csv(columns, rows) {
  // All fields are numbers or constant identifiers without commas.
  const format = x => typeof x === 'number' ? Number(x.toPrecision(13)) : x;
  return [columns.join(','), ...rows.map(row => row.map(format).join(','))].join('\n') + '\n';
}

function study() {
  const reference = simulate(baseline);
  const runs = [];
  function record(variable, value) {
    const input = { ...baseline, [variable]: value };
    const result = simulate(input);
    runs.push({
      change: value === baseline[variable] ? 'reference' : variable,
      ...input, days: result.lifetimeDays, ratio: result.lifetimeDays / reference.lifetimeDays,
      orbits: result.orbits, loss: result.points[0].lossMDay
    });
  }

  for (let km = 250; km <= 600; km += 10) record('altitudeKm', km);
  for (const variable of ['areaM2', 'densityScale']) {
    for (const factor of [0.5, 0.75, 1.25, 1.5, 2]) record(variable, baseline[variable] * factor);
  }

  const columns = ['changed_input', 'altitude_km', 'mass_kg', 'area_m2', 'cd', 'density_scale',
    'area_mass_m2_kg', 'lifetime_days', 'relative_lifetime', 'orbits', 'initial_loss_m_day'];
  const rows = runs.map(r => [r.change, r.altitudeKm, r.massKg, r.areaM2, r.cd,
    r.densityScale, r.areaM2 / r.massKg, r.days, r.ratio, r.orbits, r.loss]);
  const dir = path.join(__dirname, 'experiments');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'sensitivity.csv'), csv(columns, rows));
  fs.writeFileSync(path.join(dir, 'baseline.csv'), trajectory(reference.points));
  fs.writeFileSync(path.join(dir, 'lifetime.svg'), figure(runs));
  console.log(`Saved ${runs.length} cases, the baseline trajectory and the figure in ${dir}`);
}

// Standalone vector figure. Each plotted value comes from the sweep above.
function figure(runs) {
  const altitude = runs.filter(r => r.change === 'altitudeKm' || r.change === 'reference');
  const ref = altitude.find(r => r.change === 'reference');
  const navy = '#112d42', teal = '#00766d', ochre = '#b7601e', muted = '#405c71';
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1260 664" width="1260" height="664" role="img" aria-labelledby="title desc">',
    '<title id="title">Time for a satellite to descend to 120 km</title>',
    `<desc id="desc">Lifetime rises from ${altitude[0].days.toPrecision(3)} days at 250 km to ${altitude.at(-1).days.toFixed(0)} days at 600 km. At 400 km, doubling area or density halves the lifetime.</desc>`,
    '<rect width="1260" height="664" fill="#ffffff"/>',
    '<g font-family="Arial, sans-serif">'
  ];
  function label(x, y, text, size = 18, color = muted, anchor = 'start', weight = 400) {
    svg.push(`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-weight="${weight}">${text}</text>`);
  }
  function line(x1, y1, x2, y2, color = '#d3dfe5') {
    svg.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}"/>`);
  }
  label(44, 56, 'Time for a satellite to descend to 120 km', 34, navy, 'start', 700);
  label(44, 91, 'Reference orbit at 400 km   ·   Mass 100 kg   ·   Area 1 m²   ·   Drag coefficient 2.2   ·   Density multiplier 1×', 20);
  line(44, 115, 1216, 115);
  line(637, 143, 637, 580);
  label(44, 162, 'A. Starting altitude', 24, navy, 'start', 700);
  label(44, 194, 'Lifetime in days (logarithmic scale)');
  label(674, 162, 'B. Area and density at 400 km', 24, navy, 'start', 700);
  label(674, 194, `Lifetime relative to the reference of ${ref.days.toFixed(1)} days`);

  const x = km => 120 + (km - 250) * 1.34;
  const y = days => 512 - 72 * Math.log10(days);
  for (const days of [1, 10, 100, 1000, 10000]) {
    line(x(250), y(days), x(600), y(days));
    label(x(250) - 16, y(days) + 6, days.toLocaleString('en-US'), 17, muted, 'end');
  }
  for (let km = 250; km <= 600; km += 50) {
    line(x(km), 512, x(km), 519, muted);
    label(x(km), 541, km, 17, muted, 'middle');
  }
  label(355, 578, 'Starting altitude (km)', 19, navy, 'middle');
  const coords = altitude.map(r => `${x(r.altitudeKm).toFixed(2)},${y(r.days).toFixed(2)}`);
  svg.push(`<polyline points="${coords.join(' ')}" fill="none" stroke="${teal}" stroke-width="4" stroke-linejoin="round"/>`);
  for (const r of altitude.filter(r => r.altitudeKm % 50 === 0)) {
    const cx = x(r.altitudeKm), cy = y(r.days);
    const isRef = r === ref;
    svg.push(`<circle cx="${cx}" cy="${cy}" r="${isRef ? 8 : 5}" fill="${isRef ? navy : teal}" stroke="#fff" stroke-width="2"/>`);
    if (r.altitudeKm === 250 || r.altitudeKm === 600 || isRef) {
      const last = r.altitudeKm === 600;
      const days = r.days.toLocaleString('en-US', { maximumFractionDigits: last ? 0 : 1 });
      const offsetY = isRef ? 42 : last ? 43 : 27;
      label(cx + (last ? 0 : 15), cy + offsetY, `${days} d`, 18, navy, last ? 'end' : 'start', 700);
    }
  }

  const barStart = 842, unit = 156;
  for (const ratio of [0, 0.5, 1, 1.5, 2]) {
    const pos = barStart + unit * ratio;
    line(pos, 224, pos, 512);
    label(pos, 541, `${ratio}×`, 17, muted, 'middle');
  }
  label(barStart + unit, 578, 'Lifetime / reference lifetime', 19, navy, 'middle');
  function bar(row, cy, name, color) {
    const width = unit * row.ratio;
    label(barStart - 17, cy + 6, name, 18, navy, 'end');
    svg.push(`<rect x="${barStart}" y="${cy - 16}" width="${width}" height="32" fill="${color}"/>`);
    label(barStart + width + 10, cy + 6, `${Number(row.ratio.toFixed(2))}×`, 18, navy, 'start', 700);
  }
  const get = (field, value) => runs.find(r => r.change === field && r[field] === value);
  bar(get('areaM2', 0.5), 250, 'Area 0.5 m²', teal);
  bar(get('densityScale', 0.5), 296, 'Density 0.5×', ochre);
  bar(ref, 368, 'Reference', navy);
  bar(get('areaM2', 2), 440, 'Area 2 m²', teal);
  bar(get('densityScale', 2), 486, 'Density 2×', ochre);
  line(44, 606, 1216, 606);
  label(44, 641, 'Each run changes one input. The model assumes a circular orbit, a fixed atmosphere and no thrust.', 18);
  return [...svg, '</g>', '</svg>', ''].join('\n');
}

function main() {
  const options = { help: { type: 'boolean' }, study: { type: 'boolean' }, csv: { type: 'string' } };
  for (const name of Object.keys(parameters)) options[name] = { type: 'string' };
  const { values } = parseArgs({ options });
  if (values.help) return console.log(usage);
  if (values.study) {
    if (Object.keys(values).length > 1) throw Error('Use --study alone, or omit it to run a custom case.');
    return study();
  }

  const input = { ...baseline };
  for (const [flag, name] of Object.entries(parameters)) {
    if (values[flag] !== undefined) input[name] = Number(values[flag]);
  }
  const result = simulate(input);
  const start = result.points[0];
  const format = x => Number(x.toPrecision(5));
  console.log([
    `Starting orbit    ${input.altitudeKm} km, ${input.massKg} kg, ${input.areaM2} m^2`,
    `Drag inputs       Cd ${input.cd}, density multiplier ${input.densityScale}`,
    `Ballistic coeff.  ${format(result.ballisticCoefficient)} kg/m^2`,
    `Initial loss      ${format(start.lossMDay)} m/day`,
    `Time to 120 km    ${format(result.lifetimeDays)} days`,
    `Orbits elapsed    ${format(result.orbits)}`,
    'Circular orbit and fixed atmosphere. This is a model estimate.'
  ].join('\n'));
  if (result.orbits < 10) {
    console.warn('Rapid descent. The slow-decay approximation is unreliable for this case.');
  } else if (result.lifetimeDays > 3652.5) {
    console.warn('Long extrapolation. The same atmospheric profile is assumed throughout.');
  }
  if (values.csv !== undefined) {
    if (path.extname(values.csv).toLowerCase() !== '.csv') throw Error('Choose a filename ending in .csv.');
    fs.writeFileSync(values.csv, trajectory(result.points), { flag: 'wx' });
    console.log(`Saved ${result.points.length} samples to ${values.csv}`);
  }
}

try {
  main();
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'That CSV already exists. Choose a new path.' : error.message);
  process.exitCode = 1;
}
