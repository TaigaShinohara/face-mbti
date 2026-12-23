"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../assets/measure.js");
const D = require("../assets/data.js");
const S = M.SIZE;

/* 撮り方を数値で作る：light=明るさ、busy=背景の細かさ、cast=光の色（+で暖色）、hard=明暗差、shift=左右のずれ */
function photo({ light = 130, busy = 0.4, cast = 15, hard = 45, shift = 0.3, gain = 1 } = {}) {
  const d = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const cx = (x - (S - 1) / 2) / S, cy = (y - (S - 1) / 2) / S;
    const smooth = Math.cos(cy * 6) * Math.cos(cx * 6) * hard * 1.2 + cx * hard * 3 * shift;
    const fine = ((Math.min(x, S - 1 - x) + y) % 2 ? 1 : -1) * hard * busy;
    const v = light + smooth + fine, i = (y * S + x) * 4;
    d[i] = (v + cast) * gain; d[i + 1] = v * gain; d[i + 2] = (v - cast) * gain; d[i + 3] = 255;
  }
  return d;
}
const HOW = {
  E: { light: 170 }, I: { light: 85 },
  S: { busy: 0.6 }, N: { busy: 0.02 },
  T: { cast: -12 }, F: { cast: 28 },
  J: { shift: 0 }, P: { shift: 1 }
};
const HARD = { T: 0.5, F: 0.25 };
function shoot(code) {
  const o = Object.assign({}, ...code.split("").map((l) => HOW[l]));
  o.hard = o.light * HARD[code[2]];
  return M.analyze(photo(o));
}

test("お題どおりに撮ると、16タイプすべてに届く", () => {
  for (const code of D.ORDER) assert.equal(shoot(code).code, code);
});

test("1つの測定値は1つの軸だけを動かす", () => {
  const base = Object.fromEntries(Object.entries(M.FACTORS).map(([k, f]) => [k, f.center]));
  for (const [key, f] of Object.entries(M.FACTORS)) {
    const j = M.judge({ ...base, [key]: f.center + 0.1 });
    for (const axis of M.AXIS_ORDER) {
      if (axis === f.axis) assert.ok(j.axes[axis].score > 0.5, key);
      else assert.ok(Math.abs(j.axes[axis].score - 0.5) < 1e-9, key + " が " + axis + " も動かした");
    }
  }
});

test("露出が2%変わっても、割合はほとんど動かない", () => {
  for (const code of D.ORDER) {
    const o = Object.assign({}, ...code.split("").map((l) => HOW[l]));
    o.hard = o.light * HARD[code[2]];
    const a = M.analyze(photo(o)), b = M.analyze(photo({ ...o, gain: 0.98 }));
    for (const axis of M.AXIS_ORDER) {
      assert.ok(Math.abs(a.axes[axis].score - b.axes[axis].score) < M.CLOSE_MARGIN, code + " " + axis);
    }
  }
});

test("真っ黒・真っ白・無地の写真は診断しない", () => {
  const solid = (v) => new Uint8ClampedArray(S * S * 4).fill(v);
  assert.deepEqual(M.analyze(solid(0)), { ok: false, problem: "dark" });
  assert.deepEqual(M.analyze(solid(255)), { ok: false, problem: "bright" });
  assert.deepEqual(M.analyze(solid(128)), { ok: false, problem: "flat" });
});

test("僅差のときだけ、次点を1文字違いで返す", () => {
  const base = Object.fromEntries(Object.entries(M.FACTORS).map(([k, f]) => [k, f.center + 0.2]));
  assert.equal(M.judge(base).runnerUp, null);
  const near = M.judge({ ...base, symmetry: M.FACTORS.symmetry.center + 0.01 });
  assert.equal(near.code, "ESTJ");
  assert.equal(near.runnerUp, "ESTP");
});

test("表示値は0〜100に収まり、真ん中は50", () => {
  const base = Object.fromEntries(Object.entries(M.FACTORS).map(([k, f]) => [k, f.center]));
  for (const v of Object.values(M.display(base))) assert.equal(v, 50);
  for (const v of Object.values(M.display(Object.fromEntries(Object.keys(base).map((k) => [k, 9]))))) assert.equal(v, 100);
});
