// C++ for Robots: visual demos with a 2D and a 3D view.
//
// A lesson places a demo with a block `::: scene name`. Each scene says which sliders it has,
// how to draw itself flat (draw2d), and which solid shapes make it up in 3D (build3d); this
// file draws the 3D shapes itself, with no library: a camera that orbits, perspective, and
// faces sorted far to near and shaded by the light. Drag to turn the 3D view, scroll to zoom.
(function () {
  var SCENES = window.CFR_SCENES = window.CFR_SCENES || {};

  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function hexToRgb(h) {
    h = h.replace("#", "");
    if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shade(hex, k) {
    var c = hexToRgb(hex);
    return "rgb(" + c.map(function (v) { return Math.round(Math.min(255, v * k)); }).join(",") + ")";
  }

  // ---- 3D: shapes become faces, faces are projected and painted far to near ----
  function boxFaces(p) {
    var cx = p.c[0], cy = p.c[1], cz = p.c[2], hx = p.s[0] / 2, hy = p.s[1] / 2, hz = p.s[2] / 2;
    var v = [];
    for (var i = 0; i < 8; i++) v.push([cx + (i & 1 ? hx : -hx), cy + (i & 2 ? hy : -hy), cz + (i & 4 ? hz : -hz)]);
    var q = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
    return q.map(function (f) { return { pts: f.map(function (k) { return v[k]; }), color: p.color }; });
  }
  function cylFaces(p) {  // a cylinder along the y axis (a wheel), as a ring of flat faces
    var n = 16, faces = [], r = p.r, hy = p.len / 2, c = p.c, ring1 = [], ring2 = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2, x = c[0] + r * Math.cos(a), z = c[2] + r * Math.sin(a);
      ring1.push([x, c[1] - hy, z]); ring2.push([x, c[1] + hy, z]);
    }
    for (var j = 0; j < n; j++) {
      var k = (j + 1) % n;
      faces.push({ pts: [ring1[j], ring1[k], ring2[k], ring2[j]], color: p.color });
    }
    faces.push({ pts: ring1.slice().reverse(), color: p.color });
    faces.push({ pts: ring2.slice(), color: p.color });
    return faces;
  }

  function View3D(canvas) {
    this.cv = canvas; this.yaw = -0.9; this.pitch = 0.55; this.dist = 9; this.target = [3, 0, 0];
    var self = this, drag = null;
    canvas.addEventListener("pointerdown", function (e) { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", function (e) {
      if (!drag || !self.active) return;
      self.yaw -= (e.clientX - drag[0]) * 0.008;
      self.pitch = Math.max(0.08, Math.min(1.45, self.pitch + (e.clientY - drag[1]) * 0.008));
      drag = [e.clientX, e.clientY]; self.redraw();
    });
    canvas.addEventListener("pointerup", function () { drag = null; });
    canvas.addEventListener("wheel", function (e) {
      if (!self.active) return;
      e.preventDefault(); self.dist = Math.max(3, Math.min(30, self.dist * (e.deltaY > 0 ? 1.1 : 0.9))); self.redraw();
    }, { passive: false });
  }
  View3D.prototype.camera = function () {
    var cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    var eye = [this.target[0] + this.dist * cp * cy, this.target[1] + this.dist * cp * sy, this.target[2] + this.dist * sp];
    var f = [this.target[0] - eye[0], this.target[1] - eye[1], this.target[2] - eye[2]];
    var fl = Math.hypot(f[0], f[1], f[2]); f = f.map(function (x) { return x / fl; });
    var r = [f[1], -f[0], 0]; var rl = Math.hypot(r[0], r[1]) || 1; r = r.map(function (x) { return x / rl; });
    var u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    return { eye: eye, f: f, r: r, u: u };
  };
  View3D.prototype.draw = function (ctx, w, h, prims) {
    var cam = this.camera(), scale = Math.max(w, h) * 0.9;
    function proj(p) {
      var d = [p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]];
      var z = d[0] * cam.f[0] + d[1] * cam.f[1] + d[2] * cam.f[2];
      var x = d[0] * cam.r[0] + d[1] * cam.r[1] + d[2] * cam.r[2];
      var y = d[0] * cam.u[0] + d[1] * cam.u[1] + d[2] * cam.u[2];
      return { x: w / 2 + (x / z) * scale, y: h / 2 - (y / z) * scale, z: z };
    }
    var faces = [], lines = [], labels = [], light = [0.4, -0.3, 0.85];
    prims.forEach(function (p) {
      if (p.type === "box") faces = faces.concat(boxFaces(p));
      else if (p.type === "cyl") faces = faces.concat(cylFaces(p));
      else if (p.type === "line") lines.push(p);
      else if (p.type === "label") labels.push(p);
    });
    // ground lines first: they are always behind the solids standing on them
    lines.forEach(function (l) {
      var a = proj(l.a), b = proj(l.b);
      if (a.z <= 0.1 || b.z <= 0.1) return;
      ctx.strokeStyle = l.color; ctx.lineWidth = l.width || 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    var drawn = [];
    faces.forEach(function (f) {
      var pts = f.pts.map(proj);
      if (pts.some(function (p) { return p.z <= 0.1; })) return;
      // the face's normal, for the light and for hiding faces that look away
      var a = f.pts[0], b = f.pts[1], c = f.pts[2];
      var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      var n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      var nl = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map(function (x) { return x / nl; });
      var lit = Math.abs(n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
      var depth = pts.reduce(function (s, p) { return s + p.z; }, 0) / pts.length;
      drawn.push({ pts: pts, depth: depth, colour: shade(f.color, 0.55 + 0.5 * lit) });
    });
    drawn.sort(function (p, q) { return q.depth - p.depth; });
    drawn.forEach(function (d) {
      ctx.fillStyle = d.colour; ctx.strokeStyle = "rgba(0,0,0,0.12)"; ctx.lineWidth = 1;
      ctx.beginPath(); d.pts.forEach(function (p, i) { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
      ctx.closePath(); ctx.fill(); ctx.stroke();
    });
    ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
    labels.forEach(function (l) {
      var p = proj(l.at); if (p.z <= 0.1) return;
      ctx.fillStyle = l.color || css("--dim"); ctx.fillText(l.text, p.x, p.y);
    });
  };

  // ---- a scene on the page ----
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
    var cv = document.createElement("canvas"); el.appendChild(cv);
    var hint = document.createElement("p"); hint.className = "shint"; el.appendChild(hint);
    var ctrl = document.createElement("div"); ctrl.className = "sctrl"; el.appendChild(ctrl);
    var read = document.createElement("p"); read.className = "sread"; el.appendChild(read);

    var view3 = new View3D(cv), mode = "2d";
    if (scene.camera) { for (var k in scene.camera) view3[k] = scene.camera[k]; }
    var ctx = cv.getContext("2d");

    function redraw() {
      var r = window.devicePixelRatio || 1, w = cv.clientWidth, h = Math.round(w * (scene.aspect || 0.42));
      if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); cv.style.height = h + "px"; }
      ctx.setTransform(r, 0, 0, r, 0, 0); ctx.clearRect(0, 0, w, h);
      var theme = { ink: css("--ink"), dim: css("--dim"), line: css("--line"), accent: css("--accent"), panel: css("--panel"), warn: css("--warn-line") };
      if (mode === "2d") scene.draw2d(ctx, w, h, state, theme);
      else view3.draw(ctx, w, h, scene.build3d(state, theme));
      read.innerHTML = scene.readout(state);
      hint.textContent = mode === "3d" ? "Drag to turn the view, scroll to zoom." : "";
    }
    view3.redraw = redraw;
    function setMode(m) { mode = m; view3.active = m === "3d"; b2.className = m === "2d" ? "on" : ""; b3.className = m === "3d" ? "on" : ""; cv.style.cursor = m === "3d" ? "grab" : "default"; redraw(); }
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
        var start = null, dur = 1600;
        function step(ts) { if (start === null) start = ts; state.t = Math.min(1, (ts - start) / dur); redraw(); if (state.t < 1) requestAnimationFrame(step); }
        state.t = 0; requestAnimationFrame(step);
      });
    }
    window.addEventListener("resize", redraw);
    redraw();
  }

  window.CFR_mountScenes = function () { document.querySelectorAll(".scene[data-scene]").forEach(mount); };
})();
