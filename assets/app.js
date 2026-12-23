(function () {
  "use strict";

  var M = window.FaceMeasure, D = window.FaceData, TYPES = D.TYPES, SHOTS = D.SHOTS;
  function $(id) { return document.getElementById(id); }
  function show(id, on) { $(id).classList.toggle("hidden", !on); }
  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function make(tag, text, cls) {
    var e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function fill(el, children) { el.textContent = ""; children.forEach(function (c) { el.appendChild(c); }); }
  function paint(el, code) {
    el.style.background = TYPES[code].color;
    el.style.color = M.textOn(TYPES[code].color, css("--paper-ink"));
  }
  function label(code) { return code + "（" + TYPES[code].name + "）"; }
  function faceImage(code) {
    var img = make("img");
    img.src = window.FaceAnimals[code];
    img.alt = "";
    return img;
  }
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  var toastTimer = null;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  /* ---------- 戻る操作 ----------
     ホームから進むたび・小窓を開くたびに1段積む。画面のボタン、Esc、端末の「戻る」は
     どれも同じ段を下りる。 */
  var layers = [], historyOk = true;
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  try { history.replaceState({ depth: 0 }, ""); } catch (e) { historyOk = false; }
  function pushLayer(close) {
    layers.push(close);
    if (historyOk) history.pushState({ depth: layers.length }, "");
  }
  function closeDownTo(depth) {
    var n = layers.length - depth;
    if (n <= 0) return;
    while (layers.length > depth) layers.pop()();
    if (historyOk) history.go(-n);
  }
  function closeTop() { closeDownTo(layers.length - 1); }
  window.addEventListener("popstate", function (e) {
    var depth = (e.state && e.state.depth) || 0;
    if (depth > layers.length) { history.go(layers.length - depth); return; }
    while (layers.length > depth) layers.pop()();
  });

  /* ---------- 画面の切り替え ---------- */
  var stage = "home";
  var STAGES = { home: "stageUpload", camera: "stageCamera", preview: "stagePreview", result: "stageResult" };
  function setStage(next) {
    var leavingHome = stage === "home" && next !== "home";
    if (stage === "camera" && next !== "camera") stopCamera();
    if (stage === "preview" && next !== "preview") cancelRun();
    stage = next;
    Object.keys(STAGES).forEach(function (s) { show(STAGES[s], s === next); });
    if (leavingHome) pushLayer(resetHome);
    syncTheme();
    window.scrollTo(0, 0);
    var heading = $(STAGES[next]).querySelector("[data-heading]");
    if (heading) heading.focus({ preventScroll: true });
  }
  function resetHome() {
    importSeq++; photo = null; share = null; captured = null;
    ["previewImg", "resultPhoto", "cameraShot"].forEach(function (id) { $(id).removeAttribute("src"); });
    setStage("home");
  }
  function goHome() { closeDownTo(0); }
  document.querySelectorAll("[data-home]").forEach(function (b) { b.addEventListener("click", goHome); });

  /* 端末の上端の色を、いま見えている面の色にそろえる */
  function syncTheme() {
    var top = dialogs.length ? dialogs[dialogs.length - 1].el.id : "";
    var color = top === "typeModal" ? TYPES[openCode].color : top ? css("--bg") :
      TYPES[stage === "result" ? photo.reading.code : mission].color;
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.content = color; });
  }

  /* ---------- 小窓（図鑑・しくみ・タイプ詳細） ---------- */
  var dialogs = [], openCode = null;
  function syncDialogs() {
    var top = dialogs.length ? dialogs[dialogs.length - 1].el : null;
    [$("page"), $("gallerySection"), $("howSection"), $("typeModal")].forEach(function (el) {
      el.inert = !!top && el !== top;
    });
    document.documentElement.classList.toggle("locked", !!top);
    syncTheme();
  }
  function openDialog(id) {
    var el = $(id), entry = { el: el, opener: document.activeElement };
    if (dialogs.some(function (d) { return d.el === el; })) return;
    dialogs.push(entry);
    el.classList.remove("hidden");
    syncDialogs();
    el.scrollTop = 0;
    el.querySelector("[data-close]").focus({ preventScroll: true });
    pushLayer(function () {
      dialogs.splice(dialogs.indexOf(entry), 1);
      el.classList.add("hidden");
      syncDialogs();
      if (entry.opener && entry.opener.isConnected) entry.opener.focus({ preventScroll: true });
    });
  }
  document.querySelectorAll("[data-close]").forEach(function (b) { b.addEventListener("click", closeTop); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && dialogs.length) { e.preventDefault(); closeTop(); }
  });
  $("openGalleryBtn").addEventListener("click", function () { openDialog("gallerySection"); });
  $("openHowBtn").addEventListener("click", function () { openDialog("howSection"); refreshAi(); });

  function fillType(prefix, code) {
    var t = TYPES[code];
    paint($(prefix + "Head"), code);
    fill($(prefix + "Face"), [faceImage(code)]);
    $(prefix + "Code").textContent = code;
    $(prefix + "Name").textContent = t.name + "タイプ";
    $(prefix + "Catch").textContent = t.catch;
    $(prefix + "Desc").textContent = t.desc;
    $(prefix + "Tags").textContent = [D.GROUPS[t.group]].concat(t.tags).join("・");
    $(prefix + "Strong").textContent = t.strong;
    $(prefix + "Weak").textContent = t.weak;
    $(prefix + "Love").textContent = t.love;
    $(prefix + "Work").textContent = t.work;
  }
  function openType(code) {
    openCode = code;
    fillType("modal", code);
    openDialog("typeModal");
  }
  D.ORDER.forEach(function (code) {
    var b = make("button", "", "type-cell"), face = make("span", "", "type-face");
    b.type = "button";
    paint(b, code);
    face.appendChild(faceImage(code));
    fill(b, [make("span", code, "cd"), make("span", TYPES[code].name, "nm"), face]);
    b.addEventListener("click", function () { openType(code); });
    $("typeGrid").appendChild(b);
  });

  /* ---------- ミッション ---------- */
  var mission = null;
  function pickMission() {
    var pool = D.ORDER.filter(function (c) { return c !== mission; });
    mission = pool[Math.floor(Math.random() * pool.length)];
    document.querySelectorAll("[data-mission-color]").forEach(function (el) { paint(el, mission); });
    ["mission", "camMission"].forEach(function (p) {
      $(p + "Target").textContent = TYPES[mission].name;
      fill($(p + "Animal"), [faceImage(mission)]);
      fill($(p + "Shots"), mission.split("").map(function (l) { return make("li", SHOTS[l]); }));
    });
  }
  pickMission();
  syncTheme();
  $("missionResetBtn").addEventListener("click", function () {
    pickMission();
    syncTheme();
    $("dropZone").classList.add("swap");
  });

  /* ---------- 写真の取り込み ---------- */
  var photo = null; /* { url, reading } */
  var importSeq = 0;
  var PHOTO_MAX = 1080;

  function squareCanvas(src, w, h, mirror) {
    var side = Math.min(w, h), out = Math.min(side, PHOTO_MAX);
    var c = document.createElement("canvas"); c.width = c.height = out;
    var g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, out, out);
    if (mirror) { g.translate(out, 0); g.scale(-1, 1); }
    g.drawImage(src, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out);
    return c;
  }
  function readPhoto(canvas) {
    var S = M.SIZE, c = document.createElement("canvas"); c.width = c.height = S;
    var g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.drawImage(canvas, 0, 0, S, S);
    return { url: canvas.toDataURL("image/jpeg", 0.92), reading: M.analyze(g.getImageData(0, 0, S, S).data) };
  }
  function importImage(url, done) {
    var seq = ++importSeq, img = new Image();
    img.onload = function () {
      var next = null;
      if (seq === importSeq) {
        try { next = readPhoto(squareCanvas(img, img.naturalWidth, img.naturalHeight)); }
        catch (e) { toast("この画像は読み込めません。別の写真を選んでください"); }
      }
      if (done) done();
      if (next) showPreview(next);
    };
    img.onerror = function () {
      if (done) done();
      if (seq === importSeq) toast("この画像は読み込めません。JPEGかPNGを選んでください");
    };
    img.src = url;
  }
  function loadFile(file) {
    if (!file) return;
    if (file.type && file.type.indexOf("image/") !== 0) { toast("画像ファイルを選んでください"); return; }
    var url = URL.createObjectURL(file);
    importImage(url, function () { URL.revokeObjectURL(url); });
  }
  var PROBLEMS = {
    dark: "暗すぎて測れません。明るい写真を選んでください",
    bright: "白飛びして測れません。別の写真を選んでください",
    flat: "顔や物が写っていないようです。別の写真を選んでください"
  };
  function showPreview(next) {
    cancelRun();
    photo = next;
    $("previewImg").src = photo.url;
    setStage("preview");
    $("statusStep").textContent = photo.reading.ok ? "" : PROBLEMS[photo.reading.problem];
    show("startBtn", photo.reading.ok);
  }

  $("pickBtn").addEventListener("click", function () { $("fileInput").click(); });
  $("changeBtn").addEventListener("click", function () { $("fileInput").click(); });
  $("fallbackFileBtn").addEventListener("click", function () { $("fileInput").click(); });
  $("fallbackCaptureBtn").addEventListener("click", function () { $("cameraFileInput").click(); });
  ["fileInput", "cameraFileInput"].forEach(function (id) {
    $(id).addEventListener("change", function () { loadFile(this.files[0]); this.value = ""; });
  });

  /* 枠の外に落としても、ブラウザが画像を開いてアプリが消えないようにする */
  function canDrop() { return stage === "home" && !dialogs.length; }
  document.addEventListener("dragover", function (e) {
    e.preventDefault();
    $("dropZone").classList.toggle("drag", canDrop());
  });
  document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) $("dropZone").classList.remove("drag"); });
  document.addEventListener("drop", function (e) {
    e.preventDefault();
    $("dropZone").classList.remove("drag");
    if (canDrop() && e.dataTransfer) loadFile(e.dataTransfer.files[0]);
  });
  document.addEventListener("paste", function (e) {
    if (dialogs.length || stage === "camera" || !e.clipboardData) return;
    var item = Array.prototype.filter.call(e.clipboardData.items, function (i) { return i.type.indexOf("image/") === 0; })[0];
    if (item) loadFile(item.getAsFile());
  });

  window.FaceSamples.forEach(function (s) {
    var b = make("button", "", "sample"), img = make("img");
    b.type = "button"; b.setAttribute("aria-label", s.label);
    img.src = s.src; img.alt = "";
    b.appendChild(img);
    b.addEventListener("click", function () { importImage(s.src); });
    $("samples").appendChild(b);
  });

  /* ---------- カメラ ----------
     開き直すたびに番号を進め、古い番号の映像は届いた時点で止める。 */
  var camSeq = 0, stream = null, captured = null, facing = "user", resumeCamera = false;

  function endStream(s) { s.getTracks().forEach(function (t) { t.stop(); }); }
  function stopCamera() {
    camSeq++;
    resumeCamera = false;
    if (stream) { endStream(stream); stream = null; }
    $("cameraVideo").srcObject = null;
    $("shutterBtn").disabled = true;
  }
  function cameraView(mode) { /* loading / live / review / error */
    show("camLoading", mode === "loading");
    show("cameraVideo", mode === "loading" || mode === "live");
    show("camGuide", mode === "live" && mission[3] !== "P");
    show("cameraShot", mode === "review");
    show("camFrame", mode !== "error");
    show("camMission", mode !== "error");
    $("stageCamera").classList.toggle("no-camera", mode === "error");
    show("cameraLiveActions", mode === "loading" || mode === "live");
    show("cameraReviewActions", mode === "review");
    show("cameraError", mode === "error");
    if (mode !== "live") show("flipCameraBtn", false);
    $("shutterBtn").disabled = mode !== "live";
  }
  function cameraFailed(name) {
    stopCamera();
    $("cameraErrorText").textContent =
      name === "NotAllowedError" || name === "SecurityError" ? "ブラウザの設定でカメラを許可すると使えます。" :
      name === "NotFoundError" || name === "OverconstrainedError" ? "使えるカメラが見つかりません。" :
      name === "NotReadableError" || name === "ended" ? "ほかのアプリがカメラを使っているかもしれません。" :
      name === "unsupported" ? "このブラウザではカメラを使えません。" : "もう一度試すか、写真を選んでください。";
    show("cameraRetryBtn", name !== "unsupported");
    cameraView("error");
  }
  function startCamera(previousFacing) {
    if (stage !== "camera") setStage("camera");
    stopCamera();
    captured = null;
    cameraView("loading");
    var seq = camSeq, media = navigator.mediaDevices;
    if (!media || !media.getUserMedia) { cameraFailed("unsupported"); return; }
    /* 切り替えのときは向きを必須にする。希望扱いだと、無い向きでも同じカメラが黙って返る */
    var want = previousFacing ? { exact: facing } : facing;
    media.getUserMedia({ video: { facingMode: want, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false })
      .then(function (s) {
        if (seq !== camSeq) { endStream(s); return; }
        stream = s;
        var track = s.getVideoTracks()[0], v = $("cameraVideo");
        var actual = track.getSettings ? track.getSettings().facingMode : "";
        if (actual === "user" || actual === "environment") facing = actual;
        track.addEventListener("ended", function () { if (seq === camSeq) cameraFailed("ended"); });
        v.classList.toggle("rear", facing === "environment");
        v.onloadedmetadata = function () { if (seq === camSeq) { cameraView("live"); offerFlip(seq); } };
        v.srcObject = s;
        var playing = v.play();
        if (playing) playing.catch(function () {});
      })
      .catch(function (err) {
        if (seq !== camSeq) return;
        var name = (err && err.name) || "";
        if (previousFacing && (name === "OverconstrainedError" || name === "NotFoundError")) {
          toast("切り替えられるカメラがありません");
          facing = previousFacing;
          startCamera();
          return;
        }
        cameraFailed(name);
      });
  }
  function offerFlip(seq) {
    $("flipCameraLabel").textContent = facing === "user" ? "外カメラ" : "内カメラ";
    if (!navigator.mediaDevices.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices().then(function (list) {
      var n = list.filter(function (d) { return d.kind === "videoinput"; }).length;
      if (seq === camSeq && !captured) show("flipCameraBtn", n > 1);
    }).catch(function () {});
  }
  function capture() {
    var v = $("cameraVideo");
    if (!stream || !v.videoWidth) return;
    /* 内カメラは、見えていたとおりの左右で残す */
    captured = readPhoto(squareCanvas(v, v.videoWidth, v.videoHeight, facing === "user"));
    stopCamera();
    $("cameraShot").src = captured.url;
    cameraView("review");
    $("usePhotoBtn").focus({ preventScroll: true });
  }
  $("cameraBtn").addEventListener("click", function () { startCamera(); });
  $("retakeBtn").addEventListener("click", function () { startCamera(); });
  $("cameraRetryBtn").addEventListener("click", function () { startCamera(); });
  $("shutterBtn").addEventListener("click", capture);
  $("flipCameraBtn").addEventListener("click", function () {
    var before = facing;
    facing = before === "user" ? "environment" : "user";
    startCamera(before);
  });
  $("usePhotoBtn").addEventListener("click", function () {
    if (!captured) return;
    showPreview(captured);
    captured = null;
    startRun();
  });
  function pauseCamera() {
    var active = stage === "camera" && !captured && $("cameraError").classList.contains("hidden");
    if (!active) return;
    stopCamera();
    cameraView("loading");
    resumeCamera = true;
  }
  function wakeCamera() { if (resumeCamera && stage === "camera") startCamera(); }
  document.addEventListener("visibilitychange", function () { if (document.hidden) pauseCamera(); else wakeCamera(); });
  window.addEventListener("pagehide", pauseCamera);
  window.addEventListener("pageshow", wakeCamera);

  /* ---------- 測定の演出 ---------- */
  var STEPS = ["明るさ", "色あい", "くっきり感", "左右のバランス"];
  var VALUE_NAMES = {
    brightness: "明るさ", saturation: "鮮やかさ", detail: "細かさ",
    contrast: "明暗の差", coolness: "光の青さ", symmetry: "左右のそろい"
  };
  var runTimer = null, runs = 0;
  function cancelRun() {
    clearInterval(runTimer); runTimer = null;
    $("previewCard").classList.remove("analyzing");
    show("progressWrap", false); show("skipBtn", false);
    show("previewActions", true);
  }
  function finishRun() { if (runTimer) showResult(); }
  function startRun() {
    if (runTimer || !photo || !photo.reading.ok) return;
    var total = calm.matches ? 500 : runs ? 1600 : 3400, started = Date.now(), step = -1;
    runs++;
    $("previewCard").classList.add("analyzing");
    show("previewActions", false); show("progressWrap", true); show("skipBtn", true);
    $("skipBtn").focus({ preventScroll: true });
    function tick() {
      var p = Math.min(1, (Date.now() - started) / total);
      $("progressBar").style.width = Math.round(p * 100) + "%";
      var now = Math.min(STEPS.length - 1, Math.floor(p * STEPS.length));
      if (now !== step) { step = now; $("statusStep").textContent = STEPS[step] + "を測っています"; }
      if (p >= 1) finishRun();
    }
    runTimer = setInterval(tick, 60);
    tick();
  }
  $("startBtn").addEventListener("click", startRun);
  $("skipBtn").addEventListener("click", finishRun);

  /* ---------- 結果 ---------- */
  var AXIS_LABELS = { ei: ["外向 E", "内向 I"], sn: ["感覚 S", "直観 N"], tf: ["思考 T", "感情 F"], jp: ["判断 J", "知覚 P"] };
  function axisRow(axis, a) {
    var plus = a.letter === M.AXES[axis][0], row = make("div", "", "dim");
    var names = make("div", "", "dim-names"), track = make("div", "", plus ? "dim-track" : "dim-track right"), bar = make("div", "", "dim-fill");
    fill(names, [make("span", AXIS_LABELS[axis][0], plus ? "win" : ""), make("span", AXIS_LABELS[axis][1], plus ? "" : "win")]);
    bar.style.width = a.percent + "%";
    track.appendChild(bar);
    fill(row, [names, track, make("div", a.letter + " " + a.percent + "%・" + a.reason, "dim-why")]);
    return row;
  }
  function showResult() {
    var r = photo.reading;
    setStage("result");
    $("resultPhoto").src = photo.url;
    fillType("result", r.code);
    $("stageResult").style.setProperty("--type-ink", M.inkOn(TYPES[r.code].color, css("--paper")));
    $("resultDetails").open = false;
    fill($("dims"), M.AXIS_ORDER.map(function (x) { return axisRow(x, r.axes[x]); }));
    show("runnerUp", !!r.runnerUp);
    if (r.runnerUp) $("runnerUp").textContent = label(r.runnerUp) + "とは僅差です";
    fill($("resultMatch"), TYPES[r.code].match.map(function (code) {
      var b = make("button", label(code));
      b.type = "button"; paint(b, code);
      b.addEventListener("click", function () { openType(code); });
      return b;
    }));
    fill($("faceDataList"), Object.keys(VALUE_NAMES).map(function (key) {
      var li = make("li");
      fill(li, [make("span", VALUE_NAMES[key]), make("b", String(r.values[key]))]);
      return li;
    }));
    showMissionResult(r.code);
    makeShare();
    requestAiComment();
  }
  function showMissionResult(code) {
    var missing = mission.split("").filter(function (l, i) { return code[i] !== l; });
    var hit = !missing.length;
    photo.missionHit = hit;
    $("missionResultTitle").textContent = hit ? "ミッション達成！" : missing.length === 1 ? "あと少し！" : label(mission) + "まで、あと" + missing.length + "つ";
    $("missionResultText").textContent = hit ? label(mission) + "を撮れました。" :
      (missing.length === 1 ? label(mission) + "まで、あと1つ。" : "") + "次は「" + missing.map(function (l) { return SHOTS[l]; }).join("」「") + "」";
    $("confetti").textContent = "";
    if (hit && !calm.matches) {
      var colors = ["--yellow", "--coral", "--teal", "--paper"].map(css);
      for (var i = 0; i < 28; i++) {
        var p = make("i");
        p.style.cssText = "left:" + Math.random() * 100 + "%;background:" + colors[i % colors.length] +
          ";animation-delay:" + Math.random() * 0.5 + "s;animation-duration:" + (1.2 + Math.random() * 0.9) + "s";
        $("confetti").appendChild(p);
      }
    }
  }

  /* ---------- シェア画像 ---------- */
  var share = null; /* { blob, file } */
  var shareSeq = 0;
  var HEAD_FONT = "'Zen Kaku Gothic New', sans-serif", BODY_FONT = "'M PLUS 1p', sans-serif";

  function shape(g, points) {
    g.beginPath();
    points.forEach(function (p) { g.lineTo(p[0], p[1]); });
    g.closePath();
  }
  function write(g, text, x, y, size, weight, family, color) {
    do { g.font = weight + " " + size + "px " + family; size -= 2; } while (g.measureText(text).width > 888 && size > 20);
    g.fillStyle = color; g.fillText(text, x, y);
  }
  /* 書体が届く前に描くと別の字形になる。届かない環境では待ちすぎずに描く */
  function fontsReady(text) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.race([
      Promise.all([document.fonts.load("900 60px " + HEAD_FONT, text), document.fonts.load("700 40px " + BODY_FONT, text)]).catch(function () {}),
      new Promise(function (r) { setTimeout(r, 2000); })
    ]);
  }
  function loadPicture(url) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = url;
    });
  }
  /* 結果画面と同じ構図にする：上にタイプの色と動物、下に紙の面 */
  function drawCard(animal, face, r, hit) {
    var t = TYPES[r.code], c = document.createElement("canvas"); c.width = 1080; c.height = 1920;
    var g = c.getContext("2d"), paper = css("--paper"), ink = css("--paper-ink"), sub = css("--paper-sub");
    var on = M.textOn(t.color, ink), L = 96, R = 984;
    g.fillStyle = t.color; g.fillRect(0, 0, 1080, 1920);
    g.textAlign = "left"; g.textBaseline = "middle";
    write(g, "顔写真MBTI診断", L, 116, 40, 700, BODY_FONT, on);
    write(g, r.code, L - 8, 282, 300, 900, HEAD_FONT, on);
    if (animal) {
      var k = Math.min(900 / animal.width, 720 / animal.height), w = animal.width * k, h = animal.height * k;
      g.drawImage(animal, 540 - w / 2, 760 - h / 2, w, h);
    }
    var nameX = L;
    if (face) {
      var x = 72, y = 960, s = 250, q = 0.3 * s;
      g.save();
      shape(g, [[x + q, y], [x + s - q, y], [x + s, y + q], [x + s, y + s - q], [x + s - q, y + s], [x + q, y + s], [x, y + s - q], [x, y + q]]);
      g.clip(); g.drawImage(face, x, y, s, s); g.restore();
      nameX = 360;
    }
    write(g, t.name + "タイプ", nameX, 1172, 88, 900, HEAD_FONT, on);
    write(g, t.catch, L, 1282, 46, 700, BODY_FONT, on);
    g.fillStyle = paper; shape(g, [[0, 1440], [1080, 1346], [1080, 1920], [0, 1920]]); g.fill();
    if (hit) {
      g.save(); g.translate(770, 420); g.rotate(-0.1);
      g.fillStyle = css("--yellow"); shape(g, [[-220, -52], [220, -52], [220, 28], [196, 52], [-220, 52]]); g.fill();
      g.textAlign = "center"; write(g, "ミッション達成！", 0, 2, 48, 900, HEAD_FONT, ink);
      g.restore();
    }
    M.AXIS_ORDER.forEach(function (axis, i) {
      var a = r.axes[axis], top = 1494 + i * 74, len = 560 * a.percent / 100, plus = a.letter === M.AXES[axis][0];
      g.textAlign = "left"; write(g, AXIS_LABELS[axis][0], L, top, 34, 700, BODY_FONT, plus ? ink : sub);
      g.textAlign = "right"; write(g, AXIS_LABELS[axis][1], R, top, 34, 700, BODY_FONT, plus ? sub : ink);
      g.fillStyle = css("--paper-line"); g.fillRect(260, top - 14, 560, 28);
      g.fillStyle = M.inkOn(t.color, paper); g.fillRect(plus ? 260 : 820 - len, top - 14, len, 28);
    });
    g.textAlign = "left";
    write(g, "#顔写真MBTI診断", L, 1808, 40, 700, BODY_FONT, ink);
    write(g, "写真の写り方で決まるエンタメ診断です", L, 1862, 32, 700, BODY_FONT, sub);
    return c;
  }
  function makeShare() {
    var seq = ++shareSeq, r = photo.reading, hit = photo.missionHit, t = TYPES[r.code];
    var face = $("shareFace").checked ? loadPicture(photo.url) : null;
    share = null;
    $("cardBtn").disabled = $("shareBtn").disabled = true;
    Promise.all([loadPicture(window.FaceAnimals[r.code]), face, fontsReady(r.code + t.catch + t.name + "タイプ顔写真診断ミッション達成！")]).then(function (v) {
      return new Promise(function (resolve, reject) {
        drawCard(v[0], v[1], r, hit).toBlob(function (b) { if (b) resolve(b); else reject(new Error("empty")); }, "image/png");
      });
    }).then(function (blob) {
      if (seq !== shareSeq || stage !== "result") return;
      share = { blob: blob, file: null, name: "mbti-card-" + r.code + ".png" };
      try {
        var file = new File([blob], share.name, { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) share.file = file;
      } catch (e) {}
      /* 主ボタンは1つだけ。共有できる端末では共有、できない端末では保存 */
      show("shareBtn", !!share.file);
      $("cardBtn").classList.toggle("btn-primary", !share.file);
      $("cardBtn").classList.toggle("btn-ghost", !!share.file);
      $("cardBtn").disabled = $("shareBtn").disabled = false;
    }).catch(function () { if (seq === shareSeq) toast("シェア画像を作れませんでした"); });
  }
  /* 画面の顔写真も一緒に消し、見えているとおりの画像を渡す */
  $("shareFace").addEventListener("change", function () {
    show("resultPhoto", this.checked);
    if (stage === "result") makeShare();
  });
  $("shareBtn").addEventListener("click", function () {
    if (!share || !share.file) return;
    navigator.share({ files: [share.file], text: "#顔写真MBTI診断" }).catch(function (e) {
      if (!e || e.name !== "AbortError") toast("共有できませんでした。画像を保存して使ってください");
    });
  });
  $("cardBtn").addEventListener("click", function () {
    if (!share) return;
    var url = URL.createObjectURL(share.blob), a = make("a");
    a.href = url; a.download = share.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    toast("画像の保存を始めました"); /* 保存の成否はページから確かめられない */
  });
  function copyOldWay(text) {
    var ta = make("textarea"), ok = false;
    ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    $("copyBtn").focus({ preventScroll: true });
    return ok;
  }
  $("copyBtn").addEventListener("click", function () {
    var code = photo.reading.code;
    var text = "この写真は " + label(code) + " でした！\n" + TYPES[code].catch + "\n#顔写真MBTI診断";
    function report(ok) { toast(ok ? "コピーしました" : "コピーできませんでした"); }
    if (!navigator.clipboard || !navigator.clipboard.writeText) { report(copyOldWay(text)); return; }
    navigator.clipboard.writeText(text).then(function () { report(true); }, function () { report(copyOldWay(text)); });
  });

  /* ---------- 端末AI（アプリ版のみ） ----------
     タイプの判定には使わない。使えないときは欄を出さない。モデルは勝手にダウンロードしない。 */
  var aiSeq = 0, aiWaiting = {};
  window.__mbtiAiResolve = function (id, json) {
    var done = aiWaiting[id], v = null;
    if (!done) return;
    delete aiWaiting[id];
    try { v = JSON.parse(json); } catch (e) {}
    done(v);
  };
  function aiAvailable() { return !!(window.MbtiBridge && window.MbtiBridge.aiStatus); }
  function aiCall(method, args, timeout) {
    return new Promise(function (resolve) {
      if (!window.MbtiBridge || !window.MbtiBridge[method]) { resolve(null); return; }
      var id = "a" + (++aiSeq);
      aiWaiting[id] = resolve;
      setTimeout(function () { if (aiWaiting[id]) { delete aiWaiting[id]; resolve(null); } }, timeout);
      /* Androidの橋渡しは、MbtiBridge のメソッドとして呼ばないと失敗する */
      try { window.MbtiBridge[method].apply(window.MbtiBridge, [id].concat(args)); }
      catch (e) { delete aiWaiting[id]; resolve(null); }
    });
  }
  function requestAiComment() {
    show("aiComment", false);
    if (!aiAvailable()) return;
    var mine = photo, r = photo.reading;
    var prompt = "あなたは写真の写り方で遊ぶエンタメ診断のコメント担当です。次の結果について、写真の写り方に触れながら、日本語で2〜3文、合計140字以内の短いコメントを書いてください。人の顔立ちや表情には触れないこと。数値や専門用語は書かないこと。結果を否定しないこと。\n" +
      "タイプ: " + label(r.code) + "\n写り方: " + M.AXIS_ORDER.map(function (x) { return r.axes[x].reason; }).join("、");
    aiCall("aiStatus", [], 10000).then(function (st) {
      /* 状態を確認できない端末でも生成は通ることがあるので、1回だけ試す */
      if (!st || (st.status !== "available" && st.status !== "error")) return;
      return aiCall("aiGenerate", [prompt], 45000).then(function (a) {
        if (!a || !a.ok || !a.text || photo !== mine || stage !== "result") return;
        $("aiCommentText").textContent = a.text;
        show("aiComment", true);
      });
    });
  }
  var AI_STATUS = {
    available: "使えます", downloadable: "準備すると使えます", downloading: "準備しています…",
    unavailable: "この端末では使えません", error: "確認できませんでした"
  };
  function showAi(s) {
    $("aiStatusText").textContent = AI_STATUS[s] || AI_STATUS.error;
    show("aiDownloadBtn", s === "downloadable");
    show("aiTestBtn", s === "available");
  }
  function refreshAi() {
    if (!aiAvailable()) return;
    $("aiStatusText").textContent = "確認しています…";
    aiCall("aiStatus", [], 10000).then(function (st) { showAi(st && st.status); });
  }
  show("aiDiag", aiAvailable());
  $("aiCheckBtn").addEventListener("click", refreshAi);
  $("aiDownloadBtn").addEventListener("click", function () {
    var btn = this; btn.disabled = true;
    $("aiStatusText").textContent = "準備しています…（数分かかることがあります）";
    aiCall("aiDownload", [], 190000).then(function (r) { btn.disabled = false; showAi(r && r.status); });
  });
  $("aiTestBtn").addEventListener("click", function () {
    var btn = this; btn.disabled = true;
    show("aiTestText", false);
    aiCall("aiTest", [], 45000).then(function (r) {
      btn.disabled = false;
      $("aiTestText").textContent = r && r.ok && r.text ? r.text : "うまくいきませんでした。時間をおいて試してください。";
      show("aiTestText", true);
    });
  });
})();
