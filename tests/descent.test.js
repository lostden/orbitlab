"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { simulate } = require("../docs/model.js");
const { sample, follow } = require("../docs/descent.js");
const baseline = simulate({altitudeKm:400,massKg:100,areaM2:1,cd:2.2,densityScale:1});

test("the flight reads model time down to 120 km and never extrapolates past it", () => {
  const marks = [400, 350, 200, 120];
  for (const [p,h] of marks.entries()) {
    const state = sample(p, baseline);
    assert.equal(state.h, h);
    assert.equal(state.days, baseline.points.find(pt => pt.altitudeKm === h).days);
  }
  let last = sample(0, baseline);
  for (let i=1; i<=600; i++) {
    const frame = sample(i/100, baseline);
    assert.ok(frame.h < last.h);
    if (i<=300) {
      assert.ok(frame.days >= last.days);
      assert.equal(frame.burn, 0);
      assert.equal(frame.heat, 0);
    } else {
      assert.equal(frame.days, null);
      assert.ok(frame.burn > last.burn);
    }
    last = frame;
  }
  assert.equal(last.burn, 1);
  assert.equal(last.heat, 0);
});

test("a scroll jump traverses the breakup in either direction without overshoot", () => {
  for (const fps of [12, 30, 60, 120]) {
    let p = 0;
    for (const target of [6,0]) {
      let warm = false;
      for (let j=0;j<fps*4 && p!==target;j++) {
        const next = follow(p, target, 1/fps);
        assert.ok(next>=0 && next<=6);
        assert.ok(Math.abs(next-target) < Math.abs(p-target));
        p = next;
        warm ||= sample(p, baseline).heat > .95;
      }
      assert.equal(p,target);
      assert.ok(warm);
    }
  }
});
