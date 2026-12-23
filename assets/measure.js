/* 写真の測定と4軸の判定。DOMに触らない純粋な計算だけを置く（ブラウザとNodeのテストで共用）。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FaceMeasure = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SIZE = 72;

  /* 各測定値の「真ん中」と効き。真ん中より上なら plus 側の文字に寄る。
     1つの測定値は1つの軸だけを動かす。お題の撮り方と判定をずらさないための決まり。
     真ん中の値は暫定（実際の顔写真での分布は未確認）。調整はこの表だけで行う。 */
  var FACTORS = {
    brightness: { axis: "ei", center: 0.52, gain: 1.2, span: 0.52, up: "明るい写真", down: "暗めの写真" },
    saturation: { axis: "ei", center: 0.34, gain: 0.5, span: 0.34, up: "鮮やかな色", down: "落ち着いた色" },
    detail: { axis: "sn", center: 0.17, gain: 3.0, span: 0.17, up: "細かい柄や物", down: "すっきりした画面" },
    contrast: { axis: "tf", center: 0.38, gain: 0.8, span: 0.38, up: "くっきりした明暗", down: "やわらかい明暗" },
    coolness: { axis: "tf", center: -0.07, gain: 2.5, span: 0.2, up: "青白い光", down: "あたたかい光" },
    symmetry: { axis: "jp", center: -0.32, gain: 0.9, span: 0.32, up: "左右がそろった構図", down: "左右に動きのある構図" }
  };
  var AXES = { ei: ["E", "I"], sn: ["S", "N"], tf: ["T", "F"], jp: ["J", "P"] };
  var AXIS_ORDER = ["ei", "sn", "tf", "jp"];
  var CLOSE_MARGIN = 0.04; /* 真ん中からこの範囲は「僅差」と伝える */

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* RGBA（SIZE×SIZE）から6つの値を取る。明暗・細かさ・左右差は平均や明暗の幅で割り、
     露出が少し変わっただけでは動かないようにする。 */
  function measure(d) {
    var S = SIZE, n = S * S, lum = new Float64Array(n);
    var r = 0, g = 0, b = 0, sat = 0, i;
    for (i = 0; i < n; i++) {
      var R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2];
      r += R; g += G; b += B;
      lum[i] = 0.2126 * R + 0.7152 * G + 0.0722 * B;
      var mx = Math.max(R, G, B);
      sat += mx ? (mx - Math.min(R, G, B)) / mx : 0;
    }
    var mean = (0.2126 * r + 0.7152 * g + 0.0722 * b) / n, variance = 0, edge = 0, edges = 0, x, y;
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      i = y * S + x;
      variance += (lum[i] - mean) * (lum[i] - mean);
      if (x < S - 1) { edge += Math.abs(lum[i] - lum[i + 1]); edges++; }
      if (y < S - 1) { edge += Math.abs(lum[i] - lum[i + S]); edges++; }
    }
    var spread = Math.sqrt(variance / n), diff = 0, count = 0;
    for (y = 8; y < S - 8; y++) for (x = 14; x < S / 2; x++) {
      diff += Math.abs(lum[y * S + x] - lum[y * S + S - 1 - x]); count++;
    }
    return {
      brightness: mean / 255,
      saturation: sat / n,
      contrast: mean ? spread / mean : 0,
      detail: spread ? edge / edges / spread : 0,
      coolness: r + g + b ? (b - r) / (r + g + b) : 0,
      symmetry: spread ? -(diff / count) / spread : 0
    };
  }

  /* 測れない写真を先に止める。顔があるかどうかまでは見分けない。 */
  function problem(m) {
    if (m.brightness < 0.06) return "dark";
    if (m.brightness > 0.96) return "bright";
    if (m.contrast < 0.04) return "flat";
    return null;
  }

  function judge(m) {
    var axes = {}, code = "", runnerUp = null;
    AXIS_ORDER.forEach(function (axis) {
      var score = 0.5, parts = [];
      Object.keys(FACTORS).forEach(function (key) {
        var f = FACTORS[key];
        if (f.axis !== axis) return;
        var push = (m[key] - f.center) * f.gain;
        score += push; parts.push({ push: push, up: f.up, down: f.down });
      });
      score = clamp(score, 0.02, 0.98);
      var plus = score >= 0.5;
      parts.sort(function (a, b) { return plus ? b.push - a.push : a.push - b.push; });
      axes[axis] = {
        score: score, letter: AXES[axis][plus ? 0 : 1],
        percent: Math.round(Math.max(score, 1 - score) * 100),
        reason: plus ? parts[0].up : parts[0].down,
        close: Math.abs(score - 0.5) < CLOSE_MARGIN
      };
      code += axes[axis].letter;
    });
    AXIS_ORDER.forEach(function (axis, i) {
      var a = axes[axis], gap = Math.abs(a.score - 0.5);
      if (!a.close || (runnerUp && runnerUp.gap <= gap)) return;
      var other = AXES[axis][a.letter === AXES[axis][0] ? 1 : 0];
      runnerUp = { gap: gap, code: code.slice(0, i) + other + code.slice(i + 1) };
    });
    return { code: code, axes: axes, runnerUp: runnerUp && runnerUp.code };
  }

  /* 表示用。どの値も50が判定の真ん中になる。 */
  function display(m) {
    var out = {};
    Object.keys(FACTORS).forEach(function (key) {
      var f = FACTORS[key];
      out[key] = Math.round(clamp(50 + (m[key] - f.center) / f.span * 50, 0, 100));
    });
    return out;
  }

  function analyze(rgba) {
    var m = measure(rgba), p = problem(m);
    if (p) return { ok: false, problem: p };
    var j = judge(m);
    return { ok: true, code: j.code, axes: j.axes, runnerUp: j.runnerUp, values: display(m) };
  }

  /* 色の読みやすさ（WCAGのコントラスト比） */
  function luminance(hex) {
    var c = [1, 3, 5].map(function (i) {
      var v = parseInt(hex.substr(i, 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrastRatio(a, b) {
    var x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function textOn(bg, dark) {
    return contrastRatio(bg, "#FFFFFF") >= contrastRatio(bg, dark) ? "#FFFFFF" : dark;
  }
  /* 紙の上に文字として置けるところまで、同じ色味のまま暗くする */
  function inkOn(hex, paper) {
    var k = 1, out = hex;
    while (contrastRatio(out, paper) < 4.5 && k > 0) {
      k -= 0.02;
      out = "#" + [1, 3, 5].map(function (i) {
        return ("0" + Math.round(parseInt(hex.substr(i, 2), 16) * k).toString(16)).slice(-2);
      }).join("").toUpperCase();
    }
    return out;
  }

  return {
    SIZE: SIZE, FACTORS: FACTORS, AXES: AXES, AXIS_ORDER: AXIS_ORDER, CLOSE_MARGIN: CLOSE_MARGIN,
    measure: measure, problem: problem, judge: judge, display: display, analyze: analyze,
    contrastRatio: contrastRatio, textOn: textOn, inkOn: inkOn
  };
});
