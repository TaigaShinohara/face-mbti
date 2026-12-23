"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const M = require("../assets/measure.js");
const D = require("../assets/data.js");
const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const html = read("index.html"), css = read("assets/app.css"), app = read("assets/app.js");
const [light, dark] = css.split("@media (prefers-color-scheme: dark)");
const token = (name, src = light) => (src.match(new RegExp("--" + name + ":(#[0-9A-Fa-f]{6})")) || [])[1];

test("16タイプの画像・相性・文言がそろっている", () => {
  assert.equal(D.ORDER.length, 16);
  assert.equal(new Set(D.ORDER.map((c) => D.TYPES[c].name)).size, 16);
  for (const code of D.ORDER) {
    const t = D.TYPES[code];
    assert.ok(fs.existsSync(path.join(root, "assets/type-" + code.toLowerCase() + ".jpg")), code);
    assert.ok(D.GROUPS[t.group], code);
    for (const m of t.match) assert.ok(D.TYPES[m], code + "→" + m);
    for (const k of ["catch", "desc", "strong", "weak", "love", "work"]) assert.ok(t[k], code + "." + k);
    for (const l of code) assert.ok(D.SHOTS[l], l);
  }
});

test("測っていない表情・目線・顔立ちを、解説とお題で語らない", () => {
  const text = D.ORDER.map((c) => D.TYPES[c].catch + D.TYPES[c].desc).join("") + Object.values(D.SHOTS).join("");
  assert.doesNotMatch(text, /表情|目線|目力|口角|瞳|微笑|写真/);
});

test("文字と背景のコントラストが4.5以上", () => {
  const ok = (a, b, what) => assert.ok(M.contrastRatio(a, b) >= 4.5, what + " " + M.contrastRatio(a, b).toFixed(2));
  const ink = token("paper-ink"), paper = token("paper");
  for (const code of D.ORDER) {
    const c = D.TYPES[code].color;
    ok(c, M.textOn(c, ink), code);
    ok(M.inkOn(c, paper), paper, code + " 紙の上");
  }
  ok("#FFFFFF", token("coral-btn"), "主ボタン");
  ok(ink, token("yellow"), "ミッション");
  for (const [src, name] of [[light, "明"], [dark, "暗"]]) {
    for (const bg of ["bg", "card2"]) ok(token("ink", src), token(bg, src), name + " ink/" + bg);
    for (const bg of ["bg"]) ok(token("ink2", src), token(bg, src), name + " ink2/" + bg);
  }
});

test("切り抜いた動物が16体とも埋め込まれている", () => {
  const animals = read("assets/animals.js");
  for (const code of D.ORDER) assert.match(animals, new RegExp(code + ': "data:image/webp;base64,[A-Za-z0-9+/=]{4000,}"'), code);
});

test("画面のCSS変数がすべて定義されている", () => {
  const defined = new Set([...css.matchAll(/(--[\w-]+):/g)].map((m) => m[1]).concat("--type-ink"));
  for (const [, name] of (css + app).matchAll(/(?:var\(|css\(")(--[\w-]+)/g)) assert.ok(defined.has(name), name);
});

test("app.js が参照する部品が index.html にある", () => {
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "idの重複");
  for (const [, id] of app.matchAll(/(?:\$|show)\("(\w+)"/g)) assert.ok(ids.includes(id), id);
  for (const [, f] of html.matchAll(/(?:src|href)="(assets\/[^"]+)"/g)) assert.ok(fs.existsSync(path.join(root, f)), f);
});

test("写真を外へ送る手段がない", () => {
  assert.match(html, /connect-src 'none'/);
  for (const f of ["measure.js", "data.js", "app.js"]) assert.doesNotMatch(read("assets/" + f), /fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
});
