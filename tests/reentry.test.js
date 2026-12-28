"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const THREE = require("../docs/three.min.js");

// Skip texture painting only. All meshes, materials and world transforms are real.
function spacecraft() {
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const ctx = {
    createLinearGradient: gradient, createRadialGradient: gradient,
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
    beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop,
    stroke: noop, fill: noop, fillRect: noop, fillText: noop
  };
  const document = { createElement: () => ({ getContext: () => ctx }) };
  const window = {};
  runInNewContext(readFileSync(require.resolve("../docs/satellite.js"), "utf8"), { window, document });
  const craft = window.makeSatellite(THREE);
  craft.scale.setScalar(0.07);
  craft.rotation.set(0.21, -0.46, 0.32, "ZXY");
  craft.position.set(0.23, -0.1, 0);
  return craft;
}

function frame(craft, progress) {
  const wakes = craft.userData.reentry(progress, Math.sin(Math.PI * progress), 3.5);
  craft.updateMatrixWorld(true);
  const meshes = [];
  craft.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const m = mesh.material;
    meshes.push([mesh.id, ...mesh.matrixWorld.elements, ...m.color.toArray(),
      ...m.emissive.toArray(), m.emissiveIntensity, m.opacity]);
  });
  // Copy numeric fields because the renderer can reuse wake objects next frame.
  return { meshes, wakes: Array.from(wakes, w => [w.x, w.y, w.z, w.r, w.heat]) };
}

test("scrubbing backwards reconstructs the same debris, then the intact spacecraft", () => {
  const craft = spacecraft();
  const intact = frame(craft, 0);
  assert.ok(intact.meshes.length > 0);
  assert.equal(intact.wakes.length, 0);
  const wings = frame(craft, 0.45);
  const bus = frame(craft, 0.65);
  assert.ok(wings.wakes.length && bus.wakes.length);
  assert.deepEqual(frame(craft, 1), { meshes: [], wakes: [] });
  assert.deepEqual(frame(craft, 0.65), bus);
  assert.deepEqual(frame(craft, 0.45), wings);
  assert.deepEqual(frame(craft, 0), intact);
});

test("transforms stay finite and wakes follow their fragments in world space", () => {
  const craft = spacecraft();
  for (let i = 0; i <= 100; i++) {
    const { meshes, wakes } = frame(craft, i / 100);
    for (const row of [...meshes, ...wakes]) assert.ok(row.every(Number.isFinite), "step " + i);
    for (const [x, y, z, r, heat] of wakes) {
      assert.ok(r > 0 && heat >= 0 && heat <= 1, "step " + i);
      const wake = new THREE.Vector3(x, y, z);
      const pivot = new THREE.Vector3();
      assert.ok(craft.children.some(part =>
        part.visible && part.getWorldPosition(pivot).distanceTo(wake) < 1e-9), "unattached wake at step " + i);
    }
  }
});
