// C++ for Robots: visual demos with a 2D and a 3D view.
//
// A lesson places a demo with a block `::: scene name`. Each scene (in scenes.js) has sliders,
// a flat drawing for the 2D view, and a three.js model for the 3D view: real lighting, soft
// shadows, and materials that look like metal and rubber. three.js is kept in assets/vendor,
// so the demos work offline. In 3D: drag to turn, scroll or pinch to zoom, right-drag to pan.
(function () {
  var SCENES = window.CFR_SCENES = window.CFR_SCENES || {};
  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function theme() {
    return { ink: css("--ink"), dim: css("--dim"), line: css("--line"), accent: css("--accent"), panel: css("--panel"),
      card: css("--card"), bg: css("--bg"), warn: css("--warn-line"),
      dark: (document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark" };
  }

  // ---- the 3D view: one three.js renderer per demo, running only while it is shown ----
  function View3D(holder, scene) {
    var T = window.THREE;
    this.ok = !!(T && T.WebGLRenderer);
    if (!this.ok) return;
    var th = theme();
    // a logarithmic depth buffer keeps markings a millimetre above the floor from flickering into it,
    // at every distance, from a 5 cm wheel close up to a whole room
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false, logarithmicDepthBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.outputEncoding = T.sRGBEncoding;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    holder.appendChild(this.renderer.domElement);
    this.el = this.renderer.domElement;

    var s = this.scene = new T.Scene();
    s.background = new T.Color(th.dark ? "#1b1e22" : "#eef0ec");
    s.fog = new T.Fog(s.background, 14, 34);
    var hemi = new T.HemisphereLight(th.dark ? 0x9aa6b2 : 0xffffff, th.dark ? 0x22262b : 0xb9b4a8, th.dark ? 0.55 : 0.75);
    s.add(hemi);
    var sun = new T.DirectionalLight(0xffffff, th.dark ? 0.9 : 1.05);
    sun.position.set(4, -6, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -8; sun.shadow.camera.right = 8; sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 30;
    sun.shadow.bias = -0.0005; sun.shadow.radius = 4;
    s.add(sun); s.add(sun.target);
    this.sun = sun;

    var c = scene.camera3d || { position: [2, -5, 3], target: [3, 0, 0.2] };
    this.camera = new T.PerspectiveCamera(38, 2, 0.01, 100);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(c.position[0], c.position[1], c.position[2]);
    this.controls = new T.OrbitControls(this.camera, this.el);
    this.controls.target.set(c.target[0], c.target[1], c.target[2]);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.08;
    var zoom = scene.zoom || [1.2, 20];   // how near and far the camera may go, in metres, for this scene's size
    this.controls.minDistance = zoom[0]; this.controls.maxDistance = zoom[1];
    this.controls.maxPolarAngle = Math.PI * 0.49;   // never below the floor
    this.controls.update();
    this.handle = scene.setup3d(T, s, th);
    this.active = false;
  }
  View3D.prototype.size = function (w, h) {
    if (!this.ok) return;
    this.renderer.setSize(w, h, false);
    this.el.style.width = w + "px"; this.el.style.height = h + "px";
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  };
  View3D.prototype.start = function () {
    if (!this.ok || this.active) return;
    this.active = true;
    var self = this;
    (function loop() {
      if (!self.active) return;
      self.controls.update();
      self.renderer.render(self.scene, self.camera);
      requestAnimationFrame(loop);
    })();
  };
  View3D.prototype.stop = function () { this.active = false; };

  // ---- a demo on the page ----
  function mount(el) {
    var name = el.getAttribute("data-scene"), scene = SCENES[name];
    if (!scene) { el.textContent = "(scene " + name + " not found)"; return; }
    var preset = {}; try { preset = JSON.parse(el.getAttribute("data-params") || "{}"); } catch (e) {}
    var state = { t: 1 };
    scene.controls.forEach(function (c) { state[c.key] = preset[c.key] !== undefined ? preset[c.key] : c.value; });

    el.innerHTML = "";
    var bar = document.createElement("div"); bar.className = "sbar";
    var title = document.createElement("span"); title.textContent = scene.title; bar.appendChild(title);
    var sw = document.createElement("div"); sw.className = "seg";
    var b2 = document.createElement("button"), b3 = document.createElement("button");
    b2.type = b3.type = "button"; b2.textContent = "2D"; b3.textContent = "3D"; b2.className = "on";
    sw.appendChild(b2); sw.appendChild(b3); bar.appendChild(sw); el.appendChild(bar);
    var stage = document.createElement("div"); stage.className = "stage"; el.appendChild(stage);
    var cv = document.createElement("canvas"); stage.appendChild(cv);
    var hint = document.createElement("p"); hint.className = "shint"; el.appendChild(hint);
    var ctrl = document.createElement("div"); ctrl.className = "sctrl"; el.appendChild(ctrl);
    var read = document.createElement("p"); read.className = "sread"; el.appendChild(read);
    var ctx = cv.getContext("2d"), mode = "2d", view3 = null;

    function dims() { var w = stage.clientWidth; return [w, Math.round(w * (scene.aspect || 0.42))]; }
    function redraw() {
      var d = dims(), w = d[0], h = d[1], th = theme();
      if (mode === "2d") {
        var r = window.devicePixelRatio || 1;
        if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
        cv.style.width = w + "px"; cv.style.height = h + "px";
        ctx.setTransform(r, 0, 0, r, 0, 0); ctx.clearRect(0, 0, w, h);
        scene.draw2d(ctx, w, h, state, th);
      } else if (view3 && view3.ok) {
        view3.size(w, h);
        scene.update3d(view3.handle, state, window.THREE);
        if (scene.follow) {   // keep watching the part that moves: shift the camera with its target
          var p = scene.follow(view3.handle), tg = view3.controls.target;
          var dx = p[0] - tg.x, dy = p[1] - tg.y, dz = p[2] - tg.z;
          tg.set(p[0], p[1], p[2]);
          view3.camera.position.set(view3.camera.position.x + dx, view3.camera.position.y + dy, view3.camera.position.z + dz);
        }
      }
      read.innerHTML = scene.readout(state);
    }
    function setMode(m) {
      mode = m;
      b2.className = m === "2d" ? "on" : ""; b3.className = m === "3d" ? "on" : "";
      if (m === "3d" && !view3) view3 = new View3D(stage, scene);
      cv.style.display = m === "2d" ? "block" : "none";
      if (view3 && view3.ok) { view3.el.style.display = m === "3d" ? "block" : "none"; if (m === "3d") view3.start(); else view3.stop(); }
      hint.textContent = m === "3d" ? (view3 && view3.ok ? "Drag to turn the view. Scroll to zoom. Right-drag to move it sideways." : "This browser cannot show 3D here; the 2D view shows the same thing.") : "";
      redraw();
    }
    b2.addEventListener("click", function () { setMode("2d"); });
    b3.addEventListener("click", function () { setMode("3d"); });

    scene.controls.forEach(function (c) {
      var lab = document.createElement("label"), val = document.createElement("b"), inp = document.createElement("input");
      inp.type = "range"; inp.min = c.min; inp.max = c.max; inp.step = c.step; inp.value = state[c.key];
      function show() { val.textContent = (+state[c.key]).toFixed(c.digits || 0) + (c.unit ? " " + c.unit : ""); }
      inp.addEventListener("input", function () { state[c.key] = +inp.value; state.t = 1; show(); redraw(); });
      lab.appendChild(document.createTextNode(c.label + " ")); lab.appendChild(val); lab.appendChild(inp); ctrl.appendChild(lab); show();
    });
    if (scene.animate) {
      var play = document.createElement("button"); play.type = "button"; play.className = "play"; play.textContent = "Play";
      ctrl.appendChild(play);
      play.addEventListener("click", function () {
        var start = null, dur = scene.duration ? scene.duration(state) : 1600;
        function step(ts) { if (start === null) start = ts; state.t = Math.min(1, (ts - start) / dur); redraw(); if (state.t < 1) requestAnimationFrame(step); }
        state.t = 0; requestAnimationFrame(step);
      });
    }
    window.addEventListener("resize", redraw);
    redraw();
  }

  window.CFR_mountScenes = function () { document.querySelectorAll(".scene[data-scene]").forEach(mount); };
})();
