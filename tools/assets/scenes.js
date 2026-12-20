// The visual demos used by the lessons. Each one has sliders, a flat drawing (draw2d), and a
// three.js model (setup3d builds it once, update3d moves it to match the sliders).
// World units are metres. In 3D, x runs along the floor in the direction of travel, y across it, z up.
(function () {
  var S = window.CFR_SCENES = window.CFR_SCENES || {};

  // ---- parts shared by the demos ----

  // Markings lie flat a millimetre or two above the floor. At a low viewing angle the depth buffer
  // cannot always tell such close surfaces apart, and the floor wins. polygonOffset pulls a marking
  // towards the camera in the depth test: layer 1 for things on the floor (such as the track),
  // layer 2 for things drawn on top of those (trails, zones, lines on the track).
  function decal(mat, layer) {
    mat.polygonOffset = true; mat.polygonOffsetFactor = -2 * layer; mat.polygonOffsetUnits = -4 * layer;
    return mat;
  }

  // A small four-wheeled robot, about 0.55 m long. Returns the group and its four wheels.
  function makeRover(T, accent) {
    var g = new T.Group();
    var body = new T.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.35, roughness: 0.45 });
    var deck = new T.MeshStandardMaterial({ color: 0x3a4049, metalness: 0.5, roughness: 0.35 });
    var paint = new T.MeshStandardMaterial({ color: new T.Color(accent), metalness: 0.1, roughness: 0.5 });
    var rubber = new T.MeshStandardMaterial({ color: 0x141518, metalness: 0.0, roughness: 0.92 });
    var hub = new T.MeshStandardMaterial({ color: 0xb9bec5, metalness: 0.8, roughness: 0.3 });
    var sensor = new T.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.2, roughness: 0.25 });

    function add(mesh, x, y, z) { mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh; }
    var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
    add(new T.Mesh(new Rounded(0.56, 0.36, 0.16, 4, 0.03), body), 0, 0, 0.17);
    add(new T.Mesh(new Rounded(0.42, 0.3, 0.03, 3, 0.012), deck), -0.02, 0, 0.265);
    add(new T.Mesh(new Rounded(0.05, 0.34, 0.07, 3, 0.02), paint), 0.29, 0, 0.15);          // front bumper
    // a lidar: a short dark cylinder with a spinning window on top
    var lid = add(new T.Mesh(new T.CylinderGeometry(0.055, 0.06, 0.07, 32), sensor), 0.08, 0, 0.315);
    lid.rotation.x = Math.PI / 2;
    var win = add(new T.Mesh(new T.CylinderGeometry(0.052, 0.052, 0.02, 32), paint), 0.08, 0, 0.345);
    win.rotation.x = Math.PI / 2;
    // four wheels: tyre, then a metal hub on the outside face
    var wheels = [];
    [[0.18, 0.215], [-0.18, 0.215], [0.18, -0.215], [-0.18, -0.215]].forEach(function (p) {
      var w = new T.Group();
      var tyre = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.07, 40), rubber);
      tyre.castShadow = true;
      w.add(tyre);
      var h = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.072, 6), hub);   // six-sided, so the turning shows
      w.add(h);
      w.position.set(p[0], p[1], 0.1);
      g.add(w);
      wheels.push(w);
    });
    return { group: g, wheels: wheels, radius: 0.1 };
  }

  // A floor that catches shadows, and a straight track with a mark every metre, painted as a texture.
  function makeTrack(T, th, metres, stripOnly, from) {   // stripOnly: a second track beside another, sharing its floor; from: the first mark's label (placed 'from' metres back by the caller)
    var root = new T.Group();
    if (!stripOnly) {
      var floor = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.set(metres / 2, 0, -0.006);   // well below the track: see decal()
      root.add(floor);
    }
    var px = 220, c = document.createElement("canvas"); c.width = Math.round((metres + 1) * px); c.height = Math.round(1.3 * px);
    var x = c.getContext("2d");
    x.fillStyle = th.dark ? "#2e333a" : "#f7f5ef"; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = th.dark ? "#59606a" : "#b7b2a6"; x.lineWidth = 6; x.strokeRect(3, 3, c.width - 6, c.height - 6);
    x.fillStyle = th.dark ? "#aeb4bc" : "#5f5b53"; x.font = "600 44px system-ui, sans-serif"; x.textAlign = "center";
    for (var i = 0; i <= metres; i++) {
      var cx = (i + 0.5) * px;
      var lab = i + (from || 0);
      x.fillRect(cx - 3, 0, 6, lab % 5 === 0 ? c.height * 0.42 : c.height * 0.25);
      x.fillText(lab + " m", cx, c.height * 0.9);
    }
    // copy onto a canvas whose sides are powers of two: some graphics drivers sample the mipmaps
    // of other sizes wrongly at a low viewing angle, and the whole track vanishes
    var pot = document.createElement("canvas"), pw = 1; while (pw < c.width && pw < 4096) pw *= 2;
    pot.width = pw; pot.height = 512; pot.getContext("2d").drawImage(c, 0, 0, pot.width, pot.height);
    var tex = new T.CanvasTexture(pot); tex.anisotropy = 8; tex.encoding = T.sRGBEncoding;
    var strip = new T.Mesh(new T.PlaneGeometry(metres + 1, 1.3), decal(new T.MeshStandardMaterial({ map: tex, roughness: 0.95 }), 1));
    strip.position.set(metres / 2, 0, 0.0005); strip.receiveShadow = true;
    root.add(strip);
    return root;
  }

  // ---- lesson 1.3: distance = speed x time, on a straight track ten metres long ----
  S.drive = {
    title: "A robot driving in a straight line",
    animate: true,
    aspect: 0.46,
    duration: function (s) { return Math.max(900, Math.min(4000, s.time * 300)); },
    camera3d: { position: [1.2, -3.6, 1.7], target: [3.2, 0, 0.15] },
    controls: [
      { key: "speed", label: "speed", min: 0.1, max: 1.5, step: 0.1, value: 0.5, unit: "m/s", digits: 1 },
      { key: "time", label: "time", min: 0, max: 12, step: 1, value: 8, unit: "s" }
    ],
    readout: function (s) {
      var d = s.speed * s.time, shown = Math.min(d, 10);
      return "distance = speed &times; time = " + s.speed.toFixed(1) + " &times; " + s.time + " = <b>" + (+d.toFixed(2)) + " m</b>" +
        (d > 10 ? " <span class=\"over\">(past the end of this ten-metre track)</span>" : "") +
        (s.t < 1 ? " &nbsp; driving: " + (+(shown * s.t).toFixed(2)) + " m" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var pad = 36, track = w - 2 * pad, m = track / 10, y = h * 0.62;
      var d = Math.min(s.speed * s.time, 10) * s.t;
      ctx.strokeStyle = th.line; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(pad + track, y); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      for (var i = 0; i <= 10; i++) {
        ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pad + i * m, y); ctx.lineTo(pad + i * m, y + 8); ctx.stroke();
        ctx.fillText(i + " m", pad + i * m, y + 24);
      }
      ctx.strokeStyle = th.accent; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(pad + d * m, y); ctx.stroke();
      var x = pad + d * m, bw = Math.max(34, 0.55 * m), bh = bw * 0.45, wr = bw * 0.16;
      ctx.fillStyle = th.ink; ctx.fillRect(x - bw / 2, y - wr * 2 - bh, bw, bh);
      ctx.fillStyle = th.accent; ctx.fillRect(x - bw * 0.15, y - wr * 2 - bh - 6, bw * 0.3, 6);
      [x - bw * 0.3, x + bw * 0.3].forEach(function (cx) { ctx.fillStyle = th.dim; ctx.beginPath(); ctx.arc(cx, y - wr, wr, 0, 7); ctx.fill(); });
      ctx.fillStyle = th.ink; ctx.fillText((+(d).toFixed(2)) + " m", x, y - wr * 2 - bh - 14);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 10));
      var trail = new T.Mesh(new T.PlaneGeometry(1, 0.06), decal(new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }), 2));
      trail.position.z = 0.002; trail.receiveShadow = true;
      scene.add(trail);
      var rover = makeRover(T, th.accent);
      scene.add(rover.group);
      return { rover: rover, trail: trail };
    },
    update3d: function (h, s) {
      var d = Math.min(s.speed * s.time, 10) * s.t;
      h.rover.group.position.x = d;
      // a wheel that rolls without slipping turns by distance / radius
      h.rover.wheels.forEach(function (w) { w.rotation.y = d / h.rover.radius; });
      h.trail.visible = d > 0.01;
      h.trail.scale.x = Math.max(0.001, d);
      h.trail.position.x = d / 2;
    }
  };

  // ---- lesson 1.4: an encoder counts whole ticks; the distance is a measurement ----
  // A wheel of radius 0.05 m with an encoder of 1024 ticks per turn (drawn with 64 slots, so they can be seen).
  var ENC_R = 0.05, ENC_TICKS = 1024;
  S.encoder = {
    title: "A wheel encoder: whole ticks, and the distance they mean",
    animate: true,
    aspect: 0.46,
    duration: function (s) { return Math.max(900, s.turns * 1300); },
    camera3d: { position: [0.33, 0.2, 0.1], target: [0.39, 0.02, 0.05] },
    zoom: [0.08, 1.5],
    follow: function (h) { return [h.wheel.position.x, 0.02, 0.05]; },
    controls: [{ key: "turns", label: "wheel turns", min: 0, max: 3, step: 0.01, value: 1.25, digits: 2 }],
    readout: function (s) {
      var turns = s.turns * s.t, ticks = Math.floor(turns * ENC_TICKS), dist = turns * 2 * Math.PI * ENC_R;
      return "int ticks = <b>" + ticks + "</b> &nbsp; &nbsp; double distance_m = <b>" + dist.toFixed(6) + "</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var turns = s.turns * s.t, ang = turns * 2 * Math.PI, cx = w * 0.3, cy = h * 0.5, R = Math.min(h * 0.38, w * 0.2);
      ctx.fillStyle = th.ink; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
      ctx.fillStyle = th.panel; ctx.beginPath(); ctx.arc(cx, cy, R * 0.72, 0, 7); ctx.fill();
      for (var i = 0; i < 64; i++) {           // the slots of the encoder disk
        var a = ang + i / 64 * Math.PI * 2;
        ctx.strokeStyle = th.dim; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.52, cy - Math.sin(a) * R * 0.52); ctx.lineTo(cx + Math.cos(a) * R * 0.68, cy - Math.sin(a) * R * 0.68); ctx.stroke();
      }
      ctx.strokeStyle = th.accent; ctx.lineWidth = 3;   // a spoke, so the turning shows
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * R * 0.5, cy - Math.sin(ang) * R * 0.5); ctx.stroke();
      ctx.fillStyle = th.accent; ctx.fillRect(cx - 7, cy - R * 0.74, 14, R * 0.26);   // the sensor that sees the slots
      var ticks = Math.floor(turns * ENC_TICKS), dist = turns * 2 * Math.PI * ENC_R, x0 = w * 0.56;
      ctx.textAlign = "left"; ctx.fillStyle = th.dim; ctx.font = "13px ui-monospace, Menlo, monospace";
      ctx.fillText("int ticks", x0, cy - 34); ctx.fillText("double distance_m", x0, cy + 22);
      ctx.fillStyle = th.ink; ctx.font = "600 28px ui-monospace, Menlo, monospace";
      ctx.fillText(String(ticks), x0, cy - 6); ctx.fillText(dist.toFixed(6), x0, cy + 50);
      ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.fillStyle = th.dim;
      ctx.fillText("ticks: whole steps. distance: a measurement.", x0, h - 16);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(10, 10), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; scene.add(floor);
      var grid = new T.GridHelper(2, 40, th.dark ? 0x4a5058 : 0xbdb8ad, th.dark ? 0x353a40 : 0xd3cfc6);
      grid.rotation.x = Math.PI / 2; grid.position.set(0.5, 0, 0.0005); scene.add(grid);
      var wheel = new T.Group(), spin = new T.Group();
      wheel.add(spin);
      var rubber = new T.MeshStandardMaterial({ color: 0x141518, roughness: 0.9 });
      var hub = new T.MeshStandardMaterial({ color: 0xb9bec5, metalness: 0.8, roughness: 0.3 });
      var disk = new T.MeshStandardMaterial({ color: 0x2c3138, metalness: 0.6, roughness: 0.35 });
      var tyre = new T.Mesh(new T.CylinderGeometry(ENC_R, ENC_R, 0.03, 48), rubber); tyre.castShadow = true; spin.add(tyre);
      var h = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.032, 6), hub); spin.add(h);
      // the encoder disk, inboard of the wheel, with its slots
      var d = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.003, 64), disk); d.position.y = 0.03; spin.add(d);
      var slotMat = new T.MeshStandardMaterial({ color: th.dark ? 0x9aa3ad : 0xdedbd2, roughness: 0.6 });
      for (var i = 0; i < 64; i++) {
        var a = i / 64 * Math.PI * 2, slot = new T.Mesh(new T.BoxGeometry(0.009, 0.0035, 0.0016), slotMat);
        slot.position.set(Math.cos(a) * 0.031, 0.031, Math.sin(a) * 0.031); slot.rotation.y = -a; spin.add(slot);
      }
      // the axle and the sensor that reads the slots (it stays still while the wheel turns)
      var metal = new T.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.7, roughness: 0.35 });
      var axle = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.09, 16), metal); axle.position.y = 0.04; wheel.add(axle);
      var sensor = new T.Mesh(new T.BoxGeometry(0.016, 0.014, 0.022), new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.5 }));
      sensor.position.set(0, 0.031, 0.034); sensor.castShadow = true; wheel.add(sensor);
      wheel.position.set(0, 0, ENC_R);
      scene.add(wheel);
      var trail = new T.Mesh(new T.PlaneGeometry(1, 0.03), decal(new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }), 2));
      trail.position.z = 0.001; scene.add(trail);
      return { wheel: wheel, spin: spin, trail: trail };
    },
    update3d: function (h, s) {
      var turns = s.turns * s.t, dist = turns * 2 * Math.PI * ENC_R;
      h.wheel.position.x = dist;
      h.spin.rotation.y = turns * 2 * Math.PI;   // rolls without slipping: one turn per circumference
      h.trail.visible = dist > 0.002; h.trail.scale.x = Math.max(0.001, dist); h.trail.position.x = dist / 2;
    }
  };

  // ---- lesson 1.5: how far is the dock? Pythagoras on the floor of a room ----
  // The room is 6 m by 5 m with the dock fixed at (4, 4.5); the sliders move the robot.
  var DOCK_X = 4.0, DOCK_Y = 4.5, ROOM_W = 6, ROOM_H = 5;
  function dockMaths(s) {
    var dx = DOCK_X - s.rx, dy = DOCK_Y - s.ry;
    return { dx: dx, dy: dy, dist: Math.sqrt(dx * dx + dy * dy), deg: Math.atan2(dy, dx) * 180 / Math.PI };
  }
  function trim(v) { return String(+v.toFixed(2)); }
  // a flat strip on the floor from (x1, y1) to (x2, y2)
  function floorBar(T, mat, width) {
    var m = new T.Mesh(new T.PlaneGeometry(1, width), decal(mat, 2)); m.receiveShadow = true;
    m.setEnds = function (x1, y1, x2, y2, z) {
      var len = Math.hypot(x2 - x1, y2 - y1);
      m.visible = len > 0.01; m.scale.x = Math.max(0.001, len);
      m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z); m.rotation.z = Math.atan2(y2 - y1, x2 - x1);
    };
    return m;
  }
  // The room of lessons 1.5, 1.9 and 2.1: a 6 m by 5 m floor with a one-metre grid and a wall round it,
  // 0.45 m high, so the lidar (at 0.33 m) sees it.
  function makeRoom(T, scene, th) {
    var floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
    floor.receiveShadow = true; floor.position.set(3, 2.5, -0.001); scene.add(floor);
    var grid = new T.GridHelper(ROOM_W, ROOM_W, th.dark ? 0x59606a : 0xb7b2a6, th.dark ? 0x59606a : 0xb7b2a6);
    grid.rotation.x = Math.PI / 2; grid.scale.z = ROOM_H / ROOM_W; grid.position.set(ROOM_W / 2, ROOM_H / 2, 0.001);
    scene.add(grid);
    var wall = new T.MeshStandardMaterial({ color: th.dark ? 0x3a4049 : 0xcfcac0, roughness: 0.85 });
    [[ROOM_W / 2, -0.04, ROOM_W + 0.16, 0.08], [ROOM_W / 2, ROOM_H + 0.04, ROOM_W + 0.16, 0.08], [-0.04, ROOM_H / 2, 0.08, ROOM_H], [ROOM_W + 0.04, ROOM_H / 2, 0.08, ROOM_H]].forEach(function (p) {
      var m = new T.Mesh(new T.BoxGeometry(p[2], p[3], 0.45), wall); m.position.set(p[0], p[1], 0.225); m.castShadow = m.receiveShadow = true; scene.add(m);
    });
  }
  // the plan of that room in 2D: returns functions from metres to pixels
  function drawRoom(ctx, w, h, th) {
    var pad = 34, u = Math.min((w - 2 * pad) / ROOM_W, (h - 2 * pad) / ROOM_H);
    var ox = (w - ROOM_W * u) / 2, oy = (h + ROOM_H * u) / 2;
    function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
    ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace";
    for (var i = 0; i <= ROOM_W; i++) { ctx.beginPath(); ctx.moveTo(X(i), Y(0)); ctx.lineTo(X(i), Y(ROOM_H)); ctx.stroke(); ctx.textAlign = "center"; ctx.fillText(i, X(i), Y(0) + 14); }
    for (var j = 0; j <= ROOM_H; j++) { ctx.beginPath(); ctx.moveTo(X(0), Y(j)); ctx.lineTo(X(ROOM_W), Y(j)); ctx.stroke(); ctx.textAlign = "right"; ctx.fillText(j, X(0) - 6, Y(j) + 4); }
    ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.strokeRect(X(0), Y(ROOM_H), ROOM_W * u, ROOM_H * u);
    return { X: X, Y: Y, u: u };
  }
  function drawRoverTop(ctx, x, y, heading, r, th) {   // the robot seen from above, its front marked
    ctx.save(); ctx.translate(x, y); ctx.rotate(-heading);
    ctx.fillStyle = th.ink; ctx.fillRect(-r, -r * 0.7, r * 2, r * 1.4);
    ctx.fillStyle = th.accent; ctx.fillRect(r - 3, -r * 0.6, 4, r * 1.2);
    ctx.restore();
  }
  S.dock = {
    title: "How far is the dock?",
    aspect: 0.62,
    camera3d: { position: [2.2, -3.6, 5.2], target: [3, 2.4, 0] },
    controls: [
      { key: "rx", label: "robot x", min: 0, max: 6, step: 0.5, value: 1, unit: "m", digits: 1 },
      { key: "ry", label: "robot y", min: 0, max: 5, step: 0.5, value: 0.5, unit: "m", digits: 1 }
    ],
    readout: function (s) {
      var m = dockMaths(s);
      return "dx = " + trim(m.dx) + " &nbsp; dy = " + trim(m.dy) + " &nbsp; distance = std::sqrt(dx*dx + dy*dy) = <b>" + m.dist.toFixed(3) + " m</b>" +
        " &nbsp; direction = std::atan2(dy, dx) = " + (m.deg * Math.PI / 180).toFixed(3) + " rad (" + m.deg.toFixed(1) + "&deg;)";
    },
    draw2d: function (ctx, w, h, s, th) {
      var pad = 34, u = Math.min((w - 2 * pad) / ROOM_W, (h - 2 * pad) / ROOM_H);
      var ox = (w - ROOM_W * u) / 2, oy = (h + ROOM_H * u) / 2;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace";
      for (var i = 0; i <= ROOM_W; i++) { ctx.beginPath(); ctx.moveTo(X(i), Y(0)); ctx.lineTo(X(i), Y(ROOM_H)); ctx.stroke(); ctx.textAlign = "center"; ctx.fillText(i, X(i), Y(0) + 14); }
      for (var j = 0; j <= ROOM_H; j++) { ctx.beginPath(); ctx.moveTo(X(0), Y(j)); ctx.lineTo(X(ROOM_W), Y(j)); ctx.stroke(); ctx.textAlign = "right"; ctx.fillText(j, X(0) - 6, Y(j) + 4); }
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.strokeRect(X(0), Y(ROOM_H), ROOM_W * u, ROOM_H * u);
      var m = dockMaths(s);
      // dx along x, then dy up to the dock, then the straight line
      ctx.setLineDash([6, 5]); ctx.strokeStyle = th.dim; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X(s.rx), Y(s.ry)); ctx.lineTo(X(DOCK_X), Y(s.ry)); ctx.lineTo(X(DOCK_X), Y(DOCK_Y)); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = th.accent; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(X(s.rx), Y(s.ry)); ctx.lineTo(X(DOCK_X), Y(DOCK_Y)); ctx.stroke();
      ctx.fillStyle = th.ink; ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      if (Math.abs(m.dx) > 0.01) ctx.fillText("dx = " + trim(m.dx), (X(s.rx) + X(DOCK_X)) / 2, Y(s.ry) + (m.dy >= 0 ? 16 : -8));
      ctx.textAlign = m.dx >= 0 ? "left" : "right";
      if (Math.abs(m.dy) > 0.01) ctx.fillText("dy = " + trim(m.dy), X(DOCK_X) + (m.dx >= 0 ? 8 : -8), (Y(s.ry) + Y(DOCK_Y)) / 2);
      // the dock
      ctx.fillStyle = th.accent; ctx.fillRect(X(DOCK_X) - 12, Y(DOCK_Y) - 8, 24, 16);
      ctx.fillStyle = th.ink; ctx.textAlign = "center"; ctx.fillText("dock", X(DOCK_X), Y(DOCK_Y) - 14);
      // the robot, seen from above, turned to face the dock
      var a = Math.atan2(m.dy, m.dx), r = Math.max(9, u * 0.22);
      ctx.save(); ctx.translate(X(s.rx), Y(s.ry)); ctx.rotate(-a);
      ctx.fillStyle = th.ink; ctx.fillRect(-r, -r * 0.7, r * 2, r * 1.4);
      ctx.fillStyle = th.accent; ctx.fillRect(r - 3, -r * 0.6, 4, r * 1.2);
      ctx.restore();
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      // the dock: a base plate and an upright with a charging panel facing into the room
      var dark = new T.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.35, roughness: 0.45 });
      var glow = new T.MeshStandardMaterial({ color: new T.Color(th.accent), emissive: new T.Color(th.accent), emissiveIntensity: 0.35, roughness: 0.4 });
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var base = new T.Mesh(new Rounded(0.5, 0.4, 0.03, 3, 0.01), dark); base.position.set(DOCK_X, DOCK_Y, 0.015); base.receiveShadow = base.castShadow = true; scene.add(base);
      var post = new T.Mesh(new Rounded(0.4, 0.1, 0.32, 3, 0.02), dark); post.position.set(DOCK_X, DOCK_Y + 0.17, 0.19); post.castShadow = true; scene.add(post);
      var panel = new T.Mesh(new T.BoxGeometry(0.22, 0.01, 0.08), glow); panel.position.set(DOCK_X, DOCK_Y + 0.115, 0.22); scene.add(panel);
      // the two legs of the triangle (dashed in 2D, plain grey here) and the straight line
      var legMat = new T.MeshStandardMaterial({ color: th.dark ? 0x9aa3ad : 0x6f6a61, roughness: 0.8 });
      var lineMat = new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 });
      var legX = floorBar(T, legMat, 0.035), legY = floorBar(T, legMat, 0.035), line = floorBar(T, lineMat, 0.06);
      scene.add(legX); scene.add(legY); scene.add(line);
      var rover = makeRover(T, th.accent);
      scene.add(rover.group);
      return { rover: rover, legX: legX, legY: legY, line: line };
    },
    update3d: function (h, s) {
      var m = dockMaths(s);
      h.rover.group.position.set(s.rx, s.ry, 0);
      h.rover.group.rotation.z = Math.atan2(m.dy, m.dx);   // facing the dock, the way atan2 says
      h.legX.setEnds(s.rx, s.ry, DOCK_X, s.ry, 0.003);
      h.legY.setEnds(DOCK_X, s.ry, DOCK_X, DOCK_Y, 0.003);
      h.line.setEnds(s.rx, s.ry, DOCK_X, DOCK_Y, 0.004);
    }
  };

  // ---- lesson 1.7: stop, slow down or drive, chosen by an if / else if / else chain ----
  // The wall's face is at x = 5 m; the slider is the distance from the robot's front bumper to it.
  var OB_STOP = 0.5, OB_SLOW = 1.5, OB_WALL = 5.0, OB_NOSE = 0.31;
  var OB_COL = { stop: "#c2412d", slow: "#c98a12" };
  function obBranch(d) { return d < OB_STOP ? 0 : d < OB_SLOW ? 1 : 2; }
  S.obstacle = {
    title: "Stop, slow down, or drive",
    aspect: 0.46,
    camera3d: { position: [2.0, -3.3, 1.7], target: [3.5, 0, 0.25] },
    controls: [{ key: "distance", label: "distance to the wall", min: 0.05, max: 3.5, step: 0.05, value: 1.2, unit: "m", digits: 2 }],
    readout: function (s) {
      var b = obBranch(s.distance), lines = [
        "if (obstacle_m &lt; stop_m) { Stop }",
        "else if (obstacle_m &lt; slow_m) { Slow down }",
        "else { Drive at full speed }"];
      return "obstacle_m = " + s.distance.toFixed(2) + ", stop_m = 0.5, slow_m = 1.5<br>" + lines.map(function (l, i) {
        return i === b ? "<b>" + l + " &larr; runs</b>" : "<span style=\"opacity:.55\">" + l + "</span>";
      }).join("<br>");
    },
    draw2d: function (ctx, w, h, s, th) {
      var pad = 30, u = (w - 2 * pad) / 4.6, x0 = pad - 0.6 * u, y = h * 0.7;
      function X(x) { return x0 + x * u; }
      // the stop and slow zones on the floor, then the wall
      ctx.globalAlpha = 0.22; ctx.fillStyle = OB_COL.slow; ctx.fillRect(X(OB_WALL - OB_SLOW), y - 6, OB_SLOW * u - OB_STOP * u, 6);
      ctx.fillStyle = OB_COL.stop; ctx.fillRect(X(OB_WALL - OB_STOP), y - 6, OB_STOP * u, 6); ctx.globalAlpha = 1;
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(X(OB_WALL), y); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.fillRect(X(OB_WALL), y - h * 0.55, 14, h * 0.55);
      ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      ctx.fillStyle = OB_COL.stop; ctx.fillText("stop", X(OB_WALL - OB_STOP / 2), y + 16);
      ctx.fillStyle = OB_COL.slow; ctx.fillText("slow", X(OB_WALL - (OB_SLOW + OB_STOP) / 2), y + 16);
      ctx.fillStyle = th.dim; ctx.fillText("drive", X(OB_WALL - OB_SLOW - 0.8), y + 16);
      // the robot, its front bumper the slider's distance from the wall
      var nose = X(OB_WALL - s.distance), bw = 0.56 * u, bh = bw * 0.4, wr = bw * 0.17, bx = nose - bw;
      ctx.fillStyle = th.ink; ctx.fillRect(bx, y - wr * 2 - bh, bw, bh);
      [bx + bw * 0.2, bx + bw * 0.8].forEach(function (cx) { ctx.fillStyle = th.dim; ctx.beginPath(); ctx.arc(cx, y - wr, wr, 0, 7); ctx.fill(); });
      var b = obBranch(s.distance), col = b === 0 ? OB_COL.stop : b === 1 ? OB_COL.slow : th.accent;
      var by = y - wr * 2 - bh - 8;   // the sensor's beam, coloured by the branch taken
      ctx.fillStyle = col; ctx.fillRect(nose - bw * 0.35, by - 4, 10, 8);
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(nose - bw * 0.35 + 10, by); ctx.lineTo(X(OB_WALL), by); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = th.ink; ctx.font = "12px ui-monospace, Menlo, monospace";
      ctx.fillText(s.distance.toFixed(2) + " m", (nose + X(OB_WALL)) / 2, by - 8);
      ctx.font = "600 15px system-ui, sans-serif"; ctx.fillStyle = col; ctx.textAlign = "left";
      ctx.fillText(["Stop", "Slow down", "Drive at full speed"][b], pad, 24);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 5));
      function zone(len, colour) {
        var m = new T.Mesh(new T.PlaneGeometry(len, 1.3), decal(new T.MeshStandardMaterial({ color: new T.Color(colour), transparent: true, opacity: 0.32, roughness: 0.9 }), 2));
        m.receiveShadow = true; return m;
      }
      var zStop = zone(OB_STOP, OB_COL.stop); zStop.position.set(OB_WALL - OB_STOP / 2, 0, 0.0015); scene.add(zStop);
      var zSlow = zone(OB_SLOW - OB_STOP, OB_COL.slow); zSlow.position.set(OB_WALL - (OB_SLOW + OB_STOP) / 2, 0, 0.0015); scene.add(zSlow);
      var wall = new T.Mesh(new T.BoxGeometry(0.2, 2.4, 0.9), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.position.set(OB_WALL + 0.1, 0, 0.45); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var beamMat = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6, transparent: true, opacity: 0.75 });
      var beam = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1, 8), beamMat);
      beam.rotation.z = Math.PI / 2; scene.add(beam);
      var rover = makeRover(T, th.accent);
      scene.add(rover.group);
      return { rover: rover, beam: beam, mat: beamMat, accent: th.accent };
    },
    update3d: function (h, s, T) {
      var x = OB_WALL - s.distance - OB_NOSE;
      h.rover.group.position.x = x;
      h.rover.wheels.forEach(function (w) { w.rotation.y = x / h.rover.radius; });   // as if it had rolled there
      var from = x + 0.08 + 0.06, len = Math.max(0.001, OB_WALL - from);
      h.beam.scale.y = len; h.beam.position.set(from + len / 2, 0, 0.32);
      var b = obBranch(s.distance), c = new T.Color(b === 0 ? OB_COL.stop : b === 1 ? OB_COL.slow : h.accent);
      h.mat.color.copy(c); h.mat.emissive.copy(c);
    }
  };

  // ---- lesson 1.8: a control loop moves in fixed steps, and can only stop at the end of one ----
  // Runs the lesson's loop, while (position_m < target_m) position_m += speed * dt, with the same doubles.
  function loopSteps(s) {
    var p = 0, out = [];
    while (p < s.target && out.length < 2000) { p += s.speed * s.dt; out.push(p); }
    return out;
  }
  // where the robot is at a point t (0 to 1) of the animation: it moves smoothly from tick to tick
  function loopAt(st, t) {
    var f = t * st.length, k = Math.floor(f);
    if (k >= st.length) return { x: st[st.length - 1] || 0, shown: st.length };
    var a = k ? st[k - 1] : 0;
    return { x: a + (st[k] - a) * (f - k), shown: k };
  }
  S.steps = {
    title: "A control loop, one tick at a time",
    animate: true,
    aspect: 0.46,
    duration: function (s) { return Math.max(900, Math.min(6000, loopSteps(s).length * 280)); },
    camera3d: { position: [0.4, -2.6, 1.5], target: [1.4, 0, 0.1] },
    controls: [
      { key: "speed", label: "speed", min: 0.1, max: 1.0, step: 0.1, value: 0.3, unit: "m/s", digits: 1 },
      { key: "dt", label: "dt", min: 0.1, max: 2.0, step: 0.1, value: 1.0, unit: "s", digits: 1 },
      { key: "target", label: "target", min: 0.5, max: 4.0, step: 0.1, value: 1.0, unit: "m", digits: 1 }
    ],
    readout: function (s) {
      var st = loopSteps(s), end = st[st.length - 1], past = end - s.target;
      return "each tick moves speed &times; dt = " + (+(s.speed * s.dt).toFixed(3)) + " m &nbsp; ticks: <b>" + st.length + "</b> &nbsp; ended at <b>" +
        (+end.toFixed(3)) + " m</b>" + (past > 1e-9 ? ", <span class=\"over\">" + (+past.toFixed(3)) + " m past the target</span>" : ", exactly on the target");
    },
    draw2d: function (ctx, w, h, s, th) {
      var st = loopSteps(s), at = loopAt(st, s.t), span = 4.6, pad = 36, u = (w - 2 * pad) / span, y = h * 0.62;
      function X(x) { return pad + x * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(0), y); ctx.lineTo(X(span), y); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      for (var i = 0; i <= 4; i++) { ctx.fillRect(X(i) - 1, y, 2, 8); ctx.fillText(i + " m", X(i), y + 24); }
      // the target
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(s.target), y - h * 0.42); ctx.lineTo(X(s.target), y); ctx.stroke();
      ctx.fillStyle = th.ink; ctx.fillText("target", X(s.target), y - h * 0.42 - 6);
      // one mark per tick, where the loop's body left the robot
      for (var k = 0; k < at.shown; k++) {
        ctx.fillStyle = st[k] > s.target + 1e-9 ? "#c2412d" : th.accent;
        ctx.beginPath(); ctx.arc(X(st[k]), y, 4, 0, 7); ctx.fill();
      }
      var bw = Math.max(30, 0.56 * u), bh = bw * 0.4, wr = bw * 0.17, nose = X(at.x);
      ctx.fillStyle = th.ink; ctx.fillRect(nose - bw, y - wr * 2 - bh, bw, bh);
      [nose - bw * 0.8, nose - bw * 0.2].forEach(function (cx) { ctx.fillStyle = th.dim; ctx.beginPath(); ctx.arc(cx, y - wr, wr, 0, 7); ctx.fill(); });
      ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.fillText("the front of the robot is its position; a dot is the end of each tick", pad, 20);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 5));
      var post = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.6, 12), new T.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.4, roughness: 0.4 }));
      post.rotation.x = Math.PI / 2; post.castShadow = true; scene.add(post);
      var flag = new T.Mesh(new T.BoxGeometry(0.004, 0.16, 0.1), new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 }));
      flag.castShadow = true; scene.add(flag);
      var line = new T.Mesh(new T.PlaneGeometry(0.02, 1.3), decal(new T.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.8 }), 2));
      line.position.z = 0.0015; scene.add(line);
      var marks = new T.InstancedMesh(new T.CylinderGeometry(0.022, 0.022, 0.006, 20), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), 2000);
      marks.castShadow = false; marks.receiveShadow = true; scene.add(marks);
      var rover = makeRover(T, th.accent);
      scene.add(rover.group);
      return { rover: rover, post: post, flag: flag, line: line, marks: marks, accent: new T.Color(th.accent), over: new T.Color("#c2412d"), m: new T.Matrix4(), q: new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2) };
    },
    update3d: function (h, s, T) {
      var st = loopSteps(s), at = loopAt(st, s.t);
      h.post.position.set(s.target, 0.55, 0.3); h.flag.position.set(s.target, 0.63, 0.55); h.line.position.x = s.target;
      for (var k = 0; k < at.shown; k++) {
        h.m.compose(new T.Vector3(st[k], 0, 0.004), h.q, new T.Vector3(1, 1, 1));
        h.marks.setMatrixAt(k, h.m);
        h.marks.setColorAt(k, st[k] > s.target + 1e-9 ? h.over : h.accent);
      }
      h.marks.count = at.shown;
      h.marks.instanceMatrix.needsUpdate = true;
      if (h.marks.instanceColor) h.marks.instanceColor.needsUpdate = true;
      var cx = at.x - OB_NOSE;   // the robot's position is its front bumper
      h.rover.group.position.x = cx;
      h.rover.wheels.forEach(function (w) { w.rotation.y = cx / h.rover.radius; });
    }
  };

  // ---- lesson 1.9: one function, called once per waypoint with different arguments ----
  var WP_START = [0.6, 0.6], WP = [[2, 1], [3, 3.5], [5, 4], [5.4, 1.2]];
  function wpCalls() {   // what distance_to and heading_to_deg return for each leg of the route
    var out = [], at = WP_START;
    WP.forEach(function (p) {
      var dx = p[0] - at[0], dy = p[1] - at[1];
      out.push({ from: at, to: p, dist: Math.hypot(dx, dy), head: Math.atan2(dy, dx) });
      at = p;
    });
    return out;
  }
  // where the robot is part way through the first n calls: each leg turns first, then drives
  function wpPose(n, t) {
    var calls = wpCalls(), f = t * n, k = Math.min(n - 1, Math.floor(f)), g = f - k;
    if (n === 0) return { x: WP_START[0], y: WP_START[1], head: 0, done: 0 };
    if (t >= 1) { var c = calls[n - 1]; return { x: c.to[0], y: c.to[1], head: c.head, done: n }; }
    var c2 = calls[k], prev = k ? calls[k - 1].head : 0, turn = Math.atan2(Math.sin(c2.head - prev), Math.cos(c2.head - prev));
    if (g < 0.3) return { x: c2.from[0], y: c2.from[1], head: prev + turn * (g / 0.3), done: k };
    var d = (g - 0.3) / 0.7;
    return { x: c2.from[0] + (c2.to[0] - c2.from[0]) * d, y: c2.from[1] + (c2.to[1] - c2.from[1]) * d, head: c2.head, done: k };
  }
  S.waypoints = {
    title: "One function, called for each waypoint",
    animate: true,
    aspect: 0.62,
    duration: function (s) { return Math.max(900, s.calls * 1400); },
    camera3d: { position: [2.4, -3.8, 5.4], target: [3, 2.4, 0] },
    controls: [{ key: "calls", label: "calls made", min: 0, max: 4, step: 1, value: 4 }],
    readout: function (s) {
      var calls = wpCalls();
      if (!s.calls) return "No calls yet: the robot waits at (0.6, 0.6).";
      return calls.slice(0, s.calls).map(function (c) {
        var a = "(" + c.from.join(", ") + ", " + c.to.join(", ") + ")";
        return "distance_to" + a + " = <b>" + c.dist.toFixed(3) + "</b> &nbsp; heading_to_deg" + a + " = <b>" + (c.head * 180 / Math.PI).toFixed(1) + "</b>";
      }).join("<br>");
    },
    draw2d: function (ctx, w, h, s, th) {
      var R = drawRoom(ctx, w, h, th), X = R.X, Y = R.Y, calls = wpCalls(), pose = wpPose(s.calls, s.t);
      // the legs of the route: done in the accent colour, still to come dashed
      calls.forEach(function (c, i) {
        var done = i < pose.done || (i === pose.done && s.t >= 1 && i < s.calls);
        ctx.setLineDash(done ? [] : [6, 5]); ctx.strokeStyle = done ? th.accent : th.dim; ctx.lineWidth = done ? 3 : 1.5;
        ctx.beginPath(); ctx.moveTo(X(c.from[0]), Y(c.from[1])); ctx.lineTo(X(c.to[0]), Y(c.to[1])); ctx.stroke();
      });
      ctx.setLineDash([]);
      WP.forEach(function (p, i) {
        ctx.fillStyle = th.card; ctx.strokeStyle = th.ink; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 11, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = th.ink; ctx.font = "600 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(String(i + 1), X(p[0]), Y(p[1]) + 4);
      });
      drawRoverTop(ctx, X(pose.x), Y(pose.y), pose.head, Math.max(9, R.u * 0.2), th);
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var cone = new T.MeshStandardMaterial({ color: 0xd9622b, roughness: 0.6 }), white = new T.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.6 });
      WP.forEach(function (p) {   // a traffic cone at each waypoint
        var g = new T.Group(), base = new T.Mesh(new T.BoxGeometry(0.2, 0.2, 0.02), cone);
        base.position.z = 0.01; g.add(base);
        var c = new T.Mesh(new T.ConeGeometry(0.07, 0.3, 24), cone); c.rotation.x = Math.PI / 2; c.position.z = 0.17; g.add(c);
        var band = new T.Mesh(new T.CylinderGeometry(0.043, 0.052, 0.05, 24), white); band.rotation.x = Math.PI / 2; band.position.z = 0.19; g.add(band);
        g.traverse(function (m) { m.castShadow = true; });
        g.position.set(p[0] + 0.25, p[1] + 0.25, 0); scene.add(g);
      });
      var done = new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 });
      var todo = new T.MeshStandardMaterial({ color: th.dark ? 0x59606a : 0xa9a397, roughness: 0.8 });
      var legs = wpCalls().map(function (c) {
        var m = floorBar(T, todo, 0.05); m.setEnds(c.from[0], c.from[1], c.to[0], c.to[1], 0.003); scene.add(m); return m;
      });
      var rover = makeRover(T, th.accent);
      scene.add(rover.group);
      return { rover: rover, legs: legs, done: done, todo: todo };
    },
    update3d: function (h, s) {
      var pose = wpPose(s.calls, s.t), calls = wpCalls();
      h.legs.forEach(function (m, i) {
        var finished = i < pose.done || (s.t >= 1 && i < s.calls);
        m.material = finished ? h.done : h.todo;
        if (!finished && i === pose.done && i < s.calls) {   // the leg being driven: fill it up to the robot
          m.material = h.done; m.setEnds(calls[i].from[0], calls[i].from[1], pose.x, pose.y, 0.003);
        } else m.setEnds(calls[i].from[0], calls[i].from[1], calls[i].to[0], calls[i].to[1], 0.003);
      });
      h.rover.group.position.set(pose.x, pose.y, 0);
      h.rover.group.rotation.z = pose.head;
    }
  };

  // ---- lesson 2.1: a lidar scan is a vector of 360 distances; the index is the angle ----
  // The robot sits in the room of lesson 1.5 facing +x. Each reading is a real ray cast against
  // the walls, two crates and a pillar, at the lidar's height.
  var LD_POS = [2.4, 2.2], LD_MAX = 8;
  var LD_BOXES = [[3.7, 2.35, 0.6, 0.5], [0.9, 3.9, 0.8, 0.45]];   // centre x, centre y, size x, size y
  var LD_PILLAR = [3.4, 0.9, 0.22];                                 // centre x, centre y, radius
  function rayBox(ox, oy, dx, dy, b) {   // the slab method: distance along the ray to an axis-aligned box, or Infinity
    var lo = -Infinity, hi = Infinity, o = [ox, oy], d = [dx, dy], mn = [b[0] - b[2] / 2, b[1] - b[3] / 2], mx = [b[0] + b[2] / 2, b[1] + b[3] / 2];
    for (var k = 0; k < 2; k++) {
      if (Math.abs(d[k]) < 1e-12) { if (o[k] < mn[k] || o[k] > mx[k]) return Infinity; continue; }
      var t1 = (mn[k] - o[k]) / d[k], t2 = (mx[k] - o[k]) / d[k];
      lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2));
    }
    return hi >= Math.max(lo, 0) && lo > 0 ? lo : Infinity;
  }
  function rayCircle(ox, oy, dx, dy, c) {
    var fx = ox - c[0], fy = oy - c[1], b = fx * dx + fy * dy, q = fx * fx + fy * fy - c[2] * c[2], disc = b * b - q;
    if (disc < 0) return Infinity;
    var t = -b - Math.sqrt(disc);
    return t > 0 ? t : Infinity;
  }
  var LD_SCAN = null;
  function lidarScan() {
    if (LD_SCAN) return LD_SCAN;
    LD_SCAN = [];
    for (var i = 0; i < 360; i++) {
      var a = i * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), ox = LD_POS[0], oy = LD_POS[1];
      var t = Math.min(dx > 0 ? (ROOM_W - ox) / dx : dx < 0 ? -ox / dx : Infinity, dy > 0 ? (ROOM_H - oy) / dy : dy < 0 ? -oy / dy : Infinity);
      LD_BOXES.forEach(function (b) { t = Math.min(t, rayBox(ox, oy, dx, dy, b)); });
      t = Math.min(t, rayCircle(ox, oy, dx, dy, LD_PILLAR), LD_MAX);
      LD_SCAN.push(Math.round(t * 1000) / 1000);   // a real lidar reports to the millimetre
    }
    return LD_SCAN;
  }
  function lidarNearest() { var s = lidarScan(), k = 0; for (var i = 1; i < 360; i++) if (s[i] < s[k]) k = i; return k; }
  S.lidar = {
    title: "A lidar scan: 360 readings, one per degree",
    aspect: 0.62,
    camera3d: { position: [1.0, -2.6, 4.4], target: [2.8, 2.3, 0] },
    controls: [{ key: "index", label: "index i", min: 0, max: 359, step: 1, value: 90 }],
    readout: function (s) {
      var sc = lidarScan(), k = lidarNearest();
      return "scan[" + s.index + "] = <b>" + sc[s.index].toFixed(3) + " m</b>, the ray at " + s.index + "&deg; &nbsp; &nbsp; nearest: scan[" + k + "] = " + sc[k].toFixed(3) + " m &nbsp; &nbsp; scan.size() = 360";
    },
    draw2d: function (ctx, w, h, s, th) {
      var sc = lidarScan(), k = lidarNearest();
      // the room on the left, the scan as a plot on the right
      var rw = w * 0.5, pad = 26, u = Math.min((rw - 2 * pad) / ROOM_W, (h - 2 * pad) / ROOM_H), ox = pad, oy = (h + ROOM_H * u) / 2;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.strokeRect(X(0), Y(ROOM_H), ROOM_W * u, ROOM_H * u);
      ctx.fillStyle = th.dim;
      LD_BOXES.forEach(function (b) { ctx.fillRect(X(b[0] - b[2] / 2), Y(b[1] + b[3] / 2), b[2] * u, b[3] * u); });
      ctx.beginPath(); ctx.arc(X(LD_PILLAR[0]), Y(LD_PILLAR[1]), LD_PILLAR[2] * u, 0, 7); ctx.fill();
      ctx.globalAlpha = 0.25; ctx.strokeStyle = th.accent; ctx.lineWidth = 1;
      for (var i = 0; i < 360; i += 2) {
        var a = i * Math.PI / 180; ctx.beginPath(); ctx.moveTo(X(LD_POS[0]), Y(LD_POS[1]));
        ctx.lineTo(X(LD_POS[0] + Math.cos(a) * sc[i]), Y(LD_POS[1] + Math.sin(a) * sc[i])); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.fillStyle = th.accent;
      for (var j = 0; j < 360; j++) { var b2 = j * Math.PI / 180; ctx.fillRect(X(LD_POS[0] + Math.cos(b2) * sc[j]) - 1, Y(LD_POS[1] + Math.sin(b2) * sc[j]) - 1, 2, 2); }
      function ray(idx, col, wdt) {
        var a = idx * Math.PI / 180; ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.beginPath(); ctx.moveTo(X(LD_POS[0]), Y(LD_POS[1]));
        ctx.lineTo(X(LD_POS[0] + Math.cos(a) * sc[idx]), Y(LD_POS[1] + Math.sin(a) * sc[idx])); ctx.stroke();
      }
      ray(k, "#c2412d", 2); ray(s.index, th.ink, 2.5);
      drawRoverTop(ctx, X(LD_POS[0]), Y(LD_POS[1]), 0, Math.max(8, u * 0.2), th);
      // the plot: index along the bottom, distance up the side
      var px = rw + 30, pw = w - px - 14, py = 20, ph = h - 58, maxd = 6;
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(px, py, pw, ph);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      [0, 90, 180, 270, 359].forEach(function (t) { ctx.fillText(t, px + t / 359 * pw, py + ph + 14); });
      ctx.fillText("index i (degrees)", px + pw / 2, py + ph + 30);
      ctx.textAlign = "right"; [0, 2, 4, 6].forEach(function (d) { ctx.fillText(d + " m", px - 4, py + ph - d / maxd * ph + 4); });
      ctx.fillStyle = th.accent;
      for (var n = 0; n < 360; n++) { var bh = Math.min(sc[n], maxd) / maxd * ph; ctx.fillRect(px + n / 360 * pw, py + ph - bh, Math.max(1, pw / 360), bh); }
      function mark(idx, col) { var x = px + idx / 360 * pw; ctx.fillStyle = col; ctx.fillRect(x - 1, py, 3, ph); }
      mark(k, "#c2412d"); mark(s.index, th.ink);
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var crate = new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 });
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      LD_BOXES.forEach(function (b) {
        var m = new T.Mesh(new Rounded(b[2], b[3], 0.5, 3, 0.015), crate); m.position.set(b[0], b[1], 0.25); m.castShadow = m.receiveShadow = true; scene.add(m);
      });
      var pil = new T.Mesh(new T.CylinderGeometry(LD_PILLAR[2], LD_PILLAR[2], 1.2, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x9aa3ad : 0xdedbd2, roughness: 0.7 }));
      pil.rotation.x = Math.PI / 2; pil.position.set(LD_PILLAR[0], LD_PILLAR[1], 0.6); pil.castShadow = pil.receiveShadow = true; scene.add(pil);
      // all 360 rays as faint lines, and a point where each one hit
      var sc = lidarScan(), z = 0.33, lp = [], hp = [];
      for (var i = 0; i < 360; i++) {
        var a = i * Math.PI / 180, hx = LD_POS[0] + Math.cos(a) * sc[i], hy = LD_POS[1] + Math.sin(a) * sc[i];
        lp.push(LD_POS[0], LD_POS[1], z, hx, hy, z); hp.push(hx, hy, z);
      }
      var lg = new T.BufferGeometry(); lg.setAttribute("position", new T.Float32BufferAttribute(lp, 3));
      scene.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.18 })));
      var pg = new T.BufferGeometry(); pg.setAttribute("position", new T.Float32BufferAttribute(hp, 3));
      scene.add(new T.Points(pg, new T.PointsMaterial({ color: new T.Color(th.accent), size: 0.045 })));
      function beam(col) {
        var m = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 1, 8), new T.MeshStandardMaterial({ color: new T.Color(col), emissive: new T.Color(col), emissiveIntensity: 0.5 }));
        scene.add(m); return m;
      }
      var chosen = beam(th.dark ? "#ffffff" : "#17191c"), near = beam("#c2412d");
      var rover = makeRover(T, th.accent);
      rover.group.position.set(LD_POS[0] - 0.08, LD_POS[1], 0);   // its lidar, 0.08 m ahead of centre, sits on LD_POS
      scene.add(rover.group);
      function place(m, idx) {
        var a = idx * Math.PI / 180, d = sc[idx];
        m.scale.y = d; m.rotation.set(0, 0, a - Math.PI / 2);
        m.position.set(LD_POS[0] + Math.cos(a) * d / 2, LD_POS[1] + Math.sin(a) * d / 2, z);
      }
      place(near, lidarNearest());
      return { chosen: chosen, place: place };
    },
    update3d: function (h, s) { h.place(h.chosen, s.index); }
  };

  // ---- lesson 2.2: commands arrive as text; find(' ') and substr take each line apart ----
  var CMD_LINES = ["MOVE 1.5", "TURN 90", "MOVE 1.2", "TURN -45", "MOVE 0.9", "STOP"];
  var CMD_START = { x: 0.8, y: 1.0, head: 0 };
  function cmdParse(line) {
    var sp = line.indexOf(" ");
    return { space: sp, word: sp < 0 ? line : line.slice(0, sp), rest: sp < 0 ? "" : line.slice(sp + 1) };
  }
  function cmdPoses() {   // the pose after each line: [start, after line 1, after line 2, ...]
    var p = { x: CMD_START.x, y: CMD_START.y, head: CMD_START.head }, out = [p];
    CMD_LINES.forEach(function (l) {
      var c = cmdParse(l), v = parseFloat(c.rest), q = { x: p.x, y: p.y, head: p.head };
      if (c.word === "MOVE") { q.x += Math.cos(p.head) * v; q.y += Math.sin(p.head) * v; }
      if (c.word === "TURN") q.head += v * Math.PI / 180;
      out.push(q); p = q;
    });
    return out;
  }
  function cmdPose(n, t) {   // part way through running the first n lines
    var ps = cmdPoses();
    if (t >= 1 || n === 0) return ps[n];
    var f = t * n, k = Math.floor(f), g = f - k, a = ps[k], b = ps[k + 1];
    return { x: a.x + (b.x - a.x) * g, y: a.y + (b.y - a.y) * g, head: a.head + (b.head - a.head) * g, line: k };
  }
  S.commands = {
    title: "Taking a command apart",
    animate: true,
    aspect: 0.66,
    duration: function (s) { return Math.max(900, s.line * 1100); },
    camera3d: { position: [1.0, -2.6, 3.4], target: [2.4, 2.0, 0] },
    controls: [{ key: "line", label: "lines run", min: 1, max: 6, step: 1, value: 2 }],
    readout: function (s) {
      var l = CMD_LINES[s.line - 1], c = cmdParse(l);
      return "line = \"" + l + "\" &nbsp; line.find(' ') = <b>" + (c.space < 0 ? "npos" : c.space) + "</b> &nbsp; word = <b>\"" + c.word + "\"</b>" +
        (c.space < 0 ? " &nbsp; (no space: the whole line is the command)" : " &nbsp; rest = <b>\"" + c.rest + "\"</b>");
    },
    draw2d: function (ctx, w, h, s, th) {
      var l = CMD_LINES[s.line - 1], c = cmdParse(l), box = Math.min(40, (w - 40) / 12), x0 = 20, y0 = 16;
      ctx.font = "600 " + Math.round(box * 0.5) + "px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      for (var i = 0; i < l.length; i++) {
        var inWord = i < (c.space < 0 ? l.length : c.space), isSpace = i === c.space, bx = x0 + i * box;
        ctx.fillStyle = isSpace ? th.accent : th.card; ctx.globalAlpha = isSpace ? 0.35 : 1; ctx.fillRect(bx, y0, box - 4, box); ctx.globalAlpha = 1;
        ctx.strokeStyle = inWord ? th.ink : isSpace ? th.accent : "#c98a12"; ctx.lineWidth = 2; ctx.strokeRect(bx, y0, box - 4, box);
        ctx.fillStyle = th.ink; ctx.fillText(isSpace ? "␣" : l[i], bx + (box - 4) / 2, y0 + box * 0.68);
        ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.fillText(String(i), bx + (box - 4) / 2, y0 + box + 14);
        ctx.font = "600 " + Math.round(box * 0.5) + "px ui-monospace, Menlo, monospace";
      }
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace";
      var tx = x0 + Math.max(l.length, 8) * box + 14;
      ctx.fillStyle = th.ink; ctx.fillText("substr(0, " + (c.space < 0 ? "npos" : c.space) + ") = \"" + c.word + "\"", tx, y0 + 14);
      ctx.fillStyle = "#c98a12"; if (c.space >= 0) ctx.fillText("substr(" + (c.space + 1) + ") = \"" + c.rest + "\"", tx, y0 + 34);
      // the room, smaller, below: the path so far and the robot
      var top = y0 + box + 30, rh = h - top - 8, u = Math.min((w - 60) / ROOM_W, rh / ROOM_H), ox = (w - ROOM_W * u) / 2, oy = top + ROOM_H * u;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1;
      for (var gx = 0; gx <= ROOM_W; gx++) { ctx.beginPath(); ctx.moveTo(X(gx), Y(0)); ctx.lineTo(X(gx), Y(ROOM_H)); ctx.stroke(); }
      for (var gy = 0; gy <= ROOM_H; gy++) { ctx.beginPath(); ctx.moveTo(X(0), Y(gy)); ctx.lineTo(X(ROOM_W), Y(gy)); ctx.stroke(); }
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.strokeRect(X(0), Y(ROOM_H), ROOM_W * u, ROOM_H * u);
      var ps = cmdPoses(), pose = cmdPose(s.line, s.t);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(ps[0].x), Y(ps[0].y));
      var upto = s.t >= 1 ? s.line : pose.line;
      for (var k = 1; k <= upto; k++) ctx.lineTo(X(ps[k].x), Y(ps[k].y));
      ctx.lineTo(X(pose.x), Y(pose.y)); ctx.stroke();
      drawRoverTop(ctx, X(pose.x), Y(pose.y), pose.head, Math.max(8, u * 0.2), th);
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var mat = new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 });
      var legs = []; for (var i = 0; i < CMD_LINES.length; i++) { var m = floorBar(T, mat, 0.05); scene.add(m); legs.push(m); }
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      // the command being run, written on a small board that floats above the robot
      var c = document.createElement("canvas"); c.width = 512; c.height = 128;
      var tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
      var sign = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false })); sign.scale.set(0.9, 0.225, 1); scene.add(sign);
      return { rover: rover, legs: legs, sign: sign, canvas: c, tex: tex, th: th, shown: null };
    },
    update3d: function (h, s) {
      var ps = cmdPoses(), pose = cmdPose(s.line, s.t), upto = s.t >= 1 ? s.line : pose.line;
      h.legs.forEach(function (m, i) {
        if (i < upto) m.setEnds(ps[i].x, ps[i].y, ps[i + 1].x, ps[i + 1].y, 0.003);
        else if (i === upto && s.t < 1) m.setEnds(ps[i].x, ps[i].y, pose.x, pose.y, 0.003);
        else m.visible = false;
      });
      h.rover.group.position.set(pose.x, pose.y, 0); h.rover.group.rotation.z = pose.head;
      var text = CMD_LINES[s.t >= 1 ? s.line - 1 : pose.line];
      if (text !== h.shown) {
        var x = h.canvas.getContext("2d"); x.clearRect(0, 0, 512, 128);
        x.fillStyle = h.th.dark ? "#2b3036" : "#ffffff"; x.fillRect(8, 8, 496, 112);
        x.strokeStyle = h.th.accent; x.lineWidth = 6; x.strokeRect(8, 8, 496, 112);
        x.fillStyle = h.th.dark ? "#e8eaed" : "#17191c"; x.font = "600 64px ui-monospace, Menlo, monospace"; x.textAlign = "center"; x.fillText(text, 256, 86);
        h.tex.needsUpdate = true; h.shown = text;
      }
      h.sign.position.set(pose.x, pose.y, 0.75);
    }
  };

  // ---- lesson 2.3: a Pose struct, and where move_forward(p, d) puts the robot ----
  function poseAfter(s) {
    var h = s.heading * Math.PI / 180;
    return { x: s.x + Math.cos(h) * s.d, y: s.y + Math.sin(h) * s.d, h: h };
  }
  function fmt(v) { return String(+v.toFixed(3)); }
  S.pose = {
    title: "A Pose, and move_forward",
    aspect: 0.62,
    camera3d: { position: [2.2, -3.6, 5.0], target: [3, 2.3, 0] },
    controls: [
      { key: "x", label: "p.x", min: 0.5, max: 5.5, step: 0.1, value: 1.5, unit: "m", digits: 1 },
      { key: "y", label: "p.y", min: 0.5, max: 4.5, step: 0.1, value: 1.5, unit: "m", digits: 1 },
      { key: "heading", label: "heading", min: -180, max: 180, step: 5, value: 30, unit: "deg" },
      { key: "d", label: "distance d", min: 0, max: 3, step: 0.1, value: 1.5, unit: "m", digits: 1 }
    ],
    readout: function (s) {
      var q = poseAfter(s);
      return "Pose p{" + fmt(s.x) + ", " + fmt(s.y) + ", " + fmt(q.h) + "} &nbsp; (heading " + s.heading + "&deg;)<br>" +
        "move_forward(p, " + fmt(s.d) + ") = <b>Pose{" + fmt(q.x) + ", " + fmt(q.y) + ", " + fmt(q.h) + "}</b>" +
        " &nbsp; x changes by cos(h)&times;d = " + fmt(q.x - s.x) + ", y by sin(h)&times;d = " + fmt(q.y - s.y);
    },
    draw2d: function (ctx, w, h, s, th) {
      var R = drawRoom(ctx, w, h, th), X = R.X, Y = R.Y, q = poseAfter(s);
      ctx.setLineDash([6, 5]); ctx.strokeStyle = th.dim; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(s.x), Y(s.y)); ctx.lineTo(X(q.x), Y(s.y)); ctx.lineTo(X(q.x), Y(q.y)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      if (Math.abs(q.x - s.x) > 0.15) ctx.fillText("cos(h)·d", (X(s.x) + X(q.x)) / 2, Y(s.y) + (q.y >= s.y ? 15 : -7));
      if (Math.abs(q.y - s.y) > 0.15) { ctx.textAlign = q.x >= s.x ? "left" : "right"; ctx.fillText("sin(h)·d", X(q.x) + (q.x >= s.x ? 6 : -6), (Y(s.y) + Y(q.y)) / 2); }
      ctx.strokeStyle = th.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(s.x), Y(s.y)); ctx.lineTo(X(q.x), Y(q.y)); ctx.stroke();
      var r = Math.max(9, R.u * 0.2);
      ctx.globalAlpha = 0.4; drawRoverTop(ctx, X(q.x), Y(q.y), q.h, r, th); ctx.globalAlpha = 1;
      drawRoverTop(ctx, X(s.x), Y(s.y), q.h, r, th);
      ctx.fillStyle = th.ink; ctx.textAlign = "center"; ctx.font = "12px ui-monospace, Menlo, monospace";
      ctx.fillText("p", X(s.x), Y(s.y) - r - 8); ctx.fillText("move_forward(p, d)", X(q.x), Y(q.y) - r - 8);
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var leg = new T.MeshStandardMaterial({ color: th.dark ? 0x9aa3ad : 0x6f6a61, roughness: 0.8 });
      var acc = new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 });
      var lx = floorBar(T, leg, 0.03), ly = floorBar(T, leg, 0.03), path = floorBar(T, acc, 0.06);
      scene.add(lx); scene.add(ly); scene.add(path);
      var rover = makeRover(T, th.accent), ghost = makeRover(T, th.accent);
      ghost.group.traverse(function (m) {   // the pose move_forward returns, drawn as a see-through robot
        if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.35; m.material.depthWrite = false; }
        m.castShadow = false;
      });
      scene.add(rover.group); scene.add(ghost.group);
      return { rover: rover, ghost: ghost, lx: lx, ly: ly, path: path };
    },
    update3d: function (h, s) {
      var q = poseAfter(s);
      h.rover.group.position.set(s.x, s.y, 0); h.rover.group.rotation.z = q.h;
      h.ghost.group.position.set(q.x, q.y, 0.001); h.ghost.group.rotation.z = q.h;
      h.ghost.group.visible = s.d > 0.05;
      h.lx.setEnds(s.x, s.y, q.x, s.y, 0.003); h.ly.setEnds(q.x, s.y, q.x, q.y, 0.003); h.path.setEnds(s.x, s.y, q.x, q.y, 0.004);
    }
  };

  // ---- lesson 2.4: a state machine, as a diagram and as the robot doing what each state means ----
  var SM_EVENTS = ["Start", "ObstacleSeen", "PathClear", "BatteryLow", "Charged", "Start", "EStopPressed", "Start", "Reset"];
  var SM_AFTER = ["Idle", "Driving", "Avoiding", "Driving", "Charging", "Idle", "Driving", "EStop", "EStop", "Idle"];
  var SM_COL = { Idle: "#8a9098", Driving: "#0b7a5c", Avoiding: "#c98a12", Charging: "#2f6fd0", EStop: "#c2412d" };
  // where the robot is after each event (x, y, heading in degrees)
  // The robot reaches the dock while Driving, so Charging (motors 0) does not move, as motor_speed says.
  var SM_POSE = [[1.0, 1.0, 0], [2.4, 1.0, 0], [3.0, 1.75, 50], [4.6, 1.75, 0], [4.6, 1.75, 0], [4.6, 1.75, 0],
                 [4.6, 3.3, 90], [4.6, 3.3, 90], [4.6, 3.3, 90], [4.6, 3.3, 90]];
  function smPose(n, t) {   // part way through the first n events: turn first, then drive
    function P(k) { return { x: SM_POSE[k][0], y: SM_POSE[k][1], h: SM_POSE[k][2] * Math.PI / 180 }; }
    if (t >= 1 || n === 0) return P(n);
    var f = t * n, k = Math.floor(f), g = f - k, a = P(k), b = P(k + 1);
    var moving = Math.hypot(b.x - a.x, b.y - a.y) > 1e-6, travel = moving ? Math.atan2(b.y - a.y, b.x - a.x) : b.h;
    var turn1 = Math.atan2(Math.sin(travel - a.h), Math.cos(travel - a.h)), turn2 = Math.atan2(Math.sin(b.h - travel), Math.cos(b.h - travel));
    if (g < 0.25) return { x: a.x, y: a.y, h: a.h + turn1 * g / 0.25 };
    if (g < 0.85) { var d = (g - 0.25) / 0.6; return { x: a.x + (b.x - a.x) * d, y: a.y + (b.y - a.y) * d, h: travel }; }
    return { x: b.x, y: b.y, h: travel + turn2 * (g - 0.85) / 0.15 };
  }
  S.states = {
    title: "A state machine",
    animate: true,
    aspect: 0.6,
    duration: function (s) { return Math.max(900, s.events * 1000); },
    camera3d: { position: [1.6, -3.4, 5.2], target: [3.2, 2.4, 0] },
    controls: [{ key: "events", label: "events so far", min: 0, max: 9, step: 1, value: 4 }],
    readout: function (s) {
      var st = SM_AFTER[s.events];
      if (!s.events) return "state = <b>RobotState::Idle</b>, waiting for an event";
      var before = SM_AFTER[s.events - 1], e = SM_EVENTS[s.events - 1];
      return "next_state(RobotState::" + before + ", Event::" + e + ") = <b>RobotState::" + st + "</b>" + (before === st ? " &nbsp; (ignored: no rule for this event in this state)" : "") +
        " &nbsp; motors " + (st === "Driving" ? "0.8" : st === "Avoiding" ? "0.3" : "0") + " m/s";
    },
    draw2d: function (ctx, w, h, s, th) {
      var dw = w * 0.68, cur = SM_AFTER[s.events], prev = s.events ? SM_AFTER[s.events - 1] : null;
      var N = { Idle: [0.14, 0.62], Driving: [0.5, 0.62], Avoiding: [0.86, 0.28], Charging: [0.86, 0.9], EStop: [0.14, 0.2] };
      function P(n) { return [N[n][0] * dw, N[n][1] * h * 0.86 + h * 0.02]; }
      var R = Math.min(46, dw * 0.09);
      function arrow(a, b, label, bend) {
        var p = P(a), q = P(b), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
        var cx = mx - dy / L * bend, cy = my + dx / L * bend, lit = prev === a && cur === b;
        var a0 = Math.atan2(cy - p[1], cx - p[0]), a1 = Math.atan2(q[1] - cy, q[0] - cx);
        var sx = p[0] + Math.cos(a0) * R, sy = p[1] + Math.sin(a0) * R, ex = q[0] - Math.cos(a1) * (R + 4), ey = q[1] - Math.sin(a1) * (R + 4);
        ctx.strokeStyle = lit ? th.ink : th.dim; ctx.lineWidth = lit ? 3 : 1.5;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.moveTo(ex, ey);
        ctx.lineTo(ex - Math.cos(a1 - 0.4) * 10, ey - Math.sin(a1 - 0.4) * 10); ctx.lineTo(ex - Math.cos(a1 + 0.4) * 10, ey - Math.sin(a1 + 0.4) * 10); ctx.fill();
        ctx.font = (lit ? "600 " : "") + "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center"; ctx.fillStyle = lit ? th.ink : th.dim;
        var side = bend >= 0 ? 1 : -1;   // the label sits on the outside of the curve
        ctx.fillText(label, (mx + cx) / 2 - dy / L * 11 * side, (my + cy) / 2 + dx / L * 11 * side + 4);
      }
      arrow("Idle", "Driving", "Start", 0); arrow("Driving", "Avoiding", "ObstacleSeen", 18); arrow("Avoiding", "Driving", "PathClear", 18);
      arrow("Driving", "Charging", "BatteryLow", -18); arrow("Charging", "Idle", "Charged", -40); arrow("EStop", "Idle", "Reset", 0);
      Object.keys(N).forEach(function (n) {
        var p = P(n), on = n === cur;
        ctx.fillStyle = on ? SM_COL[n] : th.card; ctx.strokeStyle = SM_COL[n]; ctx.lineWidth = on ? 3 : 2;
        ctx.beginPath(); ctx.arc(p[0], p[1], R, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = on ? "#ffffff" : th.ink; ctx.font = "600 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(n, p[0], p[1] + 4);
      });
      var e = P("EStop"); ctx.fillStyle = SM_COL.EStop; ctx.font = "11px ui-monospace, Menlo, monospace";
      ctx.fillText("EStopPressed: from any state", e[0] + R + 80, e[1] - R + 6);
      // the events, in order, with the one just handled marked
      var x0 = dw + 18, lh = Math.min(22, (h - 30) / 10);
      ctx.textAlign = "left"; ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.fillText("events", x0, 18);
      SM_EVENTS.forEach(function (ev, i) {
        var done = i < s.events, last = i === s.events - 1, ign = SM_AFTER[i] === SM_AFTER[i + 1];
        ctx.fillStyle = last ? th.ink : done ? th.dim : th.line; ctx.font = (last ? "600 " : "") + "12px ui-monospace, Menlo, monospace";
        ctx.fillText((last ? "> " : "  ") + ev + (done && ign ? " (ignored)" : ""), x0, 40 + i * lh);
      });
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var crate = new T.Mesh(new Rounded(0.5, 0.6, 0.5, 3, 0.015), new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 }));
      crate.position.set(3.3, 0.95, 0.25); crate.castShadow = crate.receiveShadow = true; scene.add(crate);
      var dark = new T.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.35, roughness: 0.45 });
      var base = new T.Mesh(new Rounded(0.4, 0.5, 0.03, 3, 0.01), dark); base.position.set(5.12, 1.75, 0.015); base.receiveShadow = true; scene.add(base);
      var post = new T.Mesh(new Rounded(0.1, 0.4, 0.32, 3, 0.02), dark); post.position.set(5.29, 1.75, 0.19); post.castShadow = true; scene.add(post);
      var panelMat = new T.MeshStandardMaterial({ color: 0x2f6fd0, emissive: 0x2f6fd0, emissiveIntensity: 0.3, roughness: 0.4 });
      var panel = new T.Mesh(new T.BoxGeometry(0.01, 0.22, 0.08), panelMat); panel.position.set(5.235, 1.75, 0.22); scene.add(panel);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var lightMat = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.3 });
      var beacon = new T.Mesh(new T.SphereGeometry(0.035, 24, 16), lightMat); beacon.position.set(-0.16, 0, 0.31); rover.group.add(beacon);
      return { rover: rover, mat: lightMat, panel: panelMat };
    },
    update3d: function (h, s, T) {
      var p = smPose(s.events, s.t), k = s.t >= 1 ? s.events : Math.min(s.events, Math.floor(s.t * s.events) + 1);
      h.rover.group.position.set(p.x, p.y, 0); h.rover.group.rotation.z = p.h;
      var c = new T.Color(SM_COL[SM_AFTER[k]]); h.mat.color.copy(c); h.mat.emissive.copy(c);
      h.panel.emissiveIntensity = SM_AFTER[k] === "Charging" ? 1.0 : 0.3;
    }
  };

  // ---- lesson 3.1: a Motor class that ramps towards its target, as its update() does ----
  var RP_DT = 0.1, RP_TICKS = 25, RP_X0 = 2.5;
  function rampRun(s) {   // the same arithmetic as the lesson's Motor::update, tick by tick
    var speed = 0, x = RP_X0, out = [{ t: 0, v: 0, x: x }], tgt = Math.max(-1, Math.min(1, s.target));
    for (var k = 1; k <= RP_TICKS; k++) {
      var step = tgt - speed, mx = s.accel * RP_DT;
      if (step > mx) step = mx; if (step < -mx) step = -mx;
      speed += step; x += speed * RP_DT;
      out.push({ t: k * RP_DT, v: speed, x: x });
    }
    return out;
  }
  function rampAt(run, t) { return run[Math.min(RP_TICKS, Math.floor(t * RP_TICKS + 1e-9))]; }
  S.ramp = {
    title: "A motor that ramps to its target",
    animate: true,
    aspect: 0.56,
    duration: function () { return 2500; },
    camera3d: { position: [1.4, -3.0, 1.6], target: [2.6, 0, 0.15] },
    follow: function (h) { return [h.rover.group.position.x, 0, 0.15]; },
    controls: [
      { key: "target", label: "set_target", min: -1, max: 1, step: 0.1, value: 1, unit: "m/s", digits: 1 },
      { key: "accel", label: "max_accel_", min: 0.5, max: 4, step: 0.5, value: 2, unit: "m/s²", digits: 1 }
    ],
    readout: function (s) {
      var run = rampRun(s), now = rampAt(run, s.t), reach = null;
      for (var k = 0; k < run.length; k++) if (Math.abs(run[k].v - s.target) < 1e-9) { reach = run[k].t; break; }
      return "t = " + now.t.toFixed(1) + " s &nbsp; speed() = <b>" + (+now.v.toFixed(3)) + " m/s</b> &nbsp; each update(0.1) may change it by at most " +
        (+(s.accel * RP_DT).toFixed(2)) + " m/s" + (reach !== null ? " &nbsp; reaches the target after " + reach.toFixed(1) + " s" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = rampRun(s), now = rampAt(run, s.t), k = Math.round(now.t / RP_DT);
      // the graph: speed against time
      var gx = 60, gy = 16, gw = w - gx - 20, gh = h * 0.55;
      function GX(t) { return gx + t / (RP_TICKS * RP_DT) * gw; } function GY(v) { return gy + gh / 2 - v / 1.1 * gh / 2; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.beginPath(); ctx.moveTo(gx, GY(0)); ctx.lineTo(gx + gw, GY(0)); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [-1, 0, 1].forEach(function (v) { ctx.fillText(v + " m/s", gx - 6, GY(v) + 4); });
      ctx.textAlign = "center"; [0, 0.5, 1, 1.5, 2, 2.5].forEach(function (t) { ctx.fillText(t + " s", GX(t), gy + gh + 14); });
      ctx.setLineDash([6, 5]); ctx.strokeStyle = th.ink; ctx.beginPath(); ctx.moveTo(gx, GY(s.target)); ctx.lineTo(gx + gw, GY(s.target)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = th.ink; ctx.textAlign = "left"; ctx.fillText("target", gx + 6, GY(s.target) + (s.target >= 0 ? -6 : 14));
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(GX(0), GY(0));
      for (var i = 1; i <= k; i++) { ctx.lineTo(GX(run[i].t), GY(run[i - 1].v)); ctx.lineTo(GX(run[i].t), GY(run[i].v)); }
      ctx.stroke();
      ctx.fillStyle = th.accent; for (var j = 1; j <= k; j++) { ctx.beginPath(); ctx.arc(GX(run[j].t), GY(run[j].v), 2.5, 0, 7); ctx.fill(); }
      // the track below, and the robot on it
      var ty = h - 26, pad = 30, u = (w - 2 * pad) / 5;
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pad, ty); ctx.lineTo(pad + 5 * u, ty); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.textAlign = "center";
      for (var m = 0; m <= 5; m++) { ctx.fillRect(pad + m * u - 1, ty, 2, 6); ctx.fillText(m + " m", pad + m * u, ty + 18); }
      var bw = 0.56 * u, bh = bw * 0.36, wr = bw * 0.15, cx = pad + now.x * u;
      ctx.fillStyle = th.ink; ctx.fillRect(cx - bw / 2, ty - wr * 2 - bh, bw, bh);
      [cx - bw * 0.3, cx + bw * 0.3].forEach(function (c) { ctx.fillStyle = th.dim; ctx.beginPath(); ctx.arc(c, ty - wr, wr, 0, 7); ctx.fill(); });
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 5));
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      return { rover: rover };
    },
    update3d: function (h, s) {
      var now = rampAt(rampRun(s), s.t);
      h.rover.group.position.x = now.x;
      h.rover.wheels.forEach(function (w) { w.rotation.y = (now.x - RP_X0) / h.rover.radius; });
    }
  };

  // ---- lesson 3.2: a Heading class keeps its angle in (-180, 180], however far you turn ----
  function hdNorm(d) { while (d > 180) d -= 360; while (d <= -180) d += 360; return d; }
  function compassTexture(T, th) {   // a compass rose painted on the floor: 0 along +x, angles anticlockwise
    var n = 1024, c = document.createElement("canvas"); c.width = c.height = n;
    var x = c.getContext("2d"), m = n / 2;
    x.fillStyle = th.dark ? "#2a2f35" : "#f4f2ec"; x.beginPath(); x.arc(m, m, m - 4, 0, 7); x.fill();
    x.strokeStyle = th.dark ? "#59606a" : "#b7b2a6"; x.lineWidth = 6; x.stroke();
    x.fillStyle = th.dark ? "#aeb4bc" : "#5f5b53"; x.textAlign = "center"; x.textBaseline = "middle";
    for (var a = -170; a <= 180; a += 10) {
      var r = a * Math.PI / 180, big = a % 90 === 0, r0 = m - (big ? 90 : a % 30 === 0 ? 60 : 36);
      x.strokeStyle = x.fillStyle; x.lineWidth = big ? 8 : 4;
      x.beginPath(); x.moveTo(m + Math.cos(r) * r0, m - Math.sin(r) * r0); x.lineTo(m + Math.cos(r) * (m - 14), m - Math.sin(r) * (m - 14)); x.stroke();
      if (a % 30 === 0) { x.font = "600 " + (big ? 54 : 40) + "px system-ui, sans-serif"; x.fillText(String(a), m + Math.cos(r) * (m - 150), m - Math.sin(r) * (m - 150)); }
    }
    var tex = new T.CanvasTexture(c); tex.anisotropy = 8; tex.encoding = T.sRGBEncoding;
    return tex;
  }
  S.heading = {
    title: "A heading that stays in range",
    aspect: 0.56,
    camera3d: { position: [0.9, -2.6, 2.4], target: [0, 0, 0.1] },
    zoom: [0.8, 12],
    controls: [{ key: "raw", label: "angle given", min: -720, max: 720, step: 15, value: 450, unit: "deg" }],
    readout: function (s) {
      return "Heading h(" + s.raw + ".0); &nbsp; h.degrees() = <b>" + hdNorm(s.raw) + "</b> &nbsp; (" + s.raw + " is " +
        (Math.round((s.raw - hdNorm(s.raw)) / 360)) + " full turns from " + hdNorm(s.raw) + ")";
    },
    draw2d: function (ctx, w, h, s, th) {
      var cx = w * 0.32, cy = h * 0.5, R = Math.min(h * 0.42, w * 0.28), norm = hdNorm(s.raw);
      ctx.strokeStyle = th.line; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      [0, 90, 180, -90].forEach(function (a) { var r = a * Math.PI / 180; ctx.fillText(String(a), cx + Math.cos(r) * (R + 16), cy - Math.sin(r) * (R + 16) + 4); });
      // the raw angle as a spiral: each full turn moves outwards a little
      var turns = s.raw / 360, steps = Math.max(2, Math.ceil(Math.abs(s.raw) / 3));
      ctx.strokeStyle = th.dim; ctx.lineWidth = 2; ctx.beginPath();
      for (var i = 0; i <= steps; i++) {
        var a = s.raw * i / steps * Math.PI / 180, r = R * (0.25 + 0.17 * Math.abs(turns) * i / steps);
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy - Math.sin(a) * r); else ctx.lineTo(cx + Math.cos(a) * r, cy - Math.sin(a) * r);
      }
      ctx.stroke();
      var n = norm * Math.PI / 180;
      ctx.strokeStyle = th.accent; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(n) * R * 0.95, cy - Math.sin(n) * R * 0.95); ctx.stroke();
      ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
      var x0 = w * 0.64; ctx.textAlign = "left";
      ctx.fillStyle = th.dim; ctx.font = "13px ui-monospace, Menlo, monospace"; ctx.fillText("angle given", x0, cy - 40); ctx.fillText("h.degrees()", x0, cy + 22);
      ctx.fillStyle = th.ink; ctx.font = "600 28px ui-monospace, Menlo, monospace"; ctx.fillText(String(s.raw), x0, cy - 10);
      ctx.fillStyle = th.accent; ctx.fillText(String(norm), x0, cy + 54);
      ctx.fillStyle = th.dim; ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.fillText("grey: the turns given", x0, cy + 92); ctx.fillText("green: the direction kept", x0, cy + 110);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.001; scene.add(floor);
      var rose = new T.Mesh(new T.CircleGeometry(1.3, 96), decal(new T.MeshStandardMaterial({ map: compassTexture(T, th), roughness: 0.95 }), 1));
      rose.receiveShadow = true; rose.position.z = 0.001; scene.add(rose);
      var needle = floorBar(T, new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }), 0.04); scene.add(needle);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      return { rover: rover, needle: needle };
    },
    update3d: function (h, s) {
      var a = hdNorm(s.raw) * Math.PI / 180;
      h.rover.group.rotation.z = a;
      h.needle.setEnds(0, 0, Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.003);
    }
  };

  // ---- lesson 3.3: a point seen in the robot frame, found in the world frame ----
  var FR_ROBOT = [3.0, 2.5];
  function frWorld(s) {
    var h = s.heading * Math.PI / 180, c = Math.cos(h), sn = Math.sin(h);
    return { h: h, x: FR_ROBOT[0] + c * s.ahead - sn * s.left, y: FR_ROBOT[1] + sn * s.ahead + c * s.left,
             ax: FR_ROBOT[0] + c * s.ahead, ay: FR_ROBOT[1] + sn * s.ahead };
  }
  S.frames = {
    title: "From the robot's view to the map",
    aspect: 0.62,
    camera3d: { position: [2.2, -3.4, 5.0], target: [3, 2.4, 0] },
    controls: [
      { key: "heading", label: "heading", min: -180, max: 180, step: 5, value: 90, unit: "deg" },
      { key: "ahead", label: "seen ahead", min: 0, max: 2.2, step: 0.1, value: 1.5, unit: "m", digits: 1 },
      { key: "left", label: "seen left", min: -2, max: 2, step: 0.1, value: 0.5, unit: "m", digits: 1 }
    ],
    readout: function (s) {
      var w = frWorld(s), r = rotateFmt(s);
      return "robot at (" + FR_ROBOT.join(", ") + "), heading " + s.heading + "&deg; &nbsp; seen = (" + fmt(s.ahead) + ", " + fmt(s.left) + ") in the robot frame<br>" +
        "rotate(seen, heading) = " + r + " &nbsp; robot + rotate(seen, heading) = <b>(" + fmt(w.x) + ", " + fmt(w.y) + ")</b> on the map";
    },
    draw2d: function (ctx, w, h, s, th) {
      var R = drawRoom(ctx, w, h, th), X = R.X, Y = R.Y, p = frWorld(s), c = Math.cos(p.h), sn = Math.sin(p.h);
      function arrow(x1, y1, x2, y2, col, wdt) {
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = wdt;
        ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y2)); ctx.stroke();
        var a = Math.atan2(Y(y2) - Y(y1), X(x2) - X(x1));
        ctx.beginPath(); ctx.moveTo(X(x2), Y(y2)); ctx.lineTo(X(x2) - Math.cos(a - 0.4) * 10, Y(y2) - Math.sin(a - 0.4) * 10);
        ctx.lineTo(X(x2) - Math.cos(a + 0.4) * 10, Y(y2) - Math.sin(a + 0.4) * 10); ctx.fill();
      }
      // the robot's own axes: its x out of the front, its y to its left
      arrow(FR_ROBOT[0], FR_ROBOT[1], FR_ROBOT[0] + c * 0.8, FR_ROBOT[1] + sn * 0.8, "#c2412d", 2);
      arrow(FR_ROBOT[0], FR_ROBOT[1], FR_ROBOT[0] - sn * 0.8, FR_ROBOT[1] + c * 0.8, "#2f6fd0", 2);
      ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      ctx.fillStyle = "#c2412d"; ctx.fillText("robot x", X(FR_ROBOT[0] + c * 1.2 + sn * 0.25), Y(FR_ROBOT[1] + sn * 1.2 - c * 0.25) + 4);
      ctx.fillStyle = "#2f6fd0"; ctx.fillText("robot y", X(FR_ROBOT[0] - sn * 1.25), Y(FR_ROBOT[1] + c * 1.25) + 4);
      // the seen point, as "ahead" then "left"
      ctx.setLineDash([6, 5]); ctx.strokeStyle = th.dim; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(FR_ROBOT[0]), Y(FR_ROBOT[1])); ctx.lineTo(X(p.ax), Y(p.ay)); ctx.lineTo(X(p.x), Y(p.y)); ctx.stroke(); ctx.setLineDash([]);
      arrow(FR_ROBOT[0], FR_ROBOT[1], p.x, p.y, th.accent, 3);
      ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 7, 0, 7); ctx.fill();
      ctx.fillStyle = th.ink; ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      ctx.fillText("(" + fmt(p.x) + ", " + fmt(p.y) + ")", X(p.x) + 10, Y(p.y) - 8);
      drawRoverTop(ctx, X(FR_ROBOT[0]), Y(FR_ROBOT[1]), p.h, Math.max(9, R.u * 0.2), th);
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      function mat(c) { return new T.MeshStandardMaterial({ color: new T.Color(c), roughness: 0.6 }); }
      var ax = floorBar(T, mat("#c2412d"), 0.04), ay = floorBar(T, mat("#2f6fd0"), 0.04);
      var leg1 = floorBar(T, mat(th.dark ? "#9aa3ad" : "#6f6a61"), 0.025), leg2 = floorBar(T, mat(th.dark ? "#9aa3ad" : "#6f6a61"), 0.025);
      var line = floorBar(T, mat(th.accent), 0.05);
      [ax, ay, leg1, leg2, line].forEach(function (m) { scene.add(m); });
      // a small post marks the obstacle the lidar saw
      var post = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.5, 32), new T.MeshStandardMaterial({ color: 0xd9622b, roughness: 0.55 }));
      post.rotation.x = Math.PI / 2; post.castShadow = true; scene.add(post);
      var rover = makeRover(T, th.accent); rover.group.position.set(FR_ROBOT[0], FR_ROBOT[1], 0); scene.add(rover.group);
      return { rover: rover, ax: ax, ay: ay, leg1: leg1, leg2: leg2, line: line, post: post };
    },
    update3d: function (h, s) {
      var p = frWorld(s), c = Math.cos(p.h), sn = Math.sin(p.h), rx = FR_ROBOT[0], ry = FR_ROBOT[1];
      h.rover.group.rotation.z = p.h;
      h.ax.setEnds(rx, ry, rx + c * 0.8, ry + sn * 0.8, 0.004); h.ay.setEnds(rx, ry, rx - sn * 0.8, ry + c * 0.8, 0.004);
      h.leg1.setEnds(rx, ry, p.ax, p.ay, 0.003); h.leg2.setEnds(p.ax, p.ay, p.x, p.y, 0.003); h.line.setEnds(rx, ry, p.x, p.y, 0.005);
      h.post.position.set(p.x, p.y, 0.25);
    }
  };
  function rotateFmt(s) {
    var h = s.heading * Math.PI / 180, c = Math.cos(h), sn = Math.sin(h);
    return "(" + fmt(c * s.ahead - sn * s.left) + ", " + fmt(sn * s.ahead + c * s.left) + ")";
  }

  // ---- lesson 3.4: differential drive: two wheel speeds make a straight line, a curve or a spin ----
  var DD_TRACK = 0.43, DD_T = 4, DD_DT = 0.02;
  function ddPath(s) {   // the lesson's update(): v = (l + r) / 2, w = (r - l) / track, then move the pose on
    var x = 0, y = 0, h = 0, dl = 0, dr = 0, out = [{ x: 0, y: 0, h: 0, dl: 0, dr: 0 }];
    var v = (s.left + s.right) / 2, w = (s.right - s.left) / DD_TRACK;
    for (var k = 0; k < DD_T / DD_DT; k++) {
      x += v * Math.cos(h) * DD_DT; y += v * Math.sin(h) * DD_DT; h += w * DD_DT;
      dl += s.left * DD_DT; dr += s.right * DD_DT;
      out.push({ x: x, y: y, h: h, dl: dl, dr: dr });
    }
    return out;
  }
  function ddAt(path, t) { return path[Math.min(path.length - 1, Math.round(t * (path.length - 1)))]; }
  S.diffdrive = {
    title: "Two wheels, one path",
    animate: true,
    aspect: 0.6,
    duration: function () { return 4000; },
    camera3d: { position: [-1.2, -2.8, 2.4], target: [0.6, 0.4, 0.1] },
    follow: function (h) { return [h.rover.group.position.x, h.rover.group.position.y, 0.1]; },
    controls: [
      { key: "left", label: "left wheel", min: -1, max: 1, step: 0.05, value: 0.3, unit: "m/s", digits: 2 },
      { key: "right", label: "right wheel", min: -1, max: 1, step: 0.05, value: 0.6, unit: "m/s", digits: 2 }
    ],
    readout: function (s) {
      var v = (s.left + s.right) / 2, w = (s.right - s.left) / DD_TRACK;
      var shape = Math.abs(w) < 1e-9 ? (Math.abs(v) < 1e-9 ? "standing still" : "a straight line") :
        Math.abs(v) < 1e-9 ? "a spin on the spot" : "a circle of radius " + (+Math.abs(v / w).toFixed(3)) + " m";
      return "v = (left + right) / 2 = <b>" + (+v.toFixed(3)) + " m/s</b> &nbsp; w = (right - left) / track = <b>" + (+w.toFixed(3)) +
        " rad/s</b> &nbsp; track = 0.43 m &nbsp; path: " + shape;
    },
    draw2d: function (ctx, w, h, s, th) {
      var path = ddPath(s), now = ddAt(path, s.t), minx = -0.5, maxx = 0.5, miny = -0.5, maxy = 0.5;
      path.forEach(function (p) { minx = Math.min(minx, p.x - 0.4); maxx = Math.max(maxx, p.x + 0.4); miny = Math.min(miny, p.y - 0.4); maxy = Math.max(maxy, p.y + 0.4); });
      var pad = 24, u = Math.min((w - 2 * pad) / (maxx - minx), (h - 2 * pad) / (maxy - miny));
      var ox = (w - (maxx - minx) * u) / 2 - minx * u, oy = (h + (maxy - miny) * u) / 2 + miny * u;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1;
      for (var gx = Math.ceil(minx); gx <= maxx; gx++) { ctx.beginPath(); ctx.moveTo(X(gx), Y(miny)); ctx.lineTo(X(gx), Y(maxy)); ctx.stroke(); }
      for (var gy = Math.ceil(miny); gy <= maxy; gy++) { ctx.beginPath(); ctx.moveTo(X(minx), Y(gy)); ctx.lineTo(X(maxx), Y(gy)); ctx.stroke(); }
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.fillText("grid: 1 m", 8, 16);
      ctx.strokeStyle = th.dim; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]); ctx.beginPath();
      path.forEach(function (p, i) { if (i === 0) ctx.moveTo(X(p.x), Y(p.y)); else ctx.lineTo(X(p.x), Y(p.y)); }); ctx.stroke(); ctx.setLineDash([]);
      var upto = Math.round(s.t * (path.length - 1));
      ctx.strokeStyle = th.accent; ctx.lineWidth = 3; ctx.beginPath();
      for (var i = 0; i <= upto; i++) { if (i === 0) ctx.moveTo(X(path[i].x), Y(path[i].y)); else ctx.lineTo(X(path[i].x), Y(path[i].y)); }
      ctx.stroke();
      // the robot, with an arrow at each wheel for its speed
      var r = Math.max(10, 0.28 * u), c = Math.cos(now.h), sn = Math.sin(now.h);
      drawRoverTop(ctx, X(now.x), Y(now.y), now.h, r, th);
      [[s.left, 1], [s.right, -1]].forEach(function (wv) {
        var bx = now.x - sn * 0.215 * wv[1], by = now.y + c * 0.215 * wv[1], len = wv[0] * 0.6;
        ctx.strokeStyle = wv[1] > 0 ? "#2f6fd0" : "#c2412d"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(X(bx), Y(by)); ctx.lineTo(X(bx + c * len), Y(by + sn * len)); ctx.stroke();
      });
      ctx.fillStyle = "#2f6fd0"; ctx.fillText("left wheel", 8, 32); ctx.fillStyle = "#c2412d"; ctx.fillText("right wheel", 8, 48);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.001; scene.add(floor);
      var grid = new T.GridHelper(20, 20, th.dark ? 0x59606a : 0xb7b2a6, th.dark ? 0x3a4049 : 0xd3cfc6);
      grid.rotation.x = Math.PI / 2; grid.position.z = 0.0005; scene.add(grid);
      var mat = decal(new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6, side: T.DoubleSide }), 2);
      var ribbon = new T.Mesh(new T.BufferGeometry(), mat); ribbon.receiveShadow = true; scene.add(ribbon);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      return { rover: rover, ribbon: ribbon, key: null, T: T };
    },
    update3d: function (h, s, T) {
      var path = ddPath(s), now = ddAt(path, s.t), upto = Math.round(s.t * (path.length - 1)), key = s.left + "," + s.right + "," + upto;
      if (key !== h.key) {   // a flat ribbon along the path driven so far
        var pos = [];
        for (var i = 1; i <= upto; i++) {
          var a = path[i - 1], b = path[i], nx = -Math.sin(b.h) * 0.03, ny = Math.cos(b.h) * 0.03, mx = -Math.sin(a.h) * 0.03, my = Math.cos(a.h) * 0.03;
          pos.push(a.x + mx, a.y + my, 0.003, a.x - mx, a.y - my, 0.003, b.x + nx, b.y + ny, 0.003,
                   a.x - mx, a.y - my, 0.003, b.x - nx, b.y - ny, 0.003, b.x + nx, b.y + ny, 0.003);
        }
        h.ribbon.geometry.dispose();
        var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
        h.ribbon.geometry = g; h.key = key;
      }
      h.rover.group.position.set(now.x, now.y, 0); h.rover.group.rotation.z = now.h;
      // wheels 0 and 1 are on the left (+y), 2 and 3 on the right: each turns by its own distance
      h.rover.wheels.forEach(function (w, i) { w.rotation.y = (i < 2 ? now.dl : now.dr) / h.rover.radius; });
    }
  };

  // ---- lesson 3.5: three kinds of DistanceSensor, one question, three honest answers ----
  // The robot faces +x with its sensors on its nose. The wall is 3 m long, D metres ahead, tilted by the slider.
  var SN_NOSE = 0.31, SN_HALF = 1.5, SN_MAX = 4;
  function snRay(s, deg) {   // distance from the nose along a ray at deg degrees, to the wall or SN_MAX
    var a = s.wall * Math.PI / 180, th = deg * Math.PI / 180, den = Math.cos(th - a);
    if (den <= 1e-9) return SN_MAX;
    var t = s.dist * Math.cos(a) / den, hx = t * Math.cos(th) - s.dist, hy = t * Math.sin(th);
    var along = -hx * Math.sin(a) + hy * Math.cos(a);   // how far along the wall from its middle
    return Math.abs(along) <= SN_HALF && t <= SN_MAX ? t : SN_MAX;
  }
  function snSensors(s) {
    var us = SN_MAX, usDeg = 0, li = SN_MAX, liDeg = 0;
    for (var d = -15; d <= 15; d += 0.25) { var r = snRay(s, d); if (r < us) { us = r; usDeg = d; } }
    for (var k = -30; k <= 30; k++) { var q = snRay(s, k); if (q < li) { li = q; liDeg = k; } }
    return { us: us, usDeg: usDeg, ir: snRay(s, 0), li: li, liDeg: liDeg };
  }
  var SN_COL = { us: "#c98a12", ir: "#c2412d", li: "#0b7a5c" };
  S.sensors = {
    title: "One interface, three sensors",
    aspect: 0.56,
    camera3d: { position: [-0.9, -2.4, 2.0], target: [1.2, 0.1, 0.2] },
    zoom: [0.8, 14],
    controls: [
      { key: "wall", label: "wall tilt", min: -60, max: 60, step: 5, value: 25, unit: "deg" },
      { key: "dist", label: "wall ahead", min: 0.4, max: 2.5, step: 0.05, value: 1.5, unit: "m", digits: 2 }
    ],
    readout: function (s) {
      var r = snSensors(s);
      function f(v) { return v >= SN_MAX ? "nothing within 4 m" : v.toFixed(3) + " m"; }
      return "Ultrasonic::distance_m() = <b>" + f(r.us) + "</b> (its cone of sound is 30&deg; wide)<br>" +
        "InfraredTof::distance_m() = <b>" + f(r.ir) + "</b> (one narrow beam, straight ahead)<br>" +
        "LidarFront::distance_m() = <b>" + f(r.li) + "</b> (the nearest of 61 rays, at " + r.liDeg + "&deg;)";
    },
    draw2d: function (ctx, w, h, s, th) {
      var r = snSensors(s), u = Math.min((w - 40) / 3.6, (h - 30) / 3.2), ox = 30 + 0.5 * u, oy = h / 2;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      var a = s.wall * Math.PI / 180, px = SN_NOSE + s.dist, dx = -Math.sin(a) * SN_HALF, dy = Math.cos(a) * SN_HALF;
      ctx.strokeStyle = th.ink; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(X(px - dx), Y(-dy)); ctx.lineTo(X(px + dx), Y(dy)); ctx.stroke();
      // the ultrasonic cone, the lidar's rays, the infrared beam
      ctx.globalAlpha = 0.16; ctx.fillStyle = SN_COL.us; ctx.beginPath(); ctx.moveTo(X(SN_NOSE), Y(0));
      ctx.arc(X(SN_NOSE), Y(0), r.us * u, 15 * Math.PI / 180, -15 * Math.PI / 180, true); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = SN_COL.us; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(SN_NOSE), Y(0), r.us * u, 15 * Math.PI / 180, -15 * Math.PI / 180, true); ctx.stroke();
      ctx.globalAlpha = 0.35; ctx.strokeStyle = SN_COL.li; ctx.lineWidth = 1;
      for (var k = -30; k <= 30; k += 2) { var t = snRay(s, k), q = k * Math.PI / 180; ctx.beginPath(); ctx.moveTo(X(SN_NOSE), Y(0)); ctx.lineTo(X(SN_NOSE + t * Math.cos(q)), Y(t * Math.sin(q))); ctx.stroke(); }
      ctx.globalAlpha = 1; var lq = r.liDeg * Math.PI / 180; ctx.strokeStyle = SN_COL.li; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(X(SN_NOSE), Y(0)); ctx.lineTo(X(SN_NOSE + r.li * Math.cos(lq)), Y(r.li * Math.sin(lq))); ctx.stroke();
      ctx.strokeStyle = SN_COL.ir; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(SN_NOSE), Y(0.01)); ctx.lineTo(X(SN_NOSE + r.ir), Y(0.01)); ctx.stroke();
      drawRoverTop(ctx, X(0), Y(0), 0, 0.28 * u, th);
      ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      [["us", "ultrasonic", r.us], ["ir", "infrared", r.ir], ["li", "lidar", r.li]].forEach(function (e, i) {
        ctx.fillStyle = SN_COL[e[0]]; ctx.fillText(e[1] + ": " + (e[2] >= SN_MAX ? "none" : e[2].toFixed(3) + " m"), 12, 18 + i * 17);
      });
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.001; scene.add(floor);
      var wall = new T.Mesh(new T.BoxGeometry(0.12, SN_HALF * 2, 0.7), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      function beamMat(c, o) { return new T.MeshStandardMaterial({ color: new T.Color(c), emissive: new T.Color(c), emissiveIntensity: 0.5, transparent: true, opacity: o, depthWrite: false }); }
      // the ultrasonic cone: a cone of sound, 30 degrees across, as long as the distance it reports
      var cone = new T.Mesh(new T.ConeGeometry(Math.tan(15 * Math.PI / 180), 1, 40, 1, true), beamMat(SN_COL.us, 0.18));
      cone.geometry.translate(0, -0.5, 0); cone.geometry.rotateZ(Math.PI / 2); scene.add(cone);
      var ir = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1, 8), beamMat(SN_COL.ir, 0.95)); ir.geometry.rotateZ(Math.PI / 2); scene.add(ir);
      var lines = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: new T.Color(SN_COL.li), transparent: true, opacity: 0.45 })); scene.add(lines);
      var best = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1, 8), beamMat(SN_COL.li, 0.95)); best.geometry.rotateZ(Math.PI / 2); scene.add(best);
      return { wall: wall, cone: cone, ir: ir, lines: lines, best: best, T: T };
    },
    update3d: function (h, s, T) {
      var r = snSensors(s), a = s.wall * Math.PI / 180, z = 0.3;
      h.wall.position.set(SN_NOSE + s.dist + Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.35); h.wall.rotation.z = a;
      // the cone points along +x from the nose: its tip at the nose, its open end at the reported distance
      h.cone.position.set(SN_NOSE, 0, z + 0.02); h.cone.scale.set(r.us, r.us, r.us);   // the geometry's tip is at its origin
      h.ir.position.set(SN_NOSE + r.ir / 2, 0, z - 0.05); h.ir.scale.set(r.ir, 1, 1);
      var pos = [];
      for (var k = -30; k <= 30; k += 2) { var t = snRay(s, k), q = k * Math.PI / 180; pos.push(SN_NOSE, 0, z, SN_NOSE + t * Math.cos(q), t * Math.sin(q), z); }
      h.lines.geometry.dispose(); var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); h.lines.geometry = g;
      var lq = r.liDeg * Math.PI / 180;
      h.best.scale.set(r.li, 1, 1); h.best.rotation.z = lq; h.best.position.set(SN_NOSE + Math.cos(lq) * r.li / 2, Math.sin(lq) * r.li / 2, z);
    }
  };

  // ---- lesson 4.2: an optional rear sensor, as a pointer that may be nullptr ----
  // The wall's face is at x = 0.4; the robot backs towards it at 0.3 m/s, only if can_reverse() says so.
  var RR_WALL = 0.4, RR_TAIL = 0.28, RR_STOP = 0.4, RR_V = 0.3;
  function rrGap(s) {   // the gap behind the robot at a point t of the animation
    if (!s.connected) return s.wall;
    var travel = Math.max(0, s.wall - RR_STOP);
    return s.wall - travel * s.t;
  }
  S.rear = {
    title: "A rear sensor that may not be there",
    animate: true,
    aspect: 0.46,
    duration: function (s) { return Math.max(900, Math.max(0, s.wall - RR_STOP) / RR_V * 1000); },
    camera3d: { position: [2.6, -2.6, 1.4], target: [1.2, 0, 0.2] },
    controls: [
      { key: "connected", label: "rear sensor (0 = nullptr)", min: 0, max: 1, step: 1, value: 1 },
      { key: "wall", label: "wall behind", min: 0.5, max: 2.5, step: 0.05, value: 1.2, unit: "m", digits: 2 }
    ],
    readout: function (s) {
      var gap = rrGap(s);
      if (!s.connected) return "rear_ == nullptr &nbsp; can_reverse() = <b>false</b>: nothing is watching behind, so the robot will not reverse";
      return "rear_->distance_m() = <b>" + gap.toFixed(2) + " m</b> &nbsp; can_reverse() = <b>" + (gap > RR_STOP + 1e-9 ? "true" : "false") + "</b>" +
        (gap <= RR_STOP + 1e-9 ? " &nbsp; stopped " + RR_STOP + " m from the wall" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var pad = 30, u = (w - 2 * pad) / 3.6, y = h * 0.7, gap = rrGap(s);
      function X(x) { return pad + x * u; }
      ctx.fillStyle = th.dim; ctx.fillRect(X(RR_WALL) - 14, y - h * 0.55, 14, h * 0.55);
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(RR_WALL), y); ctx.lineTo(X(3.6), y); ctx.stroke();
      var tail = X(RR_WALL + gap), bw = 0.56 * u, bh = bw * 0.36, wr = bw * 0.15;
      ctx.fillStyle = th.ink; ctx.fillRect(tail, y - wr * 2 - bh, bw, bh);
      ctx.fillStyle = th.accent; ctx.fillRect(tail + bw - 5, y - wr * 2 - bh, 5, bh);
      [tail + bw * 0.2, tail + bw * 0.8].forEach(function (cx) { ctx.fillStyle = th.dim; ctx.beginPath(); ctx.arc(cx, y - wr, wr, 0, 7); ctx.fill(); });
      var sy = y - wr * 2 - bh * 0.5;
      ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      if (s.connected) {
        ctx.fillStyle = "#c98a12"; ctx.fillRect(tail - 9, sy - 6, 9, 12);
        ctx.strokeStyle = "#c98a12"; ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(tail - 9, sy); ctx.lineTo(X(RR_WALL), sy); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = th.ink; ctx.fillText(gap.toFixed(2) + " m", (tail + X(RR_WALL)) / 2, sy - 10);
      } else {
        ctx.fillStyle = "#c2412d"; ctx.fillText("rear_ == nullptr", tail - 50, sy - 10);
      }
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 4));
      var wall = new T.Mesh(new T.BoxGeometry(0.2, 2.4, 0.9), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.position.set(RR_WALL - 0.1, 0, 0.45); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      // the rear sensor: a small ultrasonic module on the back of the body, with its two round transducers
      var mod = new T.Group(), board = new T.Mesh(new T.BoxGeometry(0.02, 0.12, 0.05), new T.MeshStandardMaterial({ color: 0x1f5fa8, roughness: 0.5 }));
      mod.add(board);
      [-0.03, 0.03].forEach(function (yy) {
        var can = new T.Mesh(new T.CylinderGeometry(0.017, 0.017, 0.02, 24), new T.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.7, roughness: 0.3 }));
        can.rotation.z = Math.PI / 2; can.position.set(-0.018, yy, 0); mod.add(can);
      });
      mod.position.set(-RR_TAIL - 0.015, 0, 0.17); rover.group.add(mod);
      var beam = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1, 8), new T.MeshStandardMaterial({ color: 0xc98a12, emissive: 0xc98a12, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));
      beam.geometry.rotateZ(Math.PI / 2); scene.add(beam);
      return { rover: rover, mod: mod, beam: beam };
    },
    update3d: function (h, s) {
      var gap = rrGap(s), cx = RR_WALL + gap + RR_TAIL;
      h.rover.group.position.x = cx;
      h.rover.wheels.forEach(function (w) { w.rotation.y = (cx - (RR_WALL + s.wall + RR_TAIL)) / h.rover.radius; });
      h.mod.visible = !!s.connected; h.beam.visible = !!s.connected && gap > 0.05;
      var from = cx - RR_TAIL - 0.035;
      h.beam.scale.set(Math.max(0.001, from - RR_WALL), 1, 1); h.beam.position.set((from + RR_WALL) / 2, 0, 0.17);
    }
  };

  // ---- lesson 4.3: a fault mid-drive; a MotorGuard's destructor stops the motor, or nothing does ----
  var GD_WALL = 5.0, GD_X0 = 0.6, GD_V = 0.5, GD_ACC = 2.0, GD_T = 9, GD_DT = 0.02;
  function gdRun(s) {   // the robot's speed and position over time, with or without the guard
    var x = GD_X0, v = 0, out = [], hit = false;
    for (var k = 0; k <= GD_T / GD_DT; k++) {
      var t = k * GD_DT, target = t < s.fault ? GD_V : (s.guard ? 0 : GD_V);
      var step = Math.max(-GD_ACC * GD_DT, Math.min(GD_ACC * GD_DT, target - v));
      v += step; x += v * GD_DT;
      if (x + OB_NOSE >= GD_WALL) { x = GD_WALL - OB_NOSE; v = 0; hit = true; }
      out.push({ t: t, x: x, v: v, hit: hit, fault: t >= s.fault });
    }
    return out;
  }
  S.guard = {
    title: "A fault, with and without a guard",
    animate: true,
    aspect: 0.46,
    duration: function () { return 6000; },
    camera3d: { position: [1.8, -3.4, 1.8], target: [3.2, 0, 0.2] },
    controls: [
      { key: "guard", label: "MotorGuard (0 = none)", min: 0, max: 1, step: 1, value: 1 },
      { key: "fault", label: "fault at", min: 1, max: 7, step: 0.5, value: 4, unit: "s", digits: 1 }
    ],
    readout: function (s) {
      var run = gdRun(s), now = run[Math.round(s.t * (run.length - 1))];
      var status = !now.fault ? "driving" : now.hit ? "<b>hit the wall</b>: nothing stopped the motor" :
        s.guard ? (now.v > 1e-6 ? "fault: the guard's destructor set the speed to 0, braking" : "<b>stopped</b> by the guard's destructor, " + (GD_WALL - OB_NOSE - now.x).toFixed(2) + " m from the wall") :
        "fault: the loop has ended, but the motor still has its last speed";
      return "t = " + now.t.toFixed(1) + " s &nbsp; speed " + now.v.toFixed(2) + " m/s &nbsp; " + status;
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = gdRun(s), now = run[Math.round(s.t * (run.length - 1))], pad = 30, u = (w - 2 * pad) / 5.4, y = h * 0.7;
      function X(x) { return pad + x * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(0), y); ctx.lineTo(X(GD_WALL), y); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      for (var m = 0; m <= 5; m++) { ctx.fillRect(X(m) - 1, y, 2, 6); ctx.fillText(m + " m", X(m), y + 18); }
      ctx.fillStyle = th.dim; ctx.fillRect(X(GD_WALL), y - h * 0.55, 14, h * 0.55);
      var fp = null; for (var k = 0; k < run.length; k++) if (run[k].fault) { fp = run[k].x; break; }
      if (fp !== null) { ctx.fillStyle = "#c2412d"; ctx.fillRect(X(fp + OB_NOSE) - 1, y - 30, 2, 30); ctx.fillText("fault", X(fp + OB_NOSE), y - 34); }
      var bw = 0.56 * u, bh = bw * 0.36, wr = bw * 0.15, cx = X(now.x);
      ctx.fillStyle = th.ink; ctx.fillRect(cx - bw / 2, y - wr * 2 - bh, bw, bh);
      [cx - bw * 0.3, cx + bw * 0.3].forEach(function (c) { ctx.fillStyle = th.dim; ctx.beginPath(); ctx.arc(c, y - wr, wr, 0, 7); ctx.fill(); });
      if (now.fault) { ctx.fillStyle = "#c2412d"; ctx.beginPath(); ctx.arc(cx - bw * 0.2, y - wr * 2 - bh - 6, 5, 0, 7); ctx.fill(); }
      ctx.textAlign = "left"; ctx.font = "600 14px system-ui, sans-serif"; ctx.fillStyle = now.hit ? "#c2412d" : th.ink;
      ctx.fillText(s.guard ? "with MotorGuard" : "no guard", pad, 22);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 5));
      var wall = new T.Mesh(new T.BoxGeometry(0.2, 2.4, 0.9), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.position.set(GD_WALL + 0.1, 0, 0.45); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var lamp = new T.MeshStandardMaterial({ color: 0x555555, emissive: 0x000000, roughness: 0.3 });
      var bulb = new T.Mesh(new T.SphereGeometry(0.035, 24, 16), lamp); bulb.position.set(-0.16, 0, 0.31); rover.group.add(bulb);
      return { rover: rover, lamp: lamp };
    },
    update3d: function (h, s) {
      var run = gdRun(s), now = run[Math.round(s.t * (run.length - 1))];
      h.rover.group.position.x = now.x;
      h.rover.wheels.forEach(function (w) { w.rotation.y = (now.x - GD_X0) / h.rover.radius; });
      h.lamp.emissive.setHex(now.fault ? 0xc2412d : 0x000000); h.lamp.color.setHex(now.fault ? 0xc2412d : 0x555555);
    }
  };

  // ---- lesson 5.1: a sliding window of the latest side readings, and their moving average ----
  // The robot drives along y = 0 past a wall at y = 1.0 that has a bump (closer) between x = 2.6 and 3.2.
  // One reading is bad, as real sensors' sometimes are.
  var WN_N = 45, WN_X0 = 0.5, WN_DX = 0.1, WN_BAD = 12;
  function wnWall(x) { return x > 2.6 && x < 3.2 ? 0.7 : 1.0; }
  var WN_READ = (function () {
    var out = [];
    for (var i = 0; i < WN_N; i++) { var x = WN_X0 + i * WN_DX; out.push({ x: x, d: i === WN_BAD ? 1.6 : wnWall(x) - 0.18 }); }
    return out;   // distance from the sensor, which sits 0.18 m out from the robot's centre line
  })();
  function wnState(s) {
    var n = Math.max(1, Math.min(WN_N, Math.round(s.t * WN_N))), lo = Math.max(0, n - s.size), tot = 0, avg = [];
    for (var i = lo; i < n; i++) tot += WN_READ[i].d;
    for (var k = 0; k < n; k++) { var a = Math.max(0, k + 1 - s.size), t2 = 0; for (var j = a; j <= k; j++) t2 += WN_READ[j].d; avg.push(t2 / (k + 1 - a)); }
    return { n: n, lo: lo, avg: tot / (n - lo), avgs: avg };
  }
  S.window = {
    title: "A sliding window of readings",
    animate: true,
    aspect: 0.6,
    duration: function () { return 6000; },
    camera3d: { position: [1.2, -2.4, 2.0], target: [2.6, 0.6, 0.15] },
    follow: function (h) { return [h.rover.group.position.x, 0.5, 0.15]; },
    controls: [{ key: "size", label: "window size", min: 1, max: 20, step: 1, value: 5 }],
    readout: function (s) {
      var st = wnState(s), list = [];
      for (var i = st.lo; i < st.n; i++) list.push(WN_READ[i].d.toFixed(2));
      return "window (" + (st.n - st.lo) + " readings): [" + list.join(", ") + "] &nbsp; average <b>" + st.avg.toFixed(3) + " m</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var st = wnState(s), gx = 50, gy = 14, gw = w - gx - 16, gh = h - 50;
      function X(i) { return gx + i / (WN_N - 1) * gw; } function Y(d) { return gy + gh - (d - 0.3) / 1.5 * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [0.4, 0.8, 1.2, 1.6].forEach(function (d) { ctx.fillText(d + " m", gx - 6, Y(d) + 4); });
      ctx.textAlign = "center"; ctx.fillText("reading number", gx + gw / 2, h - 8);
      // the window, shaded
      ctx.globalAlpha = 0.14; ctx.fillStyle = th.accent; ctx.fillRect(X(st.lo) - 4, gy, X(st.n - 1) - X(st.lo) + 8, gh); ctx.globalAlpha = 1;
      for (var i = 0; i < st.n; i++) {
        var inside = i >= st.lo;
        ctx.fillStyle = i === WN_BAD ? "#c2412d" : inside ? th.ink : th.dim;
        ctx.globalAlpha = inside ? 1 : 0.35; ctx.beginPath(); ctx.arc(X(i), Y(WN_READ[i].d), inside ? 4 : 3, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var k = 0; k < st.n; k++) { if (k === 0) ctx.moveTo(X(k), Y(st.avgs[k])); else ctx.lineTo(X(k), Y(st.avgs[k])); }
      ctx.stroke();
      ctx.textAlign = "left"; ctx.fillStyle = th.accent; ctx.fillText("moving average", gx + 8, gy + 14);
      ctx.fillStyle = "#c2412d"; ctx.fillText("a bad reading", gx + 8, gy + 28);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.set(2.5, 0, -0.001); scene.add(floor);
      var wm = new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 });
      var wall = new T.Mesh(new T.BoxGeometry(6, 0.12, 0.6), wm); wall.position.set(2.8, 1.06, 0.3); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var bump = new T.Mesh(new T.BoxGeometry(0.6, 0.3, 0.6), wm); bump.position.set(2.9, 0.85, 0.3); bump.castShadow = bump.receiveShadow = true; scene.add(bump);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var pts = []; for (var i = 0; i < WN_N; i++) {
        var m = new T.Mesh(new T.SphereGeometry(0.025, 16, 12), new T.MeshStandardMaterial({ color: new T.Color(i === WN_BAD ? "#c2412d" : th.accent), emissive: new T.Color(i === WN_BAD ? "#c2412d" : th.accent), emissiveIntensity: 0.4 }));
        m.position.set(WN_READ[i].x, 0.18 + WN_READ[i].d, 0.2); scene.add(m); pts.push(m);
      }
      var beam = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 1, 8), new T.MeshStandardMaterial({ color: 0xc98a12, emissive: 0xc98a12, emissiveIntensity: 0.6 }));
      scene.add(beam);
      var avg = floorBar(T, new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }), 0.03); scene.add(avg);
      return { rover: rover, pts: pts, beam: beam, avg: avg };
    },
    update3d: function (h, s) {
      var st = wnState(s), last = WN_READ[st.n - 1];
      h.rover.group.position.x = last.x;
      h.rover.wheels.forEach(function (w) { w.rotation.y = (last.x - WN_X0) / h.rover.radius; });
      h.pts.forEach(function (m, i) { m.visible = i >= st.lo && i < st.n; });
      h.beam.scale.y = last.d; h.beam.position.set(last.x, 0.18 + last.d / 2, 0.2);
      // the average, drawn on the floor at that distance, along the stretch the window covers
      h.avg.setEnds(WN_READ[st.lo].x, 0.18 + st.avg, last.x, 0.18 + st.avg, 0.003);
    }
  };

  // ---- lesson 5.2: two robots, one noisy sensor: trust each reading, or take the median ----
  // Both drive at 0.5 m/s towards a wall; readings every 0.1 s; false echoes of 0.12 m at readings 10, 30 and 31.
  var MD_N = 61, MD_D0 = 3.0, MD_STEP = 0.05, MD_WALL = 4.0, MD_LANE = 0.9, MD_SPIKES = { 10: 1, 30: 1, 31: 1 };
  var MD_READ = (function () {
    var out = [];
    for (var k = 0; k < MD_N; k++) out.push(MD_SPIKES[k] ? 0.12 : Math.max(0, MD_D0 - MD_STEP * k + 0.015 * Math.sin(k * 1.7)));
    return out;
  })();
  function mdMedian(k, w) {
    var a = MD_READ.slice(Math.max(0, k - w + 1), k + 1).sort(function (x, y) { return x - y; });
    return a[Math.floor(a.length / 2)];
  }
  function mdStops(w) {   // the reading at which each robot stops: first below 0.5 m
    var raw = -1, med = -1;
    for (var k = 0; k < MD_N; k++) {
      if (raw < 0 && MD_READ[k] < 0.5) raw = k;
      if (med < 0 && mdMedian(k, w) < 0.5) med = k;
    }
    return { raw: raw, med: med };
  }
  function mdDist(stop, k) { return MD_D0 - MD_STEP * (stop >= 0 ? Math.min(k, stop) : k); }   // true distance to the wall
  function mdSign(T, text, th) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 96;
    var x = c.getContext("2d"); x.fillStyle = th.dark ? "#2b3036" : "#ffffff"; x.fillRect(4, 4, 504, 88);
    x.strokeStyle = th.accent; x.lineWidth = 5; x.strokeRect(4, 4, 504, 88);
    x.fillStyle = th.dark ? "#e8eaed" : "#17191c"; x.font = "600 46px system-ui, sans-serif"; x.textAlign = "center"; x.fillText(text, 256, 64);
    var tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false })); sp.scale.set(0.9, 0.17, 1);
    sp.userData.canvas = c; sp.userData.tex = tex; return sp;
  }
  S.median = {
    title: "Trust each reading, or take the median?",
    animate: true,
    aspect: 0.58,
    duration: function () { return 6000; },
    camera3d: { position: [0.4, -3.6, 2.6], target: [2.2, 0, 0.1] },
    controls: [{ key: "size", label: "median window", min: 1, max: 9, step: 2, value: 5 }],
    readout: function (s) {
      var st = mdStops(s.size);
      function f(k) { return k < 0 ? "never" : "at reading " + k + ", " + mdDist(k, k).toFixed(2) + " m from the wall" + (mdDist(k, k) > 0.7 ? " <span class=\"over\">(nothing was there)</span>" : ""); }
      return "latest reading below 0.5 m: stops " + f(st.raw) + "<br>median of " + s.size + " below 0.5 m: stops <b>" + f(st.med) + "</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var st = mdStops(s.size), k = Math.min(MD_N - 1, Math.floor(s.t * (MD_N - 1) + 1e-9)), gx = 48, gy = 14, gw = w - gx - 16, gh = h - 46;
      function X(i) { return gx + i / (MD_N - 1) * gw; } function Y(d) { return gy + gh - d / 3.2 * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [0, 1, 2, 3].forEach(function (d) { ctx.fillText(d + " m", gx - 6, Y(d) + 4); });
      ctx.textAlign = "center"; ctx.fillText("reading number (one every 0.1 s)", gx + gw / 2, h - 8);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = th.ink; ctx.beginPath(); ctx.moveTo(gx, Y(0.5)); ctx.lineTo(gx + gw, Y(0.5)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = th.ink; ctx.textAlign = "left"; ctx.fillText("stop below 0.5 m", gx + 6, Y(0.5) - 5);
      for (var i = 0; i <= k; i++) { ctx.fillStyle = MD_SPIKES[i] ? "#c2412d" : th.dim; ctx.beginPath(); ctx.arc(X(i), Y(MD_READ[i]), MD_SPIKES[i] ? 4 : 2.5, 0, 7); ctx.fill(); }
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var j = 0; j <= k; j++) { var m = mdMedian(j, s.size); if (j === 0) ctx.moveTo(X(j), Y(m)); else ctx.lineTo(X(j), Y(m)); }
      ctx.stroke();
      [[st.raw, "#c2412d", "latest reading stops"], [st.med, th.accent, "median stops"]].forEach(function (e, n) {
        if (e[0] >= 0 && e[0] <= k) { ctx.strokeStyle = e[1]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(e[0]), gy); ctx.lineTo(X(e[0]), gy + gh); ctx.stroke();
          ctx.fillStyle = e[1]; ctx.textAlign = "left"; ctx.fillText(e[2], X(e[0]) + 4, gy + 14 + n * 14); }
      });
      ctx.textAlign = "center"; ctx.fillStyle = th.accent; ctx.fillText("line: median of " + s.size, gx + gw * 0.55, gy + 14);
      ctx.fillStyle = "#c2412d"; ctx.fillText("red: false echoes", gx + gw * 0.55, gy + 28);
    },
    setup3d: function (T, scene, th) {
      var a = makeTrack(T, th, 4); a.position.y = MD_LANE; scene.add(a);
      var b = makeTrack(T, th, 4, true); b.position.y = -MD_LANE; scene.add(b);
      var wall = new T.Mesh(new T.BoxGeometry(0.2, 3.6, 0.8), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.position.set(MD_WALL + 0.1, 0, 0.4); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var ra = makeRover(T, th.accent), rb = makeRover(T, th.accent);
      ra.group.position.y = MD_LANE; rb.group.position.y = -MD_LANE; scene.add(ra.group); scene.add(rb.group);
      var sa = mdSign(T, "latest reading", th), sb = mdSign(T, "median", th); scene.add(sa); scene.add(sb);
      return { ra: ra, rb: rb, sa: sa, sb: sb, th: th, shown: null };
    },
    update3d: function (h, s) {
      var st = mdStops(s.size), k = Math.min(MD_N - 1, Math.floor(s.t * (MD_N - 1) + 1e-9));
      var xa = MD_WALL - OB_NOSE - mdDist(st.raw, k), xb = MD_WALL - OB_NOSE - mdDist(st.med, k);
      h.ra.group.position.x = xa; h.rb.group.position.x = xb;
      h.ra.wheels.forEach(function (w) { w.rotation.y = xa / h.ra.radius; }); h.rb.wheels.forEach(function (w) { w.rotation.y = xb / h.rb.radius; });
      h.sa.position.set(xa, MD_LANE, 0.75); h.sb.position.set(xb, -MD_LANE, 0.75);
      var label = "median of " + s.size;
      if (label !== h.shown) {   // rewrite the median robot's sign when the window changes
        var x = h.sb.userData.canvas.getContext("2d"); x.clearRect(0, 0, 512, 96);
        x.fillStyle = h.th.dark ? "#2b3036" : "#ffffff"; x.fillRect(4, 4, 504, 88); x.strokeStyle = h.th.accent; x.lineWidth = 5; x.strokeRect(4, 4, 504, 88);
        x.fillStyle = h.th.dark ? "#e8eaed" : "#17191c"; x.font = "600 46px system-ui, sans-serif"; x.textAlign = "center"; x.fillText(label, 256, 64);
        h.sb.userData.tex.needsUpdate = true; h.shown = label;
      }
    }
  };

  // ---- lesson 5.3: count_if over a lidar scan, with the rule written as a lambda ----
  function flKeep(s, d) { return s.rule ? d > s.limit : d < s.limit; }
  S.filter = {
    title: "A scan, filtered by a lambda",
    aspect: 0.62,
    camera3d: { position: [1.0, -2.6, 4.4], target: [2.8, 2.3, 0] },
    controls: [
      { key: "limit", label: "limit", min: 0.3, max: 4, step: 0.1, value: 1.0, unit: "m", digits: 1 },
      { key: "rule", label: "rule (0: d < limit, 1: d > limit)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var sc = lidarScan(), n = 0; sc.forEach(function (d) { if (flKeep(s, d)) n++; });
      return "std::count_if(scan.begin(), scan.end(), [limit](double d) { return d " + (s.rule ? "&gt;" : "&lt;") + " limit; }) = <b>" + n + "</b> of 360, with limit = " + s.limit.toFixed(1);
    },
    draw2d: function (ctx, w, h, s, th) {
      var sc = lidarScan(), R = drawRoom(ctx, w, h, th), X = R.X, Y = R.Y;
      ctx.fillStyle = th.dim;
      LD_BOXES.forEach(function (b) { ctx.fillRect(X(b[0] - b[2] / 2), Y(b[1] + b[3] / 2), b[2] * R.u, b[3] * R.u); });
      ctx.beginPath(); ctx.arc(X(LD_PILLAR[0]), Y(LD_PILLAR[1]), LD_PILLAR[2] * R.u, 0, 7); ctx.fill();
      for (var i = 0; i < 360; i++) {
        var a = i * Math.PI / 180, keep = flKeep(s, sc[i]);
        ctx.strokeStyle = keep ? th.accent : th.line; ctx.globalAlpha = keep ? 0.9 : 0.35; ctx.lineWidth = keep ? 1.5 : 1;
        ctx.beginPath(); ctx.moveTo(X(LD_POS[0]), Y(LD_POS[1])); ctx.lineTo(X(LD_POS[0] + Math.cos(a) * sc[i]), Y(LD_POS[1] + Math.sin(a) * sc[i])); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // the limit, as a circle round the robot
      ctx.setLineDash([5, 4]); ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(LD_POS[0]), Y(LD_POS[1]), s.limit * R.u, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      drawRoverTop(ctx, X(LD_POS[0]), Y(LD_POS[1]), 0, Math.max(8, R.u * 0.2), th);
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var crate = new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 }), Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      LD_BOXES.forEach(function (b) { var m = new T.Mesh(new Rounded(b[2], b[3], 0.5, 3, 0.015), crate); m.position.set(b[0], b[1], 0.25); m.castShadow = m.receiveShadow = true; scene.add(m); });
      var pil = new T.Mesh(new T.CylinderGeometry(LD_PILLAR[2], LD_PILLAR[2], 1.2, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x9aa3ad : 0xdedbd2, roughness: 0.7 }));
      pil.rotation.x = Math.PI / 2; pil.position.set(LD_PILLAR[0], LD_PILLAR[1], 0.6); pil.castShadow = pil.receiveShadow = true; scene.add(pil);
      var kept = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: new T.Color(th.accent) }));
      var rest = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: th.dark ? 0x59606a : 0xa9a397, transparent: true, opacity: 0.35 }));
      scene.add(kept); scene.add(rest);
      var ring = new T.Mesh(new T.RingGeometry(0.985, 1.0, 128), decal(new T.MeshBasicMaterial({ color: th.dark ? 0xe8eaed : 0x17191c }), 2));
      ring.position.set(LD_POS[0], LD_POS[1], 0.004); scene.add(ring);
      var rover = makeRover(T, th.accent); rover.group.position.set(LD_POS[0] - 0.08, LD_POS[1], 0); scene.add(rover.group);
      return { kept: kept, rest: rest, ring: ring, key: null, T: T };
    },
    update3d: function (h, s, T) {
      var key = s.limit + "," + s.rule;
      if (key === h.key) return;
      var sc = lidarScan(), a1 = [], a2 = [], z = 0.33;
      for (var i = 0; i < 360; i++) {
        var a = i * Math.PI / 180, seg = [LD_POS[0], LD_POS[1], z, LD_POS[0] + Math.cos(a) * sc[i], LD_POS[1] + Math.sin(a) * sc[i], z];
        Array.prototype.push.apply(flKeep(s, sc[i]) ? a1 : a2, seg);
      }
      [[h.kept, a1], [h.rest, a2]].forEach(function (p) { p[0].geometry.dispose(); var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p[1], 3)); p[0].geometry = g; });
      h.ring.scale.set(s.limit, s.limit, 1); h.key = key;
    }
  };

  // ---- lesson 5.4: a sensor dropout, handled as std::optional, or papered over with the last reading ----
  // The robot drives at 0.5 m/s; the sensor goes quiet at t = 2 s; a box is put in the way at t = 2.5 s.
  var DO_X0 = 0.5, DO_END = 6.0, DO_BOX = 3.0, DO_BOXT = 2.5, DO_T0 = 2.0, DO_STOP = 0.6, DO_T = 7, DO_DT = 0.05;
  function doRun(s) {
    var x = DO_X0, v = 0, last = null, out = [], crashed = false;
    for (var k = 0; k <= DO_T / DO_DT; k++) {
      var t = k * DO_DT, box = t >= DO_BOXT, nose = x + OB_NOSE, ahead = (box ? DO_BOX : DO_END) - nose;
      var have = !(t >= DO_T0 && t < DO_T0 + s.gap), reading = have ? ahead : (s.policy ? last : null);
      if (have) last = ahead;
      var target = crashed ? 0 : reading === null ? 0 : reading < DO_STOP ? 0 : 0.5;
      v += Math.max(-2 * DO_DT, Math.min(2 * DO_DT, target - v)); x += v * DO_DT;
      if (box && x + OB_NOSE >= DO_BOX) { x = DO_BOX - OB_NOSE; v = 0; crashed = true; }
      out.push({ t: t, x: x, v: v, have: have, reading: reading, box: box, crashed: crashed, ahead: ahead });
    }
    return out;
  }
  S.dropout = {
    title: "A reading that did not arrive",
    animate: true,
    aspect: 0.46,
    duration: function () { return 6000; },
    camera3d: { position: [1.0, -3.4, 1.9], target: [2.8, 0, 0.2] },
    controls: [
      { key: "gap", label: "dropout length", min: 0.5, max: 3.5, step: 0.25, value: 2, unit: "s", digits: 2 },
      { key: "policy", label: "policy (0: optional, 1: last reading)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var run = doRun(s), now = run[Math.round(s.t * (run.length - 1))];
      var what = now.have ? "latest() = " + now.ahead.toFixed(2) + " m" :
        s.policy ? "no reading, but using the last one, " + (now.reading === null ? "none" : now.reading.toFixed(2) + " m") + ": driving blind" : "latest() is empty: holding still";
      return "t = " + now.t.toFixed(1) + " s &nbsp; " + what + (now.crashed ? " &nbsp; <b class=\"over\">hit the box</b>" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = doRun(s), now = run[Math.round(s.t * (run.length - 1))], pad = 26, u = (w - 2 * pad) / 6.2, y = h * 0.72;
      function X(x) { return pad + x * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(0), y); ctx.lineTo(X(DO_END), y); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      for (var m = 0; m <= 6; m++) { ctx.fillRect(X(m) - 1, y, 2, 6); ctx.fillText(m + " m", X(m), y + 18); }
      ctx.fillRect(X(DO_END), y - h * 0.5, 12, h * 0.5);
      if (now.box) { ctx.fillStyle = "#a88b62"; ctx.fillRect(X(DO_BOX), y - 0.45 * u, 0.4 * u, 0.45 * u); }
      var bw = 0.56 * u, bh = bw * 0.36, wr = bw * 0.15, cx = X(now.x);
      ctx.fillStyle = th.ink; ctx.fillRect(cx - bw / 2, y - wr * 2 - bh, bw, bh);
      [cx - bw * 0.3, cx + bw * 0.3].forEach(function (c) { ctx.fillStyle = th.dim; ctx.beginPath(); ctx.arc(c, y - wr, wr, 0, 7); ctx.fill(); });
      var by = y - wr * 2 - bh * 0.5, nose = cx + bw / 2;
      if (now.have) { ctx.strokeStyle = "#c98a12"; ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(nose, by); ctx.lineTo(nose + now.ahead * u, by); ctx.stroke(); ctx.setLineDash([]); }
      else { ctx.fillStyle = "#c2412d"; ctx.fillText("no reading", nose + 40, by - 8); }
      // the dropout, marked on a time line along the top
      var tx = pad, tw = w - 2 * pad;
      ctx.fillStyle = th.line; ctx.fillRect(tx, 18, tw, 4);
      ctx.fillStyle = "#c2412d"; ctx.fillRect(tx + DO_T0 / DO_T * tw, 16, Math.min(s.gap, DO_T - DO_T0) / DO_T * tw, 8);
      ctx.fillStyle = th.ink; ctx.fillRect(tx + now.t / DO_T * tw - 1, 12, 3, 16);
      ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.fillText("time: red is the dropout", tx, 40);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 6));
      var wall = new T.Mesh(new T.BoxGeometry(0.2, 2.4, 0.9), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.position.set(DO_END + 0.1, 0, 0.45); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var box = new T.Mesh(new Rounded(0.4, 0.5, 0.45, 3, 0.015), new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 }));
      box.position.set(DO_BOX + 0.2, 0, 0.225); box.castShadow = box.receiveShadow = true; scene.add(box);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var beam = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1, 8), new T.MeshStandardMaterial({ color: 0xc98a12, emissive: 0xc98a12, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));
      beam.geometry.rotateZ(Math.PI / 2); scene.add(beam);
      var lamp = new T.MeshStandardMaterial({ color: 0x555555, emissive: 0x000000, roughness: 0.3 });
      var bulb = new T.Mesh(new T.SphereGeometry(0.035, 24, 16), lamp); bulb.position.set(-0.16, 0, 0.31); rover.group.add(bulb);
      return { rover: rover, box: box, beam: beam, lamp: lamp };
    },
    update3d: function (h, s) {
      var run = doRun(s), now = run[Math.round(s.t * (run.length - 1))];
      h.rover.group.position.x = now.x;
      h.rover.wheels.forEach(function (w) { w.rotation.y = (now.x - DO_X0) / h.rover.radius; });
      h.box.visible = now.box;
      h.beam.visible = now.have && now.ahead > 0.02;
      var nose = now.x + OB_NOSE; h.beam.scale.set(Math.max(0.001, now.ahead), 1, 1); h.beam.position.set(nose + now.ahead / 2, 0, 0.3);
      var c = now.crashed ? 0xc2412d : now.have ? 0x000000 : 0xc98a12; h.lamp.emissive.setHex(c); h.lamp.color.setHex(c || 0x555555);
    }
  };

  // ---- lesson 5.5: sleep_for drifts, sleep_until keeps the rhythm ----
  // Both loops move their robot 0.5 m/s x 0.01 s = 5 mm per tick, as the code believes dt is 10 ms.
  var RT_T = 6, RT_STEP = 0.005, RT_X0 = 0.5;
  function rtPeriods(s) { return { a: 10 + s.work, b: Math.max(10, s.work) }; }   // milliseconds
  function rtTicks(ms, t) { return Math.floor(t * 1000 / ms + 1e-9); }
  S.rate = {
    title: "sleep_for or sleep_until?",
    animate: true,
    aspect: 0.58,
    duration: function () { return RT_T * 1000; },
    camera3d: { position: [0.6, -3.6, 2.4], target: [2.0, 0, 0.1] },
    controls: [{ key: "work", label: "work per tick", min: 0, max: 15, step: 1, value: 3, unit: "ms" }],
    readout: function (s) {
      var p = rtPeriods(s), t = s.t * RT_T, ta = rtTicks(p.a, t), tb = rtTicks(p.b, t);
      return "t = " + t.toFixed(1) + " s &nbsp; sleep_for: " + (1000 / p.a).toFixed(1) + " ticks/s, " + ta + " ticks, " + (ta * RT_STEP).toFixed(2) + " m" +
        " &nbsp; | &nbsp; sleep_until: <b>" + (1000 / p.b).toFixed(1) + " ticks/s</b>, " + tb + " ticks, <b>" + (tb * RT_STEP).toFixed(2) + " m</b>" +
        (s.work > 10 ? " &nbsp; <span class=\"over\">(the work takes longer than the period: every tick overruns)</span>" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var p = rtPeriods(s), t = s.t * RT_T, pad = 30, tw = w - 2 * pad;
      // the first 100 ms of each loop: when each tick starts, and its work
      ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.fillStyle = th.dim; ctx.textAlign = "left";
      ctx.fillText("the first 100 ms of each loop: a box is one tick's work", pad, 16);
      [["sleep_for", p.a, 34, "#c2412d"], ["sleep_until", p.b, 74, th.accent]].forEach(function (L) {
        ctx.fillStyle = th.ink; ctx.fillText(L[0], pad, L[2] - 4);
        ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pad, L[2] + 16); ctx.lineTo(pad + tw, L[2] + 16); ctx.stroke();
        for (var ms = 0; ms < 100; ms += L[1]) {
          var x = pad + ms / 100 * tw; ctx.fillStyle = L[3]; ctx.fillRect(x, L[2] + 2, Math.max(2, s.work / 100 * tw), 12);
          ctx.fillRect(x, L[2], 2, 18);
        }
      });
      ctx.fillStyle = th.dim; ctx.textAlign = "center";
      for (var m = 0; m <= 100; m += 10) ctx.fillText(m, pad + m / 100 * tw, 112);
      // the two robots on their lanes
      var u = tw / 4, base = h - 20;
      [["sleep_for", rtTicks(p.a, t), base - 46, "#c2412d"], ["sleep_until", rtTicks(p.b, t), base, th.accent]].forEach(function (L) {
        ctx.strokeStyle = th.line; ctx.beginPath(); ctx.moveTo(pad, L[2]); ctx.lineTo(pad + tw, L[2]); ctx.stroke();
        var x = pad + (RT_X0 + L[1] * RT_STEP) * u, bw = 0.56 * u, bh = 14;
        ctx.fillStyle = L[3]; ctx.fillRect(x - bw / 2, L[2] - bh - 6, bw, bh);
        ctx.fillStyle = th.ink; ctx.textAlign = "left"; ctx.fillText((L[1] * RT_STEP).toFixed(2) + " m", x + bw / 2 + 6, L[2] - 8);
      });
      ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.fillText("where each robot has got to", pad, base - 74);
    },
    setup3d: function (T, scene, th) {
      var a = makeTrack(T, th, 4); a.position.y = 0.7; scene.add(a);
      var b = makeTrack(T, th, 4, true); b.position.y = -0.7; scene.add(b);
      var ra = makeRover(T, th.accent), rb = makeRover(T, th.accent);
      ra.group.position.y = 0.7; rb.group.position.y = -0.7; scene.add(ra.group); scene.add(rb.group);
      var sa = mdSign(T, "sleep_for", th), sb = mdSign(T, "sleep_until", th); scene.add(sa); scene.add(sb);
      return { ra: ra, rb: rb, sa: sa, sb: sb };
    },
    update3d: function (h, s) {
      var p = rtPeriods(s), t = s.t * RT_T, xa = RT_X0 + rtTicks(p.a, t) * RT_STEP, xb = RT_X0 + rtTicks(p.b, t) * RT_STEP;
      h.ra.group.position.x = xa; h.rb.group.position.x = xb;
      h.ra.wheels.forEach(function (w) { w.rotation.y = xa / h.ra.radius; }); h.rb.wheels.forEach(function (w) { w.rotation.y = xb / h.rb.radius; });
      h.sa.position.set(xa, 0.7, 0.75); h.sb.position.set(xb, -0.7, 0.75);
    }
  };

  // ---- lesson 5.6: a run logged to CSV, read back and replayed row by row ----
  // The log was "recorded" on lesson 1.9's route: a row every 0.5 s at 0.4 m/s, turning on the spot at each waypoint.
  var RP_LOG = (function () {
    var rows = [], t = 0, calls = wpCalls(), x = WP_START[0], y = WP_START[1], h = 0;
    rows.push({ t: 0, x: x, y: y, h: h });
    calls.forEach(function (c) {
      var turn = Math.atan2(Math.sin(c.head - h), Math.cos(c.head - h)), n = Math.max(1, Math.round(Math.abs(turn) / 0.5));
      for (var i = 1; i <= n; i++) { t += 0.5; rows.push({ t: t, x: x, y: y, h: h + turn * i / n }); }
      h = c.head;
      var steps = Math.max(1, Math.round(c.dist / 0.2));
      for (var j = 1; j <= steps; j++) { t += 0.5; rows.push({ t: t, x: c.from[0] + (c.to[0] - c.from[0]) * j / steps, y: c.from[1] + (c.to[1] - c.from[1]) * j / steps, h: h }); }
      x = c.to[0]; y = c.to[1];
    });
    return rows;
  })();
  function rpRow(s) { return Math.min(RP_LOG.length - 1, Math.round(s.t < 1 ? s.t * (RP_LOG.length - 1) : s.row)); }
  function rpLine(r) { return [r.t.toFixed(1), r.x.toFixed(2), r.y.toFixed(2), r.h.toFixed(3)].join(","); }
  S.replay = {
    title: "Replaying a logged run",
    animate: true,
    aspect: 0.6,
    duration: function () { return 7000; },
    camera3d: { position: [2.4, -3.8, 5.4], target: [3, 2.4, 0] },
    controls: [{ key: "row", label: "row of the log", min: 0, max: RP_LOG.length - 1, step: 1, value: 20 }],
    readout: function (s) {
      var k = rpRow(s), r = RP_LOG[k];
      return "run.csv has " + RP_LOG.length + " rows &nbsp; row " + k + ": <b>" + rpLine(r) + "</b> &nbsp; (t, x, y, heading in radians)";
    },
    draw2d: function (ctx, w, h, s, th) {
      var k = rpRow(s), cw = Math.min(250, w * 0.36), lh = 17, n = Math.floor((h - 40) / lh);
      // the file itself, a few lines either side of the current row
      ctx.fillStyle = th.panel; ctx.fillRect(8, 8, cw, h - 16);
      ctx.strokeStyle = th.line; ctx.strokeRect(8, 8, cw, h - 16);
      ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      var first = Math.max(0, Math.min(RP_LOG.length - n + 1, k - Math.floor(n / 2)));
      ctx.fillStyle = th.dim; ctx.fillText(first === 0 ? "t,x,y,heading" : "...", 16, 26);
      for (var i = 0; i < n - 1 && first + i < RP_LOG.length; i++) {
        var row = first + i, y0 = 26 + (i + 1) * lh;
        if (row === k) { ctx.fillStyle = th.accent; ctx.globalAlpha = 0.25; ctx.fillRect(10, y0 - 12, cw - 4, lh); ctx.globalAlpha = 1; }
        ctx.fillStyle = row === k ? th.ink : th.dim; ctx.fillText(rpLine(RP_LOG[row]), 16, y0);
      }
      // the room, with the path read so far
      ctx.save(); ctx.translate(cw + 16, 0);
      var R = drawRoom(ctx, w - cw - 16, h, th), X = R.X, Y = R.Y;
      ctx.strokeStyle = th.accent; ctx.lineWidth = 3; ctx.beginPath();
      for (var j = 0; j <= k; j++) { if (j === 0) ctx.moveTo(X(RP_LOG[j].x), Y(RP_LOG[j].y)); else ctx.lineTo(X(RP_LOG[j].x), Y(RP_LOG[j].y)); }
      ctx.stroke();
      drawRoverTop(ctx, X(RP_LOG[k].x), Y(RP_LOG[k].y), RP_LOG[k].h, Math.max(7, R.u * 0.2), th);
      ctx.restore();
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var mat = decal(new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }), 2);
      var legs = []; for (var i = 1; i < RP_LOG.length; i++) { var m = floorBar(T, mat, 0.05); scene.add(m); legs.push(m); }
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      return { rover: rover, legs: legs };
    },
    update3d: function (h, s) {
      var k = rpRow(s), r = RP_LOG[k];
      h.legs.forEach(function (m, i) {
        if (i < k) m.setEnds(RP_LOG[i].x, RP_LOG[i].y, RP_LOG[i + 1].x, RP_LOG[i + 1].y, 0.003); else m.visible = false;
      });
      h.rover.group.position.set(r.x, r.y, 0); h.rover.group.rotation.z = r.h;
    }
  };

  // ---- lesson 5.7: odometry from encoder ticks, raw or through a MedianFilter<int, 3> ----
  // Each 0.1 s tick, the encoder reports about 163 new ticks (0.05 m at 1024 ticks a turn on a 0.05 m wheel).
  // Glitches report 9999 instead.
  var TP_N = 50, TP_M = 2 * Math.PI * 0.05 / 1024, TP_GL = [12, 27, 40];
  function tpTicks(s) {
    var out = [];
    for (var k = 0; k < TP_N; k++) {
      var glitch = TP_GL.slice(0, s.glitch).indexOf(k) >= 0;
      out.push(glitch ? 9999 : 163 + Math.round(2 * Math.sin(k * 2.3)));
    }
    return out;
  }
  function tpRun(s) {   // distance believed from raw ticks, and from median-of-3 ticks, after each tick
    var t = tpTicks(s), raw = 0, med = 0, truth = 0, out = [];
    for (var k = 0; k < TP_N; k++) {
      var w = t.slice(Math.max(0, k - 2), k + 1).slice().sort(function (a, b) { return a - b; });
      var m = w[Math.floor(w.length / 2)], real = TP_GL.slice(0, s.glitch).indexOf(k) >= 0 ? 163 : t[k];
      raw += t[k] * TP_M; med += m * TP_M; truth += real * TP_M;
      out.push({ raw: raw, med: med, truth: truth, tick: t[k], m: m });
    }
    return out;
  }
  S.templated = {
    title: "Odometry from encoder ticks, filtered or not",
    animate: true,
    aspect: 0.56,
    duration: function () { return 5000; },
    camera3d: { position: [0.2, -4.2, 3.0], target: [2.4, 0, 0.1] },
    controls: [{ key: "glitch", label: "glitches", min: 0, max: 3, step: 1, value: 1 }],
    readout: function (s) {
      var run = tpRun(s), k = Math.min(TP_N - 1, Math.floor(s.t * TP_N)), r = run[k];
      return "tick " + k + ": encoder says " + r.tick + " &nbsp; filter.update() gives " + r.m +
        " &nbsp; raw odometry " + r.raw.toFixed(2) + " m, <b>filtered " + r.med.toFixed(2) + " m</b>, really driven " + r.truth.toFixed(2) + " m";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = tpRun(s), k = Math.min(TP_N - 1, Math.floor(s.t * TP_N)), gx = 50, gy = 14, gw = w - gx - 16, gh = h - 46, top = Math.max(3, run[TP_N - 1].raw);
      function X(i) { return gx + i / (TP_N - 1) * gw; } function Y(d) { return gy + gh - d / top * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      for (var d = 0; d <= top; d += Math.max(1, Math.round(top / 5))) ctx.fillText(d + " m", gx - 6, Y(d) + 4);
      ctx.textAlign = "center"; ctx.fillText("tick (one every 0.1 s)", gx + gw / 2, h - 8);
      [["truth", th.ink, 1.5, [4, 4]], ["raw", "#c2412d", 2.5, []], ["med", th.accent, 2.5, []]].forEach(function (L) {
        ctx.strokeStyle = L[1]; ctx.lineWidth = L[2]; ctx.setLineDash(L[3]); ctx.beginPath();
        for (var i = 0; i <= k; i++) { if (i === 0) ctx.moveTo(X(i), Y(run[i][L[0]])); else ctx.lineTo(X(i), Y(run[i][L[0]])); }
        ctx.stroke();
      });
      ctx.setLineDash([]); ctx.textAlign = "left";
      ctx.fillStyle = "#c2412d"; ctx.fillText("raw ticks", gx + 8, gy + 14);
      ctx.fillStyle = th.accent; ctx.fillText("MedianFilter<int, 3>", gx + 8, gy + 28);
      ctx.fillStyle = th.ink; ctx.fillText("really driven (dashed)", gx + 8, gy + 42);
    },
    setup3d: function (T, scene, th) {
      var a = makeTrack(T, th, 6); a.position.y = 0.7; scene.add(a);
      var b = makeTrack(T, th, 6, true); b.position.y = -0.7; scene.add(b);
      function ghost(r) { r.group.traverse(function (m) { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.4; m.material.depthWrite = false; } m.castShadow = false; }); return r; }
      var real = makeRover(T, th.accent), ra = ghost(makeRover(T, th.accent)), real2 = makeRover(T, th.accent), rb = ghost(makeRover(T, th.accent));
      real.group.position.y = 0.7; ra.group.position.y = 0.7; real2.group.position.y = -0.7; rb.group.position.y = -0.7;
      [real, ra, real2, rb].forEach(function (r) { scene.add(r.group); });
      var sa = mdSign(T, "raw ticks", th), sb = mdSign(T, "median filter", th); scene.add(sa); scene.add(sb);
      return { real: real, real2: real2, ra: ra, rb: rb, sa: sa, sb: sb };
    },
    update3d: function (h, s) {
      // solid robots: where they really are; see-through ones: where their odometry says they are
      var run = tpRun(s), k = Math.min(TP_N - 1, Math.floor(s.t * TP_N)), r = run[k], x0 = 0.4;
      h.real.group.position.x = x0 + r.truth; h.real2.group.position.x = x0 + r.truth;
      h.ra.group.position.x = x0 + r.raw; h.rb.group.position.x = x0 + r.med;
      [h.real, h.real2].forEach(function (q) { q.wheels.forEach(function (w) { w.rotation.y = r.truth / q.radius; }); });
      h.sa.position.set(x0 + r.raw, 0.7, 0.5); h.sb.position.set(x0 + r.med, -0.7, 0.5);
    }
  };

  // ---- lesson 6.3: scripted tests with a fake sensor, fake motors and a fake clock ----
  // A tick every 100 ms. Scenarios: 0 clear path, 1 a box ahead, 2 the sensor goes quiet, 3 the sensor freezes.
  var FK_N = 30, FK_X0 = 0.5, FK_BOX = 3.0, FK_END = 6.0;
  var FK_NAMES = ["a clear path", "a box ahead", "the sensor goes quiet", "the sensor freezes"];
  function fkRun(s) {
    var x = FK_X0, out = [], frozen = null;
    for (var k = 0; k < FK_N; k++) {
      var t = k * 100, ahead = (s.scenario === 1 ? FK_BOX : FK_END) - (x + OB_NOSE), reading;
      if (s.scenario === 2 && k >= 10) reading = null;
      else if (s.scenario === 3 && k >= 10) reading = frozen;
      else reading = { d: ahead, at: t };
      if (k === 9) frozen = reading;
      var why, cmd;
      if (!reading) { cmd = 0; why = "no reading"; }
      else if (t - reading.at > 500) { cmd = 0; why = "reading " + (t - reading.at) + " ms old: frozen"; }
      else if (reading.d < 0.5) { cmd = 0; why = "too close"; }
      else { cmd = 0.5; why = "clear"; }
      out.push({ t: t, x: x, reading: reading, cmd: cmd, why: why, ahead: ahead });
      x += cmd * 0.1;
    }
    return out;
  }
  S.fakes = {
    title: "A test, played out",
    animate: true,
    aspect: 0.56,
    duration: function () { return 4500; },
    camera3d: { position: [1.0, -3.4, 1.9], target: [2.6, 0, 0.2] },
    controls: [{ key: "scenario", label: "scenario", min: 0, max: 3, step: 1, value: 3 }],
    readout: function (s) {
      var run = fkRun(s), k = Math.min(FK_N - 1, Math.floor(s.t * FK_N)), r = run[k], sent = run.slice(Math.max(0, k - 7), k + 1).map(function (e) { return e.cmd; });
      return "test: " + FK_NAMES[s.scenario] + " &nbsp; clock.now() = " + r.t + " ms &nbsp; sensor: " +
        (r.reading ? r.reading.d.toFixed(2) + " m taken at " + r.reading.at + " ms" : "nothing") + " &nbsp; &rarr; " + r.why +
        "<br>FakeMotors::sent ends <b>[" + sent.join(", ") + "]</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = fkRun(s), k = Math.min(FK_N - 1, Math.floor(s.t * FK_N)), pad = 110, tw = w - pad - 16, cw = tw / FK_N;
      ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left"; ctx.fillStyle = th.dim;
      ["FakeClock", "FakeSensor", "FakeMotors"].forEach(function (n, i) { ctx.fillText(n, 10, 30 + i * 34); });
      for (var i = 0; i <= k; i++) {
        var x = pad + i * cw, r = run[i];
        ctx.fillStyle = th.line; ctx.fillRect(x, 20, cw - 2, 14);                                  // a tick of the clock
        if (r.reading) {
          var stale = r.t - r.reading.at > 500;
          ctx.fillStyle = stale ? "#c98a12" : th.ink; ctx.fillRect(x, 54, cw - 2, 14);
        } else { ctx.strokeStyle = "#c2412d"; ctx.strokeRect(x + 0.5, 54.5, cw - 3, 13); }
        ctx.fillStyle = r.cmd > 0 ? th.accent : "#c2412d"; ctx.fillRect(x, 88, cw - 2, 14);
      }
      ctx.fillStyle = th.dim; ctx.fillText("grey: a tick   dark: a fresh reading   orange: an old one   empty: none   green: drive   red: stop", 10, 124);
      // the robot on its track
      var y = h - 30, u = (w - 40) / 6.2;
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(20 + 6 * u, y); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.fillRect(20 + FK_END * u, y - 60, 10, 60);
      if (s.scenario === 1) { ctx.fillStyle = "#a88b62"; ctx.fillRect(20 + FK_BOX * u, y - 0.45 * u, 0.4 * u, 0.45 * u); }
      var cx = 20 + run[k].x * u, bw = 0.56 * u, bh = 0.2 * u, wr = 0.09 * u;
      ctx.fillStyle = th.ink; ctx.fillRect(cx - bw / 2, y - wr * 2 - bh, bw, bh);
      [cx - bw * 0.3, cx + bw * 0.3].forEach(function (c) { ctx.fillStyle = th.dim; ctx.beginPath(); ctx.arc(c, y - wr, wr, 0, 7); ctx.fill(); });
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 6));
      var wall = new T.Mesh(new T.BoxGeometry(0.2, 2.4, 0.9), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.position.set(FK_END + 0.1, 0, 0.45); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var box = new T.Mesh(new Rounded(0.4, 0.5, 0.45, 3, 0.015), new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 }));
      box.position.set(FK_BOX + 0.2, 0, 0.225); box.castShadow = box.receiveShadow = true; scene.add(box);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var beam = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1, 8), new T.MeshStandardMaterial({ color: 0xc98a12, emissive: 0xc98a12, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));
      beam.geometry.rotateZ(Math.PI / 2); scene.add(beam);
      var lamp = new T.MeshStandardMaterial({ color: 0x555555, emissive: 0x000000, roughness: 0.3 });
      var bulb = new T.Mesh(new T.SphereGeometry(0.035, 24, 16), lamp); bulb.position.set(-0.16, 0, 0.31); rover.group.add(bulb);
      return { rover: rover, box: box, beam: beam, lamp: lamp };
    },
    update3d: function (h, s) {
      var run = fkRun(s), k = Math.min(FK_N - 1, Math.floor(s.t * FK_N)), r = run[k];
      h.rover.group.position.x = r.x; h.rover.wheels.forEach(function (w) { w.rotation.y = (r.x - FK_X0) / h.rover.radius; });
      h.box.visible = s.scenario === 1;
      var fresh = r.reading && r.t - r.reading.at <= 500;
      h.beam.visible = !!fresh; h.beam.scale.set(Math.max(0.001, r.ahead), 1, 1); h.beam.position.set(r.x + OB_NOSE + r.ahead / 2, 0, 0.3);
      var c = r.cmd > 0 ? 0x0b7a5c : 0xc2412d; h.lamp.emissive.setHex(c); h.lamp.color.setHex(c);
    }
  };

  // ---- lesson 6.6: a speed frame on the wire; a flipped bit, caught by the checksum or not ----
  // Sent: both wheels 500 mm/s. The flipped bit turns the left speed's high byte 0x01 into 0x41: 16884 mm/s.
  var WR_SENT = [0xAA, 0x01, 0x04, 0xF4, 0x01, 0xF4, 0x01, 0x05], WR_MAXV = 1.0, WR_TRACK = 0.43;
  function wrFrame(s) {
    var f = WR_SENT.slice(); if (s.corrupt) f[4] ^= 0x40;
    var sum = 0; for (var i = 1; i < 7; i++) sum ^= f[i];
    var ok = sum === f[7], left = (f[3] | (f[4] << 8)), right = (f[5] | (f[6] << 8));
    if (left > 32767) left -= 65536; if (right > 32767) right -= 65536;
    var used = ok || !s.check;
    return { f: f, sum: sum, ok: ok, used: used, left: left, right: right,
             vl: used ? Math.max(-WR_MAXV, Math.min(WR_MAXV, left / 1000)) : 0, vr: used ? Math.max(-WR_MAXV, Math.min(WR_MAXV, right / 1000)) : 0 };
  }
  function wrPath(fr) {   // 4 s of driving with those wheel speeds, as in lesson 3.4
    var x = 0, y = 0, h = 0, dl = 0, dr = 0, out = [{ x: 0, y: 0, h: 0, dl: 0, dr: 0 }], v = (fr.vl + fr.vr) / 2, w = (fr.vr - fr.vl) / WR_TRACK;
    for (var k = 0; k < 200; k++) { x += v * Math.cos(h) * 0.02; y += v * Math.sin(h) * 0.02; h += w * 0.02; dl += fr.vl * 0.02; dr += fr.vr * 0.02; out.push({ x: x, y: y, h: h, dl: dl, dr: dr }); }
    return out;
  }
  function hex2(b) { return (b < 16 ? "0" : "") + b.toString(16).toUpperCase(); }
  S.wire = {
    title: "A frame on the wire",
    animate: true,
    aspect: 0.62,
    duration: function () { return 4000; },
    camera3d: { position: [0.6, -3.6, 3.2], target: [0.6, -0.5, 0] },
    controls: [
      { key: "corrupt", label: "flip a bit on the way (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 1 },
      { key: "check", label: "check the checksum (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 1 }
    ],
    readout: function (s) {
      var fr = wrFrame(s);
      return "received " + fr.f.map(hex2).join(" ") + " &nbsp; XOR of bytes 1 to 6 = " + hex2(fr.sum) + ", checksum byte = " + hex2(fr.f[7]) +
        "<br>" + (fr.used ? (fr.ok ? "checksum matches: " : "<span class=\"over\">not checked:</span> ") + "board drives left " + fr.left + " mm/s, right " + fr.right + " mm/s" +
        (Math.abs(fr.left) > 1000 ? " (the motor's limit cuts the left to 1000)" : "") : "<b>checksum wrong: frame rejected</b>, the motors keep their last command, stopped");
    },
    draw2d: function (ctx, w, h, s, th) {
      var fr = wrFrame(s), bw = Math.min(64, (w - 40) / 8), x0 = 20, y0 = 14, names = ["start", "type", "length", "left", "", "right", "", "check"];
      ctx.font = "600 15px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      for (var i = 0; i < 8; i++) {
        var flipped = s.corrupt && i === 4, bx = x0 + i * bw;
        ctx.fillStyle = flipped ? "#c2412d" : th.card; ctx.fillRect(bx, y0, bw - 6, 34);
        ctx.strokeStyle = i === 7 ? (fr.ok ? th.accent : "#c2412d") : th.line; ctx.lineWidth = 2; ctx.strokeRect(bx, y0, bw - 6, 34);
        ctx.fillStyle = flipped ? "#ffffff" : th.ink; ctx.fillText(hex2(fr.f[i]), bx + (bw - 6) / 2, y0 + 23);
        ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.fillText(names[i], bx + (bw - 6) / 2 + (i === 3 || i === 5 ? (bw) / 2 : 0), y0 + 50);
        ctx.font = "600 15px ui-monospace, Menlo, monospace";
      }
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.fillStyle = fr.ok ? th.accent : "#c2412d";
      ctx.fillText(fr.ok ? "checksum matches" : (s.check ? "checksum wrong: rejected" : "checksum wrong, but not checked"), x0, y0 + 72);
      // the path the board then drives, from above
      var path = wrPath(fr), k = Math.round(s.t * (path.length - 1)), top = y0 + 86, ph = h - top - 8, u = Math.min((w - 40) / 3.4, ph / 2.4), ox = 30 + 0.6 * u, oy = top + ph * 0.6;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1;
      for (var gx = -1; gx <= 3; gx++) { ctx.beginPath(); ctx.moveTo(X(gx), top); ctx.lineTo(X(gx), top + ph); ctx.stroke(); }
      for (var gy = -1; gy <= 2; gy++) { ctx.beginPath(); ctx.moveTo(X(-0.6), Y(gy)); ctx.lineTo(X(2.8), Y(gy)); ctx.stroke(); }
      ctx.strokeStyle = fr.used && !fr.ok ? "#c2412d" : th.accent; ctx.lineWidth = 3; ctx.beginPath();
      for (var j = 0; j <= k; j++) { if (j === 0) ctx.moveTo(X(path[j].x), Y(path[j].y)); else ctx.lineTo(X(path[j].x), Y(path[j].y)); }
      ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.rect(0, top, w, ph); ctx.clip();
      drawRoverTop(ctx, X(path[k].x), Y(path[k].y), path[k].h, 0.28 * u, th); ctx.restore();
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.001; scene.add(floor);
      var grid = new T.GridHelper(20, 20, th.dark ? 0x59606a : 0xb7b2a6, th.dark ? 0x3a4049 : 0xd3cfc6);
      grid.rotation.x = Math.PI / 2; grid.position.z = 0.0005; scene.add(grid);
      var mat = decal(new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6, side: T.DoubleSide }), 2);
      var bad = decal(new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6, side: T.DoubleSide }), 2);
      var ribbon = new T.Mesh(new T.BufferGeometry(), mat); scene.add(ribbon);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      return { rover: rover, ribbon: ribbon, mat: mat, bad: bad, key: null };
    },
    update3d: function (h, s, T) {
      var fr = wrFrame(s), path = wrPath(fr), k = Math.round(s.t * (path.length - 1)), key = s.corrupt + "," + s.check + "," + k;
      if (key !== h.key) {
        var pos = [];
        for (var i = 1; i <= k; i++) {
          var a = path[i - 1], b = path[i], nx = -Math.sin(b.h) * 0.03, ny = Math.cos(b.h) * 0.03, mx = -Math.sin(a.h) * 0.03, my = Math.cos(a.h) * 0.03;
          pos.push(a.x + mx, a.y + my, 0.003, a.x - mx, a.y - my, 0.003, b.x + nx, b.y + ny, 0.003, a.x - mx, a.y - my, 0.003, b.x - nx, b.y - ny, 0.003, b.x + nx, b.y + ny, 0.003);
        }
        h.ribbon.geometry.dispose(); var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
        h.ribbon.geometry = g; h.ribbon.material = fr.used && !fr.ok ? h.bad : h.mat; h.key = key;
      }
      h.rover.group.position.set(path[k].x, path[k].y, 0); h.rover.group.rotation.z = path[k].h;
      h.rover.wheels.forEach(function (w, i) { w.rotation.y = (i < 2 ? path[k].dl : path[k].dr) / h.rover.radius; });
    }
  };

  // ---- lesson 6.7: the whole program, part by part, driving to the wall ----
  // As main.cpp: a wall 3 m ahead, 100 ticks a second, 0.5 m/s until the reading is below 0.5 m.
  var PJ_WALL = 3.0, PJ_N = 502;
  var PJ_RUN = (function () {
    var x = 0, v = 0, out = [];
    for (var k = 0; k < PJ_N; k++) {
      var gap = PJ_WALL - x, cmd = gap < 0.5 ? 0 : 0.5, mm = Math.round(cmd * 1000);
      var lo = mm & 0xFF, hi = (mm >> 8) & 0xFF, sum = 0x01 ^ 0x04 ^ lo ^ hi ^ lo ^ hi;
      v = cmd;                                     // the simulated board takes the speed from the frame
      out.push({ k: k, gap: gap, cmd: cmd, bytes: [0xAA, 0x01, 0x04, lo, hi, lo, hi, sum], v: v });
      x += v * 0.01;
    }
    return out;
  })();
  function pjAt(t) { return PJ_RUN[Math.min(PJ_N - 1, Math.floor(t * (PJ_N - 1)))]; }
  S.project = {
    title: "The whole program, part by part",
    animate: true,
    aspect: 0.6,
    duration: function () { return 6000; },
    camera3d: { position: [0.6, -3.2, 1.8], target: [1.9, 0, 0.2] },
    controls: [],
    readout: function (s) {
      var r = pjAt(s.t);
      return "tick " + r.k + ": SimWorld::latest() = " + r.gap.toFixed(3) + " m &rarr; SafetyController sends " + r.cmd +
        " &rarr; SerialMotorDriver writes " + r.bytes.map(hex2).join(" ") + " &rarr; board decodes " + Math.round(r.v * 1000) + " mm/s";
    },
    draw2d: function (ctx, w, h, s, th) {
      var r = pjAt(s.t), boxes = [
        ["SimWorld (sensor)", r.gap.toFixed(3) + " m"], ["SafetyController", r.cmd ? "drive 0.5" : "stop"],
        ["SerialMotorDriver", Math.round(r.cmd * 1000) + " mm/s"], ["the wire", r.bytes.map(hex2).join(" ")],
        ["board: FrameReader", Math.round(r.v * 1000) + " mm/s"], ["wheels", r.v ? "turning" : "stopped"]];
      var bw = (w - 30) / 3, bh = 46;
      ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      boxes.forEach(function (b, i) {
        var col = i % 3, row = Math.floor(i / 3), x = 10 + (row ? 2 - col : col) * (bw + 5), y = 12 + row * (bh + 30);
        ctx.fillStyle = th.card; ctx.fillRect(x, y, bw, bh); ctx.strokeStyle = i === 1 && !r.cmd ? "#c2412d" : th.line; ctx.lineWidth = 2; ctx.strokeRect(x, y, bw, bh);
        ctx.fillStyle = th.dim; ctx.fillText(b[0], x + bw / 2, y + 17); ctx.fillStyle = th.ink; ctx.font = (i === 3 ? "11px" : "600 13px") + " ui-monospace, Menlo, monospace";
        ctx.fillText(b[1], x + bw / 2, y + 36); ctx.font = "12px ui-monospace, Menlo, monospace";
        b.cx = x; b.cy = y;
      });
      ctx.strokeStyle = th.accent; ctx.fillStyle = th.accent; ctx.lineWidth = 2;
      function arrow(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); var a = Math.atan2(y2 - y1, x2 - x1);
        ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - Math.cos(a - 0.4) * 8, y2 - Math.sin(a - 0.4) * 8); ctx.lineTo(x2 - Math.cos(a + 0.4) * 8, y2 - Math.sin(a + 0.4) * 8); ctx.fill(); }
      for (var c = 0; c < 2; c++) arrow(10 + (c + 1) * (bw + 5) - 5, 12 + bh / 2, 10 + (c + 1) * (bw + 5) + 1, 12 + bh / 2);
      arrow(10 + 2 * (bw + 5) + bw / 2, 12 + bh, 10 + 2 * (bw + 5) + bw / 2, 12 + bh + 28);
      for (var c2 = 2; c2 > 0; c2--) arrow(10 + c2 * (bw + 5) + 1, 12 + bh + 30 + bh / 2, 10 + c2 * (bw + 5) - 5, 12 + bh + 30 + bh / 2);
      // the track below
      var y0 = h - 24, u = (w - 40) / 3.4;
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(20, y0); ctx.lineTo(20 + PJ_WALL * u, y0); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.fillRect(20 + PJ_WALL * u, y0 - 50, 10, 50);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = "#c2412d"; ctx.beginPath(); ctx.moveTo(20 + (PJ_WALL - 0.5) * u, y0 - 50); ctx.lineTo(20 + (PJ_WALL - 0.5) * u, y0); ctx.stroke(); ctx.setLineDash([]);
      var x = 20 + (PJ_WALL - r.gap) * u, bw2 = 0.56 * u, bh2 = 0.2 * u;
      ctx.fillStyle = th.ink; ctx.fillRect(x - bw2, y0 - bh2 - 8, bw2, bh2);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 3));
      var wall = new T.Mesh(new T.BoxGeometry(0.2, 2.4, 0.9), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.position.set(PJ_WALL + 0.1, 0, 0.45); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var line = new T.Mesh(new T.PlaneGeometry(0.02, 1.3), decal(new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 }), 2));
      line.position.set(PJ_WALL - 0.5, 0, 0.002); scene.add(line);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var beam = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1, 8), new T.MeshStandardMaterial({ color: 0xc98a12, emissive: 0xc98a12, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));
      beam.geometry.rotateZ(Math.PI / 2); scene.add(beam);
      var lamp = new T.MeshStandardMaterial({ color: 0x0b7a5c, emissive: 0x0b7a5c, roughness: 0.3 });
      var bulb = new T.Mesh(new T.SphereGeometry(0.035, 24, 16), lamp); bulb.position.set(-0.16, 0, 0.31); rover.group.add(bulb);
      return { rover: rover, beam: beam, lamp: lamp };
    },
    update3d: function (h, s) {
      var r = pjAt(s.t), cx = PJ_WALL - r.gap - OB_NOSE;   // the reading is from the robot's nose
      h.rover.group.position.x = cx; h.rover.wheels.forEach(function (w) { w.rotation.y = cx / h.rover.radius; });
      h.beam.scale.set(Math.max(0.001, r.gap), 1, 1); h.beam.position.set(PJ_WALL - r.gap / 2, 0, 0.3);
      var c = r.cmd ? 0x0b7a5c : 0xc2412d; h.lamp.emissive.setHex(c); h.lamp.color.setHex(c);
    }
  };

  // ---- lesson 7.1: the dot and cross products, as "ahead?" and "left or right?" ----
  var VC_ROBOT = [2.0, 2.0];
  function vcMaths(s) {
    var h = s.heading * Math.PI / 180, fx = Math.cos(h), fy = Math.sin(h), dx = s.gx - VC_ROBOT[0], dy = s.gy - VC_ROBOT[1];
    var dot = fx * dx + fy * dy, cross = fx * dy - fy * dx;
    return { h: h, fx: fx, fy: fy, dx: dx, dy: dy, dot: dot, cross: cross, turn: Math.atan2(cross, dot),
             px: VC_ROBOT[0] + fx * dot, py: VC_ROBOT[1] + fy * dot };   // the foot of the projection
  }
  S.vectors = {
    title: "Ahead or behind, left or right",
    aspect: 0.62,
    camera3d: { position: [2.2, -3.6, 5.0], target: [3, 2.3, 0] },
    controls: [
      { key: "heading", label: "robot heading", min: -180, max: 180, step: 5, value: 0, unit: "deg" },
      { key: "gx", label: "goal x", min: 0.3, max: 5.7, step: 0.1, value: 4, unit: "m", digits: 1 },
      { key: "gy", label: "goal y", min: 0.3, max: 4.7, step: 0.1, value: 3.5, unit: "m", digits: 1 }
    ],
    readout: function (s) {
      var m = vcMaths(s);
      return "dot(facing, to_goal) = <b>" + m.dot.toFixed(2) + "</b> (" + (m.dot > 0 ? "ahead" : "behind") + ") &nbsp; cross(facing, to_goal) = <b>" +
        m.cross.toFixed(2) + "</b> (" + (m.cross > 0 ? "left" : m.cross < 0 ? "right" : "straight") + ") &nbsp; atan2(cross, dot) = <b>" + (m.turn * 180 / Math.PI).toFixed(1) + "&deg;</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var R = drawRoom(ctx, w, h, th), X = R.X, Y = R.Y, m = vcMaths(s), rx = VC_ROBOT[0], ry = VC_ROBOT[1];
      // the facing line, long, faint
      ctx.save(); ctx.beginPath(); ctx.rect(X(0), Y(ROOM_H), ROOM_W * R.u, ROOM_H * R.u); ctx.clip();
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(rx - m.fx * 8), Y(ry - m.fy * 8)); ctx.lineTo(X(rx + m.fx * 8), Y(ry + m.fy * 8)); ctx.stroke();
      ctx.restore();
      // the projection along it, and the side part at right angles
      ctx.strokeStyle = "#c98a12"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(X(rx), Y(ry)); ctx.lineTo(X(m.px), Y(m.py)); ctx.stroke();
      ctx.strokeStyle = "#2f6fd0"; ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(m.px), Y(m.py)); ctx.lineTo(X(s.gx), Y(s.gy)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(rx), Y(ry)); ctx.lineTo(X(s.gx), Y(s.gy)); ctx.stroke();
      // the turn, as an arc
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      ctx.arc(X(rx), Y(ry), R.u * 0.6, -m.h, -(m.h + m.turn), m.turn > 0); ctx.stroke();
      ctx.fillStyle = "#d9622b"; ctx.beginPath(); ctx.arc(X(s.gx), Y(s.gy), 7, 0, 7); ctx.fill();
      drawRoverTop(ctx, X(rx), Y(ry), m.h, Math.max(9, R.u * 0.2), th);
      ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      var lx = X(ROOM_W) + 12, ly = Y(ROOM_H) + 12;
      ctx.fillStyle = "#c98a12"; ctx.fillText("dot:", lx, ly); ctx.fillText("how far ahead", lx, ly + 15);
      ctx.fillStyle = "#2f6fd0"; ctx.fillText("cross:", lx, ly + 40); ctx.fillText("how far to", lx, ly + 55); ctx.fillText("the side", lx, ly + 70);
      ctx.fillStyle = th.accent; ctx.fillText("the turn", lx, ly + 95);
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      function m(c) { return new T.MeshStandardMaterial({ color: new T.Color(c), roughness: 0.6 }); }
      var proj = floorBar(T, m("#c98a12"), 0.06), side = floorBar(T, m("#2f6fd0"), 0.03), line = floorBar(T, m(th.dark ? "#e8eaed" : "#17191c"), 0.03);
      [proj, side, line].forEach(function (b) { scene.add(b); });
      var cone = new T.Group(), cm = new T.MeshStandardMaterial({ color: 0xd9622b, roughness: 0.6 }), wm = new T.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.6 });
      var base = new T.Mesh(new T.BoxGeometry(0.2, 0.2, 0.02), cm); base.position.z = 0.01; cone.add(base);
      var c = new T.Mesh(new T.ConeGeometry(0.07, 0.3, 24), cm); c.rotation.x = Math.PI / 2; c.position.z = 0.17; cone.add(c);
      var band = new T.Mesh(new T.CylinderGeometry(0.043, 0.052, 0.05, 24), wm); band.rotation.x = Math.PI / 2; band.position.z = 0.19; cone.add(band);
      cone.traverse(function (o) { o.castShadow = true; }); scene.add(cone);
      var rover = makeRover(T, th.accent); rover.group.position.set(VC_ROBOT[0], VC_ROBOT[1], 0); scene.add(rover.group);
      return { proj: proj, side: side, line: line, cone: cone, rover: rover };
    },
    update3d: function (h, s) {
      var m = vcMaths(s), rx = VC_ROBOT[0], ry = VC_ROBOT[1];
      h.rover.group.rotation.z = m.h;
      h.proj.setEnds(rx, ry, m.px, m.py, 0.004); h.side.setEnds(m.px, m.py, s.gx, s.gy, 0.004); h.line.setEnds(rx, ry, s.gx, s.gy, 0.003);
      h.cone.position.set(s.gx, s.gy, 0);
    }
  };

  // ---- lesson 7.2: a scan in the robot's frame, turned onto the map by a rotation matrix ----
  function scanAt(headingRad) {   // ranges for a robot at LD_POS facing headingRad; reading i is at i degrees in its own frame
    var out = [];
    for (var i = 0; i < 360; i += 2) {
      var a = headingRad + i * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), ox = LD_POS[0], oy = LD_POS[1];
      var t = Math.min(dx > 0 ? (ROOM_W - ox) / dx : dx < 0 ? -ox / dx : Infinity, dy > 0 ? (ROOM_H - oy) / dy : dy < 0 ? -oy / dy : Infinity);
      LD_BOXES.forEach(function (b) { t = Math.min(t, rayBox(ox, oy, dx, dy, b)); });
      t = Math.min(t, rayCircle(ox, oy, dx, dy, LD_PILLAR), LD_MAX);
      out.push({ x: t * Math.cos(i * Math.PI / 180), y: t * Math.sin(i * Math.PI / 180) });   // robot frame
    }
    return out;
  }
  function rtPlace(s) {   // the points on the map: position + R * p, or position + p if the rotation is forgotten
    var h = s.heading * Math.PI / 180, c = Math.cos(h), sn = Math.sin(h);
    return scanAt(h).map(function (p) {
      return s.apply ? { x: LD_POS[0] + c * p.x - sn * p.y, y: LD_POS[1] + sn * p.x + c * p.y } : { x: LD_POS[0] + p.x, y: LD_POS[1] + p.y };
    });
  }
  S.rotate = {
    title: "Turning a scan onto the map",
    aspect: 0.56,
    camera3d: { position: [1.0, -2.6, 4.4], target: [2.8, 2.3, 0] },
    controls: [
      { key: "heading", label: "robot heading", min: -180, max: 180, step: 5, value: 40, unit: "deg" },
      { key: "apply", label: "multiply by R (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 1 }
    ],
    readout: function (s) {
      var h = s.heading * Math.PI / 180, c = Math.cos(h), sn = Math.sin(h);
      return "R = | " + c.toFixed(3) + " &nbsp;" + (-sn).toFixed(3) + " | &nbsp; | " + sn.toFixed(3) + " &nbsp;" + c.toFixed(3) + " | &nbsp; " +
        (s.apply ? "each point: robot position + R &times; p" : "<span class=\"over\">rotation forgotten: robot position + p</span>");
    },
    draw2d: function (ctx, w, h, s, th) {
      var pw = w * 0.36, scan = scanAt(s.heading * Math.PI / 180), cx = pw / 2 + 6, cy = h / 2, k = Math.min(pw, h) / 11;
      // left: the scan as the robot sees it, always facing right
      ctx.strokeStyle = th.line; ctx.strokeRect(6, 6, pw, h - 12);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left"; ctx.fillText("in the robot's frame", 12, 20);
      ctx.fillStyle = th.accent; scan.forEach(function (p) { ctx.fillRect(cx + p.x * k - 1.5, cy - p.y * k - 1.5, 3, 3); });
      drawRoverTop(ctx, cx, cy, 0, 7, th);
      // right: the map, with the points placed
      ctx.save(); ctx.translate(pw + 14, 0);
      var R = drawRoom(ctx, w - pw - 14, h, th), X = R.X, Y = R.Y;
      ctx.fillStyle = th.dim;
      LD_BOXES.forEach(function (b) { ctx.fillRect(X(b[0] - b[2] / 2), Y(b[1] + b[3] / 2), b[2] * R.u, b[3] * R.u); });
      ctx.beginPath(); ctx.arc(X(LD_PILLAR[0]), Y(LD_PILLAR[1]), LD_PILLAR[2] * R.u, 0, 7); ctx.fill();
      ctx.fillStyle = s.apply ? th.accent : "#c2412d";
      rtPlace(s).forEach(function (p) { ctx.fillRect(X(p.x) - 1.5, Y(p.y) - 1.5, 3, 3); });
      drawRoverTop(ctx, X(LD_POS[0]), Y(LD_POS[1]), s.heading * Math.PI / 180, Math.max(7, R.u * 0.2), th);
      ctx.restore();
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var crate = new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 }), Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      LD_BOXES.forEach(function (b) { var m = new T.Mesh(new Rounded(b[2], b[3], 0.5, 3, 0.015), crate); m.position.set(b[0], b[1], 0.25); m.castShadow = m.receiveShadow = true; scene.add(m); });
      var pil = new T.Mesh(new T.CylinderGeometry(LD_PILLAR[2], LD_PILLAR[2], 1.2, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x9aa3ad : 0xdedbd2, roughness: 0.7 }));
      pil.rotation.x = Math.PI / 2; pil.position.set(LD_PILLAR[0], LD_PILLAR[1], 0.6); pil.castShadow = pil.receiveShadow = true; scene.add(pil);
      var good = new T.PointsMaterial({ color: new T.Color(th.accent), size: 0.1 }), bad = new T.PointsMaterial({ color: 0xc2412d, size: 0.1 });
      var pts = new T.Points(new T.BufferGeometry(), good); scene.add(pts);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      return { pts: pts, good: good, bad: bad, rover: rover, key: null };
    },
    update3d: function (h, s, T) {
      var hd = s.heading * Math.PI / 180;
      h.rover.group.position.set(LD_POS[0] - 0.08 * Math.cos(hd), LD_POS[1] - 0.08 * Math.sin(hd), 0); h.rover.group.rotation.z = hd;
      var key = s.heading + "," + s.apply; if (key === h.key) return;
      var arr = []; rtPlace(s).forEach(function (p) { arr.push(p.x, p.y, 0.33); });
      h.pts.geometry.dispose(); var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(arr, 3)); h.pts.geometry = g;
      h.pts.material = s.apply ? h.good : h.bad; h.key = key;
    }
  };

  // ---- lesson 7.3: three frames, map, robot and lidar, chained by transforms ----
  var CH_ROBOT = [2.5, 2.2], CH_MOUNT = 0.15;
  function chFrames(s) {
    var h = s.heading * Math.PI / 180, m = s.mount * Math.PI / 180;
    var lx = CH_ROBOT[0] + Math.cos(h) * CH_MOUNT, ly = CH_ROBOT[1] + Math.sin(h) * CH_MOUNT, la = h + m;
    var pr = { x: CH_MOUNT + Math.cos(m) * s.seen, y: Math.sin(m) * s.seen };                 // the point in the robot frame
    var pw = { x: lx + Math.cos(la) * s.seen, y: ly + Math.sin(la) * s.seen };                // on the map
    return { h: h, lx: lx, ly: ly, la: la, pr: pr, pw: pw };
  }
  var CH_X = "#c2412d", CH_Y = "#0b7a5c";
  S.chain = {
    title: "Map, robot and lidar frames",
    aspect: 0.62,
    camera3d: { position: [2.4, -3.0, 4.6], target: [2.6, 2.2, 0] },
    controls: [
      { key: "heading", label: "robot heading", min: -180, max: 180, step: 5, value: 90, unit: "deg" },
      { key: "mount", label: "lidar turned on its mount", min: -180, max: 180, step: 15, value: 180, unit: "deg" },
      { key: "seen", label: "point ahead of the lidar", min: 0.2, max: 2.0, step: 0.05, value: 1.0, unit: "m", digits: 2 }
    ],
    readout: function (s) {
      var f = chFrames(s);
      function v(p) { return "(" + fmt(p.x) + ", " + fmt(p.y) + ")"; }
      return "p_lidar = (" + fmt(s.seen) + ", 0) &nbsp; &rarr; robot_from_lidar &rarr; p_robot = " + v(f.pr) + " &nbsp; &rarr; world_from_robot &rarr; <b>p_world = " + v(f.pw) + "</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var R = drawRoom(ctx, w, h, th), X = R.X, Y = R.Y, f = chFrames(s);
      function triad(x, y, a, len, label) {
        [[0, CH_X], [Math.PI / 2, CH_Y]].forEach(function (q) {
          ctx.strokeStyle = q[1]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(X(x), Y(y));
          ctx.lineTo(X(x + Math.cos(a + q[0]) * len), Y(y + Math.sin(a + q[0]) * len)); ctx.stroke();
        });
        ctx.fillStyle = th.ink; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left"; ctx.fillText(label, X(x) + 6, Y(y) + 14);
      }
      drawRoverTop(ctx, X(CH_ROBOT[0]), Y(CH_ROBOT[1]), f.h, Math.max(9, R.u * 0.2), th);
      triad(0.6, 0.6, 0, 0.8, "map (its origin is the corner)");
      triad(CH_ROBOT[0], CH_ROBOT[1], f.h, 0.6, "robot");
      triad(f.lx, f.ly, f.la, 0.4, "lidar");
      ctx.setLineDash([4, 4]); ctx.strokeStyle = "#c98a12"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(f.lx), Y(f.ly)); ctx.lineTo(X(f.pw.x), Y(f.pw.y)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#d9622b"; ctx.beginPath(); ctx.arc(X(f.pw.x), Y(f.pw.y), 6, 0, 7); ctx.fill();
      ctx.textAlign = "left"; ctx.fillStyle = CH_X; ctx.fillText("x axes", X(ROOM_W) + 10, Y(ROOM_H) + 14); ctx.fillStyle = CH_Y; ctx.fillText("y axes", X(ROOM_W) + 10, Y(ROOM_H) + 30);
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      function mat(c) { return new T.MeshStandardMaterial({ color: new T.Color(c), roughness: 0.5 }); }
      function triad() { return [floorBar(T, mat(CH_X), 0.035), floorBar(T, mat(CH_Y), 0.035)]; }
      var tw = triad(), tr = triad(), tl = triad(); tw.concat(tr, tl).forEach(function (b) { scene.add(b); });
      tw[0].setEnds(0.6, 0.6, 1.4, 0.6, 0.005); tw[1].setEnds(0.6, 0.6, 0.6, 1.4, 0.005);   // the map's axes, drawn in from the corner so the wall does not hide them
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      // the lidar on its bracket: a dark puck with a lit window, 15 cm ahead of the robot's centre
      var lid = new T.Group(), dark = new T.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.3 });
      var puck = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.06, 32), dark); puck.rotation.x = Math.PI / 2; lid.add(puck);
      var nose = new T.Mesh(new T.BoxGeometry(0.03, 0.02, 0.02), new T.MeshStandardMaterial({ color: new T.Color(th.accent), emissive: new T.Color(th.accent), emissiveIntensity: 0.5 }));
      nose.position.x = 0.05; lid.add(nose); lid.traverse(function (o) { o.castShadow = true; }); scene.add(lid);
      var beam = new T.Mesh(new T.CylinderGeometry(0.007, 0.007, 1, 8), new T.MeshStandardMaterial({ color: 0xc98a12, emissive: 0xc98a12, emissiveIntensity: 0.6 }));
      beam.geometry.rotateZ(Math.PI / 2); scene.add(beam);
      var dot = new T.Mesh(new T.SphereGeometry(0.05, 20, 14), new T.MeshStandardMaterial({ color: 0xd9622b, roughness: 0.5 })); scene.add(dot);
      return { rover: rover, tr: tr, tl: tl, lid: lid, beam: beam, dot: dot };
    },
    update3d: function (h, s) {
      var f = chFrames(s), z = 0.36;
      h.rover.group.position.set(CH_ROBOT[0], CH_ROBOT[1], 0); h.rover.group.rotation.z = f.h;
      // the robot's axes drawn just above its deck, the lidar's above the lidar, so the body does not hide them
      h.tr[0].setEnds(CH_ROBOT[0], CH_ROBOT[1], CH_ROBOT[0] + Math.cos(f.h) * 0.7, CH_ROBOT[1] + Math.sin(f.h) * 0.7, 0.29);
      h.tr[1].setEnds(CH_ROBOT[0], CH_ROBOT[1], CH_ROBOT[0] - Math.sin(f.h) * 0.7, CH_ROBOT[1] + Math.cos(f.h) * 0.7, 0.29);
      h.tl[0].setEnds(f.lx, f.ly, f.lx + Math.cos(f.la) * 0.45, f.ly + Math.sin(f.la) * 0.45, 0.4);
      h.tl[1].setEnds(f.lx, f.ly, f.lx - Math.sin(f.la) * 0.45, f.ly + Math.cos(f.la) * 0.45, 0.4);
      h.lid.position.set(f.lx, f.ly, z); h.lid.rotation.z = f.la;
      h.beam.scale.set(s.seen, 1, 1); h.beam.rotation.z = f.la; h.beam.position.set((f.lx + f.pw.x) / 2, (f.ly + f.pw.y) / 2, z);
      h.dot.position.set(f.pw.x, f.pw.y, z);
    }
  };

  // ---- lesson 7.4: a camera tilted on a mast, on a robot that has turned: Rz(yaw) * Ry(pitch), or the wrong order ----
  var CM_H = 0.4;
  function cmMul(a, b) { var r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) for (var k = 0; k < 3; k++) r[i][j] += a[i][k] * b[k][j]; return r; }
  function cmRz(a) { var c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; }
  function cmRy(a) { var c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; }
  function cmState(s) {
    var y = s.yaw * Math.PI / 180, p = s.pitch * Math.PI / 180;
    var R = s.order ? cmMul(cmRy(p), cmRz(y)) : cmMul(cmRz(y), cmRy(p));
    var ax = [R[0][0], R[1][0], R[2][0]], hit = null;
    if (ax[2] < -1e-6) { var t = CM_H / -ax[2]; hit = [t * ax[0], t * ax[1], t]; }
    return { yaw: y, R: R, ax: ax, hit: hit };
  }
  S.camera = {
    title: "Where is the camera looking?",
    aspect: 0.56,
    camera3d: { position: [1.7, -0.6, 1.2], target: [0, 0.45, 0.12] },
    zoom: [0.6, 10],
    controls: [
      { key: "yaw", label: "robot yaw", min: -180, max: 180, step: 5, value: 90, unit: "deg" },
      { key: "pitch", label: "camera tilt (pitch)", min: 5, max: 80, step: 1, value: 30, unit: "deg" },
      { key: "order", label: "order (0: Rz*Ry, 1: Ry*Rz)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var c = cmState(s);
      return (s.order ? "<span class=\"over\">Ry(pitch) * Rz(yaw)</span>" : "Rz(yaw) * Ry(pitch)") + " * (1, 0, 0) = <b>(" + c.ax.map(function (v) { return fmt(v + 0); }).join(", ") + ")</b> &nbsp; " +
        (c.hit ? "looks at the floor at (" + fmt(c.hit[0]) + ", " + fmt(c.hit[1]) + "), " + fmt(Math.hypot(c.hit[0], c.hit[1])) + " m away" : "<span class=\"over\">not looking at the floor at all</span>");
    },
    draw2d: function (ctx, w, h, s, th) {
      var c = cmState(s), half = w / 2, u = Math.min(half - 30, h - 40) / 3.2;
      // top view: the robot, and where the camera's view lands
      var ox = half / 2, oy = h / 2;
      ctx.strokeStyle = th.line; ctx.strokeRect(6, 6, half - 12, h - 12);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left"; ctx.fillText("from above", 12, 20);
      if (c.hit) { ctx.strokeStyle = s.order ? "#c2412d" : "#c98a12"; ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + c.hit[0] * u, oy - c.hit[1] * u); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = s.order ? "#c2412d" : "#d9622b"; ctx.beginPath(); ctx.arc(ox + c.hit[0] * u, oy - c.hit[1] * u, 6, 0, 7); ctx.fill(); }
      drawRoverTop(ctx, ox, oy, c.yaw, 0.28 * u, th);
      // side view along the direction the camera points
      var sx = half + 30, gy = h - 30, su = Math.min(half - 60, h - 70) / 1.6;
      ctx.strokeStyle = th.line; ctx.strokeRect(half + 6, 6, half - 12, h - 12);
      ctx.fillStyle = th.dim; ctx.fillText("from the side, along the view", half + 12, 20);
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(half + 14, gy); ctx.lineTo(w - 14, gy); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.fillRect(sx - 3, gy - CM_H * su, 6, CM_H * su);
      var horiz = Math.hypot(c.ax[0], c.ax[1]), down = -c.ax[2];
      if (c.hit) { var d = Math.hypot(c.hit[0], c.hit[1]); ctx.strokeStyle = s.order ? "#c2412d" : "#c98a12"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, gy - CM_H * su); ctx.lineTo(sx + d * su, gy); ctx.stroke();
        ctx.fillStyle = th.ink; ctx.textAlign = "center"; ctx.fillText(fmt(d) + " m", sx + d * su / 2, gy + 16); }
      else { ctx.strokeStyle = "#c2412d"; ctx.beginPath(); ctx.moveTo(sx, gy - CM_H * su); ctx.lineTo(sx + horiz * su, gy - CM_H * su - (-down) * su); ctx.stroke(); }
      ctx.fillStyle = th.accent; ctx.fillRect(sx - 8, gy - CM_H * su - 6, 16, 12);
      ctx.textAlign = "left"; ctx.fillStyle = th.dim; ctx.fillText("mast 0.4 m", sx + 10, gy - CM_H * su / 2);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.001; scene.add(floor);
      var grid = new T.GridHelper(10, 20, th.dark ? 0x59606a : 0xb7b2a6, th.dark ? 0x3a4049 : 0xd3cfc6); grid.rotation.x = Math.PI / 2; grid.position.z = 0.0005; scene.add(grid);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var metal = new T.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.7, roughness: 0.35 });
      var mast = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, CM_H - 0.28, 16), metal); mast.rotation.x = Math.PI / 2; mast.position.set(-0.1, 0, 0.28 + (CM_H - 0.28) / 2); mast.castShadow = true; scene.add(mast);
      // the camera: a body with a lens, oriented by the rotation matrix
      var cam = new T.Group(), body = new T.Mesh(new T.BoxGeometry(0.07, 0.09, 0.06), new T.MeshStandardMaterial({ color: 0x202328, roughness: 0.4 }));
      cam.add(body); var lens = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.03, 24), new T.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.2, metalness: 0.4 }));
      lens.rotation.z = Math.PI / 2; lens.position.x = 0.048; cam.add(lens); cam.traverse(function (o) { o.castShadow = true; }); scene.add(cam);
      var ray = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1, 8), new T.MeshStandardMaterial({ color: 0xc98a12, emissive: 0xc98a12, emissiveIntensity: 0.6 })); scene.add(ray);
      var spot = new T.Mesh(new T.CircleGeometry(0.06, 32), decal(new T.MeshStandardMaterial({ color: 0xd9622b, emissive: 0xd9622b, emissiveIntensity: 0.3 }), 2)); scene.add(spot);
      return { rover: rover, mast: mast, cam: cam, ray: ray, spot: spot, m4: new T.Matrix4(), T: T };
    },
    update3d: function (h, s, T) {
      var c = cmState(s), R = c.R, base = [-0.1 * Math.cos(c.yaw), -0.1 * Math.sin(c.yaw)];
      h.rover.group.rotation.z = c.yaw;
      h.mast.position.set(base[0], base[1], 0.28 + (CM_H - 0.28) / 2);
      h.m4.set(R[0][0], R[0][1], R[0][2], 0, R[1][0], R[1][1], R[1][2], 0, R[2][0], R[2][1], R[2][2], 0, 0, 0, 0, 1);
      h.cam.quaternion.setFromRotationMatrix(h.m4); h.cam.position.set(base[0], base[1], CM_H);
      var col = s.order ? 0xc2412d : 0xc98a12; h.ray.material.color.setHex(col); h.ray.material.emissive.setHex(col);
      var len = c.hit ? c.hit[2] : 2.5, dir = new T.Vector3(c.ax[0], c.ax[1], c.ax[2]);
      h.ray.scale.set(1, len, 1); h.ray.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
      h.ray.position.set(base[0] + dir.x * len / 2, base[1] + dir.y * len / 2, CM_H + dir.z * len / 2);
      h.spot.visible = !!c.hit; if (c.hit) h.spot.position.set(base[0] + c.hit[0], base[1] + c.hit[1], 0.003);
    }
  };

  // ---- lesson 7.5: one turn about one axis, as a quaternion ----
  var QT_Z = 0.7;
  function qtState(s, frac) {
    var az = s.azimuth * Math.PI / 180, el = s.elevation * Math.PI / 180, ang = s.angle * Math.PI / 180 * frac;
    var ax = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)], sn = Math.sin(ang / 2);
    var q = { w: Math.cos(ang / 2), x: ax[0] * sn, y: ax[1] * sn, z: ax[2] * sn };
    function rot(v) {   // v + 2w(u x v) + 2u x (u x v)
      var u = [q.x, q.y, q.z], t = [2 * (u[1] * v[2] - u[2] * v[1]), 2 * (u[2] * v[0] - u[0] * v[2]), 2 * (u[0] * v[1] - u[1] * v[0])];
      return [v[0] + q.w * t[0] + (u[1] * t[2] - u[2] * t[1]), v[1] + q.w * t[1] + (u[2] * t[0] - u[0] * t[2]), v[2] + q.w * t[2] + (u[0] * t[1] - u[1] * t[0])];
    }
    return { ax: ax, q: q, X: rot([1, 0, 0]), Y: rot([0, 1, 0]), Z: rot([0, 0, 1]) };
  }
  S.quat = {
    title: "One turn about one axis",
    animate: true,
    aspect: 0.56,
    duration: function () { return 2500; },
    camera3d: { position: [2.0, -2.2, 1.7], target: [0, 0, QT_Z] },
    zoom: [0.8, 10],
    controls: [
      { key: "azimuth", label: "axis direction", min: 0, max: 355, step: 5, value: 0, unit: "deg" },
      { key: "elevation", label: "axis elevation", min: -90, max: 90, step: 5, value: 90, unit: "deg" },
      { key: "angle", label: "angle", min: 0, max: 360, step: 5, value: 90, unit: "deg" }
    ],
    readout: function (s) {
      var st = qtState(s, s.t), q = st.q;
      return "axis (" + st.ax.map(function (v) { return fmt(v + 0); }).join(", ") + ") &nbsp; q = <b>(" + [q.w, q.x, q.y, q.z].map(function (v) { return (v + 0).toFixed(3); }).join(", ") + ")</b>" +
        " &nbsp; the robot's forward now points along (" + st.X.map(function (v) { return fmt(v + 0); }).join(", ") + ")";
    },
    draw2d: function (ctx, w, h, s, th) {
      var st = qtState(s, s.t), views = [["from above (x, y)", 0, 1], ["from the side (x, z)", 0, 2], ["from the front (y, z)", 1, 2]];
      var pw = w / 3, r = Math.min(pw, h) * 0.32;
      views.forEach(function (v, i) {
        var cx = pw * i + pw / 2, cy = h / 2 + 10;
        ctx.strokeStyle = th.line; ctx.strokeRect(pw * i + 4, 4, pw - 8, h - 8);
        ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center"; ctx.fillText(v[0], cx, 20);
        [[st.ax, th.dim, 1.5, true], [st.X, "#c2412d", 3], [st.Y, "#0b7a5c", 3], [st.Z, "#2f6fd0", 3]].forEach(function (a) {
          ctx.strokeStyle = a[1]; ctx.lineWidth = a[2]; ctx.setLineDash(a[3] ? [5, 4] : []);
          ctx.beginPath(); ctx.moveTo(cx - (a[3] ? a[0][v[1]] * r * 1.2 : 0), cy + (a[3] ? a[0][v[2]] * r * 1.2 : 0));
          ctx.lineTo(cx + a[0][v[1]] * r * (a[3] ? 1.2 : 1), cy - a[0][v[2]] * r * (a[3] ? 1.2 : 1)); ctx.stroke();
        });
        ctx.setLineDash([]);
      });
      ctx.textAlign = "left"; ctx.font = "11px ui-monospace, Menlo, monospace";
      ctx.fillStyle = "#c2412d"; ctx.fillText("robot x", 10, h - 40); ctx.fillStyle = "#0b7a5c"; ctx.fillText("robot y", 10, h - 26); ctx.fillStyle = "#2f6fd0"; ctx.fillText("robot z", 10, h - 12);
      ctx.fillStyle = th.dim; ctx.fillText("dashed: the axis", 80, h - 12);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.001; scene.add(floor);
      var grid = new T.GridHelper(10, 20, th.dark ? 0x59606a : 0xb7b2a6, th.dark ? 0x3a4049 : 0xd3cfc6); grid.rotation.x = Math.PI / 2; grid.position.z = 0.0005; scene.add(grid);
      // the robot, centred on its middle so it turns about it, lifted clear of the floor
      var holder = new T.Group(), rover = makeRover(T, th.accent); rover.group.position.z = -0.17; holder.add(rover.group); holder.position.z = QT_Z; scene.add(holder);
      var ghost = makeRover(T, th.accent); ghost.group.traverse(function (m) { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.18; m.material.depthWrite = false; } m.castShadow = false; });
      ghost.group.position.z = QT_Z - 0.17; scene.add(ghost.group);
      var axis = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1.6, 12), new T.MeshStandardMaterial({ color: 0xd9622b, emissive: 0xd9622b, emissiveIntensity: 0.4 }));
      axis.position.z = QT_Z; scene.add(axis);
      var tip = new T.Mesh(new T.ConeGeometry(0.03, 0.08, 16), axis.material); scene.add(tip);
      return { holder: holder, axis: axis, tip: tip, T: T };
    },
    update3d: function (h, s, T) {
      var st = qtState(s, s.t), q = st.q, dir = new T.Vector3(st.ax[0], st.ax[1], st.ax[2]);
      h.holder.quaternion.set(q.x, q.y, q.z, q.w);
      h.axis.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
      h.tip.quaternion.copy(h.axis.quaternion); h.tip.position.set(dir.x * 0.84, dir.y * 0.84, QT_Z + dir.z * 0.84);
    }
  };

  // ---- lesson 8.1: odometry with a slightly wrong track and wheel size, against the true square ----
  var OD_TRACK = 0.43, OD_START = [1.5, 1.0], OD_SIDE = 2.0, OD_LAPS = 2;
  function odRun(s) {
    // true motion: drive a side, turn 90 degrees on the spot, four times a lap; in small steps
    var steps = [], i, k;
    for (var lap = 0; lap < OD_LAPS; lap++) for (k = 0; k < 4; k++) {
      for (i = 0; i < 40; i++) steps.push({ dl: OD_SIDE / 40, dr: OD_SIDE / 40 });
      for (i = 0; i < 20; i++) { var w = (Math.PI / 2) / 20 * OD_TRACK / 2; steps.push({ dl: -w, dr: w }); }
    }
    var tr = { x: OD_START[0], y: OD_START[1], h: 0 }, od = { x: OD_START[0], y: OD_START[1], h: 0 }, out = [];
    var rs = 1 + s.radius_error / 100, tb = OD_TRACK * (1 - s.track_error / 100);   // what the code believes
    function step(p, dl, dr, track) { var d = (dl + dr) / 2, dt = (dr - dl) / track; p.x += d * Math.cos(p.h + dt / 2); p.y += d * Math.sin(p.h + dt / 2); p.h += dt; }
    out.push({ tx: tr.x, ty: tr.y, th: tr.h, ox: od.x, oy: od.y, oh: od.h });
    steps.forEach(function (st) {
      step(tr, st.dl, st.dr, OD_TRACK);
      step(od, st.dl * rs, st.dr * rs, tb);        // the same ticks, read with the believed sizes
      out.push({ tx: tr.x, ty: tr.y, th: tr.h, ox: od.x, oy: od.y, oh: od.h });
    });
    return out;
  }
  S.odometry = {
    title: "Odometry drifting from the truth",
    animate: true,
    aspect: 0.62,
    duration: function () { return 8000; },
    camera3d: { position: [2.6, -2.6, 5.2], target: [2.6, 2.1, 0] },
    controls: [
      { key: "track_error", label: "track believed too small by", min: -3, max: 3, step: 0.5, value: 1, unit: "%", digits: 1 },
      { key: "radius_error", label: "wheel believed too big by", min: -3, max: 3, step: 0.5, value: 0, unit: "%", digits: 1 }
    ],
    readout: function (s) {
      var run = odRun(s), r = run[Math.round(s.t * (run.length - 1))], e = Math.hypot(r.ox - r.tx, r.oy - r.ty);
      var he = (r.oh - r.th) * 180 / Math.PI;
      return "the odometry is <b>" + (e * 100).toFixed(1) + " cm</b> from the truth, heading off by <b>" + he.toFixed(1) + "&deg;</b>, after " +
        (Math.round(s.t * (run.length - 1)) / (run.length - 1) * OD_LAPS * 4 * OD_SIDE).toFixed(1) + " m of driving";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = odRun(s), k = Math.round(s.t * (run.length - 1)), R = drawRoom(ctx, w, h, th), X = R.X, Y = R.Y;
      function path(fx, fy, col, dash) { ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash(dash); ctx.beginPath();
        for (var i = 0; i <= k; i++) { if (i === 0) ctx.moveTo(X(run[i][fx]), Y(run[i][fy])); else ctx.lineTo(X(run[i][fx]), Y(run[i][fy])); } ctx.stroke(); ctx.setLineDash([]); }
      path("tx", "ty", th.accent, []); path("ox", "oy", "#c2412d", [6, 4]);
      var r = run[k], sz = Math.max(8, R.u * 0.2);
      ctx.globalAlpha = 0.45; drawRoverTop(ctx, X(r.ox), Y(r.oy), r.oh, sz, th); ctx.globalAlpha = 1;
      drawRoverTop(ctx, X(r.tx), Y(r.ty), r.th, sz, th);
      ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      ctx.fillStyle = th.accent; ctx.fillText("where it", X(ROOM_W) + 10, Y(ROOM_H) + 14); ctx.fillText("really went", X(ROOM_W) + 10, Y(ROOM_H) + 29);
      ctx.fillStyle = "#c2412d"; ctx.fillText("where odometry", X(ROOM_W) + 10, Y(ROOM_H) + 50); ctx.fillText("says it went", X(ROOM_W) + 10, Y(ROOM_H) + 65);
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var good = new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }), bad = new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 });
      var real = makeRover(T, th.accent); scene.add(real.group);
      var ghost = makeRover(T, th.accent);
      ghost.group.traverse(function (m) { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.4; m.material.depthWrite = false; } m.castShadow = false; });
      scene.add(ghost.group);
      var tl = [], ol = [];
      for (var i = 0; i < 64; i++) { var a = floorBar(T, good, 0.03), b = floorBar(T, bad, 0.03); scene.add(a); scene.add(b); tl.push(a); ol.push(b); }
      return { real: real, ghost: ghost, tl: tl, ol: ol };
    },
    update3d: function (h, s) {
      var run = odRun(s), k = Math.round(s.t * (run.length - 1)), r = run[k], n = h.tl.length, per = (run.length - 1) / n;
      for (var i = 0; i < n; i++) {   // the two trails, in 64 pieces each
        var a = Math.round(i * per), b = Math.min(k, Math.round((i + 1) * per));
        if (a < k) { h.tl[i].setEnds(run[a].tx, run[a].ty, run[b].tx, run[b].ty, 0.003); h.ol[i].setEnds(run[a].ox, run[a].oy, run[b].ox, run[b].oy, 0.004); }
        else { h.tl[i].visible = false; h.ol[i].visible = false; }
      }
      h.real.group.position.set(r.tx, r.ty, 0); h.real.group.rotation.z = r.th;
      h.ghost.group.position.set(r.ox, r.oy, 0.001); h.ghost.group.rotation.z = r.oh;
    }
  };

  // ---- a small car-like robot: the back axle at its origin, front wheels that steer ----
  var CAR_L = 0.35, CAR_TRACK = 0.3, CAR_R = 0.06;
  function makeCar(T, accent) {
    var g = new T.Group(), Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
    var body = new T.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.35, roughness: 0.45 }), paint = new T.MeshStandardMaterial({ color: new T.Color(accent), roughness: 0.5 });
    var rubber = new T.MeshStandardMaterial({ color: 0x141518, roughness: 0.92 }), hub = new T.MeshStandardMaterial({ color: 0xb9bec5, metalness: 0.8, roughness: 0.3 });
    var b = new T.Mesh(new Rounded(0.52, 0.26, 0.1, 4, 0.025), body); b.position.set(0.175, 0, 0.11); b.castShadow = b.receiveShadow = true; g.add(b);
    var top = new T.Mesh(new Rounded(0.26, 0.22, 0.08, 3, 0.02), body); top.position.set(0.12, 0, 0.2); top.castShadow = true; g.add(top);
    var nose = new T.Mesh(new Rounded(0.04, 0.24, 0.05, 3, 0.012), paint); nose.position.set(0.44, 0, 0.1); nose.castShadow = true; g.add(nose);
    function wheel() { var w = new T.Group(), t = new T.Mesh(new T.CylinderGeometry(CAR_R, CAR_R, 0.045, 32), rubber); t.castShadow = true; w.add(t);
      var h = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.047, 6), hub); w.add(h); return w; }
    var wheels = [], pivots = [];
    [[0, 1], [0, -1], [CAR_L, 1], [CAR_L, -1]].forEach(function (p, i) {
      var spin = wheel(), holder = new T.Group(); holder.add(spin); holder.position.set(p[0], p[1] * (CAR_TRACK / 2 + 0.025), CAR_R); g.add(holder);
      wheels.push(spin); if (i >= 2) pivots.push(holder);
    });
    return { group: g, wheels: wheels, pivots: pivots };   // pivots[0] is the front left, pivots[1] the front right
  }
  // the bicycle model's front wheel angle, shared between the two real wheels as Ackermann steering
  function ackermann(steerRad) {
    if (Math.abs(steerRad) < 1e-6) return [0, 0];
    var R = CAR_L / Math.tan(steerRad), w = CAR_TRACK / 2;
    return [Math.atan(CAR_L / (R - w)), Math.atan(CAR_L / (R + w))];   // left, right
  }

  // ---- lesson 8.2: the bicycle model driving its circle ----
  var BC_START = [0, 0];
  function bcRun(s) {
    var d = s.steer * Math.PI / 180, x = BC_START[0], y = BC_START[1], h = 0, out = [{ x: x, y: y, h: h, dist: 0 }];
    var R = Math.abs(d) < 1e-6 ? Infinity : CAR_L / Math.tan(d), len = isFinite(R) ? Math.min(2 * Math.PI * Math.abs(R), 8) : 4, n = 240;
    for (var k = 1; k <= n; k++) { var ds = len / n; x += ds * Math.cos(h); y += ds * Math.sin(h); h += ds * Math.tan(d) / CAR_L; out.push({ x: x, y: y, h: h, dist: k * ds }); }
    return { path: out, R: R, d: d };
  }
  S.bicycle = {
    title: "A car-like robot's turning circle",
    animate: true,
    aspect: 0.6,
    duration: function () { return 6000; },
    camera3d: { position: [-1.2, -2.6, 2.4], target: [0.4, 0.6, 0.1] },
    zoom: [0.6, 14],
    controls: [{ key: "steer", label: "steering angle", min: -35, max: 35, step: 1, value: 20, unit: "deg" }],
    readout: function (s) {
      var r = bcRun(s), a = ackermann(r.d);
      return isFinite(r.R) ? "R = L / tan(&delta;) = 0.35 / tan(" + s.steer + "&deg;) = <b>" + Math.abs(r.R).toFixed(3) + " m</b>, centre of rotation to the " + (r.R > 0 ? "left" : "right") +
        " &nbsp; Ackermann: left wheel " + (a[0] * 180 / Math.PI).toFixed(1) + "&deg;, right wheel " + (a[1] * 180 / Math.PI).toFixed(1) + "&deg;" : "steering straight: it drives a straight line, no turning circle";
    },
    draw2d: function (ctx, w, h, s, th) {
      var r = bcRun(s), k = Math.round(s.t * (r.path.length - 1)), p = r.path[k], ext = isFinite(r.R) ? Math.min(Math.abs(r.R), 4) : 2;
      var u = Math.min(w, h) / (2 * ext + 1.4), ox = w / 2 - (isFinite(r.R) ? 0 : ext * u), oy = h / 2 + (isFinite(r.R) ? (r.R > 0 ? ext * u * 0.5 : -ext * u * 0.5) : 0);
      if (!isFinite(r.R)) { ox = 40; oy = h / 2; u = (w - 80) / 4.5; }
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      if (isFinite(r.R)) {   // the circle, and its centre: the instantaneous centre of rotation
        ctx.setLineDash([5, 5]); ctx.strokeStyle = th.dim; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(0), Y(r.R), Math.abs(r.R) * u, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#d9622b"; ctx.beginPath(); ctx.arc(X(0), Y(r.R), 5, 0, 7); ctx.fill();
        ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(0), Y(r.R)); ctx.lineTo(X(p.x), Y(p.y));
        ctx.lineTo(X(p.x + Math.cos(p.h) * CAR_L), Y(p.y + Math.sin(p.h) * CAR_L)); ctx.closePath(); ctx.stroke();
      }
      ctx.strokeStyle = th.accent; ctx.lineWidth = 3; ctx.beginPath();
      for (var i = 0; i <= k; i++) { if (i === 0) ctx.moveTo(X(r.path[i].x), Y(r.path[i].y)); else ctx.lineTo(X(r.path[i].x), Y(r.path[i].y)); }
      ctx.stroke();
      // the car from above: body, and the front wheel turned by the steering angle
      ctx.save(); ctx.translate(X(p.x), Y(p.y)); ctx.rotate(-p.h);
      ctx.fillStyle = th.ink; ctx.fillRect(-0.08 * u, -0.13 * u, 0.52 * u, 0.26 * u);
      ctx.save(); ctx.translate(CAR_L * u, 0); ctx.rotate(-r.d); ctx.fillStyle = th.accent; ctx.fillRect(-0.06 * u, -0.025 * u, 0.12 * u, 0.05 * u); ctx.restore();
      ctx.fillStyle = th.dim; ctx.fillRect(-0.06 * u, -0.025 * u, 0.12 * u, 0.05 * u);
      ctx.restore();
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      ctx.fillText("orange: the centre of rotation, and lines to both axles", 10, 16);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.001; scene.add(floor);
      var grid = new T.GridHelper(20, 40, th.dark ? 0x59606a : 0xb7b2a6, th.dark ? 0x3a4049 : 0xd3cfc6); grid.rotation.x = Math.PI / 2; grid.position.z = 0.0005; scene.add(grid);
      var ring = new T.Mesh(new T.RingGeometry(0.99, 1.0, 128), decal(new T.MeshBasicMaterial({ color: th.dark ? 0x9aa3ad : 0x6f6a61 }), 2)); scene.add(ring);
      var centre = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.3, 16), new T.MeshStandardMaterial({ color: 0xd9622b, roughness: 0.5 })); centre.rotation.x = Math.PI / 2; scene.add(centre);
      var trail = []; for (var i = 0; i < 60; i++) { var t = floorBar(T, new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }), 0.03); scene.add(t); trail.push(t); }
      var car = makeCar(T, th.accent); scene.add(car.group);
      return { car: car, ring: ring, centre: centre, trail: trail };
    },
    update3d: function (h, s) {
      var r = bcRun(s), k = Math.round(s.t * (r.path.length - 1)), p = r.path[k], n = h.trail.length, per = (r.path.length - 1) / n, a = ackermann(r.d);
      h.car.group.position.set(p.x, p.y, 0); h.car.group.rotation.z = p.h;
      h.car.pivots[0].rotation.z = a[0]; h.car.pivots[1].rotation.z = a[1];
      h.car.wheels.forEach(function (w) { w.rotation.y = p.dist / CAR_R; });
      var finite = isFinite(r.R); h.ring.visible = finite; h.centre.visible = finite;
      if (finite) { h.ring.scale.set(Math.abs(r.R), Math.abs(r.R), 1); h.ring.position.set(0, r.R, 0.003); h.centre.position.set(0, r.R, 0.15); }
      for (var i = 0; i < n; i++) { var a0 = Math.round(i * per), b0 = Math.min(k, Math.round((i + 1) * per));
        if (a0 < k) h.trail[i].setEnds(r.path[a0].x, r.path[a0].y, r.path[b0].x, r.path[b0].y, 0.004); else h.trail[i].visible = false; }
    }
  };

  // ---- a two-link arm on a table (lessons 8.3 to 8.5): link lengths 0.30 and 0.25 m ----
  var ARM_L1 = 0.30, ARM_L2 = 0.25, ARM_Z = 0.16;
  function armFK(t1, t2) {
    var ex = ARM_L1 * Math.cos(t1), ey = ARM_L1 * Math.sin(t1);
    return { ex: ex, ey: ey, gx: ex + ARM_L2 * Math.cos(t1 + t2), gy: ey + ARM_L2 * Math.sin(t1 + t2) };
  }
  function makeTable(T, scene, th) {
    var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
    floor.receiveShadow = true; floor.position.z = -0.8; scene.add(floor);
    var top = new T.Mesh(new T.BoxGeometry(1.5, 1.4, 0.04), new T.MeshStandardMaterial({ color: th.dark ? 0x5a4a3a : 0xb89a74, roughness: 0.7 }));
    top.position.set(0.1, 0, -0.02); top.receiveShadow = true; top.castShadow = true; scene.add(top);
    var legM = new T.MeshStandardMaterial({ color: 0x3a4049, metalness: 0.5, roughness: 0.4 });
    [[-0.6, -0.65], [0.8, -0.65], [-0.6, 0.65], [0.8, 0.65]].forEach(function (p) {
      var leg = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 0.76), legM); leg.position.set(p[0], p[1], -0.42); leg.castShadow = true; scene.add(leg);
    });
  }
  function makeArm(T, th) {
    var g = new T.Group(), Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
    var dark = new T.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.35, roughness: 0.45 }), metal = new T.MeshStandardMaterial({ color: 0xb9bec5, metalness: 0.8, roughness: 0.3 });
    var paint = new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.5 });
    function add(parent, mesh, x, y, z) { mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; }
    var base = add(g, new T.Mesh(new T.CylinderGeometry(0.07, 0.085, 0.12, 40), dark), 0, 0, 0.06); base.rotation.x = Math.PI / 2;
    var shoulder = new T.Group(); shoulder.position.z = 0.12; g.add(shoulder);
    var m1 = add(shoulder, new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.05, 32), paint), 0, 0, 0.025); m1.rotation.x = Math.PI / 2;
    add(shoulder, new T.Mesh(new Rounded(ARM_L1 + 0.08, 0.07, 0.035, 3, 0.012), dark), ARM_L1 / 2, 0, 0.05);
    var elbow = new T.Group(); elbow.position.set(ARM_L1, 0, 0.05); shoulder.add(elbow);
    var m2 = add(elbow, new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.05, 32), paint), 0, 0, 0.035); m2.rotation.x = Math.PI / 2;
    add(elbow, new T.Mesh(new Rounded(ARM_L2 + 0.06, 0.055, 0.03, 3, 0.01), dark), ARM_L2 / 2, 0, 0.065);
    // the gripper hangs down at the end of link 2: a rod and two fingers
    var tool = new T.Group(); tool.position.set(ARM_L2, 0, 0.065); elbow.add(tool);
    var rod = add(tool, new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 0.14, 16), metal), 0, 0, -0.07); rod.rotation.x = Math.PI / 2;
    add(tool, new T.Mesh(new T.BoxGeometry(0.05, 0.02, 0.012), dark), 0, 0, -0.14);
    [-0.018, 0.018].forEach(function (y) { add(tool, new T.Mesh(new T.BoxGeometry(0.01, 0.008, 0.05), metal), 0, y, -0.17); });
    return { group: g, shoulder: shoulder, elbow: elbow, tool: tool };
  }
  S.arm = {
    title: "A two-link arm on a table",
    aspect: 0.6,
    camera3d: { position: [0.9, -0.9, 0.85], target: [0.15, 0.05, 0.05] },
    zoom: [0.3, 6],
    controls: [
      { key: "shoulder", label: "shoulder θ1", min: -180, max: 180, step: 5, value: 30, unit: "deg" },
      { key: "elbow", label: "elbow θ2", min: -150, max: 150, step: 5, value: 45, unit: "deg" }
    ],
    readout: function (s) {
      var f = armFK(s.shoulder * Math.PI / 180, s.elbow * Math.PI / 180);
      return "elbow at (" + fmt(f.ex) + ", " + fmt(f.ey) + ") &nbsp; link 2 points at &theta;1 + &theta;2 = " + (s.shoulder + s.elbow) + "&deg; &nbsp; gripper at <b>(" + fmt(f.gx) + ", " + fmt(f.gy) + ")</b>, " +
        fmt(Math.hypot(f.gx, f.gy)) + " m from the shoulder";
    },
    draw2d: function (ctx, w, h, s, th) {
      var t1 = s.shoulder * Math.PI / 180, t2 = s.elbow * Math.PI / 180, f = armFK(t1, t2), u = Math.min(w, h) / 1.3, ox = w / 2, oy = h / 2;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      // the workspace ring
      ctx.fillStyle = th.accent; ctx.globalAlpha = 0.1; ctx.beginPath(); ctx.arc(ox, oy, (ARM_L1 + ARM_L2) * u, 0, Math.PI * 2);
      ctx.moveTo(ox + Math.abs(ARM_L1 - ARM_L2) * u, oy); ctx.arc(ox, oy, Math.abs(ARM_L1 - ARM_L2) * u, 0, Math.PI * 2, true); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(ox, oy, (ARM_L1 + ARM_L2) * u, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(-0.6), oy); ctx.lineTo(X(0.6), oy); ctx.stroke();
      // the links, and the angles
      ctx.strokeStyle = th.ink; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(X(f.ex), Y(f.ey)); ctx.stroke();
      ctx.strokeStyle = th.dim; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(X(f.ex), Y(f.ey)); ctx.lineTo(X(f.gx), Y(f.gy)); ctx.stroke(); ctx.lineCap = "butt";
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ox, oy, 0.08 * u, 0, -t1, t1 > 0); ctx.stroke();
      ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(f.ex), Y(f.ey)); ctx.lineTo(X(f.ex + Math.cos(t1) * 0.1), Y(f.ey + Math.sin(t1) * 0.1)); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(X(f.ex), Y(f.ey), 0.06 * u, -t1, -(t1 + t2), t2 > 0); ctx.stroke();
      [[0, 0], [f.ex, f.ey]].forEach(function (p) { ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 7, 0, 7); ctx.fill(); });
      ctx.fillStyle = "#d9622b"; ctx.beginPath(); ctx.arc(X(f.gx), Y(f.gy), 6, 0, 7); ctx.fill();
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left"; ctx.fillText("shaded: every point the gripper can reach", 10, 16);
    },
    setup3d: function (T, scene, th) {
      makeTable(T, scene, th);
      var ring = new T.Mesh(new T.RingGeometry(Math.abs(ARM_L1 - ARM_L2), ARM_L1 + ARM_L2, 96), decal(new T.MeshStandardMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.18, roughness: 0.9 }), 2));
      ring.position.z = 0.002; scene.add(ring);
      var arm = makeArm(T, th); scene.add(arm.group);
      var mark = new T.Mesh(new T.CircleGeometry(0.015, 24), decal(new T.MeshStandardMaterial({ color: 0xd9622b }), 2)); scene.add(mark);
      return { arm: arm, mark: mark };
    },
    update3d: function (h, s) {
      var t1 = s.shoulder * Math.PI / 180, t2 = s.elbow * Math.PI / 180, f = armFK(t1, t2);
      h.arm.shoulder.rotation.z = t1; h.arm.elbow.rotation.z = t2;
      h.mark.position.set(f.gx, f.gy, 0.003);
    }
  };

  // ---- lesson 8.4: inverse kinematics: the arm reaches for a cup ----
  function armIK(x, y) {   // both solutions, or null if out of reach
    var c = (x * x + y * y - ARM_L1 * ARM_L1 - ARM_L2 * ARM_L2) / (2 * ARM_L1 * ARM_L2);
    if (c < -1 - 1e-9 || c > 1 + 1e-9) return null;
    c = Math.max(-1, Math.min(1, c));
    return [1, -1].map(function (sg) { var t2 = sg * Math.acos(c); return [Math.atan2(y, x) - Math.atan2(ARM_L2 * Math.sin(t2), ARM_L1 + ARM_L2 * Math.cos(t2)), t2]; });
  }
  function ikPose(s) {
    var sol = armIK(s.tx, s.ty), goal = sol ? sol[s.which] : [Math.atan2(s.ty, s.tx), 0], e = s.t * s.t * (3 - 2 * s.t);   // ease in and out
    return { sol: sol, t1: goal[0] * e, t2: goal[1] * e, goal: goal };
  }
  function makeCup(T, colour) {
    var g = new T.Group(), m = new T.MeshStandardMaterial({ color: new T.Color(colour), roughness: 0.4 });
    var body = new T.Mesh(new T.CylinderGeometry(0.03, 0.026, 0.08, 32, 1, true), m); body.rotation.x = Math.PI / 2; body.position.z = 0.04; g.add(body);
    var bottom = new T.Mesh(new T.CircleGeometry(0.026, 32), m); bottom.position.z = 0.001; g.add(bottom);
    var handle = new T.Mesh(new T.TorusGeometry(0.018, 0.005, 10, 24, Math.PI), m); handle.position.set(0.03, 0, 0.04); handle.rotation.set(Math.PI / 2, 0, -Math.PI / 2); g.add(handle);
    g.traverse(function (o) { o.castShadow = true; }); g.userData.mat = m; return g;
  }
  S.ik = {
    title: "Reaching for the cup",
    animate: true,
    aspect: 0.6,
    duration: function () { return 1600; },
    camera3d: { position: [0.9, -0.9, 0.85], target: [0.15, 0.05, 0.05] },
    zoom: [0.3, 6],
    controls: [
      { key: "tx", label: "cup x", min: -0.6, max: 0.6, step: 0.01, value: 0.35, unit: "m", digits: 2 },
      { key: "ty", label: "cup y", min: -0.6, max: 0.6, step: 0.01, value: 0.25, unit: "m", digits: 2 },
      { key: "which", label: "solution (0 elbow left, 1 right)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var p = ikPose(s);
      if (!p.sol) return "<span class=\"over\">out of reach</span>: " + fmt(Math.hypot(s.tx, s.ty)) + " m from the shoulder; the arm reaches from 0.05 to 0.55 m";
      function d(a) { return (a * 180 / Math.PI).toFixed(1); }
      return "elbow left: shoulder " + d(p.sol[0][0]) + "&deg;, elbow " + d(p.sol[0][1]) + "&deg; &nbsp; | &nbsp; elbow right: shoulder " + d(p.sol[1][0]) + "&deg;, elbow " + d(p.sol[1][1]) + "&deg; &nbsp; (using " + (s.which ? "right" : "left") + ")";
    },
    draw2d: function (ctx, w, h, s, th) {
      var p = ikPose(s), u = Math.min(w, h) / 1.3, ox = w / 2, oy = h / 2;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      ctx.fillStyle = th.accent; ctx.globalAlpha = 0.08; ctx.beginPath(); ctx.arc(ox, oy, (ARM_L1 + ARM_L2) * u, 0, Math.PI * 2);
      ctx.moveTo(ox + Math.abs(ARM_L1 - ARM_L2) * u, oy); ctx.arc(ox, oy, Math.abs(ARM_L1 - ARM_L2) * u, 0, Math.PI * 2, true); ctx.fill(); ctx.globalAlpha = 1;
      function drawArm(t1, t2, alpha) {
        var f = armFK(t1, t2); ctx.globalAlpha = alpha; ctx.lineCap = "round";
        ctx.strokeStyle = th.ink; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(X(f.ex), Y(f.ey)); ctx.stroke();
        ctx.strokeStyle = th.dim; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(X(f.ex), Y(f.ey)); ctx.lineTo(X(f.gx), Y(f.gy)); ctx.stroke();
        ctx.lineCap = "butt"; ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(X(f.ex), Y(f.ey), 6, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      }
      if (p.sol) drawArm(p.sol[1 - s.which][0], p.sol[1 - s.which][1], 0.18);   // the other solution, faint
      drawArm(p.t1, p.t2, 1);
      ctx.fillStyle = p.sol ? "#d9622b" : "#c2412d"; ctx.beginPath(); ctx.arc(X(s.tx), Y(s.ty), 9, 0, 7); ctx.fill();
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left"; ctx.fillText("faint: the other solution", 10, 16);
    },
    setup3d: function (T, scene, th) {
      makeTable(T, scene, th);
      var ring = new T.Mesh(new T.RingGeometry(Math.abs(ARM_L1 - ARM_L2), ARM_L1 + ARM_L2, 96), decal(new T.MeshStandardMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.14, roughness: 0.9 }), 2));
      ring.position.z = 0.002; scene.add(ring);
      var arm = makeArm(T, th); scene.add(arm.group);
      var cup = makeCup(T, "#e8e4da"); scene.add(cup);
      return { arm: arm, cup: cup };
    },
    update3d: function (h, s) {
      var p = ikPose(s);
      h.arm.shoulder.rotation.z = p.t1; h.arm.elbow.rotation.z = p.t2;
      h.cup.position.set(s.tx, s.ty, 0); h.cup.userData.mat.color.set(p.sol ? "#e8e4da" : "#c2412d");
    }
  };

  // ---- lesson 8.5: the Jacobian, drawn as the ellipse of reachable gripper speeds ----
  var JC_K = 0.35;   // drawing scale: metres on the table per m/s of gripper speed
  function armJ(t1, t2) {
    var s1 = Math.sin(t1), c1 = Math.cos(t1), s12 = Math.sin(t1 + t2), c12 = Math.cos(t1 + t2);
    return [-ARM_L1 * s1 - ARM_L2 * s12, -ARM_L2 * s12, ARM_L1 * c1 + ARM_L2 * c12, ARM_L2 * c12];   // a b c d
  }
  function jcEllipse(J, gx, gy) {   // the gripper speeds for every joint-speed direction of length 1
    var pts = [];
    for (var i = 0; i <= 64; i++) { var f = i / 64 * Math.PI * 2, w1 = Math.cos(f), w2 = Math.sin(f);
      pts.push([gx + JC_K * (J[0] * w1 + J[1] * w2), gy + JC_K * (J[2] * w1 + J[3] * w2)]); }
    return pts;
  }
  S.jacobian = {
    title: "The Jacobian as an ellipse",
    aspect: 0.6,
    camera3d: { position: [0.55, -0.75, 1.0], target: [0.2, 0.15, 0.0] },
    zoom: [0.3, 6],
    controls: [
      { key: "shoulder", label: "shoulder θ1", min: -180, max: 180, step: 5, value: 30, unit: "deg" },
      { key: "elbow", label: "elbow θ2", min: -180, max: 180, step: 1, value: 45, unit: "deg" }
    ],
    readout: function (s) {
      var t1 = s.shoulder * Math.PI / 180, t2 = s.elbow * Math.PI / 180, J = armJ(t1, t2), det = J[0] * J[3] - J[1] * J[2];
      return "J = | " + J[0].toFixed(3) + " &nbsp;" + J[1].toFixed(3) + " ; " + J[2].toFixed(3) + " &nbsp;" + J[3].toFixed(3) + " | &nbsp; det J = L1 L2 sin &theta;2 = <b>" + det.toFixed(4) + "</b>" +
        (Math.abs(det) < 0.008 ? " &nbsp; <span class=\"over\">near a singularity: some directions need huge joint speeds</span>" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var t1 = s.shoulder * Math.PI / 180, t2 = s.elbow * Math.PI / 180, f = armFK(t1, t2), J = armJ(t1, t2), u = Math.min(w, h) / 1.4, ox = w / 2, oy = h / 2;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      ctx.lineCap = "round"; ctx.strokeStyle = th.ink; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(X(f.ex), Y(f.ey)); ctx.stroke();
      ctx.strokeStyle = th.dim; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(X(f.ex), Y(f.ey)); ctx.lineTo(X(f.gx), Y(f.gy)); ctx.stroke(); ctx.lineCap = "butt";
      var el = jcEllipse(J, f.gx, f.gy);
      ctx.fillStyle = th.accent; ctx.globalAlpha = 0.18; ctx.beginPath(); el.forEach(function (p, i) { if (i) ctx.lineTo(X(p[0]), Y(p[1])); else ctx.moveTo(X(p[0]), Y(p[1])); }); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.stroke();
      [[0, 2, "#c2412d", "shoulder"], [1, 3, "#2f6fd0", "elbow"]].forEach(function (c) {
        ctx.strokeStyle = c[2]; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(f.gx), Y(f.gy)); ctx.lineTo(X(f.gx + JC_K * J[c[0]]), Y(f.gy + JC_K * J[c[1]])); ctx.stroke();
      });
      ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(ox, oy, 6, 0, 7); ctx.arc(X(f.ex), Y(f.ey), 6, 0, 7); ctx.fill();
      ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      ctx.fillStyle = "#c2412d"; ctx.fillText("red: the gripper's speed when only the shoulder turns", 10, 16);
      ctx.fillStyle = "#2f6fd0"; ctx.fillText("blue: when only the elbow turns", 10, 31);
      ctx.fillStyle = th.accent; ctx.fillText("green: every speed with joint speeds of 1 rad/s", 10, 46);
    },
    setup3d: function (T, scene, th) {
      makeTable(T, scene, th);
      var arm = makeArm(T, th); scene.add(arm.group);
      var fill = new T.Mesh(new T.BufferGeometry(), decal(new T.MeshStandardMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.3, roughness: 0.9, side: T.DoubleSide }), 2)); scene.add(fill);
      function m(c) { return new T.MeshStandardMaterial({ color: new T.Color(c), roughness: 0.5 }); }
      var c1 = floorBar(T, m("#c2412d"), 0.01), c2 = floorBar(T, m("#2f6fd0"), 0.01); scene.add(c1); scene.add(c2);
      return { arm: arm, fill: fill, c1: c1, c2: c2, T: T };
    },
    update3d: function (h, s, T) {
      var t1 = s.shoulder * Math.PI / 180, t2 = s.elbow * Math.PI / 180, f = armFK(t1, t2), J = armJ(t1, t2);
      h.arm.shoulder.rotation.z = t1; h.arm.elbow.rotation.z = t2;
      var el = jcEllipse(J, f.gx, f.gy), pos = [];
      for (var i = 0; i < el.length - 1; i++) pos.push(f.gx, f.gy, 0.003, el[i][0], el[i][1], 0.003, el[i + 1][0], el[i + 1][1], 0.003);
      h.fill.geometry.dispose(); var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); h.fill.geometry = g;
      h.c1.setEnds(f.gx, f.gy, f.gx + JC_K * J[0], f.gy + JC_K * J[2], 0.005); h.c2.setEnds(f.gx, f.gy, f.gx + JC_K * J[1], f.gy + JC_K * J[3], 0.005);
    }
  };

  // ---- lesson 8.6: a mass on a spring, stepped by explicit or semi-implicit Euler ----
  var IG_K = 100, IG_T = 10, IG_X0 = 0.1, IG_REST = 0.45, IG_TOP = 0.9;
  function igRun(s) {   // positions every step for 10 s; the true answer is 0.1 cos(10 t)
    var dt = s.dt / 1000, x = IG_X0, v = 0, out = [{ t: 0, x: x }];
    for (var t = dt; t <= IG_T + 1e-9; t += dt) {
      var a = -IG_K * x;
      if (s.method) { v += a * dt; x += v * dt; } else { var nx = x + v * dt; v += a * dt; x = nx; }
      out.push({ t: t, x: x });
      if (!isFinite(x) || Math.abs(x) > 1e6) break;
    }
    return out;
  }
  function igAt(run, t) { var k = 0; while (k < run.length - 1 && run[k + 1].t <= t) k++; return run[k]; }
  S.integrate = {
    title: "A spring, stepped two ways",
    animate: true,
    aspect: 0.58,
    duration: function () { return 8000; },
    camera3d: { position: [1.1, -1.4, 0.7], target: [0, 0, 0.45] },
    zoom: [0.4, 8],
    controls: [
      { key: "method", label: "method (0 explicit, 1 semi-implicit)", min: 0, max: 1, step: 1, value: 0 },
      { key: "dt", label: "time step", min: 2, max: 40, step: 1, value: 10, unit: "ms" }
    ],
    readout: function (s) {
      var run = igRun(s), now = igAt(run, s.t * IG_T), big = 0;
      run.forEach(function (p) { if (p.t <= s.t * IG_T) big = Math.max(big, Math.abs(p.x)); });
      return "t = " + (s.t * IG_T).toFixed(1) + " s &nbsp; true position " + fmt(IG_X0 * Math.cos(10 * s.t * IG_T)) + " m &nbsp; simulated <b>" + (Math.abs(now.x) < 1e5 ? fmt(now.x) : "huge") + " m</b> &nbsp; " +
        "biggest swing so far " + (big < 1e5 ? fmt(big) : "huge") + " m" + (big > 0.12 ? " &nbsp; <span class=\"over\">gaining energy from nowhere</span>" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = igRun(s), tn = s.t * IG_T, gx = 50, gy = 14, gw = w - gx - 16, gh = h - 40;
      function X(t) { return gx + t / IG_T * gw; } function Y(x) { return gy + gh / 2 - Math.max(-0.35, Math.min(0.35, x)) / 0.35 * gh / 2; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [-0.3, -0.1, 0.1, 0.3].forEach(function (v) { ctx.fillText(v + " m", gx - 4, Y(v) + 4); ctx.beginPath(); ctx.moveTo(gx, Y(v)); ctx.lineTo(gx + gw, Y(v)); ctx.stroke(); });
      ctx.textAlign = "center"; for (var t = 0; t <= IG_T; t += 2) ctx.fillText(t + " s", X(t), gy + gh + 14);
      ctx.strokeStyle = th.dim; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]); ctx.beginPath();
      for (var i = 0; i <= 400; i++) { var tt = i / 400 * tn; if (i) ctx.lineTo(X(tt), Y(IG_X0 * Math.cos(10 * tt))); else ctx.moveTo(X(tt), Y(IG_X0)); } ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = s.method ? th.accent : "#c2412d"; ctx.lineWidth = 2; ctx.beginPath();
      for (var j = 0; j < run.length && run[j].t <= tn; j++) { if (j) ctx.lineTo(X(run[j].t), Y(run[j].x)); else ctx.moveTo(X(0), Y(run[0].x)); } ctx.stroke();
      ctx.textAlign = "left"; ctx.fillStyle = th.dim; ctx.fillText("dashed: the true swing, 0.1 m", gx + 6, gy + 14);
      ctx.fillStyle = s.method ? th.accent : "#c2412d"; ctx.fillText(s.method ? "semi-implicit Euler" : "explicit Euler", gx + 6, gy + 28);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(20, 20), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; scene.add(floor);
      var metal = new T.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.7, roughness: 0.35 });
      var post = new T.Mesh(new T.BoxGeometry(0.04, 0.04, IG_TOP), metal); post.position.set(-0.25, 0, IG_TOP / 2); post.castShadow = true; scene.add(post);
      var beam = new T.Mesh(new T.BoxGeometry(0.3, 0.04, 0.04), metal); beam.position.set(-0.12, 0, IG_TOP); beam.castShadow = true; scene.add(beam);
      var base = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 0.02), metal); base.position.set(-0.25, 0, 0.01); base.receiveShadow = true; scene.add(base);
      // a coil spring, as a tube along a helix of unit height, stretched to length each frame
      var pts = []; for (var i = 0; i <= 400; i++) { var a = i / 400 * Math.PI * 2 * 14; pts.push(new T.Vector3(Math.cos(a) * 0.03, Math.sin(a) * 0.03, -i / 400)); }
      var coil = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 800, 0.004, 8, false), new T.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.8, roughness: 0.25 }));
      coil.position.set(0, 0, IG_TOP - 0.02); coil.castShadow = true; scene.add(coil);
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var weight = new T.Mesh(new Rounded(0.1, 0.1, 0.08, 3, 0.012), new T.MeshStandardMaterial({ color: new T.Color(th.accent), metalness: 0.3, roughness: 0.4 })); weight.castShadow = true; scene.add(weight);
      return { coil: coil, weight: weight };
    },
    update3d: function (h, s) {
      var now = igAt(igRun(s), s.t * IG_T), x = Math.max(-0.3, Math.min(0.3, now.x)), bottom = IG_REST - x;   // x up is positive
      var len = IG_TOP - 0.02 - (bottom + 0.04);
      h.coil.scale.set(1, 1, Math.max(0.02, len)); h.weight.position.set(0, 0, bottom);
    }
  };

  // ---- lesson 9.1: open loop against the simplest closed loop, with a load on board ----
  var LP_X0 = 0.5, LP_T = 6;
  function lpRun(s) {   // lesson 8.6's robot; commands as in the lesson
    var m = 12 + s.load, x = 0, v = 0, out = [{ t: 0, x: 0, u: 0 }];
    for (var i = 0; i < LP_T * 100; i++) {
      var u = s.method ? (x < 1 ? 1 : 0) : (i < 200 ? 0.3725 : 0);
      var roll = v > 1e-9 ? 0.02 * m * 9.81 : 0, f = 60 * u - 40 * v - roll;
      if (Math.abs(v) < 1e-9 && 60 * u <= 0.02 * m * 9.81) f = 0;
      v += f / m * 0.01; x += v * 0.01; out.push({ t: (i + 1) * 0.01, x: x, u: u });
    }
    return out;
  }
  S.loop = {
    title: "Open loop, or check and correct?",
    animate: true,
    aspect: 0.56,
    duration: function () { return 5000; },
    camera3d: { position: [0.6, -2.6, 1.4], target: [1.6, 0, 0.15] },
    controls: [
      { key: "method", label: "method (0 open loop, 1 full power then off)", min: 0, max: 1, step: 1, value: 0 },
      { key: "load", label: "load on board", min: 0, max: 20, step: 1, value: 10, unit: "kg" }
    ],
    readout: function (s) {
      var run = lpRun(s), now = run[Math.round(s.t * (run.length - 1))], end = run[run.length - 1].x;
      return "t = " + now.t.toFixed(1) + " s &nbsp; command " + now.u.toFixed(2) + " &nbsp; travelled " + now.x.toFixed(3) + " m &nbsp; it ends at <b>" + end.toFixed(3) + " m</b>, " +
        (end < 1 ? (100 * (1 - end)).toFixed(0) + " cm short" : (100 * (end - 1)).toFixed(0) + " cm past the line");
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = lpRun(s), k = Math.round(s.t * (run.length - 1)), gx = 50, gy = 14, gw = w - gx - 16, gh = h * 0.62;
      function X(t) { return gx + t / LP_T * gw; } function Y(x) { return gy + gh - x / 1.8 * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [0, 0.5, 1, 1.5].forEach(function (v) { ctx.fillText(v + " m", gx - 4, Y(v) + 4); });
      ctx.textAlign = "center"; for (var t = 0; t <= LP_T; t++) ctx.fillText(t + " s", X(t), gy + gh + 14);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = th.ink; ctx.beginPath(); ctx.moveTo(gx, Y(1)); ctx.lineTo(gx + gw, Y(1)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = th.ink; ctx.textAlign = "left"; ctx.fillText("the target: 1 m", gx + 6, Y(1) - 5);
      ctx.strokeStyle = s.method ? th.accent : "#c98a12"; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var i = 0; i <= k; i++) { if (i) ctx.lineTo(X(run[i].t), Y(run[i].x)); else ctx.moveTo(X(0), Y(0)); } ctx.stroke();
      // the track below, with the robot and the line
      var ty = h - 14, u = (w - 40) / 2.2, x0 = 20;
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, ty); ctx.lineTo(x0 + 2 * u, ty); ctx.stroke();
      ctx.fillStyle = "#c2412d"; ctx.fillRect(x0 + u - 1, ty - 24, 2, 24);
      var cx = x0 + run[k].x * u; ctx.fillStyle = th.ink; ctx.fillRect(cx - 0.56 * u, ty - 16, 0.56 * u, 12);
      ctx.fillStyle = "#a88b62"; var cs = 6 + s.load * 0.6; ctx.fillRect(cx - 0.36 * u, ty - 16 - cs, cs * 1.2, cs);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 3));
      var line = new T.Mesh(new T.PlaneGeometry(0.03, 1.3), decal(new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 }), 2));
      line.position.set(LP_X0 + 1 + OB_NOSE, 0, 0.002); scene.add(line);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var crate = new T.Mesh(new Rounded(1, 1, 1, 3, 0.06), new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 }));
      crate.castShadow = true; rover.group.add(crate);
      return { rover: rover, crate: crate };
    },
    update3d: function (h, s) {
      var run = lpRun(s), r = run[Math.round(s.t * (run.length - 1))], x = LP_X0 + r.x;
      h.rover.group.position.x = x; h.rover.wheels.forEach(function (w) { w.rotation.y = r.x / h.rover.radius; });
      var size = 0.05 + s.load * 0.009;   // the crate grows with the load
      h.crate.visible = s.load > 0; h.crate.scale.set(size * 1.2, size * 1.2, size); h.crate.position.set(-0.04, 0, 0.28 + size / 2);
    }
  };

  // ---- lesson 9.2: proportional control, the command is the gain times the error ----
  var PC_T = 8;
  function pcRun(s) {   // lesson 9.2's robot and controller, exactly
    var m = 12 + s.load, x = 0, v = 0, rr = 0.02 * m * 9.81, out = [{ t: 0, x: 0, u: 0 }], peak = 0;
    for (var i = 0; i < PC_T * 100; i++) {
      var u = Math.max(-1, Math.min(1, s.kp * (1 - x)));
      var roll = v > 1e-9 ? rr : (v < -1e-9 ? -rr : 0), f = 60 * u - 40 * v - roll;
      if (Math.abs(v) < 1e-9 && Math.abs(60 * u) <= rr) f = 0;
      v += f / m * 0.01; x += v * 0.01; peak = Math.max(peak, x); out.push({ t: (i + 1) * 0.01, x: x, u: u });
    }
    out.peak = peak;
    return out;
  }
  S.pcontrol = {
    title: "Push in proportion to the error",
    animate: true,
    aspect: 0.56,
    duration: function () { return 6000; },
    camera3d: { position: [0.6, -2.6, 1.4], target: [1.6, 0, 0.15] },
    controls: [
      { key: "kp", label: "proportional gain Kp", min: 0.5, max: 8, step: 0.5, value: 2, digits: 1 },
      { key: "load", label: "load on board", min: 0, max: 20, step: 1, value: 0, unit: "kg" }
    ],
    readout: function (s) {
      var run = pcRun(s), now = run[Math.round(s.t * (run.length - 1))], end = run[run.length - 1].x;
      var over = Math.max(0, run.peak - 1);
      return "t = " + now.t.toFixed(1) + " s &nbsp; error " + (1 - now.x).toFixed(3) + " m &nbsp; command " + now.u.toFixed(2) +
        (Math.abs(now.u) >= 1 ? " (clamped)" : "") + " &nbsp; overshoot <b>" + (100 * over).toFixed(1) + " cm</b> &nbsp; ends " +
        (end < 1 ? (100 * (1 - end)).toFixed(1) + " cm short" : (100 * (end - 1)).toFixed(1) + " cm past");
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = pcRun(s), k = Math.round(s.t * (run.length - 1)), gx = 50, gy = 14, gw = w - gx - 16, gh = h * 0.62;
      function X(t) { return gx + t / PC_T * gw; } function Y(x) { return gy + gh - x / 1.4 * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [0, 0.5, 1].forEach(function (v) { ctx.fillText(v + " m", gx - 4, Y(v) + 4); });
      ctx.textAlign = "center"; for (var t = 0; t <= PC_T; t += 2) ctx.fillText(t + " s", X(t), gy + gh + 14);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = th.ink; ctx.beginPath(); ctx.moveTo(gx, Y(1)); ctx.lineTo(gx + gw, Y(1)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = th.ink; ctx.textAlign = "left"; ctx.fillText("the target: 1 m", gx + 6, Y(1) + 14);
      // the command, as a faint band along the bottom of the graph
      ctx.strokeStyle = th.dim; ctx.lineWidth = 1; ctx.beginPath();
      for (var j = 0; j <= k; j++) { var cy = gy + gh - 6 - run[j].u * 22; if (j) ctx.lineTo(X(run[j].t), cy); else ctx.moveTo(X(0), cy); } ctx.stroke();
      ctx.fillStyle = th.dim; ctx.textAlign = "right"; ctx.fillText("command", gx + gw - 4, gy + gh - 32);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var i = 0; i <= k; i++) { if (i) ctx.lineTo(X(run[i].t), Y(run[i].x)); else ctx.moveTo(X(0), Y(0)); } ctx.stroke();
      var ty = h - 14, u = (w - 40) / 2.2, x0 = 20;
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, ty); ctx.lineTo(x0 + 2 * u, ty); ctx.stroke();
      ctx.fillStyle = "#c2412d"; ctx.fillRect(x0 + u - 1, ty - 24, 2, 24);
      var cx = x0 + run[k].x * u; ctx.fillStyle = th.ink; ctx.fillRect(cx - 0.56 * u, ty - 16, 0.56 * u, 12);
      if (s.load > 0) { ctx.fillStyle = "#a88b62"; var cs = 6 + s.load * 0.6; ctx.fillRect(cx - 0.36 * u, ty - 16 - cs, cs * 1.2, cs); }
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 3));
      var line = new T.Mesh(new T.PlaneGeometry(0.03, 1.3), decal(new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 }), 2));
      line.position.set(LP_X0 + 1 + OB_NOSE, 0, 0.002); scene.add(line);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var crate = new T.Mesh(new Rounded(1, 1, 1, 3, 0.06), new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 }));
      crate.castShadow = true; rover.group.add(crate);
      return { rover: rover, crate: crate };
    },
    update3d: function (h, s) {
      var run = pcRun(s), r = run[Math.round(s.t * (run.length - 1))], x = LP_X0 + r.x;
      h.rover.group.position.x = x; h.rover.wheels.forEach(function (w) { w.rotation.y = r.x / h.rover.radius; });
      var size = 0.05 + s.load * 0.009;
      h.crate.visible = s.load > 0; h.crate.scale.set(size * 1.2, size * 1.2, size); h.crate.position.set(-0.04, 0, 0.28 + size / 2);
    }
  };

  // ---- lesson 9.3: PID, driving 1 m on the flat or holding 1 m on a 10% slope ----
  function pidRun(s) {   // lesson 9.3's robot and Pid struct, exactly
    var m = 12, slope = s.job ? 0.1 : 0, x = s.job ? 1 : 0, v = 0, rr = 0.02 * m * 9.81, g = m * 9.81 * slope;
    var integral = 0, prev = 0, first = true, out = [{ t: 0, x: x, u: 0 }], peak = x;
    for (var i = 0; i < PC_T * 100; i++) {
      var e = 1 - x; integral += e * 0.01;
      var rate = first ? 0 : (e - prev) / 0.01; first = false; prev = e;
      var u = Math.max(-1, Math.min(1, s.kp * e + s.ki * integral + s.kd * rate));
      var push = 60 * u - g, f = push - 40 * v - (v > 1e-9 ? rr : (v < -1e-9 ? -rr : 0));
      if (Math.abs(v) < 1e-9 && Math.abs(push) <= rr) f = 0;
      v += f / m * 0.01; x += v * 0.01; peak = Math.max(peak, x); out.push({ t: (i + 1) * 0.01, x: x, u: u });
    }
    out.peak = peak;
    return out;
  }
  S.pid = {
    title: "Three ways to look at the error",
    animate: true,
    aspect: 0.56,
    duration: function () { return 6000; },
    camera3d: { position: [0.6, -2.6, 1.5], target: [1.6, 0, 0.25] },
    controls: [
      { key: "job", label: "job (0 drive 1 m on the flat, 1 hold 1 m on a 10% slope)", min: 0, max: 1, step: 1, value: 0 },
      { key: "kp", label: "Kp, the error now", min: 0, max: 8, step: 0.5, value: 3, digits: 1 },
      { key: "ki", label: "Ki, the error added up", min: 0, max: 4, step: 0.5, value: 0, digits: 1 },
      { key: "kd", label: "Kd, how fast it changes", min: 0, max: 1.5, step: 0.1, value: 0.5, digits: 1 }
    ],
    readout: function (s) {
      var run = pidRun(s), now = run[Math.round(s.t * (run.length - 1))], end = run[run.length - 1].x;
      return "t = " + now.t.toFixed(1) + " s &nbsp; error " + (1 - now.x).toFixed(3) + " m &nbsp; command " + now.u.toFixed(3) +
        (Math.abs(now.u) >= 1 ? " (clamped)" : "") + " &nbsp; overshoot <b>" + (100 * Math.max(0, run.peak - 1)).toFixed(1) + " cm</b> &nbsp; ends " +
        (Math.abs(end - 1) < 0.0005 ? "on the target" : end < 1 ? (100 * (1 - end)).toFixed(1) + " cm short" : (100 * (end - 1)).toFixed(1) + " cm past");
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = pidRun(s), k = Math.round(s.t * (run.length - 1)), gx = 50, gy = 14, gw = w - gx - 16, gh = h * 0.62;
      var lo = s.job ? 0.8 : 0, hi = s.job ? 1.1 : 1.4;
      function X(t) { return gx + t / PC_T * gw; } function Y(x) { return gy + gh - (x - lo) / (hi - lo) * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      (s.job ? [0.8, 0.9, 1] : [0, 0.5, 1]).forEach(function (v) { ctx.fillText(v + " m", gx - 4, Y(v) + 4); });
      ctx.textAlign = "center"; for (var t = 0; t <= PC_T; t += 2) ctx.fillText(t + " s", X(t), gy + gh + 14);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = th.ink; ctx.beginPath(); ctx.moveTo(gx, Y(1)); ctx.lineTo(gx + gw, Y(1)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = th.ink; ctx.textAlign = "left"; ctx.fillText("the target: 1 m", gx + 6, Y(1) - 5);
      ctx.strokeStyle = th.dim; ctx.lineWidth = 1; ctx.beginPath();
      for (var j = 0; j <= k; j++) { var cy = gy + gh - 28 - run[j].u * 22; if (j) ctx.lineTo(X(run[j].t), cy); else ctx.moveTo(X(0), cy); } ctx.stroke();
      ctx.fillStyle = th.dim; ctx.textAlign = "right"; ctx.fillText("command (0 dashed)", gx + gw - 4, gy + gh - 56);
      ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(gx, gy + gh - 28); ctx.lineTo(gx + gw, gy + gh - 28); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var i = 0; i <= k; i++) { var yy = Y(Math.max(lo, Math.min(hi, run[i].x))); if (i) ctx.lineTo(X(run[i].t), yy); else ctx.moveTo(X(0), yy); } ctx.stroke();
      // the track below, tilted for the slope (drawn steeper than 10% so it shows)
      var u = (w - 40) / 2.2, x0 = 20, ty = h - 14, tilt = s.job ? 0.12 : 0;
      ctx.save(); ctx.translate(x0, ty); ctx.rotate(-tilt);
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(2 * u, 0); ctx.stroke();
      ctx.fillStyle = "#c2412d"; ctx.fillRect(u - 1, -24, 2, 24);
      ctx.fillStyle = th.ink; ctx.fillRect(run[k].x * u - 0.56 * u, -16, 0.56 * u, 12);
      ctx.restore();
    },
    setup3d: function (T, scene, th) {
      var world = new T.Group(); scene.add(world);
      world.add(makeTrack(T, th, 3));
      var line = new T.Mesh(new T.PlaneGeometry(0.03, 1.3), decal(new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 }), 2));
      line.position.set(LP_X0 + 1 + OB_NOSE, 0, 0.002); world.add(line);
      var rover = makeRover(T, th.accent); world.add(rover.group);
      return { world: world, rover: rover };
    },
    update3d: function (h, s) {
      var run = pidRun(s), r = run[Math.round(s.t * (run.length - 1))];
      h.world.rotation.y = s.job ? -Math.atan(0.1) : 0;      // a real 10% climb
      h.world.position.z = s.job ? 0.2 : 0;
      h.rover.group.position.x = LP_X0 + r.x; h.rover.wheels.forEach(function (w) { w.rotation.y = r.x / h.rover.radius; });
    }
  };

  // ---- lesson 9.4: windup, driving 1 m up a 10% slope with PID (3, 2, 0.5) ----
  var AW_T = 10;
  function awRun(s) {   // lesson 9.4's robot and Pid, exactly
    var m = 12 + s.load, x = 0, v = 0, rr = 0.02 * m * 9.81, g = m * 9.81 * 0.1, kp = 3, ki = 2, kd = 0.5;
    var integral = 0, prev = 0, first = true, out = [{ t: 0, x: 0, u: 0, i: 0 }], peak = 0;
    for (var n = 0; n < AW_T * 100; n++) {
      var e = 1 - x, rate = first ? 0 : (e - prev) / 0.01; first = false; prev = e;
      var trial = kp * e + ki * (integral + e * 0.01) + kd * rate;
      var pinned = (trial >= 1 && e > 0) || (trial <= -1 && e < 0);
      if (!s.anti || !pinned) integral += e * 0.01;
      var u = Math.max(-1, Math.min(1, kp * e + ki * integral + kd * rate));
      var push = 60 * u - g, f = push - 40 * v - (v > 1e-9 ? rr : (v < -1e-9 ? -rr : 0));
      if (Math.abs(v) < 1e-9 && Math.abs(push) <= rr) f = 0;
      v += f / m * 0.01; x += v * 0.01; peak = Math.max(peak, x);
      out.push({ t: (n + 1) * 0.01, x: x, u: u, i: ki * integral });
    }
    out.peak = peak;
    return out;
  }
  S.windup = {
    title: "When the integral keeps asking",
    animate: true,
    aspect: 0.56,
    duration: function () { return 7000; },
    camera3d: { position: [0.6, -2.6, 1.5], target: [1.6, 0, 0.25] },
    controls: [
      { key: "anti", label: "anti-windup (0 off, 1 on)", min: 0, max: 1, step: 1, value: 0 },
      { key: "load", label: "load on board", min: 0, max: 20, step: 1, value: 0, unit: "kg" }
    ],
    readout: function (s) {
      var run = awRun(s), now = run[Math.round(s.t * (run.length - 1))];
      return "t = " + now.t.toFixed(1) + " s &nbsp; command " + now.u.toFixed(2) + (Math.abs(now.u) >= 1 ? " (at its limit)" : "") +
        " &nbsp; I term " + now.i.toFixed(2) + " &nbsp; overshoot <b>" + (100 * Math.max(0, run.peak - 1)).toFixed(1) + " cm</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = awRun(s), k = Math.round(s.t * (run.length - 1)), gx = 50, gy = 14, gw = w - gx - 16, gh = h * 0.62;
      function X(t) { return gx + t / AW_T * gw; } function Y(x) { return gy + gh - x / 1.8 * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [0, 0.5, 1, 1.5].forEach(function (v) { ctx.fillText(v + " m", gx - 4, Y(v) + 4); });
      ctx.textAlign = "center"; for (var t = 0; t <= AW_T; t += 2) ctx.fillText(t + " s", X(t), gy + gh + 14);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = th.ink; ctx.beginPath(); ctx.moveTo(gx, Y(1)); ctx.lineTo(gx + gw, Y(1)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = th.ink; ctx.textAlign = "left"; ctx.fillText("the target: 1 m", gx + 6, Y(1) - 5);
      // the I term's share of the command, on the same scale as metres (1 = full power)
      ctx.strokeStyle = "#c98a12"; ctx.lineWidth = 1.5; ctx.beginPath();
      for (var j = 0; j <= k; j++) { var yi = Y(Math.max(0, Math.min(1.8, run[j].i))); if (j) ctx.lineTo(X(run[j].t), yi); else ctx.moveTo(X(0), yi); } ctx.stroke();
      ctx.fillStyle = "#c98a12"; ctx.textAlign = "right"; ctx.fillText("I term (1 = full power)", gx + gw - 4, gy + 12);
      ctx.fillStyle = th.accent; ctx.fillText("distance", gx + gw - 4, gy + 26);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var i = 0; i <= k; i++) { if (i) ctx.lineTo(X(run[i].t), Y(run[i].x)); else ctx.moveTo(X(0), Y(0)); } ctx.stroke();
      var u = (w - 40) / 2.2, x0 = 20, ty = h - 14;
      ctx.save(); ctx.translate(x0, ty); ctx.rotate(-0.12);
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(2 * u, 0); ctx.stroke();
      ctx.fillStyle = "#c2412d"; ctx.fillRect(u - 1, -24, 2, 24);
      var cx = run[k].x * u; ctx.fillStyle = th.ink; ctx.fillRect(cx - 0.56 * u, -16, 0.56 * u, 12);
      if (s.load > 0) { ctx.fillStyle = "#a88b62"; var cs = 6 + s.load * 0.6; ctx.fillRect(cx - 0.36 * u, -16 - cs, cs * 1.2, cs); }
      ctx.restore();
    },
    setup3d: function (T, scene, th) {
      var world = new T.Group(); scene.add(world);
      world.add(makeTrack(T, th, 3));
      var line = new T.Mesh(new T.PlaneGeometry(0.03, 1.3), decal(new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 }), 2));
      line.position.set(LP_X0 + 1 + OB_NOSE, 0, 0.002); world.add(line);
      var rover = makeRover(T, th.accent); world.add(rover.group);
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var crate = new T.Mesh(new Rounded(1, 1, 1, 3, 0.06), new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 }));
      crate.castShadow = true; rover.group.add(crate);
      world.rotation.y = -Math.atan(0.1); world.position.z = 0.2;
      return { rover: rover, crate: crate };
    },
    update3d: function (h, s) {
      var run = awRun(s), r = run[Math.round(s.t * (run.length - 1))];
      h.rover.group.position.x = LP_X0 + r.x; h.rover.wheels.forEach(function (w) { w.rotation.y = r.x / h.rover.radius; });
      var size = 0.05 + s.load * 0.009;
      h.crate.visible = s.load > 0; h.crate.scale.set(size * 1.2, size * 1.2, size); h.crate.position.set(-0.04, 0, 0.28 + size / 2);
    }
  };

  // ---- lesson 9.5: pure pursuit, a car chasing a point on the path a lookahead ahead ----
  var PP_CORNERS = [[0, 0], [3, 0], [3, 2]], PP_PATH = (function () {
    var out = [];
    for (var i = 0; i + 1 < PP_CORNERS.length; i++) {
      var a = PP_CORNERS[i], b = PP_CORNERS[i + 1], n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.01);
      for (var k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    out.push(PP_CORNERS[PP_CORNERS.length - 1]); return out;
  })();
  var ppCache = {};
  function ppRun(s) {   // lesson 9.5's follower, exactly
    var key = s.ld; if (ppCache[key]) return ppCache[key];
    var P = PP_PATH, x = 0, y = -0.4, h = 0, near = 0, dist = 0, out = [], worst = 0, swung = 0, maxS = 35 * Math.PI / 180;
    function d(j) { return Math.hypot(P[j][0] - x, P[j][1] - y); }
    for (var t = 0; t < 3000; t++) {
      for (var j = near; j < P.length && j < near + 200; j++) if (d(j) < d(near)) near = j;
      var g = near; while (g + 1 < P.length && d(g) < s.ld) g++;
      var dx = P[g][0] - x, dy = P[g][1] - y, left = -Math.sin(h) * dx + Math.cos(h) * dy;
      var curv = 2 * left / (dx * dx + dy * dy), steer = Math.max(-maxS, Math.min(maxS, Math.atan(CAR_L * curv)));
      var done = Math.hypot(P[P.length - 1][0] - x, P[P.length - 1][1] - y) < 0.05;
      if (t % 2 === 0 || done) out.push({ x: x, y: y, h: h, steer: done ? 0 : steer, gx: P[g][0], gy: P[g][1], curv: curv, dist: dist, near: near });
      if (done) break;
      x += 0.5 * Math.cos(h) * 0.01; y += 0.5 * Math.sin(h) * 0.01; h += 0.5 * Math.tan(steer) / CAR_L * 0.01; dist += 0.005;
      if (x < 1.5) swung = Math.max(swung, y); else worst = Math.max(worst, d(near));
    }
    out.swung = swung; out.worst = worst; ppCache[key] = out;
    return out;
  }
  S.pursuit = {
    title: "Chase a point a little way ahead",
    animate: true,
    aspect: 0.66,
    duration: function () { return 9000; },
    camera3d: { position: [-0.6, -2.4, 2.6], target: [1.7, 0.6, 0] },
    zoom: [0.8, 14],
    controls: [{ key: "ld", label: "lookahead distance", min: 0.15, max: 1.5, step: 0.05, value: 0.5, unit: "m", digits: 2 }],
    readout: function (s) {
      var run = ppRun(s), r = run[Math.round(s.t * (run.length - 1))];
      return "steering " + (r.steer * 180 / Math.PI).toFixed(1) + "&deg; &nbsp; off the path " + (100 * Math.hypot(PP_PATH[r.near][0] - r.x, PP_PATH[r.near][1] - r.y)).toFixed(1) +
        " cm &nbsp; swung past the first line <b>" + (100 * run.swung).toFixed(1) + " cm</b> &nbsp; worst near the corner <b>" + (100 * run.worst).toFixed(1) + " cm</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = ppRun(s), k = Math.round(s.t * (run.length - 1)), r = run[k];
      var u = Math.min((w - 40) / 4.4, (h - 50) / 3.4), ox = w / 2 - 1.75 * u, oy = h / 2 + 1.0 * u + 10;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      for (var gx = 0; gx <= 3; gx++) { ctx.beginPath(); ctx.moveTo(X(gx), Y(-0.6)); ctx.lineTo(X(gx), Y(2.3)); ctx.stroke(); ctx.fillText(gx + " m", X(gx), Y(-0.6) + 13); }
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.beginPath();
      PP_CORNERS.forEach(function (c, i) { if (i) ctx.lineTo(X(c[0]), Y(c[1])); else ctx.moveTo(X(c[0]), Y(c[1])); }); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var i = 0; i <= k; i++) { if (i) ctx.lineTo(X(run[i].x), Y(run[i].y)); else ctx.moveTo(X(run[i].x), Y(run[i].y)); } ctx.stroke();
      // the lookahead circle, the goal on the path, and the arc pure pursuit steers along
      ctx.strokeStyle = th.dim; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(X(r.x), Y(r.y), s.ld * u, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(r.x), Y(r.y));
      var ax = r.x, ay = r.y, ah = r.h, len = Math.hypot(r.gx - r.x, r.gy - r.y) * 1.1;
      for (var q = 0; q < 40; q++) { ax += Math.cos(ah) * len / 40; ay += Math.sin(ah) * len / 40; ah += r.curv * len / 40; ctx.lineTo(X(ax), Y(ay)); } ctx.stroke();
      ctx.fillStyle = "#d9622b"; ctx.beginPath(); ctx.arc(X(r.gx), Y(r.gy), 5, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(X(r.x), Y(r.y)); ctx.rotate(-r.h);
      ctx.fillStyle = th.ink; ctx.fillRect(-0.08 * u, -0.13 * u, 0.52 * u, 0.26 * u);
      ctx.save(); ctx.translate(CAR_L * u, 0); ctx.rotate(-r.steer); ctx.fillStyle = th.accent; ctx.fillRect(-0.06 * u, -0.025 * u, 0.12 * u, 0.05 * u); ctx.restore();
      ctx.restore();
      ctx.fillStyle = th.dim; ctx.textAlign = "left";
      ctx.fillText("dashed: the path and the lookahead circle; orange: the goal point and the arc to it", 10, 16);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.001; scene.add(floor);
      var grid = new T.GridHelper(20, 40, th.dark ? 0x59606a : 0xb7b2a6, th.dark ? 0x3a4049 : 0xd3cfc6); grid.rotation.x = Math.PI / 2; grid.position.z = 0.0005; scene.add(grid);
      var tape = new T.MeshStandardMaterial({ color: th.dark ? 0xe8e4da : 0x2a2f36, roughness: 0.7 });
      for (var i = 0; i + 1 < PP_CORNERS.length; i++) { var b = floorBar(T, tape, 0.04); b.setEnds(PP_CORNERS[i][0], PP_CORNERS[i][1], PP_CORNERS[i + 1][0], PP_CORNERS[i + 1][1], 0.002); scene.add(b); }
      var trail = []; for (var j = 0; j < 90; j++) { var t = floorBar(T, new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }), 0.025); scene.add(t); trail.push(t); }
      var ring = new T.Mesh(new T.RingGeometry(0.985, 1.0, 128), decal(new T.MeshBasicMaterial({ color: th.dark ? 0x9aa3ad : 0x6f6a61 }), 3)); scene.add(ring);
      var goal = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.22, 16), new T.MeshStandardMaterial({ color: 0xd9622b, roughness: 0.5 })); goal.rotation.x = Math.PI / 2; goal.castShadow = true; scene.add(goal);
      var car = makeCar(T, th.accent); scene.add(car.group);
      return { car: car, trail: trail, ring: ring, goal: goal };
    },
    update3d: function (h, s) {
      var run = ppRun(s), k = Math.round(s.t * (run.length - 1)), r = run[k], a = ackermann(r.steer), n = h.trail.length, per = (run.length - 1) / n;
      h.car.group.position.set(r.x, r.y, 0); h.car.group.rotation.z = r.h;
      h.car.pivots[0].rotation.z = a[0]; h.car.pivots[1].rotation.z = a[1];
      h.car.wheels.forEach(function (w) { w.rotation.y = r.dist / CAR_R; });
      h.ring.scale.set(s.ld, s.ld, 1); h.ring.position.set(r.x, r.y, 0.003);
      h.goal.position.set(r.gx, r.gy, 0.11);
      for (var i = 0; i < n; i++) { var a0 = Math.round(i * per), b0 = Math.min(k, Math.round((i + 1) * per));
        if (a0 < k) h.trail[i].setEnds(run[a0].x, run[a0].y, run[b0].x, run[b0].y, 0.004); else h.trail[i].visible = false; }
    }
  };

  // ---- lesson 9.6: cascaded control, 3 m with a ramp halfway and a 0.6 m/s limit ----
  var CS_T = 15;
  function csSlope(x) { return x >= 1.5 && x <= 2.5 ? 0.1 : 0; }
  function csHeight(x) { return x < 1.5 ? 0 : x > 2.5 ? 0.1 : 0.1 * (x - 1.5); }
  var csCache = {};
  function csRun(s) {   // lesson 9.6's robot, single loop and cascade, exactly
    var key = s.loops + "/" + s.load + "/" + s.fast; if (csCache[key]) return csCache[key];
    var m = 12 + s.load, x = 0, v = 0, rr = 0.02 * m * 9.81, out = [{ t: 0, x: 0, v: 0, w: 0 }], peak = 0, top = 0;
    var kp = s.loops ? (s.fast ? 2 : 0.3) : 3, ki = s.loops ? (s.fast ? 10 : 1) : 2, kd = s.loops ? 0 : 0.5;
    var integral = 0, prev = 0, first = true;
    for (var n = 0; n < CS_T * 100; n++) {
      var want = s.loops ? Math.max(-0.6, Math.min(0.6, 2 * (3 - x))) : NaN;
      var e = s.loops ? want - v : 3 - x, rate = first ? 0 : (e - prev) / 0.01; first = false; prev = e;
      var trial = kp * e + ki * (integral + e * 0.01) + kd * rate;
      if (!((trial >= 1 && e > 0) || (trial <= -1 && e < 0))) integral += e * 0.01;
      var u = Math.max(-1, Math.min(1, kp * e + ki * integral + kd * rate));
      var push = 60 * u - m * 9.81 * csSlope(x), f = push - 40 * v - (v > 1e-9 ? rr : (v < -1e-9 ? -rr : 0));
      if (Math.abs(v) < 1e-9 && Math.abs(push) <= rr) f = 0;
      v += f / m * 0.01; x += v * 0.01; peak = Math.max(peak, x); top = Math.max(top, v);
      out.push({ t: (n + 1) * 0.01, x: x, v: v, w: want });
    }
    out.peak = peak; out.top = top; csCache[key] = out;
    return out;
  }
  S.cascade = {
    title: "A speed loop inside a position loop",
    animate: true,
    aspect: 0.66,
    duration: function () { return 8000; },
    camera3d: { position: [0.9, -3.2, 1.7], target: [2.3, 0, 0.2] },
    controls: [
      { key: "loops", label: "controller (0 one PID loop, 1 cascade)", min: 0, max: 1, step: 1, value: 1 },
      { key: "load", label: "load on board", min: 0, max: 20, step: 1, value: 20, unit: "kg" },
      { key: "fast", label: "inner loop (0 slow, 1 fast)", min: 0, max: 1, step: 1, value: 1 }
    ],
    readout: function (s) {
      var run = csRun(s), r = run[Math.round(s.t * (run.length - 1))];
      return "t = " + r.t.toFixed(1) + " s &nbsp; " + (s.loops ? "wanted speed " + r.w.toFixed(2) + " m/s &nbsp; " : "") + "speed " + r.v.toFixed(2) +
        " m/s &nbsp; top speed <b>" + run.top.toFixed(2) + " m/s</b> &nbsp; overshoot <b>" + (100 * Math.max(0, run.peak - 3)).toFixed(1) + " cm</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = csRun(s), k = Math.round(s.t * (run.length - 1)), gx = 50, gw = w - gx - 16, g1 = 14, gh1 = h * 0.42, g2 = g1 + gh1 + 26, gh2 = h * 0.38;
      function X(t) { return gx + t / CS_T * gw; }
      function Y1(x) { return g1 + gh1 - x / 3.6 * gh1; } function Y2(v) { return g2 + gh2 - v / 1.5 * gh2; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, g1, gw, gh1); ctx.strokeRect(gx, g2, gw, gh2);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [0, 1, 2, 3].forEach(function (v) { ctx.fillText(v + " m", gx - 4, Y1(v) + 4); });
      [0, 0.6, 1.2].forEach(function (v) { ctx.fillText(v + "", gx - 4, Y2(v) + 4); });
      ctx.textAlign = "center"; for (var t = 0; t <= CS_T; t += 3) ctx.fillText(t + " s", X(t), g2 + gh2 + 14);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = th.ink; ctx.beginPath(); ctx.moveTo(gx, Y1(3)); ctx.lineTo(gx + gw, Y1(3)); ctx.stroke();
      ctx.strokeStyle = "#c2412d"; ctx.beginPath(); ctx.moveTo(gx, Y2(0.6)); ctx.lineTo(gx + gw, Y2(0.6)); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = "left"; ctx.fillStyle = th.ink; ctx.fillText("distance; the target: 3 m", gx + 6, g1 + 12);
      ctx.fillStyle = "#c2412d"; ctx.fillText("speed, m/s; the limit: 0.6", gx + 6, g2 + 12);
      // the ramp's span, shaded on the distance graph
      ctx.fillStyle = th.dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)"; ctx.fillRect(gx, Y1(2.5), gw, Y1(1.5) - Y1(2.5));
      ctx.fillStyle = th.dim; ctx.textAlign = "right"; ctx.fillText("the ramp", gx + gw - 4, Y1(2) + 4);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var i = 0; i <= k; i++) { if (i) ctx.lineTo(X(run[i].t), Y1(run[i].x)); else ctx.moveTo(X(0), Y1(0)); } ctx.stroke();
      if (s.loops) { ctx.strokeStyle = th.dim; ctx.lineWidth = 1; ctx.beginPath();
        for (var j = 1; j <= k; j++) { if (j > 1) ctx.lineTo(X(run[j].t), Y2(Math.max(0, run[j].w))); else ctx.moveTo(X(run[j].t), Y2(Math.max(0, run[j].w))); } ctx.stroke(); }
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.beginPath();
      for (var q = 0; q <= k; q++) { var yv = Y2(Math.max(-0.1, Math.min(1.5, run[q].v))); if (q) ctx.lineTo(X(run[q].t), yv); else ctx.moveTo(X(0), yv); } ctx.stroke();
      if (s.loops) { ctx.fillStyle = th.dim; ctx.textAlign = "right"; ctx.fillText("thin: the wanted speed", gx + gw - 4, g2 + 12); }
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 4));
      var conc = new T.MeshStandardMaterial({ color: th.dark ? 0x4a4f57 : 0x9a968e, roughness: 0.9 });
      var wedge = new T.Mesh(new T.BoxGeometry(Math.hypot(1, 0.1), 1.2, 0.04), conc);   // the ramp: 1 m along, 10 cm up
      wedge.rotation.y = -Math.atan(0.1); wedge.position.set(LP_X0 + OB_NOSE + 2, 0, 0.03); wedge.castShadow = wedge.receiveShadow = true; scene.add(wedge);
      var deck = new T.Mesh(new T.BoxGeometry(2, 1.2, 0.1), conc); deck.position.set(LP_X0 + OB_NOSE + 3.5, 0, 0.05); deck.castShadow = deck.receiveShadow = true; scene.add(deck);
      var line = new T.Mesh(new T.PlaneGeometry(0.03, 1.2), decal(new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 }), 2));
      line.position.set(LP_X0 + 3 + OB_NOSE, 0, 0.102); scene.add(line);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var crate = new T.Mesh(new Rounded(1, 1, 1, 3, 0.06), new T.MeshStandardMaterial({ color: th.dark ? 0x7a6a52 : 0xa88b62, roughness: 0.85 }));
      crate.castShadow = true; rover.group.add(crate);
      return { rover: rover, crate: crate };
    },
    update3d: function (h, s) {
      var run = csRun(s), r = run[Math.round(s.t * (run.length - 1))];
      h.rover.group.position.set(LP_X0 + r.x, 0, csHeight(r.x)); h.rover.group.rotation.y = -Math.atan(csSlope(r.x));
      h.rover.wheels.forEach(function (w) { w.rotation.y = r.x / h.rover.radius; });
      var size = 0.05 + s.load * 0.009;
      h.crate.visible = s.load > 0; h.crate.scale.set(size * 1.2, size * 1.2, size); h.crate.position.set(-0.04, 0, 0.28 + size / 2);
    }
  };

  // ---- lesson 10.1: noise and bias, readings of a wall 2 m away piling into a histogram ----
  var NZ_COUNT = 300, NZ_MAXN = 64, NZ_Z = (function () {   // fixed standard normal numbers, so the demo repeats
    var a = 1234567, out = [];
    function rnd() { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    for (var i = 0; i < NZ_COUNT * NZ_MAXN; i++) { var u = rnd() || 1e-12, v = rnd(); out.push(Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)); }
    return out;
  })();
  function nzReadings(s) {   // each shown reading is the average of n raw readings
    var out = [];
    for (var i = 0; i < NZ_COUNT; i++) {
      var sum = 0; for (var k = 0; k < s.n; k++) sum += NZ_Z[i * NZ_MAXN + k];
      out.push(2 + s.bias / 100 + s.sigma / 100 * sum / s.n);
    }
    return out;
  }
  function nzStats(r, k) {
    var m = 0, v = 0; for (var i = 0; i < k; i++) m += r[i]; m /= k;
    for (var j = 0; j < k; j++) v += (r[j] - m) * (r[j] - m);
    return { m: m, sd: k > 1 ? Math.sqrt(v / (k - 1)) : 0 };
  }
  S.noise = {
    title: "Where the sensor thinks the wall is",
    animate: true,
    aspect: 0.58,
    duration: function () { return 6000; },
    camera3d: { position: [-0.9, -1.6, 1.3], target: [2.2, 0, 0.2] },
    controls: [
      { key: "sigma", label: "noise, σ", min: 1, max: 10, step: 1, value: 5, unit: "cm" },
      { key: "bias", label: "bias", min: -5, max: 5, step: 1, value: 3, unit: "cm" },
      { key: "n", label: "readings averaged into each dot", min: 1, max: 64, step: 1, value: 1 }
    ],
    readout: function (s) {
      var r = nzReadings(s), k = Math.max(1, Math.round(s.t * NZ_COUNT)), st = nzStats(r, k);
      return k + " readings &nbsp; mean <b>" + st.m.toFixed(3) + " m</b> (" + (st.m >= 2 ? "+" : "") + (100 * (st.m - 2)).toFixed(1) + " cm from the truth) &nbsp; standard deviation <b>" +
        (100 * st.sd).toFixed(2) + " cm</b> &nbsp; σ / √n = " + (s.sigma / Math.sqrt(s.n)).toFixed(2) + " cm";
    },
    draw2d: function (ctx, w, h, s, th) {
      var r = nzReadings(s), k = Math.max(1, Math.round(s.t * NZ_COUNT)), st = nzStats(r, k);
      var gx = 40, gy = 20, gw = w - gx - 16, gh = h - 56, lo = 1.75, hi = 2.25, bw = 0.005, bins = Math.round((hi - lo) / bw), count = [];
      function X(d) { return gx + (d - lo) / (hi - lo) * gw; }
      for (var b = 0; b < bins; b++) count.push(0);
      for (var i = 0; i < k; i++) { var bi = Math.floor((r[i] - lo) / bw); if (bi >= 0 && bi < bins) count[bi]++; }
      var top = Math.max(12, Math.max.apply(null, count) * 1.35); function Y(c) { return gy + gh - c / top * gh; }
      ctx.fillStyle = th.dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)"; ctx.fillRect(X(st.m - st.sd), gy, X(st.m + st.sd) - X(st.m - st.sd), gh);
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      for (var d = 1.8; d <= 2.21; d += 0.1) ctx.fillText(d.toFixed(1) + " m", X(d), gy + gh + 14);
      ctx.fillText("what the sensor reads", gx + gw / 2, h - 8);
      ctx.fillStyle = th.accent; for (var c = 0; c < bins; c++) if (count[c]) ctx.fillRect(X(lo + c * bw) + 1, Y(count[c]), gw / bins - 2, gy + gh - Y(count[c]));
      // the bell curve the readings should fill, for this noise, bias and n
      var sd = s.sigma / 100 / Math.sqrt(s.n), mu = 2 + s.bias / 100;
      ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5; ctx.beginPath();
      for (var q = 0; q <= 200; q++) { var x = lo + (hi - lo) * q / 200, pdf = Math.exp(-0.5 * Math.pow((x - mu) / sd, 2)) / (sd * Math.sqrt(2 * Math.PI)), yy = Y(Math.min(top, pdf * bw * k)); if (q) ctx.lineTo(X(x), yy); else ctx.moveTo(X(x), yy); }
      ctx.stroke();
      ctx.setLineDash([5, 4]); ctx.strokeStyle = "#c2412d"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(2), gy); ctx.lineTo(X(2), gy + gh); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = th.ink; ctx.beginPath(); ctx.moveTo(X(st.m), gy); ctx.lineTo(X(st.m), gy + gh); ctx.stroke();
      ctx.textAlign = "left"; ctx.fillStyle = "#c2412d"; ctx.fillText("red dashed: the wall, 2 m", gx + 6, gy + 14);
      ctx.fillStyle = th.ink; ctx.fillText("solid: the mean; shaded: one standard deviation each side; curve: the bell they fill", gx + 6, gy + 28);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 3));
      var wallX = LP_X0 + OB_NOSE + 2;   // the track's marks measure the nose
      var wall = new T.Mesh(new T.BoxGeometry(0.12, 2.4, 0.8), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95, transparent: true, opacity: 0.55 }));
      wall.position.set(wallX + 0.06, 0, 0.4); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var rover = makeRover(T, th.accent); rover.group.position.x = LP_X0; scene.add(rover.group);
      var beam = new T.Mesh(new T.ConeGeometry(0.35, 2, 40, 1, true), new T.MeshBasicMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.08, depthWrite: false, side: T.DoubleSide }));
      beam.rotation.z = Math.PI / 2; beam.position.set(LP_X0 + OB_NOSE + 1, 0, 0.2); scene.add(beam);
      var dots = new T.InstancedMesh(new T.SphereGeometry(0.012, 10, 8), new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.4 }), NZ_COUNT);
      scene.add(dots);
      var mean = new T.Mesh(new T.PlaneGeometry(0.6, 0.6), new T.MeshBasicMaterial({ color: th.dark ? 0xe8eaed : 0x17191c, transparent: true, opacity: 0.25, side: T.DoubleSide, depthWrite: false }));
      mean.rotation.y = Math.PI / 2; scene.add(mean);
      var spread = []; for (var i = 0; i < NZ_COUNT; i++) spread.push([NZ_Z[(i * 7919) % NZ_Z.length] * 0.08, NZ_Z[(i * 104729) % NZ_Z.length] * 0.08]);
      return { dots: dots, mean: mean, spread: spread, m4: new T.Matrix4() };
    },
    update3d: function (h, s) {
      var r = nzReadings(s), k = Math.max(1, Math.round(s.t * NZ_COUNT)), st = nzStats(r, k);
      for (var i = 0; i < k; i++) { h.m4.makeTranslation(LP_X0 + OB_NOSE + r[i], h.spread[i][0], 0.2 + h.spread[i][1]); h.dots.setMatrixAt(i, h.m4); }
      h.dots.count = k; h.dots.instanceMatrix.needsUpdate = true;
      h.mean.position.set(LP_X0 + OB_NOSE + st.m, 0, 0.2);
    }
  };

  // ---- lesson 10.2: a minute parked on a 5 degree ramp, a drifting gyro and a shaken accelerometer ----
  var IM_TILT = 5, IM_T = 60, imCache = {};
  function imRun(s) {   // 100 readings a second, as in the lesson; every 5th kept for drawing
    var key = s.bias + "/" + s.shake; if (imCache[key]) return imCache[key];
    var a = 97531;
    function rnd() { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    function gauss() { return Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd()); }
    var g = 9.81, th = IM_TILT * Math.PI / 180, gyro = IM_TILT, sum = 0, out = [{ t: 0, gyro: gyro, acc: IM_TILT, avg: IM_TILT }];
    for (var i = 1; i <= IM_T * 100; i++) {
      gyro += (s.bias + 0.2 * gauss()) * 0.01;
      var acc = Math.atan2(g * Math.sin(th) + s.shake * gauss(), g * Math.cos(th) + s.shake * gauss()) * 180 / Math.PI;
      sum += acc;
      if (i % 5 === 0) out.push({ t: i / 100, gyro: gyro, acc: acc, avg: sum / i });
    }
    imCache[key] = out; return out;
  }
  S.imu = {
    title: "A gyro that drifts, an accelerometer that shakes",
    animate: true,
    aspect: 0.58,
    duration: function () { return 9000; },
    camera3d: { position: [0.2, -1.9, 0.4], target: [0, 0, 0.22] },
    controls: [
      { key: "bias", label: "gyro bias", min: 0, max: 1, step: 0.1, value: 0.3, unit: "deg/s", digits: 1 },
      { key: "shake", label: "motor shake on the accelerometer", min: 0, max: 1, step: 0.1, value: 0.5, unit: "m/s²", digits: 1 }
    ],
    readout: function (s) {
      var run = imRun(s), r = run[Math.round(s.t * (run.length - 1))];
      return "t = " + r.t.toFixed(1) + " s &nbsp; true tilt 5.0&deg; &nbsp; <span style=\"color:#d9622b\">gyro <b>" + r.gyro.toFixed(1) + "&deg;</b></span> &nbsp; accelerometer <b>" + r.acc.toFixed(1) +
        "&deg;</b> &nbsp; accelerometer averaged so far <b>" + r.avg.toFixed(2) + "&deg;</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = imRun(s), k = Math.round(s.t * (run.length - 1)), gx = 44, gy = 14, gw = w - gx - 16, gh = h - 44;
      var lo = -10, hi = Math.max(30, IM_TILT + s.bias * IM_T + 6);
      function X(t) { return gx + t / IM_T * gw; } function Y(a) { return gy + gh - (a - lo) / (hi - lo) * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      for (var a = -10; a <= hi; a += 10) ctx.fillText(a + "°", gx - 4, Y(a) + 4);
      ctx.textAlign = "center"; for (var t = 0; t <= IM_T; t += 10) ctx.fillText(t + " s", X(t), gy + gh + 14);
      ctx.strokeStyle = th.accent; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.beginPath();
      for (var i = 0; i <= k; i++) { var y = Y(Math.max(lo, Math.min(hi, run[i].acc))); if (i) ctx.lineTo(X(run[i].t), y); else ctx.moveTo(X(0), y); } ctx.stroke(); ctx.globalAlpha = 1;
      ctx.setLineDash([5, 4]); ctx.strokeStyle = "#c2412d"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(gx, Y(IM_TILT)); ctx.lineTo(gx + gw, Y(IM_TILT)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.beginPath();
      for (var j = 0; j <= k; j++) { if (j) ctx.lineTo(X(run[j].t), Y(run[j].avg)); else ctx.moveTo(X(0), Y(run[j].avg)); } ctx.stroke();
      ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var q = 0; q <= k; q++) { var yg = Y(Math.min(hi, run[q].gyro)); if (q) ctx.lineTo(X(run[q].t), yg); else ctx.moveTo(X(0), yg); } ctx.stroke();
      ctx.textAlign = "left"; ctx.fillStyle = "#d9622b"; ctx.fillText("orange: the gyro, integrated", gx + 6, gy + 14);
      ctx.fillStyle = th.accent; ctx.fillText("faint: each accelerometer reading", gx + 6, gy + 28);
      ctx.fillStyle = th.ink; ctx.fillText("dark: the accelerometer, averaged so far", gx + 6, gy + 42);
      ctx.fillStyle = "#c2412d"; ctx.fillText("red dashed: the true tilt, 5°", gx + 6, gy + 56);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.2; scene.add(floor);
      var tilt = IM_TILT * Math.PI / 180, ramp = new T.Group(); ramp.rotation.y = -tilt; scene.add(ramp);
      var slab = new T.Mesh(new T.BoxGeometry(3, 1.4, 0.06), new T.MeshStandardMaterial({ color: th.dark ? 0x4a4f57 : 0x9a968e, roughness: 0.9 }));
      slab.position.z = -0.03; slab.receiveShadow = true; ramp.add(slab);
      var rover = makeRover(T, th.accent); ramp.add(rover.group);
      function ghost(color) {   // an outline of the robot's body, held at the angle one sensor believes
        var gr = new T.Group(), box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.66, 0.5, 0.28)), new T.LineBasicMaterial({ color: color }));
        box.position.set(0, 0, 0.2); gr.add(box);
        var arrow = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.5, 8), new T.MeshBasicMaterial({ color: color }));
        arrow.rotation.z = Math.PI / 2; arrow.position.set(0.25, 0, 0.36); gr.add(arrow);
        scene.add(gr); return gr;
      }
      return { gyro: ghost(0xd9622b), acc: ghost(new T.Color(th.accent).getHex()) };
    },
    update3d: function (h, s) {
      var run = imRun(s), r = run[Math.round(s.t * (run.length - 1))];
      h.gyro.rotation.y = -r.gyro * Math.PI / 180; h.acc.rotation.y = -r.acc * Math.PI / 180;
    }
  };

  // ---- lesson 10.3: low-pass against complementary, on a table that tilts to 5 degrees at 5 s ----
  var CP_T = 20, CP_NOISE = (function () {   // fixed noise for the gyro and both accelerometer axes, 100 a second
    var a = 24680, out = [];
    function rnd() { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    for (var i = 0; i < CP_T * 100 * 3; i++) out.push(Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd()));
    return out;
  })();
  function cpTilt(t) { return t < 5 ? 0 : t < 5.5 ? 10 * (t - 5) : 5; }
  var cpCache = {};
  function cpRun(s) {   // lesson 10.3's sensors and filters, exactly; every 4th tick kept for drawing
    var key = s.alpha + "/" + s.tau; if (cpCache[key]) return cpCache[key];
    var g = 9.81, gyro = 0, low = 0, comp = 0, out = [{ t: 0, tilt: 0, acc: 0, gyro: 0, low: 0, comp: 0 }], dt = 0.01;
    for (var i = 1; i <= CP_T * 100; i++) {
      var t = i * dt, tilt = cpTilt(t), rate = (tilt - cpTilt(t - dt)) / dt + 0.3 + 0.2 * CP_NOISE[3 * (i - 1)];
      var th = tilt * Math.PI / 180, acc = Math.atan2(g * Math.sin(th) + 0.5 * CP_NOISE[3 * (i - 1) + 1], g * Math.cos(th) + 0.5 * CP_NOISE[3 * (i - 1) + 2]) * 180 / Math.PI;
      gyro += rate * dt; low += dt / (s.tau + dt) * (acc - low); comp = s.alpha * (comp + rate * dt) + (1 - s.alpha) * acc;
      if (i % 4 === 0) out.push({ t: t, tilt: tilt, acc: acc, gyro: gyro, low: low, comp: comp });
    }
    cpCache[key] = out; return out;
  }
  S.comp = {
    title: "Smooth, quick, or both?",
    animate: true,
    aspect: 0.58,
    duration: function () { return 8000; },
    camera3d: { position: [0.3, -2.7, 0.7], target: [0, 0, 0.15] },
    controls: [
      { key: "alpha", label: "complementary alpha", min: 0.9, max: 0.995, step: 0.005, value: 0.98, digits: 3 },
      { key: "tau", label: "low-pass time constant τ", min: 0.1, max: 2, step: 0.1, value: 0.2, unit: "s", digits: 1 }
    ],
    readout: function (s) {
      var run = cpRun(s), r = run[Math.round(s.t * (run.length - 1))];
      return "t = " + r.t.toFixed(1) + " s &nbsp; true tilt " + r.tilt.toFixed(1) + "&deg; &nbsp; accelerometer " + r.acc.toFixed(1) + "&deg; &nbsp; low-pass <b>" + r.low.toFixed(2) +
        "&deg;</b> &nbsp; <span style=\"color:#d9622b\">complementary <b>" + r.comp.toFixed(2) + "&deg;</b></span> &nbsp; (its time constant " + (s.alpha * 0.01 / (1 - s.alpha)).toFixed(2) + " s)";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = cpRun(s), k = Math.round(s.t * (run.length - 1)), gx = 40, gy = 14, gw = w - gx - 16, gh = h - 44, lo = -2, hi = 9;
      function X(t) { return gx + t / CP_T * gw; } function Y(a) { return gy + gh - (Math.max(lo, Math.min(hi, a)) - lo) / (hi - lo) * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [0, 5].forEach(function (a) { ctx.fillText(a + "°", gx - 4, Y(a) + 4); });
      ctx.textAlign = "center"; for (var t = 0; t <= CP_T; t += 5) ctx.fillText(t + " s", X(t), gy + gh + 14);
      function line(key, color, width, alpha) {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.beginPath();
        for (var i = 0; i <= k; i++) { if (i) ctx.lineTo(X(run[i].t), Y(run[i][key])); else ctx.moveTo(X(0), Y(run[i][key])); }
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      line("acc", th.dim, 1, 0.18);
      line("gyro", "#c98a12", 1.2, 0.8);
      ctx.setLineDash([5, 4]); line("tilt", "#c2412d", 1.5, 1); ctx.setLineDash([]);
      line("low", th.accent, 2.2, 1);
      line("comp", "#d9622b", 2.5, 1);
      ctx.textAlign = "left"; ctx.font = "11px ui-monospace, Menlo, monospace";
      [["red dashed: the true tilt", "#c2412d"], ["faint: each accelerometer reading", th.dim], ["thin: the gyro alone, drifting", "#c98a12"],
       ["green: the low-pass filter", th.accent], ["orange: the complementary filter", "#d9622b"]].forEach(function (e, n) { ctx.fillStyle = e[1]; ctx.fillText(e[0], gx + 6, gy + 14 + 14 * n); });
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.25; scene.add(floor);
      var metal = new T.MeshStandardMaterial({ color: 0x3a4049, metalness: 0.5, roughness: 0.4 });
      var post = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.2, 16), metal); post.rotation.x = Math.PI / 2; post.position.z = -0.15; scene.add(post);
      var hinge = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 1.0, 16), metal); hinge.position.z = -0.05; scene.add(hinge);
      var table = new T.Group(); scene.add(table);
      var top = new T.Mesh(new T.BoxGeometry(1.4, 1.0, 0.04), new T.MeshStandardMaterial({ color: th.dark ? 0x4a4f57 : 0x9a968e, roughness: 0.9 }));
      top.position.z = -0.02; top.receiveShadow = top.castShadow = true; table.add(top);
      var rover = makeRover(T, th.accent); table.add(rover.group);
      function ghost(color) {
        var gr = new T.Group(), box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.66, 0.5, 0.28)), new T.LineBasicMaterial({ color: color }));
        box.position.z = 0.2; gr.add(box);
        var arrow = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.5, 8), new T.MeshBasicMaterial({ color: color }));
        arrow.rotation.z = Math.PI / 2; arrow.position.set(0.25, 0, 0.36); gr.add(arrow);
        scene.add(gr); return gr;
      }
      return { table: table, low: ghost(new T.Color(th.accent).getHex()), comp: ghost(0xd9622b) };
    },
    update3d: function (h, s) {
      var run = cpRun(s), r = run[Math.round(s.t * (run.length - 1))], d = Math.PI / 180;
      h.table.rotation.y = -r.tilt * d; h.low.rotation.y = -r.low * d; h.comp.rotation.y = -r.comp * d;
    }
  };

  // ---- lesson 10.4: a 1D Kalman filter, odometry predicting and a sonar correcting, down a corridor ----
  var KF_WALL = 8, kfCache = {};
  function kfRng(seed) {
    var a = seed;
    function rnd() { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    return function () { return Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd()); };
  }
  function kfRun(s) {   // lesson 10.4's robot and filter; one entry per sonar reading
    var key = s.qexp + "/" + s.sonar + "/" + s.dropout; if (kfCache[key]) return kfCache[key];
    var gauss = kfRng(13579), q = Math.pow(10, s.qexp), sd = s.sonar / 100, R = sd * sd, dt = 0.01;
    var x = 0, odo = 0, kx = 0, P = 0.01, K = 0, out = [{ t: 0, x: 0, odo: 0, z: null, kx: 0, sd: 0.1, K: 0 }];
    for (var i = 1; i <= 1200; i++) {
      x += 0.5 * dt; var v = 0.5 * 1.03 + 0.05 * gauss(); odo += v * dt; kx += v * dt; P += q * dt;
      var noise = gauss();
      if (i % 10 === 0) {
        var z = null;
        if (!(s.dropout && i > 400 && i <= 800)) { z = x + sd * noise; K = P / (P + R); kx += K * (z - kx); P = (1 - K) * P; }
        out.push({ t: i * dt, x: x, odo: odo, z: z, kx: kx, sd: Math.sqrt(P), K: K });
      }
    }
    kfCache[key] = out; return out;
  }
  S.kalman1d = {
    title: "Predict with the wheels, correct with the sonar",
    animate: true,
    aspect: 0.58,
    duration: function () { return 9000; },
    camera3d: { position: [-0.6, -2.2, 1.4], target: [1.6, 0, 0.2] },
    follow: function (h) { return [h.rover.group.position.x + 0.9, 0, 0.2]; },
    controls: [
      { key: "qexp", label: "process noise q = 10 to the power", min: -4, max: 1, step: 0.5, value: -2.5, digits: 1 },
      { key: "sonar", label: "sonar noise", min: 5, max: 30, step: 1, value: 15, unit: "cm" },
      { key: "dropout", label: "sonar blocked from 4 to 8 s (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var run = kfRun(s), r = run[Math.round(s.t * (run.length - 1))], se = 0, n = 0;
      for (var i = 1; i < run.length; i++) { se += Math.pow(run[i].kx - run[i].x, 2); n++; }
      return "t = " + r.t.toFixed(1) + " s &nbsp; q = " + Math.pow(10, s.qexp).toPrecision(2) + " &nbsp; gain K <b>" + r.K.toFixed(3) + "</b> &nbsp; claimed sd <b>" + (100 * r.sd).toFixed(1) +
        " cm</b> &nbsp; real error now " + (100 * (r.kx - r.x)).toFixed(1) + " cm &nbsp; typical error over the run <b>" + (100 * Math.sqrt(se / n)).toFixed(1) + " cm</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = kfRun(s), k = Math.round(s.t * (run.length - 1)), gx = 50, gy = 14, gw = w - gx - 16, gh = h - 44, lim = 0.4;
      function X(t) { return gx + t / 12 * gw; } function Y(e) { return gy + gh / 2 - Math.max(-lim, Math.min(lim, e)) / lim * gh / 2; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [-0.4, -0.2, 0, 0.2, 0.4].forEach(function (e) { ctx.fillText((e * 100).toFixed(0) + " cm", gx - 4, Y(e) + 4); });
      ctx.textAlign = "center"; for (var t = 0; t <= 12; t += 2) ctx.fillText(t + " s", X(t), gy + gh + 14);
      if (s.dropout) { ctx.fillStyle = th.dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)"; ctx.fillRect(X(4), gy, X(8) - X(4), gh); ctx.fillStyle = th.dim; ctx.fillText("sonar blocked", X(6), gy + gh - 8); }
      ctx.strokeStyle = th.line; ctx.beginPath(); ctx.moveTo(gx, Y(0)); ctx.lineTo(gx + gw, Y(0)); ctx.stroke();
      // the filter's claimed uncertainty, two standard deviations each side of its estimate
      ctx.fillStyle = th.accent; ctx.globalAlpha = 0.16; ctx.beginPath();
      for (var i = 0; i <= k; i++) { var e = run[i].kx - run[i].x; if (i) ctx.lineTo(X(run[i].t), Y(e + 2 * run[i].sd)); else ctx.moveTo(X(0), Y(e + 2 * run[i].sd)); }
      for (var j = k; j >= 0; j--) { var e2 = run[j].kx - run[j].x; ctx.lineTo(X(run[j].t), Y(e2 - 2 * run[j].sd)); }
      ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = th.dim; for (var q = 0; q <= k; q++) if (run[q].z !== null) { ctx.beginPath(); ctx.arc(X(run[q].t), Y(run[q].z - run[q].x), 2.2, 0, 7); ctx.fill(); }
      ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 2; ctx.beginPath();
      for (var a = 0; a <= k; a++) { if (a) ctx.lineTo(X(run[a].t), Y(run[a].odo - run[a].x)); else ctx.moveTo(X(0), Y(0)); } ctx.stroke();
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (var b = 0; b <= k; b++) { if (b) ctx.lineTo(X(run[b].t), Y(run[b].kx - run[b].x)); else ctx.moveTo(X(0), Y(0)); } ctx.stroke();
      ctx.textAlign = "left";
      [["the error of: odometry alone", "#d9622b"], ["each sonar reading (dots)", th.dim], ["the Kalman filter, with its claimed ±2 sd shaded", th.accent]].forEach(function (e, n) { ctx.fillStyle = e[1]; ctx.fillText(e[0], gx + 6, gy + 14 + 14 * n); });
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, KF_WALL));
      var wall = new T.Mesh(new T.BoxGeometry(0.15, 2.4, 0.9), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.position.set(LP_X0 + OB_NOSE + KF_WALL + 0.075, 0, 0.45); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      function ghost(color) {
        var gr = new T.Group(), box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.66, 0.5, 0.28)), new T.LineBasicMaterial({ color: color }));
        box.position.z = 0.2; gr.add(box); scene.add(gr); return gr;
      }
      var band = new T.Mesh(new T.PlaneGeometry(1, 0.7), decal(new T.MeshBasicMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.35 }), 3)); scene.add(band);
      var ping = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.01, 20), new T.MeshBasicMaterial({ color: 0xc2412d })); ping.rotation.x = Math.PI / 2; scene.add(ping);
      return { rover: rover, odo: ghost(0xd9622b), kf: ghost(new T.Color(th.accent).getHex()), band: band, ping: ping };
    },
    update3d: function (h, s) {
      var run = kfRun(s), k = Math.round(s.t * (run.length - 1)), r = run[k];
      h.rover.group.position.x = LP_X0 + r.x; h.rover.wheels.forEach(function (w) { w.rotation.y = r.x / h.rover.radius; });
      h.odo.position.x = LP_X0 + r.odo; h.kf.position.x = LP_X0 + r.kx;
      h.band.scale.x = Math.max(0.01, 4 * r.sd); h.band.position.set(LP_X0 + OB_NOSE + r.kx, 0, 0.003);   // ±2 sd around where the filter puts the nose
      h.ping.visible = r.z !== null; if (r.z !== null) h.ping.position.set(LP_X0 + OB_NOSE + r.z, 0, 0.006);
    }
  };

  // ---- lesson 10.5: a position-and-speed Kalman filter tracking a lead robot from lidar positions ----
  var k2Cache = {};
  function k2Accel(i) { return (i >= 20 && i < 40) ? 0.5 : (i >= 100 && i < 107) ? -1 : (i >= 150 && i < 160) ? 0.5 : 0; }
  function k2Run(s) {   // lesson 10.5's lead robot, the three speed estimates and the filter, one entry per lidar reading
    var key = s.saexp + "/" + s.lidar + "/" + s.pillar; if (k2Cache[key]) return k2Cache[key];
    var gauss = kfRng(24680), sa = Math.pow(10, s.saexp), sd = s.lidar / 100, R = sd * sd, dt = 0.1;
    var x = 2, v = 0, last = 2, smooth = 0, kx = 2, kv = 0, p00 = R, p01 = 0, p11 = 1;
    var out = [{ t: 0, x: 2, v: 0, z: 2, diff: 0, smooth: 0, kx: 2, kv: 0, sdx: sd, sdv: 1, seen: true }];
    for (var i = 0; i < 200; i++) {
      var a = k2Accel(i); x += v * dt + 0.5 * a * dt * dt; v += a * dt;
      var z = x + sd * gauss(), diff = (z - last) / dt; last = z; smooth += 0.2 * (diff - smooth);
      // predict: x = F x, P = F P F' + G G' sa^2, written out for two by two
      var g0 = 0.5 * dt * dt, g1 = dt, q = sa * sa;
      kx += kv * dt;
      var n00 = p00 + 2 * dt * p01 + dt * dt * p11 + g0 * g0 * q, n01 = p01 + dt * p11 + g0 * g1 * q, n11 = p11 + g1 * g1 * q;
      p00 = n00; p01 = n01; p11 = n11;
      var seen = !(s.pillar && i >= 90 && i < 120);
      if (seen) {   // update with H = [1, 0]
        var S = p00 + R, K0 = p00 / S, K1 = p01 / S, y = z - kx;
        kx += K0 * y; kv += K1 * y;
        var u00 = (1 - K0) * p00, u01 = (1 - K0) * p01, u11 = p11 - K1 * p01;
        p00 = u00; p01 = u01; p11 = u11;
      }
      out.push({ t: (i + 1) * dt, x: x, v: v, z: z, diff: diff, smooth: smooth, kx: kx, kv: kv, sdx: Math.sqrt(p00), sdv: Math.sqrt(p11), seen: seen });
    }
    var sd2 = 0, ss = 0, sk = 0, n = 0;
    for (var j = 11; j < out.length; j++) { var r = out[j]; sd2 += Math.pow(r.diff - r.v, 2); ss += Math.pow(r.smooth - r.v, 2); sk += Math.pow(r.kv - r.v, 2); n++; }
    out.rms = { diff: Math.sqrt(sd2 / n), smooth: Math.sqrt(ss / n), kf: Math.sqrt(sk / n) };
    k2Cache[key] = out; return out;
  }
  function k2Arrow(T, color, thick) {   // an arrow along +x from its group's origin; set(len) may be negative
    var g = new T.Group(), mat = new T.MeshStandardMaterial({ color: color, roughness: 0.5 });
    var shaftGeo = new T.CylinderGeometry(thick, thick, 1, 12); shaftGeo.rotateZ(-Math.PI / 2); shaftGeo.translate(0.5, 0, 0);
    var shaft = new T.Mesh(shaftGeo, mat), head = new T.Mesh(new T.ConeGeometry(thick * 2.6, 0.12, 16), mat);
    head.rotation.z = -Math.PI / 2; shaft.castShadow = head.castShadow = true; g.add(shaft); g.add(head);
    g.set = function (len) {
      var L = Math.abs(len), body = Math.max(0.001, L - 0.12);
      g.visible = L > 0.02; shaft.scale.x = body; head.position.x = body + 0.06; g.scale.x = len < 0 ? -1 : 1;
    };
    return g;
  }
  S.kalman2d = {
    title: "Speed from position readings alone",
    animate: true,
    aspect: 0.6,
    duration: function () { return 14000; },
    camera3d: { position: [0.9, -2.9, 1.7], target: [2.6, 0, 0.25] },
    follow: function (h) { return [h.lead.group.position.x - 0.7, 0, 0.25]; },
    controls: [
      { key: "saexp", label: "acceleration noise σa = 10 to the power", min: -1.5, max: 1, step: 0.1, value: -0.3, digits: 1 },
      { key: "lidar", label: "lidar noise", min: 2, max: 20, step: 1, value: 5, unit: "cm" },
      { key: "pillar", label: "lead hidden from 9 to 12 s (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var run = k2Run(s), r = run[Math.round(s.t * (run.length - 1))];
      return "t = " + r.t.toFixed(1) + " s &nbsp; true speed " + r.v.toFixed(2) + " m/s &nbsp; differenced " + r.diff.toFixed(2) + " &nbsp; Kalman <b>" + r.kv.toFixed(2) + "</b> (sd " + r.sdv.toFixed(2) + ")" +
        (r.seen ? "" : " &nbsp; <b>lead hidden</b>") +
        "<br>typical speed error over the run: differenced " + (100 * run.rms.diff).toFixed(0) + " cm/s, smoothed " + (100 * run.rms.smooth).toFixed(0) + " cm/s, Kalman <b>" + (100 * run.rms.kf).toFixed(0) + " cm/s</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = k2Run(s), k = Math.round(s.t * (run.length - 1)), gx = 54, gy = 14, gw = w - gx - 16, gh = h - 44, lo = -0.6, hi = 1.8;
      function X(t) { return gx + t / 20 * gw; } function Y(v) { return gy + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "right";
      [-0.5, 0, 0.5, 1, 1.5].forEach(function (v) { ctx.fillText(v.toFixed(1) + " m/s", gx - 4, Y(v) + 4); });
      ctx.textAlign = "center"; for (var t = 0; t <= 20; t += 2) ctx.fillText(t + " s", X(t), gy + gh + 14);
      if (s.pillar) { ctx.fillStyle = th.dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)"; ctx.fillRect(X(9), gy, X(12) - X(9), gh); ctx.fillStyle = th.dim; ctx.fillText("lead hidden", X(10.5), gy + gh - 8); }
      ctx.strokeStyle = th.line; ctx.beginPath(); ctx.moveTo(gx, Y(0)); ctx.lineTo(gx + gw, Y(0)); ctx.stroke();
      // the filter's claimed ±2 sd on its speed
      ctx.fillStyle = th.accent; ctx.globalAlpha = 0.16; ctx.beginPath();
      for (var i = 1; i <= k; i++) { if (i > 1) ctx.lineTo(X(run[i].t), Y(run[i].kv + 2 * run[i].sdv)); else ctx.moveTo(X(run[1].t), Y(run[1].kv + 2 * run[1].sdv)); }
      for (var j = k; j >= 1; j--) ctx.lineTo(X(run[j].t), Y(run[j].kv - 2 * run[j].sdv));
      ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = th.dim; for (var d = 1; d <= k; d++) if (run[d].diff > lo && run[d].diff < hi) { ctx.beginPath(); ctx.arc(X(run[d].t), Y(run[d].diff), 2.2, 0, 7); ctx.fill(); }
      function line(key, color, width) {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
        for (var a = 0; a <= k; a++) { if (a) ctx.lineTo(X(run[a].t), Y(run[a][key])); else ctx.moveTo(X(0), Y(run[0][key])); } ctx.stroke();
      }
      line("v", th.ink, 1.5); line("smooth", "#d9622b", 2); line("kv", th.accent, 2.5);
      ctx.textAlign = "left";
      [["the lead robot's true speed", th.ink], ["differenced from two readings (dots)", th.dim], ["differenced, then low-passed", "#d9622b"], ["the Kalman filter, with its claimed ±2 sd shaded", th.accent]]
        .forEach(function (e, n) { ctx.fillStyle = e[1]; ctx.fillText(e[0], gx + 6, gy + 14 + 14 * n); });
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 16));
      var lead = makeRover(T, "#d9a03b"), follower = makeRover(T, th.accent); scene.add(lead.group); scene.add(follower.group);
      var ghost = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.66, 0.5, 0.28)), new T.LineBasicMaterial({ color: new T.Color(th.accent).getHex() }));
      ghost.position.z = 0.2; scene.add(ghost);
      var band = new T.Mesh(new T.PlaneGeometry(1, 0.7), decal(new T.MeshBasicMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.3 }), 3)); scene.add(band);
      var ping = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.01, 20), new T.MeshBasicMaterial({ color: 0xc2412d })); ping.rotation.x = Math.PI / 2; scene.add(ping);
      var kArrow = k2Arrow(T, new T.Color(th.accent).getHex(), 0.022), dArrow = k2Arrow(T, 0x8a9099, 0.014);
      scene.add(kArrow); scene.add(dArrow);
      return { lead: lead, follower: follower, ghost: ghost, band: band, ping: ping, kArrow: kArrow, dArrow: dArrow };
    },
    update3d: function (h, s) {
      var run = k2Run(s), k = Math.round(s.t * (run.length - 1)), r = run[k];
      h.lead.group.position.x = LP_X0 + r.x; h.lead.wheels.forEach(function (w) { w.rotation.y = r.x / h.lead.radius; });
      var fx = r.kx - 1.8;   // the follower keeps 1.8 m behind where the filter puts the lead
      h.follower.group.position.x = LP_X0 + fx; h.follower.wheels.forEach(function (w) { w.rotation.y = fx / h.follower.radius; });
      h.ghost.position.x = LP_X0 + r.kx;
      // the follower's lidar sees the lead's tail: the reading and the filter's ±2 sd are drawn there
      h.band.scale.x = Math.max(0.01, 4 * r.sdx); h.band.position.set(LP_X0 - OB_NOSE + r.kx, 0, 0.003);
      h.ping.visible = r.seen; h.ping.position.set(LP_X0 - OB_NOSE + r.z, 0, 0.006);
      // speed as arrows over the lead, 0.8 m long per m/s: the Kalman speed, and the differenced one below it
      h.kArrow.position.set(LP_X0 + r.kx, 0, 0.62); h.kArrow.set(0.8 * r.kv);
      h.dArrow.position.set(LP_X0 + r.kx, 0, 0.48); h.dArrow.set(0.8 * r.diff); h.dArrow.visible = h.dArrow.visible && r.seen;
    }
  };

  // ---- lesson 10.6: heading from wheels and a gyro, fused with the gyro's bias in the state ----
  var fuCache = {}, FU_GYRO = "#6f8fd0";
  function fuSlipping(t) { var st = [15.5, 40, 64.5, 88, 111.5]; for (var i = 0; i < st.length; i++) if (t >= st[i] && t < st[i] + 0.4) return true; return false; }
  function fuRun(s) {   // lesson 10.6's robot and filter, sampled every 0.1 s; positions use the true distance, so only the heading differs
    var key = s.turns + "/" + s.gate + "/" + s.slip; if (fuCache[key]) return fuCache[key];
    var gn = kfRng(97531), dt = 0.01, R = 0.09 + 1, qt = 0.09 * dt * dt, qb = 0.0025 * dt, D = Math.PI / 180;
    var th = 0, odo = 0, cal = 0, calSum = 0, calN = 0, fth = 0, fb = 0, p00 = 0, p01 = 0, p11 = 1, rej = 0;
    var P0 = OD_START, pos = { t: [P0[0], P0[1]], o: [P0[0], P0[1]], c: [P0[0], P0[1]], f: [P0[0], P0[1]] }, out = [];
    function push(t, bias) {
      out.push({ t: t, tx: pos.t[0], ty: pos.t[1], ox: pos.o[0], oy: pos.o[1], cx: pos.c[0], cy: pos.c[1], fx: pos.f[0], fy: pos.f[1],
        th: th, eo: odo - th, ec: cal - th, ef: fth - th, sd: Math.sqrt(p00), b: bias, bh: fb, cb: calN ? calSum / calN : 0, rej: rej });
    }
    push(0, 0.5);
    for (var i = 0; i < 12200; i++) {
      var t = i * dt, rate = 0, turning = false, v = 0;
      if (t >= 2) { if ((t - 2) % 6 >= 4) { rate = 45; turning = true; } else v = 0.5; }
      var bias = 0.2 + 0.3 * Math.exp(-t / 30), gyro = rate + bias + 0.3 * gn(), wheels = rate * 1.02 + gn() + (fuSlipping(t) ? s.slip : 0);
      // move each estimate the true distance, along the heading it believes
      [["t", th], ["o", odo], ["c", cal], ["f", fth]].forEach(function (e) { pos[e[0]][0] += v * dt * Math.cos(e[1] * D); pos[e[0]][1] += v * dt * Math.sin(e[1] * D); });
      th += rate * dt; odo += wheels * dt;
      if (t < 2) { calSum += gyro; calN++; } else cal += (gyro - calSum / calN) * dt;
      fth += (gyro - fb) * dt;   // predict
      var n00 = p00 - 2 * dt * p01 + dt * dt * p11 + qt, n01 = p01 - dt * p11; p00 = n00; p01 = n01; p11 += qb;
      if (s.turns || !turning) {   // update with z = gyro - wheels, H = [0, 1]
        var S = p11 + R, y = gyro - wheels - fb;
        if (s.gate && y * y / S > 9) rej++;
        else { var K0 = p01 / S, K1 = p11 / S; fth += K0 * y; fb += K1 * y; var u00 = p00 - K0 * p01, u01 = p01 * (1 - K1); p11 = p11 * (1 - K1); p00 = u00; p01 = u01; }
      }
      if ((i + 1) % 10 === 0) push((i + 1) * dt, bias);
    }
    fuCache[key] = out; return out;
  }
  function fuRibbon(T, run, kx, ky, width) {   // a flat strip along a path, two vertices per sample, six indices per piece
    var n = run.length, pos = new Float32Array(n * 6), idx = [], dx = 1, dy = 0;
    for (var i = 0; i < n; i++) {
      var j = Math.min(i + 1, n - 1), ex = run[j][kx] - run[i][kx], ey = run[j][ky] - run[i][ky], L = Math.hypot(ex, ey);
      if (L > 1e-6) { dx = ex / L; dy = ey / L; }
      var nx = -dy * width / 2, ny = dx * width / 2;
      pos.set([run[i][kx] + nx, run[i][ky] + ny, 0, run[i][kx] - nx, run[i][ky] - ny, 0], i * 6);
      if (i < n - 1) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    }
    var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  }
  S.fusion = {
    title: "One heading from the wheels and a gyro",
    animate: true,
    aspect: 0.62,
    duration: function () { return 16000; },
    camera3d: { position: [2.6, -2.4, 5.4], target: [2.6, 2.1, 0] },
    controls: [
      { key: "turns", label: "use the wheels while turning (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 0 },
      { key: "gate", label: "innovation gate (0 off, 1 on)", min: 0, max: 1, step: 1, value: 1 },
      { key: "slip", label: "each wheel slip", min: 0, max: 40, step: 1, value: 25, unit: "°/s" }
    ],
    readout: function (s) {
      var run = fuRun(s), r = run[Math.round(s.t * (run.length - 1))];
      return "t = " + r.t.toFixed(0) + " s &nbsp; heading error: wheels " + r.eo.toFixed(1) + "&deg; &nbsp; calibrated gyro " + r.ec.toFixed(1) + "&deg; &nbsp; fused <b>" + r.ef.toFixed(1) +
        "&deg;</b> (claimed sd " + r.sd.toFixed(1) + "&deg;) &nbsp; readings rejected " + r.rej;
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = fuRun(s), k = Math.round(s.t * (run.length - 1)), lw = Math.round(w * 0.6);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, lw, h); ctx.clip();
      var Rm = drawRoom(ctx, lw, h, th), X = Rm.X, Y = Rm.Y;
      function path(fx, fy, col, width) { ctx.strokeStyle = col; ctx.lineWidth = width; ctx.beginPath();
        for (var i = 0; i <= k; i++) { if (i === 0) ctx.moveTo(X(run[i][fx]), Y(run[i][fy])); else ctx.lineTo(X(run[i][fx]), Y(run[i][fy])); } ctx.stroke(); }
      path("tx", "ty", th.ink, 4); path("ox", "oy", "#d9622b", 2); path("cx", "cy", FU_GYRO, 2); path("fx", "fy", th.accent, 2);
      var r = run[k]; drawRoverTop(ctx, X(r.tx), Y(r.ty), r.th * Math.PI / 180, Math.max(8, Rm.u * 0.16), th);
      ctx.restore();
      // the right panel: the gyro's bias, and what each method believes it is
      var gx = lw + 46, gy = 20, gw = w - gx - 14, gh = h * 0.5, lo = -0.4, hi = 0.7;
      function BX(t) { return gx + t / 122 * gw; } function BY(b) { return gy + (hi - Math.max(lo, Math.min(hi, b))) / (hi - lo) * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.fillStyle = th.dim; ctx.textAlign = "right";
      [-0.4, -0.2, 0, 0.2, 0.4, 0.6].forEach(function (b) { ctx.fillText(b.toFixed(1), gx - 4, BY(b) + 4); });
      ctx.strokeStyle = th.line; ctx.beginPath(); ctx.moveTo(gx, BY(0)); ctx.lineTo(gx + gw, BY(0)); ctx.stroke();
      ctx.textAlign = "center"; [0, 60, 120].forEach(function (t) { ctx.fillText(t + " s", BX(t), gy + gh + 14); });
      function bline(key, col, width, dash) { ctx.strokeStyle = col; ctx.lineWidth = width; ctx.setLineDash(dash || []); ctx.beginPath();
        for (var i = 0; i <= k; i++) { if (i === 0) ctx.moveTo(BX(run[i].t), BY(run[i][key])); else ctx.lineTo(BX(run[i].t), BY(run[i][key])); } ctx.stroke(); ctx.setLineDash([]); }
      bline("b", th.ink, 2); if (k >= 20) { ctx.strokeStyle = FU_GYRO; ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(BX(2), BY(run[20].cb)); ctx.lineTo(BX(run[k].t), BY(run[20].cb)); ctx.stroke(); ctx.setLineDash([]); }
      bline("bh", th.accent, 2);
      ctx.textAlign = "left"; ctx.fillStyle = th.dim; ctx.fillText("gyro bias, °/s", gx, gy - 6);
      var lines = [["where it really went", th.ink], ["heading from the wheels", "#d9622b"], ["from the calibrated gyro", FU_GYRO], ["fused", th.accent]];
      lines.forEach(function (e, n) { ctx.fillStyle = e[1]; ctx.fillRect(gx, gy + gh + 30 + 17 * n, 14, 3); ctx.fillText(e[0], gx + 20, gy + gh + 35 + 17 * n); });
      ctx.fillStyle = th.dim; ["in the bias plot: white is the real", "bias, dashed the start-up", "calibration, green the filter's", "estimate"].forEach(function (l, n) { ctx.fillText(l, gx, gy + gh + 112 + 14 * n); });
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var real = makeRover(T, th.accent); scene.add(real.group);
      var ghost = makeRover(T, th.accent);
      ghost.group.traverse(function (m) { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.35; m.material.depthWrite = false; } m.castShadow = false; });
      scene.add(ghost.group);
      var cols = [0xd9622b, 0x3d63c9, new T.Color(th.accent).getHex()];   // the gyro trail a deeper blue than in 2D, to stand out on the lit floor
      var trails = cols.map(function (c, j) {   // each trail is one ribbon mesh, rebuilt when a slider changes, revealed with setDrawRange
        var m = new T.Mesh(new T.BufferGeometry(), decal(new T.MeshStandardMaterial({ color: c, roughness: 0.6, side: T.DoubleSide }), 2 + j)); m.receiveShadow = true; m.position.z = 0.003 + 0.001 * j; scene.add(m); return m;
      });
      return { T: T, real: real, ghost: ghost, trails: trails };
    },
    update3d: function (h, s) {
      var run = fuRun(s), k = Math.round(s.t * (run.length - 1)), r = run[k], keys = [["ox", "oy"], ["cx", "cy"], ["fx", "fy"]];
      var key = s.turns + "/" + s.gate + "/" + s.slip;
      if (h.key !== key) { h.key = key; h.trails.forEach(function (m, j) { m.geometry.dispose(); m.geometry = fuRibbon(h.T, run, keys[j][0], keys[j][1], 0.045); m.geometry.computeVertexNormals(); }); }
      h.trails.forEach(function (m) { m.geometry.setDrawRange(0, 6 * k); });
      h.real.group.position.set(r.tx, r.ty, 0); h.real.group.rotation.z = r.th * Math.PI / 180;
      h.ghost.group.position.set(r.fx, r.fy, 0.001); h.ghost.group.rotation.z = (r.th + r.ef) * Math.PI / 180;
    }
  };

  // ---- lesson 11.1: 200 robots dead reckoning down a 40 m aisle, each with its own random wheel errors ----
  var DR_N = 200, DR_LEN = 40, DR_RACK = 1.6, DR_SNAP = 0.5, drCache = {};
  function drRun(s) {   // snapshots every 0.5 m of where each robot really is; all their odometry says (d, 0)
    var key = s.noise + "/" + s.bias; if (drCache[key]) return drCache[key];
    var g = kfRng(4242), ds = 0.02, track = 0.43, sd = s.noise / 1000 * Math.sqrt(ds), right = 1 + s.bias / 100;
    var xs = new Float64Array(DR_N), ys = new Float64Array(DR_N), hs = new Float64Array(DR_N), snaps = [];
    function snap(d) {
      var mx = 0, my = 0, mh = 0, i; for (i = 0; i < DR_N; i++) { mx += xs[i]; my += ys[i]; mh += hs[i]; } mx /= DR_N; my /= DR_N; mh /= DR_N;
      var cxx = 0, cyy = 0, cxy = 0, vh = 0, touch = 0;
      for (i = 0; i < DR_N; i++) { var dx = xs[i] - mx, dy = ys[i] - my; cxx += dx * dx; cyy += dy * dy; cxy += dx * dy; vh += Math.pow(hs[i] - mh, 2); if (Math.abs(ys[i]) > DR_RACK - 0.25) touch++; }
      snaps.push({ d: d, x: Float64Array.from(xs), y: Float64Array.from(ys), h: Float64Array.from(hs), mx: mx, my: my, cxx: cxx / DR_N, cyy: cyy / DR_N, cxy: cxy / DR_N, sdh: Math.sqrt(vh / DR_N), touch: touch });
    }
    snap(0);
    var steps = Math.round(DR_LEN / ds), per = Math.round(DR_SNAP / ds);
    for (var k = 1; k <= steps; k++) {
      for (var i = 0; i < DR_N; i++) {
        var dl = ds + sd * g(), dr = ds * right + sd * g(), d = (dl + dr) / 2, dt = (dr - dl) / track;
        xs[i] += d * Math.cos(hs[i] + dt / 2); ys[i] += d * Math.sin(hs[i] + dt / 2); hs[i] += dt;
      }
      if (k % per === 0) snap(k * ds);
    }
    drCache[key] = snaps; return snaps;
  }
  function floorLabel(T, text, th, w) {   // a word painted on the floor, w metres wide
    var c = document.createElement("canvas"); c.width = 256; c.height = 96; var x = c.getContext("2d");
    x.fillStyle = th.dark ? "#c9cdd3" : "#2a2f36"; x.font = "700 64px system-ui, sans-serif"; x.textAlign = "center"; x.fillText(text, 128, 72);
    var tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    var m = new T.Mesh(new T.PlaneGeometry(w, w * 96 / 256), decal(new T.MeshBasicMaterial({ map: tex, transparent: true }), 3)); return m;
  }
  function makeAisle(T, scene, th) {   // lesson 11.1's warehouse aisle: floor, lane, centre line, distance labels and racks
      var floor = new T.Mesh(new T.PlaneGeometry(120, 60), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.set(DR_LEN / 2, 0, -0.006); scene.add(floor);
      var lane = new T.Mesh(new T.PlaneGeometry(DR_LEN + 4, 2 * DR_RACK), decal(new T.MeshStandardMaterial({ color: th.dark ? 0x2e333a : 0xf2efe8, roughness: 0.95 }), 1));
      lane.position.set(DR_LEN / 2, 0, 0); lane.receiveShadow = true; scene.add(lane);
      var paint = decal(new T.MeshStandardMaterial({ color: 0xd9a03b, roughness: 0.7 }), 2);
      for (var m = 0; m < DR_LEN; m += 1) { var dash = new T.Mesh(new T.PlaneGeometry(0.5, 0.04), paint); dash.position.set(m + 0.25, 0, 0.001); scene.add(dash); }
      for (var k = 0; k <= DR_LEN; k += 5) { var lab = floorLabel(T, k + " m", th, 0.9); lab.position.set(k, -1.1, 0.002); scene.add(lab); }
      // racks: steel uprights every 2.5 m with orange beams, on each side of the aisle
      var steel = new T.MeshStandardMaterial({ color: 0x5b6672, metalness: 0.6, roughness: 0.4 }), beam = new T.MeshStandardMaterial({ color: 0xd9622b, roughness: 0.5 });
      var box = new T.MeshStandardMaterial({ color: th.dark ? 0x8a6f4e : 0xb8956a, roughness: 0.9 });
      [-1, 1].forEach(function (side) {
        var yIn = side * DR_RACK, yOut = side * (DR_RACK + 0.9);
        for (var x = -1; x <= DR_LEN + 1; x += 2.5) [yIn, yOut].forEach(function (yy) {
          var up = new T.Mesh(new T.BoxGeometry(0.07, 0.07, 1.1), steel); up.position.set(x, yy, 0.55); up.castShadow = true; scene.add(up);
        });
        [0.4, 1.05].forEach(function (z) {
          [yIn, yOut].forEach(function (yy) { var b = new T.Mesh(new T.BoxGeometry(DR_LEN + 2, 0.05, 0.07), beam); b.position.set(DR_LEN / 2, yy, z); b.castShadow = true; scene.add(b); });
        });
        for (var bx = 0; bx < DR_LEN; bx += 1.25) {   // boxes on the shelves
          var c = new T.Mesh(new T.BoxGeometry(0.9, 0.7, 0.5), box); c.position.set(bx + 0.6, side * (DR_RACK + 0.45), (Math.round(bx / 1.25) % 2) ? 0.69 : 0.06 + 0.25); c.castShadow = c.receiveShadow = true; scene.add(c);
        }
      });
  }
  S.drift = {
    title: "Two hundred robots, the same odometry",
    animate: true,
    aspect: 0.4,
    duration: function () { return 12000; },
    camera3d: { position: [-3.2, -4.6, 5.2], target: [2.5, 0, 0] },
    follow: function (h) { return [h.belief.group.position.x + 2.5, 0, 0]; },
    controls: [
      { key: "noise", label: "random wheel error", min: 0, max: 8, step: 0.5, value: 3, unit: "mm per m", digits: 1 },
      { key: "bias", label: "right wheel bigger by", min: 0, max: 0.3, step: 0.05, value: 0, unit: "%", digits: 2 }
    ],
    readout: function (s) {
      var run = drRun(s), r = run[Math.round(s.t * (run.length - 1))];
      return "driven " + r.d.toFixed(1) + " m &nbsp; sideways sd <b>" + (100 * Math.sqrt(r.cyy)).toFixed(0) + " cm</b> &nbsp; along sd " + (100 * Math.sqrt(r.cxx)).toFixed(1) + " cm &nbsp; heading sd " +
        (r.sdh * 180 / Math.PI).toFixed(1) + "&deg; &nbsp; touching a rack <b>" + r.touch + " of " + DR_N + "</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = drRun(s), k = Math.round(s.t * (run.length - 1)), r = run[k], gx = 40, gw = w - gx - 16, u = gw / (DR_LEN + 2), top = 58, bot = h - 26, cy = (top + bot) / 2;
      var v = (bot - top) / 2 / 3.4, stretch = v / u;   // sideways is drawn stretched, so the spread can be seen
      function X(x) { return gx + (x + 1) * u; } function Y(y) { return cy - Math.max(-3.4, Math.min(3.4, y)) * v; }
      ctx.fillStyle = th.dark ? "#3a4049" : "#d6d1c6"; ctx.fillRect(X(-1), Y(DR_RACK + 0.6), (DR_LEN + 2) * u, 0.6 * v); ctx.fillRect(X(-1), Y(-DR_RACK), (DR_LEN + 2) * u, 0.6 * v);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      ctx.fillText("rack", X(-0.8), Y(DR_RACK + 0.6) - 4); ctx.fillText("rack", X(-0.8), Y(-DR_RACK - 0.6) + 12);
      ctx.textAlign = "center"; for (var m = 0; m <= DR_LEN; m += 5) ctx.fillText(m + " m", X(m), bot + 16);
      ctx.strokeStyle = th.line; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(DR_LEN), Y(0)); ctx.stroke(); ctx.setLineDash([]);
      // each robot's path so far, faint
      ctx.strokeStyle = th.ink; ctx.globalAlpha = 0.12; ctx.lineWidth = 1;
      for (var i = 0; i < DR_N; i++) { ctx.beginPath(); for (var j = 0; j <= k; j++) { var q = run[j]; if (j) ctx.lineTo(X(q.x[i]), Y(q.y[i])); else ctx.moveTo(X(0), Y(0)); } ctx.stroke(); }
      ctx.globalAlpha = 1;
      // ±2 sd of the sideways spread at each distance so far
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; [1, -1].forEach(function (sg) { ctx.beginPath(); for (var j = 0; j <= k; j++) { var q = run[j], yy = q.my + sg * 2 * Math.sqrt(q.cyy); if (j) ctx.lineTo(X(q.mx), Y(yy)); else ctx.moveTo(X(0), Y(yy)); } ctx.stroke(); });
      for (var n = 0; n < DR_N; n++) {
        var hit = Math.abs(r.y[n]) > DR_RACK - 0.25; ctx.fillStyle = hit ? "#c2412d" : th.ink;
        ctx.beginPath(); ctx.arc(X(r.x[n]), Y(r.y[n]), 2.4, 0, 7); ctx.fill();
      }
      drawRoverTop(ctx, X(r.d), Y(0), 0, 7, th);
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace";
      [["the square: where every robot's odometry says it is; dots: where each really is (red: touching a rack)", th.ink], ["the lines: two standard deviations of the sideways spread", th.accent], ["sideways distances are drawn " + stretch.toFixed(1) + " times larger than distances along the aisle", th.dim]]
        .forEach(function (l, n) { ctx.fillStyle = l[1]; ctx.fillText(l[0], gx, 14 + 15 * n); });
    },
    setup3d: function (T, scene, th) {
      makeAisle(T, scene, th);
      var belief = makeRover(T, th.accent); scene.add(belief.group);
      var trails = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: th.dark ? 0xc9cdd3 : 0x2a2f36, transparent: true, opacity: 0.22 })); scene.add(trails);
      var many = new T.InstancedMesh(new T.BoxGeometry(0.34, 0.26, 0.14), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), DR_N);
      many.castShadow = true; scene.add(many);
      return { T: T, belief: belief, many: many, trails: trails, ok: new T.Color(th.dark ? 0xaeb6c0 : 0x59606a), bad: new T.Color(0xc2412d), m: new T.Matrix4(), q: new T.Quaternion(), z: new T.Vector3(0, 0, 1), p: new T.Vector3(), sc: new T.Vector3(1, 1, 1) };
    },
    update3d: function (h, s) {
      var run = drRun(s), r = run[Math.round(s.t * (run.length - 1))];
      var key = s.noise + "/" + s.bias;
      if (h.key !== key) {   // every robot's path as line pieces, ordered by distance so a draw range reveals them
        h.key = key; var pos = new Float32Array((run.length - 1) * DR_N * 6), o = 0;
        for (var j = 1; j < run.length; j++) for (var n = 0; n < DR_N; n++) { pos.set([run[j - 1].x[n], run[j - 1].y[n], 0.004, run[j].x[n], run[j].y[n], 0.004], o); o += 6; }
        h.trails.geometry.dispose(); h.trails.geometry = new h.T.BufferGeometry(); h.trails.geometry.setAttribute("position", new h.T.BufferAttribute(pos, 3));
      }
      h.trails.geometry.setDrawRange(0, 2 * DR_N * Math.round(s.t * (run.length - 1)));
      h.belief.group.position.set(r.d, 0, 0); h.belief.wheels.forEach(function (w) { w.rotation.y = r.d / h.belief.radius; });
      for (var i = 0; i < DR_N; i++) {
        h.q.setFromAxisAngle(h.z, r.h[i]); h.p.set(r.x[i], r.y[i], 0.08); h.m.compose(h.p, h.q, h.sc); h.many.setMatrixAt(i, h.m);
        h.many.setColorAt(i, Math.abs(r.y[i]) > DR_RACK - 0.25 ? h.bad : h.ok);
      }
      h.many.instanceMatrix.needsUpdate = true; if (h.many.instanceColor) h.many.instanceColor.needsUpdate = true;
    }
  };

  // ---- lesson 11.2: reflectors on the racks correcting dead reckoning, and locking on wrongly ----
  var lmCache = {}, LM_RANGE = 6, LM_SR = 0.02, LM_SA = Math.sqrt(Math.pow(0.5 * Math.PI / 180, 2) + Math.pow(Math.PI / 180, 2));
  function lmMap(spacing) { var m = []; for (var x = 0; x <= DR_LEN + 1e-9; x += spacing) { m.push([x, DR_RACK]); m.push([x, -DR_RACK]); } return m; }
  function lmRun(s) {   // lesson 11.2's program, step by step; positions in metres, angles in radians
    var key = s.start + "/" + s.spacing; if (lmCache[key]) return lmCache[key];
    var g = kfRng(5151), map = lmMap(s.spacing), ds = 0.1, track = 0.43;
    var tx = 0, ty = 0, th = 0, ge = 0, rx = s.start, ry = 0, kx = s.start, ky = 0, a = s.start ? 1 : 0.0001, b = 0, c = 0.0001;   // P = [[a, b], [b, c]]
    var out = [], se = 0, sr = 0, n = 0, used = 0, wrong = 0;
    function rot(m00, m11, ang) {   // rot(ang) * diag(m00, m11) * rot(ang)'
      var co = Math.cos(ang), si = Math.sin(ang);
      return [co * co * m00 + si * si * m11, co * si * (m00 - m11), si * si * m00 + co * co * m11];
    }
    out.push({ d: 0, tx: 0, ty: 0, th: 0, rx: rx, ry: ry, kx: kx, ky: ky, a: a, b: b, c: c, seen: [], used: 0, wrong: 0, e: Math.abs(kx), er: Math.abs(rx) });
    for (var i = 1; i <= 400; i++) {
      var dl = ds + 0.003 * Math.sqrt(ds) * g(), dr = ds + 0.003 * Math.sqrt(ds) * g(), d = (dl + dr) / 2, dt = (dr - dl) / track;
      tx += d * Math.cos(th + dt / 2); ty += d * Math.sin(th + dt / 2); th += dt;
      ge += 0.0026 * Math.sqrt(ds) * g(); var hd = th + ge;
      rx += ds * Math.cos(hd); ry += ds * Math.sin(hd); kx += ds * Math.cos(hd); ky += ds * Math.sin(hd);
      var q = rot(0.002 * 0.002 * ds, 0.01 * 0.01 * ds, hd); a += q[0]; b += q[1]; c += q[2];
      var seen = [];
      for (var j = 0; j < map.length; j++) {
        var vx = map[j][0] - tx, vy = map[j][1] - ty, rr = Math.hypot(vx, vy); if (rr > LM_RANGE) continue;
        var range = rr + LM_SR * g(), bear = Math.atan2(vy, vx) - th + 0.5 * Math.PI / 180 * g(), beam = hd + bear, ux = Math.cos(beam), uy = Math.sin(beam);
        var R = rot(LM_SR * LM_SR, range * range * LM_SA * LM_SA, beam);
        var sa = a + R[0], sb = b + R[1], sc = c + R[2], det = sa * sc - sb * sb, px = kx + range * ux, py = ky + range * uy, best = -1, bd = 9;
        for (var m = 0; m < map.length; m++) { var wx = map[m][0] - px, wy = map[m][1] - py, d2 = (sc * wx * wx - 2 * sb * wx * wy + sa * wy * wy) / det; if (d2 < bd) { bd = d2; best = m; } }
        var zx = best >= 0 ? map[best][0] - range * ux : 0, zy = best >= 0 ? map[best][1] - range * uy : 0;
        seen.push({ j: j, m: best, zx: zx, zy: zy, R: R });
        if (best < 0) continue;
        used++; if (best !== j) wrong++;
        // K = P (P + R)^-1, x += K (z - x), P = (I - K) P, all two by two
        var ia = sc / det, ib = -sb / det, ic = sa / det;
        var k00 = a * ia + b * ib, k01 = a * ib + b * ic, k10 = b * ia + c * ib, k11 = b * ib + c * ic;
        var ex = zx - kx, ey = zy - ky; kx += k00 * ex + k01 * ey; ky += k10 * ex + k11 * ey;
        var na = (1 - k00) * a - k01 * b, nb = (1 - k00) * b - k01 * c, nc = -k10 * b + (1 - k11) * c; a = na; b = nb; c = nc;
      }
      var e = Math.hypot(kx - tx, ky - ty), er = Math.hypot(rx - tx, ry - ty); se += e * e; sr += er * er; n++;
      out.push({ d: i * ds, tx: tx, ty: ty, th: th, rx: rx, ry: ry, kx: kx, ky: ky, a: a, b: b, c: c, seen: seen, used: used, wrong: wrong, e: e, er: er });
    }
    out.map = map; out.rms = Math.sqrt(se / n); out.rmsDr = Math.sqrt(sr / n);
    lmCache[key] = out; return out;
  }
  function ellipse2(ctx, x, y, a, b, c, k, sx, sy) {   // k sd of covariance [[a, b], [b, c]], at pixel (x, y), sx and sy pixels per metre
    var tr = (a + c) / 2, df = Math.sqrt(Math.pow((a - c) / 2, 2) + b * b), r1 = k * Math.sqrt(Math.max(0, tr + df)), r2 = k * Math.sqrt(Math.max(0, tr - df)), ang = 0.5 * Math.atan2(2 * b, a - c);
    ctx.save(); ctx.translate(x, y); ctx.scale(sx, -sy); ctx.rotate(ang); ctx.beginPath(); ctx.ellipse(0, 0, Math.max(r1, 1e-4), Math.max(r2, 1e-4), 0, 0, 7); ctx.restore();
  }
  S.landmarks = {
    title: "Reflectors on the racks",
    animate: true,
    aspect: 0.5,
    duration: function () { return 16000; },
    camera3d: { position: [-2.4, -3.4, 3.4], target: [2.5, 0, 0] },
    follow: function (h) { return [h.rover.group.position.x + 2.5, 0, 0]; },
    controls: [
      { key: "start", label: "starts this far from where it believes", min: 0, max: 2, step: 0.1, value: 0, unit: "m", digits: 1 },
      { key: "spacing", label: "reflectors every", min: 2.5, max: 10, step: 2.5, value: 2.5, unit: "m", digits: 1 }
    ],
    readout: function (s) {
      var run = lmRun(s), r = run[Math.round(s.t * (run.length - 1))];
      return "driven " + r.d.toFixed(1) + " m &nbsp; dead reckoning " + (100 * r.er).toFixed(1) + " cm out &nbsp; with the reflectors <b>" + (100 * r.e).toFixed(1) + " cm</b> out (claimed sd " +
        (100 * Math.sqrt(r.a + r.c)).toFixed(1) + " cm) &nbsp; sightings matched wrongly <b>" + r.wrong + " of " + r.used + "</b>";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = lmRun(s), r = run[Math.round(s.t * (run.length - 1))], x0 = r.tx - 3.5, span = 12, u = (w - 20) / span, cy = h / 2 + 12;
      function X(x) { return 10 + (x - x0) * u; } function Y(y) { return cy - y * u; }
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
      ctx.fillStyle = th.dark ? "#3a4049" : "#d6d1c6"; ctx.fillRect(0, Y(DR_RACK + 0.6), w, 0.6 * u); ctx.fillRect(0, Y(-DR_RACK), w, 0.6 * u);
      ctx.strokeStyle = th.line; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      for (var m = Math.ceil(x0); m <= x0 + span; m++) if (m >= 0 && m <= DR_LEN) ctx.fillText(m + " m", X(m), Y(-DR_RACK - 0.6) + 14);
      // the beams: green when matched to the right reflector, red when matched to the wrong one
      r.seen.forEach(function (sg) {
        var L = run.map[sg.j]; ctx.strokeStyle = sg.m < 0 ? th.dim : sg.m === sg.j ? th.accent : "#c2412d"; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(X(r.tx), Y(r.ty)); ctx.lineTo(X(L[0]), Y(L[1])); ctx.stroke(); ctx.globalAlpha = 1;
      });
      run.map.forEach(function (L) { ctx.fillStyle = "#f2f4f7"; ctx.strokeStyle = th.dark ? "#59606a" : "#8a9099"; ctx.fillRect(X(L[0]) - 4, Y(L[1]) - 4, 8, 8); ctx.strokeRect(X(L[0]) - 4, Y(L[1]) - 4, 8, 8); });
      ctx.fillStyle = "#d9622b"; ctx.beginPath(); ctx.arc(X(r.rx), Y(r.ry), 5, 0, 7); ctx.fill();
      ctx.globalAlpha = 0.6; drawRoverTop(ctx, X(r.tx), Y(r.ty), r.th, Math.max(8, 0.25 * u), th); ctx.globalAlpha = 1;
      r.seen.forEach(function (sg) {   // each fix, drawn over the robot: long across its beam, short along it
        if (sg.m < 0) return; ctx.strokeStyle = sg.m === sg.j ? th.ink : "#c2412d"; ctx.globalAlpha = 0.8; ctx.lineWidth = 1;
        ellipse2(ctx, X(sg.zx), Y(sg.zy), sg.R[0], sg.R[1], sg.R[2], 2 * 4, u, u); ctx.stroke(); ctx.globalAlpha = 1;
      });
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(X(r.kx), Y(r.ky), 9, 0, 7); ctx.stroke();
      ctx.lineWidth = 1.5; ellipse2(ctx, X(r.kx), Y(r.ky), r.a, r.b, r.c, 2 * 20, u, u); ctx.stroke();
      ctx.restore();
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace";
      [["the robot, where it really is; white squares: reflectors on the map", th.ink], ["green ring: where the filter puts it (its ±2 sd drawn 20 times larger)", th.accent],
       ["orange dot: dead reckoning; thin ellipses: each fix's ±2 sd, 4 times larger", "#d9622b"], ["beams: green matched right, red matched to the wrong reflector", th.dim]]
        .forEach(function (l, n) { ctx.fillStyle = l[1]; ctx.fillText(l[0], 12, 16 + 15 * n); });
    },
    setup3d: function (T, scene, th) {
      makeAisle(T, scene, th);
      var shine = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbfc8d4, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.2 });
      var refl = []; for (var x = 0; x <= DR_LEN; x += 2.5) [-1, 1].forEach(function (sd) {
        var m = new T.Mesh(new T.BoxGeometry(0.06, 0.03, 0.22), shine); m.position.set(x, sd * (DR_RACK - 0.05), 0.45); scene.add(m); refl.push({ mesh: m, x: x });
      });
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var ghost = makeRover(T, th.accent);
      ghost.group.traverse(function (m) { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.35; m.material.depthWrite = false; } m.castShadow = false; });
      scene.add(ghost.group);
      var beams = [], good = new T.LineBasicMaterial({ color: new T.Color(th.accent) }), bad = new T.LineBasicMaterial({ color: 0xc2412d });
      for (var i = 0; i < 12; i++) { var gm = new T.BufferGeometry(); gm.setAttribute("position", new T.BufferAttribute(new Float32Array(6), 3)); var ln = new T.Line(gm, good); scene.add(ln); beams.push(ln); }
      return { rover: rover, ghost: ghost, refl: refl, beams: beams, good: good, bad: bad };
    },
    update3d: function (h, s) {
      var run = lmRun(s), r = run[Math.round(s.t * (run.length - 1))];
      h.refl.forEach(function (o) { o.mesh.visible = Math.abs(o.x / s.spacing - Math.round(o.x / s.spacing)) < 1e-6; });
      h.rover.group.position.set(r.tx, r.ty, 0); h.rover.group.rotation.z = r.th; h.rover.wheels.forEach(function (w) { w.rotation.y = r.d / h.rover.radius; });
      h.ghost.group.position.set(r.kx, r.ky, 0.001); h.ghost.group.rotation.z = r.th;
      h.beams.forEach(function (ln, i) {
        var sg = r.seen[i]; ln.visible = !!sg && sg.m >= 0; if (!ln.visible) return;
        var L = run.map[sg.j], p = ln.geometry.attributes.position; p.setXYZ(0, r.tx + 0.05 * Math.cos(r.th), r.ty + 0.05 * Math.sin(r.th), 0.33); p.setXYZ(1, L[0], L[1], 0.45); p.needsUpdate = true;
        ln.material = sg.m === sg.j ? h.good : h.bad;
      });
    }
  };

  // ---- lesson 11.3: Monte Carlo localisation in the room, with a cabinet to break its symmetry ----
  var PF_WALLS = [[0, 0, 6, 0], [6, 0, 6, 5], [6, 5, 0, 5], [0, 5, 0, 0], [2.5, 4.4, 3.5, 4.4], [3.5, 4.4, 3.5, 5], [2.5, 5, 2.5, 4.4]], PF_BEAMS = 9, PF_STEPS = 45, pfCache = {};
  function pfCast(x, y, ang) {   // lesson 11.3's ray casting, with the 2D cross product
    var dx = Math.cos(ang), dy = Math.sin(ang), best = 10;
    for (var i = 0; i < PF_WALLS.length; i++) {
      var w = PF_WALLS[i], ex = w[2] - w[0], ey = w[3] - w[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue;
      var fx = w[0] - x, fy = w[1] - y, t = (fx * ey - fy * ex) / den, u = (fx * dy - fy * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && t < best) best = t;
    }
    return best;
  }
  function pfFree(x, y) { return !(x < 0.2 || x > 5.8 || y < 0.2 || y > 4.8) && !(x > 2.3 && x < 3.7 && y > 4.2); }
  function pfRun(s) {
    var key = s.count + "/" + s.sd + "/" + s.seed; if (pfCache[key]) return pfCache[key];
    var n = s.count, gn = kfRng(1000 + 77 * s.seed), seedU = 987654321 + 131 * s.seed;
    function uni() { seedU |= 0; seedU = seedU + 0x6D2B79F5 | 0; var t = Math.imul(seedU ^ seedU >>> 15, 1 | seedU); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    var px = new Float64Array(n), py = new Float64Array(n), ph = new Float64Array(n), lw = new Float64Array(n), w = new Float64Array(n), k = 0;
    while (k < n) { var x = 6 * uni(), y = 5 * uni(); if (pfFree(x, y)) { px[k] = x; py[k] = y; ph[k] = Math.PI * (2 * uni() - 1); k++; } }
    var tr = { x: 1, y: 2.5, h: Math.PI }, out = [], model = s.sd;
    function wrap(a) { return a - 2 * Math.PI * Math.round(a / (2 * Math.PI)); }
    function record(step, scan) {
      var near = 0, mir = 0, mx = 0, my = 0, ms = 0, mc = 0, i;
      for (i = 0; i < n; i++) {
        mx += px[i]; my += py[i]; ms += Math.sin(ph[i]); mc += Math.cos(ph[i]);
        if (Math.hypot(px[i] - tr.x, py[i] - tr.y) < 0.5 && Math.abs(wrap(ph[i] - tr.h)) < 0.5) near++;
        if (Math.hypot(px[i] - (6 - tr.x), py[i] - (5 - tr.y)) < 0.5 && Math.abs(wrap(ph[i] - tr.h - Math.PI)) < 0.5) mir++;
      }
      mx /= n; my /= n; var sp = 0; for (i = 0; i < n; i++) sp += Math.pow(px[i] - mx, 2) + Math.pow(py[i] - my, 2);
      out.push({ step: step, tx: tr.x, ty: tr.y, th: tr.h, scan: scan, x: Float32Array.from(px), y: Float32Array.from(py), h: Float32Array.from(ph), near: near, mir: mir, mx: mx, my: my, mh: Math.atan2(ms, mc), spread: Math.sqrt(sp / n) });
    }
    record(0, null);
    for (var step = 1; step <= PF_STEPS; step++) {
      var fwd = step > 15 ? 0.1 : 0, turn = step > 3 && step <= 15 ? 15 * Math.PI / 180 : 0;
      tr.h += turn * (1 + 0.02 * gn()); var mv = fwd * (1 + 0.02 * gn()); tr.x += mv * Math.cos(tr.h); tr.y += mv * Math.sin(tr.h);
      for (var i = 0; i < n; i++) { ph[i] += turn + (0.02 * turn + 0.01) * gn(); var d = fwd + (0.05 * fwd + 0.01) * gn(); px[i] += d * Math.cos(ph[i]); py[i] += d * Math.sin(ph[i]); }
      var scan = []; for (var b = 0; b < PF_BEAMS; b++) scan.push(pfCast(tr.x, tr.y, tr.h - Math.PI / 2 + Math.PI * b / (PF_BEAMS - 1)) + 0.05 * gn());
      var best = -1e300;
      for (i = 0; i < n; i++) {
        var l = -1e9;
        if (pfFree(px[i], py[i])) { l = 0; for (b = 0; b < PF_BEAMS; b++) { var e = scan[b] - pfCast(px[i], py[i], ph[i] - Math.PI / 2 + Math.PI * b / (PF_BEAMS - 1)); l -= e * e / (2 * model * model); } }
        lw[i] = l; if (l > best) best = l;
      }
      var tot = 0; for (i = 0; i < n; i++) { w[i] = Math.exp(lw[i] - best); tot += w[i]; }
      var nx = new Float64Array(n), ny = new Float64Array(n), nh = new Float64Array(n), ptr = uni() * tot / n, run = w[0], j = 0;
      for (var m = 0; m < n; m++) { while (run < ptr && j < n - 1) run += w[++j]; nx[m] = px[j]; ny[m] = py[j]; nh[m] = ph[j]; ptr += tot / n; }
      px = nx; py = ny; ph = nh; record(step, scan);
    }
    pfCache[key] = out; return out;
  }
  S.particles = {
    title: "Thousands of guesses, one room",
    animate: true,
    aspect: 0.68,
    duration: function () { return 15000; },
    camera3d: { position: [3, -3.4, 6.2], target: [3, 2.3, 0] },
    controls: [
      { key: "count", label: "particles", min: 500, max: 5000, step: 500, value: 3000 },
      { key: "sd", label: "sensor model σ", min: 0.05, max: 1, step: 0.05, value: 0.5, unit: "m", digits: 2 },
      { key: "seed", label: "random seed (try your luck)", min: 1, max: 20, step: 1, value: 1 }
    ],
    readout: function (s) {
      var run = pfRun(s), r = run[Math.round(s.t * (run.length - 1))], phase = r.step === 0 ? "switched on" : r.step <= 3 ? "standing still" : r.step <= 15 ? "turning round" : "driving";
      return "step " + r.step + " (" + phase + ") &nbsp; near the truth <b>" + r.near + "</b> &nbsp; near its mirror image <b>" + r.mir + "</b> of " + s.count +
        " &nbsp; average " + (100 * Math.hypot(r.mx - r.tx, r.my - r.ty)).toFixed(0) + " cm out &nbsp; spread " + (100 * r.spread).toFixed(0) + " cm";
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = pfRun(s), r = run[Math.round(s.t * (run.length - 1))], lw = Math.round(w * 0.74), R = drawRoom(ctx, lw, h, th), X = R.X, Y = R.Y;
      ctx.fillStyle = th.dark ? "#4a5058" : "#cac5ba"; ctx.fillRect(X(2.5), Y(5), R.u, 0.6 * R.u); ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "center"; ctx.fillText("cabinet", X(3), Y(4.65) + 4);
      if (r.scan) { ctx.strokeStyle = "#c2412d"; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.2; for (var b = 0; b < PF_BEAMS; b++) { var a = r.th - Math.PI / 2 + Math.PI * b / (PF_BEAMS - 1); ctx.beginPath(); ctx.moveTo(X(r.tx), Y(r.ty)); ctx.lineTo(X(r.tx + r.scan[b] * Math.cos(a)), Y(r.ty + r.scan[b] * Math.sin(a))); ctx.stroke(); } ctx.globalAlpha = 1; }
      ctx.fillStyle = th.accent; ctx.strokeStyle = th.accent; ctx.globalAlpha = 0.45; ctx.lineWidth = 1;
      var tick = 0.12 * R.u;
      for (var i = 0; i < r.x.length; i++) { var x = X(r.x[i]), y = Y(r.y[i]); ctx.fillRect(x - 1.5, y - 1.5, 3, 3); if (i % 6 === 0) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + tick * Math.cos(r.h[i]), y - tick * Math.sin(r.h[i])); ctx.stroke(); } }
      ctx.globalAlpha = 1;
      drawRoverTop(ctx, X(r.tx), Y(r.ty), r.th, Math.max(8, R.u * 0.16), th);
      if (r.spread < 0.5) { ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(r.mx), Y(r.my), 7, 0, 7); ctx.stroke(); }
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace";
      var lx = X(6) + 22, ly = Y(5) + 6;
      [["the robot and", th.ink], ["its lidar's 9 beams", th.ink], ["", th.ink], ["green: particles,", th.accent], ["each one a guess", th.accent], ["at the pose (ticks", th.accent], ["show heading)", th.accent], ["", th.ink], ["orange ring: their", "#d9622b"], ["average, once they", "#d9622b"], ["form one clump", "#d9622b"]]
        .forEach(function (l, n) { ctx.fillStyle = l[1]; ctx.fillText(l[0], lx, ly + 15 * n); });
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var cab = new T.Mesh(new T.BoxGeometry(1.0, 0.6, 1.0), new T.MeshStandardMaterial({ color: th.dark ? 0x6b5a46 : 0xa88d6a, roughness: 0.8 }));
      cab.position.set(3, 4.7, 0.5); cab.castShadow = cab.receiveShadow = true; scene.add(cab);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var cone = new T.ConeGeometry(0.035, 0.14, 8); cone.rotateZ(-Math.PI / 2);
      var many = new T.InstancedMesh(cone, new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.5 }), 5000); scene.add(many);
      var beams = [], mat = new T.LineBasicMaterial({ color: 0xc2412d });
      for (var b = 0; b < PF_BEAMS; b++) { var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(6), 3)); var l = new T.Line(g, mat); scene.add(l); beams.push(l); }
      return { rover: rover, many: many, beams: beams, m: new T.Matrix4(), q: new T.Quaternion(), z: new T.Vector3(0, 0, 1), p: new T.Vector3(), one: new T.Vector3(1, 1, 1) };
    },
    update3d: function (h, s) {
      var run = pfRun(s), r = run[Math.round(s.t * (run.length - 1))];
      h.rover.group.position.set(r.tx, r.ty, 0); h.rover.group.rotation.z = r.th;
      h.many.count = r.x.length;
      for (var i = 0; i < r.x.length; i++) { h.q.setFromAxisAngle(h.z, r.h[i]); h.p.set(r.x[i], r.y[i], 0.05); h.m.compose(h.p, h.q, h.one); h.many.setMatrixAt(i, h.m); }
      h.many.instanceMatrix.needsUpdate = true;
      h.beams.forEach(function (l, b) {
        l.visible = !!r.scan; if (!r.scan) return; var a = r.th - Math.PI / 2 + Math.PI * b / (PF_BEAMS - 1), p = l.geometry.attributes.position;
        p.setXYZ(0, r.tx, r.ty, 0.33); p.setXYZ(1, r.tx + r.scan[b] * Math.cos(a), r.ty + r.scan[b] * Math.sin(a), 0.33); p.needsUpdate = true;
      });
    }
  };

  // ---- lesson 11.4: an occupancy grid built from a lap of the room, from true or drifting poses ----
  var OG_BOXES = [[0, 0, 6, 5], [2.5, 4.4, 3.5, 5.0], [4.0, 2.0, 4.8, 2.6], [1.8, 2.9, 2.1, 3.2]], OG_TROLLEY = [2.7, 1.7, 3.3, 2.3], ogCache = {};
  function ogWalls(boxes) {
    var w = []; boxes.forEach(function (b) { w.push([b[0], b[1], b[2], b[1]], [b[2], b[1], b[2], b[3]], [b[2], b[3], b[0], b[3]], [b[0], b[3], b[0], b[1]]); }); return w;
  }
  function ogCast(walls, x, y, ang, max) {   // lesson 11.3's ray casting, up to the lidar's range (6 m unless given)
    var dx = Math.cos(ang), dy = Math.sin(ang), best = max || 6;
    for (var i = 0; i < walls.length; i++) {
      var w = walls[i], ex = w[2] - w[0], ey = w[3] - w[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue;
      var fx = w[0] - x, fy = w[1] - y, t = (fx * ey - fy * ex) / den, u = (fx * dy - fy * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && t < best) best = t;
    }
    return best;
  }
  function ogRun(s) {
    var key = s.drift + "/" + s.cell; if (ogCache[key]) return ogCache[key];
    var cell = s.cell, X0 = -0.4, Y0 = -0.4, cols = Math.round(6.8 / cell), rows = Math.round(5.8 / cell), L = new Float32Array(cols * rows);
    var room = ogWalls(OG_BOXES), withT = ogWalls(OG_BOXES.concat([OG_TROLLEY])), gn = kfRng(4242);
    function idx(x, y) { var c = Math.floor((x - X0) / cell), r = Math.floor((y - Y0) / cell); return c < 0 || c >= cols || r < 0 || r >= rows ? -1 : r * cols + c; }
    function upd(c, d) { L[c] = Math.max(-5, Math.min(5, L[c] + d)); }
    var truth = [], C = [[1, 1], [5.2, 1], [5.2, 3.8], [1, 3.8], [1, 1]];
    for (var k = 0; k < 4; k++) {
      var dx = C[k + 1][0] - C[k][0], dy = C[k + 1][1] - C[k][1], n = Math.round(Math.hypot(dx, dy) / 0.25);
      for (var j = 0; j < n; j++) truth.push({ x: C[k][0] + dx * j / n, y: C[k][1] + dy * j / n, h: Math.atan2(dy, dx) });
    }
    var wall = new Uint8Array(cols * rows);   // the cells a true wall runs through, to score the map against
    room.forEach(function (w) { var len = Math.hypot(w[2] - w[0], w[3] - w[1]); for (var q = 0; q <= len; q += 0.02) { var c = idx(w[0] + (w[2] - w[0]) * q / len, w[1] + (w[3] - w[1]) * q / len); if (c >= 0) wall[c] = 1; } });
    function near(c, r, f) { for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) { var c2 = c + b, r2 = r + a; if (c2 >= 0 && c2 < cols && r2 >= 0 && r2 < rows && f(r2 * cols + c2)) return true; } return false; }
    var c00 = idx(0, 0), c11 = idx(5.99, 4.99), out = [], bel = { x: truth[0].x, y: truth[0].y, h: truth[0].h }, err = 0;
    for (k = 0; k < truth.length; k++) {
      var tr = truth[k];
      if (k > 0) {
        var mx = tr.x - truth[k - 1].x, my = tr.y - truth[k - 1].y; err += s.drift * Math.PI / 180 * Math.hypot(mx, my);
        bel.x += mx * Math.cos(err) - my * Math.sin(err); bel.y += mx * Math.sin(err) + my * Math.cos(err);
      }
      bel.h = tr.h + err;
      var trolley = k >= 4 && k <= 14, world = trolley ? withT : room, ranges = [];
      for (var b = 0; b < 72; b++) {
        var a = b * 5 * Math.PI / 180, rg = ogCast(world, tr.x, tr.y, tr.h + a), hit = rg < 6; rg += 0.02 * gn(); ranges.push(rg);
        var ang = bel.h + a, last = -1;
        for (var st = 0; st < rg - cell / 2; st += cell / 4) { var c = idx(bel.x + st * Math.cos(ang), bel.y + st * Math.sin(ang)); if (c < 0 || c === last) continue; upd(c, -0.4); last = c; }
        if (hit) { c = idx(bel.x + rg * Math.cos(ang), bel.y + rg * Math.sin(ang)); if (c >= 0) upd(c, 0.85); }
      }
      var found = 0, walls = 0, fw = 0, unk = 0;
      for (var r = 0; r < rows; r++) for (var cc = 0; cc < cols; cc++) {
        var i = r * cols + cc;
        if (wall[i]) { walls++; if (near(cc, r, function (m) { return L[m] > 0.6; })) found++; }
        if (L[i] > 0.6 && !near(cc, r, function (m) { return wall[m]; })) fw++;
        if (Math.abs(L[i]) <= 0.6 && i >= c00 && i <= c11 && cc >= c00 % cols && cc <= c11 % cols) unk++;
      }
      out.push({ k: k, tx: tr.x, ty: tr.y, th: tr.h, bx: bel.x, by: bel.y, bh: bel.h, ranges: ranges, trolley: trolley, L: Float32Array.from(L), found: found, walls: walls, fw: fw, unk: unk });
    }
    out.cols = cols; out.rows = rows; out.cell = cell; out.X0 = X0; out.Y0 = Y0;
    ogCache[key] = out; return out;
  }
  function ogShade(l, dark) {   // ROS's colours: white free, black occupied, grey unknown
    var p = 1 - 1 / (1 + Math.exp(l)), v = dark ? Math.round(14 + 206 * (1 - p)) : Math.round(18 + 234 * (1 - p));   // unknown, p = 0.5, is a middle grey
    return "rgb(" + v + "," + v + "," + v + ")";
  }
  S.ogrid = {
    title: "A map drawn one beam at a time",
    animate: true,
    aspect: 0.68,
    duration: function () { return 16000; },
    camera3d: { position: [3, -3.6, 6.4], target: [3, 2.3, 0] },
    controls: [
      { key: "drift", label: "heading drift", min: 0, max: 2, step: 0.25, value: 0, unit: "° per metre", digits: 2 },
      { key: "cell", label: "cell size", min: 0.1, max: 0.3, step: 0.05, value: 0.2, unit: "m", digits: 2 }
    ],
    readout: function (s) {
      var run = ogRun(s), r = run[Math.round(s.t * (run.length - 1))];
      return "scan " + (r.k + 1) + " of " + run.length + (r.trolley ? " (trolley parked)" : "") + " &nbsp; believed pose <b>" + (100 * Math.hypot(r.bx - r.tx, r.by - r.ty)).toFixed(0) + " cm</b> out" +
        " &nbsp; walls found <b>" + r.found + "</b> of " + r.walls + " &nbsp; false walls <b>" + r.fw + "</b> &nbsp; unknown in the room " + r.unk;
    },
    draw2d: function (ctx, w, h, s, th) {
      var run = ogRun(s), r = run[Math.round(s.t * (run.length - 1))], lw = Math.round(w * 0.7), R = drawRoom(ctx, lw, h, th), X = R.X, Y = R.Y, cs = run.cell * R.u;
      for (var row = 0; row < run.rows; row++) for (var col = 0; col < run.cols; col++) {
        var l = r.L[row * run.cols + col], cx = run.X0 + (col + 0.5) * run.cell, cy = run.Y0 + (row + 0.5) * run.cell;
        if (l === 0 && (cx < 0 || cx > 6 || cy < 0 || cy > 5)) continue;   // no evidence, outside the room: leave the page blank
        ctx.fillStyle = ogShade(l, th.dark); ctx.fillRect(X(run.X0 + col * run.cell), Y(run.Y0 + (row + 1) * run.cell), cs + 0.5, cs + 0.5);
      }
      ctx.strokeStyle = "#c2412d"; ctx.globalAlpha = 0.28; ctx.lineWidth = 1;
      for (var b = 0; b < 72; b++) { var a = r.bh + b * 5 * Math.PI / 180; ctx.beginPath(); ctx.moveTo(X(r.bx), Y(r.by)); ctx.lineTo(X(r.bx + r.ranges[b] * Math.cos(a)), Y(r.by + r.ranges[b] * Math.sin(a))); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.strokeStyle = th.accent; ctx.lineWidth = 1.5;
      OG_BOXES.concat(r.trolley ? [OG_TROLLEY] : []).forEach(function (bx, n) { ctx.setLineDash(n === 4 ? [4, 3] : []); ctx.strokeRect(X(bx[0]), Y(bx[3]), (bx[2] - bx[0]) * R.u, (bx[3] - bx[1]) * R.u); });
      ctx.setLineDash([]);
      ctx.fillStyle = "#2a2f36"; ctx.beginPath(); ctx.arc(X(r.tx), Y(r.ty), Math.max(7, R.u * 0.13) * 1.5, 0, 7); ctx.fill();   // a dark disc, so the robot shows on white floor
      drawRoverTop(ctx, X(r.tx), Y(r.ty), r.th, Math.max(7, R.u * 0.13), th);
      if (s.drift > 0) { ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(r.bx), Y(r.by), 7, 0, 7); ctx.stroke(); }
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace";
      var lx = X(6) + 0.5 * R.u, ly = Y(5) + 6;
      [["the map, cell by", th.ink], ["cell: black occupied,", th.ink], ["white free, grey", th.ink], ["unknown", th.ink], ["", th.ink], ["green outlines: the", th.accent], ["real walls and", th.accent], ["furniture (dashed:", th.accent], ["the trolley)", th.accent], ["", th.ink], ["red: this scan's", "#c2412d"], ["72 beams, drawn", "#c2412d"], ["from the pose the", "#c2412d"], ["robot believes", "#c2412d"], ["", th.ink], ["orange ring: that", "#d9622b"], ["believed pose", "#d9622b"]]
        .forEach(function (l, n) { ctx.fillStyle = l[1]; ctx.fillText(l[0], lx, ly + 15 * n); });
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var wood = new T.MeshStandardMaterial({ color: th.dark ? 0x6b5a46 : 0xa88d6a, roughness: 0.8 });
      var cab = new T.Mesh(new T.BoxGeometry(1.0, 0.6, 1.0), wood); cab.position.set(3, 4.7, 0.5); cab.castShadow = cab.receiveShadow = true; scene.add(cab);
      var table = new T.Group(), top = new T.Mesh(new T.BoxGeometry(0.8, 0.6, 0.04), wood); top.position.set(4.4, 2.3, 0.72); top.castShadow = true; table.add(top);
      [[4.04, 2.04], [4.76, 2.04], [4.04, 2.56], [4.76, 2.56]].forEach(function (p) { var leg = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 0.7), wood); leg.position.set(p[0], p[1], 0.35); leg.castShadow = true; table.add(leg); });
      var skirt = new T.Mesh(new T.BoxGeometry(0.8, 0.6, 0.3), new T.MeshStandardMaterial({ color: th.dark ? 0x4e4236 : 0x8a7352, roughness: 0.9 })); skirt.position.set(4.4, 2.3, 0.15); table.add(skirt);   // a low shelf, so the lidar sees a solid box
      scene.add(table);
      var pillar = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 1.4), new T.MeshStandardMaterial({ color: th.dark ? 0x5b616a : 0xbdb8ae, roughness: 0.9 })); pillar.position.set(1.95, 3.05, 0.7); pillar.castShadow = pillar.receiveShadow = true; scene.add(pillar);
      var trolley = new T.Group(), steel = new T.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.7, roughness: 0.35 });
      var bed = new T.Mesh(new T.BoxGeometry(0.6, 0.6, 0.3), new T.MeshStandardMaterial({ color: 0x3d6f9c, roughness: 0.6 })); bed.position.set(3, 2, 0.3); bed.castShadow = true; trolley.add(bed);
      var handle = new T.Mesh(new T.BoxGeometry(0.03, 0.6, 0.03), steel); handle.position.set(2.7, 2, 0.75); trolley.add(handle);
      [1.72, 2.28].forEach(function (y) { var post = new T.Mesh(new T.BoxGeometry(0.03, 0.03, 0.6), steel); post.position.set(2.7, y, 0.45); trolley.add(post); });
      scene.add(trolley);
      var tile = new T.BoxGeometry(1, 1, 1), N = 70 * 60;
      var cells = new T.InstancedMesh(tile, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, transparent: true, opacity: 0.9 }), N);
      cells.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * N), 3); scene.add(cells);
      var rover = makeRover(T, th.accent), ghost = makeRover(T, th.accent);
      ghost.group.traverse(function (m) { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.35; m.material.depthWrite = false; } m.castShadow = false; });
      scene.add(rover.group); scene.add(ghost.group);
      var beams = [], mat = new T.LineBasicMaterial({ color: 0xc2412d, transparent: true, opacity: 0.45 });
      for (var b = 0; b < 72; b++) { var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(6), 3)); var l = new T.Line(g, mat); scene.add(l); beams.push(l); }
      return { trolley: trolley, cells: cells, rover: rover, ghost: ghost, beams: beams, m: new T.Matrix4(), c: new T.Color(), dark: th.dark };
    },
    update3d: function (h, s) {
      var run = ogRun(s), r = run[Math.round(s.t * (run.length - 1))], n = 0, cs = run.cell;
      h.trolley.visible = r.trolley;
      for (var row = 0; row < run.rows; row++) for (var col = 0; col < run.cols; col++) {
        var l = r.L[row * run.cols + col]; if (Math.abs(l) < 0.2) continue;
        var p = 1 - 1 / (1 + Math.exp(l)), x = run.X0 + (col + 0.5) * cs, y = run.Y0 + (row + 0.5) * cs;
        if (p > 0.5) {   // occupied: a dark block, taller the surer the map is
          var ht = 0.04 + 0.5 * (p - 0.5); h.m.makeScale(cs * 0.94, cs * 0.94, ht); h.m.setPosition(x, y, ht / 2 + 0.004);
          h.c.setRGB(0.1, 0.1, 0.11);
        } else {         // free: a thin pale tile on the floor, whiter the surer
          h.m.makeScale(cs * 0.94, cs * 0.94, 0.008); h.m.setPosition(x, y, 0.006);
          var v = 0.55 + 0.45 * (0.5 - p) * 2; if (h.dark) v *= 0.55; h.c.setRGB(v, v, v * 0.98);
        }
        h.cells.setMatrixAt(n, h.m); h.cells.setColorAt(n, h.c); n++;
      }
      h.cells.count = n; h.cells.instanceMatrix.needsUpdate = true; h.cells.instanceColor.needsUpdate = true;
      h.rover.group.position.set(r.tx, r.ty, 0); h.rover.group.rotation.z = r.th;
      h.ghost.group.position.set(r.bx, r.by, 0.002); h.ghost.group.rotation.z = r.bh; h.ghost.group.visible = s.drift > 0;
      h.beams.forEach(function (ln, b) {
        var a = r.bh + b * 5 * Math.PI / 180, q = ln.geometry.attributes.position;
        q.setXYZ(0, r.bx, r.by, 0.33); q.setXYZ(1, r.bx + r.ranges[b] * Math.cos(a), r.by + r.ranges[b] * Math.sin(a), 0.33); q.needsUpdate = true;
      });
    }
  };

  // ---- lesson 11.5: ICP lining up two scans, round by round, from a chosen starting guess ----
  var ICP_A = { x: 1.0, y: 1.0, h: 0 }, ICP_B = { x: 1.3, y: 1.1, h: 10 * Math.PI / 180 }, icpScans = null, icpCache = {};
  var ICP_METHODS = ["0: nearest point", "1: nearest point on the outline", "2: outline, and leave out unseen points"];
  function icpApply(t, p) { var c = Math.cos(t.h), s = Math.sin(t.h); return { x: t.x + c * p.x - s * p.y, y: t.y + s * p.x + c * p.y }; }
  function icpGetScans() {
    if (icpScans) return icpScans;
    var walls = ogWalls(OG_BOXES), gn = kfRng(5511);
    function scan(P) { var pts = []; for (var b = 0; b < 360; b++) { var a = b * Math.PI / 180, r = ogCast(walls, P.x, P.y, P.h + a, 8); if (r >= 8) continue; r += 0.01 * gn(); pts.push({ x: r * Math.cos(a), y: r * Math.sin(a) }); } return pts; }
    icpScans = { before: scan(ICP_A), now: scan(ICP_B) }; return icpScans;
  }
  function icpBestFit(a, b) {   // lesson 11.5's best_fit: centroids, one atan2, then the shift
    var n = a.length, ax = 0, ay = 0, bx = 0, by = 0, i;
    for (i = 0; i < n; i++) { ax += a[i].x; ay += a[i].y; bx += b[i].x; by += b[i].y; }
    ax /= n; ay /= n; bx /= n; by /= n; var dots = 0, crs = 0;
    for (i = 0; i < n; i++) { var px = a[i].x - ax, py = a[i].y - ay, qx = b[i].x - bx, qy = b[i].y - by; dots += px * qx + py * qy; crs += px * qy - py * qx; }
    var ang = Math.atan2(crs, dots), c = Math.cos(ang), s = Math.sin(ang);
    return { x: bx - (c * ax - s * ay), y: by - (s * ax + c * ay), h: ang };
  }
  function icpRun(s) {
    var key = s.heading + "/" + s.shift + "/" + s.method; if (icpCache[key]) return icpCache[key];
    var sc = icpGetScans(), before = sc.before, now = sc.now, n = before.length, i, outline = s.method >= 1, edges = s.method >= 2;
    var joined = before.map(function (r0, k) { var r1 = before[(k + 1) % n]; return Math.hypot(r1.x - r0.x, r1.y - r0.y) < 0.2; });
    var truth = { x: 0.3, y: 0.1, h: 10 * Math.PI / 180 }, guess = { x: truth.x + s.shift, y: truth.y, h: truth.h + s.heading * Math.PI / 180 }, out = [];
    function pairUp(g) {
      var pairs = [], total = 0, used = 0;
      now.forEach(function (p) {
        var q = icpApply(g, p), best = 1e9, nx = 0, ny = 0, edge = false;
        for (var k = 0; k < n; k++) {
          var r0 = before[k], r1 = before[(k + 1) % n], ex = r1.x - r0.x, ey = r1.y - r0.y, t = 0;
          if (outline && joined[k]) t = Math.max(0, Math.min(1, ((q.x - r0.x) * ex + (q.y - r0.y) * ey) / (ex * ex + ey * ey)));
          var x = r0.x + t * ex, y = r0.y + t * ey, d = Math.hypot(q.x - x, q.y - y);
          if (d < best) { best = d; nx = x; ny = y; edge = !joined[k] || (t === 0 && !joined[(k + n - 1) % n]) || (t === 1 && !joined[(k + 1) % n]); }
        }
        var use = best < 0.3 && !(edges && edge);
        pairs.push({ p: p, q: q, r: { x: nx, y: ny }, use: use }); if (use) { used++; total += best; }
      });
      return { pairs: pairs, used: used, gap: total / Math.max(1, used) };
    }
    for (var it = 0; it <= 50; it++) {
      var P = pairUp(guess);
      out.push({ it: it, g: guess, pairs: P.pairs, used: P.used, gap: P.gap });
      if (it === 50) break;
      var from = [], to = []; P.pairs.forEach(function (o) { if (o.use) { from.push(o.p); to.push(o.r); } });
      var next = icpBestFit(from, to), ch = Math.hypot(next.x - guess.x, next.y - guess.y) + Math.abs(next.h - guess.h);
      guess = next; if (ch < 1e-5) { out.push({ it: it + 1, g: guess, pairs: pairUp(guess).pairs, used: P.used, gap: P.gap, done: true }); break; }
    }
    out.forEach(function (o) { if (o.done) { var Q = pairUp(o.g); o.pairs = Q.pairs; o.used = Q.used; o.gap = Q.gap; } });
    out.truth = truth; icpCache[key] = out; return out;
  }
  function icpFrame(s) { var run = icpRun(s); return { run: run, r: run[Math.min(run.length - 1, Math.round(s.t * 50))] }; }
  S.icp = {
    title: "Lining up two scans, one round at a time",
    animate: true,
    aspect: 0.68,
    duration: function () { return 14000; },
    camera3d: { position: [3, -3.4, 6.4], target: [3, 2.3, 0] },
    controls: [
      { key: "heading", label: "starting guess: turn wrong by", min: -60, max: 60, step: 5, value: 20, unit: "°" },
      { key: "shift", label: "starting guess: forward wrong by", min: 0, max: 0.6, step: 0.05, value: 0.2, unit: "m", digits: 2 },
      { key: "method", label: "pairing method (0, 1 or 2)", min: 0, max: 2, step: 1, value: 2 }
    ],
    readout: function (s) {
      var F = icpFrame(s), r = F.r, T = F.run.truth, last = F.run[F.run.length - 1];
      var ok = Math.hypot(last.g.x - T.x, last.g.y - T.y) < 0.02 && Math.abs(last.g.h - T.h) < 0.5 * Math.PI / 180;
      return ICP_METHODS[s.method] + " &nbsp; round <b>" + r.it + "</b>" + (r === last ? (last.it >= 50 ? " (the limit)" : " (settled)") : "") + " &nbsp; paired <b>" + r.used + "</b> of " + r.pairs.length +
        " &nbsp; mean gap <b>" + (100 * r.gap).toFixed(1) + " cm</b><br>move (" + r.g.x.toFixed(3) + ", " + r.g.y.toFixed(3) + ") turned " + (r.g.h * 180 / Math.PI).toFixed(2) + "° &nbsp; the true move (0.300, 0.100) turned 10.00°" +
        (r === last ? (ok ? " &nbsp; <b>right</b>" : " &nbsp; <b>wrong</b>") : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var F = icpFrame(s), r = F.r, sc = icpGetScans(), lw = Math.round(w * 0.72), R = drawRoom(ctx, lw, h, th), X = R.X, Y = R.Y;
      ctx.strokeStyle = th.dim; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      OG_BOXES.slice(1).forEach(function (b) { ctx.strokeRect(X(b[0]), Y(b[3]), (b[2] - b[0]) * R.u, (b[3] - b[1]) * R.u); });
      ctx.setLineDash([]);
      function W(p) { return icpApply(ICP_A, p); }   // from the first pose's frame to the room
      var n = sc.before.length;
      if (s.method >= 1) { ctx.strokeStyle = th.accent; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.5; for (var k = 0; k < n; k++) { var a = sc.before[k], b = sc.before[(k + 1) % n]; if (Math.hypot(b.x - a.x, b.y - a.y) >= 0.2) continue; var A = W(a), B = W(b); ctx.beginPath(); ctx.moveTo(X(A.x), Y(A.y)); ctx.lineTo(X(B.x), Y(B.y)); ctx.stroke(); } ctx.globalAlpha = 1; }
      ctx.fillStyle = th.accent; sc.before.forEach(function (p) { var A = W(p); ctx.fillRect(X(A.x) - 1.5, Y(A.y) - 1.5, 3, 3); });
      ctx.lineWidth = 1; ctx.strokeStyle = th.ink; ctx.globalAlpha = 0.5;
      r.pairs.forEach(function (o, i) { if (!o.use || i % 2) return; var A = W(o.q), B = W(o.r); ctx.beginPath(); ctx.moveTo(X(A.x), Y(A.y)); ctx.lineTo(X(B.x), Y(B.y)); ctx.stroke(); });
      ctx.globalAlpha = 1;
      r.pairs.forEach(function (o) { var A = W(o.q); if (o.use) { ctx.fillStyle = "#c2412d"; ctx.fillRect(X(A.x) - 1.5, Y(A.y) - 1.5, 3, 3); } else { ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 1; ctx.strokeRect(X(A.x) - 2.5, Y(A.y) - 2.5, 5, 5); } });
      var rs = Math.max(7, R.u * 0.12), G = icpApply(ICP_A, { x: r.g.x, y: r.g.y });
      ctx.fillStyle = "#2a2f36"; ctx.beginPath(); ctx.arc(X(ICP_A.x), Y(ICP_A.y), rs * 1.4, 0, 7); ctx.fill();
      drawRoverTop(ctx, X(ICP_A.x), Y(ICP_A.y), ICP_A.h, rs, th);
      ctx.globalAlpha = 0.6; ctx.fillStyle = "#c2412d"; ctx.beginPath(); ctx.arc(X(G.x), Y(G.y), rs * 1.4, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      drawRoverTop(ctx, X(G.x), Y(G.y), ICP_A.h + r.g.h, rs, th);
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace";
      var lx = X(6) + 0.35 * R.u, ly = Y(5) + 6;
      [["green: the first", th.accent], ["scan, from the", th.accent], ["robot on the dark", th.accent], ["disc" + (s.method >= 1 ? ", with its" : ""), th.accent], [s.method >= 1 ? "outline" : "", th.accent], ["", th.ink], ["red: the second", "#c2412d"], ["scan, placed by the", "#c2412d"], ["current guess (the", "#c2412d"], ["robot on the red", "#c2412d"], ["disc)", "#c2412d"], ["", th.ink], ["grey lines: pairs", th.ink], ["(every other one)", th.ink], ["", th.ink], ["orange squares:", "#d9622b"], ["points left out", "#d9622b"], ["", th.ink], ["dashed: furniture", th.dim]]
        .forEach(function (l, i) { ctx.fillStyle = l[1]; ctx.fillText(l[0], lx, ly + 15 * i); });
    },
    setup3d: function (T, scene, th) {
      makeRoom(T, scene, th);
      var wood = new T.MeshStandardMaterial({ color: th.dark ? 0x6b5a46 : 0xa88d6a, roughness: 0.8 });
      var cab = new T.Mesh(new T.BoxGeometry(1.0, 0.6, 1.0), wood); cab.position.set(3, 4.7, 0.5); cab.castShadow = cab.receiveShadow = true; scene.add(cab);
      var top = new T.Mesh(new T.BoxGeometry(0.8, 0.6, 0.04), wood); top.position.set(4.4, 2.3, 0.72); top.castShadow = true; scene.add(top);
      [[4.04, 2.04], [4.76, 2.04], [4.04, 2.56], [4.76, 2.56]].forEach(function (p) { var leg = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 0.7), wood); leg.position.set(p[0], p[1], 0.35); leg.castShadow = true; scene.add(leg); });
      var skirt = new T.Mesh(new T.BoxGeometry(0.8, 0.6, 0.3), new T.MeshStandardMaterial({ color: th.dark ? 0x4e4236 : 0x8a7352, roughness: 0.9 })); skirt.position.set(4.4, 2.3, 0.15); scene.add(skirt);
      var pillar = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 1.4), new T.MeshStandardMaterial({ color: th.dark ? 0x5b616a : 0xbdb8ae, roughness: 0.9 })); pillar.position.set(1.95, 3.05, 0.7); pillar.castShadow = pillar.receiveShadow = true; scene.add(pillar);
      var sc = icpGetScans(), dot = new T.SphereGeometry(0.022, 8, 6);
      var first = new T.InstancedMesh(dot, new T.MeshStandardMaterial({ color: new T.Color(th.accent), emissive: new T.Color(th.accent), emissiveIntensity: 0.4 }), sc.before.length);
      var m = new T.Matrix4();
      sc.before.forEach(function (p, i) { var A = icpApply(ICP_A, p); m.makeTranslation(A.x, A.y, 0.33); first.setMatrixAt(i, m); }); scene.add(first);
      var second = new T.InstancedMesh(dot, new T.MeshStandardMaterial({ color: 0xc2412d, emissive: 0xc2412d, emissiveIntensity: 0.4 }), sc.now.length); scene.add(second);
      var lg = new T.BufferGeometry(); lg.setAttribute("position", new T.BufferAttribute(new Float32Array(sc.now.length * 6), 3));
      var links = new T.LineSegments(lg, new T.LineBasicMaterial({ color: th.dark ? 0xdddddd : 0x333333, transparent: true, opacity: 0.5 })); scene.add(links);
      var rover = makeRover(T, th.accent), ghost = makeRover(T, th.accent);
      ghost.group.traverse(function (o) { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.45; o.material.depthWrite = false; o.material.color = new T.Color(0xc2412d); } o.castShadow = false; });
      rover.group.position.set(ICP_A.x, ICP_A.y, 0); rover.group.rotation.z = ICP_A.h; scene.add(rover.group); scene.add(ghost.group);
      return { second: second, links: links, ghost: ghost, m: m, far: new T.Matrix4().makeTranslation(0, 0, -50) };
    },
    update3d: function (h, s) {
      var r = icpFrame(s).r, pos = h.links.geometry.attributes.position, nl = 0;
      r.pairs.forEach(function (o, i) {
        var A = icpApply(ICP_A, o.q); h.m.makeTranslation(A.x, A.y, 0.33); h.second.setMatrixAt(i, h.m);
        if (o.use) { var B = icpApply(ICP_A, o.r); pos.setXYZ(2 * nl, A.x, A.y, 0.33); pos.setXYZ(2 * nl + 1, B.x, B.y, 0.33); nl++; }
      });
      h.second.instanceMatrix.needsUpdate = true; h.links.geometry.setDrawRange(0, 2 * nl); pos.needsUpdate = true;
      var G = icpApply(ICP_A, { x: r.g.x, y: r.g.y }); h.ghost.group.position.set(G.x, G.y, 0.002); h.ghost.group.rotation.z = ICP_A.h + r.g.h;
    }
  };

  // ---- lesson 11.6: a pose graph round a corridor loop, closed and relaxed ----
  var SL_BOXES = [[0, 0, 20, 12], [2, 2, 18, 10]], slCache = {}, slTruth = null;
  function slPath() {
    if (slTruth) return slTruth;
    var C = [[1, 1], [19, 1], [19, 11], [1, 11], [1, 1], [7, 1]], out = [], walls = ogWalls(SL_BOXES);
    for (var k = 0; k < 5; k++) {
      var dx = C[k + 1][0] - C[k][0], dy = C[k + 1][1] - C[k][1], n = Math.round(Math.hypot(dx, dy) / 0.5);
      for (var j = 0; j < n; j++) out.push({ x: C[k][0] + dx * j / n, y: C[k][1] + dy * j / n, h: Math.atan2(dy, dx) });
    }
    out.forEach(function (p, i) {   // each scan, kept with its pose: the beams' ranges, every 5 degrees, up to 4 m
      p.ranges = []; if (i % 2) return;
      for (var b = 0; b < 72; b++) p.ranges.push(ogCast(walls, p.x, p.y, p.h + b * 5 * Math.PI / 180, 4));
    });
    slTruth = out; return out;
  }
  function slCompose(a, m) { var c = Math.cos(a.h), s = Math.sin(a.h); return { x: a.x + c * m.x - s * m.y, y: a.y + s * m.x + c * m.y, h: a.h + m.h }; }
  function slBetween(a, b) { var c = Math.cos(a.h), s = Math.sin(a.h), dx = b.x - a.x, dy = b.y - a.y, d = b.h - a.h; return { x: c * dx + s * dy, y: -s * dx + c * dy, h: Math.atan2(Math.sin(d), Math.cos(d)) }; }
  function slInverse(m) { return slBetween(m, { x: 0, y: 0, h: 0 }); }
  var SL_SNAPS = [0]; (function () { for (var i = 0; i <= 40; i++) { var r = Math.round(Math.pow(10, 4 * i / 40)); if (r > SL_SNAPS[SL_SNAPS.length - 1]) SL_SNAPS.push(r); } })();
  function slRun(s) {
    var key = s.bias + "/" + s.closures + "/" + s.wrong; if (slCache[key]) return slCache[key];
    var T = slPath(), gn = kfRng(6006), n = T.length, edges = [], P = [{ x: T[0].x, y: T[0].y, h: T[0].h }], touch = T.map(function () { return []; }), closeAt = [];
    function measure(a, b) { var m = slBetween(T[a], T[b]); return { x: m.x + 0.01 * gn(), y: m.y + 0.005 * gn(), h: m.h + (s.bias + 0.3 * gn()) * Math.PI / 180 }; }
    function add(a, b, m) { edges.push({ a: a, b: b, m: m }); touch[a].push(edges.length - 1); touch[b].push(edges.length - 1); }
    for (var k = 1; k < n; k++) {
      var m = measure(k - 1, k); P.push(slCompose(P[k - 1], m)); add(k - 1, k, m);
      if (!s.closures) continue;
      var best = -1, near = 1;
      for (var j = 0; j + 60 <= k; j++) { var d = Math.hypot(P[j].x - P[k].x, P[j].y - P[k].y); if (d < near) { near = d; best = j; } }
      if (best >= 0) { add(best, k, measure(best, k)); closeAt.push({ a: best, b: k }); }
    }
    if (s.wrong) { add(18, 74, { x: 0, y: 0, h: 0 }); closeAt.push({ a: 18, b: 74, wrong: true }); }
    var snaps = [], cur = P.map(function (p) { return { x: p.x, y: p.y, h: p.h }; }), done = 0;
    function err(Q) { var tot = 0, worst = 0; for (var i = 0; i < n; i++) { var e = Math.hypot(Q[i].x - T[i].x, Q[i].y - T[i].y); tot += e; worst = Math.max(worst, e); } return { mean: tot / n, worst: worst }; }
    SL_SNAPS.forEach(function (target) {
      for (; done < target; done++) {
        for (var i = 1; i < n; i++) {
          var x = 0, y = 0, sn = 0, cs = 0;
          touch[i].forEach(function (e) { var E = edges[e], q = E.b === i ? slCompose(cur[E.a], E.m) : slCompose(cur[E.b], slInverse(E.m)); x += q.x; y += q.y; sn += Math.sin(q.h); cs += Math.cos(q.h); });
          var c = touch[i].length; cur[i] = { x: x / c, y: y / c, h: Math.atan2(sn, cs) };
        }
      }
      var copy = cur.map(function (p) { return { x: p.x, y: p.y, h: p.h }; }), e = err(copy);
      snaps.push({ rounds: target, poses: copy, mean: e.mean, worst: e.worst });
    });
    var out = { chain: P, snaps: snaps, closeAt: closeAt, start: err(P) };
    slCache[key] = out; return out;
  }
  function slFrame(s) {   // the first part of the run drives the lap, the rest relaxes
    var R = slRun(s), T = slPath(), n = T.length;
    if (s.t < 0.45) { var k = Math.max(1, Math.round(s.t / 0.45 * (n - 1))); return { R: R, k: k, poses: R.chain, snap: null }; }
    var u = (s.t - 0.45) / 0.55, i = Math.min(R.snaps.length - 1, Math.round(u * (R.snaps.length - 1)));
    return { R: R, k: n - 1, poses: R.snaps[i].poses, snap: R.snaps[i] };
  }
  S.slam = {
    title: "Closing the loop, and straightening the map",
    animate: true,
    aspect: 0.62,
    duration: function () { return 18000; },
    camera3d: { position: [10, -11, 20], target: [10, 5.4, 0] },
    zoom: [2, 40],
    controls: [
      { key: "bias", label: "turn error per move, on average", min: 0, max: 0.3, step: 0.05, value: 0.1, unit: "°", digits: 2 },
      { key: "closures", label: "loop closures (0 off, 1 on)", min: 0, max: 1, step: 1, value: 1 },
      { key: "wrong", label: "a false closure (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var F = slFrame(s), R = F.R, T = slPath();
      if (!F.snap) {
        var p = R.chain[F.k], c = R.closeAt.filter(function (o) { return o.b <= F.k; }).length;
        return "driving: pose <b>" + F.k + "</b> of " + (T.length - 1) + " &nbsp; believed <b>" + (100 * Math.hypot(p.x - T[F.k].x, p.y - T[F.k].y)).toFixed(0) + " cm</b> from where it is &nbsp; loop closures so far <b>" + c + "</b>";
      }
      return "relaxing: <b>" + F.snap.rounds + "</b> rounds &nbsp; poses on average <b>" + (100 * F.snap.mean).toFixed(0) + " cm</b> out, worst " + (100 * F.snap.worst).toFixed(0) + " cm &nbsp; (moves added up: " +
        (100 * R.start.mean).toFixed(0) + " cm, worst " + (100 * R.start.worst).toFixed(0) + " cm)";
    },
    draw2d: function (ctx, w, h, s, th) {
      var F = slFrame(s), T = slPath(), lw = Math.round(w * 0.78), pad = 26, u = Math.min((lw - 2 * pad) / 21, (h - 2 * pad) / 13);
      function X(x) { return pad + (x + 0.5) * u; } function Y(y) { return h - pad - (y + 0.5) * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 6; ctx.globalAlpha = 0.6;
      SL_BOXES.forEach(function (b) { ctx.strokeRect(X(b[0]), Y(b[3]), (b[2] - b[0]) * u, (b[3] - b[1]) * u); });
      ctx.globalAlpha = 1; ctx.fillStyle = th.ink;
      for (var i = 0; i <= F.k; i += 2) {
        var p = F.poses[i], r = T[i].ranges;
        for (var b = 0; b < 72; b++) { if (r[b] >= 4) continue; var a = p.h + b * 5 * Math.PI / 180; ctx.fillRect(X(p.x + r[b] * Math.cos(a)) - 1, Y(p.y + r[b] * Math.sin(a)) - 1, 2, 2); }
      }
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.beginPath();
      for (i = 0; i <= F.k; i++) { var q = F.poses[i]; if (i) ctx.lineTo(X(q.x), Y(q.y)); else ctx.moveTo(X(q.x), Y(q.y)); }
      ctx.stroke();
      F.R.closeAt.forEach(function (o) { if (o.b > F.k) return; var A = F.poses[o.a], B = F.poses[o.b]; ctx.strokeStyle = o.wrong ? "#c2412d" : "#d9622b"; ctx.lineWidth = o.wrong ? 2.5 : 1.5; ctx.beginPath(); ctx.moveTo(X(A.x), Y(A.y)); ctx.lineTo(X(B.x), Y(B.y)); ctx.stroke(); });
      var c = F.poses[F.k]; ctx.fillStyle = "#2a2f36"; ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), 10, 0, 7); ctx.fill();
      drawRoverTop(ctx, X(c.x), Y(c.y), c.h, 7, th);
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace";
      var lx = X(20.5) + 16, ly = Y(12) + 6;
      [["grey: the real", th.dim], ["walls", th.dim], ["", th.ink], ["dots: the map, each", th.ink], ["scan placed at the", th.ink], ["pose it was taken", th.ink], ["from", th.ink], ["", th.ink], ["green: the path,", th.accent], ["the graph's poses", th.accent], ["", th.ink], ["orange: loop", "#d9622b"], ["closures", "#d9622b"], [s.wrong ? "red: the false one" : "", "#c2412d"]]
        .forEach(function (l, n) { ctx.fillStyle = l[1]; ctx.fillText(l[0], lx, ly + 15 * n); });
    },
    setup3d: function (T3, scene, th) {
      var floor = new T3.Mesh(new T3.PlaneGeometry(60, 50), new T3.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.set(10, 6, -0.001); scene.add(floor);
      var conc = new T3.MeshStandardMaterial({ color: th.dark ? 0x15181c : 0x6b6f75, roughness: 0.9 });   // the real walls: a low dark kerb, so the map's posts can be seen against them
      [[10, -0.1, 20.4, 0.2], [10, 12.1, 20.4, 0.2], [-0.1, 6, 0.2, 12.4], [20.1, 6, 0.2, 12.4], [10, 2.1, 16.2, 0.2], [10, 9.9, 16.2, 0.2], [2.1, 6, 0.2, 7.6], [17.9, 6, 0.2, 7.6]].forEach(function (p) { var m = new T3.Mesh(new T3.BoxGeometry(p[2], p[3], 0.15), conc); m.position.set(p[0], p[1], 0.075); m.receiveShadow = true; scene.add(m); });
      var T = slPath(), N = 0; T.forEach(function (p) { N += p.ranges.length; });
      var dots = new T3.InstancedMesh(new T3.BoxGeometry(0.08, 0.08, 0.6), new T3.MeshStandardMaterial({ color: th.dark ? 0xe8e4da : 0xf4f1ea, roughness: 0.6 }), N); dots.castShadow = true; scene.add(dots);
      var pg = new T3.BufferGeometry(); pg.setAttribute("position", new T3.BufferAttribute(new Float32Array(T.length * 3), 3));
      var path = new T3.Line(pg, new T3.LineBasicMaterial({ color: new T3.Color(th.accent) })); scene.add(path);
      var cg = new T3.BufferGeometry(); cg.setAttribute("position", new T3.BufferAttribute(new Float32Array(40 * 6), 3));
      var links = new T3.LineSegments(cg, new T3.LineBasicMaterial({ color: 0xd9622b })); scene.add(links);
      var rover = makeRover(T3, th.accent); scene.add(rover.group);
      return { dots: dots, path: path, links: links, rover: rover, m: new T3.Matrix4() };
    },
    update3d: function (h, s) {
      var F = slFrame(s), T = slPath(), n = 0;
      for (var i = 0; i <= F.k; i += 2) {
        var p = F.poses[i], r = T[i].ranges;
        for (var b = 0; b < 72; b++) { if (r[b] >= 4) continue; var a = p.h + b * 5 * Math.PI / 180; h.m.makeTranslation(p.x + r[b] * Math.cos(a), p.y + r[b] * Math.sin(a), 0.3); h.dots.setMatrixAt(n++, h.m); }
      }
      h.dots.count = n; h.dots.instanceMatrix.needsUpdate = true;
      var pp = h.path.geometry.attributes.position; for (i = 0; i <= F.k; i++) pp.setXYZ(i, F.poses[i].x, F.poses[i].y, 0.03);
      pp.needsUpdate = true; h.path.geometry.setDrawRange(0, F.k + 1);
      var lp = h.links.geometry.attributes.position, nl = 0;
      F.R.closeAt.forEach(function (o) { if (o.b > F.k || nl >= 40) return; var A = F.poses[o.a], B = F.poses[o.b]; lp.setXYZ(2 * nl, A.x, A.y, 0.05); lp.setXYZ(2 * nl + 1, B.x, B.y, 0.05); nl++; });
      lp.needsUpdate = true; h.links.geometry.setDrawRange(0, 2 * nl);
      var c = F.poses[F.k]; h.rover.group.position.set(c.x, c.y, 0); h.rover.group.rotation.z = c.h;
    }
  };

  // ---- Part 12: the office every path planning lesson plans across (25 cm cells, printed top row first) ----
  var OFFICE = [
    "########################################",
    "#............#............#............#",
    "#............#.........................#",
    "#............#.........................#",
    "#............#.........................#",
    "#............#............#............#",
    "#............#.#########..#............#",
    "#............#............#............#",
    "#............#............#............#",
    "#####...##########....#########..#######",
    "#......................................#",
    "#.....................##...............#",
    "#.....................##...............#",
    "#......................................#",
    "########....################...#########",
    "#...................#..................#",
    "#...................#..................#",
    "#...................#....#########.....#",
    "#...................#....#########.....#",
    "#...................#....#########.....#",
    "#...................#..................#",
    "#...................#..................#",
    "#...................#..................#",
    "########################################"
  ], OF_CELL = 0.25, OF_COLS = 40, OF_ROWS = 24, OF_START = [4, 4], OF_GOAL = [34, 18];
  function ofGrid(closeD) {   // a fresh copy, bottom row first: g[row][col] is '#' or '.'
    var g = []; for (var r = OF_ROWS - 1; r >= 0; r--) g.push(OFFICE[r].split(""));
    if (closeD) for (var c = 8; c <= 11; c++) g[9][c] = "#";
    return g;
  }
  function ofFree(g, c, r) { return c >= 0 && c < OF_COLS && r >= 0 && r < OF_ROWS && g[r][c] === "."; }
  function ofNeighbours(g, c, r, diag) {   // lesson 12.1's neighbours: [col, row, cost], no cutting corners
    var out = [];
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue; var d = dr && dc; if (d && !diag) continue;
      if (!ofFree(g, c + dc, r + dr)) continue;
      if (d && (!ofFree(g, c + dc, r) || !ofFree(g, c, r + dr))) continue;
      out.push([c + dc, r + dr, OF_CELL * (d ? Math.SQRT2 : 1)]);
    }
    return out;
  }
  function ofDraw(ctx, w, h, th, g, lw) {   // the plan: walls filled, a faint cell grid; returns cell-to-pixel functions
    var pad = 22, u = Math.min((lw - 2 * pad) / OF_COLS, (h - 2 * pad) / OF_ROWS), ox = pad, oy = (h + OF_ROWS * u) / 2;
    function X(c) { return ox + c * u; } function Y(r) { return oy - r * u; }
    ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.globalAlpha = 0.5;
    for (var c = 0; c <= OF_COLS; c++) { ctx.beginPath(); ctx.moveTo(X(c), Y(0)); ctx.lineTo(X(c), Y(OF_ROWS)); ctx.stroke(); }
    for (var r = 0; r <= OF_ROWS; r++) { ctx.beginPath(); ctx.moveTo(X(0), Y(r)); ctx.lineTo(X(OF_COLS), Y(r)); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.fillStyle = th.dark ? "#8a919b" : "#5b616a";
    for (r = 0; r < OF_ROWS; r++) for (c = 0; c < OF_COLS; c++) if (g[r][c] === "#") ctx.fillRect(X(c), Y(r + 1), u + 0.5, u + 0.5);
    return { X: X, Y: Y, u: u, cx: function (c) { return X(c + 0.5); }, cy: function (r) { return Y(r + 0.5); } };
  }
  function ofFlag(ctx, x, y, u, col) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + 0.4 * u); ctx.lineTo(x, y - 0.9 * u); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - 0.9 * u); ctx.lineTo(x + 0.7 * u, y - 0.65 * u); ctx.lineTo(x, y - 0.4 * u); ctx.fill(); }
  function ofBuild3d(T, scene, th, g) {   // floor, walls one block per occupied cell, and a flag at the goal
    var floor = new T.Mesh(new T.PlaneGeometry(40, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
    floor.receiveShadow = true; floor.position.set(5, 3, -0.001); scene.add(floor);
    var n = 0, r, c; for (r = 0; r < OF_ROWS; r++) for (c = 0; c < OF_COLS; c++) if (g[r][c] === "#") n++;
    var walls = new T.InstancedMesh(new T.BoxGeometry(OF_CELL, OF_CELL, 0.5), new T.MeshStandardMaterial({ color: th.dark ? 0x5b616a : 0xd6d1c7, roughness: 0.85 }), n), m = new T.Matrix4(), k = 0;
    for (r = 0; r < OF_ROWS; r++) for (c = 0; c < OF_COLS; c++) if (g[r][c] === "#") { m.makeTranslation((c + 0.5) * OF_CELL, (r + 0.5) * OF_CELL, 0.25); walls.setMatrixAt(k++, m); }
    walls.castShadow = walls.receiveShadow = true; walls.frustumCulled = false; scene.add(walls);
    var pole = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.8, 8), new T.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.6, roughness: 0.4 }));
    pole.rotation.x = Math.PI / 2; pole.position.set((OF_GOAL[0] + 0.5) * OF_CELL, (OF_GOAL[1] + 0.5) * OF_CELL, 0.4); pole.castShadow = true; scene.add(pole);
    var flag = new T.Mesh(new T.PlaneGeometry(0.22, 0.14), new T.MeshStandardMaterial({ color: 0xd9622b, side: T.DoubleSide }));
    flag.rotation.x = Math.PI / 2; flag.position.set((OF_GOAL[0] + 0.5) * OF_CELL + 0.11, (OF_GOAL[1] + 0.5) * OF_CELL, 0.72); scene.add(flag);
    return { walls: walls };
  }

  // ---- lesson 12.1: the office as a graph, and a flood fill from the robot ----
  var GR_PROBES = [[4, 4], [34, 18], [21, 12], [31, 14]], grCache = {};
  function grRun(s) {
    var key = s.door; if (grCache[key]) return grCache[key];
    var g = ofGrid(s.door), order = [], seen = {}, stack = [OF_START];
    seen[OF_START[0] + "," + OF_START[1]] = true; order.push(OF_START);
    while (stack.length) {
      var c = stack.pop();
      ofNeighbours(g, c[0], c[1], false).forEach(function (n) { var k = n[0] + "," + n[1]; if (seen[k]) return; seen[k] = true; order.push([n[0], n[1]]); stack.push([n[0], n[1]]); });
    }
    grCache[key] = { g: g, order: order, reached: !!seen[OF_GOAL[0] + "," + OF_GOAL[1]] }; return grCache[key];
  }
  S.grid = {
    title: "The office as a graph, and everywhere the robot can reach",
    animate: true,
    aspect: 0.6,
    duration: function () { return 9000; },
    camera3d: { position: [5, -3.4, 9.2], target: [5, 2.8, 0] },
    controls: [
      { key: "connect", label: "neighbours per cell", min: 4, max: 8, step: 4, value: 8 },
      { key: "door", label: "room D's door (0 open, 1 closed)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var R = grRun(s), n = Math.max(1, Math.round(s.t * R.order.length)), edges = 0, g = R.g;
      for (var r = 0; r < OF_ROWS; r++) for (var c = 0; c < OF_COLS; c++) if (g[r][c] === ".") edges += ofNeighbours(g, c, r, s.connect === 8).length;
      return "flood fill: <b>" + n + "</b> of " + R.order.length + " reachable cells marked &nbsp; goal reachable: <b>" + (R.reached ? "yes" : "no") + "</b> &nbsp; the graph: free cells as nodes, <b>" + edges / 2 + "</b> edges (" + s.connect + "-connected)";
    },
    draw2d: function (ctx, w, h, s, th) {
      var R = grRun(s), lw = Math.round(w * 0.8), D = ofDraw(ctx, w, h, th, R.g, lw), n = Math.max(1, Math.round(s.t * R.order.length));
      ctx.fillStyle = th.accent; ctx.globalAlpha = 0.35;
      for (var i = 0; i < n; i++) { var q = R.order[i]; ctx.fillRect(D.X(q[0]) + 1, D.Y(q[1] + 1) + 1, D.u - 2, D.u - 2); }
      ctx.globalAlpha = 1;
      GR_PROBES.forEach(function (p) {
        ofNeighbours(R.g, p[0], p[1], s.connect === 8).forEach(function (q) { ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(D.cx(p[0]), D.cy(p[1])); ctx.lineTo(D.cx(q[0]), D.cy(q[1])); ctx.stroke(); ctx.fillStyle = "#d9622b"; ctx.beginPath(); ctx.arc(D.cx(q[0]), D.cy(q[1]), 2.5, 0, 7); ctx.fill(); });
        ctx.fillStyle = th.ink; ctx.beginPath(); ctx.arc(D.cx(p[0]), D.cy(p[1]), 3.5, 0, 7); ctx.fill();
      });
      ctx.fillStyle = "#2a2f36"; ctx.beginPath(); ctx.arc(D.cx(OF_START[0]), D.cy(OF_START[1]), 0.8 * D.u, 0, 7); ctx.fill();
      drawRoverTop(ctx, D.cx(OF_START[0]), D.cy(OF_START[1]), 0, 0.5 * D.u, th);
      ofFlag(ctx, D.cx(OF_GOAL[0]), D.cy(OF_GOAL[1]), D.u, "#d9622b");
      ctx.fillStyle = th.dim; ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
      [["A", 6.5, 19.5], ["B", 19.5, 19.5], ["C", 32.5, 19.5], ["D", 10, 4.5], ["E", 29.5, 7], ["corridor", 10, 11.5]].forEach(function (l) { ctx.fillText(l[0], D.X(l[1]), D.Y(l[2])); });
      ctx.textAlign = "left"; var lx = D.X(OF_COLS) + 14, ly = D.Y(OF_ROWS) + 10;
      [["green: cells the", th.accent], ["flood fill has", th.accent], ["reached", th.accent], ["", th.ink], ["orange: the", "#d9622b"], ["neighbours of four", "#d9622b"], ["cells (dots): the", "#d9622b"], ["robot's, the goal's,", "#d9622b"], ["beside the pillar,", "#d9622b"], ["in C's narrow door", "#d9622b"]]
        .forEach(function (l, k) { ctx.fillStyle = l[1]; ctx.fillText(l[0], lx, ly + 15 * k); });
    },
    setup3d: function (T, scene, th) {
      var g = ofGrid(false); ofBuild3d(T, scene, th, g);
      var door = new T.Mesh(new T.BoxGeometry(1.0, 0.06, 0.5), new T.MeshStandardMaterial({ color: th.dark ? 0x7a5f45 : 0x9c7b56, roughness: 0.7 })); door.position.set(2.5, 2.375, 0.25); door.castShadow = true; scene.add(door);
      var tiles = new T.InstancedMesh(new T.BoxGeometry(OF_CELL * 0.92, OF_CELL * 0.92, 0.01), new T.MeshStandardMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.55 }), OF_COLS * OF_ROWS); tiles.frustumCulled = false; scene.add(tiles);
      var lg = new T.BufferGeometry(); lg.setAttribute("position", new T.BufferAttribute(new Float32Array(64 * 6), 3));
      var links = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xd9622b })); scene.add(links);
      var rover = makeRover(T, th.accent); rover.group.scale.setScalar(0.45); rover.group.position.set((OF_START[0] + 0.5) * OF_CELL, (OF_START[1] + 0.5) * OF_CELL, 0); scene.add(rover.group);
      return { door: door, tiles: tiles, links: links, m: new T.Matrix4() };
    },
    update3d: function (h, s) {
      var R = grRun(s), n = Math.max(1, Math.round(s.t * R.order.length));
      h.door.visible = !!s.door;
      for (var i = 0; i < n; i++) { var q = R.order[i]; h.m.makeTranslation((q[0] + 0.5) * OF_CELL, (q[1] + 0.5) * OF_CELL, 0.006); h.tiles.setMatrixAt(i, h.m); }
      h.tiles.count = n; h.tiles.instanceMatrix.needsUpdate = true;
      var p = h.links.geometry.attributes.position, k = 0;
      GR_PROBES.forEach(function (c) { ofNeighbours(R.g, c[0], c[1], s.connect === 8).forEach(function (q) { p.setXYZ(2 * k, (c[0] + 0.5) * OF_CELL, (c[1] + 0.5) * OF_CELL, 0.03); p.setXYZ(2 * k + 1, (q[0] + 0.5) * OF_CELL, (q[1] + 0.5) * OF_CELL, 0.03); k++; }); });
      p.needsUpdate = true; h.links.geometry.setDrawRange(0, 2 * k);
    }
  };

  // ---- lessons 12.2 and 12.3: searching the office (the same searches as the C++, the same tie-breaking) ----
  function ofSearch(g, start, goal, mode, weight) {   // mode "bfs", "dijkstra" or "astar"; returns the expansion order and the path
    var N = OF_COLS * OF_ROWS, best = new Float64Array(N).fill(1e18), from = new Int32Array(N).fill(-1), seenAt = new Int32Array(N).fill(-1), doneAt = new Int32Array(N).fill(-1);
    var id = function (c, r) { return r * OF_COLS + c; }, s0 = id(start[0], start[1]), gl = id(goal[0], goal[1]), order = [];
    function h(i) { if (mode !== "astar") return 0; var dx = Math.abs(i % OF_COLS - goal[0]), dy = Math.abs(Math.floor(i / OF_COLS) - goal[1]); return weight * OF_CELL * (Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)); }
    var heap = [];   // a binary heap of [key, id], smallest key first, then smallest id, as std::priority_queue with std::greater does
    function less(a, b) { return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]); }
    function push(e) { heap.push(e); var i = heap.length - 1; while (i) { var p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; var t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; } }
    function pop() { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; var i = 0; for (;;) { var l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && less(heap[l], heap[m])) m = l; if (r < heap.length && less(heap[r], heap[m])) m = r; if (m === i) break; var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m; } } return top; }
    var queue = [s0], qi = 0; best[s0] = 0; seenAt[s0] = 0; if (mode !== "bfs") push([h(s0), s0, 0]);
    for (;;) {
      var cur;
      if (mode === "bfs") { if (qi >= queue.length) break; cur = queue[qi++]; }
      else { if (!heap.length) break; var e = pop(); cur = e[1]; if (doneAt[cur] >= 0) continue; }   // already finished: an old entry, as in the C++
      doneAt[cur] = order.length; order.push(cur);
      if (cur === gl) break;
      ofNeighbours(g, cur % OF_COLS, Math.floor(cur / OF_COLS), true).forEach(function (n) {
        var nx = id(n[0], n[1]);
        if (mode === "bfs") { if (seenAt[nx] >= 0) return; seenAt[nx] = order.length; from[nx] = cur; best[nx] = best[cur] + n[2]; queue.push(nx); return; }
        var d = best[cur] + n[2];
        if (d < best[nx]) { best[nx] = d; from[nx] = cur; if (seenAt[nx] < 0) seenAt[nx] = order.length; push([d + h(nx), nx, d]); }
      });
    }
    function pathTo(c) { var p = []; for (; c !== -1; c = from[c]) { p.push(c); if (c === s0) break; } return p.reverse(); }
    var path = pathTo(gl), len = 0;
    for (var i = 1; i < path.length; i++) { var a = path[i - 1], b = path[i]; len += OF_CELL * Math.hypot(a % OF_COLS - b % OF_COLS, Math.floor(a / OF_COLS) - Math.floor(b / OF_COLS)); }
    return { order: order, seenAt: seenAt, doneAt: doneAt, best: best, path: path, length: len, pathTo: pathTo };
  }
  var DJ_GOALS = [[34, 18], [7, 21]], djCache = {};
  function djRun(s) {
    var key = s.method + "/" + s.goal; if (djCache[key]) return djCache[key];
    var g = ofGrid(false), r = ofSearch(g, OF_START, DJ_GOALS[s.goal], s.method ? "dijkstra" : "bfs", 0); r.g = g;
    var far = 0; r.order.forEach(function (c) { far = Math.max(far, r.best[c]); }); r.far = far;
    djCache[key] = r; return r;
  }
  function ofHeat(f, th) {   // near the start pale, far away deep: the ripple
    var a = th.dark ? [70, 160, 140] : [150, 215, 200], b = th.dark ? [40, 70, 130] : [70, 110, 190];
    return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * f) + "," + Math.round(a[1] + (b[1] - a[1]) * f) + "," + Math.round(a[2] + (b[2] - a[2]) * f) + ")";
  }
  function ofSearchDraw(ctx, w, h, th, R, k, goal, lw, legend) {   // shared by 12.2 and 12.3: searched cells, frontier, path
    var D = ofDraw(ctx, w, h, th, R.g, lw), done = k >= R.order.length;
    for (var i = 0; i < Math.min(k, R.order.length); i++) { var c = R.order[i]; ctx.fillStyle = ofHeat(R.best[c] / Math.max(1e-9, R.far), th); ctx.fillRect(D.X(c % OF_COLS) + 1, D.Y(Math.floor(c / OF_COLS) + 1) + 1, D.u - 2, D.u - 2); }
    ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5;
    for (var c2 = 0; c2 < R.seenAt.length; c2++) if (R.seenAt[c2] >= 0 && R.seenAt[c2] <= k && (R.doneAt[c2] < 0 || R.doneAt[c2] >= k)) ctx.strokeRect(D.X(c2 % OF_COLS) + 2, D.Y(Math.floor(c2 / OF_COLS) + 1) + 2, D.u - 4, D.u - 4);
    var p = done ? R.path : R.pathTo(R.order[Math.max(0, k - 1)]);
    ctx.strokeStyle = "#d9622b"; ctx.lineWidth = done ? 3.5 : 2; ctx.beginPath();
    p.forEach(function (c, j) { var x = D.cx(c % OF_COLS), y = D.cy(Math.floor(c / OF_COLS)); if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
    ctx.fillStyle = "#2a2f36"; ctx.beginPath(); ctx.arc(D.cx(OF_START[0]), D.cy(OF_START[1]), 0.8 * D.u, 0, 7); ctx.fill();
    drawRoverTop(ctx, D.cx(OF_START[0]), D.cy(OF_START[1]), 0, 0.5 * D.u, th);
    ofFlag(ctx, D.cx(goal[0]), D.cy(goal[1]), D.u, "#d9622b");
    ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace"; var lx = D.X(OF_COLS) + 14, ly = D.Y(OF_ROWS) + 10;
    legend.forEach(function (l, j) { ctx.fillStyle = l[1] === "ink" ? th.ink : l[1] === "accent" ? th.accent : l[1]; ctx.fillText(l[0], lx, ly + 15 * j); });
    return D;
  }
  function ofSearch3dSetup(T, scene, th) {
    ofBuild3d(T, scene, th, ofGrid(false));
    var tiles = new T.InstancedMesh(new T.BoxGeometry(OF_CELL * 0.94, OF_CELL * 0.94, 1), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), OF_COLS * OF_ROWS);
    tiles.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * OF_COLS * OF_ROWS), 3); tiles.frustumCulled = false; scene.add(tiles);
    var path = new T.InstancedMesh(new T.BoxGeometry(OF_CELL * 0.6, OF_CELL * 0.6, 0.14), new T.MeshStandardMaterial({ color: 0xc94f1c, roughness: 0.6, emissive: 0x8a3210 }), 400);
    path.frustumCulled = false; path.castShadow = true; scene.add(path);
    var rover = makeRover(T, th.accent); rover.group.scale.setScalar(0.45); scene.add(rover.group);
    return { tiles: tiles, path: path, rover: rover, m: new T.Matrix4(), c: new T.Color(), th: th };
  }
  function ofSearch3dUpdate(h, R, k) {   // searched cells as tiles, taller the further from the start; the path so far; the rover at the start
    var n = 0, done = k >= R.order.length, i;
    for (i = 0; i < Math.min(k, R.order.length); i++) {
      var c = R.order[i], f = R.best[c] / Math.max(1e-9, R.far), ht = 0.01 + 0.06 * f;
      h.m.makeScale(1, 1, ht); h.m.setPosition((c % OF_COLS + 0.5) * OF_CELL, (Math.floor(c / OF_COLS) + 0.5) * OF_CELL, ht / 2);
      h.tiles.setMatrixAt(n, h.m); h.c.setHSL((165 + 65 * f) / 360, 0.6, 0.52 - 0.2 * f); h.tiles.setColorAt(n, h.c); n++;
    }
    h.tiles.count = n; h.tiles.instanceMatrix.needsUpdate = true; if (h.tiles.instanceColor) h.tiles.instanceColor.needsUpdate = true;
    var p = done ? R.path : R.pathTo(R.order[Math.max(0, k - 1)]);
    p.forEach(function (c, j) { h.m.makeTranslation((c % OF_COLS + 0.5) * OF_CELL, (Math.floor(c / OF_COLS) + 0.5) * OF_CELL, 0.1); h.path.setMatrixAt(j, h.m); });
    h.path.count = p.length; h.path.instanceMatrix.needsUpdate = true;
    h.rover.group.position.set((OF_START[0] + 0.5) * OF_CELL, (OF_START[1] + 0.5) * OF_CELL, 0);
  }
  S.dijkstra = {
    title: "Searching outwards: in rings, then nearest first",
    animate: true,
    aspect: 0.6,
    duration: function (s) { return 12000; },
    camera3d: { position: [5, -3.4, 9.2], target: [5, 2.8, 0] },
    controls: [
      { key: "method", label: "search (0 breadth-first, 1 Dijkstra)", min: 0, max: 1, step: 1, value: 1 },
      { key: "goal", label: "goal (0 room C, 1 room A's corner)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var R = djRun(s), k = Math.round(s.t * R.order.length), done = k >= R.order.length;
      return (s.method ? "Dijkstra" : "breadth-first") + " &nbsp; expanded <b>" + Math.min(k, R.order.length) + "</b>" + (done ? " (found the goal)" : "") +
        (done ? " &nbsp; path <b>" + (R.path.length - 1) + "</b> steps, <b>" + R.length.toFixed(2) + " m</b>" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var R = djRun(s), k = Math.round(s.t * R.order.length);
      ofSearchDraw(ctx, w, h, th, R, k, DJ_GOALS[s.goal], Math.round(w * 0.8), [["cells expanded,", "ink"], ["shaded by distance", "ink"], ["from the start", "ink"], ["", "ink"], ["outlined: the", "ink"], ["frontier, found but", "ink"], ["not yet expanded", "ink"], ["", "ink"], ["orange: the way to", "#d9622b"], ["the cell just", "#d9622b"], ["expanded; at the", "#d9622b"], ["end, the path", "#d9622b"]]);
    },
    setup3d: function (T, scene, th) { return ofSearch3dSetup(T, scene, th); },
    update3d: function (h, s) { var R = djRun(s); ofSearch3dUpdate(h, R, Math.round(s.t * R.order.length)); }
  };

  var asCache = {};
  function asRun(s) {   // A* from the robot, with the octile guess times the weight; weight 0 is Dijkstra
    var key = s.weight + "/" + s.goal; if (asCache[key]) return asCache[key];
    var g = ofGrid(false), r = ofSearch(g, OF_START, DJ_GOALS[s.goal], "astar", s.weight); r.g = g;
    var far = 0; r.order.forEach(function (c) { far = Math.max(far, r.best[c]); }); r.far = far;
    var goal = DJ_GOALS[s.goal], dx = Math.abs(goal[0] - OF_START[0]), dy = Math.abs(goal[1] - OF_START[1]);
    r.guess = OF_CELL * (Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy));
    r.dijkstra = s.weight === 0 ? r.order.length : asRun({ weight: 0, goal: s.goal }).order.length;
    asCache[key] = r; return r;
  }
  S.astar = {
    title: "A*: searching towards the goal",
    animate: true,
    aspect: 0.6,
    duration: function (s) { return Math.max(3000, 20 * asRun(s).order.length); },
    camera3d: { position: [5, -3.4, 9.2], target: [5, 2.8, 0] },
    controls: [
      { key: "weight", label: "weight on the guess (0 is Dijkstra, 1 is A*)", min: 0, max: 5, step: 0.5, value: 1, digits: 1 },
      { key: "goal", label: "goal (0 room C, 1 room A's corner)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var R = asRun(s), k = Math.round(s.t * R.order.length), done = k >= R.order.length;
      return "weight <b>" + s.weight.toFixed(1) + "</b> &nbsp; expanded <b>" + Math.min(k, R.order.length) + "</b>" + (done ? " (Dijkstra: " + R.dijkstra + ")" : "") +
        (done ? " &nbsp; path <b>" + R.length.toFixed(2) + " m</b>" : "") + " &nbsp; straight-line guess " + R.guess.toFixed(2) + " m";
    },
    draw2d: function (ctx, w, h, s, th) {
      var R = asRun(s), k = Math.round(s.t * R.order.length);
      ofSearchDraw(ctx, w, h, th, R, k, DJ_GOALS[s.goal], Math.round(w * 0.8), [["cells expanded,", "ink"], ["shaded by distance", "ink"], ["from the start", "ink"], ["", "ink"], ["outlined: the", "ink"], ["frontier, found but", "ink"], ["not yet expanded", "ink"], ["", "ink"], ["orange: the way to", "#d9622b"], ["the cell just", "#d9622b"], ["expanded; at the", "#d9622b"], ["end, the path", "#d9622b"]]);
    },
    setup3d: function (T, scene, th) { return ofSearch3dSetup(T, scene, th); },
    update3d: function (h, s) { var R = asRun(s); ofSearch3dUpdate(h, R, Math.round(s.t * R.order.length)); }
  };

  // ---- lesson 12.4: the office at 5 cm, its distance to the walls, a costmap, and A* on cost (the C++'s steps, in the same order) ----
  var CM_K = 5, CM_CELL = OF_CELL / CM_K, CM_COLS = OF_COLS * CM_K, CM_ROWS = OF_ROWS * CM_K, CM_N = CM_COLS * CM_ROWS;
  var CM_START = [Math.floor(1.0 / CM_CELL), Math.floor(1.0 / CM_CELL)], CM_GOAL = [Math.floor(8.5 / CM_CELL), Math.floor(4.5 / CM_CELL)];
  var cmFreeArr = (function () { var f = new Uint8Array(CM_N); for (var r = 0; r < CM_ROWS; r++) for (var c = 0; c < CM_COLS; c++) f[r * CM_COLS + c] = OFFICE[OF_ROWS - 1 - Math.floor(r / CM_K)][Math.floor(c / CM_K)] === "." ? 1 : 0; return f; })();
  function cmFree(c, r) { return c >= 0 && c < CM_COLS && r >= 0 && r < CM_ROWS && cmFreeArr[r * CM_COLS + c] === 1; }
  function cmNeighbours(id, out) {   // lesson 12.1's rules: 8 neighbours, no cutting corners; fills out with [id, cost]
    var c = id % CM_COLS, r = (id - c) / CM_COLS; out.length = 0;
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue; if (!cmFree(c + dc, r + dr)) continue; var d = dr && dc;
      if (d && (!cmFree(c + dc, r) || !cmFree(c, r + dr))) continue;
      out.push([(r + dr) * CM_COLS + c + dc, CM_CELL * (d ? Math.SQRT2 : 1)]);
    }
    return out;
  }
  function cmHeap() {   // smallest [key, id] first, as std::priority_queue with std::greater
    var a = [];
    function less(x, y) { return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]); }
    return {
      size: function () { return a.length; },
      push: function (e) { a.push(e); var i = a.length - 1; while (i) { var p = (i - 1) >> 1; if (!less(a[i], a[p])) break; var t = a[i]; a[i] = a[p]; a[p] = t; i = p; } },
      pop: function () { var top = a[0], last = a.pop(); if (a.length) { a[0] = last; var i = 0; for (;;) { var l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && less(a[l], a[m])) m = l; if (r < a.length && less(a[r], a[m])) m = r; if (m === i) break; var t = a[i]; a[i] = a[m]; a[m] = t; i = m; } } return top; }
    };
  }
  var cmDist = null;
  function cmWallDistance(maxD) {   // every wall cell starts at 0; each cell keeps the wall it came from and the straight line to it
    var d = new Float64Array(CM_N).fill(maxD), src = new Int32Array(CM_N).fill(-1), h = cmHeap(), nb = [];
    for (var id = 0; id < CM_N; id++) if (!cmFreeArr[id]) { d[id] = 0; src[id] = id; h.push([0, id]); }
    while (h.size()) {
      var e = h.pop(), cur = e[1]; if (e[0] > d[cur]) continue;
      var w = src[cur], wc = w % CM_COLS, wr = (w - wc) / CM_COLS;
      cmNeighbours(cur, nb).forEach(function (n) {
        var nc = n[0] % CM_COLS, nr = (n[0] - nc) / CM_COLS, dc = nc - wc, dr = nr - wr, t = CM_CELL * Math.sqrt(dc * dc + dr * dr);
        if (t < d[n[0]]) { d[n[0]] = t; src[n[0]] = w; h.push([t, n[0]]); }
      });
    }
    return d;
  }
  var cmCostCache = {}, cmPathCache = {};
  function cmCosts(radius) {   // 254 wall, 253 no room for the robot's centre, then 252 e^(-5 (d - radius)) out to 1 m
    if (cmCostCache[radius]) return cmCostCache[radius];
    if (!cmDist) cmDist = cmWallDistance(1.0);
    var cost = new Uint8Array(CM_N);
    for (var id = 0; id < CM_N; id++) { var d = cmDist[id]; cost[id] = d === 0 ? 254 : d <= radius ? 253 : d < 1.0 ? Math.floor(252 * Math.exp(-5.0 * (d - radius))) : 0; }
    return (cmCostCache[radius] = cost);
  }
  function cmOctile(a, gc, gr) { var ac = a % CM_COLS, dx = Math.abs(ac - gc), dy = Math.abs((a - ac) / CM_COLS - gr); return CM_CELL * (Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)); }
  function cmRun(s) {
    var radius = Math.round(s.radius * 100) / 100, pen = Math.round(s.penalty * 10) / 10, key = radius + "/" + pen;
    if (cmPathCache[key]) return cmPathCache[key];
    var cost = cmCosts(radius), st = CM_START[1] * CM_COLS + CM_START[0], gl = CM_GOAL[1] * CM_COLS + CM_GOAL[0];
    var best = new Float64Array(CM_N).fill(1e18), from = new Int32Array(CM_N).fill(-1), fin = new Uint8Array(CM_N), h = cmHeap(), nb = [], expanded = 0, path = [];
    if (cost[st] < 253 && cost[gl] < 253) {
      best[st] = 0; h.push([cmOctile(st, CM_GOAL[0], CM_GOAL[1]), st]);
      while (h.size()) {
        var cur = h.pop()[1]; if (fin[cur]) continue; fin[cur] = 1; expanded++;
        if (cur === gl) break;
        cmNeighbours(cur, nb).forEach(function (n) {
          if (cost[n[0]] >= 253) return;
          var t = best[cur] + n[1] * (1 + pen * cost[n[0]] / 252.0);
          if (t < best[n[0]]) { best[n[0]] = t; from[n[0]] = cur; h.push([t + cmOctile(n[0], CM_GOAL[0], CM_GOAL[1]), n[0]]); }
        });
      }
      if (from[gl] !== -1) { for (var c = gl; c !== st; c = from[c]) path.push(c); path.push(st); path.reverse(); }
    }
    var len = 0, close = 1e9, total = 0, xs = [], ys = [], along = [0];
    path.forEach(function (id, i) {
      var pc = id % CM_COLS, pr = (id - pc) / CM_COLS; xs.push((pc + 0.5) * CM_CELL); ys.push((pr + 0.5) * CM_CELL); close = Math.min(close, cmDist[id]); total += cmDist[id];
      if (i) { var qc = path[i - 1] % CM_COLS, qr = (path[i - 1] - qc) / CM_COLS; len += CM_CELL * Math.hypot(pc - qc, pr - qr); along.push(len); }
    });
    return (cmPathCache[key] = { cost: cost, radius: radius, pen: pen, path: path, expanded: expanded, length: len, closest: close, mean: path.length ? total / path.length : 0, xs: xs, ys: ys, along: along });
  }
  function cmPose(R, t) {   // where the robot is a fraction t of the way along the path, and which way it faces
    if (!R.path.length) return { x: (CM_START[0] + 0.5) * CM_CELL, y: (CM_START[1] + 0.5) * CM_CELL, head: 0 };
    var want = t * R.length, i = 1; while (i < R.along.length - 1 && R.along[i] < want) i++;
    var j = Math.max(1, i), a = R.along[j - 1], b = R.along[j], f = b > a ? Math.min(1, Math.max(0, (want - a) / (b - a))) : 0;
    var k0 = Math.max(0, j - 4), k1 = Math.min(R.xs.length - 1, j + 3);
    return { x: R.xs[j - 1] + f * (R.xs[j] - R.xs[j - 1]), y: R.ys[j - 1] + f * (R.ys[j] - R.ys[j - 1]), head: Math.atan2(R.ys[k1] - R.ys[k0], R.xs[k1] - R.xs[k0]) };
  }
  function cmColour(c, th) {   // [r, g, b]: walls grey, no room red, then blue the costlier, floor plain
    if (c === 254) return th.dark ? [138, 145, 155] : [91, 97, 106];
    if (c === 253) return th.dark ? [150, 70, 70] : [214, 120, 112];
    var f = c / 252, lo = th.dark ? [32, 36, 41] : [236, 233, 226], hi = th.dark ? [70, 110, 190] : [92, 128, 205];
    return [Math.round(lo[0] + (hi[0] - lo[0]) * f), Math.round(lo[1] + (hi[1] - lo[1]) * f), Math.round(lo[2] + (hi[2] - lo[2]) * f)];
  }
  function cmImage(cost, th) {   // the costmap as pixels, top row first
    var cv = document.createElement("canvas"); cv.width = CM_COLS; cv.height = CM_ROWS;
    var cx = cv.getContext("2d"), img = cx.createImageData(CM_COLS, CM_ROWS);
    for (var r = 0; r < CM_ROWS; r++) for (var c = 0; c < CM_COLS; c++) { var col = cmColour(cost[r * CM_COLS + c], th), o = 4 * ((CM_ROWS - 1 - r) * CM_COLS + c); img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255; }
    cx.putImageData(img, 0, 0); return cv;
  }
  S.costmap = {
    title: "A costmap: room for the robot, and a price for passing close",
    animate: true,
    aspect: 0.6,
    duration: function () { return 8000; },
    camera3d: { position: [5, -3.4, 9.2], target: [5, 2.8, 0] },
    controls: [
      { key: "radius", label: "robot radius", min: 0.05, max: 0.35, step: 0.05, value: 0.2, digits: 2, unit: "m" },
      { key: "penalty", label: "cost penalty (0: only walls matter)", min: 0, max: 10, step: 0.5, value: 2, digits: 1 }
    ],
    readout: function (s) {
      var R = cmRun(s);
      if (!R.path.length) return "no way for a robot " + R.radius.toFixed(2) + " m in radius &nbsp; " + R.expanded + " cells expanded";
      return "path <b>" + R.length.toFixed(2) + " m</b> &nbsp; from the walls: <b>" + R.mean.toFixed(2) + " m</b> on average, <b>" + R.closest.toFixed(2) + " m</b> at the nearest &nbsp; " + R.expanded + " cells expanded";
    },
    draw2d: function (ctx, w, h, s, th) {
      var R = cmRun(s), lw = Math.round(w * 0.8), D = ofDraw(ctx, w, h, th, ofGrid(false), lw), f = D.u / OF_CELL;
      var img = cmImage(R.cost, th); ctx.imageSmoothingEnabled = false; ctx.drawImage(img, D.X(0), D.Y(OF_ROWS), OF_COLS * D.u, OF_ROWS * D.u); ctx.imageSmoothingEnabled = true;
      function px(x) { return D.X(0) + x * f; } function py(y) { return D.Y(0) - y * f; }
      if (R.path.length) { ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 2.5; ctx.beginPath(); R.xs.forEach(function (x, i) { if (i) ctx.lineTo(px(x), py(R.ys[i])); else ctx.moveTo(px(x), py(R.ys[i])); }); ctx.stroke(); }
      var p = cmPose(R, s.t);
      ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px(p.x), py(p.y), R.radius * f, 0, 7); ctx.stroke();
      drawRoverTop(ctx, px(p.x), py(p.y), p.head, Math.max(3, 0.75 * R.radius * f), th);
      ofFlag(ctx, D.cx(OF_GOAL[0]), D.cy(OF_GOAL[1]), D.u, "#d9622b");
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace"; var lx = D.X(OF_COLS) + 14, ly = D.Y(OF_ROWS) + 10;
      [["5 cm cells", th.ink], ["", th.ink], ["red: no room for", "#c0605a"], ["the robot's centre", "#c0605a"], ["", th.ink], ["blue: the cost of", th.dark ? "#7fa0e0" : "#4a6fc0"], ["passing close:", th.dark ? "#7fa0e0" : "#4a6fc0"], ["the bluer, the", th.dark ? "#7fa0e0" : "#4a6fc0"], ["dearer", th.dark ? "#7fa0e0" : "#4a6fc0"], ["", th.ink], ["orange: the path", "#d9622b"], ["", th.ink], ["circle: the robot", th.ink], ["drawn to size", th.ink]]
        .forEach(function (l, k) { ctx.fillStyle = l[1]; ctx.fillText(l[0], lx, ly + 15 * k); });
    },
    setup3d: function (T, scene, th) {
      ofBuild3d(T, scene, th, ofGrid(false));
      var data = new Uint8Array(4 * CM_N), tex = new T.DataTexture(data, CM_COLS, CM_ROWS, T.RGBAFormat);
      tex.magFilter = T.NearestFilter; tex.minFilter = T.NearestFilter; if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
      var floor = new T.Mesh(new T.PlaneGeometry(OF_COLS * OF_CELL, OF_ROWS * OF_CELL), new T.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
      floor.position.set(OF_COLS * OF_CELL / 2, OF_ROWS * OF_CELL / 2, 0.002); floor.receiveShadow = true; scene.add(floor);
      var path = new T.InstancedMesh(new T.BoxGeometry(0.05, 0.05, 0.03), new T.MeshStandardMaterial({ color: 0xc94f1c, roughness: 0.6, emissive: 0x8a3210 }), 1200);
      path.frustumCulled = false; scene.add(path);
      var ring = new T.Mesh(new T.RingGeometry(0.97, 1, 64), new T.MeshBasicMaterial({ color: new T.Color(th.ink), side: T.DoubleSide, transparent: true, opacity: 0.8 })); scene.add(ring);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      return { tex: tex, data: data, path: path, ring: ring, rover: rover, m: new T.Matrix4(), th: th, shown: "" };
    },
    update3d: function (h, s) {
      var R = cmRun(s), key = R.radius + "/" + R.pen;
      if (h.shown !== key) {
        for (var r = 0; r < CM_ROWS; r++) for (var c = 0; c < CM_COLS; c++) { var col = cmColour(R.cost[r * CM_COLS + c], h.th), o = 4 * (r * CM_COLS + c); h.data[o] = col[0]; h.data[o + 1] = col[1]; h.data[o + 2] = col[2]; h.data[o + 3] = 255; }
        h.tex.needsUpdate = true;
        R.path.forEach(function (id, i) { h.m.makeTranslation(R.xs[i], R.ys[i], 0.02); h.path.setMatrixAt(i, h.m); });
        h.path.count = R.path.length; h.path.instanceMatrix.needsUpdate = true; h.shown = key;
      }
      var p = cmPose(R, s.t);
      h.rover.group.position.set(p.x, p.y, 0); h.rover.group.rotation.z = p.head; h.rover.group.scale.setScalar(R.radius / 0.33);
      h.ring.position.set(p.x, p.y, 0.01); h.ring.scale.setScalar(R.radius);
    }
  };

  // ---- lesson 12.5: shortcutting, smoothing, and driving the path with pure pursuit (the C++'s steps) ----
  function smCell(x, y) { return Math.floor(y / CM_CELL) * CM_COLS + Math.floor(x / CM_CELL); }
  function smLen(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
  function smClear(cost, a, b) {   // the straight line from a to b, looked at every centimetre, misses the grown walls
    var n = Math.floor(smLen(a, b) / 0.01) + 1;
    for (var k = 0; k <= n; k++) { var f = k / n; if (cost[smCell(a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]))] >= 253) return false; }
    return true;
  }
  function smResample(pts, spacing) {
    var out = [pts[0]], carried = 0;
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], piece = smLen(a, b), at = spacing - carried;
      while (at <= piece) { out.push([a[0] + (at / piece) * (b[0] - a[0]), a[1] + (at / piece) * (b[1] - a[1])]); at += spacing; }
      carried = piece - (at - spacing);
    }
    if (smLen(out[out.length - 1], pts[pts.length - 1]) > 1e-9) out.push(pts[pts.length - 1]);
    return out;
  }
  var smBase = null;
  function smPaths() {   // the planned path (lesson 12.4, 0.2 m robot, penalty 2), its shortcut, and its smoothing
    if (smBase) return smBase;
    var R = cmRun({ radius: 0.2, penalty: 2 }), cost = R.cost, planned = R.xs.map(function (x, i) { return [x, R.ys[i]]; });
    var cut = [planned[0]], i = 0;
    while (i + 1 < planned.length) { var j = planned.length - 1; while (j > i + 1 && !smClear(cost, planned[i], planned[j])) j--; cut.push(planned[j]); i = j; }
    var sm = planned.map(function (q) { return [q[0], q[1]]; }), moved = 1, rounds = 0;
    while (moved > 1e-6) {
      moved = 0;
      for (var m = 1; m + 1 < sm.length; m++) {
        var nx = sm[m][0] + 0.1 * (planned[m][0] - sm[m][0]) + 0.45 * (sm[m - 1][0] + sm[m + 1][0] - 2 * sm[m][0]);
        var ny = sm[m][1] + 0.1 * (planned[m][1] - sm[m][1]) + 0.45 * (sm[m - 1][1] + sm[m + 1][1] - 2 * sm[m][1]);
        if (!smClear(cost, sm[m - 1], [nx, ny]) || !smClear(cost, [nx, ny], sm[m + 1])) continue;
        moved += smLen([nx, ny], sm[m]); sm[m] = [nx, ny];
      }
      rounds++;
    }
    return (smBase = { cost: cost, paths: [planned, cut, sm], follow: [planned, smResample(cut, 0.05), sm], rounds: rounds });
  }
  var smDriveCache = {};
  function smDrive(which, lookahead) {   // lesson 9.5's pure pursuit; turning rate = 0.4 m/s times curvature, at most 1.5 rad/s
    var key = which + "/" + lookahead; if (smDriveCache[key]) return smDriveCache[key];
    var B = smPaths(), path = B.follow[which], speed = 0.4, maxTurn = 1.5, dt = 0.02;
    var x = path[0][0], y = path[0][1], facing = Math.atan2(path[1][1] - path[0][1], path[1][0] - path[0][0]), nearest = 0;
    var t = 0, wall = 1e9, off = 0, last = 0, steering = 0, trace = [[x, y, facing]];
    while (t < 120) {
      var here = [x, y];
      for (var j = nearest; j < path.length && j < nearest + 50; j++) if (smLen(path[j], here) < smLen(path[nearest], here)) nearest = j;
      if (smLen(path[path.length - 1], here) < 0.05) break;
      var g = nearest; while (g + 1 < path.length && smLen(path[g], here) < lookahead) g++;
      var dx = path[g][0] - x, dy = path[g][1] - y, left = -Math.sin(facing) * dx + Math.cos(facing) * dy;
      var turn = Math.min(maxTurn, Math.max(-maxTurn, speed * (2.0 * left / (dx * dx + dy * dy))));
      x += speed * Math.cos(facing) * dt; y += speed * Math.sin(facing) * dt; facing += turn * dt; t += dt;
      wall = Math.min(wall, cmDist[smCell(x, y)]); off = Math.max(off, smLen(path[nearest], [x, y]));
      steering += Math.abs(turn - last); last = turn; trace.push([x, y, facing]);
    }
    return (smDriveCache[key] = { t: t, wall: wall, off: off, steering: steering, trace: trace });
  }
  var SM_NAMES = ["planned", "shortcut", "smoothed"];
  S.smooth = {
    title: "From a staircase of cells to a path a robot can drive",
    animate: true,
    aspect: 0.6,
    duration: function (s) { return 400 * smDrive(s.path, Math.round(s.lookahead * 100) / 100).t; },
    camera3d: { position: [5, -3.4, 9.2], target: [5, 2.8, 0] },
    controls: [
      { key: "path", label: "path (0 planned, 1 shortcut, 2 smoothed)", min: 0, max: 2, step: 1, value: 2 },
      { key: "lookahead", label: "pure pursuit lookahead", min: 0.1, max: 0.5, step: 0.05, value: 0.15, digits: 2, unit: "m" }
    ],
    readout: function (s) {
      var D = smDrive(s.path, Math.round(s.lookahead * 100) / 100), n = Math.min(D.trace.length - 1, Math.round(s.t * (D.trace.length - 1)));
      return SM_NAMES[s.path] + " &nbsp; " + (n * 0.02).toFixed(1) + " s" + (s.t >= 1 ? " &nbsp; arrived in <b>" + D.t.toFixed(2) + " s</b>, up to <b>" + (D.off * 100).toFixed(2) + " cm</b> off the path, <b>" + D.wall.toFixed(2) + " m</b> from a wall at the nearest" + (D.wall < 0.2 ? " (brushing it)" : "") + ", turning rate changed by " + D.steering.toFixed(2) + " rad/s in all" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var B = smPaths(), D = smDrive(s.path, Math.round(s.lookahead * 100) / 100), lw = Math.round(w * 0.8), P = ofDraw(ctx, w, h, th, ofGrid(false), lw), f = P.u / OF_CELL;
      ctx.imageSmoothingEnabled = false; ctx.drawImage(cmImage(B.cost, th), P.X(0), P.Y(OF_ROWS), OF_COLS * P.u, OF_ROWS * P.u); ctx.imageSmoothingEnabled = true;
      function px(x) { return P.X(0) + x * f; } function py(y) { return P.Y(0) - y * f; }
      var cols = ["#d9622b", "#c9a227", th.accent];
      B.paths.forEach(function (path, k) {
        ctx.strokeStyle = cols[k]; ctx.lineWidth = k === s.path ? 3 : 1.2; ctx.globalAlpha = k === s.path ? 1 : 0.55; ctx.beginPath();
        path.forEach(function (q, i) { if (i) ctx.lineTo(px(q[0]), py(q[1])); else ctx.moveTo(px(q[0]), py(q[1])); }); ctx.stroke();
        if (k === 1) path.forEach(function (q) { ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.arc(px(q[0]), py(q[1]), 3, 0, 7); ctx.fill(); });
      });
      ctx.globalAlpha = 1;
      var n = Math.min(D.trace.length - 1, Math.round(s.t * (D.trace.length - 1)));
      ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.beginPath();
      for (var i = 0; i <= n; i++) { if (i) ctx.lineTo(px(D.trace[i][0]), py(D.trace[i][1])); else ctx.moveTo(px(D.trace[i][0]), py(D.trace[i][1])); }
      ctx.stroke(); ctx.setLineDash([]);
      var r = D.trace[n]; ctx.strokeStyle = th.ink; ctx.beginPath(); ctx.arc(px(r[0]), py(r[1]), 0.2 * f, 0, 7); ctx.stroke();
      drawRoverTop(ctx, px(r[0]), py(r[1]), r[2], 0.15 * f, th);
      ofFlag(ctx, P.cx(OF_GOAL[0]), P.cy(OF_GOAL[1]), P.u, "#d9622b");
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace"; var lx = P.X(OF_COLS) + 14, ly = P.Y(OF_ROWS) + 10;
      [["orange: planned", cols[0]], ["(lesson 12.4)", cols[0]], ["", th.ink], ["yellow: shortcut", cols[1]], ["", th.ink], ["green: smoothed", cols[2]], ["", th.ink], ["dashed: where the", th.ink], ["robot really went", th.ink], ["", th.ink], ["circle: the robot,", th.ink], ["0.2 m in radius", th.ink]]
        .forEach(function (l, k) { ctx.fillStyle = l[1]; ctx.fillText(l[0], lx, ly + 15 * k); });
    },
    setup3d: function (T, scene, th) {
      ofBuild3d(T, scene, th, ofGrid(false));
      var B = smPaths(), data = new Uint8Array(4 * CM_N), tex = new T.DataTexture(data, CM_COLS, CM_ROWS, T.RGBAFormat);
      for (var id = 0; id < CM_N; id++) { var col = cmColour(B.cost[id], th); data[4 * id] = col[0]; data[4 * id + 1] = col[1]; data[4 * id + 2] = col[2]; data[4 * id + 3] = 255; }
      tex.magFilter = T.NearestFilter; tex.minFilter = T.NearestFilter; if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace; tex.needsUpdate = true;
      var floor = new T.Mesh(new T.PlaneGeometry(OF_COLS * OF_CELL, OF_ROWS * OF_CELL), new T.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
      floor.position.set(OF_COLS * OF_CELL / 2, OF_ROWS * OF_CELL / 2, 0.002); floor.receiveShadow = true; scene.add(floor);
      var cols = [0xd9622b, 0xc9a227, new T.Color(th.accent).getHex()], lines = [];
      B.paths.forEach(function (path, k) {
        var dots = new T.InstancedMesh(new T.BoxGeometry(0.035, 0.035, 0.02), new T.MeshStandardMaterial({ color: cols[k], roughness: 0.6, emissive: cols[k], emissiveIntensity: 0.25 }), 400), m = new T.Matrix4();
        var pts = smResample(path, 0.05); pts.forEach(function (q, i) { if (i < 400) { m.makeTranslation(q[0], q[1], 0.012 + 0.004 * k); dots.setMatrixAt(i, m); } });
        dots.count = Math.min(400, pts.length); dots.frustumCulled = false; scene.add(dots); lines.push(dots);
      });
      var trail = new T.InstancedMesh(new T.BoxGeometry(0.02, 0.02, 0.02), new T.MeshBasicMaterial({ color: new T.Color(th.ink) }), 800); trail.frustumCulled = false; scene.add(trail);
      var ring = new T.Mesh(new T.RingGeometry(0.19, 0.2, 64), new T.MeshBasicMaterial({ color: new T.Color(th.ink), side: T.DoubleSide })); scene.add(ring);
      var rover = makeRover(T, th.accent); rover.group.scale.setScalar(0.2 / 0.33); scene.add(rover.group);
      return { lines: lines, trail: trail, ring: ring, rover: rover, m: new T.Matrix4() };
    },
    update3d: function (h, s) {
      var D = smDrive(s.path, Math.round(s.lookahead * 100) / 100), n = Math.min(D.trace.length - 1, Math.round(s.t * (D.trace.length - 1))), c = 0;
      h.lines.forEach(function (l, k) { l.visible = true; l.scale.set(1, 1, k === s.path ? 2.5 : 0.6); });
      for (var i = 0; i <= n && c < 800; i += 2) { h.m.makeTranslation(D.trace[i][0], D.trace[i][1], 0.04); h.trail.setMatrixAt(c++, h.m); }
      h.trail.count = c; h.trail.instanceMatrix.needsUpdate = true;
      var r = D.trace[n]; h.rover.group.position.set(r[0], r[1], 0); h.rover.group.rotation.z = r[2]; h.ring.position.set(r[0], r[1], 0.03);
    }
  };

  // ---- lesson 12.6: the dynamic window approach, driving the first 5 m of lesson 12.5's path past a person (the C++'s steps) ----
  var DW = { radius: 0.2, vmax: 0.5, wmax: 1.5, acc: 1.0, wacc: 3.0, tick: 0.1, horizon: 1.5 };
  var DW_PEOPLE = [null, { from: [3.5, 1.75], vel: [-0.5, 0], walks: 5.5, r: 0.25 }, { from: [3.5, 1.75], vel: [-0.5, 0], walks: 2.0, r: 0.25 }];
  function dwPersonAt(P, t) { var u = Math.min(t, P.walks); return [P.from[0] + u * P.vel[0], P.from[1] + u * P.vel[1]]; }
  var dwPathCache = null;
  function dwPath() { if (!dwPathCache) dwPathCache = smResample(smPaths().paths[2], 0.05).slice(0, 101); return dwPathCache; }
  function dwNearest(path, p, from) { var b = from; for (var j = from; j < path.length && j < from + 60; j++) if (smLen(path[j], p) < smLen(path[b], p)) b = j; return b; }
  function dwChoose(path, along, pose, vNow, wNow, tNow, P, keep) {   // every reachable (speed, turning rate), each tried 1.5 s ahead
    var cost = cmCosts(DW.radius), best = { v: Math.max(0, vNow - DW.acc * DW.tick), w: 0, score: 1e18 };
    var target = path[Math.min(path.length - 1, along + 20)], steps = Math.floor(DW.horizon / DW.tick + 0.5);
    for (var i = 0; i <= 10; i++) {
      var v = Math.min(DW.vmax, Math.max(0, vNow - DW.acc * DW.tick + i * (2 * DW.acc * DW.tick / 10)));
      for (var j = 0; j <= 20; j++) {
        var w = Math.min(DW.wmax, Math.max(-DW.wmax, wNow - DW.wacc * DW.tick + j * (2 * DW.wacc * DW.tick / 20)));
        var x = pose[0], y = pose[1], f = pose[2], worst = 0, close = 1e9, hits = false, arc = keep ? [[x, y]] : null;
        for (var k = 1; k <= steps; k++) {
          x = x + v * Math.cos(f) * DW.tick; y = y + v * Math.sin(f) * DW.tick; f = f + w * DW.tick;
          if (arc) arc.push([x, y]);
          var c = cost[smCell(x, y)];
          if (c >= 253) { hits = true; break; }
          worst = Math.max(worst, c);
          if (P) { var q = dwPersonAt(P, tNow + k * DW.tick), gap = smLen([x, y], q) - DW.radius - P.r; if (gap < 0.1) { hits = true; break; } close = Math.min(close, gap); }
        }
        var score = 1e18;
        if (!hits) {
          var end = [x, y], toT = smLen(target, end), off = smLen(path[dwNearest(path, end, along)], end);
          score = 1.0 * toT + 1.0 * off + 0.3 * worst / 252 + 0.3 * (DW.vmax - v) + (close < 0.6 ? 2.0 * (0.6 - close) : 0);
          if (score < best.score) best = { v: v, w: w, score: score };
        }
        if (keep) keep.push({ arc: arc, hits: hits, score: score });
      }
    }
    return best;
  }
  var dwCache = {};
  function dwRun(who, sees) {
    var key = who + "/" + sees; if (dwCache[key]) return dwCache[key];
    var path = dwPath(), P = DW_PEOPLE[who], pose = [path[0][0], path[0][1], Math.atan2(path[1][1] - path[0][1], path[1][0] - path[0][0])];
    var v = 0, w = 0, along = 0, R = { time: 0, wall: 1e9, person: 1e9, off: 0, slowest: 1e9, arrived: false, steps: [] };
    for (var step = 0; step < 400; step++) {
      var t = step * DW.tick;
      along = dwNearest(path, [pose[0], pose[1]], along);
      if (smLen(path[path.length - 1], [pose[0], pose[1]]) < 0.1) { R.arrived = true; R.time = t; break; }
      var c = dwChoose(path, along, pose, v, w, t, sees ? P : null, null);
      R.steps.push({ pose: pose.slice(), v0: v, w0: w, along: along, t: t, v: c.v, w: c.w });
      v = c.v; w = c.w;
      pose = [pose[0] + v * Math.cos(pose[2]) * DW.tick, pose[1] + v * Math.sin(pose[2]) * DW.tick, pose[2] + w * DW.tick];
      R.time = t + DW.tick;
      var here = [pose[0], pose[1]];
      R.wall = Math.min(R.wall, cmDist[smCell(here[0], here[1])]);
      R.off = Math.max(R.off, smLen(path[dwNearest(path, here, along)], here));
      if (step > 10 && smLen(path[path.length - 1], here) > 0.5) R.slowest = Math.min(R.slowest, v);
      if (P) R.person = Math.min(R.person, smLen(here, dwPersonAt(P, t + DW.tick)) - DW.radius - P.r);
    }
    R.steps.push({ pose: pose.slice(), v0: v, w0: w, along: along, t: R.time, v: v, w: 0, last: true });
    return (dwCache[key] = R);
  }
  function dwAt(s) {   // the run, the step showing at this moment, and that step's fan of tried trajectories
    var R = dwRun(s.who, s.sees), n = Math.min(R.steps.length - 1, Math.round(s.t * (R.steps.length - 1))), st = R.steps[n], fan = [];
    if (!st.last) dwChoose(dwPath(), st.along, st.pose, st.v0, st.w0, st.t, s.sees ? DW_PEOPLE[s.who] : null, fan);
    return { R: R, st: st, fan: fan, P: DW_PEOPLE[s.who] };
  }
  S.dwa = {
    title: "The dynamic window: try every move the motors allow, keep the best",
    animate: true,
    aspect: 0.62,
    duration: function (s) { return 500 * dwRun(s.who, s.sees).time; },
    camera3d: { position: [2.6, -2.6, 4.6], target: [2.6, 1.8, 0] },
    controls: [
      { key: "who", label: "person (0 nobody, 1 crosses room D, 2 stops in the way)", min: 0, max: 2, step: 1, value: 1 },
      { key: "sees", label: "robot sees them (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 1 }
    ],
    readout: function (s) {
      var A = dwAt(s), R = A.R, st = A.st;
      var now = st.t.toFixed(1) + " s &nbsp; speed <b>" + st.v.toFixed(2) + " m/s</b> &nbsp; turning <b>" + st.w.toFixed(2) + " rad/s</b>";
      if (s.t < 1) return now;
      return now + " &nbsp; " + (R.arrived ? "arrived in <b>" + R.time.toFixed(2) + " s</b>" : "not there after " + R.time.toFixed(0) + " s") + ", up to " + (R.off * 100).toFixed(2) + " cm off the path" +
        (A.P ? ", <b>" + R.person.toFixed(2) + " m</b> from the person" + (R.person < 0 ? " (it drove into them)" : "") : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = dwAt(s), st = A.st, path = dwPath(), x0 = 0, x1 = 5.5, y0 = 0, y1 = 4.0, lw = Math.round(w * 0.8), pad = 14;
      var u = Math.min((lw - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0)), ox = pad, oy = (h + (y1 - y0) * u) / 2;
      function px(x) { return ox + (x - x0) * u; } function py(y) { return oy - (y - y0) * u; }
      var img = cmImage(cmCosts(DW.radius), th), c0 = Math.round(x0 / CM_CELL), c1 = Math.round(x1 / CM_CELL), r0 = Math.round(y0 / CM_CELL), r1 = Math.round(y1 / CM_CELL);
      ctx.imageSmoothingEnabled = false; ctx.drawImage(img, c0, CM_ROWS - r1, c1 - c0, r1 - r0, px(x0), py(y1), (x1 - x0) * u, (y1 - y0) * u); ctx.imageSmoothingEnabled = true;
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath(); path.forEach(function (q, i) { if (i) ctx.lineTo(px(q[0]), py(q[1])); else ctx.moveTo(px(q[0]), py(q[1])); }); ctx.stroke();
      ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(px(path[path.length - 1][0]), py(path[path.length - 1][1]), 5, 0, 7); ctx.fill();
      A.fan.forEach(function (f) {
        ctx.strokeStyle = f.hits ? "#c0605a" : th.dark ? "#9fb4d8" : "#5a6f96"; ctx.globalAlpha = f.hits ? 0.35 : 0.5; ctx.lineWidth = 1; ctx.beginPath();
        f.arc.forEach(function (q, i) { if (i) ctx.lineTo(px(q[0]), py(q[1])); else ctx.moveTo(px(q[0]), py(q[1])); }); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      if (A.fan.length) {
        var b = A.fan.reduce(function (m, f) { return !f.hits && f.score < m.score ? f : m; }, { score: 1e18 });
        if (b.arc) { ctx.strokeStyle = "#d9622b"; ctx.lineWidth = 3; ctx.beginPath(); b.arc.forEach(function (q, i) { if (i) ctx.lineTo(px(q[0]), py(q[1])); else ctx.moveTo(px(q[0]), py(q[1])); }); ctx.stroke(); }
      }
      var steps = A.R.steps, n = steps.indexOf(st);
      ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.beginPath();
      for (var i = 0; i <= n; i++) { var q = steps[i].pose; if (i) ctx.lineTo(px(q[0]), py(q[1])); else ctx.moveTo(px(q[0]), py(q[1])); }
      ctx.stroke(); ctx.setLineDash([]);
      if (A.P) {
        var pp = dwPersonAt(A.P, st.t);
        ctx.fillStyle = "#e0a030"; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(px(pp[0]), py(pp[1]), A.P.r * u, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = "#e0a030"; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.arc(px(pp[0]), py(pp[1]), (A.P.r + DW.radius + 0.1) * u, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        if (st.t < A.P.walks) { ctx.strokeStyle = "#e0a030"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px(pp[0]), py(pp[1])); ctx.lineTo(px(pp[0] + A.P.vel[0]), py(pp[1] + A.P.vel[1])); ctx.stroke(); }
      }
      ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px(st.pose[0]), py(st.pose[1]), DW.radius * u, 0, 7); ctx.stroke();
      drawRoverTop(ctx, px(st.pose[0]), py(st.pose[1]), st.pose[2], 0.15 * u, th);
      ctx.textAlign = "left"; ctx.font = "12px ui-monospace, Menlo, monospace"; var lx = px(x1) + 14, ly = py(y1) + 10;
      [["green: the global", th.accent], ["path, first 5 m", th.accent], ["", th.ink], ["blue: moves tried,", th.dark ? "#9fb4d8" : "#5a6f96"], ["1.5 s ahead", th.dark ? "#9fb4d8" : "#5a6f96"], ["red: they hit", "#c0605a"], ["something", "#c0605a"], ["orange: the best,", "#d9622b"], ["used for 0.1 s", "#d9622b"], ["", th.ink], ["yellow: the person,", "#e0a030"], ["dotted: how near", "#e0a030"], ["the robot may come", "#e0a030"]]
        .forEach(function (l, k) { ctx.fillStyle = l[1]; ctx.fillText(l[0], lx, ly + 15 * k); });
    },
    setup3d: function (T, scene, th) {
      ofBuild3d(T, scene, th, ofGrid(false));
      var cost = cmCosts(DW.radius), data = new Uint8Array(4 * CM_N), tex = new T.DataTexture(data, CM_COLS, CM_ROWS, T.RGBAFormat);
      for (var id = 0; id < CM_N; id++) { var col = cmColour(cost[id], th); data[4 * id] = col[0]; data[4 * id + 1] = col[1]; data[4 * id + 2] = col[2]; data[4 * id + 3] = 255; }
      tex.magFilter = T.NearestFilter; tex.minFilter = T.NearestFilter; if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace; tex.needsUpdate = true;
      var floor = new T.Mesh(new T.PlaneGeometry(OF_COLS * OF_CELL, OF_ROWS * OF_CELL), new T.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
      floor.position.set(OF_COLS * OF_CELL / 2, OF_ROWS * OF_CELL / 2, 0.002); floor.receiveShadow = true; scene.add(floor);
      var pathDots = new T.InstancedMesh(new T.BoxGeometry(0.035, 0.035, 0.02), new T.MeshStandardMaterial({ color: new T.Color(th.accent), emissive: new T.Color(th.accent), emissiveIntensity: 0.25 }), 101), m = new T.Matrix4();
      dwPath().forEach(function (q, i) { m.makeTranslation(q[0], q[1], 0.012); pathDots.setMatrixAt(i, m); }); pathDots.frustumCulled = false; scene.add(pathDots);
      var fg = new T.BufferGeometry(); fg.setAttribute("position", new T.BufferAttribute(new Float32Array(231 * 15 * 6), 3)); fg.setAttribute("color", new T.BufferAttribute(new Float32Array(231 * 15 * 6), 3));
      var fan = new T.LineSegments(fg, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7 })); fan.frustumCulled = false; scene.add(fan);
      var bestDots = new T.InstancedMesh(new T.BoxGeometry(0.04, 0.04, 0.03), new T.MeshStandardMaterial({ color: 0xd9622b, emissive: 0x8a3210 }), 16); bestDots.frustumCulled = false; scene.add(bestDots);
      var person = new T.Group(), skin = new T.MeshStandardMaterial({ color: 0xe0a030, roughness: 0.6 }), dark = new T.MeshStandardMaterial({ color: 0x3a4049, roughness: 0.7 });
      var legs = new T.Mesh(new T.CylinderGeometry(0.12, 0.14, 0.8, 16), dark); legs.rotation.x = Math.PI / 2; legs.position.z = 0.4; legs.castShadow = true; person.add(legs);
      var body = new T.Mesh(new T.CylinderGeometry(0.2, 0.16, 0.65, 16), skin); body.rotation.x = Math.PI / 2; body.position.z = 1.12; body.castShadow = true; person.add(body);
      var head = new T.Mesh(new T.SphereGeometry(0.11, 20, 14), new T.MeshStandardMaterial({ color: 0xd9b08c, roughness: 0.6 })); head.position.z = 1.58; head.castShadow = true; person.add(head);
      person.scale.set(1, 1, 0.7); scene.add(person);   // a little shorter than life, so as not to hide the room behind the half-metre walls
      var ring = new T.Mesh(new T.RingGeometry(0.19, 0.2, 64), new T.MeshBasicMaterial({ color: new T.Color(th.ink), side: T.DoubleSide })); scene.add(ring);
      var rover = makeRover(T, th.accent); rover.group.scale.setScalar(0.2 / 0.33); scene.add(rover.group);
      return { fan: fan, bestDots: bestDots, person: person, ring: ring, rover: rover, m: m, th: th };
    },
    update3d: function (h, s) {
      var A = dwAt(s), st = A.st, pos = h.fan.geometry.attributes.position, col = h.fan.geometry.attributes.color, k = 0, best = null;
      A.fan.forEach(function (f) {
        if (!f.hits && (!best || f.score < best.score)) best = f;
        var r = f.hits ? 0.75 : 0.45, g = f.hits ? 0.35 : 0.6, b = f.hits ? 0.33 : 0.85;
        for (var i = 1; i < f.arc.length; i++) { pos.setXYZ(k, f.arc[i - 1][0], f.arc[i - 1][1], 0.03); pos.setXYZ(k + 1, f.arc[i][0], f.arc[i][1], 0.03); col.setXYZ(k, r, g, b); col.setXYZ(k + 1, r, g, b); k += 2; }
      });
      pos.needsUpdate = true; col.needsUpdate = true; h.fan.geometry.setDrawRange(0, k);
      var n = 0; if (best) best.arc.forEach(function (q, i) { if (i < 16) { h.m.makeTranslation(q[0], q[1], 0.04); h.bestDots.setMatrixAt(n++, h.m); } });
      h.bestDots.count = n; h.bestDots.instanceMatrix.needsUpdate = true;
      h.person.visible = !!A.P; if (A.P) { var pp = dwPersonAt(A.P, st.t); h.person.position.set(pp[0], pp[1], 0); }
      h.rover.group.position.set(st.pose[0], st.pose[1], 0); h.rover.group.rotation.z = st.pose[2]; h.ring.position.set(st.pose[0], st.pose[1], 0.03);
    }
  };

  // ---- lesson 13.1: nodes, topics and messages; lesson 6.7's parts wired through named topics ----
  // rgRun repeats the lesson's program: each 0.1 s the sensor publishes a range (to the mm), the
  // controller answers on cmd_vel, the motors obey. A slow logger gets the processor every n cycles;
  // its queue keeps `depth` messages, and the oldest is lost when a new one arrives to a full queue.
  // The order of delivery is the program's: on its turn the logger first takes what waited, then the
  // cycle's own message.
  var RG_WALL = 2.0, RG_N = 41;
  function rgRun(depth, every) {
    var x = 0, speed = 0, q = 0, got = 0, lost = 0, out = [];
    for (var k = 0; k < RG_N; k++) {
      var range = Math.round((RG_WALL - x) * 1000) / 1000, v = range < 0.5 ? 0 : 0.5, turn = k % every === 0, lostNow = 0, took = 0;
      if (turn) { got += q; took += q; q = 0; }
      q++; if (q > depth) { q--; lost++; lostNow = 1; }
      if (turn) { got += q; took += q; q = 0; }
      speed = v;
      out.push({ k: k, range: range, v: v, x: x, q: q, got: got, lost: lost, lostNow: lostNow, took: took, turn: turn });
      x += speed * 0.1;
    }
    return out;
  }
  function rgAt(s) {
    var run = rgRun(s.depth, s.every), c = s.t >= 1 ? RG_N - 1 + 0.999 : s.t * RG_N, k = Math.min(RG_N - 1, Math.floor(c));
    return { run: run, r: run[k], f: c - k, k: k, time: k * 0.1, joined: s.t >= 1 };
  }
  function rgSign(T, th, w) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 160;
    var tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false })); sp.scale.set(w, w * 160 / 512, 1);
    sp.userData = { canvas: c, tex: tex, th: th, text: null };
    return sp;
  }
  function rgWrite(sp, title, line, warn) {
    var key = title + "|" + line + "|" + warn; if (sp.userData.text === key) return; sp.userData.text = key;
    var c = sp.userData.canvas, th = sp.userData.th, x = c.getContext("2d");
    x.clearRect(0, 0, 512, 160);
    x.fillStyle = th.dark ? "#2b3036" : "#ffffff"; x.fillRect(4, 4, 504, 152);
    x.strokeStyle = warn ? "#c2412d" : th.accent; x.lineWidth = 6; x.strokeRect(4, 4, 504, 152);
    x.textAlign = "center"; x.fillStyle = th.dark ? "#aeb4bc" : "#5f5b53"; x.font = "500 40px ui-monospace, Menlo, monospace"; x.fillText(title, 256, 62);
    x.fillStyle = warn ? "#c2412d" : (th.dark ? "#e8eaed" : "#17191c"); x.font = "700 46px ui-monospace, Menlo, monospace"; x.fillText(line, 256, 124);
    sp.userData.tex.needsUpdate = true;
  }
  S.rosgraph = {
    title: "Nodes publish and subscribe; topics carry the messages",
    animate: true,
    aspect: 0.56,
    duration: function () { return 8200; },
    camera3d: { position: [0.5, -2.9, 1.9], target: [1.4, 0.25, 0.5] },
    controls: [
      { key: "depth", label: "slow logger's queue depth", min: 1, max: 10, step: 1, value: 1 },
      { key: "every", label: "slow logger runs every", min: 1, max: 8, step: 1, value: 5, unit: "cycles" },
      { key: "kept", label: "dashboard asks for kept messages (0 volatile, 1 transient local)", min: 0, max: 1, step: 1, value: 1 }
    ],
    readout: function (s) {
      var A = rgAt(s), r = A.r;
      var dash = !A.joined ? "starts when the run ends, at 4 s" : (s.kept ? "got <b>rover, wheel base 0.30 m</b>" : "got <b>nothing</b>: it was published before it started");
      return "t = " + A.time.toFixed(1) + " s &nbsp; range <b>" + r.range.toFixed(2) + " m</b> &rarr; cmd_vel <b>" + r.v.toFixed(2) + " m/s</b>" +
        " &nbsp; slow logger: got <b>" + r.got + "</b>, lost <b>" + r.lost + "</b> of " + (A.k + 1) + " &nbsp; dashboard: " + dash;
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = rgAt(s), r = A.r, f = A.f, gh = h * 0.78;
      ctx.font = "12px ui-monospace, Menlo, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var bw = Math.min(118, w * 0.16), bh = 40;
      function node(x, y, name, line, warn) {
        ctx.fillStyle = th.card; ctx.fillRect(x - bw / 2, y - bh / 2, bw, bh);
        ctx.strokeStyle = warn ? "#c2412d" : th.line; ctx.lineWidth = 2; ctx.strokeRect(x - bw / 2, y - bh / 2, bw, bh);
        ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.fillText(name, x, y - 9);
        ctx.fillStyle = warn ? "#c2412d" : th.ink; ctx.font = "600 12px ui-monospace, Menlo, monospace"; ctx.fillText(line, x, y + 9);
      }
      function topic(x, y, name, type) {
        var tw = Math.min(128, w * 0.17);
        ctx.fillStyle = th.accent; ctx.globalAlpha = 0.14; ctx.beginPath(); ctx.ellipse(x, y, tw / 2, 17, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = th.accent; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = th.ink; ctx.font = "600 12px ui-monospace, Menlo, monospace"; ctx.fillText(name, x, y - 5);
        ctx.fillStyle = th.dim; ctx.font = "9px ui-monospace, Menlo, monospace"; ctx.fillText(type, x, y + 8);
      }
      function edge(a, b) { ctx.strokeStyle = th.line; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      function dot(a, b, u, col) { if (u < 0 || u > 1) return; ctx.fillStyle = col || th.accent; ctx.beginPath(); ctx.arc(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 5, 0, 7); ctx.fill(); }
      var y1 = gh * 0.3, y3 = gh * 0.86;
      var P = { sensor: [w * 0.08, y1], range: [w * 0.27, y1], ctrl: [w * 0.46, y1], cmd: [w * 0.65, y1],
        motors: [w * 0.88, gh * 0.13], logger: [w * 0.88, gh * 0.47], robot: [w * 0.08, y3], desc: [w * 0.3, y3], dash: [w * 0.52, y3] };
      edge(P.sensor, P.range); edge(P.range, P.ctrl); edge(P.ctrl, P.cmd); edge(P.cmd, P.motors); edge(P.cmd, P.logger);
      edge(P.robot, P.desc); if (A.joined) edge(P.desc, P.dash);
      var moving = s.t < 1;
      if (moving) {
        dot(P.sensor, P.range, f * 3); dot(P.range, P.ctrl, f * 3 - 1); dot(P.ctrl, P.cmd, f * 3 - 2);
      }
      node(P.sensor.slice(0)[0], y1, "sensor", r.range.toFixed(3) + " m");
      topic(P.range[0], y1, "front/range", "sensor_msgs/msg/Range");
      node(P.ctrl[0], y1, "controller", r.v ? "drive 0.50" : "stop", !r.v);
      topic(P.cmd[0], y1, "cmd_vel", "geometry_msgs/msg/Twist");
      node(P.motors[0], P.motors[1], "motors", r.v.toFixed(2) + " m/s");
      node(P.logger[0], P.logger[1], "slow_logger", "got " + r.got + ", lost " + r.lost, r.lostNow && moving);
      // the logger's queue: one slot per message it may keep
      var slot = Math.min(12, (bw - 6) / s.depth), qx = P.logger[0] - slot * s.depth / 2, qy = P.logger[1] + bh / 2 + 6;
      for (var i = 0; i < s.depth; i++) {
        ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(qx + i * slot + 1, qy, slot - 2, 10);
        if (i < r.q) { ctx.fillStyle = th.accent; ctx.fillRect(qx + i * slot + 2, qy + 1, slot - 4, 8); }
      }
      ctx.fillStyle = th.dim; ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.fillText("queue, depth " + s.depth + (r.turn ? ": its turn" : ": busy"), P.logger[0], qy + 22);
      if (r.lostNow && moving) { ctx.fillStyle = "#c2412d"; ctx.fillText("oldest message lost", P.logger[0], qy + 35); }
      node(P.robot[0], y3, "robot (start-up)", "says what it is");
      topic(P.desc[0], y3, "robot_description", "std_msgs/msg/String");
      if (A.joined) node(P.dash[0], y3, "dashboard", s.kept ? "rover, 0.30 m" : "(nothing)", !s.kept);
      else { ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.fillText("dashboard starts at 4 s", P.dash[0], y3); }
      if (moving) { var cm = f * 3 - 2; dot(P.cmd, P.motors, cm); dot(P.cmd, P.logger, cm, r.lostNow ? "#c2412d" : null); }
      // the track below: the robot and the wall
      var ty = h - 14, u = (w - 60) / 2.9, wx = 30 + 2.75 * u, rh = 16;
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(20, ty); ctx.lineTo(wx, ty); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.fillRect(wx, ty - 40, 8, 40);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = "#c2412d"; ctx.beginPath(); ctx.moveTo(wx - 0.5 * u, ty - 40); ctx.lineTo(wx - 0.5 * u, ty); ctx.stroke(); ctx.setLineDash([]);
      var x = wx - (RG_WALL - r.x) * u, rw = 0.56 * u;
      ctx.fillStyle = th.ink; ctx.fillRect(x - rw, ty - rh - 5, rw, rh);
      ctx.beginPath(); ctx.arc(x - rw * 0.2, ty - 5, 5, 0, 7); ctx.arc(x - rw * 0.8, ty - 5, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = th.accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, ty - rh / 2 - 5); ctx.lineTo(wx, ty - rh / 2 - 5); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textBaseline = "alphabetic";
      ctx.fillText("stop line, 0.5 m", wx - 0.5 * u, ty - 46);
      ctx.textBaseline = "alphabetic";
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 3));
      var nose = 0.3 + OB_NOSE, wallX = nose + RG_WALL;
      var wall = new T.Mesh(new T.BoxGeometry(0.2, 2.4, 0.9), new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 }));
      wall.position.set(wallX + 0.1, 0, 0.45); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
      var line = new T.Mesh(new T.PlaneGeometry(0.02, 1.3), decal(new T.MeshStandardMaterial({ color: 0xc2412d, roughness: 0.6 }), 2));
      line.position.set(wallX - 0.5, 0, 0.002); scene.add(line);
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var beam = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1, 8), new T.MeshStandardMaterial({ color: 0xc98a12, emissive: 0xc98a12, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));
      beam.geometry.rotateZ(Math.PI / 2); scene.add(beam);
      // each node's label floats over the part it runs on; the dashboard runs on a laptop beside the track
      var signs = { sensor: rgSign(T, th, 0.62), ctrl: rgSign(T, th, 0.62), motors: rgSign(T, th, 0.62), logger: rgSign(T, th, 0.62), dash: rgSign(T, th, 0.66) };
      Object.keys(signs).forEach(function (k) { scene.add(signs[k]); });
      var laptop = new T.Group(), alu = new T.MeshStandardMaterial({ color: 0xb9bec5, metalness: 0.7, roughness: 0.35 });
      var base = new T.Mesh(new T.BoxGeometry(0.32, 0.22, 0.015), alu); base.castShadow = true; laptop.add(base);
      var lid = new T.Mesh(new T.BoxGeometry(0.32, 0.012, 0.21), alu); lid.position.set(0, 0.11, 0.105); lid.castShadow = true; laptop.add(lid);
      var screen = new T.Mesh(new T.PlaneGeometry(0.29, 0.18), new T.MeshStandardMaterial({ color: 0x101418, emissive: new T.Color(th.accent), emissiveIntensity: 0.25 }));
      screen.rotation.x = Math.PI / 2; screen.position.set(0, 0.103, 0.105); laptop.add(screen);
      var stand = new T.Mesh(new T.BoxGeometry(0.42, 0.32, 0.4), new T.MeshStandardMaterial({ color: th.dark ? 0x3a3f46 : 0xd6d1c6, roughness: 0.9 }));
      stand.position.set(0.7, 1.25, 0.2); stand.castShadow = stand.receiveShadow = true; scene.add(stand);
      laptop.position.set(0.7, 1.22, 0.408); laptop.rotation.z = Math.PI; scene.add(laptop);
      var msgMat = new T.MeshStandardMaterial({ color: new T.Color(th.accent), emissive: new T.Color(th.accent), emissiveIntensity: 0.7 });
      var lostMat = new T.MeshStandardMaterial({ color: 0xc2412d, emissive: 0xc2412d, emissiveIntensity: 0.7 });
      var dots = [0, 1, 2].map(function () { var m = new T.Mesh(new T.SphereGeometry(0.03, 16, 12), msgMat); scene.add(m); return m; });
      return { rover: rover, beam: beam, signs: signs, dots: dots, msgMat: msgMat, lostMat: lostMat, wallX: wallX, screen: screen };
    },
    update3d: function (h, s) {
      var A = rgAt(s), r = A.r, cx = 0.3 + r.x, moving = s.t < 1;
      h.rover.group.position.x = cx; h.rover.wheels.forEach(function (w) { w.rotation.y = cx / h.rover.radius; });
      h.beam.scale.set(Math.max(0.001, r.range), 1, 1); h.beam.position.set(h.wallX - r.range / 2, 0, 0.3);
      var at = { sensor: [cx + 0.1, 0, 0.62], ctrl: [cx - 0.12, 0, 1.0], motors: [cx - 0.1, -0.55, 0.42], logger: [cx - 0.55, 0.5, 0.7], dash: [0.7, 1.25, 0.9] };
      Object.keys(at).forEach(function (k) { h.signs[k].position.set(at[k][0], at[k][1], at[k][2]); });
      rgWrite(h.signs.sensor, "sensor", r.range.toFixed(3) + " m", false);
      rgWrite(h.signs.ctrl, "controller", r.v ? "drive 0.50" : "stop", !r.v);
      rgWrite(h.signs.motors, "motors", r.v.toFixed(2) + " m/s", false);
      rgWrite(h.signs.logger, "slow_logger", "got " + r.got + " lost " + r.lost, r.lostNow && moving);
      rgWrite(h.signs.dash, "dashboard", !A.joined ? "starts at 4 s" : (s.kept ? "rover, 0.30 m" : "(nothing)"), A.joined && !s.kept);
      // one message at a time: sensor -> controller, controller -> motors, controller -> logger
      var legs = [[at.sensor, at.ctrl, A.f * 2], [at.ctrl, at.motors, A.f * 2 - 1], [at.ctrl, at.logger, A.f * 2 - 1]];
      h.dots.forEach(function (d, i) {
        var a = legs[i][0], b = legs[i][1], u = legs[i][2];
        d.visible = moving && u >= 0 && u <= 1;
        d.material = i === 2 && r.lostNow ? h.lostMat : h.msgMat;
        d.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
      });
    }
  };

  // ---- lesson 13.2: the stopper node, in the scan simulator's room ----
  // Repeats the lesson's program: a 5 m by 3 m room with a box from (3.0, 1.2) to (3.4, 1.8); the robot
  // starts at x 0.53 facing along x; a lidar of n beams over 180 degrees, its numbers in float as a
  // LaserScan carries them; the nearest point in a corridor as wide as the robot; stop under 0.4 m,
  // 0.4 of the speed under 1.0 m; 0.5 m/s asked, ten times a second.
  var SP_STOP = 0.4, SP_SLOW = 1.0, SP_RATIO = 0.4, SP_X0 = 0.53, SP_PI = 3.14159265358979323846, F = Math.fround;
  function spCast(x, y, dx, dy) {
    var best = Infinity;
    function hx(wx, y0, y1) { if (Math.abs(dx) < 1e-12) return; var t = (wx - x) / dx, hy = y + t * dy; if (t > 0 && hy >= y0 && hy <= y1 && t < best) best = t; }
    function hy(wy, x0, x1) { if (Math.abs(dy) < 1e-12) return; var t = (wy - y) / dy, h = x + t * dx; if (t > 0 && h >= x0 && h <= x1 && t < best) best = t; }
    hx(0, 0, 3); hx(5, 0, 3); hy(0, 0, 5); hy(3, 0, 5);
    hx(3.0, 1.2, 1.8); hx(3.4, 1.2, 1.8); hy(1.2, 3.0, 3.4); hy(1.8, 3.0, 3.4);
    return best;
  }
  function spScan(x, y, beams) {
    var amin = F(-SP_PI / 2), inc = F(SP_PI / (beams - 1)), r = [];
    for (var i = 0; i < beams; i++) { var a = F(amin + F(i * inc)); r.push(F(spCast(x, y, Math.cos(a), Math.sin(a)))); }
    return { amin: amin, inc: inc, ranges: r };
  }
  function spNearest(sc, half) {
    var best = Infinity, at = -1;
    for (var i = 0; i < sc.ranges.length; i++) {
      var r = sc.ranges[i]; if (!(r >= F(0.05) && r <= F(8.0))) continue;
      var a = F(sc.amin + F(i * sc.inc)), x = r * Math.cos(a), y = r * Math.sin(a);
      if (x > 0 && Math.abs(y) <= half && x < best) { best = x; at = i; }
    }
    return { d: best, beam: at };
  }
  function spRun(y0, beams, half) {
    var key = y0 + "|" + beams + "|" + half; if (spRun.key === key) return spRun.out;
    var x = SP_X0, out = [];
    for (var k = 0; k <= 200; k++) {
      var sc = spScan(x, y0, beams), n = spNearest(sc, half), sent, state;
      if (n.d < SP_STOP) { sent = 0; state = "stopped"; } else if (n.d < SP_SLOW) { sent = 0.5 * SP_RATIO; state = "slowing"; } else { sent = 0.5; state = "clear"; }
      out.push({ t: k * 0.1, x: x, scan: sc, near: n, sent: sent, state: state });
      if (state === "stopped") break;
      x += sent * 0.1;
    }
    spRun.key = key; spRun.out = out; return out;
  }
  function spAt(s) { var run = spRun(s.y0, s.beams, s.half), k = Math.min(run.length - 1, Math.floor(s.t * (run.length - 1) + 1e-9)); return { run: run, r: run[k] }; }
  S.stopper = {
    title: "The stopper node: the scan in, the speed command out",
    animate: true,
    aspect: 0.44,
    duration: function (s) { return 600 * spRun(s.y0, s.beams, s.half).length / 10; },
    camera3d: { position: [0.3, -1.0, 2.4], target: [2.6, 1.6, 0.1] },
    zoom: [1.2, 14],
    controls: [
      { key: "y0", label: "robot starts at y", min: 1.5, max: 2.3, step: 0.05, value: 1.5, digits: 2, unit: "m" },
      { key: "beams", label: "lidar beams over 180°", min: 7, max: 61, step: 6, value: 61 },
      { key: "half", label: "corridor half width", min: 0.1, max: 0.4, step: 0.05, value: 0.2, digits: 2, unit: "m" }
    ],
    readout: function (s) {
      var A = spAt(s), r = A.r, last = A.run[A.run.length - 1];
      var now = "t = " + r.t.toFixed(1) + " s &nbsp; x <b>" + r.x.toFixed(2) + " m</b> &nbsp; nearest ahead <b>" + (isFinite(r.near.d) ? r.near.d.toFixed(2) + " m" : "nothing") + "</b> &nbsp; asked 0.50, sent <b>" + r.sent.toFixed(2) + " m/s</b> (" + r.state + ")";
      if (s.t < 1) return now;
      return now + " &nbsp; stopped <b>" + last.near.d.toFixed(2) + " m</b> from " + (last.x > 3.4 ? "the far wall" : "the box") + ", " + (last.x - SP_X0).toFixed(2) + " m from the start";
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = spAt(s), r = A.r, rw = w * 0.68, pad = 14, u = Math.min((rw - 2 * pad) / 5, (h - 2 * pad) / 3);
      function X(x) { return pad + x * u; } function Y(y) { return pad + (3 - y) * u; }
      ctx.fillStyle = th.card; ctx.fillRect(X(0), Y(3), 5 * u, 3 * u);
      ctx.strokeStyle = th.ink; ctx.lineWidth = 3; ctx.strokeRect(X(0), Y(3), 5 * u, 3 * u);
      ctx.fillStyle = th.dim; ctx.fillRect(X(3.0), Y(1.8), 0.4 * u, 0.6 * u);
      // the corridor ahead, with its slow and stop zones
      var y = s.y0, hw = s.half;
      ctx.globalAlpha = 0.18; ctx.fillStyle = "#c98a12"; ctx.fillRect(X(r.x + SP_STOP), Y(y + hw), (SP_SLOW - SP_STOP) * u, 2 * hw * u);
      ctx.fillStyle = "#c2412d"; ctx.fillRect(X(r.x), Y(y + hw), SP_STOP * u, 2 * hw * u);
      ctx.globalAlpha = 1; ctx.strokeStyle = th.dim; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(X(r.x), Y(y + hw)); ctx.lineTo(X(5), Y(y + hw)); ctx.moveTo(X(r.x), Y(y - hw)); ctx.lineTo(X(5), Y(y - hw)); ctx.stroke(); ctx.setLineDash([]);
      // the beams
      var sc = r.scan;
      for (var i = 0; i < sc.ranges.length; i++) {
        var a = F(sc.amin + F(i * sc.inc)), d = sc.ranges[i], hit = i === r.near.beam;
        ctx.strokeStyle = hit ? "#c2412d" : th.accent; ctx.globalAlpha = hit ? 1 : 0.45; ctx.lineWidth = hit ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(X(r.x), Y(y)); ctx.lineTo(X(r.x + d * Math.cos(a)), Y(y + d * Math.sin(a))); ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = hit ? "#c2412d" : th.accent; ctx.fillRect(X(r.x + d * Math.cos(a)) - 2, Y(y + d * Math.sin(a)) - 2, 4, 4);
      }
      // the robot, 0.5 m long and 0.4 m wide, its lidar at the centre
      ctx.fillStyle = th.ink; ctx.globalAlpha = 0.85; ctx.fillRect(X(r.x - 0.25), Y(y + 0.2), 0.5 * u, 0.4 * u); ctx.globalAlpha = 1;
      ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(X(r.x), Y(y), 4, 0, 7); ctx.fill();
      // speed against time, on the right
      var gx = rw + 18, gw = w - gx - 10, gy = 30, gh = h * 0.55, T = 10;
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      ctx.fillText("speed, m/s (0 to 0.5)", gx, gy - 8); ctx.fillText("0 to " + T + " s", gx, gy + gh + 14);
      function GX(t) { return gx + t / T * gw; } function GY(v) { return gy + gh - v / 0.55 * gh; }
      ctx.setLineDash([4, 3]); ctx.strokeStyle = th.dim; ctx.beginPath(); ctx.moveTo(GX(0), GY(0.5)); ctx.lineTo(GX(T), GY(0.5)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.beginPath();
      A.run.forEach(function (q, i) { if (q.t > r.t + 1e-9 || q.t > T) return; var px = GX(q.t), py = GY(q.sent); if (i === 0) ctx.moveTo(px, py); else { ctx.lineTo(px, GY(A.run[i - 1].sent)); ctx.lineTo(px, py); } });
      ctx.stroke();
      ctx.fillStyle = th.ink; ctx.font = "600 13px ui-monospace, Menlo, monospace";
      ctx.fillText(r.state, gx, gy + gh + 40);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace";
      ctx.fillText("asked 0.50 (dashed), sent (solid)", gx, gy + gh + 58);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.position.set(2.5, 1.5, -0.002); floor.receiveShadow = true; scene.add(floor);
      var inside = new T.Mesh(new T.PlaneGeometry(5, 3), decal(new T.MeshStandardMaterial({ color: th.dark ? 0x2e333a : 0xf7f5ef, roughness: 0.95 }), 1));
      inside.position.set(2.5, 1.5, 0.0005); inside.receiveShadow = true; scene.add(inside);
      var wallMat = new T.MeshStandardMaterial({ color: th.dark ? 0x4a5058 : 0xcac5ba, roughness: 0.95 });
      [[2.5, -0.05, 5.2, 0.1], [2.5, 3.05, 5.2, 0.1], [-0.05, 1.5, 0.1, 3], [5.05, 1.5, 0.1, 3]].forEach(function (b) {
        var m = new T.Mesh(new T.BoxGeometry(b[2], b[3], 0.5), wallMat); m.position.set(b[0], b[1], 0.25); m.castShadow = m.receiveShadow = true; scene.add(m);
      });
      var box = new T.Mesh(new T.BoxGeometry(0.4, 0.6, 0.45), new T.MeshStandardMaterial({ color: 0x9a7b55, roughness: 0.85 }));
      box.position.set(3.2, 1.5, 0.225); box.castShadow = box.receiveShadow = true; scene.add(box);
      var rover = makeRover(T, th.accent); rover.group.scale.set(0.9, 0.8, 0.9); scene.add(rover.group);
      var zoneSlow = new T.Mesh(new T.PlaneGeometry(1, 1), decal(new T.MeshStandardMaterial({ color: 0xc98a12, transparent: true, opacity: 0.35 }), 2));
      var zoneStop = new T.Mesh(new T.PlaneGeometry(1, 1), decal(new T.MeshStandardMaterial({ color: 0xc2412d, transparent: true, opacity: 0.4 }), 2));
      scene.add(zoneSlow); scene.add(zoneStop);
      var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(new Float32Array(61 * 6), 3));
      var beams = new T.LineSegments(geo, new T.LineBasicMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.55 }));
      scene.add(beams);
      var hit = new T.Mesh(new T.SphereGeometry(0.03, 16, 12), new T.MeshStandardMaterial({ color: 0xc2412d, emissive: 0xc2412d, emissiveIntensity: 0.8 }));
      scene.add(hit);
      return { rover: rover, beams: beams, hit: hit, zoneSlow: zoneSlow, zoneStop: zoneStop };
    },
    update3d: function (h, s) {
      var A = spAt(s), r = A.r, y = s.y0, z = 0.33, sc = r.scan;
      h.rover.group.position.set(r.x - 0.07, y, 0); h.rover.wheels.forEach(function (w) { w.rotation.y = r.x / h.rover.radius; });
      var pos = h.beams.geometry.attributes.position, n = sc.ranges.length;
      for (var i = 0; i < 61; i++) {
        if (i < n) { var a = F(sc.amin + F(i * sc.inc)), d = sc.ranges[i]; pos.setXYZ(2 * i, r.x, y, z); pos.setXYZ(2 * i + 1, r.x + d * Math.cos(a), y + d * Math.sin(a), z); }
        else { pos.setXYZ(2 * i, r.x, y, z); pos.setXYZ(2 * i + 1, r.x, y, z); }
      }
      pos.needsUpdate = true; h.beams.geometry.computeBoundingSphere();
      if (r.near.beam >= 0) { var b = r.near.beam, aa = F(sc.amin + F(b * sc.inc)), dd = sc.ranges[b]; h.hit.visible = true; h.hit.position.set(r.x + dd * Math.cos(aa), y + dd * Math.sin(aa), z); }
      else h.hit.visible = false;
      h.zoneStop.scale.set(SP_STOP, 2 * s.half, 1); h.zoneStop.position.set(r.x + SP_STOP / 2, y, 0.003);
      h.zoneSlow.scale.set(SP_SLOW - SP_STOP, 2 * s.half, 1); h.zoneSlow.position.set(r.x + (SP_STOP + SP_SLOW) / 2, y, 0.003);
    }
  };

  // ---- lesson 13.3: the office as a Gazebo world, and the rover driving a square in it ----
  // gzBlocks merges the map's wall cells into boxes exactly as the lesson's world.cpp does.
  // GZ_TRUE is the rover's true pose (time, x, y, heading) recorded from Gazebo every 0.1 s by the
  // lesson's drive.cpp in trace mode: [0] without deceleration limits, [1] with them. gzIdeal is the
  // lesson's ideal.cpp, which matches Gazebo's odometry to the last digit printed.
  var GZ_TRUE = [
    "0.100,1.0000,0.8000,-0.0000;0.200,1.0049,0.8000,-0.0000;0.300,1.0199,0.8000,-0.0000;0.400,1.0448,0.8000,-0.0000;0.500,1.0798,0.8000,-0.0000;0.600,1.1247,0.8000,-0.0000;0.700,1.1747,0.8000,-0.0000;0.800,1.2247,0.8000,-0.0000;0.900,1.2747,0.8000,-0.0000;1.000,1.3247,0.8000,-0.0000;1.100,1.3747,0.8000,-0.0000;1.200,1.4247,0.8000,-0.0000;1.300,1.4747,0.8000,-0.0000;1.400,1.5247,0.8000,-0.0000;1.500,1.5747,0.8000,-0.0000;1.600,1.6247,0.8000,-0.0000;1.700,1.6747,0.8000,-0.0000;1.800,1.7247,0.8000,-0.0000;1.900,1.7747,0.8000,-0.0000;2.000,1.8247,0.8000,-0.0000;2.100,1.8747,0.8000,-0.0000;2.200,1.8892,0.8000,0.0106;2.300,1.8903,0.8000,0.0555;2.400,1.8922,0.8002,0.1303;2.500,1.8946,0.8006,0.2286;2.600,1.8970,0.8013,0.3286;2.700,1.8993,0.8023,0.4286;2.800,1.9015,0.8034,0.5286;2.900,1.9036,0.8048,0.6286;3.000,1.9056,0.8063,0.7286;3.100,1.9074,0.8081,0.8286;3.200,1.9090,0.8100,0.9286;3.300,1.9104,0.8121,1.0286;3.400,1.9115,0.8143,1.1286;3.500,1.9125,0.8166,1.2286;3.600,1.9132,0.8190,1.3286;3.671,1.9136,0.8207,1.3996;3.771,1.9143,0.8258,1.4070;3.871,1.9168,0.8405,1.4070;3.971,1.9208,0.8651,1.4070;4.071,1.9265,0.8996,1.4070;4.171,1.9339,0.9440,1.4070;4.271,1.9420,0.9933,1.4070;4.371,1.9502,1.0426,1.4070;4.471,1.9583,1.0919,1.4070;4.571,1.9665,1.1413,1.4070;4.671,1.9746,1.1906,1.4070;4.771,1.9828,1.2399,1.4070;4.871,1.9909,1.2893,1.4070;4.971,1.9991,1.3386,1.4070;5.071,2.0072,1.3879,1.4070;5.171,2.0154,1.4373,1.4070;5.271,2.0236,1.4866,1.4070;5.371,2.0317,1.5359,1.4070;5.471,2.0399,1.5853,1.4070;5.571,2.0480,1.6346,1.4070;5.671,2.0562,1.6839,1.4070;5.771,2.0568,1.6983,1.4215;5.871,2.0570,1.6995,1.4664;5.971,2.0571,1.7013,1.5412;6.071,2.0570,1.7038,1.6395;6.171,2.0567,1.7063,1.7395;6.271,2.0562,1.7087,1.8395;6.371,2.0554,1.7111,1.9395;6.471,2.0544,1.7134,2.0395;6.571,2.0532,1.7155,2.1395;6.671,2.0517,1.7176,2.2395;6.771,2.0501,1.7194,2.3395;6.871,2.0482,1.7211,2.4395;6.971,2.0463,1.7227,2.5395;7.071,2.0441,1.7240,2.6395;7.171,2.0419,1.7251,2.7395;7.242,2.0402,1.7257,2.8105;7.342,2.0354,1.7273,2.8173;7.442,2.0212,1.7320,2.8173;7.542,1.9976,1.7400,2.8173;7.642,1.9645,1.7511,2.8173;7.742,1.9218,1.7655,2.8173;7.842,1.8745,1.7814,2.8173;7.942,1.8271,1.7973,2.8173;8.042,1.7797,1.8132,2.8173;8.142,1.7323,1.8292,2.8173;8.242,1.6849,1.8451,2.8173;8.342,1.6375,1.8610,2.8173;8.442,1.5901,1.8770,2.8173;8.542,1.5427,1.8929,2.8173;8.642,1.4953,1.9088,2.8173;8.742,1.4479,1.9248,2.8173;8.842,1.4005,1.9407,2.8173;8.942,1.3531,1.9566,2.8173;9.042,1.3057,1.9726,2.8173;9.142,1.2583,1.9885,2.8173;9.242,1.2109,2.0044,2.8173;9.342,1.2036,2.0045,2.8080;9.442,1.2026,2.0049,2.8528;9.542,1.2008,2.0053,2.9277;9.642,1.1983,2.0057,3.0259;9.742,1.1958,2.0059,3.1259;9.842,1.1933,2.0058,-3.0573;9.942,1.1909,2.0055,-2.9573;10.042,1.1884,2.0049,-2.8573;10.142,1.1861,2.0039,-2.7576;10.242,1.1848,2.0022,-2.6656;10.342,1.1835,1.9927,-2.6004;10.442,1.1807,1.9807,-2.5048;10.542,1.1789,1.9710,-2.4051;10.642,1.1771,1.9639,-2.3054;10.742,1.1756,1.9598,-2.2055;10.813,1.1746,1.9582,-2.1346;10.913,1.1719,1.9539,-2.1283;11.013,1.1640,1.9412,-2.1283;11.113,1.1508,1.9200,-2.1283;11.213,1.1323,1.8904,-2.1283;11.313,1.1085,1.8522,-2.1283;11.413,1.0821,1.8098,-2.1283;11.513,1.0556,1.7674,-2.1283;11.613,1.0292,1.7249,-2.1283;11.713,1.0027,1.6825,-2.1283;11.813,0.9762,1.6401,-2.1283;11.913,0.9498,1.5977,-2.1283;12.013,0.9233,1.5552,-2.1283;12.113,0.8969,1.5128,-2.1283;12.213,0.8704,1.4704,-2.1283;12.313,0.8440,1.4279,-2.1283;12.413,0.8175,1.3855,-2.1283;12.513,0.7911,1.3431,-2.1283;12.613,0.7646,1.3007,-2.1283;12.713,0.7381,1.2582,-2.1283;12.813,0.7117,1.2158,-2.1283;12.913,0.7071,1.2050,-2.1149;13.013,0.7065,1.2040,-2.0701;13.113,0.7057,1.2023,-1.9952;13.213,0.7048,1.2001,-1.8969;13.313,0.7041,1.1977,-1.7969;13.413,0.7037,1.1952,-1.6969;13.513,0.7035,1.1927,-1.5969;13.613,0.7035,1.1902,-1.4969;13.713,0.7038,1.1877,-1.3969;13.813,0.7044,1.1853,-1.2969;13.913,0.7052,1.1829,-1.1969;14.013,0.7062,1.1806,-1.0969;14.113,0.7075,1.1785,-0.9969;14.213,0.7089,1.1764,-0.8969;14.313,0.7106,1.1746,-0.7969;14.384,0.7118,1.1733,-0.7259;14.484,0.7120,1.1732,-0.7198;14.584,0.7120,1.1732,-0.7198;14.684,0.7120,1.1732,-0.7198;14.784,0.7120,1.1732,-0.7198;14.884,0.7120,1.1732,-0.7198;14.984,0.7120,1.1732,-0.7198;15.084,0.7120,1.1732,-0.7198;15.184,0.7120,1.1732,-0.7198;15.284,0.7120,1.1732,-0.7198;15.384,0.7120,1.1732,-0.7198",
    "0.100,1.0000,0.8000,-0.0000;0.200,1.0049,0.8000,-0.0000;0.300,1.0199,0.8000,-0.0000;0.400,1.0448,0.8000,-0.0000;0.500,1.0798,0.8000,-0.0000;0.600,1.1247,0.8000,-0.0000;0.700,1.1747,0.8000,-0.0000;0.800,1.2247,0.8000,-0.0000;0.900,1.2747,0.8000,-0.0000;1.000,1.3247,0.8000,-0.0000;1.100,1.3747,0.8000,-0.0000;1.200,1.4247,0.8000,-0.0000;1.300,1.4747,0.8000,-0.0000;1.400,1.5247,0.8000,-0.0000;1.500,1.5747,0.8000,-0.0000;1.600,1.6247,0.8000,-0.0000;1.700,1.6747,0.8000,-0.0000;1.800,1.7247,0.8000,-0.0000;1.900,1.7747,0.8000,-0.0000;2.000,1.8247,0.8000,-0.0000;2.100,1.8747,0.8000,-0.0000;2.200,1.9202,0.8002,0.0148;2.300,1.9563,0.8014,0.0597;2.400,1.9831,0.8039,0.1345;2.500,2.0003,0.8070,0.2328;2.600,2.0076,0.8090,0.3328;2.700,2.0099,0.8100,0.4328;2.800,2.0121,0.8111,0.5328;2.900,2.0142,0.8125,0.6328;3.000,2.0162,0.8141,0.7328;3.100,2.0179,0.8158,0.8328;3.200,2.0195,0.8178,0.9328;3.300,2.0209,0.8198,1.0328;3.400,2.0221,0.8220,1.1328;3.500,2.0230,0.8244,1.2328;3.600,2.0238,0.8267,1.3328;3.671,2.0241,0.8285,1.4038;3.771,2.0249,0.8355,1.4890;3.871,2.0257,0.8518,1.5441;3.971,2.0260,0.8774,1.5693;4.071,2.0260,0.9124,1.5710;4.171,2.0260,0.9573,1.5710;4.271,2.0260,1.0073,1.5710;4.371,2.0260,1.0573,1.5710;4.471,2.0260,1.1073,1.5710;4.571,2.0259,1.1573,1.5710;4.671,2.0259,1.2073,1.5710;4.771,2.0259,1.2573,1.5710;4.871,2.0259,1.3073,1.5710;4.971,2.0259,1.3573,1.5710;5.071,2.0259,1.4073,1.5710;5.171,2.0259,1.4573,1.5710;5.271,2.0259,1.5073,1.5710;5.371,2.0259,1.5573,1.5710;5.471,2.0259,1.6073,1.5710;5.571,2.0258,1.6573,1.5710;5.671,2.0258,1.7073,1.5710;5.771,2.0256,1.7528,1.5858;5.871,2.0244,1.7889,1.6307;5.971,2.0219,1.8157,1.7055;6.071,2.0188,1.8329,1.8038;6.171,2.0168,1.8402,1.9038;6.271,2.0159,1.8425,2.0038;6.371,2.0147,1.8447,2.1038;6.471,2.0133,1.8468,2.2038;6.571,2.0117,1.8488,2.3038;6.671,2.0100,1.8505,2.4038;6.771,2.0080,1.8521,2.5038;6.871,2.0060,1.8535,2.6038;6.971,2.0038,1.8547,2.7038;7.071,2.0014,1.8556,2.8038;7.171,1.9991,1.8563,2.9038;7.242,1.9973,1.8567,2.9748;7.342,1.9903,1.8575,3.0600;7.442,1.9740,1.8583,3.1151;7.542,1.9484,1.8586,3.1403;7.642,1.9134,1.8586,-3.1412;7.742,1.8685,1.8585,-3.1412;7.842,1.8185,1.8585,-3.1412;7.942,1.7685,1.8585,-3.1412;8.042,1.7185,1.8585,-3.1412;8.142,1.6685,1.8585,-3.1412;8.242,1.6185,1.8584,-3.1412;8.342,1.5685,1.8584,-3.1412;8.442,1.5185,1.8584,-3.1412;8.542,1.4685,1.8584,-3.1412;8.642,1.4185,1.8584,-3.1412;8.742,1.3685,1.8583,-3.1412;8.842,1.3185,1.8583,-3.1412;8.942,1.2685,1.8583,-3.1412;9.042,1.2185,1.8583,-3.1412;9.142,1.1685,1.8583,-3.1412;9.242,1.1185,1.8582,-3.1412;9.342,1.0730,1.8580,-3.1263;9.442,1.0369,1.8568,-3.0815;9.542,1.0101,1.8543,-3.0066;9.642,0.9929,1.8512,-2.9084;9.742,0.9856,1.8492,-2.8084;9.842,0.9833,1.8482,-2.7084;9.942,0.9811,1.8471,-2.6084;10.042,0.9790,1.8457,-2.5084;10.142,0.9770,1.8441,-2.4084;10.242,0.9753,1.8424,-2.3084;10.342,0.9737,1.8404,-2.2084;10.442,0.9723,1.8383,-2.1084;10.542,0.9711,1.8361,-2.0084;10.642,0.9702,1.8338,-1.9084;10.742,0.9695,1.8314,-1.8084;10.813,0.9691,1.8297,-1.7374;10.913,0.9683,1.8227,-1.6522;11.013,0.9675,1.8064,-1.5971;11.113,0.9672,1.7808,-1.5719;11.213,0.9673,1.7458,-1.5702;11.313,0.9673,1.7008,-1.5702;11.413,0.9673,1.6508,-1.5702;11.513,0.9673,1.6008,-1.5702;11.613,0.9674,1.5508,-1.5702;11.713,0.9674,1.5008,-1.5702;11.813,0.9674,1.4508,-1.5702;11.913,0.9675,1.4008,-1.5702;12.013,0.9675,1.3508,-1.5702;12.113,0.9675,1.3008,-1.5702;12.213,0.9676,1.2508,-1.5702;12.313,0.9676,1.2008,-1.5702;12.413,0.9676,1.1508,-1.5702;12.513,0.9677,1.1008,-1.5702;12.613,0.9677,1.0508,-1.5702;12.713,0.9677,1.0008,-1.5702;12.813,0.9677,0.9508,-1.5702;12.913,0.9680,0.9054,-1.5553;13.013,0.9692,0.8693,-1.5105;13.113,0.9717,0.8425,-1.4356;13.213,0.9748,0.8252,-1.3374;13.313,0.9768,0.8180,-1.2374;13.413,0.9778,0.8157,-1.1374;13.513,0.9789,0.8134,-1.0374;13.613,0.9803,0.8114,-0.9374;13.713,0.9819,0.8094,-0.8374;13.813,0.9837,0.8076,-0.7374;13.913,0.9856,0.8061,-0.6374;14.013,0.9877,0.8047,-0.5374;14.113,0.9899,0.8035,-0.4374;14.213,0.9922,0.8026,-0.3374;14.313,0.9946,0.8018,-0.2374;14.384,0.9963,0.8015,-0.1664;14.484,0.9984,0.8012,-0.0812;14.584,0.9998,0.8012,-0.0261;14.684,1.0004,0.8011,-0.0009;14.784,1.0005,0.8011,0.0008;14.884,1.0005,0.8011,0.0008;14.984,1.0005,0.8011,0.0008;15.084,1.0005,0.8011,0.0008;15.184,1.0005,0.8011,0.0008;15.284,1.0005,0.8011,0.0008;15.384,1.0005,0.8011,0.0008"
  ];
  var GZ_START = [1.0, 0.8], GZ_PI = 3.14159265358979323846;
  function gzBlocks() {
    if (gzBlocks.out) return gzBlocks.out;
    var done = [], open = [];
    for (var r = 0; r < OF_ROWS; r++) {
      var row = OFFICE[r], runs = [], c = 0;
      while (c < row.length) { if (row[c] !== "#") { c++; continue; } var st = c; while (c < row.length && row[c] === "#") c++; runs.push({ c0: st, c1: c, r0: r, r1: r + 1 }); }
      var next = [];
      runs.forEach(function (run) {
        for (var i = 0; i < open.length; i++) { var b = open[i]; if (b.c0 === run.c0 && b.c1 === run.c1 && b.r1 === r) { b.r1 = r + 1; next.push(b); open[i] = { c0: -1 }; return; } }
        next.push(run);
      });
      open.forEach(function (b) { if (b.c0 >= 0) done.push(b); });
      open = next;
    }
    open.forEach(function (b) { done.push(b); });
    gzBlocks.out = done.map(function (b) {
      var sx = (b.c1 - b.c0) * OF_CELL, sy = (b.r1 - b.r0) * OF_CELL;
      return { x: b.c0 * OF_CELL + sx / 2, y: (OF_ROWS - b.r1) * OF_CELL + sy / 2, sx: sx, sy: sy };
    });
    return gzBlocks.out;
  }
  function gzTrue(lim) {
    if (!gzTrue.c) gzTrue.c = {};
    if (gzTrue.c[lim]) return gzTrue.c[lim];
    gzTrue.c[lim] = GZ_TRUE[lim].split(";").map(function (r) { var a = r.split(",").map(Number); return { t: a[0], x: a[1], y: a[2], h: a[3] }; });
    return gzTrue.c[lim];
  }
  function gzIdeal(lim) {   // the pose from the wheels, at the same moments as the recording
    if (!gzIdeal.c) gzIdeal.c = {};
    if (gzIdeal.c[lim]) return gzIdeal.c[lim];
    var x = 0, y = 0, h = 0, v = 0, w = 0, vc = 0, wc = 0, dec = lim ? 1.0 : 1e9, tdec = lim ? 3.0 : 1e9, dt = 0.001, t = 0, out = [];
    function drive(nv, nw, seconds) {
      var steps = Math.round(seconds / dt);
      while (steps > 0) {
        var now = Math.min(100, steps);
        for (var i = 0; i < now; i++) {
          v = Math.min(Math.max(vc, v - dec * dt), v + 1.0 * dt); w = Math.min(Math.max(wc, w - tdec * dt), w + 3.0 * dt);
          vc = nv; wc = nw;
          x += v * Math.cos(h) * dt; y += v * Math.sin(h) * dt; h += w * dt;
        }
        steps -= now; t += now * dt;
        out.push({ t: t, x: GZ_START[0] + x, y: GZ_START[1] + y, h: h });
      }
    }
    drive(0, 0, 0.1);
    for (var k = 0; k < 4; k++) { drive(0.5, 0, 2.0); drive(0, 1, GZ_PI / 2); }
    drive(0, 0, 1.0);
    gzIdeal.c[lim] = out; return out;
  }
  function gzAt(s) {
    var tr = gzTrue(s.limits), id = gzIdeal(s.limits), n = tr.length, f = s.t * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i;
    if (s.t >= 1) { i = n - 2; u = 1; }
    function mix(a, b) { var dh = Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)); return { t: a.t + (b.t - a.t) * u, x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, h: a.h + dh * u }; }
    var T = mix(tr[i], tr[i + 1]), O = mix(id[i], id[i + 1]);
    var dh = Math.atan2(Math.sin(T.h - O.h), Math.cos(T.h - O.h));
    return { tr: tr, id: id, k: i + u, T: T, O: O, gap: Math.hypot(T.x - O.x, T.y - O.y), dh: dh };
  }
  function gzDeg(h) { var d = Math.atan2(Math.sin(h), Math.cos(h)) * 180 / GZ_PI; return (Math.abs(d) < 0.05 ? 0 : d).toFixed(1); }
  var GZ_TINTS = [0x8a6f4e, 0x5f7f8f, 0x7f6a8f, 0x6f8a5a, 0x9a5f55, 0x55808a];
  S.gzworld = {
    title: "The office in Gazebo: where the wheels say the rover is, and where it is",
    animate: true,
    aspect: 0.5,
    duration: function () { return 9000; },
    camera3d: { position: [-0.4, -1.4, 3.4], target: [1.6, 1.4, 0] },
    zoom: [1.0, 16],
    controls: [
      { key: "limits", label: "deceleration limits (0 off: stops at once, 1 on)", min: 0, max: 1, step: 1, value: 1 },
      { key: "boxes", label: "colour each SDF box (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var A = gzAt(s), T = A.T, O = A.O;
      return "sim t = " + T.t.toFixed(1) + " s &nbsp; true (" + T.x.toFixed(3) + ", " + T.y.toFixed(3) + ") " + gzDeg(T.h) + "° &nbsp; from the wheels (" + O.x.toFixed(3) + ", " + O.y.toFixed(3) + ") " + gzDeg(O.h) + "°" +
        " &nbsp; apart <b>" + (A.gap * 100).toFixed(1) + " cm</b>, <b>" + Math.abs(A.dh * 180 / GZ_PI).toFixed(1) + "°</b> &nbsp; " + gzBlocks().length + " boxes for " + 245 + " wall cells";
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = gzAt(s), blocks = gzBlocks(), lw = w * 0.52, pad = 10, u = Math.min((lw - 2 * pad) / 10, (h - 2 * pad) / 6);
      function X(x) { return pad + x * u; } function Y(y) { return pad + (6 - y) * u; }
      ctx.fillStyle = th.card; ctx.fillRect(X(0), Y(6), 10 * u, 6 * u);
      blocks.forEach(function (b, i) {
        ctx.fillStyle = s.boxes ? "#" + GZ_TINTS[i % GZ_TINTS.length].toString(16).padStart(6, "0") : th.dim;
        ctx.fillRect(X(b.x - b.sx / 2), Y(b.y + b.sy / 2), b.sx * u, b.sy * u);
        if (s.boxes) { ctx.strokeStyle = th.ink; ctx.lineWidth = 1; ctx.strokeRect(X(b.x - b.sx / 2), Y(b.y + b.sy / 2), b.sx * u, b.sy * u); }
      });
      var zx0 = 0.55, zy0 = 0.45, zs = 1.95;
      ctx.strokeStyle = th.accent; ctx.lineWidth = 1.5; ctx.strokeRect(X(zx0), Y(zy0 + zs), zs * u, zs * u);
      ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(X(A.T.x), Y(A.T.y), 3, 0, 7); ctx.fill();
      // the zoomed square: the true path, the wheels' path, both robots
      var zx = lw + 16, zw = w - zx - 8, U = Math.min(zw, h - 20) / zs;
      function ZX(x) { return zx + (x - zx0) * U; } function ZY(y) { return 10 + (zy0 + zs - y) * U; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(ZX(zx0), ZY(zy0 + zs), zs * U, zs * U);
      blocks.forEach(function (b) {
        var x0 = Math.max(zx0, b.x - b.sx / 2), x1 = Math.min(zx0 + zs, b.x + b.sx / 2), y0 = Math.max(zy0, b.y - b.sy / 2), y1 = Math.min(zy0 + zs, b.y + b.sy / 2);
        if (x1 > x0 && y1 > y0) { ctx.fillStyle = th.dim; ctx.fillRect(ZX(x0), ZY(y1), (x1 - x0) * U, (y1 - y0) * U); }
      });
      function path(list, upto, col, dash) {
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(dash ? [5, 4] : []); ctx.beginPath();
        for (var i = 0; i <= Math.min(list.length - 1, Math.ceil(upto)); i++) { var p = list[i]; if (i === 0) ctx.moveTo(ZX(p.x), ZY(p.y)); else ctx.lineTo(ZX(p.x), ZY(p.y)); }
        ctx.stroke(); ctx.setLineDash([]);
      }
      path(A.id, A.k, th.dim, true); path(A.tr, A.k, th.accent, false);
      function robot(p, col, fill) {
        ctx.save(); ctx.translate(ZX(p.x), ZY(p.y)); ctx.rotate(-p.h);
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.globalAlpha = fill ? 0.85 : 1;
        if (fill) { ctx.fillStyle = col; ctx.fillRect(-0.25 * U, -0.15 * U, 0.5 * U, 0.3 * U); } else { ctx.setLineDash([4, 3]); ctx.strokeRect(-0.25 * U, -0.15 * U, 0.5 * U, 0.3 * U); ctx.setLineDash([]); }
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0.3 * U, 0); ctx.stroke();
        ctx.restore(); ctx.globalAlpha = 1;
      }
      robot(A.O, th.dim, false); robot(A.T, th.accent, true);
      ctx.fillStyle = th.dim; ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left";
      ctx.fillText("solid: true path (Gazebo)   dashed: from the wheels", zx, h - 4);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(40, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.set(5, 3, -0.001); scene.add(floor);
      var plain = new T.MeshStandardMaterial({ color: th.dark ? 0x5b616a : 0xd6d1c7, roughness: 0.85 }), boxes = [];
      gzBlocks().forEach(function (b, i) {
        var tint = new T.MeshStandardMaterial({ color: GZ_TINTS[i % GZ_TINTS.length], roughness: 0.8 });
        var m = new T.Mesh(new T.BoxGeometry(b.sx, b.sy, 0.5), plain); m.position.set(b.x, b.y, 0.25); m.castShadow = m.receiveShadow = true;
        m.userData = { plain: plain, tint: tint }; scene.add(m); boxes.push(m);
      });
      var rover = makeRover(T, th.accent); rover.group.scale.set(0.9, 0.85, 0.9); scene.add(rover.group);
      var ghost = new T.Mesh(new T.BoxGeometry(0.5, 0.3, 0.12), new T.MeshStandardMaterial({ color: new T.Color(th.dark ? "#c9ced6" : "#5f5b53"), transparent: true, opacity: 0.35, depthWrite: false }));
      scene.add(ghost);
      function line(col, dashed) {
        var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(200 * 3), 3));
        var mat = dashed ? new T.LineDashedMaterial({ color: col, dashSize: 0.06, gapSize: 0.04 }) : new T.LineBasicMaterial({ color: col });
        var l = new T.Line(g, mat); scene.add(l); return l;
      }
      return { boxes: boxes, rover: rover, ghost: ghost, truePath: line(new T.Color(th.accent), false), wheelPath: line(new T.Color(th.dark ? "#c9ced6" : "#5f5b53"), true) };
    },
    update3d: function (h, s) {
      var A = gzAt(s), Tp = A.T, O = A.O;
      h.boxes.forEach(function (m) { m.material = s.boxes ? m.userData.tint : m.userData.plain; });
      h.rover.group.position.set(Tp.x, Tp.y, 0); h.rover.group.rotation.z = Tp.h;
      h.ghost.position.set(O.x, O.y, 0.32); h.ghost.rotation.z = O.h;
      function fill(l, list) {
        var pos = l.geometry.attributes.position, n = Math.min(list.length, Math.ceil(A.k) + 1);
        for (var i = 0; i < n; i++) pos.setXYZ(i, list[i].x, list[i].y, 0.01);
        pos.needsUpdate = true; l.geometry.setDrawRange(0, n); l.geometry.computeBoundingSphere();
        if (l.computeLineDistances) l.computeLineDistances();
      }
      fill(h.truePath, A.tr); fill(h.wheelPath, A.id);
    }
  };

  // ---- lesson 13.4: safety layers between the planner and the motors ----
  // sfRun repeats the lesson's program tick by tick (20 a second, 23 s): the planner's bugs, the
  // watchdog, the guard, the smoother, the collision monitor and the e-stop latch in the lesson's
  // order (or the e-stop before the smoother), the motor board with its own 0.2 s timeout, and the
  // variants of the tasks: a closed loop smoother, a slow zone that caps rather than scales.
  var SF_DT = 0.05, SF_N = 461, SF_PERSON = 4.8;
  function sfRun(o) {   // o: timeout, estopFirst, closed, cap
    var key = [o.timeout, o.estopFirst, o.closed, o.cap].join("|"); if (!sfRun.c) sfRun.c = {}; if (sfRun.c[key]) return sfRun.c[key];
    var wdLast = { v: 0, w: 0 }, wdT = -1e9, smOut = 0, latched = false, bv = 0, bTarget = 0, bLast = 0, x = 0, out = [];
    function r2(v) { return Math.round(v * 1e9) / 1e9; }
    for (var k = 0; k < SF_N; k++) {
      var t = k * SF_DT, near = (t >= 9.0 && t < 13.0) ? SF_PERSON - x : 1e9, pressed = t >= 15.0 && t < 16.0, reset = t >= 18.0 && t < 18.1;
      var plan = 0.5; if (t >= 2.0 && t < 2.5) plan = 3.0; if (t >= 4.0 && t < 4.2) plan = NaN; if (t >= 6.0 && t < 7.5) plan = null;
      var alive = t < 21.0, acts = [], sent = null, layers = { watchdog: 0, guard: 0, smoother: 0, collision: 0, estop: 0, board: 0 };
      if (alive) {
        if (plan !== null) { wdLast = { v: plan }; wdT = t; }
        var c = wdLast.v;
        if (t - wdT > o.timeout) { acts.push("watchdog: no command for " + Math.floor((t - wdT) * 1000 + 0.5) + " ms"); c = 0; layers.watchdog = 1; }
        // the guard
        if (!isFinite(c)) { acts.push("guard: not a number"); c = 0; layers.guard = 1; }
        else { var cl = Math.min(0.5, Math.max(-0.5, c)); if (cl !== c) { acts.push("guard: limited to " + cl.toFixed(2) + " m/s"); layers.guard = 1; } c = cl; }
        var estop = function (c) {
          if (pressed) latched = true;
          if (latched && reset && !pressed) latched = false;
          if (latched) { acts.push("e-stop: " + (pressed ? "pressed" : "latched until reset")); layers.estop = 1; return 0; }
          return c;
        };
        if (o.estopFirst) c = estop(c);
        var base = o.closed ? bv : smOut, sv = Math.min(base + 0.5 * SF_DT, Math.max(base - 1.0 * SF_DT, c));
        if (Math.abs(sv - c) > 1e-9) { acts.push("smoother: ramping"); layers.smoother = 1; }
        smOut = sv; c = sv;
        if (c > 0) {
          if (near < 0.4) { acts.push("collision: stop zone"); c = 0; layers.collision = 1; }
          else if (near < 1.0) {
            if (!o.cap) { acts.push("collision: slow zone"); c = c * 0.4; layers.collision = 1; }
            else if (c > 0.5 * 0.4) { acts.push("collision: slow zone"); c = 0.5 * 0.4; layers.collision = 1; }
          }
        }
        if (!o.estopFirst) c = estop(c);
        sent = c; bTarget = c; bLast = t;
      }
      var timedOut = t - bLast > 0.2, want = timedOut ? 0 : bTarget;
      bv = Math.min(bv + 2.0 * SF_DT, Math.max(bv - 2.0 * SF_DT, want));
      if (timedOut) { acts.push("motor board: no command for " + Math.floor((t - bLast) * 1000 + 0.5) + " ms"); layers.board = 1; }
      out.push({ t: t, plan: plan, sent: sent, v: bv, x: x, acted: acts.join("; "), layers: layers, near: near < 1e8 ? near : null, latched: latched });
      x += bv * SF_DT;
    }
    sfRun.c[key] = out; return out;
  }
  function sfTable(run) {   // the program's printout, to check the port against it
    var lines = ["    t  planner  sent   speed     x  what acted"], last = null;
    function f(v, w) { var s = v.toFixed(2); while (s.length < w) s = " " + s; return s; }
    function pad(s, w) { while (s.length < w) s = " " + s; return s; }
    run.forEach(function (r, k) {
      var plan = r.plan === null ? pad("-", 7) : (isNaN(r.plan) ? pad("nan", 7) : f(r.plan, 7));
      var key = (r.plan === null ? "-" : (isNaN(r.plan) ? "nan" : r.plan.toFixed(6))) + "|" + r.acted.split(" for ")[0];
      if (key !== last || k % 40 === 0) {
        lines.push(f(r.t, 5) + "  " + plan + "  " + (r.sent === null ? pad("-", 5) : f(r.sent, 5)) + "  " + f(r.v, 5) + "  " + f(r.x, 5) + "  " + r.acted);
        last = key;
      }
    });
    return lines.join("\n");
  }
  var SF_ROWS = [["planner", null], ["watchdog", "watchdog"], ["guard", "guard"], ["smoother", "smoother"], ["collision", "collision"], ["e-stop", "estop"], ["motor board", "board"]];
  function sfAt(s) { var o = { timeout: s.timeout, estopFirst: s.estop, closed: s.closed, cap: s.cap }, run = sfRun(o), k = Math.min(SF_N - 1, Math.floor(s.t * (SF_N - 1) + 1e-9)); return { run: run, r: run[k], k: k }; }
  S.safety = {
    title: "Safety layers: what each one did, and when",
    animate: true,
    aspect: 0.5,
    duration: function () { return 23000 / 2; },
    camera3d: { position: [1.0, -3.2, 2.2], target: [3.6, 0, 0.3] },
    zoom: [1.2, 16],
    controls: [
      { key: "timeout", label: "watchdog timeout", min: 0.25, max: 2.0, step: 0.25, value: 0.5, digits: 2, unit: "s" },
      { key: "estop", label: "e-stop (0 last, 1 before the smoother)", min: 0, max: 1, step: 1, value: 0 },
      { key: "closed", label: "smoother starts from (0 its last output, 1 the measured speed)", min: 0, max: 1, step: 1, value: 0 },
      { key: "cap", label: "slow zone (0 scales by 0.4, 1 caps at 0.2 m/s)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var A = sfAt(s), r = A.r;
      return "t = " + r.t.toFixed(2) + " s &nbsp; planner <b>" + (r.plan === null ? "silent" : (isNaN(r.plan) ? "NaN" : r.plan.toFixed(2))) + "</b> &nbsp; sent <b>" + (r.sent === null ? "nothing (computer frozen)" : r.sent.toFixed(2)) + "</b> &nbsp; wheels <b>" + r.v.toFixed(2) + " m/s</b> &nbsp; x " + r.x.toFixed(2) + " m" + (r.acted ? " &nbsp; " + r.acted : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = sfAt(s), run = A.run, r = A.r, lx = 92, gw = w - lx - 12, top = 12, rowH = Math.min(22, (h * 0.62 - top) / SF_ROWS.length);
      function TX(t) { return lx + t / 23 * gw; }
      ctx.font = "11px ui-monospace, Menlo, monospace"; ctx.textBaseline = "middle"; ctx.textAlign = "right";
      SF_ROWS.forEach(function (row, i) {
        var y = top + i * rowH;
        ctx.fillStyle = th.dim; ctx.fillText(row[0], lx - 8, y + rowH / 2);
        ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(lx, y + 2, gw, rowH - 4);
        for (var k = 0; k <= A.k; k++) {
          var q = run[k], on = row[1] ? q.layers[row[1]] : (q.plan === null || (q.plan !== null && (isNaN(q.plan) || q.plan > 0.5)));
          if (on) { ctx.fillStyle = row[1] ? (row[1] === "smoother" ? "#c98a12" : "#c2412d") : th.dim; ctx.fillRect(TX(q.t), y + 3, Math.max(1, TX(SF_DT) - TX(0)), rowH - 6); }
        }
      });
      // speed against time: what was sent, and what the wheels did
      var gy = top + SF_ROWS.length * rowH + 10, gh = h * 0.95 - gy - 50;
      function GY(v) { return gy + gh - v / 0.55 * gh; }
      ctx.strokeStyle = th.line; ctx.strokeRect(lx, gy, gw, gh);
      ctx.textAlign = "right"; ctx.fillStyle = th.dim; ctx.fillText("speed", lx - 8, gy + gh / 2);
      ctx.fillText("0.5", lx - 8, GY(0.5));
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.beginPath();
      for (var k = 0; k <= A.k; k++) { var q = run[k]; if (k === 0) ctx.moveTo(TX(q.t), GY(q.v)); else ctx.lineTo(TX(q.t), GY(q.v)); }
      ctx.stroke();
      ctx.strokeStyle = th.dim; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); var on = false;
      for (var k2 = 0; k2 <= A.k; k2++) { var q2 = run[k2]; if (q2.sent === null) { on = false; continue; } if (!on) { ctx.moveTo(TX(q2.t), GY(q2.sent)); on = true; } else ctx.lineTo(TX(q2.t), GY(q2.sent)); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = th.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(TX(r.t), top); ctx.lineTo(TX(r.t), gy + gh); ctx.stroke();
      ctx.textAlign = "center"; ctx.fillStyle = th.dim;
      for (var tt = 0; tt <= 22; tt += 2) ctx.fillText(tt + " s", TX(tt), gy + gh + 10);
      // the corridor: the robot, and the person while they are there
      var cy = h - 18, u = gw / 8;
      ctx.strokeStyle = th.line; ctx.beginPath(); ctx.moveTo(lx, cy + 8); ctx.lineTo(lx + gw, cy + 8); ctx.stroke();
      ctx.fillStyle = th.ink; ctx.fillRect(lx + r.x * u - 0.5 * u, cy - 4, 0.5 * u, 10);
      if (r.near !== null) { ctx.fillStyle = "#c2412d"; ctx.beginPath(); ctx.arc(lx + SF_PERSON * u, cy, 6, 0, 7); ctx.fill(); }
      ctx.textAlign = "right"; ctx.fillStyle = th.dim; ctx.fillText("corridor", lx - 8, cy);
      ctx.textBaseline = "alphabetic";
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTrack(T, th, 8));
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var mat = new T.MeshStandardMaterial({ color: 0x3a5f8a, roughness: 0.7 }), skin = new T.MeshStandardMaterial({ color: 0xc9a27e, roughness: 0.8 });
      var person = new T.Group();
      var body = new T.Mesh(new T.CylinderGeometry(0.16, 0.18, 0.9, 20), mat); body.rotation.x = Math.PI / 2; body.position.z = 0.85; body.castShadow = true; person.add(body);
      var head = new T.Mesh(new T.SphereGeometry(0.11, 20, 16), skin); head.position.z = 1.42; head.castShadow = true; person.add(head);
      [-0.08, 0.08].forEach(function (yy) { var leg = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.42, 12), mat); leg.rotation.x = Math.PI / 2; leg.position.set(0, yy, 0.21); leg.castShadow = true; person.add(leg); });
      scene.add(person);
      var stopZone = new T.Mesh(new T.PlaneGeometry(1, 0.5), decal(new T.MeshStandardMaterial({ color: 0xc2412d, transparent: true, opacity: 0.4 }), 2));
      var slowZone = new T.Mesh(new T.PlaneGeometry(1, 0.5), decal(new T.MeshStandardMaterial({ color: 0xc98a12, transparent: true, opacity: 0.35 }), 2));
      scene.add(stopZone); scene.add(slowZone);
      var lampMat = new T.MeshStandardMaterial({ color: 0x0b7a5c, emissive: 0x0b7a5c, roughness: 0.3 });
      var lamp = new T.Mesh(new T.SphereGeometry(0.04, 24, 16), lampMat); lamp.position.set(-0.16, 0, 0.31); rover.group.add(lamp);
      var btn = new T.Group();
      var post = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.9, 12), new T.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.6, roughness: 0.4 })); post.rotation.x = Math.PI / 2; post.position.z = 0.45; btn.add(post);
      var box = new T.Mesh(new T.BoxGeometry(0.14, 0.14, 0.1), new T.MeshStandardMaterial({ color: 0xe0b020, roughness: 0.6 })); box.position.z = 0.95; btn.add(box);
      var cap = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.05, 24), new T.MeshStandardMaterial({ color: 0xc2412d, emissive: 0x000000, roughness: 0.4 })); cap.rotation.x = Math.PI / 2; cap.position.z = 1.02; btn.add(cap);
      btn.position.set(2.0, 0.9, 0); scene.add(btn);
      return { rover: rover, person: person, stopZone: stopZone, slowZone: slowZone, lampMat: lampMat, cap: cap };
    },
    update3d: function (h, s) {
      var A = sfAt(s), r = A.r, cx = 0.3 + r.x, nose = cx + OB_NOSE;   // the reading is from the robot's nose
      h.rover.group.position.x = cx; h.rover.wheels.forEach(function (w) { w.rotation.y = cx / h.rover.radius; });
      h.person.visible = r.near !== null; h.person.position.x = nose + (r.near !== null ? r.near : 0) + 0.17;   // their front, 0.17 m from their middle
      h.stopZone.scale.set(0.4, 1, 1); h.stopZone.position.set(nose + 0.2, 0, 0.003);
      h.slowZone.scale.set(0.6, 1, 1); h.slowZone.position.set(nose + 0.7, 0, 0.003);
      var acting = r.acted && r.acted !== "smoother: ramping";
      var c = r.v > 0.001 ? (acting ? 0xc98a12 : 0x0b7a5c) : 0xc2412d; h.lampMat.color.setHex(c); h.lampMat.emissive.setHex(c);
      h.cap.material.emissive.setHex(r.latched ? 0x801010 : 0x000000);
    }
  };


  // ---- lesson 13.6: the whole rover; the three runs replayed from the lesson's program ----
  // RV_RUNS holds what trip.cpp did, recorded tick by tick: per tick x, y, facing, the wheels' speed
  // and turning rate, what the safety layer did (0 nothing, 1 slow, 2 stop, 3 watchdog), which plan the
  // controller was following, and whether the planner published (1), found no way (2) or did not plan
  // (0). Plans are every fourth point. The people's keyframes and the lidar are the program's too: the
  // beams step 1 cm at a time through the office's cells and meet a person exactly, as a circle.
  var RV_RUNS = [
    { near: 0.2, ticks: [1,1,0,0,0,0,-1,1,1,1,0,0,0.3,0,0,0,1,1,0.03,0,0.6,0,0,0,1,1,0.09,0.1,0.556,0,0,0,1.01,1.001,0.146,0.119,0.556,0,0,0,1.022,1.003,0.201,0.119,0.556,0,0,0,1.033,1.005,0.257,0.119,0.556,0,0,0,1.045,1.008,0.312,0.119,0.556,0,0,0,1.056,1.012,0.368,0.119,0.556,0,0,0,1.067,1.016,0.423,0.15,0.556,0,0,0,1.081,1.022,0.479,0.15,0.556,0,0,1,1.094,1.029,0.534,0.163,0.556,0,1,0,1.108,1.037,0.59,0.163,0.556,0,1,0,1.122,1.046,0.646,0.162,0.556,0,1,0,1.135,1.056,0.701,0.218,0.556,0,1,0,1.151,1.07,0.757,0.217,0.556,0,1,0,1.167,1.085,0.812,0.216,0.556,0,1,0,1.182,1.101,0.868,0.316,0.556,0,1,0,1.202,1.125,0.923,0.416,0.542,0,1,0,1.228,1.158,0.978,0.5,0.52,0,1,0,1.255,1.199,1.03,0.5,0.22,0,1,1,1.281,1.242,1.052,0.4,-0.08,0,2,0,1.301,1.277,1.044,0.5,-0.315,0,2,0,1.326,1.32,1.012,0.5,-0.369,0,2,0,1.353,1.363,0.975,0.5,-0.393,0,2,0,1.381,1.404,0.936,0.5,-0.389,0,2,0,1.41,1.444,0.897,0.5,-0.366,0,2,0,1.442,1.483,0.86,0.5,-0.334,0,2,0,1.474,1.521,0.827,0.5,-0.309,0,2,0,1.508,1.558,0.796,0.5,-0.294,0,2,0,1.543,1.594,0.767,0.5,-0.298,0,2,1,1.579,1.629,0.737,0.5,-0.33,0,3,0,1.616,1.662,0.704,0.5,-0.407,0,3,0,1.654,1.694,0.663,0.5,-0.438,0,3,0,1.694,1.725,0.619,0.5,-0.468,0,3,0,1.734,1.754,0.573,0.5,-0.489,0,3,0,1.776,1.781,0.524,0.5,-0.471,0,3,0,1.82,1.806,0.476,0.5,-0.394,0,3,0,1.864,1.829,0.437,0.5,-0.249,0,3,0,1.909,1.85,0.412,0.5,-0.067,0,3,0,1.955,1.87,0.406,0.5,0.109,0,3,1,2.001,1.89,0.417,0.5,0.219,0,4,0,2.047,1.91,0.438,0.5,0.333,0,4,0,2.092,1.932,0.472,0.5,0.407,0,4,0,2.137,1.954,0.512,0.5,0.445,0,4,0,2.18,1.979,0.557,0.5,0.459,0,4,0,2.223,2.005,0.603,0.5,0.451,0,4,0,2.264,2.034,0.648,0.5,0.43,0,4,0,2.304,2.064,0.691,0.5,0.403,0,4,0,2.342,2.096,0.731,0.5,0.391,0,4,0,2.38,2.129,0.77,0.5,0.337,0,4,2,2.415,2.164,0.804,0.5,0.264,0,4,0,2.45,2.2,0.83,0.5,0.185,0,4,0,2.484,2.237,0.849,0.5,0.107,0,4,0,2.517,2.274,0.86,0.5,0.038,0,4,0,2.55,2.312,0.864,0.5,-0.02,0,4,0,2.582,2.35,0.861,0.5,-0.067,0,4,0,2.615,2.388,0.855,0.5,-0.107,0,4,0,2.647,2.426,0.844,0.5,-0.141,0,4,0,2.681,2.463,0.83,0.5,-0.171,0,4,0,2.714,2.5,0.813,0.5,-0.202,0,4,2,2.749,2.537,0.793,0.5,-0.253,0,4,0,2.784,2.572,0.767,0.5,-0.263,0,4,0,2.82,2.607,0.741,0.5,-0.258,0,4,0,2.857,2.641,0.715,0.5,-0.257,0,4,0,2.894,2.673,0.69,0.5,-0.258,0,4,0,2.933,2.705,0.664,0.5,-0.228,0,4,0,2.972,2.736,0.641,0.5,-0.202,0,4,0,3.012,2.766,0.621,0.5,-0.209,0,4,0,3.053,2.795,0.6,0.5,-0.276,0,4,0,3.094,2.823,0.572,0.4,0,0,4,2,3.128,2.845,0.572,0.3,-0.3,0,4,0,3.153,2.861,0.542,0.4,-0.556,0,4,0,3.187,2.882,0.487,0.3,0,0,4,0,3.214,2.896,0.487,0.2,-0.3,0,4,0,3.232,2.905,0.457,0.3,-0.556,0,4,0,3.259,2.918,0.401,0.2,0,0,4,0,3.277,2.926,0.401,0.178,-0.3,0,4,0,3.293,2.933,0.371,0.078,0,0,4,0,3.301,2.936,0.371,0.167,-0.3,0,4,0,3.316,2.942,0.341,0.067,0,0,4,2,3.323,2.944,0.341,0.167,-0.3,0,4,0,3.338,2.95,0.311,0.067,0,0,4,0,3.345,2.952,0.311,0.167,-0.3,0,4,0,3.361,2.957,0.281,0.067,0,0,4,0,3.367,2.959,0.281,0.167,-0.3,0,4,0,3.383,2.964,0.251,0.067,0,0,4,0,3.39,2.965,0.251,0,0,0,4,0,3.39,2.965,0.251,0.1,-0.3,0,4,0,3.399,2.968,0.221,0,0,0,4,0,3.399,2.968,0.221,0.1,-0.3,0,4,2,3.409,2.97,0.191,0,0,0,4,0,3.409,2.97,0.191,0.1,-0.3,0,4,0,3.419,2.972,0.161,0,0,0,4,0,3.419,2.972,0.161,0.1,-0.3,0,4,0,3.429,2.973,0.131,0,0,0,4,0,3.429,2.973,0.131,0.1,-0.3,0,4,0,3.439,2.975,0.101,0,0,0,4,0,3.439,2.975,0.101,0.1,-0.3,0,4,0,3.449,2.976,0.071,0,0,0,4,0,3.449,2.976,0.071,0.1,-0.3,0,4,2,3.459,2.977,0.041,0,0,0,4,0,3.459,2.977,0.041,0.1,-0.162,0,4,0,3.469,2.977,0.025,0.2,-0.117,0,4,0,3.489,2.977,0.013,0.3,-0.091,0,4,0,3.519,2.978,0.004,0.4,-0.053,0,4,0,3.559,2.978,-0.001,0.3,0,0,4,0,3.589,2.978,-0.001,0.4,-0.04,0,4,0,3.629,2.978,-0.005,0.5,-0.02,0,4,0,3.679,2.978,-0.007,0.5,-0.008,0,4,0,3.729,2.977,-0.008,0.5,0.002,0,4,2,3.779,2.977,-0.008,0.5,0.01,0,4,0,3.829,2.977,-0.007,0.5,0.016,0,4,0,3.879,2.976,-0.005,0.5,0.023,0,4,0,3.929,2.976,-0.003,0.5,0.031,0,4,0,3.979,2.976,0,0.5,0.042,0,4,0,4.029,2.976,0.005,0.5,0.059,0,4,0,4.079,2.976,0.011,0.5,0.087,0,4,0,4.129,2.977,0.019,0.5,0.131,0,4,0,4.179,2.978,0.032,0.5,0.201,0,4,0,4.229,2.979,0.053,0.5,0.309,0,4,1,4.278,2.982,0.083,0.4,0.009,0,5,0,4.318,2.985,0.084,0.321,-0.291,0,5,0,4.35,2.988,0.055,0.421,-0.337,0,5,0,4.392,2.99,0.022,0.5,-0.22,0,5,0,4.442,2.991,-0.001,0.5,-0.133,0,5,0,4.492,2.991,-0.014,0.5,-0.048,0,5,0,4.542,2.991,-0.019,0.5,0.038,0,5,0,4.592,2.99,-0.015,0.5,0.133,0,5,0,4.642,2.989,-0.002,0.5,0.25,0,5,0,4.692,2.989,0.023,0.5,0.399,0,5,1,4.742,2.99,0.063,0.4,0.699,0,6,0,4.782,2.993,0.133,0.3,0.999,0,6,0,4.812,2.996,0.233,0.2,1.299,0,6,0,4.831,3.001,0.363,0.1,1.5,0,6,0,4.841,3.005,0.513,0.108,1.2,0,6,0,4.85,3.01,0.633,0.117,0.9,0,6,0,4.86,3.017,0.723,0.16,0.6,0,6,0,4.872,3.027,0.783,0.161,0.556,0,6,0,4.883,3.039,0.839,0.16,0.556,0,6,0,4.894,3.051,0.894,0.211,0.556,0,6,1,4.907,3.067,0.95,0.244,0.556,0,7,0,4.921,3.087,1.005,0.242,0.556,0,7,0,4.934,3.107,1.061,0.305,0.556,0,7,0,4.949,3.134,1.116,0.302,0.556,0,7,0,4.962,3.161,1.172,0.374,0.556,0,7,0,4.977,3.196,1.228,0.45,0.556,0,7,0,4.992,3.238,1.283,0.5,0.505,0,7,0,5.006,3.286,1.334,0.5,0.381,0,7,0,5.018,3.335,1.372,0.5,0.229,0,7,0,5.028,3.384,1.395,0.5,0.039,0,7,1,5.036,3.433,1.399,0.5,-0.222,0,8,0,5.045,3.482,1.376,0.5,-0.438,0,8,0,5.055,3.531,1.333,0.456,-0.556,0,8,0,5.065,3.575,1.277,0.386,-0.556,0,8,0,5.077,3.612,1.221,0.377,-0.556,0,8,0,5.089,3.648,1.166,0.345,-0.556,0,8,0,5.103,3.68,1.11,0.334,-0.556,0,8,0,5.118,3.709,1.055,0.324,-0.556,0,8,0,5.134,3.738,0.999,0.319,-0.556,0,8,0,5.151,3.764,0.944,0.295,-0.556,0,8,1,5.168,3.788,0.888,0.241,-0.556,0,9,0,5.184,3.807,0.833,0.253,-0.556,0,9,0,5.201,3.826,0.777,0.251,-0.556,0,9,0,5.219,3.843,0.721,0.262,-0.556,0,9,0,5.238,3.861,0.666,0.26,-0.556,0,9,0,5.259,3.877,0.61,0.274,-0.556,0,9,0,5.281,3.892,0.555,0.271,-0.556,0,9,0,5.304,3.907,0.499,0.293,-0.556,0,9,0,5.33,3.921,0.444,0.29,-0.556,0,9,0,5.356,3.933,0.388,0.325,-0.556,0,9,1,5.386,3.946,0.333,0.335,-0.556,0,10,0,5.418,3.956,0.277,0.389,-0.556,0,10,0,5.455,3.967,0.221,0.464,-0.556,0,10,0,5.501,3.977,0.166,0.449,-0.556,0,10,0,5.545,3.985,0.11,0.5,-0.445,0,10,0,5.595,3.99,0.066,0.5,-0.27,0,10,0,5.645,3.994,0.039,0.5,-0.082,0,10,0,5.694,3.995,0.031,0.5,0.126,0,10,0,5.744,3.997,0.043,0.5,0.364,0,10,0,5.794,3.999,0.08,0.468,0.556,0,10,1,5.841,4.003,0.135,0.368,0.556,0,11,0,5.878,4.008,0.191,0.306,0.556,0,11,0,5.908,4.014,0.246,0.289,0.556,0,11,0,5.936,4.021,0.302,0.281,0.556,0,11,0,5.963,4.029,0.357,0.279,0.556,0,11,0,5.989,4.039,0.413,0.237,0.556,0,11,0,6.01,4.048,0.468,0.235,0.556,0,11,0,6.031,4.059,0.524,0.213,0.556,0,11,0,6.05,4.07,0.58,0.212,0.556,0,11,0,6.068,4.081,0.635,0.204,0.556,0,11,1,6.084,4.093,0.691,0.203,0.556,0,12,0,6.1,4.106,0.746,0.204,0.556,0,12,0,6.114,4.12,0.802,0.203,0.556,0,12,0,6.129,4.135,0.857,0.202,0.556,0,12,0,6.142,4.15,0.913,0.213,0.556,0,12,0,6.155,4.167,0.968,0.212,0.556,0,12,0,6.167,4.184,1.024,0.233,0.556,0,12,0,6.179,4.204,1.08,0.232,0.556,0,12,0,6.19,4.225,1.135,0.263,0.556,0,12,0,6.201,4.248,1.191,0.261,0.556,0,12,1,6.211,4.273,1.246,0.289,0.556,0,13,0,6.22,4.3,1.302,0.345,0.556,0,13,0,6.229,4.333,1.357,0.34,0.556,0,13,0,6.236,4.366,1.413,0.44,0.556,0,13,0,6.243,4.41,1.468,0.5,0.46,0,13,0,6.248,4.46,1.514,0.5,0.289,0,13,0,6.251,4.51,1.543,0.5,0.106,0,13,0,6.253,4.56,1.554,0.5,-0.1,0,13,0,6.253,4.61,1.544,0.5,-0.34,0,13,0,6.255,4.66,1.51,0.468,-0.556,0,13,1,6.258,4.706,1.454,0.368,-0.556,0,14,0,6.262,4.743,1.399,0.268,-0.556,0,14,0,6.266,4.769,1.343,0.209,-0.556,0,14,0,6.271,4.789,1.288,0.208,-0.556,0,14,0,6.277,4.809,1.232,0.207,-0.556,0,14,0,6.284,4.829,1.177,0.23,-0.556,0,14,0,6.293,4.85,1.121,0.228,-0.556,0,14,0,6.303,4.871,1.065,0.249,-0.556,0,14,0,6.315,4.893,1.01,0.248,-0.556,0,14,0,6.328,4.914,0.954,0.258,-0.556,0,14,1,6.343,4.935,0.899,0.266,-0.556,0,15,0,6.359,4.955,0.843,0.262,-0.556,0,15,0,6.377,4.975,0.788,0.26,-0.556,0,15,0,6.395,4.994,0.732,0.26,-0.556,0,15,0,6.414,5.011,0.677,0.258,-0.556,0,15,0,6.435,5.027,0.621,0.266,-0.556,0,15,0,6.456,5.043,0.565,0.264,-0.556,0,15,0,6.478,5.057,0.51,0.281,-0.556,0,15,0,6.503,5.07,0.454,0.278,-0.556,0,15,0,6.528,5.083,0.399,0.306,-0.556,0,15,1,6.556,5.094,0.343,0.315,-0.556,0,16,0,6.586,5.105,0.288,0.357,-0.556,0,16,0,6.62,5.115,0.232,0.351,-0.556,0,16,0,6.654,5.123,0.177,0.422,-0.556,0,16,0,6.696,5.131,0.121,0.5,-0.542,0,16,0,6.745,5.137,0.067,0.5,-0.44,0,16,0,6.795,5.14,0.023,0.5,-0.35,0,16,0,6.845,5.141,-0.012,0.5,-0.282,0,16,0,6.895,5.141,-0.04,0.5,-0.241,0,16,0,6.945,5.139,-0.064,0.5,-0.237,0,16,1,6.995,5.135,-0.088,0.5,-0.3,0,17,0,7.045,5.131,-0.118,0.5,-0.391,0,17,0,7.095,5.125,-0.157,0.5,-0.454,0,17,0,7.144,5.117,-0.203,0.5,-0.533,0,17,0,7.193,5.107,-0.256,0.477,-0.556,0,17,0,7.239,5.095,-0.311,0.474,-0.556,0,17,0,7.284,5.081,-0.367,0.459,-0.556,0,17,0,7.327,5.064,-0.423,0.5,-0.54,0,17,0,7.373,5.044,-0.477,0.5,-0.451,0,17,0,7.417,5.021,-0.522,0.5,-0.385,0,17,1,7.46,4.996,-0.56,0.5,-0.238,0,18,0,7.503,4.969,-0.584,0.5,-0.142,0,18,0,7.544,4.942,-0.598,0.5,0.126,0,18,0,7.586,4.913,-0.586,0.5,0.225,0,18,0,7.627,4.886,-0.563,0.5,0.304,0,18,0,7.67,4.859,-0.533,0.5,0.403,0,18,0,7.713,4.834,-0.492,0.5,0.49,0,18,0,7.757,4.81,-0.443,0.5,0.545,0,18,0,7.802,4.789,-0.389,0.496,0.556,0,18,0,7.848,4.77,-0.333,0.5,0.535,0,18,1,7.895,4.753,-0.28,0.5,0.465,0,19,0,7.943,4.74,-0.233,0.5,0.365,0,19,0,7.992,4.728,-0.197,0.5,0.222,0,19,0,8.041,4.718,-0.175,0.5,0.035,0,19,0,8.09,4.71,-0.171,0.422,-0.157,0,19,0,8.132,4.702,-0.187,0.381,-0.146,0,19,0,8.169,4.695,-0.202,0.344,-0.305,0,19,0,8.203,4.688,-0.232,0.311,-0.369,0,19,0,8.233,4.681,-0.269,0.281,-0.371,0,19,0,8.26,4.674,-0.306,0.254,-0.339,0,19,1,8.285,4.666,-0.34,0.229,-0.313,0,20,0,8.306,4.659,-0.371,0.206,-0.283,0,20,0,8.325,4.651,-0.4,0.186,-0.257,0,20,0,8.342,4.644,-0.425,0.168,-0.233,0,20,0,8.358,4.637,-0.449,0.151,-0.212,0,20,0,8.371,4.63,-0.47,0.136,-0.192,0,20,0,8.384,4.624,-0.489,0.123,-0.174,0,20,0,8.394,4.618,-0.506,0.111,-0.158,0,20,0,8.404,4.613,-0.522,0.1,-0.143,0,20,0,8.413,4.608,-0.536,0.09,-0.129,0,20,1,8.42,4.604,-0.549,0.081,-0.117,0,21,0,8.427,4.599,-0.561,0.073,-0.106,0,21,0,8.433,4.595,-0.571,0.065,-0.095,0,21,0,8.439,4.592,-0.581,0.059,-0.086,0,21,0,8.444,4.589,-0.59,0.053,-0.078,0,21,0,8.448,4.586,-0.597,0,0,0,21,0], plans: [[1,1,1.13,1.15,1.26,1.3,1.4,1.45,1.54,1.59,1.69,1.72,1.86,1.82,2.05,1.89,2.22,1.99,2.36,2.14,2.45,2.31,2.5,2.5,2.6,2.68,2.74,2.82,2.9,2.93,3.1,2.97,3.3,2.97,3.5,2.97,3.7,2.97,3.9,2.98,4.1,2.98,4.3,2.98,4.49,3.01,4.67,3.1,4.82,3.23,4.95,3.38,5.03,3.57,5.12,3.74,5.27,3.88,5.45,3.96,5.65,3.97,5.85,3.99,6.03,4.05,6.18,4.19,6.22,4.38,6.23,4.58,6.25,4.78,6.34,4.95,6.49,5.08,6.69,5.12,6.89,5.12,7.09,5.12,7.28,5.08,7.46,4.99,7.62,4.87,7.79,4.77,7.99,4.73,8.19,4.71,8.37,4.65,8.53,4.53,8.53,4.53],[1.08,1.02,1.17,1.2,1.31,1.35,1.45,1.49,1.59,1.63,1.74,1.76,1.93,1.83,2.12,1.89,2.28,2.01,2.41,2.16,2.47,2.35,2.51,2.54,2.62,2.71,2.77,2.85,2.94,2.95,3.14,2.97,3.34,2.97,3.54,2.97,3.74,2.98,3.94,2.98,4.14,2.98,4.34,2.98,4.53,3.03,4.7,3.13,4.85,3.26,4.97,3.42,5.04,3.61,5.15,3.77,5.3,3.91,5.49,3.96,5.69,3.98,5.89,3.99,6.07,4.07,6.19,4.22,6.22,4.42,6.23,4.62,6.26,4.82,6.37,4.98,6.53,5.09,6.73,5.12,6.93,5.12,7.13,5.12,7.32,5.07,7.49,4.96,7.66,4.85,7.83,4.75,8.03,4.73,8.23,4.71,8.41,4.62,8.53,4.53,8.53,4.53],[1.26,1.2,1.35,1.37,1.48,1.52,1.63,1.66,1.78,1.78,1.97,1.86,2.15,1.94,2.3,2.07,2.43,2.23,2.48,2.42,2.55,2.61,2.67,2.76,2.82,2.89,3.01,2.96,3.21,2.97,3.41,2.97,3.61,2.97,3.81,2.98,4.01,2.98,4.21,2.98,4.41,2.99,4.6,3.06,4.76,3.17,4.9,3.32,5,3.49,5.07,3.67,5.2,3.83,5.36,3.94,5.56,3.97,5.76,3.98,5.96,4.01,6.12,4.12,6.21,4.3,6.22,4.5,6.23,4.7,6.29,4.89,6.42,5.03,6.6,5.11,6.8,5.12,7,5.12,7.2,5.11,7.39,5.03,7.55,4.92,7.72,4.81,7.9,4.74,8.1,4.72,8.3,4.69,8.46,4.58,8.53,4.53],[1.54,1.59,1.69,1.73,1.87,1.83,2.05,1.89,2.22,2,2.36,2.14,2.46,2.31,2.5,2.51,2.6,2.68,2.74,2.82,2.9,2.93,3.1,2.97,3.3,2.97,3.5,2.97,3.7,2.97,3.9,2.98,4.1,2.98,4.3,2.98,4.5,3.02,4.67,3.1,4.82,3.24,4.95,3.39,5.03,3.57,5.13,3.75,5.27,3.88,5.45,3.96,5.65,3.97,5.85,3.99,6.04,4.06,6.18,4.19,6.22,4.39,6.23,4.59,6.25,4.78,6.34,4.96,6.5,5.08,6.69,5.12,6.89,5.12,7.09,5.12,7.29,5.08,7.46,4.98,7.63,4.87,7.8,4.76,7.99,4.73,8.19,4.71,8.38,4.64,8.53,4.53,8.53,4.53],[1.96,1.87,2.14,1.93,2.3,2.06,2.44,2.2,2.57,2.35,2.71,2.5,2.85,2.64,3.01,2.76,3.18,2.87,3.36,2.95,3.55,2.97,3.75,2.97,3.95,2.98,4.15,2.98,4.35,2.99,4.55,3.03,4.72,3.14,4.86,3.28,4.98,3.43,5.05,3.62,5.16,3.79,5.31,3.92,5.51,3.97,5.71,3.98,5.9,4,6.08,4.09,6.2,4.24,6.22,4.44,6.23,4.64,6.26,4.84,6.38,5,6.55,5.1,6.75,5.12,6.95,5.12,7.15,5.11,7.34,5.06,7.51,4.95,7.67,4.84,7.85,4.75,8.05,4.72,8.25,4.7,8.42,4.61,8.53,4.53],[4.23,2.98,4.43,2.98,4.63,2.98,4.83,2.99,5.01,3.05,5.16,3.19,5.25,3.37,5.28,3.57,5.3,3.76,5.42,3.92,5.61,3.97,5.81,3.98,6,4.04,6.16,4.16,6.22,4.35,6.23,4.55,6.24,4.75,6.32,4.93,6.46,5.06,6.66,5.12,6.86,5.12,7.06,5.12,7.25,5.09,7.43,5.01,7.6,4.89,7.76,4.78,7.95,4.73,8.15,4.72,8.35,4.66,8.5,4.54,8.53,4.53],[4.69,2.99,4.83,3.14,4.95,3.29,5.03,3.48,5.11,3.66,5.24,3.81,5.4,3.93,5.59,3.97,5.79,3.98,5.99,4.03,6.14,4.15,6.21,4.33,6.23,4.53,6.24,4.73,6.3,4.91,6.45,5.05,6.63,5.11,6.83,5.12,7.03,5.12,7.23,5.1,7.41,5.02,7.58,4.9,7.74,4.79,7.93,4.73,8.13,4.72,8.33,4.67,8.49,4.56,8.53,4.53],[4.89,3.05,4.96,3.24,5.01,3.43,5.06,3.63,5.17,3.79,5.32,3.92,5.51,3.97,5.71,3.98,5.91,4,6.09,4.09,6.2,4.25,6.22,4.45,6.23,4.65,6.27,4.84,6.39,5,6.56,5.1,6.76,5.12,6.96,5.12,7.15,5.11,7.35,5.06,7.51,4.95,7.68,4.83,7.86,4.75,8.05,4.72,8.25,4.7,8.43,4.61,8.53,4.53],[5.03,3.38,5.05,3.58,5.14,3.76,5.28,3.89,5.47,3.96,5.67,3.98,5.87,3.99,6.05,4.06,6.19,4.21,6.22,4.4,6.23,4.6,6.25,4.8,6.35,4.97,6.51,5.09,6.71,5.12,6.91,5.12,7.11,5.12,7.3,5.08,7.48,4.97,7.64,4.86,7.82,4.77,8.01,4.73,8.21,4.71,8.39,4.63,8.53,4.53,8.53,4.53],[5.15,3.76,5.31,3.89,5.49,3.96,5.69,3.98,5.89,4,6.07,4.08,6.2,4.23,6.22,4.43,6.23,4.63,6.26,4.82,6.37,4.99,6.54,5.09,6.73,5.12,6.93,5.12,7.13,5.11,7.33,5.06,7.5,4.96,7.66,4.85,7.84,4.75,8.03,4.73,8.23,4.7,8.41,4.62,8.53,4.53],[5.36,3.93,5.55,3.97,5.75,3.98,5.95,4.01,6.12,4.12,6.21,4.29,6.22,4.49,6.23,4.69,6.28,4.88,6.42,5.03,6.6,5.11,6.79,5.12,6.99,5.12,7.19,5.11,7.38,5.04,7.55,4.93,7.71,4.81,7.89,4.74,8.09,4.72,8.29,4.69,8.46,4.58,8.53,4.53],[5.79,4,5.99,4.03,6.15,4.15,6.21,4.33,6.23,4.53,6.24,4.73,6.31,4.92,6.45,5.05,6.64,5.11,6.84,5.12,7.04,5.12,7.24,5.1,7.42,5.02,7.58,4.9,7.75,4.79,7.94,4.73,8.14,4.72,8.33,4.67,8.49,4.55,8.53,4.53],[6.07,4.08,6.19,4.22,6.22,4.42,6.23,4.62,6.26,4.82,6.36,4.98,6.53,5.09,6.73,5.12,6.93,5.12,7.13,5.12,7.32,5.07,7.49,4.97,7.65,4.85,7.83,4.75,8.02,4.73,8.22,4.71,8.4,4.62,8.53,4.53,8.53,4.53],[6.2,4.25,6.22,4.45,6.23,4.65,6.27,4.84,6.38,5,6.55,5.1,6.75,5.12,6.95,5.12,7.15,5.11,7.34,5.06,7.51,4.95,7.68,4.83,7.85,4.75,8.05,4.72,8.25,4.7,8.43,4.61,8.53,4.53],[6.25,4.66,6.31,4.85,6.44,5.01,6.61,5.1,6.81,5.12,7.01,5.12,7.21,5.1,7.39,5.03,7.56,4.92,7.72,4.8,7.91,4.74,8.11,4.72,8.3,4.68,8.47,4.57,8.53,4.53],[6.33,4.91,6.48,5.05,6.66,5.11,6.86,5.12,7.06,5.12,7.26,5.09,7.44,5,7.6,4.89,7.77,4.78,7.96,4.73,8.16,4.72,8.35,4.66,8.51,4.54,8.53,4.53],[6.53,5.08,6.72,5.12,6.92,5.12,7.12,5.12,7.32,5.07,7.49,4.97,7.65,4.85,7.82,4.75,8.02,4.73,8.22,4.71,8.4,4.63,8.53,4.53,8.53,4.53],[6.95,5.14,7.14,5.12,7.33,5.06,7.5,4.95,7.67,4.84,7.84,4.75,8.04,4.73,8.24,4.7,8.42,4.61,8.53,4.53],[7.42,5.02,7.58,4.91,7.75,4.8,7.94,4.74,8.14,4.72,8.33,4.67,8.49,4.55,8.53,4.53],[7.85,4.77,8.04,4.73,8.24,4.7,8.42,4.61,8.53,4.53],[8.26,4.67,8.44,4.59,8.53,4.53],[8.41,4.61,8.53,4.53]], log: [[0,"[planner]   0.0 s  planned 9.79 m"],[50,"[planner]   5.0 s  no way to the goal"],[120,"[planner]  12.0 s  planned 5.82 m"],[286,"[controller]  28.6 s  arrived at (8.45, 4.59)"]] },
    { near: 0.07, ticks: [1,1,0,0,0,0,-1,1,1,1,0,0,0.3,0,0,0,1,1,0.03,0,0.6,0,0,0,1,1,0.09,0.1,0.556,0,0,0,1.01,1.001,0.146,0.119,0.556,0,0,0,1.022,1.003,0.201,0.119,0.556,0,0,0,1.033,1.005,0.257,0.119,0.556,0,0,0,1.045,1.008,0.312,0.119,0.556,0,0,0,1.056,1.012,0.368,0.119,0.556,0,0,0,1.067,1.016,0.423,0.15,0.556,0,0,0,1.081,1.022,0.479,0.15,0.556,0,0,1,1.094,1.029,0.534,0.163,0.556,0,1,0,1.108,1.037,0.59,0.163,0.556,0,1,0,1.122,1.046,0.646,0.162,0.556,0,1,0,1.135,1.056,0.701,0.218,0.556,0,1,0,1.151,1.07,0.757,0.217,0.556,0,1,0,1.167,1.085,0.812,0.216,0.556,0,1,0,1.182,1.101,0.868,0.316,0.556,0,1,0,1.202,1.125,0.923,0.416,0.542,0,1,0,1.228,1.158,0.978,0.5,0.52,0,1,0,1.255,1.199,1.03,0.5,0.22,0,1,1,1.281,1.242,1.052,0.4,-0.08,0,2,0,1.301,1.277,1.044,0.5,-0.315,0,2,0,1.326,1.32,1.012,0.5,-0.369,0,2,0,1.353,1.363,0.975,0.5,-0.393,0,2,0,1.381,1.404,0.936,0.5,-0.389,0,2,0,1.41,1.444,0.897,0.5,-0.366,0,2,0,1.442,1.483,0.86,0.5,-0.334,0,2,0,1.474,1.521,0.827,0.5,-0.309,0,2,0,1.508,1.558,0.796,0.5,-0.294,0,2,0,1.543,1.594,0.767,0.5,-0.298,0,2,1,1.579,1.629,0.737,0.5,-0.33,0,3,0,1.616,1.662,0.704,0.5,-0.407,0,3,0,1.654,1.694,0.663,0.5,-0.438,0,3,0,1.694,1.725,0.619,0.5,-0.468,0,3,0,1.734,1.754,0.573,0.5,-0.489,0,3,0,1.776,1.781,0.524,0.5,-0.471,0,3,0,1.82,1.806,0.476,0.5,-0.394,0,3,0,1.864,1.829,0.437,0.5,-0.249,0,3,0,1.909,1.85,0.412,0.5,-0.067,0,3,0,1.955,1.87,0.406,0.5,0.109,0,3,1,2.001,1.89,0.417,0.5,0.219,0,4,0,2.047,1.91,0.438,0.5,0.333,0,4,0,2.092,1.932,0.472,0.5,0.407,0,4,0,2.137,1.954,0.512,0.5,0.445,0,4,0,2.18,1.979,0.557,0.5,0.459,0,4,0,2.223,2.005,0.603,0.5,0.451,0,4,0,2.264,2.034,0.648,0.5,0.43,0,4,0,2.304,2.064,0.691,0.5,0.403,0,4,0,2.342,2.096,0.731,0.5,0.391,0,4,0,2.38,2.129,0.77,0.5,0.337,0,4,2,2.415,2.164,0.804,0.5,0.264,0,4,0,2.45,2.2,0.83,0.5,0.185,0,4,0,2.484,2.237,0.849,0.5,0.107,0,4,0,2.517,2.274,0.86,0.5,0.038,0,4,0,2.55,2.312,0.864,0.5,-0.02,0,4,0,2.582,2.35,0.861,0.5,-0.067,0,4,0,2.615,2.388,0.855,0.5,-0.107,0,4,0,2.647,2.426,0.844,0.5,-0.141,0,4,0,2.681,2.463,0.83,0.5,-0.171,0,4,0,2.714,2.5,0.813,0.5,-0.202,0,4,2,2.749,2.537,0.793,0.5,-0.253,0,4,0,2.784,2.572,0.767,0.5,-0.263,0,4,0,2.82,2.607,0.741,0.5,-0.258,0,4,0,2.857,2.641,0.715,0.5,-0.257,0,4,0,2.894,2.673,0.69,0.5,-0.258,0,4,0,2.933,2.705,0.664,0.5,-0.228,0,4,0,2.972,2.736,0.641,0.5,-0.202,0,4,0,3.012,2.766,0.621,0.5,-0.209,0,4,0,3.053,2.795,0.6,0.5,-0.276,0,4,0,3.094,2.823,0.572,0.5,-0.383,0,4,2,3.136,2.85,0.534,0.5,-0.491,0,4,0,3.179,2.876,0.485,0.483,-0.556,0,4,0,3.222,2.898,0.429,0.223,-0.278,1,4,0,3.242,2.908,0.402,0.323,-0.556,0,4,0,3.272,2.92,0.346,0.212,-0.278,1,4,0,3.292,2.927,0.318,0.312,-0.556,0,4,0,3.322,2.937,0.263,0.206,-0.24,1,4,0,3.341,2.942,0.239,0.306,-0.466,0,4,0,3.371,2.95,0.192,0.203,-0.189,1,4,0,3.391,2.954,0.173,0.151,-0.183,1,4,2,3.406,2.956,0.155,0.126,-0.158,1,4,0,3.418,2.958,0.139,0.226,-0.289,0,4,0,3.441,2.961,0.11,0.163,-0.116,1,4,0,3.457,2.963,0.099,0.131,-0.101,1,4,0,3.47,2.964,0.089,0.116,-0.093,1,4,0,3.482,2.965,0.079,0.108,-0.084,1,4,0,3.492,2.966,0.071,0.104,-0.075,1,4,0,3.503,2.967,0.063,0.102,-0.066,1,4,0,3.513,2.968,0.057,0.101,-0.055,1,4,0,3.523,2.968,0.051,0.1,-0.05,1,4,2,3.533,2.969,0.046,0.1,-0.044,1,4,0,3.543,2.969,0.042,0.1,-0.039,1,4,0,3.553,2.97,0.038,0,-0.069,2,4,0,3.553,2.97,0.031,0.05,-0.021,1,4,0,3.558,2.97,0.029,0.075,-0.019,1,4,0,3.566,2.97,0.027,0,-0.034,2,4,0,3.566,2.97,0.024,0.05,-0.011,1,4,0,3.571,2.97,0.022,0.075,-0.01,1,4,0,3.578,2.97,0.022,0,-0.017,2,4,0,3.578,2.97,0.02,0.05,-0.005,1,4,2,3.583,2.97,0.019,0.075,-0.005,1,4,0,3.591,2.97,0.019,0.175,-0.008,0,4,0,3.608,2.971,0.018,0.275,-0.013,0,4,0,3.636,2.971,0.017,0.188,-0.005,1,4,0,3.654,2.972,0.016,0.287,-0.01,0,4,0,3.683,2.972,0.015,0.387,-0.014,0,4,0,3.722,2.973,0.014,0.487,-0.015,0,4,0,3.77,2.973,0.012,0.5,-0.015,0,4,0,3.82,2.974,0.011,0.5,-0.012,0,4,0,3.87,2.974,0.01,0.5,-0.007,0,4,2,3.92,2.975,0.009,0.5,0.002,0,4,0,3.97,2.975,0.009,0.5,0.015,0,4,0,4.02,2.976,0.011,0.5,0.035,0,4,0,4.07,2.976,0.014,0.5,0.065,0,4,0,4.12,2.977,0.021,0.5,0.112,0,4,0,4.17,2.978,0.032,0.5,0.183,0,4,0,4.22,2.98,0.05,0.5,0.289,0,4,0,4.27,2.982,0.079,0.5,0.385,0,4,0,4.32,2.986,0.118,0.5,0.451,0,4,0,4.37,2.992,0.163,0.5,0.528,0,4,1,4.419,3,0.215,0.4,0.228,0,5,0,4.458,3.009,0.238,0.3,-0.072,0,5,0,4.487,3.016,0.231,0.2,-0.372,0,5,0,4.507,3.02,0.194,0.223,-0.556,0,5,0,4.529,3.025,0.138,0.308,-0.556,0,5,0,4.559,3.029,0.083,0.305,-0.556,0,5,0,4.59,3.031,0.027,0.405,-0.556,0,5,0,4.63,3.033,-0.028,0.5,-0.256,0,5,0,4.68,3.031,-0.054,0.4,0.044,0,5,0,4.72,3.029,-0.049,0.427,0.344,0,5,1,4.763,3.027,-0.015,0.327,0.644,0,6,0,4.795,3.026,0.05,0.227,0.944,0,6,0,4.818,3.027,0.144,0.127,1.244,0,6,0,4.831,3.029,0.268,0.027,1.5,0,6,0,4.833,3.03,0.418,0.119,1.2,0,6,0,4.844,3.035,0.538,0.129,0.9,0,6,0,4.855,3.041,0.628,0.135,0.6,0,6,0,4.866,3.049,0.688,0.136,0.556,0,6,0,4.877,3.058,0.744,0.173,0.556,0,6,0,4.889,3.07,0.8,0.173,0.556,0,6,1,4.901,3.082,0.855,0.21,0.556,0,7,0,4.915,3.098,0.911,0.209,0.556,0,7,0,4.928,3.114,0.966,0.251,0.556,0,7,0,4.942,3.135,1.022,0.25,0.556,0,7,0,4.955,3.156,1.077,0.297,0.556,0,7,0,4.969,3.183,1.133,0.294,0.556,0,7,0,4.982,3.209,1.188,0.357,0.556,0,7,0,4.995,3.242,1.244,0.351,0.556,0,7,0,5.006,3.276,1.3,0.451,0.556,0,7,0,5.018,3.319,1.355,0.5,0.406,0,7,1,5.029,3.368,1.396,0.5,0.106,0,8,0,5.038,3.417,1.406,0.5,-0.135,0,8,0,5.046,3.466,1.393,0.5,-0.364,0,8,0,5.055,3.516,1.356,0.5,-0.556,0,8,0,5.066,3.565,1.301,0.4,-0.556,0,8,0,5.076,3.603,1.245,0.36,-0.556,0,8,0,5.088,3.637,1.19,0.354,-0.556,0,8,0,5.101,3.67,1.134,0.333,-0.556,0,8,0,5.115,3.7,1.079,0.321,-0.556,0,8,0,5.13,3.728,1.023,0.316,-0.556,0,8,1,5.147,3.755,0.967,0.236,-0.556,0,9,0,5.16,3.775,0.912,0.254,-0.556,0,9,0,5.176,3.795,0.856,0.252,-0.556,0,9,0,5.192,3.814,0.801,0.263,-0.556,0,9,0,5.21,3.833,0.745,0.261,-0.556,0,9,0,5.23,3.851,0.69,0.271,-0.556,0,9,0,5.25,3.868,0.634,0.268,-0.556,0,9,0,5.272,3.884,0.579,0.283,-0.556,0,9,0,5.296,3.899,0.523,0.28,-0.556,0,9,0,5.32,3.913,0.467,0.304,-0.556,0,9,1,5.347,3.927,0.412,0.315,-0.556,0,10,0,5.376,3.94,0.356,0.348,-0.556,0,10,0,5.409,3.952,0.301,0.342,-0.556,0,10,0,5.441,3.962,0.245,0.404,-0.556,0,10,0,5.48,3.972,0.19,0.494,-0.556,0,10,0,5.529,3.981,0.134,0.5,-0.431,0,10,0,5.579,3.988,0.091,0.5,-0.287,0,10,0,5.628,3.992,0.062,0.5,-0.124,0,10,0,5.678,3.995,0.05,0.5,0.063,0,10,0,5.728,3.998,0.056,0.5,0.285,0,10,1,5.778,4.001,0.085,0.5,0.537,0,11,0,5.828,4.005,0.138,0.4,0.556,0,11,0,5.868,4.01,0.194,0.335,0.556,0,11,0,5.9,4.017,0.25,0.331,0.556,0,11,0,5.932,4.025,0.305,0.318,0.556,0,11,0,5.963,4.034,0.361,0.262,0.556,0,11,0,5.987,4.044,0.416,0.26,0.556,0,11,0,6.011,4.054,0.472,0.226,0.556,0,11,0,6.031,4.065,0.527,0.224,0.556,0,11,0,6.051,4.076,0.583,0.208,0.556,0,11,1,6.068,4.087,0.638,0.208,0.556,0,12,0,6.085,4.1,0.694,0.204,0.556,0,12,0,6.1,4.113,0.75,0.203,0.556,0,12,0,6.115,4.127,0.805,0.208,0.556,0,12,0,6.13,4.142,0.861,0.208,0.556,0,12,0,6.143,4.157,0.916,0.207,0.556,0,12,0,6.156,4.174,0.972,0.223,0.556,0,12,0,6.168,4.192,1.027,0.222,0.556,0,12,0,6.18,4.211,1.083,0.248,0.556,0,12,0,6.191,4.233,1.138,0.247,0.556,0,12,1,6.202,4.255,1.194,0.267,0.556,0,13,0,6.212,4.28,1.25,0.313,0.556,0,13,0,6.222,4.31,1.305,0.31,0.556,0,13,0,6.23,4.34,1.361,0.386,0.556,0,13,0,6.238,4.378,1.416,0.377,0.556,0,13,0,6.244,4.415,1.472,0.477,0.522,0,13,0,6.248,4.462,1.524,0.5,0.316,0,13,0,6.251,4.512,1.556,0.5,0.116,0,13,0,6.251,4.562,1.567,0.5,-0.098,0,13,0,6.252,4.612,1.557,0.5,-0.34,0,13,1,6.252,4.662,1.523,0.4,-0.556,0,14,0,6.254,4.702,1.468,0.3,-0.556,0,14,0,6.257,4.732,1.412,0.206,-0.556,0,14,0,6.26,4.752,1.357,0.205,-0.556,0,14,0,6.265,4.773,1.301,0.225,-0.556,0,14,0,6.271,4.794,1.246,0.224,-0.556,0,14,0,6.278,4.815,1.19,0.222,-0.556,0,14,0,6.286,4.836,1.135,0.247,-0.556,0,14,0,6.297,4.858,1.079,0.245,-0.556,0,14,0,6.308,4.88,1.023,0.266,-0.556,0,14,1,6.322,4.903,0.968,0.217,-0.556,0,15,0,6.334,4.921,0.912,0.216,-0.556,0,15,0,6.348,4.938,0.857,0.249,-0.556,0,15,0,6.364,4.956,0.801,0.247,-0.556,0,15,0,6.381,4.974,0.746,0.269,-0.556,0,15,0,6.401,4.993,0.69,0.267,-0.556,0,15,0,6.421,5.01,0.635,0.284,-0.556,0,15,0,6.444,5.026,0.579,0.281,-0.556,0,15,0,6.468,5.042,0.523,0.3,-0.556,0,15,0,6.494,5.057,0.468,0.296,-0.556,0,15,1,6.52,5.07,0.412,0.343,-0.556,0,16,0,6.552,5.084,0.357,0.36,-0.556,0,16,0,6.585,5.096,0.301,0.392,-0.556,0,16,0,6.623,5.108,0.246,0.383,-0.556,0,16,0,6.66,5.117,0.19,0.444,-0.556,0,16,0,6.704,5.126,0.135,0.5,-0.531,0,16,0,6.753,5.132,0.081,0.5,-0.443,0,16,0,6.803,5.137,0.037,0.5,-0.364,0,16,0,6.853,5.138,0.001,0.5,-0.303,0,16,0,6.903,5.138,-0.029,0.5,-0.268,0,16,1,6.953,5.137,-0.056,0.5,-0.258,0,17,0,7.003,5.134,-0.082,0.5,-0.348,0,17,0,7.053,5.13,-0.117,0.5,-0.427,0,17,0,7.102,5.124,-0.16,0.5,-0.489,0,17,0,7.152,5.116,-0.209,0.5,-0.555,0,17,0,7.201,5.106,-0.264,0.467,-0.556,0,17,0,7.246,5.094,-0.32,0.452,-0.556,0,17,0,7.289,5.08,-0.375,0.466,-0.556,0,17,0,7.332,5.062,-0.431,0.5,-0.521,0,17,0,7.377,5.042,-0.483,0.5,-0.439,0,17,1,7.422,5.018,-0.527,0.5,-0.295,0,18,0,7.465,4.993,-0.556,0.5,-0.213,0,18,0,7.507,4.967,-0.578,0.5,-0.092,0,18,0,7.549,4.94,-0.587,0.412,0.208,0,18,0,7.583,4.917,-0.566,0.5,0.259,0,18,0,7.626,4.89,-0.54,0.5,0.452,0,18,0,7.669,4.864,-0.495,0.475,0.556,0,18,0,7.71,4.842,-0.439,0.435,0.556,0,18,0,7.75,4.823,-0.384,0.453,0.556,0,18,0,7.792,4.806,-0.328,0.5,0.527,0,18,1,7.839,4.79,-0.275,0.4,0.556,0,19,0,7.878,4.779,-0.22,0.478,0.556,0,19,0,7.924,4.769,-0.164,0.5,0.392,0,19,0,7.974,4.761,-0.125,0.5,0.171,0,19,0,8.023,4.754,-0.108,0.5,-0.087,0,19,0,8.073,4.749,-0.117,0.5,-0.379,0,19,0,8.122,4.743,-0.155,0.408,-0.513,0,19,0,8.163,4.737,-0.206,0.361,-0.556,0,19,0,8.198,4.729,-0.262,0.336,-0.55,0,19,0,8.231,4.721,-0.317,0.304,-0.492,0,19,1,8.259,4.711,-0.366,0.274,-0.451,0,20,0,8.285,4.702,-0.411,0.248,-0.374,0,20,0,8.308,4.692,-0.448,0.224,-0.34,0,20,0,8.328,4.682,-0.482,0.202,-0.303,0,20,0,8.346,4.673,-0.513,0.182,-0.275,0,20,0,8.362,4.664,-0.54,0.164,-0.25,0,20,0,8.376,4.655,-0.565,0.148,-0.227,0,20,0,8.388,4.647,-0.588,0.133,-0.206,0,20,0,8.399,4.64,-0.608,0.12,-0.186,0,20,0,8.409,4.633,-0.627,0.108,-0.169,0,20,1,8.418,4.627,-0.644,0.098,-0.153,0,21,0,8.426,4.621,-0.659,0.088,-0.138,0,21,0,8.433,4.615,-0.673,0.079,-0.125,0,21,0,8.439,4.61,-0.685,0.071,-0.113,0,21,0,8.444,4.606,-0.697,0.064,-0.102,0,21,0,8.449,4.602,-0.707,0.058,-0.092,0,21,0,8.454,4.598,-0.716,0.052,-0.084,0,21,0,8.458,4.595,-0.725,0,0,0,21,0], plans: [[1,1,1.13,1.15,1.26,1.3,1.4,1.45,1.54,1.59,1.69,1.72,1.86,1.82,2.05,1.89,2.22,1.99,2.36,2.14,2.45,2.31,2.5,2.5,2.6,2.68,2.74,2.82,2.9,2.93,3.1,2.97,3.3,2.97,3.5,2.97,3.7,2.97,3.9,2.98,4.1,2.98,4.3,2.98,4.49,3.01,4.67,3.1,4.82,3.23,4.95,3.38,5.03,3.57,5.12,3.74,5.27,3.88,5.45,3.96,5.65,3.97,5.85,3.99,6.03,4.05,6.18,4.19,6.22,4.38,6.23,4.58,6.25,4.78,6.34,4.95,6.49,5.08,6.69,5.12,6.89,5.12,7.09,5.12,7.28,5.08,7.46,4.99,7.62,4.87,7.79,4.77,7.99,4.73,8.19,4.71,8.37,4.65,8.53,4.53,8.53,4.53],[1.08,1.02,1.17,1.2,1.31,1.35,1.45,1.49,1.59,1.63,1.74,1.76,1.93,1.83,2.12,1.89,2.28,2.01,2.41,2.16,2.47,2.35,2.51,2.54,2.62,2.71,2.77,2.85,2.94,2.95,3.14,2.97,3.34,2.97,3.54,2.97,3.74,2.98,3.94,2.98,4.14,2.98,4.34,2.98,4.53,3.03,4.7,3.13,4.85,3.26,4.97,3.42,5.04,3.61,5.15,3.77,5.3,3.91,5.49,3.96,5.69,3.98,5.89,3.99,6.07,4.07,6.19,4.22,6.22,4.42,6.23,4.62,6.26,4.82,6.37,4.98,6.53,5.09,6.73,5.12,6.93,5.12,7.13,5.12,7.32,5.07,7.49,4.96,7.66,4.85,7.83,4.75,8.03,4.73,8.23,4.71,8.41,4.62,8.53,4.53,8.53,4.53],[1.26,1.2,1.35,1.37,1.48,1.52,1.63,1.66,1.78,1.78,1.97,1.86,2.15,1.94,2.3,2.07,2.43,2.23,2.48,2.42,2.55,2.61,2.67,2.76,2.82,2.89,3.01,2.96,3.21,2.97,3.41,2.97,3.61,2.97,3.81,2.98,4.01,2.98,4.21,2.98,4.41,2.99,4.6,3.06,4.76,3.17,4.9,3.32,5,3.49,5.07,3.67,5.2,3.83,5.36,3.94,5.56,3.97,5.76,3.98,5.96,4.01,6.12,4.12,6.21,4.3,6.22,4.5,6.23,4.7,6.29,4.89,6.42,5.03,6.6,5.11,6.8,5.12,7,5.12,7.2,5.11,7.39,5.03,7.55,4.92,7.72,4.81,7.9,4.74,8.1,4.72,8.3,4.69,8.46,4.58,8.53,4.53],[1.54,1.59,1.69,1.73,1.87,1.83,2.05,1.89,2.22,2,2.36,2.14,2.46,2.31,2.5,2.51,2.6,2.68,2.74,2.82,2.9,2.93,3.1,2.97,3.3,2.97,3.5,2.97,3.7,2.97,3.9,2.98,4.1,2.98,4.3,2.98,4.5,3.02,4.67,3.1,4.82,3.24,4.95,3.39,5.03,3.57,5.13,3.75,5.27,3.88,5.45,3.96,5.65,3.97,5.85,3.99,6.04,4.06,6.18,4.19,6.22,4.39,6.23,4.59,6.25,4.78,6.34,4.96,6.5,5.08,6.69,5.12,6.89,5.12,7.09,5.12,7.29,5.08,7.46,4.98,7.63,4.87,7.8,4.76,7.99,4.73,8.19,4.71,8.38,4.64,8.53,4.53,8.53,4.53],[1.96,1.87,2.14,1.93,2.3,2.06,2.44,2.2,2.57,2.35,2.71,2.5,2.85,2.64,3.01,2.76,3.18,2.87,3.36,2.95,3.55,2.97,3.75,2.97,3.95,2.98,4.15,2.98,4.35,2.99,4.55,3.03,4.72,3.14,4.86,3.28,4.98,3.43,5.05,3.62,5.16,3.79,5.31,3.92,5.51,3.97,5.71,3.98,5.9,4,6.08,4.09,6.2,4.24,6.22,4.44,6.23,4.64,6.26,4.84,6.38,5,6.55,5.1,6.75,5.12,6.95,5.12,7.15,5.11,7.34,5.06,7.51,4.95,7.67,4.84,7.85,4.75,8.05,4.72,8.25,4.7,8.42,4.61,8.53,4.53],[4.37,2.99,4.57,2.98,4.77,2.98,4.96,3.02,5.12,3.14,5.25,3.3,5.32,3.48,5.29,3.66,5.35,3.85,5.51,3.95,5.71,3.98,5.91,4,6.08,4.09,6.2,4.24,6.22,4.44,6.23,4.64,6.26,4.84,6.38,5,6.55,5.1,6.75,5.12,6.95,5.12,7.15,5.11,7.34,5.06,7.51,4.95,7.67,4.84,7.85,4.75,8.05,4.72,8.25,4.7,8.42,4.61,8.53,4.53],[4.72,3.03,4.86,3.17,4.97,3.34,5.05,3.52,5.14,3.7,5.27,3.85,5.44,3.95,5.64,3.97,5.84,3.99,6.03,4.05,6.18,4.18,6.22,4.38,6.23,4.58,6.25,4.77,6.33,4.95,6.49,5.08,6.68,5.12,6.88,5.12,7.08,5.12,7.28,5.09,7.45,4.99,7.62,4.88,7.79,4.77,7.98,4.73,8.18,4.71,8.37,4.65,8.52,4.53,8.53,4.53],[4.89,3.07,4.96,3.26,5.02,3.45,5.06,3.64,5.18,3.8,5.34,3.93,5.53,3.97,5.73,3.98,5.93,4,6.1,4.1,6.2,4.27,6.22,4.46,6.23,4.66,6.27,4.86,6.4,5.01,6.57,5.1,6.77,5.12,6.97,5.12,7.17,5.11,7.36,5.05,7.53,4.94,7.69,4.82,7.87,4.74,8.07,4.72,8.27,4.7,8.44,4.6,8.53,4.53],[5.02,3.32,5.04,3.52,5.1,3.71,5.23,3.85,5.4,3.95,5.6,3.97,5.8,3.98,6,4.03,6.15,4.15,6.21,4.34,6.23,4.54,6.24,4.74,6.31,4.92,6.46,5.06,6.65,5.11,6.84,5.12,7.04,5.12,7.24,5.1,7.42,5.01,7.59,4.9,7.75,4.79,7.94,4.73,8.14,4.72,8.34,4.67,8.5,4.55,8.53,4.53],[5.13,3.73,5.28,3.86,5.46,3.95,5.65,3.97,5.85,3.99,6.04,4.06,6.18,4.19,6.22,4.39,6.23,4.59,6.25,4.79,6.34,4.96,6.5,5.08,6.7,5.12,6.9,5.12,7.1,5.12,7.29,5.08,7.46,4.98,7.63,4.87,7.8,4.76,8,4.73,8.19,4.71,8.38,4.64,8.53,4.53,8.53,4.53],[5.32,3.91,5.51,3.97,5.71,3.98,5.91,4,6.09,4.09,6.2,4.25,6.22,4.45,6.23,4.65,6.27,4.84,6.38,5,6.55,5.1,6.75,5.12,6.95,5.12,7.15,5.11,7.34,5.06,7.51,4.95,7.68,4.84,7.85,4.75,8.05,4.72,8.25,4.7,8.43,4.61,8.53,4.53],[5.73,4,5.93,4,6.1,4.1,6.2,4.26,6.22,4.46,6.23,4.66,6.27,4.86,6.4,5.01,6.57,5.1,6.77,5.12,6.97,5.12,7.17,5.11,7.36,5.05,7.53,4.94,7.69,4.82,7.87,4.74,8.07,4.72,8.27,4.7,8.44,4.6,8.53,4.53],[6.05,4.08,6.19,4.21,6.22,4.4,6.23,4.6,6.25,4.8,6.35,4.97,6.51,5.09,6.71,5.12,6.91,5.12,7.11,5.12,7.3,5.07,7.48,4.97,7.64,4.86,7.81,4.76,8.01,4.73,8.21,4.71,8.39,4.63,8.53,4.53,8.53,4.53],[6.19,4.23,6.22,4.43,6.23,4.63,6.26,4.83,6.37,4.99,6.54,5.1,6.74,5.12,6.94,5.12,7.14,5.11,7.33,5.06,7.5,4.96,7.66,4.84,7.84,4.75,8.04,4.73,8.23,4.7,8.41,4.62,8.53,4.53],[6.25,4.61,6.3,4.81,6.4,4.97,6.57,5.09,6.76,5.12,6.96,5.12,7.16,5.11,7.35,5.05,7.52,4.94,7.68,4.83,7.86,4.75,8.06,4.72,8.26,4.7,8.43,4.6,8.53,4.53],[6.31,4.88,6.47,5,6.64,5.1,6.84,5.12,7.04,5.12,7.24,5.1,7.42,5.01,7.58,4.9,7.75,4.79,7.94,4.73,8.14,4.72,8.33,4.67,8.49,4.55,8.53,4.53],[6.49,5.06,6.68,5.12,6.88,5.12,7.08,5.12,7.28,5.09,7.45,4.99,7.62,4.88,7.78,4.77,7.98,4.73,8.18,4.71,8.37,4.65,8.52,4.53,8.53,4.53],[6.9,5.14,7.1,5.12,7.3,5.08,7.47,4.98,7.63,4.87,7.8,4.76,8,4.73,8.2,4.71,8.38,4.64,8.53,4.53,8.53,4.53],[7.38,5.04,7.54,4.93,7.71,4.83,7.91,4.78,8.1,4.74,8.3,4.69,8.46,4.58,8.53,4.53],[7.79,4.81,7.99,4.78,8.19,4.75,8.36,4.66,8.52,4.53,8.53,4.53],[8.23,4.72,8.41,4.63,8.53,4.53,8.53,4.53],[8.41,4.63,8.53,4.53,8.53,4.53]], log: [[0,"[planner]   0.0 s  planned 9.79 m"],[50,"[planner]   5.0 s  no way to the goal"],[73,"[safety]   7.3 s  slow"],[93,"[safety]   9.3 s  stop"],[114,"[safety]  11.4 s  clear"],[120,"[planner]  12.0 s  planned 5.72 m"],[288,"[controller]  28.8 s  arrived at (8.46, 4.59)"]] },
    { near: 0.2, ticks: [1,1,0,0,0,0,-1,1,1,1,0,0,0.3,0,0,0,1,1,0.03,0,0.6,0,0,0,1,1,0.09,0.1,0.556,0,0,0,1.01,1.001,0.146,0.119,0.556,0,0,0,1.022,1.003,0.201,0.119,0.556,0,0,0,1.033,1.005,0.257,0.119,0.556,0,0,0,1.045,1.008,0.312,0.119,0.556,0,0,0,1.056,1.012,0.368,0.119,0.556,0,0,0,1.067,1.016,0.423,0.15,0.556,0,0,0,1.081,1.022,0.479,0.15,0.556,0,0,1,1.094,1.029,0.534,0.163,0.556,0,1,0,1.108,1.037,0.59,0.163,0.556,0,1,0,1.122,1.046,0.646,0.162,0.556,0,1,0,1.135,1.056,0.701,0.218,0.556,0,1,0,1.151,1.07,0.757,0.217,0.556,0,1,0,1.167,1.085,0.812,0.216,0.556,0,1,0,1.182,1.101,0.868,0.316,0.556,0,1,0,1.202,1.125,0.923,0.416,0.542,0,1,0,1.228,1.158,0.978,0.5,0.52,0,1,0,1.255,1.199,1.03,0.5,0.22,0,1,1,1.281,1.242,1.052,0.4,-0.08,0,2,0,1.301,1.277,1.044,0.5,-0.315,0,2,0,1.326,1.32,1.012,0.5,-0.369,0,2,0,1.353,1.363,0.975,0.5,-0.393,0,2,0,1.381,1.404,0.936,0.5,-0.389,0,2,0,1.41,1.444,0.897,0.5,-0.366,0,2,0,1.442,1.483,0.86,0.5,-0.334,0,2,0,1.474,1.521,0.827,0.5,-0.309,0,2,0,1.508,1.558,0.796,0.5,-0.294,0,2,0,1.543,1.594,0.767,0.5,-0.298,0,2,1,1.579,1.629,0.737,0.5,-0.33,0,3,0,1.616,1.662,0.704,0.5,-0.407,0,3,0,1.654,1.694,0.663,0.5,-0.438,0,3,0,1.694,1.725,0.619,0.5,-0.468,0,3,0,1.734,1.754,0.573,0.5,-0.489,0,3,0,1.776,1.781,0.524,0.5,-0.471,0,3,0,1.82,1.806,0.476,0.5,-0.394,0,3,0,1.864,1.829,0.437,0.5,-0.249,0,3,0,1.909,1.85,0.412,0.5,-0.067,0,3,0,1.955,1.87,0.406,0.5,0.109,0,3,1,2.001,1.89,0.417,0.5,0.219,0,4,0,2.047,1.91,0.438,0.5,0.333,0,4,0,2.092,1.932,0.472,0.5,0.407,0,4,0,2.137,1.954,0.512,0.5,0.445,0,4,0,2.18,1.979,0.557,0.5,0.459,0,4,0,2.223,2.005,0.603,0.5,0.451,0,4,0,2.264,2.034,0.648,0.5,0.43,0,4,0,2.304,2.064,0.691,0.5,0.403,0,4,0,2.342,2.096,0.731,0.5,0.391,0,4,0,2.38,2.129,0.77,0.5,0.337,0,4,2,2.415,2.164,0.804,0.5,0.264,0,4,0,2.45,2.2,0.83,0.5,0.185,0,4,0,2.484,2.237,0.849,0.5,0.107,0,4,0,2.517,2.274,0.86,0.5,0.038,0,4,0,2.55,2.312,0.864,0.5,-0.02,0,4,0,2.582,2.35,0.861,0.5,-0.067,0,4,0,2.615,2.388,0.855,0.5,-0.107,0,4,0,2.647,2.426,0.844,0.5,-0.141,0,4,0,2.681,2.463,0.83,0.5,-0.171,0,4,0,2.714,2.5,0.813,0.5,-0.202,0,4,2,2.749,2.537,0.793,0.5,-0.253,0,4,0,2.784,2.572,0.767,0.5,-0.263,0,4,0,2.82,2.607,0.741,0.5,-0.258,0,4,0,2.857,2.641,0.715,0.5,-0.257,0,4,0,2.894,2.673,0.69,0.5,-0.258,0,4,0,2.933,2.705,0.664,0.5,-0.228,0,4,0,2.972,2.736,0.641,0.5,-0.202,0,4,0,3.012,2.766,0.621,0.5,-0.209,0,4,0,3.053,2.795,0.6,0.5,-0.276,0,4,0,3.094,2.823,0.572,0.4,0,0,4,2,3.128,2.845,0.572,0.3,-0.3,0,4,0,3.153,2.861,0.542,0.4,-0.556,0,4,0,3.187,2.882,0.487,0.3,0,0,4,0,3.214,2.896,0.487,0.2,-0.3,0,4,0,3.232,2.905,0.457,0.3,-0.556,0,4,0,3.259,2.918,0.401,0.2,0,0,4,0,3.277,2.926,0.401,0.178,-0.3,0,4,0,3.293,2.933,0.371,0.078,0,0,4,0,3.301,2.936,0.371,0.167,-0.3,0,4,0,3.316,2.942,0.341,0.067,0,0,4,2,3.323,2.944,0.341,0.167,-0.3,0,4,0,3.338,2.95,0.311,0.067,0,0,4,0,3.345,2.952,0.311,0.167,-0.3,0,4,0,3.361,2.957,0.281,0.067,0,0,4,0,3.367,2.959,0.281,0.167,-0.3,0,4,0,3.383,2.964,0.251,0.067,0,0,4,0,3.39,2.965,0.251,0,0,0,4,0,3.39,2.965,0.251,0.1,-0.3,0,4,0,3.399,2.968,0.221,0,0,0,4,0,3.399,2.968,0.221,0.1,-0.3,0,4,2,3.409,2.97,0.191,0,0,0,4,0,3.409,2.97,0.191,0.1,-0.3,0,4,0,3.419,2.972,0.161,0,0,0,4,0,3.419,2.972,0.161,0.1,-0.3,0,4,0,3.429,2.973,0.131,0,0,0,4,0,3.429,2.973,0.131,0.1,-0.3,0,4,0,3.439,2.975,0.101,0,0,0,4,0,3.439,2.975,0.101,0.1,-0.3,0,4,0,3.449,2.976,0.071,0,0,0,4,0,3.449,2.976,0.071,0.1,-0.3,0,4,2,3.459,2.977,0.041,0,0,0,4,0,3.459,2.977,0.041,0.1,-0.162,0,4,0,3.469,2.977,0.025,0.2,-0.117,0,4,0,3.489,2.977,0.013,0.3,-0.091,0,4,0,3.519,2.978,0.004,0.4,-0.053,0,4,0,3.559,2.978,-0.001,0.3,0,0,4,0,3.589,2.978,-0.001,0.4,-0.04,0,4,0,3.629,2.978,-0.005,0.5,-0.02,0,4,0,3.679,2.978,-0.007,0.5,-0.008,0,4,0,3.729,2.977,-0.008,0.5,0.002,0,4,2,3.779,2.977,-0.008,0.5,0.01,0,4,0,3.829,2.977,-0.007,0.5,0.016,0,4,0,3.879,2.976,-0.005,0.5,0.023,0,4,0,3.929,2.976,-0.003,0.5,0.031,0,4,0,3.979,2.976,0,0.5,0.042,0,4,0,4.029,2.976,0.005,0.5,0.059,0,4,0,4.079,2.976,0.011,0.5,0.087,0,4,0,4.129,2.977,0.019,0.5,0.131,0,4,0,4.179,2.978,0.032,0.5,0.201,0,4,0,4.229,2.979,0.053,0.5,0.309,0,4,1,4.278,2.982,0.083,0.4,0.009,0,5,0,4.318,2.985,0.084,0.321,-0.291,0,5,0,4.35,2.988,0.055,0.421,-0.337,0,5,0,4.392,2.99,0.022,0.5,-0.22,0,5,0,4.442,2.991,-0.001,0.5,-0.133,0,5,0,4.492,2.991,-0.014,0.5,-0.048,0,5,0,4.542,2.991,-0.019,0.5,0.038,0,5,0,4.592,2.99,-0.015,0.5,0.133,0,5,0,4.642,2.989,-0.002,0.5,0.25,0,5,0,4.692,2.989,0.023,0.5,0.399,0,5,1,4.742,2.99,0.063,0.4,0.699,0,6,0,4.782,2.993,0.133,0.3,0.999,0,6,0,4.812,2.996,0.233,0.2,1.299,0,6,0,4.831,3.001,0.363,0.1,1.5,0,6,0,4.841,3.005,0.513,0.108,1.2,0,6,0,4.85,3.01,0.633,0.117,0.9,0,6,0,4.86,3.017,0.723,0.16,0.6,0,6,0,4.872,3.027,0.783,0.161,0.556,0,6,0,4.883,3.039,0.839,0.16,0.556,0,6,0,4.894,3.051,0.894,0.211,0.556,0,6,1,4.907,3.067,0.95,0.244,0.556,0,7,0,4.921,3.087,1.005,0.242,0.556,0,7,0,4.934,3.107,1.061,0.305,0.556,0,7,0,4.949,3.134,1.116,0.302,0.556,0,7,0,4.962,3.161,1.172,0.374,0.556,0,7,0,4.977,3.196,1.228,0.45,0.556,0,7,0,4.992,3.238,1.283,0.5,0.505,0,7,0,5.006,3.286,1.334,0.5,0.381,0,7,0,5.018,3.335,1.372,0.5,0.229,0,7,0,5.028,3.384,1.395,0.5,0.229,0,7,1,5.036,3.433,1.418,0.5,0.229,0,8,0,5.044,3.482,1.441,0.5,0.229,0,8,0,5.05,3.532,1.463,0.5,0.229,0,8,0,5.056,3.582,1.486,0.5,0.229,0,8,0,5.06,3.631,1.509,0,0,3,8,0,5.06,3.631,1.509,0,0,3,8,0,5.06,3.631,1.509,0,0,3,8,0,5.06,3.631,1.509,0,0,3,8,0,5.06,3.631,1.509,0,0,3,8,0,5.06,3.631,1.509,0,0,3,8,1,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,1,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,1,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,1,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0,5.06,3.631,1.509,0,0,3,9,0], plans: [[1,1,1.13,1.15,1.26,1.3,1.4,1.45,1.54,1.59,1.69,1.72,1.86,1.82,2.05,1.89,2.22,1.99,2.36,2.14,2.45,2.31,2.5,2.5,2.6,2.68,2.74,2.82,2.9,2.93,3.1,2.97,3.3,2.97,3.5,2.97,3.7,2.97,3.9,2.98,4.1,2.98,4.3,2.98,4.49,3.01,4.67,3.1,4.82,3.23,4.95,3.38,5.03,3.57,5.12,3.74,5.27,3.88,5.45,3.96,5.65,3.97,5.85,3.99,6.03,4.05,6.18,4.19,6.22,4.38,6.23,4.58,6.25,4.78,6.34,4.95,6.49,5.08,6.69,5.12,6.89,5.12,7.09,5.12,7.28,5.08,7.46,4.99,7.62,4.87,7.79,4.77,7.99,4.73,8.19,4.71,8.37,4.65,8.53,4.53,8.53,4.53],[1.08,1.02,1.17,1.2,1.31,1.35,1.45,1.49,1.59,1.63,1.74,1.76,1.93,1.83,2.12,1.89,2.28,2.01,2.41,2.16,2.47,2.35,2.51,2.54,2.62,2.71,2.77,2.85,2.94,2.95,3.14,2.97,3.34,2.97,3.54,2.97,3.74,2.98,3.94,2.98,4.14,2.98,4.34,2.98,4.53,3.03,4.7,3.13,4.85,3.26,4.97,3.42,5.04,3.61,5.15,3.77,5.3,3.91,5.49,3.96,5.69,3.98,5.89,3.99,6.07,4.07,6.19,4.22,6.22,4.42,6.23,4.62,6.26,4.82,6.37,4.98,6.53,5.09,6.73,5.12,6.93,5.12,7.13,5.12,7.32,5.07,7.49,4.96,7.66,4.85,7.83,4.75,8.03,4.73,8.23,4.71,8.41,4.62,8.53,4.53,8.53,4.53],[1.26,1.2,1.35,1.37,1.48,1.52,1.63,1.66,1.78,1.78,1.97,1.86,2.15,1.94,2.3,2.07,2.43,2.23,2.48,2.42,2.55,2.61,2.67,2.76,2.82,2.89,3.01,2.96,3.21,2.97,3.41,2.97,3.61,2.97,3.81,2.98,4.01,2.98,4.21,2.98,4.41,2.99,4.6,3.06,4.76,3.17,4.9,3.32,5,3.49,5.07,3.67,5.2,3.83,5.36,3.94,5.56,3.97,5.76,3.98,5.96,4.01,6.12,4.12,6.21,4.3,6.22,4.5,6.23,4.7,6.29,4.89,6.42,5.03,6.6,5.11,6.8,5.12,7,5.12,7.2,5.11,7.39,5.03,7.55,4.92,7.72,4.81,7.9,4.74,8.1,4.72,8.3,4.69,8.46,4.58,8.53,4.53],[1.54,1.59,1.69,1.73,1.87,1.83,2.05,1.89,2.22,2,2.36,2.14,2.46,2.31,2.5,2.51,2.6,2.68,2.74,2.82,2.9,2.93,3.1,2.97,3.3,2.97,3.5,2.97,3.7,2.97,3.9,2.98,4.1,2.98,4.3,2.98,4.5,3.02,4.67,3.1,4.82,3.24,4.95,3.39,5.03,3.57,5.13,3.75,5.27,3.88,5.45,3.96,5.65,3.97,5.85,3.99,6.04,4.06,6.18,4.19,6.22,4.39,6.23,4.59,6.25,4.78,6.34,4.96,6.5,5.08,6.69,5.12,6.89,5.12,7.09,5.12,7.29,5.08,7.46,4.98,7.63,4.87,7.8,4.76,7.99,4.73,8.19,4.71,8.38,4.64,8.53,4.53,8.53,4.53],[1.96,1.87,2.14,1.93,2.3,2.06,2.44,2.2,2.57,2.35,2.71,2.5,2.85,2.64,3.01,2.76,3.18,2.87,3.36,2.95,3.55,2.97,3.75,2.97,3.95,2.98,4.15,2.98,4.35,2.99,4.55,3.03,4.72,3.14,4.86,3.28,4.98,3.43,5.05,3.62,5.16,3.79,5.31,3.92,5.51,3.97,5.71,3.98,5.9,4,6.08,4.09,6.2,4.24,6.22,4.44,6.23,4.64,6.26,4.84,6.38,5,6.55,5.1,6.75,5.12,6.95,5.12,7.15,5.11,7.34,5.06,7.51,4.95,7.67,4.84,7.85,4.75,8.05,4.72,8.25,4.7,8.42,4.61,8.53,4.53],[4.23,2.98,4.43,2.98,4.63,2.98,4.83,2.99,5.01,3.05,5.16,3.19,5.25,3.37,5.28,3.57,5.3,3.76,5.42,3.92,5.61,3.97,5.81,3.98,6,4.04,6.16,4.16,6.22,4.35,6.23,4.55,6.24,4.75,6.32,4.93,6.46,5.06,6.66,5.12,6.86,5.12,7.06,5.12,7.25,5.09,7.43,5.01,7.6,4.89,7.76,4.78,7.95,4.73,8.15,4.72,8.35,4.66,8.5,4.54,8.53,4.53],[4.69,2.99,4.83,3.14,4.95,3.29,5.03,3.48,5.11,3.66,5.24,3.81,5.4,3.93,5.59,3.97,5.79,3.98,5.99,4.03,6.14,4.15,6.21,4.33,6.23,4.53,6.24,4.73,6.3,4.91,6.45,5.05,6.63,5.11,6.83,5.12,7.03,5.12,7.23,5.1,7.41,5.02,7.58,4.9,7.74,4.79,7.93,4.73,8.13,4.72,8.33,4.67,8.49,4.56,8.53,4.53],[4.89,3.05,4.96,3.24,5.01,3.43,5.06,3.63,5.17,3.79,5.32,3.92,5.51,3.97,5.71,3.98,5.91,4,6.09,4.09,6.2,4.25,6.22,4.45,6.23,4.65,6.27,4.84,6.39,5,6.56,5.1,6.76,5.12,6.96,5.12,7.15,5.11,7.35,5.06,7.51,4.95,7.68,4.83,7.86,4.75,8.05,4.72,8.25,4.7,8.43,4.61,8.53,4.53],[5.03,3.38,5.05,3.58,5.14,3.76,5.28,3.89,5.47,3.96,5.67,3.98,5.87,3.99,6.05,4.06,6.19,4.21,6.22,4.4,6.23,4.6,6.25,4.8,6.35,4.97,6.51,5.09,6.71,5.12,6.91,5.12,7.11,5.12,7.3,5.08,7.48,4.97,7.64,4.86,7.82,4.77,8.01,4.73,8.21,4.71,8.39,4.63,8.53,4.53,8.53,4.53],[5.06,3.63,5.19,3.78,5.35,3.91,5.54,3.96,5.74,3.98,5.93,4.01,6.1,4.11,6.21,4.27,6.22,4.47,6.23,4.67,6.27,4.87,6.4,5.02,6.58,5.11,6.78,5.12,6.98,5.12,7.18,5.11,7.37,5.05,7.53,4.94,7.7,4.83,7.9,4.78,8.1,4.76,8.29,4.7,8.45,4.59,8.53,4.53]], log: [[0,"[planner]   0.0 s  planned 9.79 m"],[50,"[planner]   5.0 s  no way to the goal"],[120,"[planner]  12.0 s  planned 5.82 m"],[155,"[safety]  15.5 s  watchdog"]] }
  ];
  var RV_PEOPLE = [
    [[0, 2.2, 1.3]],
    [[2, 1.6, 4.0], [3, 1.6, 3.05], [5.4, 4.0, 3.0], [10, 4.0, 3.0], [11.25, 5.0, 3.05], [12.45, 5.0, 4.0], [13.45, 4.2, 4.0]]
  ], RV_R = 0.15, RV_PR = 0.2, RV_GOAL = [8.5, 4.5], RV_NAMES = ["the trip", "no scans", "hangs at 15 s"];
  var RV_WHY = ["clear", "slow", "stop", "watchdog"], RV_WALLS = null, rvBeamCache = {};
  function rvPersonAt(k, t) {
    var P = RV_PEOPLE[k]; if (t <= P[0][0]) return [P[0][1], P[0][2]];
    for (var i = 1; i < P.length; i++) if (t < P[i][0]) { var f = (t - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return [P[i - 1][1] + f * (P[i][1] - P[i - 1][1]), P[i - 1][2] + f * (P[i][2] - P[i - 1][2])]; }
    var L = P[P.length - 1]; return [L[1], L[2]];
  }
  function rvWall(x, y) {
    if (!RV_WALLS) RV_WALLS = ofGrid(false);
    var c = Math.floor(x / OF_CELL), r = Math.floor(y / OF_CELL);
    return c < 0 || r < 0 || c >= OF_COLS || r >= OF_ROWS || RV_WALLS[r][c] === "#";
  }
  function rvTick(run, k) { var T = RV_RUNS[run].ticks, i = 8 * k; return { k: k, t: k / 10, x: T[i], y: T[i + 1], f: T[i + 2], v: T[i + 3], w: T[i + 4], why: T[i + 5], plan: T[i + 6], pub: T[i + 7] }; }
  function rvBeams(run, k) {   // [ex, ey, person?] for each of the 360 beams, or null where nothing is within 8 m
    var key = run + "," + k; if (rvBeamCache[key]) return rvBeamCache[key];
    var st = rvTick(run, k), out = [], people = [rvPersonAt(0, st.t), rvPersonAt(1, st.t)];
    for (var i = 0; i < 360; i++) {
      var a = st.f + Math.fround(-Math.PI) + i * Math.fround(2 * Math.PI / 360), dx = Math.cos(a), dy = Math.sin(a), best = Infinity;
      people.forEach(function (p) {
        var cx = p[0] - st.x, cy = p[1] - st.y, along = cx * dx + cy * dy, off2 = cx * cx + cy * cy - along * along;
        if (along > 0 && off2 < RV_PR * RV_PR) best = Math.min(best, along - Math.sqrt(RV_PR * RV_PR - off2));
      });
      var hit = null;
      for (var n = 0; n * 0.01 < Math.min(best, 8); n++) if (rvWall(st.x + n * 0.01 * dx, st.y + n * 0.01 * dy)) { hit = [st.x + n * 0.01 * dx, st.y + n * 0.01 * dy, false]; break; }
      if (!hit && best < 8) hit = [st.x + best * dx, st.y + best * dy, true];
      out.push(hit);
    }
    var keys = Object.keys(rvBeamCache); if (keys.length > 40) delete rvBeamCache[keys[0]];
    rvBeamCache[key] = out; return out;
  }
  function rvAt(s) {   // the tick showing, the fraction of the way through it, and what each node last said
    var R = RV_RUNS[s.run], n = R.ticks.length / 8, c = Math.min(n - 1, s.t * (n - 1)), k = Math.floor(c), st = rvTick(s.run, k), said = { planner: "waiting for a goal", controller: "", safety: "clear" }, lines = [];
    R.log.forEach(function (l) { if (l[0] <= k) { lines.push(l[1]); var m = l[1].match(/^\[(\w+)\]\s+[\d.]+ s  (.*)$/); if (m) said[m[1]] = m[2]; } });
    var arrived = R.log.some(function (l) { return l[0] <= k && /arrived/.test(l[1]); }), hung = s.run === 2 && st.t >= 15;
    said.controller = hung ? "silent: it hangs" : arrived ? "arrived" : st.v === 0 && st.w === 0 ? "waiting" : (st.v.toFixed(2) + " m/s");
    said.safety = RV_WHY[st.why] === "clear" && st.why === 0 ? "passing it on" : RV_WHY[st.why];
    var path = st.plan >= 0 ? R.plans[st.plan] : null;
    return { R: R, k: k, f: c - k, st: st, said: said, lines: lines, path: path, hung: hung, arrived: arrived, last: k === n - 1 };
  }
  function rvGraph(ctx, x0, y0, w, h, A, th) {   // the four nodes and the messages between them this tick
    var bw = Math.min(124, w * 0.46), bh = 38, sw = Math.min(84, w * 0.3), mono = "ui-monospace, Menlo, monospace";
    var cx = x0 + bw / 2 + 4, sx = x0 + w - sw / 2 - 4, P = { planner: [cx, y0 + bh / 2], controller: [cx, y0 + h / 2], safety: [cx, y0 + h - bh / 2], sim: [sx, y0 + h / 2] };
    var warn = { safety: A.st.why > 0, controller: A.hung, planner: /no way/.test(A.said.planner) };
    var stage = A.f < 0.34 ? 0 : A.f < 0.67 ? 1 : 2, pulse = (A.f - stage / 3) * 3, moving = !A.arrived;
    function arrow(pts, label, state, lx, ly) {   // state 0 silent, 1 used, 2 a message on its way now
      ctx.strokeStyle = state ? th.accent : th.line; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = state === 2 ? 2.5 : 1.2;
      ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke();
      var e = pts[pts.length - 1], q = pts[pts.length - 2], L = Math.hypot(e[0] - q[0], e[1] - q[1]), ux = (e[0] - q[0]) / L, uy = (e[1] - q[1]) / L;
      ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(e[0] - 8 * ux + 4 * uy, e[1] - 8 * uy - 4 * ux); ctx.lineTo(e[0] - 8 * ux - 4 * uy, e[1] - 8 * uy + 4 * ux); ctx.fill();
      if (state === 2) {
        var lens = [], total = 0; for (var i = 1; i < pts.length; i++) { lens.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); total += lens[i - 1]; }
        var d = pulse * total; for (i = 1; i < pts.length; i++) { if (d <= lens[i - 1]) { var f = d / lens[i - 1]; ctx.beginPath(); ctx.arc(pts[i - 1][0] + f * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1]), 4, 0, 7); ctx.fill(); break; } d -= lens[i - 1]; }
      }
      ctx.fillStyle = state ? th.ink : th.dim; ctx.font = "10px " + mono; ctx.textAlign = "center"; ctx.fillText(label, lx, ly);
    }
    var sl = P.sim[0] - sw / 2, right = cx + bw / 2;
    arrow([[sl, P.sim[1] - 12], [right, P.planner[1]]], "scan, odom", moving ? (stage === 0 ? 2 : 1) : 0, (sl + right) / 2 + 8, (P.sim[1] + P.planner[1]) / 2 - 12);
    arrow([[sl, P.sim[1]], [right, P.controller[1]]], "scan, odom", moving ? (stage === 0 ? 2 : 1) : 0, (sl + right) / 2, P.sim[1] - 6);
    arrow([[sl, P.sim[1] + 12], [right, P.safety[1] - 8]], "scan", moving ? (stage === 0 ? 2 : 1) : 0, (sl + right) / 2 + 8, (P.sim[1] + P.safety[1]) / 2 + 2);
    arrow([[cx, P.planner[1] + bh / 2], [cx, P.controller[1] - bh / 2]], A.st.pub === 2 ? "no plan" : "plan", A.st.pub === 1 ? (stage === 1 ? 2 : 1) : 0, cx - 30, (P.planner[1] + P.controller[1]) / 2);
    arrow([[cx, P.controller[1] + bh / 2], [cx, P.safety[1] - bh / 2]], A.hung ? "(nothing)" : "cmd_vel_nav", moving && !A.hung ? (stage === 1 ? 2 : 1) : 0, cx - 42, (P.controller[1] + P.safety[1]) / 2);
    var sends = moving && (!A.hung || A.st.why === 3);
    arrow([[right, P.safety[1] + 8], [P.sim[0], P.safety[1] + 8], [P.sim[0], P.sim[1] + bh / 2]], sends ? "cmd_vel" : "(nothing new)", sends ? (stage === 2 ? 2 : 1) : 0, (right + P.sim[0]) / 2, P.safety[1] + 22);
    Object.keys(P).forEach(function (name) {
      var x = P[name][0], y = P[name][1], ww = name === "sim" ? sw : bw;
      ctx.fillStyle = th.card; ctx.fillRect(x - ww / 2, y - bh / 2, ww, bh);
      ctx.strokeStyle = warn[name] ? "#c2412d" : th.ink; ctx.lineWidth = 1.5; ctx.strokeRect(x - ww / 2, y - bh / 2, ww, bh);
      ctx.textAlign = "center"; ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.fillText(name, x, y - 7);
      var line = name === "sim" ? A.st.t.toFixed(1) + " s" : A.said[name];
      ctx.fillStyle = warn[name] ? "#c2412d" : th.ink; ctx.font = "600 " + (line.length > 15 ? 9 : 11) + "px " + mono; ctx.fillText(line, x, y + 10);
    });
  }
  S.rover = {
    title: "The whole rover: four nodes, two people, one trip",
    animate: true,
    aspect: 0.46,
    duration: function (s) { return 400 * RV_RUNS[s.run].ticks.length / 80; },
    camera3d: { position: [5.0, -4.2, 7.2], target: [5.0, 3.0, 0] },
    zoom: [2, 30],
    controls: [
      { key: "run", label: "run (0 the trip, 1 the controller gets no scans, 2 it hangs at 15 s)", min: 0, max: 2, step: 1, value: 0 },
      { key: "beams", label: "lidar beams (0 hidden, 1 shown)", min: 0, max: 1, step: 1, value: 1 }
    ],
    readout: function (s) {
      var A = rvAt(s), st = A.st, last = A.lines.length ? A.lines[A.lines.length - 1] : "";
      var head = RV_NAMES[s.run] + ": " + st.t.toFixed(1) + " s &nbsp; wheels <b>" + st.v.toFixed(2) + " m/s</b>, turning <b>" + st.w.toFixed(2) + " rad/s</b> &nbsp; safety <b>" + RV_WHY[st.why] + "</b>";
      if (A.last) head += " &nbsp; nearest anyone came: <b>" + A.R.near.toFixed(2) + " m</b>";
      return head + (last ? "<br><span style=\"font-family: ui-monospace, Menlo, monospace\">" + last + "</span>" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = rvAt(s), st = A.st, lw = Math.round(w * 0.64), g = ofGrid(false), O = ofDraw(ctx, w, h - 84, th, g, lw), u = O.u / OF_CELL;
      function px(x) { return O.X(0) + x * u; } function py(y) { return O.Y(0) - y * u; }
      if (s.beams) {
        rvBeams(s.run, A.k).forEach(function (b, i) {
          if (!b) return;
          if (i % 4 === 0) { ctx.strokeStyle = b[2] ? "#d9622b" : (th.dark ? "#6f8fbf" : "#7d95bd"); ctx.globalAlpha = 0.25; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px(st.x), py(st.y)); ctx.lineTo(px(b[0]), py(b[1])); ctx.stroke(); }
          ctx.globalAlpha = 1; ctx.fillStyle = b[2] ? "#d9622b" : (th.dark ? "#9fb4d8" : "#4f6b99"); ctx.fillRect(px(b[0]) - 1.2, py(b[1]) - 1.2, 2.4, 2.4);
        });
      }
      if (A.path) { ctx.strokeStyle = th.accent; ctx.lineWidth = 2.5; ctx.beginPath(); for (var i = 0; i < A.path.length; i += 2) { if (i) ctx.lineTo(px(A.path[i]), py(A.path[i + 1])); else ctx.moveTo(px(A.path[i]), py(A.path[i + 1])); } ctx.stroke(); }
      ofFlag(ctx, px(RV_GOAL[0]), py(RV_GOAL[1]), O.u, "#d9622b");
      ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.beginPath();
      for (var k = 0; k <= A.k; k++) { var q = rvTick(s.run, k); if (k) ctx.lineTo(px(q.x), py(q.y)); else ctx.moveTo(px(q.x), py(q.y)); }
      ctx.stroke(); ctx.setLineDash([]);
      [0, 1].forEach(function (n) { var p = rvPersonAt(n, st.t); ctx.fillStyle = "#e0a030"; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(px(p[0]), py(p[1]), RV_PR * u, 0, 7); ctx.fill(); ctx.globalAlpha = 1; });
      ctx.strokeStyle = st.why ? "#c2412d" : th.ink; ctx.lineWidth = st.why ? 2.5 : 1.5; ctx.beginPath(); ctx.arc(px(st.x), py(st.y), RV_R * u, 0, 7); ctx.stroke();
      drawRoverTop(ctx, px(st.x), py(st.y), st.f, 0.1 * u, th);
      rvGraph(ctx, lw + 4, O.Y(OF_ROWS), w - lw - 12, O.Y(0) - O.Y(OF_ROWS), A, th);
      var ly = O.Y(0) + 8; ctx.textAlign = "left"; ctx.font = "11px ui-monospace, Menlo, monospace";
      A.lines.slice(-4).forEach(function (l, n, all) { ctx.fillStyle = n === all.length - 1 ? th.ink : th.dim; ctx.fillText(l, 22, ly + 14 * n + 10); });
      ctx.fillStyle = th.dim; ctx.textAlign = "right";
      ctx.fillText("green: the plan being followed   orange: lidar hits off the map   yellow: people", w - 10, h - 6);
    },
    setup3d: function (T, scene, th) {
      ofBuild3d(T, scene, th, ofGrid(false));
      for (var i = 0; i < 2; i++) scene.remove(scene.children[scene.children.length - 1]);   // ofBuild3d's flag stands at Part 12's goal; this goal is (8.5, 4.5)
      var pole = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.8, 8), new T.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.6, roughness: 0.4 }));
      pole.rotation.x = Math.PI / 2; pole.position.set(RV_GOAL[0], RV_GOAL[1], 0.4); pole.castShadow = true; scene.add(pole);
      var flag = new T.Mesh(new T.PlaneGeometry(0.22, 0.14), new T.MeshStandardMaterial({ color: 0xd9622b, side: T.DoubleSide }));
      flag.rotation.x = Math.PI / 2; flag.position.set(RV_GOAL[0] + 0.11, RV_GOAL[1], 0.72); scene.add(flag);
      var plan = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial({ color: new T.Color(th.accent) })); plan.frustumCulled = false; scene.add(plan);
      var trail = new T.Line(new T.BufferGeometry(), new T.LineDashedMaterial({ color: new T.Color(th.ink), dashSize: 0.06, gapSize: 0.05 })); trail.frustumCulled = false; scene.add(trail);
      var bg = new T.BufferGeometry(); bg.setAttribute("position", new T.BufferAttribute(new Float32Array(360 * 6), 3)); bg.setAttribute("color", new T.BufferAttribute(new Float32Array(360 * 6), 3));
      var beams = new T.LineSegments(bg, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45 })); beams.frustumCulled = false; scene.add(beams);
      var people = [0, 1].map(function () {
        var person = new T.Group(), skin = new T.MeshStandardMaterial({ color: 0xe0a030, roughness: 0.6 }), dark = new T.MeshStandardMaterial({ color: 0x3a4049, roughness: 0.7 });
        var legs = new T.Mesh(new T.CylinderGeometry(0.1, 0.12, 0.8, 16), dark); legs.rotation.x = Math.PI / 2; legs.position.z = 0.4; legs.castShadow = true; person.add(legs);
        var body = new T.Mesh(new T.CylinderGeometry(0.18, 0.14, 0.65, 16), skin); body.rotation.x = Math.PI / 2; body.position.z = 1.12; body.castShadow = true; person.add(body);
        var head = new T.Mesh(new T.SphereGeometry(0.1, 20, 14), new T.MeshStandardMaterial({ color: 0xd9b08c, roughness: 0.6 })); head.position.z = 1.58; head.castShadow = true; person.add(head);
        person.scale.set(1, 1, 0.7); scene.add(person); return person;   // shorter than life, so as not to hide the rooms behind the half-metre walls
      });
      var ring = new T.Mesh(new T.RingGeometry(0.145, 0.16, 64), new T.MeshBasicMaterial({ color: new T.Color(th.ink), side: T.DoubleSide })); scene.add(ring);
      var rover = makeRover(T, th.accent); rover.group.scale.setScalar(0.15 / 0.33); scene.add(rover.group);
      var signs = ["planner", "controller", "safety"].map(function (name, i) { var sp = rgSign(T, th, 1.9); sp.position.set(2.2 + i * 2.8, 6.9, 1.3); scene.add(sp); return sp; });
      function setLine(line, pts) { line.geometry.setAttribute("position", new T.Float32BufferAttribute(pts, 3)); line.geometry.computeBoundingSphere(); }
      return { plan: plan, trail: trail, beams: beams, people: people, ring: ring, rover: rover, signs: signs, shown: -2, th: th, setLine: setLine };
    },
    update3d: function (h, s) {
      var A = rvAt(s), st = A.st;
      if (h.shown !== s.run * 1000 + st.plan) {
        h.shown = s.run * 1000 + st.plan; var pts = [];
        if (A.path) for (var i = 0; i < A.path.length; i += 2) pts.push(A.path[i], A.path[i + 1], 0.02);
        h.setLine(h.plan, pts);
      }
      var tp = [];
      for (var k = 0; k <= A.k; k++) { var q = rvTick(s.run, k); tp.push(q.x, q.y, 0.015); }
      h.setLine(h.trail, tp); h.trail.computeLineDistances();
      var pos = h.beams.geometry.attributes.position, col = h.beams.geometry.attributes.color, n = 0;
      if (s.beams) rvBeams(s.run, A.k).forEach(function (b, i) {
        if (!b || i % 2) return;
        var c = b[2] ? [0.85, 0.38, 0.17] : [0.45, 0.58, 0.8];
        pos.setXYZ(n, st.x, st.y, 0.12); pos.setXYZ(n + 1, b[0], b[1], 0.12); col.setXYZ(n, c[0], c[1], c[2]); col.setXYZ(n + 1, c[0], c[1], c[2]); n += 2;
      });
      pos.needsUpdate = true; col.needsUpdate = true; h.beams.geometry.setDrawRange(0, n);
      h.people.forEach(function (p, i) { var q = rvPersonAt(i, st.t); p.position.set(q[0], q[1], 0); });
      h.rover.group.position.set(st.x, st.y, 0); h.rover.group.rotation.z = st.f; h.ring.position.set(st.x, st.y, 0.03);
      h.ring.material.color.set(st.why ? 0xc2412d : h.th.ink);
      rgWrite(h.signs[0], "planner", A.said.planner.replace(" to the goal", ""), /no way/.test(A.said.planner));
      rgWrite(h.signs[1], "controller", A.said.controller.replace("silent: it hangs", "silent"), A.hung);
      rgWrite(h.signs[2], "safety", A.said.safety, st.why > 0);
    }
  };

  // ---- lesson 13.5: the same frame decoded by a laptop build and a board build ----
  // cbPath repeats drive.cpp: the speed byte as the code reads it, 10 deg/s, lesson 8.1's motion
  // in 1 ms steps for 10 s, keeping every 100th pose. In the room of the demo (6 m by 5 m round
  // the start) a path stops where the rover, 0.28 m to its corners, would touch a wall.
  var CB_ROOM = { x0: -3, x1: 3, y0: -2.5, y1: 2.5 }, CB_REACH = 0.28;
  var CB_X86 = [["endbr64", "f3 0f 1e fa"], ["mulsd", "f2 0f 59 0d 00 00 00 00"], ["subsd", "f2 0f 5c c1"], ["ret", "c3"]];
  var CB_ARM = [["adrp", "90 00 00 00"], ["ldr", "fd 40 00 02"], ["fmsub", "1f 42 80 20"], ["ret", "d6 5f 03 c0"]];
  function cbSigned(b) { return b > 127 ? b - 256 : b; }
  function cbPath(cm) {
    if (!cbPath.c) cbPath.c = {}; if (cbPath.c[cm] !== undefined) return cbPath.c[cm];
    var v = cm / 100.0, w = 10 * 3.141592653589793 / 180.0, x = 0, y = 0, f = 0, pts = [{ x: 0, y: 0, f: 0 }], hit = -1;
    for (var i = 1; i <= 10000; i++) {
      x += v * Math.cos(f) * 0.001; y += v * Math.sin(f) * 0.001; f += w * 0.001;
      if (hit < 0 && (x - CB_REACH < CB_ROOM.x0 || x + CB_REACH > CB_ROOM.x1 || y - CB_REACH < CB_ROOM.y0 || y + CB_REACH > CB_ROOM.y1)) hit = i / 1000;
      if (i % 100 === 0) pts.push({ x: x, y: y, f: f });
    }
    return (cbPath.c[cm] = { cm: cm, pts: pts, hit: hit, end: { x: x, y: y, f: f } });
  }
  function cbAt(s) {
    var b = Math.round(s.byte), lap = cbSigned(b), brd = s.fixed ? cbSigned(b) : b, t = s.t * 10;
    function at(P) {
      var tt = P.hit >= 0 ? Math.min(t, P.hit) : t, c = tt * 10, k = Math.min(99, Math.floor(c)), u = c - k, a = P.pts[k], z = P.pts[k + 1];
      return { x: a.x + (z.x - a.x) * u, y: a.y + (z.y - a.y) * u, f: a.f + (z.f - a.f) * u, k: c, stopped: P.hit >= 0 && t >= P.hit };
    }
    var L = cbPath(lap), B = cbPath(brd);
    return { b: b, t: t, L: L, B: B, l: at(L), r: at(B) };
  }
  function cbHex(b) { return (b < 16 ? "0" : "") + b.toString(16).toUpperCase(); }

  S.crossbuild = {
    title: "One frame, two builds: the laptop and the rover's board",
    animate: true,
    aspect: 0.46,
    duration: function () { return 6000; },
    camera3d: { position: [-0.5, -6.4, 5.2], target: [0, 0.2, 0] },
    zoom: [1.5, 30],
    controls: [
      { key: "byte", label: "speed byte from the motor board (0 to 255; 240 is 0xF0)", min: 0, max: 255, step: 1, value: 240 },
      { key: "fixed", label: "the code reads it as (0 plain char, 1 std::int8_t)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var A = cbAt(s);
      function where(p, P) { return "(" + p.x.toFixed(2) + ", " + p.y.toFixed(2) + ")" + (p.stopped ? " <b>hit the wall at " + P.hit.toFixed(1) + " s</b>" : ""); }
      return "byte 0x" + cbHex(A.b) + " &nbsp; laptop reads <b>" + A.L.cm + " cm/s</b>, board reads <b>" + A.B.cm + " cm/s</b>" +
        (A.L.cm === A.B.cm ? " (the same)" : " <span class=\"over\">(different)</span>") +
        " &nbsp; t = " + A.t.toFixed(1) + " s &nbsp; laptop " + where(A.l, A.L) + " &nbsp; board " + where(A.r, A.B);
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = cbAt(s), red = "#c2412d", grey = th.dark ? "#c9ced6" : "#5f5b53", mono = "ui-monospace, Menlo, monospace";
      // the room, from above, on the left
      var R = CB_ROOM, mw = w * 0.5, u = Math.min((mw - 30) / (R.x1 - R.x0), (h - 40) / (R.y1 - R.y0)), ox = 16 - R.x0 * u, oy = 16 + R.y1 * u;
      function X(x) { return ox + x * u; } function Y(y) { return oy - y * u; }
      ctx.fillStyle = th.dark ? "#23272c" : "#f1eee7"; ctx.fillRect(X(R.x0), Y(R.y1), (R.x1 - R.x0) * u, (R.y1 - R.y0) * u);
      ctx.strokeStyle = th.line; ctx.lineWidth = 1;
      for (var gx = Math.ceil(R.x0); gx <= R.x1; gx++) { ctx.beginPath(); ctx.moveTo(X(gx), Y(R.y0)); ctx.lineTo(X(gx), Y(R.y1)); ctx.stroke(); }
      for (var gy = Math.ceil(R.y0); gy <= R.y1; gy++) { ctx.beginPath(); ctx.moveTo(X(R.x0), Y(gy)); ctx.lineTo(X(R.x1), Y(gy)); ctx.stroke(); }
      ctx.strokeStyle = th.ink; ctx.lineWidth = 4; ctx.strokeRect(X(R.x0), Y(R.y1), (R.x1 - R.x0) * u, (R.y1 - R.y0) * u);
      ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("the room, 6 m by 5 m; 1 m grid", X(R.x0), Y(R.y0) + 6);
      function path(P, p, col, dash) {
        ctx.save(); ctx.beginPath(); ctx.rect(X(R.x0), Y(R.y1), (R.x1 - R.x0) * u, (R.y1 - R.y0) * u); ctx.clip();
        ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash(dash ? [6, 4] : []); ctx.beginPath(); ctx.moveTo(X(0), Y(0));
        var n = Math.floor(p.k); for (var i = 1; i <= n; i++) ctx.lineTo(X(P.pts[i].x), Y(P.pts[i].y));
        ctx.lineTo(X(p.x), Y(p.y)); ctx.stroke(); ctx.restore();
      }
      function robot(p, col, ghost) {
        ctx.save(); ctx.translate(X(p.x), Y(p.y)); ctx.rotate(-p.f);
        ctx.globalAlpha = ghost ? 0.55 : 1; ctx.fillStyle = col; ctx.fillRect(-0.28 * u, -0.18 * u, 0.56 * u, 0.36 * u);
        ctx.fillStyle = th.dark ? "#17191c" : "#ffffff"; ctx.beginPath(); ctx.moveTo(0.22 * u, 0); ctx.lineTo(0.08 * u, 0.09 * u); ctx.lineTo(0.08 * u, -0.09 * u); ctx.fill();
        ctx.restore();
        if (p.stopped) { ctx.strokeStyle = red; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 0.42 * u, 0, 7); ctx.stroke(); }
      }
      path(A.L, A.l, grey, true); path(A.B, A.r, th.accent, false);
      robot(A.l, grey, true); robot(A.r, th.accent, false);
      // the frame and what each build makes of it, on the right
      var x0 = mw + 16, cw = w - x0 - 14, y = 18, bw = Math.min(46, cw / 10);
      ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillStyle = th.dim; ctx.font = "11px " + mono;
      ctx.fillText("the frame from the motor board", x0, y); y += 18;
      ["A5", cbHex(A.b), "0A"].forEach(function (t, i) {
        ctx.strokeStyle = i === 1 ? th.accent : th.line; ctx.lineWidth = i === 1 ? 2.5 : 1.5; ctx.strokeRect(x0 + i * (bw + 6), y, bw, 26);
        ctx.fillStyle = th.ink; ctx.textAlign = "center"; ctx.font = "600 13px " + mono; ctx.fillText(t, x0 + i * (bw + 6) + bw / 2, y + 13);
      });
      ctx.textAlign = "left"; ctx.font = "11px " + mono; ctx.fillStyle = th.dim;
      ctx.fillText("start, speed, turn", x0 + 3 * (bw + 6) + 4, y + 13); y += 40;
      var bitw = Math.min(26, cw / 9);
      for (var k = 0; k < 8; k++) {
        var bit = (A.b >> (7 - k)) & 1;
        ctx.fillStyle = bit ? (k === 0 ? red : th.accent) : "transparent"; ctx.fillRect(x0 + k * bitw, y, bitw - 3, 22);
        ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(x0 + k * bitw, y, bitw - 3, 22);
        ctx.fillStyle = bit ? (th.dark ? "#17191c" : "#ffffff") : th.dim; ctx.textAlign = "center"; ctx.fillText(bit, x0 + k * bitw + (bitw - 3) / 2, y + 11);
      }
      ctx.textAlign = "left"; ctx.fillStyle = th.dim;
      ctx.fillText(A.b > 127 ? "top bit set: signed and unsigned disagree" : "top bit clear: both mean the same", x0, y + 36); y += 60;
      function card(title, sub, cm, col) {
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(x0, y, cw, 46);
        ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.fillText(title, x0 + 10, y + 14); ctx.fillText(sub, x0 + 10, y + 32);
        ctx.fillStyle = th.ink; ctx.font = "700 15px " + mono; ctx.textAlign = "right";
        ctx.fillText((cm / 100).toFixed(2) + " m/s " + (cm < 0 ? "back" : cm > 0 ? "forward" : ""), x0 + cw - 10, y + 23); ctx.textAlign = "left";
        y += 56;
      }
      card("laptop build (x86-64)", "char is signed: " + A.L.cm + " cm/s", A.L.cm, grey);
      card("board build (aarch64)", (s.fixed ? "std::int8_t: " : "char is unsigned: ") + A.B.cm + " cm/s", A.B.cm, A.B.cm === A.L.cm ? th.accent : red);
      // the same line of C++ as each processor's instructions, each box as wide as its bytes
      ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.fillText("return v - w * 0.2;  as instructions (box width = bytes)", x0, y + 4); y += 16;
      var bu = Math.min(30, (cw - 140) / 17);
      [["x86-64", CB_X86], ["aarch64", CB_ARM]].forEach(function (row) {
        var xx = x0 + 62; ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.fillText(row[0], x0, y + 13);
        row[1].forEach(function (ins) {
          var n = ins[1].split(" ").length, bwid = n * bu;
          ctx.strokeStyle = ins[0] === "fmsub" ? th.accent : th.line; ctx.lineWidth = ins[0] === "fmsub" ? 2 : 1; ctx.strokeRect(xx, y, bwid - 2, 26);
          ctx.fillStyle = th.ink; ctx.textAlign = "center"; ctx.fillText(ins[0], xx + (bwid - 2) / 2, y + 13);
          xx += bwid;
        });
        var tot = 0; row[1].forEach(function (ins) { tot += ins[1].split(" ").length; });
        ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.fillText(tot + " bytes", xx + 8, y + 13);
        y += 32;
      });
      ctx.textAlign = "left";
    },
    setup3d: function (T, scene, th) {
      var R = CB_ROOM;
      var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.set(0, 0, -0.002); scene.add(floor);
      var grid = new T.GridHelper(6, 6, th.dark ? 0x3b414a : 0xc9c4b8, th.dark ? 0x3b414a : 0xc9c4b8); grid.rotation.x = Math.PI / 2; grid.scale.set(1, 1, 5 / 6); grid.position.z = 0.001; scene.add(grid);
      var wall = new T.MeshStandardMaterial({ color: th.dark ? 0x5b616a : 0xd6d1c7, roughness: 0.85 });
      [[0, R.y1 + 0.05, 6.2, 0.1], [0, R.y0 - 0.05, 6.2, 0.1], [R.x0 - 0.05, 0, 0.1, 5], [R.x1 + 0.05, 0, 0.1, 5]].forEach(function (b) {
        var m = new T.Mesh(new T.BoxGeometry(b[2], b[3], 0.6), wall); m.position.set(b[0], b[1], 0.3); m.castShadow = m.receiveShadow = true; scene.add(m);
      });
      var rover = makeRover(T, th.accent); scene.add(rover.group);
      var board = new T.Mesh(new T.BoxGeometry(0.085, 0.056, 0.012), new T.MeshStandardMaterial({ color: 0x1f6b3a, roughness: 0.6 }));
      board.position.set(-0.12, 0, 0.29); board.castShadow = true; rover.group.add(board);   // the Pi on the deck
      var ghost = new T.Mesh(new T.BoxGeometry(0.56, 0.36, 0.3), new T.MeshStandardMaterial({ color: new T.Color(th.dark ? "#c9ced6" : "#5f5b53"), transparent: true, opacity: 0.3, depthWrite: false }));
      scene.add(ghost);
      function line(col, dashed) {
        var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(102 * 3), 3));
        var mat = dashed ? new T.LineDashedMaterial({ color: col, dashSize: 0.08, gapSize: 0.06 }) : new T.LineBasicMaterial({ color: col });
        var l = new T.Line(g, mat); scene.add(l); return l;
      }
      var ring = new T.Mesh(new T.RingGeometry(0.42, 0.48, 40), new T.MeshBasicMaterial({ color: 0xc2412d, side: T.DoubleSide }));
      ring.position.z = 0.01; scene.add(ring);
      var signB = rgSign(T, th, 1.4), signL = rgSign(T, th, 1.4); scene.add(signB); scene.add(signL);
      return { rover: rover, ghost: ghost, ring: ring, signB: signB, signL: signL, th: th, pathB: line(new T.Color(th.accent), false), pathL: line(new T.Color(th.dark ? "#c9ced6" : "#5f5b53"), true) };
    },
    update3d: function (h, s) {
      var A = cbAt(s);
      h.rover.group.position.set(A.r.x, A.r.y, 0); h.rover.group.rotation.z = A.r.f;
      var spin = A.r.stopped ? 0 : A.B.cm / 100 * A.t / h.rover.radius;
      h.rover.wheels.forEach(function (w) { w.rotation.y = spin; });
      h.ghost.position.set(A.l.x, A.l.y, 0.17); h.ghost.rotation.z = A.l.f;
      h.ring.visible = A.r.stopped; h.ring.position.x = A.r.x; h.ring.position.y = A.r.y;
      function fill(l, P, p) {
        var pos = l.geometry.attributes.position, n = Math.floor(p.k) + 1;
        for (var i = 0; i < n; i++) pos.setXYZ(i, P.pts[i].x, P.pts[i].y, 0.012);
        pos.setXYZ(n, p.x, p.y, 0.012);
        pos.needsUpdate = true; l.geometry.setDrawRange(0, n + 1); l.geometry.computeBoundingSphere();
        if (l.computeLineDistances) l.computeLineDistances();
      }
      fill(h.pathB, A.B, A.r); fill(h.pathL, A.L, A.l);
      var same = A.B.cm === A.L.cm;
      h.signB.position.set(A.r.x, A.r.y, same ? 1.5 : 1.0); h.signL.position.set(A.l.x, A.l.y, 1.0);
      h.signL.visible = !same;
      rgWrite(h.signB, same ? "board and laptop" : "on the board", A.r.stopped ? "hit the wall" : (A.B.cm / 100).toFixed(2) + " m/s", !same);
      rgWrite(h.signL, "laptop test", A.l.stopped ? "hit the wall" : (A.L.cm / 100).toFixed(2) + " m/s", false);
    }
  };

  // ---- Part 14: the six-joint arm ----
  // A6_J is the arm of arm.hpp: each joint's origin (straight up from the joint before) and axis.
  // a6Frames(q) repeats Arm::frames: seven frames, each { p: position, R: rotation (rows) }.
  var A6_J = [[0.10, "z"], [0.20, "y"], [0.35, "y"], [0.15, "z"], [0.15, "y"], [0.08, "z"]], A6_TOOL = 0.12;
  var A6_LIM = [170, 120, 150, 170, 120, 180];
  var A6_NAMES = ["base", "shoulder", "elbow", "forearm", "wrist", "flange", "tool"];
  var A6_RGB = ["#d0432f", "#3a9b52", "#3b74d4"];   // x, y, z, as RViz draws them
  function a6Mul(A, B) { var C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]; return C; }
  function a6Rot(axis, t) { var c = Math.cos(t), s = Math.sin(t); return axis === "z" ? [[c, -s, 0], [s, c, 0], [0, 0, 1]] : [[c, 0, s], [0, 1, 0], [-s, 0, c]]; }
  function a6Frames(q) {
    var R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], p = [0, 0, 0], out = [];
    for (var i = 0; i < 6; i++) {
      var d = A6_J[i][0]; p = [p[0] + R[0][2] * d, p[1] + R[1][2] * d, p[2] + R[2][2] * d];
      R = a6Mul(R, a6Rot(A6_J[i][1], q[i])); out.push({ p: p, R: R });
    }
    out.push({ p: [p[0] + R[0][2] * A6_TOOL, p[1] + R[1][2] * A6_TOOL, p[2] + R[2][2] * A6_TOOL], R: R });
    return out;
  }
  function a6Deg(s) { return [s.j1, s.j2, s.j3, s.j4, s.j5, s.j6].map(function (d) { return d * Math.PI / 180; }); }

  // A table 1.3 m by 1.1 m, its top at z = 0 where the arm stands, on legs to a floor 0.75 m below.
  function makeTable(T, th) {
    var g = new T.Group();
    var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
    floor.position.z = -0.75; floor.receiveShadow = true; g.add(floor);
    var wood = new T.MeshStandardMaterial({ color: th.dark ? 0x4d535c : 0xd8d0c0, roughness: 0.7 }), leg = new T.MeshStandardMaterial({ color: 0x3a3f46, metalness: 0.6, roughness: 0.4 });
    var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
    var top = new T.Mesh(new Rounded(1.3, 1.1, 0.04, 3, 0.008), wood); top.position.set(0.35, 0, -0.02); top.castShadow = top.receiveShadow = true; g.add(top);
    [[-0.25, -0.5], [-0.25, 0.5], [0.95, -0.5], [0.95, 0.5]].forEach(function (p) {
      var m = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 0.71), leg); m.position.set(p[0], p[1], -0.395); m.castShadow = true; g.add(m);
    });
    return g;
  }

  // The arm in three.js: one group per joint, nested as the joints are, so turning a group turns
  // everything after it. Light painted links, dark joint housings, a two-finger gripper.
  function makeArm6(T, th) {
    var light = new T.MeshStandardMaterial({ color: 0xe4e7eb, metalness: 0.15, roughness: 0.42 });
    var dark = new T.MeshStandardMaterial({ color: 0x2b3037, metalness: 0.35, roughness: 0.45 });
    var paint = new T.MeshStandardMaterial({ color: new T.Color(th.accent), metalness: 0.1, roughness: 0.5 });
    var metal = new T.MeshStandardMaterial({ color: 0xb9bec5, metalness: 0.85, roughness: 0.3 });
    function put(parent, mesh) { mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; }
    function upright(parent, rTop, rBottom, z0, len, mat) {   // a cylinder along z, from z0 up
      var m = put(parent, new T.Mesh(new T.CylinderGeometry(rTop, rBottom, len, 40), mat)); m.rotation.x = Math.PI / 2; m.position.z = z0 + len / 2; return m;
    }
    function across(parent, r, len, z, mat) {   // a cylinder along y, centred at height z: a joint housing
      var m = put(parent, new T.Mesh(new T.CylinderGeometry(r, r, len, 40), mat)); m.position.z = z;
      [-1, 1].forEach(function (side) { var c = put(parent, new T.Mesh(new T.CylinderGeometry(r * 0.72, r * 0.72, 0.008, 40), paint)); c.position.set(0, side * (len / 2 + 0.004), z); });
      return m;
    }
    var root = new T.Group();
    upright(root, 0.1, 0.11, 0, 0.09, dark);
    upright(root, 0.1, 0.1, 0.09, 0.01, paint);
    var g = [], parent = root;
    for (var i = 0; i < 6; i++) { var n = new T.Group(); n.position.z = A6_J[i][0]; parent.add(n); g.push(n); parent = n; }
    upright(g[0], 0.085, 0.09, 0, 0.05, light); upright(g[0], 0.062, 0.072, 0.05, 0.12, light); across(g[0], 0.075, 0.17, 0.2, dark);
    upright(g[1], 0.048, 0.058, 0.05, 0.25, light); across(g[1], 0.062, 0.15, 0.35, dark);
    upright(g[2], 0.044, 0.05, 0.05, 0.095, light); upright(g[2], 0.046, 0.046, 0.142, 0.008, paint);
    upright(g[3], 0.04, 0.044, 0, 0.11, light); across(g[3], 0.046, 0.11, 0.15, dark);
    upright(g[4], 0.036, 0.04, 0.035, 0.035, light);
    upright(g[5], 0.042, 0.042, -0.012, 0.012, metal);
    var body = put(g[5], new T.Mesh(new T.BoxGeometry(0.05, 0.11, 0.045), dark)); body.position.z = 0.0225;
    var fingers = [-1, 1].map(function (side) {
      var f = put(g[5], new T.Mesh(new T.BoxGeometry(0.02, 0.012, 0.075), metal)); f.position.set(0, side * 0.03, 0.0825);
      var pad = put(f, new T.Mesh(new T.BoxGeometry(0.021, 0.004, 0.03), paint)); pad.position.set(0, -side * 0.007, -0.02);
      f.userData.side = side; return f;
    });
    var tool = new T.Group(); tool.position.z = A6_TOOL; g[5].add(tool);
    return {
      group: root, joints: g, tool: tool,
      set: function (q) { g[0].rotation.z = q[0]; g[1].rotation.y = q[1]; g[2].rotation.y = q[2]; g[3].rotation.z = q[3]; g[4].rotation.y = q[4]; g[5].rotation.z = q[5]; },
      grip: function (gap) { fingers.forEach(function (f) { f.position.y = f.userData.side * (gap / 2 + 0.006); }); }
    };
  }
  // Short x, y and z arrows (red, green, blue), drawn over everything so they are never hidden.
  function makeAxes(T, len) {
    var g = new T.Group();
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(function (d, i) {
      var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(new Float32Array([0, 0, 0, d[0] * len, d[1] * len, d[2] * len]), 3));
      var l = new T.Line(geo, new T.LineBasicMaterial({ color: new T.Color(A6_RGB[i]), depthTest: false, transparent: true }));
      l.renderOrder = 10; g.add(l);
    });
    return g;
  }

  // ---- lesson 14.1: the arm, joint by joint ----
  S.arm3d = {
    title: "Six joints, seven frames: the arm's forward kinematics",
    aspect: 0.46,
    camera3d: { position: [1.25, -1.15, 0.85], target: [0.2, 0, 0.42] },
    zoom: [0.6, 6],
    controls: [
      { key: "j1", label: "base", min: -170, max: 170, step: 1, value: 30, unit: "°" },
      { key: "j2", label: "shoulder", min: -120, max: 120, step: 1, value: 40, unit: "°" },
      { key: "j3", label: "elbow", min: -150, max: 150, step: 1, value: 100, unit: "°" },
      { key: "j4", label: "forearm", min: -170, max: 170, step: 1, value: 0, unit: "°" },
      { key: "j5", label: "wrist", min: -120, max: 120, step: 1, value: 40, unit: "°" },
      { key: "j6", label: "flange", min: -180, max: 180, step: 1, value: 0, unit: "°" },
      { key: "axes", label: "frames (0 hidden, 1 shown)", min: 0, max: 1, step: 1, value: 1 }
    ],
    readout: function (s) {
      var F = a6Frames(a6Deg(s)), t = F[6].p, w = F[4].p, R = F[6].R;
      function v(a) { return "(" + a.map(function (x) { return (Math.abs(x) < 5e-4 ? 0 : x).toFixed(3); }).join(", ") + ")"; }
      return "tool <b>" + v(t) + "</b> m &nbsp; tool's z axis " + v([R[0][2], R[1][2], R[2][2]]) + " &nbsp; wrist " + v(w) + (t[2] < 0 ? " &nbsp; <span class=\"over\">(below the table top)</span>" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var F = a6Frames(a6Deg(s)), mono = "ui-monospace, Menlo, monospace", pw = w / 2;
      var views = [{ name: "from the side: x across, z up", a: 0, b: 2, x0: 0, lo: [-0.75, -0.1], hi: [1.0, 1.2] },
                   { name: "from above: x across, y up", a: 0, b: 1, x0: pw, lo: [-0.75, -0.8], hi: [1.0, 0.8] }];
      views.forEach(function (V) {
        var u = Math.min((pw - 30) / (V.hi[0] - V.lo[0]), (h - 44) / (V.hi[1] - V.lo[1])), ox = V.x0 + 15 - V.lo[0] * u, oy = 14 + V.hi[1] * u;
        function X(p) { return ox + p[V.a] * u; } function Y(p) { return oy - p[V.b] * u; }
        ctx.strokeStyle = th.line; ctx.lineWidth = 1;
        for (var gx = Math.ceil(V.lo[0] * 4) / 4; gx <= V.hi[0]; gx += 0.25) { ctx.beginPath(); ctx.moveTo(ox + gx * u, oy - V.lo[1] * u); ctx.lineTo(ox + gx * u, oy - V.hi[1] * u); ctx.stroke(); }
        for (var gy = Math.ceil(V.lo[1] * 4) / 4; gy <= V.hi[1]; gy += 0.25) { ctx.beginPath(); ctx.moveTo(ox + V.lo[0] * u, oy - gy * u); ctx.lineTo(ox + V.hi[0] * u, oy - gy * u); ctx.stroke(); }
        if (V.b === 2) { ctx.fillStyle = th.dark ? "#4d535c" : "#d8d0c0"; ctx.fillRect(ox - 0.3 * u, oy, 1.3 * u, 0.03 * u); }
        else {   // the ring of table the tool can reach pointing down (reach.cpp: 0.143 to 0.642 m)
          ctx.fillStyle = th.accent; ctx.globalAlpha = 0.14; ctx.beginPath();   // the base turns ±170°: a 20° slice behind is left out
          for (var a = -170; a <= 170; a += 2) ctx.lineTo(ox + 0.642 * u * Math.cos(a * Math.PI / 180), oy - 0.642 * u * Math.sin(a * Math.PI / 180));
          for (var b = 170; b >= -170; b -= 2) ctx.lineTo(ox + 0.143 * u * Math.cos(b * Math.PI / 180), oy - 0.143 * u * Math.sin(b * Math.PI / 180));
          ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
          ctx.strokeStyle = th.dark ? "#6b727c" : "#b7b2a6"; ctx.strokeRect(ox - 0.3 * u, oy - 0.55 * u, 1.3 * u, 1.1 * u);
        }
        var pts = [[0, 0, 0]].concat(F.map(function (f) { return f.p; }));
        ctx.strokeStyle = th.ink; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(X(pts[0]), Y(pts[0]));
        pts.forEach(function (p) { ctx.lineTo(X(p), Y(p)); }); ctx.stroke(); ctx.lineCap = "butt";
        F.forEach(function (f, i) {
          if (s.axes) for (var k = 0; k < 3; k++) {
            var e = [f.p[0] + f.R[0][k] * 0.08, f.p[1] + f.R[1][k] * 0.08, f.p[2] + f.R[2][k] * 0.08];
            ctx.strokeStyle = A6_RGB[k]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(f.p), Y(f.p)); ctx.lineTo(X(e), Y(e)); ctx.stroke();
          }
          ctx.fillStyle = i === 6 ? th.accent : (th.dark ? "#e8eaed" : "#ffffff"); ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(X(f.p), Y(f.p), i === 6 ? 4 : 5, 0, 7); ctx.fill(); ctx.stroke();
        });
        ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText(V.name + (V.b === 1 ? "; shaded: table it can pick from" : "") + "; grid 0.25 m", V.x0 + 15, h - 22);
      });
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTable(T, th));
      var arm = makeArm6(T, th); scene.add(arm.group); arm.grip(0.05);
      var axes = arm.joints.concat([arm.tool]).map(function (j) { var a = makeAxes(T, 0.1); j.add(a); return a; });
      var baseAxes = makeAxes(T, 0.15); scene.add(baseAxes); axes.push(baseAxes);
      return { arm: arm, axes: axes };
    },
    update3d: function (h, s) {
      h.arm.set(a6Deg(s));
      h.axes.forEach(function (a) { a.visible = !!s.axes; });
    }
  };

  // ---- lesson 14.2: inverse kinematics, step by step ----
  // IK_RUNS: every step of ik.hpp's solve_ik, recorded from the C++ (rec.cpp): for each case
  // (start and target) and each damping, the joint angles (rad) and the errors left (m, rad).
  var IK_RUNS = [[{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.090,0.448,1.347,0.000,1.347,-0.017],[0.239,0.429,1.647,0.000,1.065,-0.025],[0.445,0.550,1.826,0.000,0.765,-0.005],[0.529,0.696,1.763,0.000,0.683,0.005],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,0.000]],"e":[[3.56e-01,5.24e-01],[2.82e-01,4.17e-01],[1.79e-01,2.59e-01],[6.04e-02,7.37e-02],[5.18e-03,1.58e-16],[4.31e-05,6.55e-17],[2.81e-09,1.01e-16]],"ok":1},{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.090,0.448,1.347,0.000,1.347,-0.017],[0.240,0.430,1.647,0.000,1.064,-0.025],[0.446,0.551,1.826,0.000,0.764,-0.005],[0.529,0.696,1.762,0.000,0.684,0.005],[0.524,0.698,1.745,-0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000]],"e":[[3.56e-01,5.24e-01],[2.82e-01,4.16e-01],[1.78e-01,2.58e-01],[5.99e-02,7.26e-02],[5.08e-03,1.06e-05],[4.56e-05,3.78e-06],[9.07e-08,2.26e-08]],"ok":1},{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.102,0.456,1.347,0.000,1.341,-0.021],[0.263,0.447,1.647,0.000,1.050,-0.030],[0.467,0.578,1.816,0.001,0.750,-0.009],[0.526,0.693,1.759,0.000,0.690,0.002],[0.524,0.698,1.746,-0.000,0.698,0.000],[0.524,0.698,1.745,-0.000,0.698,0.000],[0.524,0.698,1.745,-0.000,0.698,0.000]],"e":[[3.56e-01,5.24e-01],[2.76e-01,4.01e-01],[1.67e-01,2.31e-01],[4.77e-02,4.80e-02],[3.39e-03,2.08e-04],[2.00e-04,5.82e-05],[1.28e-05,3.90e-06],[8.23e-07,2.53e-07]],"ok":1},{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.271,0.553,1.346,0.003,1.271,-0.088],[0.446,0.635,1.559,0.007,0.971,-0.072],[0.498,0.687,1.647,0.005,0.818,-0.031],[0.514,0.701,1.692,0.003,0.753,-0.012],[0.520,0.703,1.716,0.001,0.725,-0.005],[0.522,0.702,1.730,0.000,0.711,-0.002],[0.523,0.700,1.737,0.000,0.705,-0.001],[0.523,0.699,1.741,0.000,0.702,-0.000],[0.524,0.699,1.743,0.000,0.700,-0.000],[0.524,0.699,1.744,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000]],"e":[[3.56e-01,5.24e-01],[2.02e-01,1.68e-01],[8.09e-02,2.58e-02],[3.28e-02,1.12e-02],[1.49e-02,5.23e-03],[7.37e-03,2.53e-03],[3.78e-03,1.26e-03],[1.97e-03,6.38e-04],[1.03e-03,3.28e-04],[5.41e-04,1.70e-04],[2.84e-04,8.87e-05],[1.49e-04,4.63e-05],[7.80e-05,2.42e-05],[4.09e-05,1.27e-05],[2.14e-05,6.65e-06],[1.12e-05,3.49e-06],[5.90e-06,1.83e-06],[3.09e-06,9.58e-07],[1.62e-06,5.02e-07],[8.50e-07,2.63e-07]],"ok":1},{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.300,0.608,1.150,0.010,1.441,-0.178],[0.378,0.676,1.206,0.014,1.309,-0.155],[0.419,0.723,1.256,0.013,1.205,-0.119],[0.446,0.752,1.301,0.011,1.124,-0.090],[0.466,0.770,1.343,0.009,1.060,-0.068],[0.481,0.779,1.382,0.008,1.009,-0.051],[0.491,0.781,1.418,0.006,0.966,-0.039],[0.499,0.780,1.452,0.005,0.931,-0.030],[0.505,0.776,1.483,0.004,0.901,-0.023],[0.510,0.771,1.511,0.003,0.876,-0.017],[0.513,0.765,1.537,0.003,0.854,-0.013],[0.515,0.759,1.561,0.002,0.835,-0.010],[0.517,0.753,1.582,0.002,0.818,-0.008],[0.519,0.747,1.601,0.001,0.804,-0.006],[0.520,0.742,1.618,0.001,0.791,-0.005],[0.521,0.737,1.633,0.001,0.780,-0.004],[0.521,0.732,1.646,0.001,0.770,-0.003],[0.522,0.728,1.658,0.000,0.761,-0.002],[0.522,0.724,1.669,0.000,0.754,-0.002],[0.523,0.721,1.678,0.000,0.747,-0.001],[0.523,0.718,1.687,0.000,0.741,-0.001],[0.523,0.716,1.694,0.000,0.736,-0.001],[0.523,0.713,1.700,0.000,0.731,-0.001],[0.523,0.712,1.706,0.000,0.727,-0.001],[0.523,0.710,1.711,0.000,0.723,-0.000],[0.523,0.708,1.715,0.000,0.720,-0.000],[0.523,0.707,1.719,0.000,0.718,-0.000],[0.523,0.706,1.722,0.000,0.715,-0.000],[0.523,0.705,1.725,0.000,0.713,-0.000],[0.524,0.704,1.728,0.000,0.711,-0.000],[0.524,0.703,1.730,0.000,0.710,-0.000],[0.524,0.703,1.732,0.000,0.708,-0.000],[0.524,0.702,1.734,0.000,0.707,-0.000],[0.524,0.702,1.735,0.000,0.706,-0.000],[0.524,0.701,1.736,0.000,0.705,-0.000],[0.524,0.701,1.737,0.000,0.704,-0.000],[0.524,0.700,1.738,0.000,0.703,-0.000],[0.524,0.700,1.739,0.000,0.703,-0.000],[0.524,0.700,1.740,0.000,0.702,-0.000],[0.524,0.700,1.741,0.000,0.702,-0.000],[0.524,0.699,1.741,0.000,0.701,-0.000],[0.524,0.699,1.742,0.000,0.701,-0.000],[0.524,0.699,1.742,0.000,0.700,-0.000],[0.524,0.699,1.743,0.000,0.700,-0.000],[0.524,0.699,1.743,0.000,0.700,-0.000],[0.524,0.699,1.743,0.000,0.700,-0.000],[0.524,0.699,1.744,0.000,0.699,-0.000],[0.524,0.699,1.744,0.000,0.699,-0.000],[0.524,0.699,1.744,0.000,0.699,-0.000],[0.524,0.699,1.744,0.000,0.699,-0.000],[0.524,0.698,1.744,0.000,0.699,-0.000],[0.524,0.698,1.744,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000]],"e":[[3.56e-01,5.24e-01],[2.27e-01,7.51e-02],[1.75e-01,5.10e-02],[1.41e-01,4.42e-02],[1.17e-01,3.79e-02],[9.95e-02,3.25e-02],[8.64e-02,2.81e-02],[7.60e-02,2.45e-02],[6.73e-02,2.14e-02],[5.98e-02,1.88e-02],[5.32e-02,1.66e-02],[4.73e-02,1.46e-02],[4.20e-02,1.29e-02],[3.72e-02,1.14e-02],[3.30e-02,1.00e-02],[2.92e-02,8.87e-03],[2.58e-02,7.82e-03],[2.27e-02,6.90e-03],[2.00e-02,6.08e-03],[1.76e-02,5.35e-03],[1.55e-02,4.70e-03],[1.36e-02,4.14e-03],[1.19e-02,3.63e-03],[1.05e-02,3.19e-03],[9.17e-03,2.80e-03],[8.04e-03,2.46e-03],[7.04e-03,2.15e-03],[6.16e-03,1.89e-03],[5.39e-03,1.65e-03],[4.72e-03,1.45e-03],[4.13e-03,1.27e-03],[3.61e-03,1.11e-03],[3.16e-03,9.70e-04],[2.76e-03,8.49e-04],[2.41e-03,7.42e-04],[2.11e-03,6.49e-04],[1.84e-03,5.68e-04],[1.61e-03,4.96e-04],[1.41e-03,4.34e-04],[1.23e-03,3.79e-04],[1.07e-03,3.31e-04],[9.37e-04,2.90e-04],[8.19e-04,2.53e-04],[7.15e-04,2.21e-04],[6.25e-04,1.93e-04],[5.46e-04,1.69e-04],[4.77e-04,1.47e-04],[4.16e-04,1.29e-04],[3.64e-04,1.12e-04],[3.18e-04,9.82e-05],[2.77e-04,8.58e-05],[2.42e-04,7.49e-05],[2.12e-04,6.55e-05],[1.85e-04,5.72e-05],[1.61e-04,4.99e-05],[1.41e-04,4.36e-05],[1.23e-04,3.81e-05],[1.07e-04,3.33e-05],[9.38e-05,2.90e-05],[8.20e-05,2.54e-05],[7.16e-05,2.22e-05],[6.25e-05,1.93e-05],[5.46e-05,1.69e-05],[4.77e-05,1.48e-05],[4.16e-05,1.29e-05],[3.64e-05,1.13e-05],[3.17e-05,9.83e-06],[2.77e-05,8.58e-06],[2.42e-05,7.50e-06],[2.11e-05,6.55e-06],[1.85e-05,5.72e-06],[1.61e-05,4.99e-06],[1.41e-05,4.36e-06],[1.23e-05,3.81e-06],[1.07e-05,3.32e-06],[9.38e-06,2.90e-06],[8.19e-06,2.54e-06],[7.15e-06,2.21e-06],[6.24e-06,1.93e-06],[5.45e-06,1.69e-06],[4.76e-06,1.47e-06],[4.16e-06,1.29e-06],[3.63e-06,1.12e-06],[3.17e-06,9.82e-07],[2.77e-06,8.57e-07],[2.42e-06,7.49e-07],[2.11e-06,6.54e-07],[1.84e-06,5.71e-07],[1.61e-06,4.99e-07],[1.41e-06,4.35e-07],[1.23e-06,3.80e-07],[1.07e-06,3.32e-07],[9.37e-07,2.90e-07]],"ok":1}],[{"q":[[0.000,0.000,0.000,0.000,0.000,0.000],[0.000,-0.095,0.118,0.000,0.300,0.000],[-0.017,-0.235,0.418,0.035,0.160,-0.019],[-0.072,-0.382,0.718,0.293,0.076,-0.225],[-0.095,-0.428,0.807,0.593,0.074,-0.506],[-0.119,-0.474,0.897,0.893,0.086,-0.789],[-0.157,-0.550,1.041,1.193,0.124,-1.063],[-0.240,-0.710,1.341,1.249,0.250,-1.074],[-0.365,-0.871,1.641,1.075,0.479,-0.864],[-0.570,-0.958,1.830,1.185,0.779,-0.929],[-0.830,-0.991,1.935,1.324,1.079,-1.026],[-1.115,-1.012,1.998,1.441,1.379,-1.100],[-1.407,-1.033,2.044,1.535,1.679,-1.150],[-1.698,-1.064,2.084,1.613,1.979,-1.184],[-1.984,-1.112,2.125,1.681,2.094,-1.209],[-2.234,-1.199,2.176,1.710,2.094,-1.233],[-2.378,-1.361,2.245,1.634,2.094,-1.287],[-2.423,-1.579,2.289,1.511,2.094,-1.331],[-2.448,-1.772,2.276,1.463,2.094,-1.313],[-2.458,-1.912,2.224,1.469,2.094,-1.268],[-2.459,-1.998,2.155,1.510,2.094,-1.219],[-2.457,-2.046,2.082,1.574,2.094,-1.169],[-2.456,-2.068,2.013,1.656,2.094,-1.115],[-2.456,-2.078,1.952,1.751,2.094,-1.054],[-2.459,-2.081,1.900,1.856,2.094,-0.986],[-2.465,-2.083,1.860,1.969,2.094,-0.909],[-2.474,-2.086,1.830,2.085,2.094,-0.828],[-2.484,-2.091,1.810,2.203,2.094,-0.743],[-2.497,-2.094,1.797,2.319,2.094,-0.658],[-2.510,-2.094,1.792,2.429,2.094,-0.574],[-2.523,-2.094,1.791,2.530,2.094,-0.496],[-2.536,-2.094,1.794,2.619,2.094,-0.424],[-2.547,-2.094,1.799,2.698,2.094,-0.361],[-2.557,-2.094,1.804,2.766,2.094,-0.306],[-2.566,-2.094,1.809,2.824,2.094,-0.258],[-2.574,-2.094,1.814,2.873,2.094,-0.218],[-2.581,-2.094,1.818,2.914,2.094,-0.184],[-2.586,-2.094,1.822,2.949,2.094,-0.155],[-2.591,-2.094,1.825,2.967,2.094,-0.131],[-2.596,-2.094,1.827,2.967,2.094,-0.113],[-2.600,-2.094,1.830,2.967,2.094,-0.102],[-2.604,-2.094,1.832,2.967,2.094,-0.095],[-2.606,-2.094,1.833,2.967,2.094,-0.091],[-2.609,-2.094,1.835,2.967,2.094,-0.089],[-2.610,-2.094,1.836,2.967,2.094,-0.088],[-2.611,-2.094,1.837,2.967,2.094,-0.088],[-2.612,-2.094,1.837,2.967,2.094,-0.088],[-2.612,-2.094,1.838,2.967,2.094,-0.088],[-2.612,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.839,2.967,2.094,-0.088],[-2.613,-2.094,1.839,2.967,2.094,-0.088],[-2.613,-2.094,1.839,2.967,2.094,-0.088],[-2.613,-2.094,1.839,2.967,2.094,-0.088],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089],[-2.613,-2.094,1.839,2.967,2.094,-0.089]],"e":[[1.09e+00,3.14e+00],[1.07e+00,2.83e+00],[1.06e+00,2.81e+00],[1.02e+00,2.75e+00],[1.01e+00,2.71e+00],[9.94e-01,2.67e+00],[9.64e-01,2.60e+00],[8.81e-01,2.41e+00],[7.59e-01,2.09e+00],[6.61e-01,1.84e+00],[6.00e-01,1.68e+00],[5.59e-01,1.58e+00],[5.27e-01,1.49e+00],[4.95e-01,1.40e+00],[4.81e-01,1.40e+00],[4.72e-01,1.44e+00],[4.32e-01,1.38e+00],[3.74e-01,1.25e+00],[3.31e-01,1.16e+00],[3.00e-01,1.12e+00],[2.74e-01,1.09e+00],[2.52e-01,1.08e+00],[2.34e-01,1.06e+00],[2.19e-01,1.03e+00],[2.06e-01,1.01e+00],[1.96e-01,9.74e-01],[1.87e-01,9.39e-01],[1.79e-01,9.01e-01],[1.73e-01,8.66e-01],[1.71e-01,8.37e-01],[1.69e-01,8.14e-01],[1.69e-01,7.99e-01],[1.69e-01,7.89e-01],[1.69e-01,7.83e-01],[1.69e-01,7.81e-01],[1.69e-01,7.80e-01],[1.70e-01,7.80e-01],[1.70e-01,7.81e-01],[1.70e-01,7.83e-01],[1.71e-01,7.85e-01],[1.71e-01,7.88e-01],[1.71e-01,7.90e-01],[1.72e-01,7.92e-01],[1.72e-01,7.94e-01],[1.72e-01,7.95e-01],[1.72e-01,7.96e-01],[1.72e-01,7.97e-01],[1.72e-01,7.97e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01],[1.72e-01,7.99e-01]],"ok":0},{"q":[[0.000,0.000,0.000,0.000,0.000,0.000],[0.000,-0.095,0.118,0.000,0.300,0.000],[-0.015,-0.236,0.418,0.040,0.169,-0.026],[-0.014,-0.384,0.718,0.179,0.088,-0.167],[0.045,-0.537,1.018,0.350,0.071,-0.400],[0.060,-0.696,1.318,0.540,0.135,-0.616],[-0.055,-0.852,1.615,0.840,0.322,-0.849],[-0.286,-0.955,1.848,1.028,0.622,-0.943],[-0.562,-0.983,1.967,1.219,0.922,-1.075],[-0.862,-0.993,2.029,1.366,1.220,-1.174],[-1.162,-1.004,2.069,1.470,1.516,-1.235],[-1.462,-1.022,2.101,1.553,1.814,-1.274],[-1.761,-1.052,2.132,1.623,2.094,-1.298],[-2.055,-1.103,2.167,1.682,2.094,-1.315],[-2.293,-1.205,2.219,1.681,2.094,-1.335],[-2.399,-1.410,2.290,1.545,2.094,-1.393],[-2.438,-1.646,2.313,1.434,2.094,-1.401],[-2.458,-1.833,2.279,1.408,2.094,-1.357],[-2.463,-1.956,2.214,1.429,2.094,-1.302],[-2.460,-2.027,2.138,1.479,2.094,-1.249],[-2.457,-2.062,2.062,1.550,2.094,-1.196],[-2.454,-2.077,1.992,1.637,2.094,-1.139],[-2.455,-2.081,1.931,1.737,2.094,-1.074],[-2.458,-2.082,1.881,1.846,2.094,-1.001],[-2.464,-2.082,1.843,1.962,2.094,-0.921],[-2.472,-2.085,1.816,2.082,2.094,-0.836],[-2.483,-2.090,1.798,2.202,2.094,-0.748],[-2.496,-2.094,1.788,2.319,2.094,-0.660],[-2.510,-2.094,1.785,2.431,2.094,-0.575],[-2.523,-2.094,1.786,2.533,2.094,-0.495],[-2.536,-2.094,1.790,2.623,2.094,-0.422],[-2.547,-2.094,1.796,2.702,2.094,-0.358],[-2.558,-2.094,1.802,2.770,2.094,-0.303],[-2.567,-2.094,1.808,2.827,2.094,-0.255],[-2.574,-2.094,1.813,2.876,2.094,-0.215],[-2.581,-2.094,1.817,2.917,2.094,-0.181],[-2.587,-2.094,1.821,2.952,2.094,-0.153],[-2.592,-2.094,1.824,2.967,2.094,-0.129],[-2.596,-2.094,1.826,2.967,2.094,-0.111],[-2.600,-2.094,1.829,2.967,2.094,-0.101],[-2.604,-2.094,1.831,2.967,2.094,-0.094],[-2.607,-2.094,1.832,2.967,2.094,-0.090],[-2.609,-2.094,1.834,2.967,2.094,-0.089],[-2.610,-2.094,1.835,2.967,2.094,-0.088],[-2.611,-2.094,1.836,2.967,2.094,-0.087],[-2.612,-2.094,1.836,2.967,2.094,-0.087],[-2.612,-2.094,1.837,2.967,2.094,-0.088],[-2.612,-2.094,1.837,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088],[-2.613,-2.094,1.838,2.967,2.094,-0.088]],"e":[[1.09e+00,3.14e+00],[1.07e+00,2.83e+00],[1.06e+00,2.80e+00],[1.02e+00,2.73e+00],[9.68e-01,2.60e+00],[8.88e-01,2.40e+00],[7.79e-01,2.14e+00],[6.64e-01,1.85e+00],[5.95e-01,1.68e+00],[5.57e-01,1.58e+00],[5.30e-01,1.51e+00],[5.06e-01,1.44e+00],[4.82e-01,1.37e+00],[4.83e-01,1.43e+00],[4.70e-01,1.44e+00],[4.14e-01,1.32e+00],[3.58e-01,1.19e+00],[3.21e-01,1.13e+00],[2.92e-01,1.10e+00],[2.68e-01,1.08e+00],[2.48e-01,1.07e+00],[2.31e-01,1.05e+00],[2.16e-01,1.03e+00],[2.04e-01,1.00e+00],[1.94e-01,9.72e-01],[1.86e-01,9.35e-01],[1.78e-01,8.97e-01],[1.72e-01,8.61e-01],[1.70e-01,8.32e-01],[1.69e-01,8.10e-01],[1.68e-01,7.95e-01],[1.68e-01,7.86e-01],[1.69e-01,7.81e-01],[1.69e-01,7.79e-01],[1.69e-01,7.78e-01],[1.70e-01,7.79e-01],[1.70e-01,7.80e-01],[1.70e-01,7.82e-01],[1.71e-01,7.84e-01],[1.71e-01,7.87e-01],[1.71e-01,7.89e-01],[1.72e-01,7.91e-01],[1.72e-01,7.93e-01],[1.72e-01,7.94e-01],[1.72e-01,7.95e-01],[1.72e-01,7.96e-01],[1.72e-01,7.96e-01],[1.72e-01,7.97e-01],[1.72e-01,7.97e-01],[1.72e-01,7.97e-01],[1.72e-01,7.97e-01],[1.72e-01,7.97e-01],[1.72e-01,7.97e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01],[1.72e-01,7.98e-01]],"ok":0},{"q":[[0.000,0.000,0.000,0.000,0.000,0.000],[0.000,-0.093,0.119,0.000,0.300,0.000],[0.058,-0.253,0.419,0.092,0.337,-0.150],[0.084,-0.405,0.719,0.136,0.321,-0.224],[0.106,-0.557,1.019,0.177,0.345,-0.292],[0.108,-0.704,1.319,0.227,0.431,-0.357],[0.078,-0.830,1.619,0.300,0.585,-0.434],[0.003,-0.891,1.919,0.405,0.776,-0.554],[-0.062,-0.796,2.219,0.439,0.889,-0.708],[0.232,-0.547,2.370,0.139,0.651,-0.476],[0.373,-0.247,2.381,-0.015,0.492,-0.245],[0.447,0.053,2.307,-0.101,0.417,-0.073],[0.500,0.353,2.146,-0.115,0.437,0.029],[0.533,0.653,1.863,-0.007,0.595,0.003],[0.523,0.694,1.755,0.001,0.692,-0.001],[0.524,0.698,1.746,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000]],"e":[[1.09e+00,3.14e+00],[1.07e+00,2.83e+00],[1.04e+00,2.64e+00],[9.93e-01,2.51e+00],[9.27e-01,2.34e+00],[8.33e-01,2.10e+00],[7.07e-01,1.79e+00],[5.56e-01,1.39e+00],[4.01e-01,9.25e-01],[3.03e-01,6.85e-01],[2.31e-01,5.26e-01],[1.65e-01,3.77e-01],[9.54e-02,2.18e-01],[2.37e-02,3.29e-02],[2.32e-03,9.76e-04],[1.50e-04,4.41e-05],[9.59e-06,2.92e-06],[6.17e-07,1.90e-07]],"ok":1},{"q":[[0.000,0.000,0.000,0.000,0.000,0.000],[0.000,-0.067,0.130,0.000,0.300,0.000],[0.137,-0.159,0.310,0.078,0.600,-0.213],[0.167,-0.259,0.550,0.093,0.900,-0.263],[0.182,-0.339,0.850,0.093,1.153,-0.290],[0.199,-0.362,1.150,0.075,1.280,-0.307],[0.237,-0.325,1.450,0.035,1.292,-0.301],[0.303,-0.200,1.750,-0.014,1.189,-0.247],[0.401,0.100,1.999,-0.040,0.941,-0.124],[0.470,0.400,1.971,-0.017,0.754,-0.045],[0.510,0.596,1.866,0.000,0.678,-0.014],[0.519,0.661,1.804,0.001,0.675,-0.005],[0.522,0.683,1.774,0.001,0.682,-0.002],[0.523,0.692,1.760,0.000,0.689,-0.001],[0.523,0.695,1.753,0.000,0.693,-0.000],[0.524,0.697,1.749,0.000,0.695,-0.000],[0.524,0.697,1.747,0.000,0.697,-0.000],[0.524,0.698,1.746,0.000,0.697,-0.000],[0.524,0.698,1.746,0.000,0.698,-0.000],[0.524,0.698,1.746,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000]],"e":[[1.09e+00,3.14e+00],[1.06e+00,2.79e+00],[9.97e-01,2.39e+00],[8.97e-01,1.95e+00],[7.64e-01,1.48e+00],[6.31e-01,1.08e+00],[4.98e-01,7.26e-01],[3.54e-01,4.04e-01],[1.97e-01,1.10e-01],[1.00e-01,2.05e-02],[3.73e-02,2.05e-03],[1.52e-02,2.82e-03],[7.03e-03,1.73e-03],[3.49e-03,9.62e-04],[1.79e-03,5.21e-04],[9.29e-04,2.78e-04],[4.85e-04,1.47e-04],[2.54e-04,7.77e-05],[1.33e-04,4.09e-05],[6.97e-05,2.15e-05],[3.65e-05,1.13e-05],[1.92e-05,5.92e-06],[1.00e-05,3.11e-06],[5.27e-06,1.63e-06],[2.76e-06,8.55e-07],[1.45e-06,4.48e-07],[7.59e-07,2.35e-07]],"ok":1},{"q":[[0.000,0.000,0.000,0.000,0.000,0.000],[0.000,0.032,0.176,0.000,0.300,0.000],[0.114,0.062,0.372,0.012,0.600,-0.123],[0.191,0.113,0.596,0.014,0.900,-0.199],[0.248,0.220,0.873,0.004,1.200,-0.235],[0.310,0.411,1.173,-0.014,1.389,-0.223],[0.367,0.553,1.308,0.001,1.318,-0.169],[0.409,0.623,1.358,0.011,1.201,-0.128],[0.439,0.670,1.397,0.012,1.109,-0.098],[0.460,0.701,1.432,0.010,1.037,-0.074],[0.476,0.721,1.464,0.009,0.981,-0.057],[0.488,0.733,1.493,0.007,0.937,-0.043],[0.497,0.739,1.520,0.006,0.901,-0.033],[0.503,0.741,1.544,0.005,0.872,-0.026],[0.508,0.741,1.566,0.004,0.847,-0.020],[0.512,0.740,1.587,0.003,0.827,-0.015],[0.514,0.737,1.605,0.002,0.810,-0.012],[0.516,0.734,1.621,0.002,0.795,-0.009],[0.518,0.731,1.636,0.002,0.783,-0.007],[0.519,0.728,1.649,0.001,0.772,-0.006],[0.520,0.725,1.660,0.001,0.762,-0.004],[0.521,0.722,1.671,0.001,0.754,-0.003],[0.522,0.719,1.680,0.001,0.747,-0.003],[0.522,0.717,1.688,0.000,0.741,-0.002],[0.522,0.715,1.695,0.000,0.736,-0.002],[0.523,0.713,1.701,0.000,0.731,-0.001],[0.523,0.711,1.707,0.000,0.727,-0.001],[0.523,0.709,1.711,0.000,0.723,-0.001],[0.523,0.708,1.716,0.000,0.720,-0.001],[0.523,0.707,1.719,0.000,0.717,-0.000],[0.523,0.706,1.723,0.000,0.715,-0.000],[0.523,0.705,1.725,0.000,0.713,-0.000],[0.523,0.704,1.728,0.000,0.711,-0.000],[0.523,0.703,1.730,0.000,0.709,-0.000],[0.523,0.702,1.732,0.000,0.708,-0.000],[0.524,0.702,1.734,0.000,0.707,-0.000],[0.524,0.701,1.735,0.000,0.706,-0.000],[0.524,0.701,1.736,0.000,0.705,-0.000],[0.524,0.701,1.738,0.000,0.704,-0.000],[0.524,0.700,1.739,0.000,0.703,-0.000],[0.524,0.700,1.739,0.000,0.703,-0.000],[0.524,0.700,1.740,0.000,0.702,-0.000],[0.524,0.700,1.741,0.000,0.701,-0.000],[0.524,0.699,1.741,0.000,0.701,-0.000],[0.524,0.699,1.742,0.000,0.701,-0.000],[0.524,0.699,1.742,0.000,0.700,-0.000],[0.524,0.699,1.743,0.000,0.700,-0.000],[0.524,0.699,1.743,0.000,0.700,-0.000],[0.524,0.699,1.743,0.000,0.700,-0.000],[0.524,0.699,1.744,0.000,0.699,-0.000],[0.524,0.699,1.744,0.000,0.699,-0.000],[0.524,0.699,1.744,0.000,0.699,-0.000],[0.524,0.699,1.744,0.000,0.699,-0.000],[0.524,0.698,1.744,0.000,0.699,-0.000],[0.524,0.698,1.744,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.699,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000],[0.524,0.698,1.745,0.000,0.698,-0.000]],"e":[[1.09e+00,3.14e+00],[1.02e+00,2.65e+00],[9.03e-01,2.12e+00],[7.43e-01,1.54e+00],[5.29e-01,8.49e-01],[3.03e-01,1.70e-01],[1.92e-01,3.97e-02],[1.46e-01,4.26e-02],[1.15e-01,3.64e-02],[9.29e-02,3.06e-02],[7.71e-02,2.59e-02],[6.52e-02,2.20e-02],[5.61e-02,1.88e-02],[4.87e-02,1.62e-02],[4.26e-02,1.40e-02],[3.74e-02,1.21e-02],[3.29e-02,1.06e-02],[2.90e-02,9.21e-03],[2.55e-02,8.05e-03],[2.25e-02,7.04e-03],[1.98e-02,6.16e-03],[1.74e-02,5.40e-03],[1.53e-02,4.73e-03],[1.34e-02,4.14e-03],[1.18e-02,3.63e-03],[1.03e-02,3.18e-03],[9.04e-03,2.78e-03],[7.92e-03,2.44e-03],[6.93e-03,2.14e-03],[6.07e-03,1.87e-03],[5.31e-03,1.64e-03],[4.65e-03,1.43e-03],[4.07e-03,1.25e-03],[3.56e-03,1.10e-03],[3.11e-03,9.58e-04],[2.72e-03,8.38e-04],[2.38e-03,7.33e-04],[2.08e-03,6.41e-04],[1.81e-03,5.60e-04],[1.59e-03,4.89e-04],[1.39e-03,4.28e-04],[1.21e-03,3.74e-04],[1.06e-03,3.27e-04],[9.24e-04,2.85e-04],[8.07e-04,2.49e-04],[7.05e-04,2.18e-04],[6.16e-04,1.90e-04],[5.38e-04,1.66e-04],[4.70e-04,1.45e-04],[4.10e-04,1.27e-04],[3.58e-04,1.11e-04],[3.13e-04,9.68e-05],[2.73e-04,8.46e-05],[2.39e-04,7.39e-05],[2.08e-04,6.45e-05],[1.82e-04,5.63e-05],[1.59e-04,4.92e-05],[1.39e-04,4.30e-05],[1.21e-04,3.75e-05],[1.06e-04,3.28e-05],[9.25e-05,2.86e-05],[8.08e-05,2.50e-05],[7.05e-05,2.18e-05],[6.16e-05,1.91e-05],[5.38e-05,1.67e-05],[4.70e-05,1.45e-05],[4.10e-05,1.27e-05],[3.58e-05,1.11e-05],[3.13e-05,9.68e-06],[2.73e-05,8.46e-06],[2.39e-05,7.39e-06],[2.08e-05,6.45e-06],[1.82e-05,5.63e-06],[1.59e-05,4.92e-06],[1.39e-05,4.30e-06],[1.21e-05,3.75e-06],[1.06e-05,3.28e-06],[9.24e-06,2.86e-06],[8.07e-06,2.50e-06],[7.05e-06,2.18e-06],[6.15e-06,1.91e-06],[5.37e-06,1.66e-06],[4.69e-06,1.45e-06],[4.10e-06,1.27e-06],[3.58e-06,1.11e-06],[3.12e-06,9.68e-07],[2.73e-06,8.45e-07],[2.38e-06,7.38e-07],[2.08e-06,6.44e-07],[1.82e-06,5.63e-07],[1.59e-06,4.91e-07],[1.39e-06,4.29e-07],[1.21e-06,3.75e-07],[1.06e-06,3.27e-07],[9.23e-07,2.86e-07]],"ok":1}],[{"q":[[-2.618,-0.524,-1.571,0.000,-0.873,2.967],[-2.611,-0.640,-1.806,-0.021,-0.695,3.142],[-2.618,-0.698,-1.747,0.000,-0.696,3.141],[-2.618,-0.698,-1.745,-0.000,-0.698,3.142]],"e":[[1.29e-01,2.47e-01],[2.04e-02,2.72e-02],[5.72e-04,5.70e-05],[5.65e-07,3.09e-07]],"ok":1},{"q":[[-2.618,-0.524,-1.571,0.000,-0.873,2.967],[-2.611,-0.640,-1.805,-0.021,-0.695,3.142],[-2.618,-0.698,-1.747,0.000,-0.696,3.141],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142]],"e":[[1.29e-01,2.47e-01],[2.03e-02,2.70e-02],[5.81e-04,5.84e-05],[1.47e-06,4.16e-07],[4.00e-09,1.21e-09]],"ok":1},{"q":[[-2.618,-0.524,-1.571,0.000,-0.873,2.967],[-2.614,-0.643,-1.792,-0.020,-0.707,3.142],[-2.618,-0.696,-1.749,-0.000,-0.696,3.142],[-2.618,-0.698,-1.746,-0.000,-0.698,3.142],[-2.618,-0.698,-1.745,-0.000,-0.698,3.142],[-2.618,-0.698,-1.745,-0.000,-0.698,3.142]],"e":[[1.29e-01,2.47e-01],[1.92e-02,2.28e-02],[9.27e-04,3.71e-04],[5.65e-05,1.65e-05],[3.62e-06,1.10e-06],[2.33e-07,7.15e-08]],"ok":1},{"q":[[-2.618,-0.524,-1.571,0.000,-0.873,2.967],[-2.644,-0.647,-1.704,-0.004,-0.797,3.112],[-2.627,-0.685,-1.722,0.001,-0.738,3.131],[-2.621,-0.696,-1.732,0.001,-0.715,3.138],[-2.619,-0.698,-1.738,0.000,-0.706,3.140],[-2.618,-0.699,-1.741,0.000,-0.702,3.141],[-2.618,-0.699,-1.743,0.000,-0.700,3.141],[-2.618,-0.698,-1.744,0.000,-0.699,3.142],[-2.618,-0.698,-1.745,0.000,-0.699,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142]],"e":[[1.29e-01,2.47e-01],[3.26e-02,9.24e-03],[1.14e-02,3.53e-03],[4.57e-03,1.58e-03],[2.06e-03,7.29e-04],[1.01e-03,3.49e-04],[5.19e-04,1.73e-04],[2.70e-04,8.74e-05],[1.41e-04,4.49e-05],[7.38e-05,2.33e-05],[3.87e-05,1.21e-05],[2.03e-05,6.32e-06],[1.06e-05,3.31e-06],[5.58e-06,1.73e-06],[2.93e-06,9.07e-07],[1.53e-06,4.76e-07],[8.05e-07,2.49e-07]],"ok":1},{"q":[[-2.618,-0.524,-1.571,0.000,-0.873,2.967],[-2.673,-0.614,-1.647,0.016,-0.883,3.055],[-2.666,-0.644,-1.661,0.013,-0.848,3.079],[-2.656,-0.663,-1.669,0.010,-0.819,3.093],[-2.647,-0.677,-1.677,0.008,-0.796,3.104],[-2.641,-0.686,-1.684,0.006,-0.778,3.112],[-2.636,-0.693,-1.691,0.005,-0.764,3.119],[-2.632,-0.697,-1.697,0.004,-0.753,3.124],[-2.629,-0.700,-1.702,0.003,-0.744,3.127],[-2.626,-0.701,-1.707,0.003,-0.736,3.131],[-2.625,-0.702,-1.712,0.002,-0.731,3.133],[-2.623,-0.703,-1.716,0.002,-0.726,3.135],[-2.622,-0.703,-1.719,0.001,-0.722,3.136],[-2.621,-0.703,-1.722,0.001,-0.718,3.137],[-2.620,-0.703,-1.725,0.001,-0.715,3.138],[-2.620,-0.703,-1.728,0.001,-0.713,3.139],[-2.620,-0.702,-1.730,0.001,-0.711,3.140],[-2.619,-0.702,-1.732,0.000,-0.709,3.140],[-2.619,-0.701,-1.733,0.000,-0.708,3.140],[-2.619,-0.701,-1.735,0.000,-0.706,3.141],[-2.619,-0.701,-1.736,0.000,-0.705,3.141],[-2.618,-0.701,-1.737,0.000,-0.704,3.141],[-2.618,-0.700,-1.738,0.000,-0.704,3.141],[-2.618,-0.700,-1.739,0.000,-0.703,3.141],[-2.618,-0.700,-1.740,0.000,-0.702,3.141],[-2.618,-0.700,-1.741,0.000,-0.702,3.141],[-2.618,-0.699,-1.741,0.000,-0.701,3.141],[-2.618,-0.699,-1.742,0.000,-0.701,3.141],[-2.618,-0.699,-1.742,0.000,-0.701,3.141],[-2.618,-0.699,-1.743,0.000,-0.700,3.141],[-2.618,-0.699,-1.743,0.000,-0.700,3.142],[-2.618,-0.699,-1.743,0.000,-0.700,3.142],[-2.618,-0.699,-1.743,0.000,-0.700,3.142],[-2.618,-0.699,-1.744,0.000,-0.699,3.142],[-2.618,-0.699,-1.744,0.000,-0.699,3.142],[-2.618,-0.699,-1.744,0.000,-0.699,3.142],[-2.618,-0.698,-1.744,0.000,-0.699,3.142],[-2.618,-0.698,-1.744,0.000,-0.699,3.142],[-2.618,-0.698,-1.745,0.000,-0.699,3.142],[-2.618,-0.698,-1.745,0.000,-0.699,3.142],[-2.618,-0.698,-1.745,0.000,-0.699,3.142],[-2.618,-0.698,-1.745,0.000,-0.699,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142],[-2.618,-0.698,-1.745,0.000,-0.698,3.142]],"e":[[1.29e-01,2.47e-01],[6.23e-02,2.50e-02],[4.64e-02,1.60e-02],[3.61e-02,1.27e-02],[2.84e-02,1.02e-02],[2.27e-02,8.30e-03],[1.84e-02,6.81e-03],[1.52e-02,5.63e-03],[1.26e-02,4.68e-03],[1.07e-02,3.91e-03],[9.06e-03,3.28e-03],[7.76e-03,2.77e-03],[6.68e-03,2.35e-03],[5.77e-03,2.00e-03],[5.01e-03,1.71e-03],[4.35e-03,1.46e-03],[3.78e-03,1.26e-03],[3.30e-03,1.09e-03],[2.87e-03,9.37e-04],[2.51e-03,8.11e-04],[2.19e-03,7.03e-04],[1.91e-03,6.10e-04],[1.67e-03,5.30e-04],[1.46e-03,4.61e-04],[1.27e-03,4.01e-04],[1.11e-03,3.49e-04],[9.70e-04,3.04e-04],[8.47e-04,2.65e-04],[7.40e-04,2.31e-04],[6.46e-04,2.02e-04],[5.65e-04,1.76e-04],[4.93e-04,1.53e-04],[4.31e-04,1.34e-04],[3.76e-04,1.17e-04],[3.28e-04,1.02e-04],[2.87e-04,8.90e-05],[2.51e-04,7.77e-05],[2.19e-04,6.78e-05],[1.91e-04,5.92e-05],[1.67e-04,5.17e-05],[1.46e-04,4.52e-05],[1.27e-04,3.94e-05],[1.11e-04,3.44e-05],[9.71e-05,3.01e-05],[8.48e-05,2.63e-05],[7.40e-05,2.29e-05],[6.46e-05,2.00e-05],[5.64e-05,1.75e-05],[4.93e-05,1.53e-05],[4.30e-05,1.33e-05],[3.76e-05,1.16e-05],[3.28e-05,1.02e-05],[2.87e-05,8.88e-06],[2.50e-05,7.75e-06],[2.19e-05,6.77e-06],[1.91e-05,5.91e-06],[1.67e-05,5.16e-06],[1.46e-05,4.51e-06],[1.27e-05,3.94e-06],[1.11e-05,3.44e-06],[9.70e-06,3.00e-06],[8.47e-06,2.62e-06],[7.39e-06,2.29e-06],[6.46e-06,2.00e-06],[5.64e-06,1.75e-06],[4.92e-06,1.52e-06],[4.30e-06,1.33e-06],[3.76e-06,1.16e-06],[3.28e-06,1.02e-06],[2.86e-06,8.87e-07],[2.50e-06,7.74e-07],[2.18e-06,6.76e-07],[1.91e-06,5.91e-07],[1.67e-06,5.16e-07],[1.45e-06,4.50e-07],[1.27e-06,3.93e-07],[1.11e-06,3.43e-07],[9.69e-07,3.00e-07]],"ok":1}],[{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.000,0.824,0.855,0.000,1.463,-0.146],[-0.000,1.079,0.555,0.000,1.508,-0.242],[-0.000,1.269,0.255,0.000,1.618,-0.291],[-0.000,1.427,-0.045,0.000,1.760,-0.311],[-0.000,1.291,0.255,0.000,1.595,-0.315],[-0.000,1.447,-0.045,0.000,1.740,-0.332],[-0.000,1.311,0.255,0.000,1.576,-0.335],[-0.000,1.464,-0.045,0.000,1.723,-0.351],[-0.000,1.328,0.255,0.000,1.559,-0.354],[-0.000,1.479,-0.045,0.000,1.708,-0.368],[-0.000,1.343,0.255,0.000,1.544,-0.370],[-0.000,1.492,-0.045,0.000,1.695,-0.383],[-0.000,1.355,0.255,0.000,1.531,-0.385],[-0.000,1.504,-0.045,0.000,1.683,-0.396],[-0.000,1.367,0.255,0.000,1.520,-0.398],[-0.000,1.514,-0.045,0.000,1.673,-0.408],[-0.000,1.377,0.255,0.000,1.510,-0.410],[-0.000,1.523,-0.045,0.000,1.664,-0.419],[-0.000,1.385,0.255,0.000,1.501,-0.421],[-0.000,1.530,-0.045,0.000,1.656,-0.429],[-0.000,1.393,0.255,0.000,1.494,-0.430],[-0.000,1.537,-0.045,0.000,1.649,-0.438],[-0.000,1.400,0.255,0.000,1.487,-0.439],[-0.000,1.543,-0.045,0.000,1.643,-0.446],[-0.000,1.406,0.255,0.000,1.481,-0.447],[-0.000,1.549,-0.045,0.000,1.638,-0.453],[-0.000,1.411,0.255,0.000,1.476,-0.454],[-0.000,1.554,-0.045,0.000,1.633,-0.460],[-0.000,1.416,0.255,0.000,1.471,-0.461],[-0.000,1.558,-0.045,0.000,1.629,-0.466],[-0.000,1.420,0.255,0.000,1.467,-0.466],[-0.000,1.561,-0.045,0.000,1.625,-0.471],[-0.000,1.424,0.255,0.000,1.463,-0.472],[-0.000,1.565,-0.045,0.000,1.622,-0.476],[-0.000,1.427,0.255,0.000,1.460,-0.477],[-0.000,1.568,-0.045,0.000,1.619,-0.480],[-0.000,1.430,0.255,0.000,1.457,-0.481],[-0.000,1.570,-0.045,0.000,1.616,-0.484],[-0.000,1.432,0.255,0.000,1.455,-0.485],[-0.000,1.572,-0.045,0.000,1.614,-0.488],[-0.000,1.434,0.255,0.000,1.452,-0.488],[-0.000,1.574,-0.045,0.000,1.612,-0.491],[-0.000,1.436,0.255,0.000,1.450,-0.492],[-0.000,1.576,-0.045,0.000,1.610,-0.494],[-0.000,1.438,0.255,0.000,1.449,-0.495],[-0.000,1.578,-0.045,0.000,1.609,-0.497],[-0.000,1.440,0.255,0.000,1.447,-0.497],[-0.000,1.579,-0.045,0.000,1.607,-0.499],[-0.000,1.441,0.255,0.000,1.446,-0.500],[-0.000,1.581,-0.045,0.000,1.606,-0.502],[-0.000,1.442,0.255,0.000,1.444,-0.502],[-0.000,1.582,-0.045,0.000,1.605,-0.504],[-0.000,1.443,0.255,0.000,1.443,-0.504],[-0.000,1.583,-0.045,0.000,1.604,-0.506],[-0.000,1.444,0.255,0.000,1.442,-0.506],[-0.000,1.583,-0.045,0.000,1.603,-0.507],[-0.000,1.445,0.255,0.000,1.442,-0.507],[-0.000,1.584,-0.045,0.000,1.603,-0.509],[-0.000,1.446,0.255,0.000,1.441,-0.509],[-0.000,1.585,-0.045,0.000,1.602,-0.510],[-0.000,1.447,0.255,0.000,1.440,-0.510],[-0.000,1.585,-0.045,0.000,1.601,-0.511],[-0.000,1.447,0.255,0.000,1.440,-0.512],[-0.000,1.586,-0.045,0.000,1.601,-0.513],[-0.000,1.448,0.255,0.000,1.439,-0.513],[-0.000,1.586,-0.045,0.000,1.600,-0.514],[-0.000,1.448,0.255,0.000,1.439,-0.514],[-0.000,1.587,-0.045,0.000,1.600,-0.514],[-0.000,1.448,0.255,0.000,1.438,-0.515],[-0.000,1.587,-0.045,0.000,1.599,-0.515],[-0.000,1.449,0.255,0.000,1.438,-0.515],[-0.000,1.588,-0.045,0.000,1.599,-0.516],[-0.000,1.449,0.255,0.000,1.438,-0.516],[-0.000,1.588,-0.045,0.000,1.599,-0.517],[-0.000,1.449,0.255,0.000,1.437,-0.517],[-0.000,1.588,-0.045,0.000,1.599,-0.517],[-0.000,1.450,0.255,0.000,1.437,-0.518],[-0.000,1.588,-0.045,0.000,1.598,-0.518],[-0.000,1.450,0.255,0.000,1.437,-0.518],[-0.000,1.589,-0.045,0.000,1.598,-0.519],[-0.000,1.450,0.255,0.000,1.437,-0.519],[-0.000,1.589,-0.045,0.000,1.598,-0.519],[-0.000,1.450,0.255,0.000,1.436,-0.519],[-0.000,1.589,-0.045,0.000,1.598,-0.519],[-0.000,1.450,0.255,0.000,1.436,-0.519],[-0.000,1.589,-0.045,0.000,1.598,-0.520],[-0.000,1.451,0.255,0.000,1.436,-0.520],[-0.000,1.589,-0.045,0.000,1.598,-0.520],[-0.000,1.451,0.255,0.000,1.436,-0.520],[-0.000,1.589,-0.045,0.000,1.597,-0.520],[-0.000,1.451,0.255,0.000,1.436,-0.521],[-0.000,1.589,-0.045,0.000,1.597,-0.521],[-0.000,1.451,0.255,0.000,1.436,-0.521],[-0.000,1.589,-0.045,0.000,1.597,-0.521],[-0.000,1.451,0.255,0.000,1.436,-0.521],[-0.000,1.589,-0.045,0.000,1.597,-0.521],[-0.000,1.451,0.255,0.000,1.436,-0.521],[-0.000,1.590,-0.045,0.000,1.597,-0.521],[-0.000,1.451,0.255,0.000,1.436,-0.522],[-0.000,1.590,-0.045,0.000,1.597,-0.522]],"e":[[4.44e-01,5.24e-01],[3.20e-01,3.77e-01],[2.42e-01,2.81e-01],[2.04e-01,2.32e-01],[1.92e-01,2.12e-01],[1.94e-01,2.09e-01],[1.83e-01,1.91e-01],[1.86e-01,1.88e-01],[1.76e-01,1.72e-01],[1.79e-01,1.70e-01],[1.71e-01,1.56e-01],[1.74e-01,1.53e-01],[1.66e-01,1.41e-01],[1.70e-01,1.39e-01],[1.63e-01,1.27e-01],[1.67e-01,1.26e-01],[1.60e-01,1.15e-01],[1.65e-01,1.14e-01],[1.58e-01,1.05e-01],[1.63e-01,1.03e-01],[1.57e-01,9.47e-02],[1.61e-01,9.33e-02],[1.55e-01,8.59e-02],[1.60e-01,8.46e-02],[1.54e-01,7.78e-02],[1.59e-01,7.67e-02],[1.53e-01,7.06e-02],[1.58e-01,6.95e-02],[1.53e-01,6.40e-02],[1.58e-01,6.31e-02],[1.52e-01,5.80e-02],[1.57e-01,5.72e-02],[1.52e-01,5.26e-02],[1.57e-01,5.19e-02],[1.51e-01,4.77e-02],[1.56e-01,4.70e-02],[1.51e-01,4.33e-02],[1.56e-01,4.27e-02],[1.51e-01,3.93e-02],[1.56e-01,3.87e-02],[1.51e-01,3.56e-02],[1.56e-01,3.51e-02],[1.51e-01,3.23e-02],[1.56e-01,3.19e-02],[1.51e-01,2.93e-02],[1.56e-01,2.89e-02],[1.50e-01,2.66e-02],[1.56e-01,2.62e-02],[1.50e-01,2.41e-02],[1.55e-01,2.38e-02],[1.50e-01,2.19e-02],[1.55e-01,2.16e-02],[1.50e-01,1.99e-02],[1.55e-01,1.96e-02],[1.50e-01,1.80e-02],[1.55e-01,1.78e-02],[1.50e-01,1.64e-02],[1.55e-01,1.61e-02],[1.50e-01,1.48e-02],[1.55e-01,1.46e-02],[1.50e-01,1.35e-02],[1.55e-01,1.33e-02],[1.50e-01,1.22e-02],[1.55e-01,1.20e-02],[1.50e-01,1.11e-02],[1.55e-01,1.09e-02],[1.50e-01,1.00e-02],[1.55e-01,9.90e-03],[1.50e-01,9.12e-03],[1.55e-01,8.98e-03],[1.50e-01,8.27e-03],[1.55e-01,8.15e-03],[1.50e-01,7.50e-03],[1.55e-01,7.40e-03],[1.50e-01,6.81e-03],[1.55e-01,6.71e-03],[1.50e-01,6.18e-03],[1.55e-01,6.09e-03],[1.50e-01,5.60e-03],[1.55e-01,5.52e-03],[1.50e-01,5.08e-03],[1.55e-01,5.01e-03],[1.50e-01,4.61e-03],[1.55e-01,4.55e-03],[1.50e-01,4.18e-03],[1.55e-01,4.12e-03],[1.50e-01,3.80e-03],[1.55e-01,3.74e-03],[1.50e-01,3.44e-03],[1.55e-01,3.39e-03],[1.50e-01,3.12e-03],[1.55e-01,3.08e-03],[1.50e-01,2.84e-03],[1.55e-01,2.79e-03],[1.50e-01,2.57e-03],[1.55e-01,2.53e-03],[1.50e-01,2.33e-03],[1.55e-01,2.30e-03],[1.50e-01,2.12e-03],[1.55e-01,2.09e-03],[1.50e-01,1.92e-03]],"ok":0},{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.000,0.824,0.856,-0.000,1.462,-0.147],[0.000,1.080,0.556,-0.000,1.506,-0.243],[0.000,1.270,0.256,-0.000,1.616,-0.293],[0.000,1.430,-0.044,-0.000,1.756,-0.315],[0.000,1.304,0.256,-0.000,1.581,-0.328],[0.000,1.459,-0.044,0.000,1.726,-0.346],[0.000,1.330,0.256,0.000,1.553,-0.357],[0.000,1.482,-0.044,0.000,1.701,-0.372],[0.000,1.352,0.256,0.000,1.530,-0.381],[0.000,1.501,-0.044,0.000,1.681,-0.394],[0.000,1.369,0.256,0.000,1.512,-0.401],[0.000,1.517,-0.044,0.000,1.665,-0.412],[0.000,1.384,0.256,0.000,1.497,-0.419],[0.000,1.529,-0.044,0.000,1.651,-0.428],[0.000,1.395,0.256,0.000,1.484,-0.433],[-0.000,1.540,-0.044,0.000,1.640,-0.441],[-0.000,1.405,0.256,0.000,1.474,-0.446],[-0.000,1.549,-0.044,0.000,1.631,-0.453],[-0.000,1.413,0.256,0.000,1.466,-0.457],[-0.000,1.556,-0.044,0.000,1.623,-0.463],[-0.000,1.420,0.256,0.000,1.459,-0.466],[-0.000,1.562,-0.044,0.000,1.617,-0.471],[-0.000,1.425,0.256,0.000,1.453,-0.474],[-0.000,1.567,-0.044,0.000,1.612,-0.479],[-0.000,1.430,0.256,0.000,1.448,-0.481],[-0.000,1.571,-0.044,0.000,1.607,-0.485],[-0.000,1.434,0.256,0.000,1.444,-0.487],[-0.000,1.574,-0.044,0.000,1.604,-0.490],[-0.000,1.437,0.256,0.000,1.440,-0.492],[-0.000,1.577,-0.044,0.000,1.601,-0.495],[-0.000,1.439,0.256,0.000,1.438,-0.497],[-0.000,1.579,-0.044,0.000,1.598,-0.499],[-0.000,1.441,0.256,0.000,1.435,-0.500],[-0.000,1.581,-0.044,0.000,1.596,-0.502],[-0.000,1.443,0.256,0.000,1.433,-0.504],[-0.000,1.583,-0.044,0.000,1.595,-0.505],[-0.000,1.445,0.256,0.000,1.432,-0.506],[-0.000,1.584,-0.044,0.000,1.593,-0.508],[-0.000,1.446,0.256,0.000,1.430,-0.509],[-0.000,1.585,-0.044,0.000,1.592,-0.510],[-0.000,1.447,0.256,0.000,1.429,-0.511],[-0.000,1.586,-0.044,0.000,1.591,-0.512],[-0.000,1.448,0.256,0.000,1.428,-0.513],[-0.000,1.587,-0.044,0.000,1.590,-0.514],[-0.000,1.449,0.256,0.000,1.428,-0.514],[-0.000,1.587,-0.044,0.000,1.589,-0.515],[-0.000,1.449,0.256,0.000,1.427,-0.516],[-0.000,1.588,-0.044,0.000,1.589,-0.516],[-0.000,1.450,0.256,0.000,1.426,-0.517],[-0.000,1.588,-0.044,0.000,1.588,-0.517],[-0.000,1.450,0.256,0.000,1.426,-0.518],[-0.000,1.589,-0.044,0.000,1.588,-0.518],[-0.000,1.450,0.256,0.000,1.426,-0.518],[-0.000,1.589,-0.044,0.000,1.588,-0.519],[-0.000,1.451,0.256,0.000,1.425,-0.519],[-0.000,1.589,-0.044,0.000,1.587,-0.520],[-0.000,1.451,0.256,0.000,1.425,-0.520],[-0.000,1.589,-0.044,0.000,1.587,-0.520],[-0.000,1.451,0.256,0.000,1.425,-0.520],[-0.000,1.589,-0.044,0.000,1.587,-0.521],[-0.000,1.451,0.256,0.000,1.425,-0.521],[-0.000,1.590,-0.044,0.000,1.587,-0.521],[-0.000,1.451,0.256,0.000,1.424,-0.521],[-0.000,1.590,-0.044,0.000,1.587,-0.521],[-0.000,1.451,0.256,0.000,1.424,-0.522],[-0.000,1.590,-0.044,0.000,1.587,-0.522],[-0.000,1.451,0.256,0.000,1.424,-0.522],[-0.000,1.590,-0.044,0.000,1.586,-0.522],[-0.000,1.452,0.256,0.000,1.424,-0.522],[-0.000,1.590,-0.044,0.000,1.586,-0.522],[-0.000,1.452,0.256,0.000,1.424,-0.522],[-0.000,1.590,-0.044,0.000,1.586,-0.522],[-0.000,1.452,0.256,0.000,1.424,-0.522],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523],[-0.000,1.452,0.256,0.000,1.424,-0.523],[-0.000,1.590,-0.044,0.000,1.586,-0.523]],"e":[[4.44e-01,5.24e-01],[3.20e-01,3.77e-01],[2.41e-01,2.80e-01],[2.03e-01,2.31e-01],[1.90e-01,2.09e-01],[1.88e-01,1.96e-01],[1.78e-01,1.78e-01],[1.78e-01,1.67e-01],[1.69e-01,1.52e-01],[1.71e-01,1.43e-01],[1.63e-01,1.30e-01],[1.66e-01,1.22e-01],[1.59e-01,1.12e-01],[1.62e-01,1.05e-01],[1.56e-01,9.59e-02],[1.59e-01,9.03e-02],[1.54e-01,8.24e-02],[1.58e-01,7.77e-02],[1.52e-01,7.10e-02],[1.56e-01,6.70e-02],[1.51e-01,6.11e-02],[1.56e-01,5.77e-02],[1.50e-01,5.27e-02],[1.55e-01,4.99e-02],[1.50e-01,4.56e-02],[1.54e-01,4.32e-02],[1.49e-01,3.94e-02],[1.54e-01,3.74e-02],[1.49e-01,3.42e-02],[1.54e-01,3.26e-02],[1.49e-01,2.98e-02],[1.54e-01,2.85e-02],[1.49e-01,2.61e-02],[1.54e-01,2.50e-02],[1.49e-01,2.29e-02],[1.54e-01,2.21e-02],[1.49e-01,2.03e-02],[1.53e-01,1.97e-02],[1.48e-01,1.81e-02],[1.53e-01,1.77e-02],[1.48e-01,1.63e-02],[1.53e-01,1.61e-02],[1.48e-01,1.48e-02],[1.53e-01,1.48e-02],[1.48e-01,1.36e-02],[1.53e-01,1.37e-02],[1.48e-01,1.27e-02],[1.53e-01,1.29e-02],[1.48e-01,1.20e-02],[1.53e-01,1.23e-02],[1.48e-01,1.14e-02],[1.53e-01,1.18e-02],[1.48e-01,1.10e-02],[1.53e-01,1.14e-02],[1.48e-01,1.07e-02],[1.53e-01,1.12e-02],[1.48e-01,1.04e-02],[1.53e-01,1.10e-02],[1.48e-01,1.02e-02],[1.53e-01,1.08e-02],[1.48e-01,1.01e-02],[1.53e-01,1.07e-02],[1.48e-01,1.00e-02],[1.53e-01,1.06e-02],[1.48e-01,9.94e-03],[1.53e-01,1.06e-02],[1.48e-01,9.89e-03],[1.53e-01,1.05e-02],[1.48e-01,9.85e-03],[1.53e-01,1.05e-02],[1.48e-01,9.83e-03],[1.53e-01,1.05e-02],[1.48e-01,9.81e-03],[1.53e-01,1.05e-02],[1.48e-01,9.80e-03],[1.53e-01,1.05e-02],[1.48e-01,9.79e-03],[1.53e-01,1.05e-02],[1.48e-01,9.79e-03],[1.53e-01,1.05e-02],[1.48e-01,9.78e-03],[1.53e-01,1.05e-02],[1.48e-01,9.78e-03],[1.53e-01,1.05e-02],[1.48e-01,9.78e-03],[1.53e-01,1.05e-02],[1.48e-01,9.78e-03],[1.53e-01,1.05e-02],[1.48e-01,9.78e-03],[1.53e-01,1.05e-02],[1.48e-01,9.78e-03],[1.53e-01,1.05e-02],[1.48e-01,9.78e-03],[1.53e-01,1.05e-02],[1.48e-01,9.78e-03],[1.53e-01,1.05e-02],[1.48e-01,9.79e-03],[1.53e-01,1.05e-02],[1.48e-01,9.79e-03],[1.53e-01,1.05e-02],[1.48e-01,9.79e-03]],"ok":0},{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.002,0.824,0.870,-0.000,1.448,-0.151],[0.002,1.098,0.570,-0.000,1.472,-0.263],[0.002,1.302,0.270,-0.000,1.566,-0.329],[0.001,1.488,-0.030,-0.000,1.676,-0.381],[0.000,1.527,0.139,0.001,1.449,-0.523],[0.000,1.656,-0.161,0.000,1.620,-0.523],[0.000,1.513,0.139,0.000,1.464,-0.523],[0.000,1.648,-0.161,0.000,1.628,-0.523],[0.000,1.509,0.139,0.000,1.469,-0.523],[0.000,1.646,-0.161,0.000,1.630,-0.524],[0.000,1.507,0.139,0.000,1.470,-0.524],[0.000,1.646,-0.161,0.000,1.631,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.631,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[0.000,1.507,0.139,0.000,1.471,-0.524],[0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524],[-0.000,1.507,0.139,0.000,1.471,-0.524],[-0.000,1.645,-0.161,0.000,1.632,-0.524]],"e":[[4.44e-01,5.24e-01],[3.17e-01,3.71e-01],[2.30e-01,2.58e-01],[1.86e-01,1.93e-01],[1.64e-01,1.42e-01],[1.47e-01,2.74e-02],[1.47e-01,2.72e-02],[1.46e-01,2.60e-02],[1.47e-01,2.63e-02],[1.46e-01,2.55e-02],[1.47e-01,2.60e-02],[1.47e-01,2.52e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02],[1.47e-01,2.51e-02],[1.47e-01,2.58e-02]],"ok":0},{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.028,0.824,0.948,-0.003,1.369,-0.183],[0.029,1.124,0.742,-0.005,1.263,-0.363],[0.010,1.375,0.442,-0.003,1.294,-0.507],[0.000,1.447,0.269,-0.000,1.392,-0.523],[0.000,1.496,0.165,-0.000,1.450,-0.524],[-0.000,1.525,0.101,-0.000,1.485,-0.524],[0.000,1.542,0.062,-0.000,1.507,-0.524],[-0.000,1.553,0.038,0.000,1.521,-0.524],[0.000,1.560,0.024,0.000,1.529,-0.524],[0.000,1.564,0.014,0.000,1.534,-0.524],[0.000,1.567,0.009,0.000,1.537,-0.524],[0.000,1.568,0.005,0.000,1.539,-0.524],[0.000,1.569,0.003,0.000,1.540,-0.524],[0.000,1.570,0.002,0.000,1.541,-0.524],[0.000,1.570,0.001,0.000,1.541,-0.524],[-0.000,1.571,0.001,0.000,1.541,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524],[-0.000,1.571,0.000,0.000,1.542,-0.524]],"e":[[4.44e-01,5.24e-01],[3.07e-01,3.12e-01],[2.06e-01,1.31e-01],[1.60e-01,3.20e-02],[1.49e-01,3.33e-02],[1.46e-01,3.13e-02],[1.45e-01,3.03e-02],[1.44e-01,2.97e-02],[1.44e-01,2.94e-02],[1.44e-01,2.92e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02]],"ok":0},{"q":[[0.000,0.524,1.047,0.000,1.571,0.000],[0.142,0.824,0.994,-0.010,1.340,-0.265],[0.092,1.016,0.905,-0.023,1.211,-0.393],[0.049,1.127,0.824,-0.017,1.163,-0.453],[0.026,1.194,0.755,-0.010,1.156,-0.486],[0.014,1.238,0.696,-0.005,1.168,-0.503],[0.007,1.270,0.644,-0.003,1.188,-0.513],[0.004,1.295,0.598,-0.001,1.209,-0.518],[0.002,1.316,0.556,-0.001,1.231,-0.521],[0.001,1.334,0.517,-0.000,1.252,-0.522],[0.001,1.350,0.482,-0.000,1.272,-0.523],[0.000,1.365,0.450,-0.000,1.290,-0.523],[0.000,1.379,0.420,-0.000,1.307,-0.523],[0.000,1.392,0.392,-0.000,1.323,-0.523],[0.000,1.403,0.367,-0.000,1.337,-0.524],[0.000,1.414,0.343,-0.000,1.351,-0.524],[0.000,1.424,0.321,-0.000,1.363,-0.524],[0.000,1.433,0.301,-0.000,1.375,-0.524],[0.000,1.442,0.281,-0.000,1.385,-0.524],[0.000,1.450,0.264,-0.000,1.395,-0.524],[0.000,1.458,0.247,-0.000,1.405,-0.524],[0.000,1.465,0.231,-0.000,1.414,-0.524],[0.000,1.472,0.217,-0.000,1.422,-0.524],[0.000,1.478,0.203,-0.000,1.429,-0.524],[0.000,1.484,0.190,-0.000,1.436,-0.524],[0.000,1.489,0.179,-0.000,1.443,-0.524],[0.000,1.494,0.167,-0.000,1.449,-0.524],[0.000,1.499,0.157,-0.000,1.455,-0.524],[0.000,1.503,0.147,-0.000,1.460,-0.524],[0.000,1.508,0.138,-0.000,1.466,-0.524],[0.000,1.512,0.129,-0.000,1.470,-0.524],[0.000,1.515,0.121,-0.000,1.475,-0.524],[0.000,1.519,0.114,-0.000,1.479,-0.524],[0.000,1.522,0.107,-0.000,1.483,-0.524],[0.000,1.525,0.100,-0.000,1.487,-0.524],[0.000,1.528,0.094,-0.000,1.490,-0.524],[0.000,1.530,0.088,-0.000,1.493,-0.524],[0.000,1.533,0.083,-0.000,1.496,-0.524],[0.000,1.535,0.078,-0.000,1.499,-0.524],[0.000,1.538,0.073,-0.000,1.502,-0.524],[0.000,1.540,0.068,-0.000,1.504,-0.524],[0.000,1.542,0.064,-0.000,1.507,-0.524],[0.000,1.543,0.060,-0.000,1.509,-0.524],[0.000,1.545,0.056,-0.000,1.511,-0.524],[0.000,1.547,0.053,-0.000,1.513,-0.524],[0.000,1.548,0.050,-0.000,1.514,-0.524],[0.000,1.550,0.047,-0.000,1.516,-0.524],[0.000,1.551,0.044,-0.000,1.518,-0.524],[0.000,1.552,0.041,-0.000,1.519,-0.524],[0.000,1.553,0.038,-0.000,1.521,-0.524],[0.000,1.554,0.036,-0.000,1.522,-0.524],[0.000,1.555,0.034,-0.000,1.523,-0.524],[0.000,1.556,0.032,0.000,1.524,-0.524],[0.000,1.557,0.030,0.000,1.525,-0.524],[0.000,1.558,0.028,0.000,1.526,-0.524],[0.000,1.559,0.026,0.000,1.527,-0.524],[0.000,1.560,0.025,0.000,1.528,-0.524],[-0.000,1.560,0.023,0.000,1.529,-0.524],[-0.000,1.561,0.022,0.000,1.530,-0.524],[-0.000,1.562,0.020,0.000,1.531,-0.524],[-0.000,1.562,0.019,0.000,1.531,-0.524],[-0.000,1.563,0.018,0.000,1.532,-0.524],[-0.000,1.563,0.017,0.000,1.533,-0.524],[-0.000,1.564,0.016,0.000,1.533,-0.524],[-0.000,1.564,0.015,0.000,1.534,-0.524],[-0.000,1.565,0.014,0.000,1.534,-0.524],[-0.000,1.565,0.013,0.000,1.535,-0.524],[-0.000,1.565,0.012,0.000,1.535,-0.524],[-0.000,1.566,0.011,0.000,1.536,-0.524],[-0.000,1.566,0.011,0.000,1.536,-0.524],[-0.000,1.566,0.010,0.000,1.536,-0.524],[-0.000,1.567,0.009,0.000,1.537,-0.524],[-0.000,1.567,0.009,0.000,1.537,-0.524],[-0.000,1.567,0.008,0.000,1.537,-0.524],[-0.000,1.567,0.008,0.000,1.538,-0.524],[-0.000,1.568,0.007,0.000,1.538,-0.524],[-0.000,1.568,0.007,0.000,1.538,-0.524],[-0.000,1.568,0.006,0.000,1.538,-0.524],[-0.000,1.568,0.006,0.000,1.539,-0.524],[-0.000,1.568,0.006,0.000,1.539,-0.524],[-0.000,1.568,0.005,0.000,1.539,-0.524],[-0.000,1.569,0.005,0.000,1.539,-0.524],[-0.000,1.569,0.005,0.000,1.539,-0.524],[-0.000,1.569,0.004,0.000,1.539,-0.524],[-0.000,1.569,0.004,0.000,1.540,-0.524],[-0.000,1.569,0.004,0.000,1.540,-0.524],[-0.000,1.569,0.004,0.000,1.540,-0.524],[-0.000,1.569,0.003,0.000,1.540,-0.524],[-0.000,1.569,0.003,0.000,1.540,-0.524],[-0.000,1.570,0.003,0.000,1.540,-0.524],[-0.000,1.570,0.003,0.000,1.540,-0.524],[-0.000,1.570,0.003,0.000,1.540,-0.524],[-0.000,1.570,0.002,0.000,1.540,-0.524],[-0.000,1.570,0.002,0.000,1.541,-0.524],[-0.000,1.570,0.002,0.000,1.541,-0.524],[-0.000,1.570,0.002,0.000,1.541,-0.524],[-0.000,1.570,0.002,0.000,1.541,-0.524],[-0.000,1.570,0.002,0.000,1.541,-0.524],[-0.000,1.570,0.002,0.000,1.541,-0.524],[-0.000,1.570,0.002,0.000,1.541,-0.524],[-0.000,1.570,0.001,0.000,1.541,-0.524]],"e":[[4.44e-01,5.24e-01],[3.17e-01,1.16e-01],[2.40e-01,3.85e-02],[2.06e-01,3.56e-02],[1.90e-01,3.81e-02],[1.81e-01,3.97e-02],[1.75e-01,4.00e-02],[1.71e-01,3.96e-02],[1.67e-01,3.88e-02],[1.64e-01,3.80e-02],[1.61e-01,3.71e-02],[1.59e-01,3.63e-02],[1.57e-01,3.56e-02],[1.55e-01,3.50e-02],[1.54e-01,3.44e-02],[1.53e-01,3.39e-02],[1.52e-01,3.34e-02],[1.51e-01,3.30e-02],[1.50e-01,3.26e-02],[1.49e-01,3.23e-02],[1.49e-01,3.20e-02],[1.48e-01,3.18e-02],[1.47e-01,3.15e-02],[1.47e-01,3.13e-02],[1.47e-01,3.11e-02],[1.46e-01,3.09e-02],[1.46e-01,3.08e-02],[1.46e-01,3.06e-02],[1.46e-01,3.05e-02],[1.45e-01,3.04e-02],[1.45e-01,3.02e-02],[1.45e-01,3.01e-02],[1.45e-01,3.00e-02],[1.45e-01,3.00e-02],[1.45e-01,2.99e-02],[1.45e-01,2.98e-02],[1.45e-01,2.97e-02],[1.45e-01,2.97e-02],[1.45e-01,2.96e-02],[1.45e-01,2.96e-02],[1.44e-01,2.95e-02],[1.44e-01,2.95e-02],[1.44e-01,2.94e-02],[1.44e-01,2.94e-02],[1.44e-01,2.93e-02],[1.44e-01,2.93e-02],[1.44e-01,2.93e-02],[1.44e-01,2.92e-02],[1.44e-01,2.92e-02],[1.44e-01,2.92e-02],[1.44e-01,2.92e-02],[1.44e-01,2.91e-02],[1.44e-01,2.91e-02],[1.44e-01,2.91e-02],[1.44e-01,2.91e-02],[1.44e-01,2.91e-02],[1.44e-01,2.91e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.90e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.89e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02],[1.44e-01,2.88e-02]],"ok":0}]];
  var IK_DAMP = [0, 0.01, 0.05, 0.2, 0.5];
  var IK_CASES = ["ready to the pick", "all zero to the pick", "base turned round to the pick", "ready to a point too far"];
  function ikTarget(c) { var F = a6Frames([30, 40, 100, 0, 40, 0].map(function (d) { return d * Math.PI / 180; }))[6]; return { p: c === 3 ? [0.8, 0, 0.1] : F.p, R: F.R }; }
  function ikAt(s) {
    var run = IK_RUNS[s.start][s.damping], n = run.q.length - 1, c = s.t * n, k = Math.min(n, Math.floor(c)), u = c - k, a = run.q[k], b = run.q[Math.min(n, k + 1)];
    return { run: run, n: n, k: k, q: a.map(function (x, i) { return x + (b[i] - x) * u; }), e: run.e[k] };
  }
  S.ik3d = {
    title: "Inverse kinematics by small steps: Newton and damped least squares",
    animate: true,
    aspect: 0.5,
    duration: function (s) { var n = IK_RUNS[s.start][s.damping].q.length - 1; return Math.max(1800, Math.min(14000, n * 450)); },
    camera3d: { position: [1.5, -1.35, 1.0], target: [0.3, 0, 0.4] },
    zoom: [0.6, 6],
    controls: [
      { key: "start", label: "case (0 ready to the pick, 1 all zero to the pick, 2 base turned round, 3 a point too far)", min: 0, max: 3, step: 1, value: 0 },
      { key: "damping", label: "damping (0 Newton, 1 0.01, 2 0.05, 3 0.2, 4 0.5)", min: 0, max: 4, step: 1, value: 0 }
    ],
    readout: function (s) {
      var A = ikAt(s);
      return IK_CASES[s.start] + ", " + (s.damping ? "damped " + IK_DAMP[s.damping] : "Newton") + ": step <b>" + A.k + "</b> of " + A.n +
        " &nbsp; left: <b>" + A.e[0].toExponential(1) + " m</b>, " + A.e[1].toExponential(1) + " rad &nbsp; joints (" + A.run.q[A.k].map(function (x) { var d = x * 180 / Math.PI; return (Math.abs(d) < 0.05 ? 0 : d).toFixed(1); }).join(", ") + ")" +
        (A.k === A.n ? (A.run.ok ? " &nbsp; <b>reached</b>" : " &nbsp; <span class=\"over\">not reached in 100 steps</span>") : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = ikAt(s), F = a6Frames(A.q), T = ikTarget(s.start), mono = "ui-monospace, Menlo, monospace", lw = w * 0.5, red = "#c2412d";
      // two small views of the arm on the left: from the side, and from above
      [{ a: 0, b: 2, y0: 0, name: "from the side (x, z)" }, { a: 0, b: 1, y0: h / 2, name: "from above (x, y)" }].forEach(function (V) {
        var lo = [-0.5, V.b === 2 ? -0.05 : -0.45], hi = [0.95, V.b === 2 ? 1.2 : 0.45], vh = h / 2 - 22;
        var u = Math.min((lw - 30) / (hi[0] - lo[0]), vh / (hi[1] - lo[1])), ox = 15 - lo[0] * u, oy = V.y0 + 6 + hi[1] * u;
        function X(p) { return ox + p[V.a] * u; } function Y(p) { return oy - p[V.b] * u; }
        if (V.b === 2) { ctx.fillStyle = th.dark ? "#4d535c" : "#d8d0c0"; ctx.fillRect(ox - 0.3 * u, oy, 1.25 * u, 4); }
        ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(X(T.p), Y(T.p), 9, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        var tz = [T.p[0] + T.R[0][2] * 0.1, T.p[1] + T.R[1][2] * 0.1, T.p[2] + T.R[2][2] * 0.1];
        ctx.beginPath(); ctx.moveTo(X(T.p), Y(T.p)); ctx.lineTo(X(tz), Y(tz)); ctx.stroke();
        var trail = A.run.q.slice(0, A.k + 1).map(function (q) { return a6Frames(q)[6].p; });
        ctx.strokeStyle = th.dim; ctx.lineWidth = 1; ctx.beginPath(); trail.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.stroke();
        var pts = [[0, 0, 0]].concat(F.map(function (f) { return f.p; }));
        ctx.strokeStyle = th.ink; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.stroke(); ctx.lineCap = "butt";
        ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(X(F[6].p), Y(F[6].p), 4, 0, 7); ctx.fill();
        ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(V.name, 15, V.y0 + vh + 6);
      });
      // the errors left, on a logarithmic scale, step by step
      var gx = lw + 50, gw = w - gx - 14, gy = 14, gh = h - 50, N = Math.max(A.n, 6);
      function GX(k) { return gx + k / N * gw; } function GY(v) { var l = Math.log10(Math.max(v, 1e-12)); return gy + (1 - l) / 13 * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "right"; ctx.textBaseline = "middle";
      for (var e = 0; e >= -12; e -= 3) { ctx.beginPath(); ctx.moveTo(gx, GY(Math.pow(10, e))); ctx.lineTo(gx + gw, GY(Math.pow(10, e))); ctx.stroke(); ctx.fillText("1e" + e, gx - 6, GY(Math.pow(10, e))); }
      ctx.strokeStyle = th.dim; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(gx, GY(1e-6)); ctx.lineTo(gx + gw, GY(1e-6)); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = "left"; ctx.fillText("close enough", gx + 4, GY(1e-6) - 9);
      [[0, th.accent, "position (m)"], [1, red, "turn (rad)"]].forEach(function (c, j) {
        ctx.strokeStyle = c[1]; ctx.lineWidth = 2; ctx.beginPath();
        for (var k = 0; k <= A.k; k++) { var v = A.run.e[k][c[0]]; if (k) ctx.lineTo(GX(k), GY(v)); else ctx.moveTo(GX(k), GY(v)); }
        ctx.stroke(); ctx.fillStyle = c[1]; ctx.fillText(c[2], gx + gw - 110, gy + 10 + j * 14);
      });
      ctx.fillStyle = th.dim; ctx.textAlign = "center"; ctx.fillText("step (of " + A.n + ")", gx + gw / 2, gy + gh + 18);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTable(T, th));
      var arm = makeArm6(T, th); scene.add(arm.group); arm.grip(0.05);
      var target = new T.Group(); target.add(makeAxes(T, 0.12));
      var ball = new T.Mesh(new T.SphereGeometry(0.025, 24, 16), new T.MeshStandardMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.45, depthWrite: false }));
      target.add(ball); scene.add(target);
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(102 * 3), 3));
      var trail = new T.Line(g, new T.LineBasicMaterial({ color: new T.Color(th.dark ? "#c9ced6" : "#5f5b53") })); scene.add(trail);
      return { T: T, arm: arm, target: target, trail: trail };
    },
    update3d: function (h, s) {
      var A = ikAt(s), Tg = ikTarget(s.start), R = Tg.R;
      h.arm.set(A.q);
      h.target.position.set(Tg.p[0], Tg.p[1], Tg.p[2]);
      var m = new h.T.Matrix4(); m.set(R[0][0], R[0][1], R[0][2], 0, R[1][0], R[1][1], R[1][2], 0, R[2][0], R[2][1], R[2][2], 0, 0, 0, 0, 1);
      h.target.quaternion.setFromRotationMatrix(m);
      var pos = h.trail.geometry.attributes.position;
      for (var k = 0; k <= A.k; k++) { var p = a6Frames(A.run.q[k])[6].p; pos.setXYZ(k, p[0], p[1], p[2]); }
      var t = a6Frames(A.q)[6].p; pos.setXYZ(A.k + 1, t[0], t[1], t[2]);
      pos.needsUpdate = true; h.trail.geometry.setDrawRange(0, A.k + 2); h.trail.geometry.computeBoundingSphere();
    }
  };

  // ---- lesson 14.3: four ways from above one box to above another ----
  // TJ: the two ends' joint angles and the straight-line move's joint angles every 10 ms (IK each
  // tick at 0.3 m/s), recorded from the C++ (rec.cpp). The joint-space moves are worked out here
  // with traj.cpp's formulas: every joint follows the same s(t), the base (the biggest change) sets T.
  var TJ = {"qa":[0.523599,0.433758,1.582585,0.000000,1.125250,-0.000000],"qb":[-0.862170,0.547203,1.401138,-0.000000,1.193251,0.185027],"line":[[0.52360,0.43376,1.58258,0.00000,1.12525,-0.00000],[0.52354,0.43371,1.58265,-0.00000,1.12523,0.00003],[0.52337,0.43358,1.58287,-0.00000,1.12515,0.00010],[0.52308,0.43335,1.58322,-0.00000,1.12503,0.00023],[0.52267,0.43303,1.58371,-0.00000,1.12485,0.00041],[0.52215,0.43262,1.58435,-0.00000,1.12463,0.00065],[0.52151,0.43211,1.58512,-0.00000,1.12436,0.00093],[0.52076,0.43152,1.58603,-0.00000,1.12404,0.00127],[0.51989,0.43083,1.58709,-0.00000,1.12367,0.00165],[0.51890,0.43006,1.58828,-0.00000,1.12325,0.00209],[0.51779,0.42920,1.58961,-0.00000,1.12278,0.00257],[0.51656,0.42825,1.59108,-0.00000,1.12227,0.00310],[0.51522,0.42720,1.59268,-0.00000,1.12171,0.00369],[0.51375,0.42608,1.59441,-0.00000,1.12111,0.00431],[0.51216,0.42486,1.59628,-0.00000,1.12046,0.00499],[0.51046,0.42356,1.59828,-0.00000,1.11976,0.00571],[0.50863,0.42217,1.60040,-0.00000,1.11902,0.00648],[0.50667,0.42069,1.60266,-0.00000,1.11824,0.00729],[0.50459,0.41913,1.60505,-0.00000,1.11741,0.00815],[0.50239,0.41749,1.60755,-0.00000,1.11655,0.00904],[0.50006,0.41577,1.61019,-0.00000,1.11564,0.00998],[0.49760,0.41396,1.61294,-0.00000,1.11470,0.01096],[0.49501,0.41207,1.61581,-0.00000,1.11371,0.01198],[0.49230,0.41010,1.61880,-0.00000,1.11269,0.01303],[0.48945,0.40806,1.62190,-0.00000,1.11163,0.01412],[0.48647,0.40594,1.62512,-0.00000,1.11054,0.01525],[0.48335,0.40374,1.62845,-0.00000,1.10941,0.01640],[0.48010,0.40147,1.63188,-0.00000,1.10825,0.01759],[0.47671,0.39912,1.63542,-0.00000,1.10706,0.01881],[0.47318,0.39670,1.63906,-0.00000,1.10583,0.02006],[0.46951,0.39421,1.64280,-0.00000,1.10458,0.02133],[0.46569,0.39166,1.64663,-0.00000,1.10330,0.02263],[0.46173,0.38903,1.65056,-0.00000,1.10200,0.02395],[0.45763,0.38634,1.65458,-0.00000,1.10067,0.02529],[0.45337,0.38359,1.65869,-0.00000,1.09931,0.02665],[0.44897,0.38077,1.66288,-0.00000,1.09794,0.02803],[0.44441,0.37790,1.66715,-0.00000,1.09654,0.02942],[0.43969,0.37496,1.67150,-0.00000,1.09513,0.03082],[0.43482,0.37197,1.67592,-0.00000,1.09370,0.03223],[0.42979,0.36893,1.68041,-0.00000,1.09225,0.03365],[0.42459,0.36584,1.68497,-0.00000,1.09079,0.03508],[0.41923,0.36269,1.68959,-0.00000,1.08931,0.03651],[0.41371,0.35950,1.69426,-0.00000,1.08783,0.03794],[0.40801,0.35626,1.69900,-0.00000,1.08633,0.03936],[0.40214,0.35299,1.70377,-0.00000,1.08483,0.04078],[0.39609,0.34967,1.70860,-0.00000,1.08333,0.04220],[0.38987,0.34631,1.71347,-0.00000,1.08181,0.04360],[0.38347,0.34292,1.71837,-0.00000,1.08030,0.04499],[0.37688,0.33950,1.72330,-0.00000,1.07879,0.04636],[0.37010,0.33606,1.72826,-0.00000,1.07727,0.04772],[0.36314,0.33258,1.73325,-0.00000,1.07576,0.04905],[0.35606,0.32912,1.73820,-0.00000,1.07427,0.05035],[0.34892,0.32571,1.74306,-0.00000,1.07282,0.05159],[0.34173,0.32235,1.74785,-0.00000,1.07139,0.05278],[0.33450,0.31904,1.75255,-0.00000,1.07000,0.05393],[0.32721,0.31577,1.75717,-0.00000,1.06865,0.05502],[0.31987,0.31256,1.76171,-0.00000,1.06733,0.05606],[0.31249,0.30940,1.76616,-0.00000,1.06604,0.05706],[0.30505,0.30628,1.77053,-0.00000,1.06478,0.05800],[0.29757,0.30322,1.77481,-0.00000,1.06356,0.05890],[0.29003,0.30022,1.77901,-0.00000,1.06236,0.05974],[0.28245,0.29726,1.78313,-0.00000,1.06120,0.06054],[0.27482,0.29436,1.78716,-0.00000,1.06007,0.06129],[0.26714,0.29151,1.79111,-0.00000,1.05897,0.06199],[0.25942,0.28872,1.79498,-0.00000,1.05790,0.06265],[0.25165,0.28598,1.79876,-0.00000,1.05686,0.06326],[0.24383,0.28329,1.80245,-0.00000,1.05585,0.06382],[0.23597,0.28066,1.80606,-0.00000,1.05487,0.06434],[0.22806,0.27809,1.80959,-0.00000,1.05392,0.06481],[0.22011,0.27557,1.81303,-0.00000,1.05299,0.06524],[0.21211,0.27311,1.81638,-0.00000,1.05210,0.06563],[0.20407,0.27071,1.81965,-0.00000,1.05123,0.06597],[0.19599,0.26837,1.82283,-0.00000,1.05039,0.06627],[0.18787,0.26608,1.82593,-0.00000,1.04958,0.06653],[0.17971,0.26386,1.82894,-0.00000,1.04880,0.06675],[0.17151,0.26169,1.83187,-0.00000,1.04804,0.06692],[0.16326,0.25958,1.83470,-0.00000,1.04731,0.06706],[0.15498,0.25754,1.83746,-0.00000,1.04660,0.06716],[0.14667,0.25555,1.84012,-0.00000,1.04592,0.06723],[0.13831,0.25363,1.84270,-0.00000,1.04527,0.06725],[0.12992,0.25176,1.84519,-0.00000,1.04464,0.06724],[0.12150,0.24996,1.84759,-0.00000,1.04404,0.06720],[0.11304,0.24823,1.84991,-0.00000,1.04346,0.06712],[0.10455,0.24655,1.85213,-0.00000,1.04291,0.06701],[0.09603,0.24494,1.85427,-0.00000,1.04238,0.06687],[0.08748,0.24340,1.85633,-0.00000,1.04187,0.06670],[0.07890,0.24191,1.85829,-0.00000,1.04139,0.06650],[0.07029,0.24050,1.86016,-0.00000,1.04093,0.06627],[0.06165,0.23914,1.86195,-0.00000,1.04050,0.06601],[0.05299,0.23786,1.86365,-0.00000,1.04009,0.06573],[0.04430,0.23663,1.86526,-0.00000,1.03970,0.06542],[0.03559,0.23548,1.86678,-0.00000,1.03933,0.06509],[0.02685,0.23439,1.86821,-0.00000,1.03899,0.06474],[0.01810,0.23337,1.86956,-0.00000,1.03867,0.06436],[0.00932,0.23241,1.87081,-0.00000,1.03837,0.06397],[0.00053,0.23152,1.87197,-0.00000,1.03809,0.06355],[-0.00828,0.23070,1.87305,-0.00000,1.03784,0.06312],[-0.01711,0.22995,1.87403,-0.00000,1.03761,0.06268],[-0.02595,0.22927,1.87493,-0.00000,1.03740,0.06222],[-0.03480,0.22865,1.87574,-0.00000,1.03721,0.06174],[-0.04367,0.22810,1.87645,-0.00000,1.03704,0.06126],[-0.05254,0.22762,1.87708,-0.00000,1.03689,0.06076],[-0.06143,0.22721,1.87762,-0.00000,1.03676,0.06026],[-0.07032,0.22687,1.87807,-0.00000,1.03666,0.05974],[-0.07922,0.22659,1.87842,-0.00000,1.03658,0.05922],[-0.08813,0.22639,1.87869,-0.00000,1.03651,0.05870],[-0.09703,0.22625,1.87887,-0.00000,1.03647,0.05817],[-0.10594,0.22618,1.87896,-0.00000,1.03645,0.05764],[-0.11486,0.22619,1.87896,-0.00000,1.03645,0.05711],[-0.12377,0.22626,1.87886,-0.00000,1.03647,0.05658],[-0.13267,0.22640,1.87868,-0.00000,1.03652,0.05605],[-0.14158,0.22660,1.87841,-0.00000,1.03658,0.05553],[-0.15048,0.22688,1.87805,-0.00000,1.03666,0.05501],[-0.15937,0.22723,1.87760,-0.00000,1.03677,0.05450],[-0.16826,0.22764,1.87705,-0.00000,1.03690,0.05399],[-0.17713,0.22813,1.87642,-0.00000,1.03704,0.05350],[-0.18600,0.22868,1.87570,-0.00000,1.03721,0.05301],[-0.19485,0.22930,1.87489,-0.00000,1.03740,0.05254],[-0.20369,0.22999,1.87399,-0.00000,1.03762,0.05208],[-0.21252,0.23074,1.87300,-0.00000,1.03785,0.05163],[-0.22133,0.23157,1.87192,-0.00000,1.03811,0.05121],[-0.23012,0.23246,1.87075,-0.00000,1.03838,0.05079],[-0.23889,0.23341,1.86949,-0.00000,1.03868,0.05040],[-0.24765,0.23444,1.86815,-0.00000,1.03901,0.05003],[-0.25638,0.23553,1.86671,-0.00000,1.03935,0.04967],[-0.26509,0.23669,1.86519,-0.00000,1.03972,0.04934],[-0.27378,0.23792,1.86357,-0.00000,1.04011,0.04904],[-0.28244,0.23921,1.86187,-0.00000,1.04052,0.04876],[-0.29107,0.24056,1.86008,-0.00000,1.04095,0.04850],[-0.29968,0.24198,1.85820,-0.00000,1.04141,0.04827],[-0.30826,0.24347,1.85623,-0.00000,1.04189,0.04807],[-0.31681,0.24502,1.85417,-0.00000,1.04240,0.04790],[-0.32533,0.24663,1.85203,-0.00000,1.04293,0.04776],[-0.33382,0.24831,1.84980,-0.00000,1.04349,0.04765],[-0.34228,0.25005,1.84748,-0.00000,1.04407,0.04758],[-0.35070,0.25185,1.84507,-0.00000,1.04467,0.04754],[-0.35909,0.25372,1.84258,-0.00000,1.04530,0.04753],[-0.36744,0.25564,1.84000,-0.00000,1.04595,0.04756],[-0.37576,0.25763,1.83733,-0.00000,1.04663,0.04762],[-0.38403,0.25968,1.83457,-0.00000,1.04734,0.04772],[-0.39227,0.26179,1.83173,-0.00000,1.04807,0.04786],[-0.40048,0.26396,1.82880,-0.00000,1.04883,0.04804],[-0.40864,0.26619,1.82579,-0.00000,1.04962,0.04826],[-0.41676,0.26848,1.82269,-0.00000,1.05043,0.04852],[-0.42483,0.27082,1.81950,-0.00000,1.05127,0.04882],[-0.43287,0.27323,1.81623,-0.00000,1.05214,0.04917],[-0.44086,0.27569,1.81287,-0.00000,1.05303,0.04956],[-0.44881,0.27821,1.80942,-0.00000,1.05396,0.04999],[-0.45672,0.28079,1.80589,-0.00000,1.05491,0.05046],[-0.46458,0.28342,1.80228,-0.00000,1.05589,0.05098],[-0.47239,0.28611,1.79858,-0.00000,1.05691,0.05155],[-0.48016,0.28885,1.79480,-0.00000,1.05795,0.05216],[-0.48789,0.29164,1.79093,-0.00000,1.05902,0.05282],[-0.49556,0.29450,1.78698,-0.00000,1.06012,0.05352],[-0.50319,0.29740,1.78294,-0.00000,1.06125,0.05427],[-0.51077,0.30036,1.77882,-0.00000,1.06242,0.05507],[-0.51830,0.30337,1.77461,-0.00000,1.06361,0.05592],[-0.52578,0.30643,1.77032,-0.00000,1.06484,0.05682],[-0.53322,0.30954,1.76595,-0.00000,1.06610,0.05777],[-0.54060,0.31271,1.76149,-0.00000,1.06739,0.05876],[-0.54794,0.31593,1.75696,-0.00000,1.06871,0.05981],[-0.55522,0.31919,1.75233,-0.00000,1.07007,0.06090],[-0.56245,0.32251,1.74763,-0.00000,1.07146,0.06205],[-0.56964,0.32587,1.74284,-0.00000,1.07288,0.06325],[-0.57677,0.32929,1.73797,-0.00000,1.07434,0.06449],[-0.58385,0.33275,1.73301,-0.00000,1.07583,0.06579],[-0.59088,0.33626,1.72797,-0.00000,1.07736,0.06714],[-0.59786,0.33982,1.72285,-0.00000,1.07892,0.06854],[-0.60479,0.34342,1.71765,-0.00000,1.08052,0.06999],[-0.61167,0.34707,1.71236,-0.00000,1.08215,0.07150],[-0.61850,0.35077,1.70700,-0.00000,1.08382,0.07305],[-0.62527,0.35452,1.70155,-0.00000,1.08553,0.07466],[-0.63199,0.35831,1.69601,-0.00000,1.08727,0.07631],[-0.63866,0.36214,1.69040,-0.00000,1.08905,0.07802],[-0.64528,0.36602,1.68470,-0.00000,1.09087,0.07978],[-0.65185,0.36995,1.67892,-0.00000,1.09273,0.08160],[-0.65837,0.37391,1.67306,-0.00000,1.09462,0.08346],[-0.66483,0.37793,1.66711,-0.00000,1.09655,0.08538],[-0.67125,0.38198,1.66108,-0.00000,1.09853,0.08734],[-0.67761,0.38608,1.65497,-0.00000,1.10054,0.08936],[-0.68392,0.39023,1.64878,-0.00000,1.10259,0.09143],[-0.69018,0.39441,1.64250,-0.00000,1.10468,0.09355],[-0.69639,0.39864,1.63614,-0.00000,1.10681,0.09572],[-0.70255,0.40291,1.62970,-0.00000,1.10898,0.09794],[-0.70866,0.40722,1.62317,-0.00000,1.11120,0.10021],[-0.71471,0.41158,1.61656,-0.00000,1.11345,0.10254],[-0.72072,0.41597,1.60987,-0.00000,1.11575,0.10491],[-0.72668,0.42041,1.60309,-0.00000,1.11809,0.10733],[-0.73257,0.42488,1.59625,-0.00000,1.12046,0.10980],[-0.73830,0.42930,1.58945,-0.00000,1.12284,0.11227],[-0.74387,0.43367,1.58271,-0.00000,1.12520,0.11473],[-0.74928,0.43799,1.57604,-0.00000,1.12756,0.11719],[-0.75454,0.44225,1.56944,-0.00000,1.12990,0.11963],[-0.75964,0.44645,1.56291,-0.00000,1.13223,0.12207],[-0.76458,0.45059,1.55646,-0.00000,1.13454,0.12448],[-0.76938,0.45467,1.55009,-0.00000,1.13684,0.12688],[-0.77404,0.45868,1.54380,-0.00000,1.13911,0.12926],[-0.77855,0.46262,1.53761,-0.00000,1.14136,0.13161],[-0.78292,0.46650,1.53151,-0.00000,1.14358,0.13393],[-0.78715,0.47030,1.52551,-0.00000,1.14578,0.13623],[-0.79124,0.47402,1.51961,-0.00000,1.14795,0.13849],[-0.79520,0.47768,1.51382,-0.00000,1.15009,0.14072],[-0.79903,0.48125,1.50814,-0.00000,1.15220,0.14292],[-0.80273,0.48475,1.50258,-0.00000,1.15427,0.14507],[-0.80630,0.48816,1.49713,-0.00000,1.15631,0.14719],[-0.80975,0.49149,1.49180,-0.00000,1.15830,0.14926],[-0.81307,0.49474,1.48659,-0.00000,1.16026,0.15129],[-0.81627,0.49790,1.48151,-0.00000,1.16218,0.15328],[-0.81935,0.50098,1.47656,-0.00000,1.16405,0.15522],[-0.82232,0.50397,1.47175,-0.00000,1.16588,0.15710],[-0.82516,0.50686,1.46707,-0.00000,1.16766,0.15894],[-0.82789,0.50967,1.46254,-0.00000,1.16939,0.16072],[-0.83051,0.51238,1.45814,-0.00000,1.17107,0.16245],[-0.83302,0.51500,1.45389,-0.00000,1.17270,0.16413],[-0.83541,0.51753,1.44979,-0.00000,1.17427,0.16575],[-0.83770,0.51996,1.44584,-0.00000,1.17580,0.16731],[-0.83987,0.52229,1.44204,-0.00000,1.17726,0.16881],[-0.84194,0.52452,1.43840,-0.00000,1.17867,0.17025],[-0.84391,0.52665,1.43492,-0.00000,1.18002,0.17163],[-0.84576,0.52868,1.43160,-0.00000,1.18131,0.17294],[-0.84752,0.53061,1.42844,-0.00000,1.18254,0.17419],[-0.84917,0.53244,1.42544,-0.00000,1.18371,0.17538],[-0.85072,0.53417,1.42261,-0.00000,1.18482,0.17650],[-0.85217,0.53579,1.41995,-0.00000,1.18586,0.17756],[-0.85352,0.53730,1.41746,-0.00000,1.18683,0.17855],[-0.85477,0.53871,1.41514,-0.00000,1.18774,0.17947],[-0.85591,0.54002,1.41300,-0.00000,1.18858,0.18032],[-0.85697,0.54121,1.41102,-0.00000,1.18936,0.18110],[-0.85792,0.54230,1.40923,-0.00000,1.19006,0.18181],[-0.85877,0.54328,1.40761,-0.00000,1.19070,0.18246],[-0.85953,0.54415,1.40617,-0.00000,1.19126,0.18303],[-0.86020,0.54492,1.40491,-0.00000,1.19176,0.18353],[-0.86076,0.54557,1.40383,-0.00000,1.19219,0.18396],[-0.86123,0.54612,1.40293,-0.00000,1.19254,0.18431],[-0.86161,0.54655,1.40222,-0.00000,1.19282,0.18460],[-0.86189,0.54687,1.40168,-0.00000,1.19303,0.18481],[-0.86207,0.54709,1.40133,-0.00000,1.19318,0.18495],[-0.86216,0.54719,1.40116,-0.00000,1.19324,0.18502]],"lineT":2.3744};
  var TJ_V = 1.0, TJ_A = 2.0, TJ_COL = ["#d0432f", "#3a9b52", "#3b74d4", "#c98a1b", "#8a5cc2", "#2aa3a3"];
  var TJ_NAMES = ["cubic", "quintic", "trapezoid", "straight line, 0.3 m/s"];
  function tjBig() { var b = 0; for (var i = 0; i < 6; i++) b = Math.max(b, Math.abs(TJ.qb[i] - TJ.qa[i])); return b; }
  function tjT(p) {
    var D = tjBig();
    if (p === 0) return Math.max(1.5 * D / TJ_V, Math.sqrt(6 * D / TJ_A));
    if (p === 1) return Math.max(1.875 * D / TJ_V, Math.sqrt(5.7735 * D / TJ_A));
    if (p === 2) return D > TJ_V * TJ_V / TJ_A ? D / TJ_V + TJ_V / TJ_A : 2 * Math.sqrt(D / TJ_A);
    return TJ.lineT;
  }
  function tjS(p, t, T) {   // s, ds, dds as in profiles.hpp
    var u = Math.max(0, Math.min(1, t / T));
    if (p === 0) return [3 * u * u - 2 * u * u * u, (6 * u - 6 * u * u) / T, (6 - 12 * u) / (T * T)];
    if (p === 1) return [10 * Math.pow(u, 3) - 15 * Math.pow(u, 4) + 6 * Math.pow(u, 5), (30 * u * u - 60 * Math.pow(u, 3) + 30 * Math.pow(u, 4)) / T, (60 * u - 180 * u * u + 120 * Math.pow(u, 3)) / (T * T)];
    var D = tjBig(), ramp = TJ_V / TJ_A, tt = Math.max(0, Math.min(T, t)), d, v, a;
    if (tt < ramp) { d = TJ_A * tt * tt / 2; v = TJ_A * tt; a = TJ_A; } else if (tt < T - ramp) { d = TJ_A * ramp * ramp / 2 + TJ_V * (tt - ramp); v = TJ_V; a = 0; } else { var r = T - tt; d = D - TJ_A * r * r / 2; v = TJ_A * r; a = -TJ_A; }
    return [d / D, v / D, a / D];
  }
  // joint angles, speeds and accelerations at time t of move p
  function tjAt(p, t) {
    var T = tjT(p);
    if (p < 3) { var s = tjS(p, t, T), d = TJ.qb.map(function (b, i) { return b - TJ.qa[i]; }); return { q: TJ.qa.map(function (a, i) { return a + d[i] * s[0]; }), v: d.map(function (x) { return x * s[1]; }), a: d.map(function (x) { return x * s[2]; }) }; }
    var L = TJ.line, n = L.length - 1, c = Math.max(0, Math.min(n, t / 0.01)), k = Math.min(n - 1, Math.floor(c)), u = c - k;
    var q = L[k].map(function (x, i) { return x + (L[k + 1][i] - x) * u; }), j = Math.max(1, Math.min(n - 1, Math.round(c)));
    return { q: q, v: L[j].map(function (x, i) { return (L[j + 1][i] - L[j - 1][i]) / 0.02; }), a: L[j].map(function (x, i) { return (L[j + 1][i] - 2 * x + L[j - 1][i]) / 1e-4; }) };
  }
  S.traj = {
    title: "Carrying the gripper across: joint space and a straight line",
    animate: true,
    aspect: 0.52,
    duration: function (s) { return tjT(s.profile) * 1500; },
    camera3d: { position: [1.45, -1.25, 1.05], target: [0.3, -0.05, 0.3] },
    zoom: [0.6, 6],
    controls: [
      { key: "profile", label: "move (0 cubic, 1 quintic, 2 trapezoid, 3 straight line at 0.3 m/s)", min: 0, max: 3, step: 1, value: 2 }
    ],
    readout: function (s) {
      var T = tjT(s.profile), t = s.t * T, A = tjAt(s.profile, t), p = a6Frames(A.q)[6].p;
      var vm = Math.max.apply(null, A.v.map(Math.abs)), am = Math.max.apply(null, A.a.map(Math.abs));
      return TJ_NAMES[s.profile] + ": <b>" + T.toFixed(2) + " s</b> in all &nbsp; t = " + t.toFixed(2) + " s &nbsp; tool (" + p.map(function (x) { return x.toFixed(3); }).join(", ") + ") &nbsp; fastest joint now " + vm.toFixed(2) + " rad/s, hardest acceleration " + am.toFixed(2) + " rad/s²";
    },
    draw2d: function (ctx, w, h, s, th) {
      var T = tjT(s.profile), t = s.t * T, mono = "ui-monospace, Menlo, monospace", lw = w * 0.42;
      // from above: the two boxes, the joint-space arc, the straight line, and the tool so far
      var u = Math.min((lw - 20) / 0.9, (h - 30) / 1.0), ox = 10 + 0.15 * u, oy = 10 + 0.5 * u;
      function X(p) { return ox + p[0] * u; } function Y(p) { return oy - p[1] * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1;
      for (var g = -0.25; g <= 0.75; g += 0.25) { ctx.beginPath(); ctx.moveTo(X([g, -0.5]), Y([g, -0.5])); ctx.lineTo(X([g, 0.5]), Y([g, 0.5])); ctx.stroke(); }
      for (var gy = -0.5; gy <= 0.5; gy += 0.25) { ctx.beginPath(); ctx.moveTo(X([-0.15, gy]), Y([-0.15, gy])); ctx.lineTo(X([0.75, gy]), Y([0.75, gy])); ctx.stroke(); }
      var pa = a6Frames(TJ.qa)[6].p, pb = a6Frames(TJ.qb)[6].p;
      ctx.fillStyle = th.dark ? "#8b6a45" : "#c9a273"; ctx.fillRect(X(pa) - 0.03 * u, Y(pa) - 0.03 * u, 0.06 * u, 0.06 * u);
      ctx.strokeStyle = th.accent; ctx.setLineDash([4, 3]); ctx.strokeRect(X(pb) - 0.035 * u, Y(pb) - 0.035 * u, 0.07 * u, 0.07 * u); ctx.setLineDash([]);
      ctx.strokeStyle = th.dim; ctx.lineWidth = 1.5; ctx.setLineDash([2, 4]); ctx.beginPath();
      for (var k = 0; k <= 50; k++) { var q = TJ.qa.map(function (a, i) { return a + (TJ.qb[i] - a) * k / 50; }), p = a6Frames(q)[6].p; if (k) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }
      ctx.stroke(); ctx.beginPath(); ctx.moveTo(X(pa), Y(pa)); ctx.lineTo(X(pb), Y(pb)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 3; ctx.beginPath();
      for (var m = 0; m <= 60; m++) { var pp = a6Frames(tjAt(s.profile, t * m / 60).q)[6].p; if (m) ctx.lineTo(X(pp), Y(pp)); else ctx.moveTo(X(pp), Y(pp)); }
      ctx.stroke();
      var F = a6Frames(tjAt(s.profile, t).q), pts = [[0, 0, 0]].concat(F.map(function (f) { return f.p; }));
      ctx.strokeStyle = th.ink; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.stroke(); ctx.lineCap = "butt";
      ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("from above; dotted: joint space and the straight line", 10, h - 16);
      // the joints' speeds and accelerations against time, with the limits
      var gx = lw + 46, gw = w - gx - 110, Tmax = 2.7;
      [["speed (rad/s)", "v", TJ_V, 1.6], ["acceleration (rad/s²)", "a", TJ_A, 3.2]].forEach(function (P, r) {
        var top = 10 + r * (h / 2), ph = h / 2 - 34, Y0 = top + ph / 2, sc = ph / 2 / P[3];
        ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, top, gw, ph);
        ctx.beginPath(); ctx.moveTo(gx, Y0); ctx.lineTo(gx + gw, Y0); ctx.stroke();
        ctx.strokeStyle = "#c2412d"; ctx.setLineDash([5, 4]);
        [P[2], -P[2]].forEach(function (L) { ctx.beginPath(); ctx.moveTo(gx, Y0 - L * sc); ctx.lineTo(gx + gw, Y0 - L * sc); ctx.stroke(); }); ctx.setLineDash([]);
        for (var j = 0; j < 6; j++) {
          ctx.strokeStyle = TJ_COL[j]; ctx.lineWidth = 1.8; ctx.beginPath();
          for (var n = 0; n <= 120; n++) { var tt = t * n / 120, val = tjAt(s.profile, tt)[P[1]][j], yy = Y0 - Math.max(-P[3], Math.min(P[3], val)) * sc; if (n) ctx.lineTo(gx + tt / Tmax * gw, yy); else ctx.moveTo(gx + tt / Tmax * gw, yy); }
          ctx.stroke();
        }
        ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(P[0] + "; red: limit ±" + P[2] + "; time to 2.7 s", gx, top + ph + 4);
      });
      ctx.textBaseline = "middle";
      A6_NAMES.slice(0, 6).forEach(function (nm, j) { ctx.fillStyle = TJ_COL[j]; ctx.fillRect(w - 100, 20 + j * 18, 12, 3); ctx.fillStyle = th.ink; ctx.fillText(nm, w - 82, 21 + j * 18); });
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTable(T, th));
      var arm = makeArm6(T, th); scene.add(arm.group); arm.grip(0.07);
      var pa = a6Frames(TJ.qa)[6].p, pb = a6Frames(TJ.qb)[6].p;
      var box = new T.Mesh(new T.BoxGeometry(0.06, 0.06, 0.16), new T.MeshStandardMaterial({ color: 0xc9a273, roughness: 0.8 }));
      box.position.set(pa[0], pa[1], 0.08); box.castShadow = box.receiveShadow = true; scene.add(box);
      var mark = new T.Mesh(new T.RingGeometry(0.045, 0.052, 4, 1), new T.MeshBasicMaterial({ color: new T.Color(th.accent) }));
      mark.rotation.z = Math.PI / 4; mark.position.set(pb[0], pb[1], 0.002); scene.add(mark);
      function line(col, n) { var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); var l = new T.Line(g, new T.LineBasicMaterial({ color: new T.Color(col) })); scene.add(l); return l; }
      var straight = line(th.dark ? "#6b727c" : "#b7b2a6", 2), arc = line(th.dark ? "#6b727c" : "#b7b2a6", 51);
      straight.geometry.attributes.position.setXYZ(0, pa[0], pa[1], pa[2]); straight.geometry.attributes.position.setXYZ(1, pb[0], pb[1], pb[2]);
      for (var k = 0; k <= 50; k++) { var q = TJ.qa.map(function (a, i) { return a + (TJ.qb[i] - a) * k / 50; }), p = a6Frames(q)[6].p; arc.geometry.attributes.position.setXYZ(k, p[0], p[1], p[2]); }
      return { arm: arm, trail: line(th.accent, 61) };
    },
    update3d: function (h, s) {
      var T = tjT(s.profile), t = s.t * T;
      h.arm.set(tjAt(s.profile, t).q);
      var pos = h.trail.geometry.attributes.position;
      for (var m = 0; m <= 60; m++) { var p = a6Frames(tjAt(s.profile, t * m / 60).q)[6].p; pos.setXYZ(m, p[0], p[1], p[2]); }
      pos.needsUpdate = true; h.trail.geometry.computeBoundingSphere();
    }
  };

  // ---- lesson 14.4: holding the arm against gravity ----
  // jcHold is dynamics.hpp's holding_torque, jcInertia its felt_inertia, jcRun hold.cpp's
  // simulation (1 kHz, 6 s), with the controllers of the lesson and its tasks.
  var JC_MASS = [[1, 0.175, 1.2], [2, 0.15, 0.8], [4, 0.10, 0.5]], JC_P1 = [0, 30, 90, 0, 60, 0], JC_P2 = [0, 50, 60, 0, 70, 0];
  var JC_KD = { 150: 21, 300: 30, 450: 37, 600: 42 }, JC_NAMES = ["PD", "PID", "PD + gravity", "PD + gravity + I"];
  function jcAxis(F, i) { var R = F[i].R; return A6_J[i][1] === "z" ? [R[0][2], R[1][2], R[2][2]] : [R[0][1], R[1][1], R[2][1]]; }
  function jcAt(F, m) { var f = F[m[0]]; return [f.p[0] + f.R[0][2] * m[1], f.p[1] + f.R[1][2] * m[1], f.p[2] + f.R[2][2] * m[1]]; }
  function jcHold(q, payload) {
    var F = a6Frames(q), tau = [0, 0, 0, 0, 0, 0];
    function up(c, kg, last) {
      for (var i = 0; i <= last; i++) {
        var z = jcAxis(F, i), o = F[i].p, r = [c[0] - o[0], c[1] - o[1], c[2] - o[2]], w = -9.81 * kg;
        // (r × (0, 0, w)) = (r_y w, −r_x w, 0); z · that
        tau[i] -= z[0] * r[1] * w - z[1] * r[0] * w;
      }
    }
    JC_MASS.forEach(function (m) { up(jcAt(F, m), m[2], m[0]); });
    if (payload > 0) up(F[6].p, payload, 5);
    return tau;
  }
  function jcInertia(q, i) {
    var F = a6Frames(q), z = jcAxis(F, i), o = F[i].p, I = 100 * 100 * 3e-5;
    JC_MASS.forEach(function (m) {
      if (m[0] < i) return;
      var c = jcAt(F, m), r = [c[0] - o[0], c[1] - o[1], c[2] - o[2]], d = r[0] * z[0] + r[1] * z[1] + r[2] * z[2];
      var p = [r[0] - d * z[0], r[1] - d * z[1], r[2] - d * z[2]]; I += m[2] * (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
    });
    return I;
  }
  function jcQ(u) { u = Math.max(0, Math.min(1, u)); return u * u * u * (10 - 15 * u + 6 * u * u); }
  function jcQd(u) { return u <= 0 || u >= 1 ? 0 : 30 * u * u * (1 - u) * (1 - u); }
  function jcRun(mode, load, Kp) {
    var key = [mode, load, Kp].join("|"); if (!jcRun.c) jcRun.c = {}; if (jcRun.c[key]) return jcRun.c[key];
    var d2r = Math.PI / 180, P1 = JC_P1.map(function (x) { return x * d2r; }), P2 = JC_P2.map(function (x) { return x * d2r; });
    var pitch = [1, 2, 4], inertia = pitch.map(function (i) { return jcInertia(P1, i); }), Kd = JC_KD[Kp], Ki = 1500;
    var q = P1.slice(), speed = [0, 0, 0, 0, 0, 0], integ = [0, 0, 0, 0, 0, 0], out = [];
    for (var k = 0; k <= 6000; k++) {
      var t = k * 0.001, payload = t >= 4.0 ? load : 0, u = (t - 1.0) / 1.5, want = [], ws = [];
      for (var i = 0; i < 6; i++) { want.push(P1[i] + (P2[i] - P1[i]) * jcQ(u)); ws.push((P2[i] - P1[i]) * jcQd(u) / 1.5); }
      var g = jcHold(q, payload), model = jcHold(q, 0), sent = [0, 0, 0, 0, 0, 0];
      if (k % 20 === 0) {
        var a = a6Frames(q)[6].p, b = a6Frames(want)[6].p;
        out.push({ t: t, q: q.slice(), want: want, err: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000, tau: null, payload: payload });
      }
      for (var n = 0; n < 3; n++) {
        var j = pitch[n], e = want[j] - q[j], tau = Kp * e + Kd * (ws[j] - speed[j]);
        if (mode === 1 || mode === 3) tau += Ki * integ[j];
        if (mode >= 2) tau += model[j];
        var s = Math.max(-20, Math.min(20, tau));
        if (mode !== 0 && mode !== 2 && s === tau) integ[j] += e * 0.001;
        sent[j] = s;
        var acc = (s - 0.5 * speed[j] - g[j]) / inertia[n]; speed[j] += acc * 0.001; q[j] += speed[j] * 0.001;
      }
      if (k % 20 === 0) out[out.length - 1].tau = [sent[1], sent[2], sent[4]];
    }
    return (jcRun.c[key] = out);
  }
  function jcState(s) { var R = jcRun(s.mode, s.load, s.kp), k = Math.min(R.length - 1, Math.round(s.t * (R.length - 1))); return { R: R, k: k, r: R[k] }; }
  S.jointctl = {
    title: "Holding an arm up: PD, PID and gravity compensation",
    animate: true,
    aspect: 0.5,
    duration: function () { return 9000; },
    camera3d: { position: [0.55, -1.7, 0.85], target: [0.3, 0, 0.45] },
    zoom: [0.6, 6],
    controls: [
      { key: "mode", label: "controller (0 PD, 1 PID, 2 PD + gravity, 3 PD + gravity + I)", min: 0, max: 3, step: 1, value: 0 },
      { key: "load", label: "payload picked up at 4 s", min: 0, max: 3, step: 0.5, value: 0.5, digits: 1, unit: "kg" },
      { key: "kp", label: "stiffness Kp", min: 150, max: 600, step: 150, value: 300, unit: "N m/rad" }
    ],
    readout: function (s) {
      var A = jcState(s), r = A.r;
      return JC_NAMES[s.mode] + ": t = " + r.t.toFixed(2) + " s &nbsp; tool <b>" + r.err.toFixed(2) + " mm</b> from where it should be &nbsp; torques: shoulder " + r.tau[0].toFixed(2) + ", elbow " + r.tau[1].toFixed(2) + ", wrist " + r.tau[2].toFixed(2) + " N m" + (r.tau.some(function (x) { return Math.abs(x) >= 20; }) ? " &nbsp; <span class=\"over\">at the 20 N m limit</span>" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = jcState(s), r = A.r, mono = "ui-monospace, Menlo, monospace", lw = w * 0.42, red = "#c2412d";
      // the arm from the side, the plan dashed, magnified errors shown as they are
      var u = Math.min((lw - 30) / 0.95, (h - 60) / 1.0), ox = 20 + 0.15 * u, oy = h - 40;
      function X(p) { return ox + p[0] * u; } function Y(p) { return oy - p[2] * u; }
      ctx.fillStyle = th.dark ? "#4d535c" : "#d8d0c0"; ctx.fillRect(ox - 0.15 * u, oy, 0.95 * u, 5);
      [[r.want, th.dim, [5, 4], 3], [r.q, th.ink, [], 5]].forEach(function (L) {
        var pts = [[0, 0, 0]].concat(a6Frames(L[0]).map(function (f) { return f.p; }));
        ctx.strokeStyle = L[1]; ctx.lineWidth = L[3]; ctx.setLineDash(L[2]); ctx.lineCap = "round"; ctx.beginPath();
        pts.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = "butt";
      });
      var tp = a6Frames(r.q)[6].p;
      if (r.payload > 0) { var bs = 0.05 + 0.02 * r.payload; ctx.fillStyle = "#c9a273"; ctx.fillRect(X(tp) - bs / 2 * u, Y(tp), bs * u, bs * u); }
      ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("from the side; dashed: where it should be", 10, 8);
      // torque bars, with the 20 N m limit
      var bx = lw + 20, bw = 120;
      ["shoulder", "elbow", "wrist"].forEach(function (nm, i) {
        var y = 20 + i * 34, v = r.tau[i], c = bx + bw / 2;
        ctx.strokeStyle = th.line; ctx.strokeRect(bx, y, bw, 14); ctx.fillStyle = Math.abs(v) >= 20 ? red : th.accent;
        ctx.fillRect(Math.min(c, c + v / 20 * bw / 2), y + 1, Math.abs(v) / 20 * bw / 2, 12);
        ctx.fillStyle = th.ink; ctx.fillText(nm + " " + v.toFixed(1) + " N m", bx, y + 16);
      });
      // the tool's error against time
      var gx = lw + 170, gw = w - gx - 14, gy = 14, gh = h - 46, top = 30;
      function GX(t) { return gx + t / 6 * gw; } function GY(v) { return gy + gh - Math.min(v, top) / top * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      for (var m = 0; m <= top; m += 10) { ctx.beginPath(); ctx.moveTo(gx, GY(m)); ctx.lineTo(gx + gw, GY(m)); ctx.stroke(); ctx.fillText(m + " mm", gx - 4, GY(m)); }
      [[1, "move"], [2.5, ""], [4, "load"]].forEach(function (mk) { ctx.strokeStyle = th.dim; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(GX(mk[0]), gy); ctx.lineTo(GX(mk[0]), gy + gh); ctx.stroke(); ctx.setLineDash([]); ctx.textAlign = "left"; ctx.fillText(mk[1], GX(mk[0]) + 3, gy + 8); });
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.beginPath();
      for (var k = 0; k <= A.k; k++) { var q = A.R[k]; if (k) ctx.lineTo(GX(q.t), GY(q.err)); else ctx.moveTo(GX(q.t), GY(q.err)); }
      ctx.stroke();
      ctx.fillStyle = th.dim; ctx.textAlign = "center"; ctx.fillText("the tool's error, 0 to 6 s (above 30 mm drawn at the top)", gx + gw / 2, gy + gh + 16);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTable(T, th));
      var arm = makeArm6(T, th); scene.add(arm.group); arm.grip(0.06);
      var ghost = makeArm6(T, th); ghost.group.traverse(function (o) { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.18; o.material.depthWrite = false; o.castShadow = false; } }); scene.add(ghost.group); ghost.grip(0.06);
      var box = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0xc9a273, roughness: 0.8 })); box.castShadow = true; arm.tool.add(box);
      return { arm: arm, ghost: ghost, box: box };
    },
    update3d: function (h, s) {
      var r = jcState(s).r, bs = 0.05 + 0.02 * s.load;
      h.arm.set(r.q); h.ghost.set(r.want);
      h.box.visible = r.payload > 0; h.box.scale.set(bs, bs, bs); h.box.position.z = bs / 2 - 0.01;
    }
  };


  // ---- 14.5: not hitting things ----
  // The world, capsules and distances of collide.hpp, the slice and its A* search from plan.cpp
  // (same order, same tie-breaks), and RRT-Connect's trees recorded from the C++ (CS_RRT), since
  // a random search is replayed, not re-run.
  var CS_BOX = [{ name: "table", lo: [-0.30, -0.55, -0.04], hi: [1.00, 0.55, 0] }, { name: "crate", lo: [0.30, -0.20, 0], hi: [0.42, 0.20, 0.30] }];
  var CS_R = [0.07, 0.05, 0.045, 0.04], CS_LINK = ["base column", "upper arm", "forearm", "gripper"];
  var CS_START = [0, 32, 144, 0, 4, 0], CS_GOAL = [0, 70, 44, 0, 66, 0], CS_D = Math.PI / 180;
  var CS_RRT = [
{seed:1,samples:60,nodes:[[0,-1,0.00,32.00,144.00,0.00,4.00,0.00],[1,-1,0.00,70.00,44.00,0.00,66.00,0.00],[1,0,-4.50,73.34,33.95,-6.01,55.02,-2.50],[1,1,-0.95,75.30,22.27,-17.55,52.90,-0.22],[1,2,11.82,75.09,16.03,-27.18,52.36,0.32],[0,0,9.18,35.99,142.16,8.02,-3.43,8.51],[1,0,1.25,65.35,57.41,1.10,56.52,1.16],[1,4,2.51,60.71,70.82,2.19,47.03,2.32],[1,2,-10.51,67.34,14.83,-25.66,55.22,3.56],[1,5,3.19,50.36,69.79,-3.53,39.94,-7.86],[1,7,12.90,47.91,78.91,3.37,42.27,-15.54],[1,7,1.67,46.16,73.63,-13.26,33.44,3.27],[1,1,0.16,75.24,25.35,4.38,47.07,-7.49],[1,6,-21.94,71.74,16.08,-31.46,54.46,-6.91],[1,10,-1.83,70.80,14.46,10.21,44.46,-18.09],[0,0,-13.52,38.85,138.29,-4.59,0.85,1.52],[1,9,-1.82,44.48,88.47,-11.27,25.96,2.87],[0,0,7.18,32.09,137.58,-10.70,11.41,5.77],[1,13,4.15,43.25,86.68,-16.49,17.49,15.37],[1,8,22.44,37.06,76.95,3.10,41.41,-24.60],[0,2,-23.82,41.48,137.99,-17.19,-0.28,-3.18],[1,3,13.41,78.42,11.34,-28.66,39.93,10.47],[1,15,23.70,28.35,67.61,4.82,38.88,-35.62],[1,16,15.58,71.86,-0.56,-32.45,44.73,18.75],[0,4,-33.87,32.86,133.01,-15.57,4.69,-11.44],[1,17,32.38,18.48,67.31,4.93,29.55,-41.57],[1,19,21.93,8.44,70.90,-1.83,27.77,-46.42],[1,20,12.45,-1.97,66.48,0.67,36.07,-44.77],[1,18,7.72,65.93,-7.99,-37.27,37.07,26.59],[1,20,25.76,-0.67,66.87,2.29,16.77,-53.02],[0,5,-45.94,23.97,133.79,-19.00,5.95,-18.97],[1,21,4.71,-8.82,56.86,-7.45,37.60,-50.03],[0,6,-50.19,29.97,125.72,-20.83,13.83,-29.51],[1,18,24.88,70.59,-7.60,-35.72,40.53,7.38],[1,22,-3.56,63.98,-15.95,-45.12,34.42,32.27],[1,23,36.50,-7.79,63.58,-7.09,13.29,-48.72],[1,24,-0.98,-14.15,44.30,-0.92,32.98,-53.62],[0,7,-42.57,23.14,113.13,-17.75,16.79,-33.24],[0,8,-34.96,16.31,100.53,-14.67,19.75,-36.97],[0,9,-27.35,9.49,87.93,-11.59,22.72,-40.70],[0,10,-19.73,2.66,75.33,-8.50,25.68,-44.43],[0,11,-12.12,-4.17,62.74,-5.42,28.65,-48.16],[0,12,-4.50,-10.99,50.14,-2.34,31.61,-51.89],[0,13,-0.98,-14.15,44.30,-0.92,32.98,-53.62]],raw:[[0.000,32.000,144.000,0.000,4.000,0.000],[-13.518,38.846,138.293,-4.587,0.852,1.525],[-23.824,41.480,137.990,-17.189,-0.277,-3.179],[-33.867,32.861,133.011,-15.566,4.691,-11.437],[-45.939,23.973,133.786,-18.999,5.951,-18.971],[-50.185,29.966,125.724,-20.828,13.827,-29.512],[-42.572,23.140,113.126,-17.748,16.790,-33.242],[-34.959,16.314,100.529,-14.667,19.754,-36.972],[-27.345,9.487,87.931,-11.586,22.718,-40.701],[-19.732,2.661,75.333,-8.505,25.682,-44.431],[-12.118,-4.166,62.736,-5.424,28.646,-48.160],[-4.505,-10.992,50.138,-2.343,31.610,-51.890],[-0.979,-14.153,44.305,-0.916,32.982,-53.617],[4.706,-8.817,56.864,-7.452,37.603,-50.031],[12.448,-1.966,66.481,0.674,36.069,-44.767],[21.927,8.437,70.895,-1.833,27.770,-46.416],[32.383,18.479,67.309,4.931,29.553,-41.570],[23.698,28.349,67.609,4.815,38.883,-35.615],[22.439,37.064,76.947,3.104,41.411,-24.597],[12.902,47.914,78.910,3.368,42.270,-15.536],[3.188,50.357,69.789,-3.532,39.942,-7.861],[2.507,60.708,70.818,2.192,47.032,2.325],[1.254,65.354,57.409,1.096,56.516,1.162],[0.000,70.000,44.000,0.000,66.000,0.000]],path:[[0.000,32.000,144.000,0.000,4.000,0.000],[-50.185,29.966,125.724,-20.828,13.827,-29.512],[-12.118,-4.166,62.736,-5.424,28.646,-48.160],[0.000,70.000,44.000,0.000,66.000,0.000]],rawLen:6.74,len:4.36},
{seed:2,samples:286,nodes:[[0,-1,0.00,32.00,144.00,0.00,4.00,0.00],[1,-1,0.00,70.00,44.00,0.00,66.00,0.00],[1,0,-1.86,63.76,38.24,-5.17,56.95,-10.55],[1,0,-8.24,66.03,43.20,11.25,59.86,6.85],[1,1,7.41,52.34,44.62,-3.21,51.48,-12.69],[1,3,-1.60,46.34,40.78,-10.60,42.87,-18.60],[1,4,-11.64,47.70,31.30,-7.80,36.87,-26.28],[1,2,-7.86,66.70,36.78,18.06,46.45,12.07],[1,3,14.11,55.88,55.06,-2.50,45.81,-22.50],[1,1,-6.93,66.08,25.52,-15.08,59.05,-10.78],[0,0,1.19,23.55,143.23,9.94,4.65,11.08],[1,7,12.08,50.80,68.91,-0.55,39.34,-17.22],[1,9,10.05,45.72,82.77,1.41,32.87,-11.95],[1,6,-20.11,70.43,29.77,26.43,49.89,11.46],[1,11,-29.87,72.18,38.87,35.93,54.74,10.67],[1,5,-22.49,54.46,21.24,-9.66,33.52,-30.32],[1,12,-28.79,64.73,34.74,46.31,44.10,11.61],[1,5,-5.75,37.07,26.98,-2.33,27.04,-27.92],[1,14,-39.96,56.50,35.91,42.50,38.11,18.76],[1,10,10.87,44.12,89.39,-4.77,18.78,-15.38],[1,8,-2.27,66.60,16.97,-21.00,52.97,0.56],[0,0,9.75,28.04,138.61,2.62,9.26,-11.01],[1,18,-0.81,58.18,8.33,-27.49,57.04,10.00],[1,14,-17.58,67.26,30.85,53.99,41.83,20.79],[1,13,-36.60,58.76,22.23,-6.10,27.70,-35.81],[1,21,-41.69,53.85,12.12,3.05,21.74,-40.72],[1,16,-44.84,52.61,24.34,48.88,31.49,24.92],[1,7,14.41,59.45,60.32,-10.52,53.56,-33.93],[1,23,-50.60,42.77,31.45,54.25,23.35,29.38],[1,22,-51.62,55.64,4.26,4.11,24.05,-51.92],[1,26,-46.05,58.55,-5.14,11.19,15.35,-58.39],[1,26,-55.00,44.49,11.45,-1.34,21.38,-60.34],[1,19,9.88,53.10,6.68,-28.82,48.25,18.57],[1,27,-41.73,50.60,-15.55,16.61,7.80,-62.71],[1,15,1.26,26.24,25.15,6.14,32.83,-32.44],[1,31,10.11,18.19,21.41,16.86,36.57,-35.52],[1,28,-64.04,47.38,21.70,-0.08,11.46,-59.68],[1,25,-48.79,41.05,45.30,53.05,22.41,39.12],[1,30,-37.64,56.29,-21.97,23.96,-4.03,-59.34],[1,2,1.07,66.28,51.28,17.44,65.62,15.33],[1,28,-54.79,33.73,4.27,-11.18,26.23,-63.12],[1,17,17.82,33.17,90.18,-8.84,12.09,-7.30],[1,25,-58.22,46.92,26.77,64.07,15.05,35.14],[0,1,9.37,28.90,138.29,2.43,7.62,21.58],[1,32,16.62,7.95,15.66,12.67,28.47,-29.86],[1,37,-48.26,24.20,1.85,-21.20,29.97,-69.57],[1,29,6.29,54.16,-7.96,-33.59,47.87,25.22],[1,42,13.23,48.71,-16.83,-40.01,50.67,15.74],[1,35,-40.50,56.29,-28.80,36.38,-12.82,-62.37],[1,33,-72.65,51.56,26.56,-5.80,-0.63,-58.49],[1,38,28.09,24.59,87.07,-7.78,10.87,2.90],[1,19,-0.06,61.13,11.56,-41.86,60.08,2.24],[0,2,0.95,27.20,139.63,1.03,23.10,-15.72],[0,3,18.78,17.84,138.06,-3.72,13.74,24.63],[1,41,-41.63,14.57,-7.10,-26.58,29.94,-76.62],[1,40,26.75,0.27,14.83,19.64,24.45,-38.13],[1,43,10.90,39.70,-25.44,-45.72,53.59,25.41],[1,45,-76.32,47.48,39.41,-8.54,-4.29,-67.40],[1,46,35.49,21.28,89.54,-18.86,6.36,11.88],[1,39,-56.70,41.93,19.90,72.46,23.55,44.00],[1,51,-77.26,33.16,48.60,-7.29,-2.53,-66.90],[1,44,-48.26,56.92,-41.41,30.24,-17.21,-58.05],[1,50,9.39,43.63,-38.46,-53.80,59.97,26.92],[1,56,2.40,42.94,-39.72,-57.92,48.74,36.99],[1,20,-10.54,67.11,21.63,56.25,47.04,32.13],[1,54,-75.79,33.42,55.23,-17.91,4.57,-76.17],[1,17,9.68,41.05,93.07,7.65,9.43,-20.79],[1,48,-43.44,12.29,-13.16,-37.16,34.25,-87.57],[1,52,36.24,13.62,87.05,-29.33,-2.82,17.90],[1,57,-5.32,34.54,-46.37,-61.08,41.85,44.96],[1,63,-13.48,22.29,-46.86,-55.86,48.17,48.32],[1,64,-25.20,14.72,-49.35,-48.58,50.82,54.19],[1,61,-47.73,15.59,-20.50,-47.59,24.25,-89.39],[1,55,-49.42,44.83,-50.03,32.71,-10.67,-63.03],[1,24,13.13,63.99,63.42,-21.33,56.17,-45.76],[1,59,-85.17,37.17,59.54,-11.05,-2.65,-84.87],[1,49,35.88,-8.19,10.87,21.46,29.02,-48.17],[1,62,46.95,7.56,81.32,-31.52,-12.71,20.83],[1,29,25.27,60.06,7.97,-27.18,49.24,20.81],[0,4,-7.42,34.81,138.98,-7.93,24.09,-24.99],[1,34,-43.84,31.57,52.55,61.79,21.73,46.32],[1,70,42.78,-11.28,3.51,19.46,31.06,-61.43],[1,66,-41.11,7.14,-25.22,-57.13,26.72,-97.20],[1,71,57.16,7.42,79.36,-42.04,-8.87,28.69],[1,74,56.04,-6.83,1.32,23.60,37.78,-55.71],[1,65,-19.93,5.02,-44.63,-52.22,58.43,63.14],[0,6,-4.40,25.50,138.14,-21.91,23.53,-26.79],[1,59,-78.03,38.41,61.63,-28.22,12.82,-83.28],[1,75,-49.76,4.26,-18.79,-65.99,28.07,-106.72],[1,74,44.84,-13.65,9.18,29.50,21.62,-69.40],[1,65,-27.11,11.26,-61.88,-41.25,49.12,62.33],[1,53,-60.73,34.60,12.47,79.00,28.91,53.93],[0,2,23.37,29.19,139.11,12.20,6.24,-13.70],[1,63,5.35,35.20,-52.15,-71.85,43.67,50.31],[1,82,-13.38,7.43,-68.61,-35.51,52.56,63.85],[1,81,47.79,-24.45,6.34,21.32,12.02,-71.13],[1,54,-83.63,22.83,52.65,-4.31,-10.05,-58.76],[1,76,63.13,1.55,84.12,-52.02,-8.86,18.54],[1,78,-24.08,-5.58,-47.64,-60.89,63.10,70.88],[1,89,-22.83,-9.72,-55.04,-64.40,53.37,81.61],[1,67,-56.62,38.14,-45.25,45.01,-6.03,-64.87],[1,84,16.87,37.09,-52.79,-80.23,34.53,48.11],[1,90,-26.77,-20.15,-54.23,-54.87,49.72,89.77],[1,62,25.44,4.50,94.03,-28.00,-9.52,17.88],[1,91,-64.65,38.26,-56.74,49.97,1.21,-60.19],[1,81,56.22,-9.67,20.92,32.36,21.46,-71.37],[1,88,71.77,-0.98,85.08,-59.48,2.59,23.73],[1,39,-55.73,41.21,26.57,74.77,3.32,33.04],[1,66,-50.22,16.45,-21.09,-51.15,9.00,-82.84],[1,73,-45.86,21.57,61.02,67.25,24.31,55.44],[1,90,-31.32,-4.23,-44.70,-69.46,50.61,88.90],[1,58,-2.38,64.80,12.02,61.64,38.41,37.39],[1,80,-55.13,-4.61,-13.24,-75.22,23.85,-99.37],[1,93,-23.83,-29.11,-65.20,-63.48,46.90,87.69],[1,98,-57.38,47.80,16.89,84.14,-4.59,35.33],[1,84,1.41,37.66,-64.02,-73.55,39.77,61.04],[1,96,56.77,2.47,14.47,41.46,19.88,-75.93],[0,6,-14.96,32.25,135.03,-4.06,14.87,-35.78],[1,103,-51.32,-14.14,-17.40,-83.15,13.86,-102.54],[1,102,3.65,71.96,0.00,64.22,32.00,41.35],[1,100,-50.25,28.52,68.21,78.98,21.71,61.06],[1,47,-0.91,65.22,21.66,-54.60,63.65,1.31],[1,79,-83.88,31.49,71.27,-35.51,14.93,-75.36],[1,91,-52.61,29.84,-49.23,47.10,-3.01,-78.33],[1,108,-58.95,-12.28,-6.36,-92.76,9.44,-102.63],[1,104,-33.01,-36.43,-71.76,-60.82,37.44,91.93],[1,94,22.92,2.53,96.45,-24.47,-19.20,31.04],[0,9,-25.92,40.52,132.96,4.26,17.33,-30.55],[1,96,60.82,-16.81,29.25,41.32,14.18,-75.92],[1,92,27.54,25.37,-56.58,-84.51,37.64,46.75],[1,114,-49.56,-9.78,2.17,-98.83,17.47,-107.80],[1,87,-90.84,31.53,56.57,3.35,-18.92,-54.88],[1,75,-28.46,10.06,-30.63,-60.22,19.45,-103.13],[1,107,67.39,6.00,10.47,45.62,30.83,-80.07],[1,122,76.47,9.92,8.12,32.48,27.34,-82.78],[1,88,70.87,1.92,76.87,-58.86,-15.75,9.13],[1,121,-16.15,7.27,-39.16,-64.47,26.02,-104.57],[1,104,-22.10,-37.03,-68.48,-74.04,54.20,80.33],[1,83,-58.50,28.34,13.81,89.85,38.71,47.95],[1,123,81.87,18.20,21.76,34.98,25.39,-84.14],[1,109,12.70,60.74,-6.82,70.40,30.49,40.52],[1,85,-15.37,5.91,-59.70,-29.73,50.90,77.02],[1,87,-90.13,12.65,54.08,-12.54,-16.56,-52.65],[1,85,-17.08,3.64,-68.05,-31.92,62.45,51.34],[1,121,-23.69,14.78,-29.86,-68.43,5.95,-102.58],[1,118,32.12,21.40,-53.56,-85.08,25.96,57.36],[0,10,-38.51,37.44,133.04,5.75,28.52,-30.75],[1,113,-50.68,16.88,-55.48,55.16,-4.14,-74.03],[1,100,-36.98,11.90,57.89,74.08,28.72,62.31],[1,116,14.10,6.04,98.79,-29.32,-8.06,38.28],[1,110,-52.85,32.60,68.01,69.46,14.27,72.29],[1,134,28.13,25.26,-46.08,-90.54,14.45,64.17],[1,61,-54.82,7.87,-10.02,-31.07,42.06,-93.78],[0,11,-40.21,34.35,118.10,1.90,29.93,-37.33],[1,131,-102.09,4.31,52.47,-17.41,-20.51,-46.24],[0,12,-49.91,29.65,107.82,-1.12,22.03,-38.73],[0,13,-59.60,24.94,97.54,-4.15,14.12,-40.12],[0,14,-69.29,20.23,87.25,-7.17,6.22,-41.52],[0,15,-78.99,15.52,76.97,-10.20,-1.68,-42.92],[0,16,-88.68,10.82,66.69,-13.22,-9.58,-44.31],[0,17,-98.38,6.11,56.40,-16.25,-17.49,-45.71],[0,18,-102.09,4.31,52.47,-17.41,-20.51,-46.24]],raw:[[0.000,32.000,144.000,0.000,4.000,0.000],[9.749,28.042,138.609,2.616,9.259,-11.008],[0.946,27.201,139.626,1.026,23.098,-15.718],[-7.418,34.810,138.984,-7.929,24.095,-24.991],[-14.961,32.247,135.031,-4.061,14.872,-35.777],[-25.921,40.524,132.961,4.258,17.325,-30.550],[-38.508,37.440,133.036,5.745,28.517,-30.750],[-40.211,34.354,118.104,1.903,29.930,-37.330],[-49.906,29.646,107.820,-1.123,22.027,-38.726],[-59.600,24.939,97.536,-4.148,14.125,-40.123],[-69.294,20.231,87.253,-7.173,6.222,-41.519],[-78.989,15.523,76.969,-10.199,-1.681,-42.916],[-88.683,10.816,66.686,-13.224,-9.584,-44.312],[-98.378,6.108,56.402,-16.249,-17.487,-45.709],[-102.086,4.307,52.468,-17.407,-20.510,-46.243],[-90.131,12.647,54.085,-12.539,-16.558,-52.648],[-83.627,22.825,52.649,-4.307,-10.047,-58.759],[-77.259,33.161,48.598,-7.286,-2.529,-66.899],[-76.324,47.484,39.407,-8.543,-4.291,-67.397],[-72.647,51.562,26.558,-5.802,-0.628,-58.494],[-64.036,47.382,21.700,-0.079,11.459,-59.675],[-55.001,44.487,11.455,-1.339,21.381,-60.341],[-51.618,55.642,4.258,4.107,24.049,-51.916],[-41.689,53.852,12.125,3.048,21.740,-40.720],[-36.605,58.756,22.234,-6.103,27.696,-35.806],[-22.491,54.459,21.243,-9.664,33.524,-30.316],[-11.638,47.702,31.296,-7.796,36.871,-26.281],[-1.596,46.344,40.778,-10.601,42.872,-18.602],[7.412,52.336,44.619,-3.214,51.480,-12.688],[-1.864,63.755,38.244,-5.173,56.953,-10.547],[0.000,70.000,44.000,0.000,66.000,0.000]],path:[[0.000,32.000,144.000,0.000,4.000,0.000],[-38.508,37.440,133.036,5.745,28.517,-30.750],[-98.378,6.108,56.402,-16.249,-17.487,-45.709],[0.000,70.000,44.000,0.000,66.000,0.000]],rawLen:8.81,len:5.66},
{seed:3,samples:177,nodes:[[0,-1,0.00,32.00,144.00,0.00,4.00,0.00],[1,-1,0.00,70.00,44.00,0.00,66.00,0.00],[1,0,0.32,65.39,50.38,-1.85,68.51,-14.96],[1,0,-1.46,68.31,30.54,-8.77,60.45,-1.23],[1,2,0.59,70.27,19.55,-2.49,57.51,9.66],[1,3,6.67,65.64,16.05,-9.41,44.43,7.23],[1,1,-7.06,67.64,43.85,4.07,71.33,-27.22],[1,4,15.64,58.37,11.79,-10.72,32.92,4.13],[1,6,5.46,48.80,8.08,-7.73,29.15,12.08],[1,7,14.59,48.04,9.46,2.71,22.83,19.87],[1,8,6.88,37.89,9.11,10.23,14.73,23.16],[1,5,2.48,59.48,45.26,14.64,68.61,-31.30],[1,6,16.64,60.55,4.78,-8.74,27.88,-10.40],[1,10,-4.11,47.27,46.11,13.20,66.34,-41.05],[1,11,6.15,63.21,-3.73,-13.03,21.46,-17.20],[1,7,6.38,38.62,0.73,-17.34,34.88,15.52],[1,12,-11.59,40.85,54.16,22.59,67.82,-34.49],[1,8,20.75,49.60,12.93,14.56,29.70,27.32],[1,13,-3.87,64.63,-11.86,-20.13,24.46,-25.43],[0,0,8.06,38.49,143.80,7.53,10.67,-9.34],[1,15,-8.58,40.49,67.92,20.28,59.05,-30.63],[1,18,-5.56,40.12,81.67,17.97,50.28,-26.77],[1,17,-1.94,57.19,-23.35,-17.96,21.66,-34.99],[1,20,-3.58,50.20,-30.95,-12.69,9.36,-37.69],[0,0,-9.64,31.62,142.25,-8.58,5.97,-11.04],[1,21,-13.77,56.24,-30.50,-18.42,-0.81,-41.99],[1,14,5.26,42.06,-4.89,-25.80,35.02,28.90],[1,21,-12.38,41.86,-36.59,-4.59,15.41,-41.51],[0,0,0.89,34.96,141.24,10.93,-1.37,11.41],[1,14,-1.98,27.14,6.13,-16.64,40.59,21.14],[1,19,-10.67,42.93,80.94,25.78,39.96,-36.43],[1,9,1.97,25.79,14.39,6.45,5.67,22.33],[1,19,-17.36,35.82,85.07,23.36,52.54,-17.19],[0,1,16.23,38.01,133.95,16.21,6.30,-15.41],[1,12,-12.55,50.22,51.36,5.14,70.88,-51.17],[1,23,11.96,42.39,2.33,-34.19,26.79,36.67],[1,22,-21.94,50.99,-36.43,-30.51,-3.43,-38.39],[1,26,-8.48,35.94,81.09,20.21,29.75,-46.74],[1,10,16.32,58.86,46.63,10.47,69.82,-40.40],[1,31,-29.13,53.72,-29.73,-28.36,-16.21,-33.53],[1,34,-38.06,55.18,-27.92,-15.65,-23.07,-34.80],[1,35,-46.69,45.07,-24.70,-16.58,-29.49,-42.94],[1,13,9.83,71.80,2.88,-22.52,12.84,-17.08],[1,31,-12.55,48.78,-41.57,-37.90,-8.22,-48.32],[1,36,-57.09,50.68,-23.48,-22.04,-34.23,-53.05],[1,22,-5.36,56.13,-30.73,-12.36,-12.18,-49.66],[1,23,-6.74,44.68,-12.00,-19.18,38.77,34.92],[1,41,-13.99,40.81,-21.84,-28.58,39.78,41.38],[1,38,-14.17,45.80,-52.72,-48.08,-13.70,-43.22],[1,30,23.42,42.63,12.67,-41.15,24.47,34.84],[1,16,28.72,42.52,4.13,22.68,33.59,22.49],[0,2,-20.28,35.55,139.91,-0.61,8.61,-20.57],[1,9,3.24,39.88,15.21,24.91,11.24,26.81],[1,44,29.87,32.85,19.91,-48.10,18.73,39.79],[0,5,-25.60,39.04,138.36,-14.02,4.82,-28.22],[1,46,-9.56,40.04,19.31,34.39,8.60,31.05],[1,24,-14.12,48.27,-39.52,5.92,24.40,-48.68],[1,48,-14.75,35.93,26.65,43.14,14.00,40.64],[1,45,34.95,40.43,-6.41,34.26,30.96,21.96],[1,47,26.36,17.65,23.39,-51.22,24.19,40.49],[1,32,-0.88,31.81,73.22,31.43,25.50,-50.59],[1,36,-38.49,45.45,-13.21,-16.65,-39.16,-41.34],[1,39,-69.85,48.41,-30.72,-23.07,-38.07,-60.75],[1,50,-13.59,44.29,36.98,53.02,9.54,41.15],[1,32,-17.81,30.83,87.82,28.89,34.44,-53.04],[0,6,-31.36,29.52,130.63,-21.79,11.76,-26.39],[1,32,-13.77,34.46,92.55,10.49,25.59,-42.04],[1,42,-28.08,36.51,-25.61,-20.92,41.61,39.92],[1,45,35.82,31.00,5.70,20.76,43.78,20.98],[1,52,25.51,18.33,18.44,-62.32,33.73,33.05],[1,43,-24.62,37.88,-56.31,-56.51,-7.51,-44.44],[1,59,-39.13,38.97,-26.14,-18.19,47.79,50.94],[1,51,46.94,45.29,-8.22,44.95,30.70,18.77],[1,62,-25.59,27.62,-63.92,-57.43,-3.49,-55.13],[1,51,38.99,33.17,-13.40,30.98,20.86,30.01],[1,65,-14.76,22.42,-69.37,-64.27,2.89,-60.95],[1,53,-3.34,39.14,72.21,35.91,19.95,-64.14],[1,63,-49.22,32.17,-27.60,-14.26,42.85,61.21],[1,68,-3.13,33.76,62.71,38.97,23.17,-76.64],[1,56,-13.79,53.72,47.78,47.89,3.43,46.28],[0,4,21.84,40.14,135.19,9.40,14.59,-27.37],[1,67,-10.06,20.11,-67.74,-73.30,6.85,-73.92],[1,66,33.22,34.14,-25.33,34.88,13.31,36.85],[1,69,-54.44,37.57,-36.44,-25.30,44.02,67.32],[1,58,-24.35,24.54,88.81,2.35,25.55,-44.29],[1,61,28.34,8.73,12.14,-73.13,27.76,34.73],[0,3,-3.12,32.41,141.45,9.82,1.93,27.56],[1,74,-61.61,39.05,-26.25,-34.53,51.23,66.33],[1,53,9.95,27.25,79.04,41.04,28.66,-45.99],[1,70,-15.07,24.54,64.79,44.52,21.02,-81.97],[1,72,-20.26,10.46,-70.22,-72.53,13.40,-80.88],[0,6,-32.82,43.02,133.88,-8.12,10.57,-40.03],[1,77,-70.38,46.40,-25.49,-38.34,53.20,78.40],[1,49,-7.57,49.98,-44.79,18.71,30.96,-52.59],[1,54,-40.77,54.50,-6.09,-12.80,-47.72,-33.00],[1,75,-27.80,13.09,89.91,9.15,15.67,-41.58],[1,79,-16.24,31.82,69.19,56.62,29.68,-81.55],[1,78,9.91,13.63,68.86,42.30,29.80,-44.11],[1,71,-10.69,48.26,57.78,58.45,4.46,52.88],[1,72,-4.21,24.51,-75.46,-80.56,16.76,-68.31],[0,10,-45.46,42.97,126.13,-9.35,18.81,-42.57],[1,85,-28.57,38.57,61.71,59.30,32.09,-86.94],[0,11,-42.73,42.26,115.72,1.75,20.95,-49.74],[1,74,-60.51,32.40,-44.15,-22.90,34.72,76.28],[1,87,-2.45,49.26,61.64,50.58,-6.79,57.67],[0,12,-39.32,35.32,101.27,-2.49,19.67,-52.45],[1,75,-34.68,31.98,97.41,-0.99,21.49,-49.92],[1,92,-39.32,35.32,101.27,-2.49,19.67,-52.45]],raw:[[0.000,32.000,144.000,0.000,4.000,0.000],[-9.641,31.622,142.252,-8.578,5.971,-11.038],[-20.280,35.553,139.909,-0.614,8.613,-20.573],[-25.597,39.041,138.357,-14.022,4.821,-28.219],[-32.823,43.016,133.879,-8.115,10.571,-40.027],[-45.456,42.970,126.129,-9.348,18.806,-42.565],[-42.727,42.259,115.718,1.747,20.953,-49.736],[-39.318,35.315,101.274,-2.494,19.674,-52.446],[-34.680,31.977,97.413,-0.992,21.494,-49.920],[-24.345,24.539,88.810,2.353,25.549,-44.290],[-13.772,34.456,92.552,10.492,25.586,-42.035],[-8.477,35.942,81.091,20.207,29.747,-46.744],[-10.674,42.929,80.940,25.785,39.963,-36.433],[-5.563,40.124,81.668,17.967,50.284,-26.774],[-8.578,40.486,67.916,20.277,59.051,-30.634],[-11.593,40.848,54.163,22.588,67.818,-34.494],[-4.106,47.270,46.113,13.198,66.336,-41.051],[2.479,59.476,45.260,14.641,68.611,-31.299],[-7.060,67.644,43.846,4.072,71.330,-27.217],[0.318,65.393,50.379,-1.847,68.513,-14.957],[0.000,70.000,44.000,0.000,66.000,0.000]],path:[[0.000,32.000,144.000,0.000,4.000,0.000],[-25.597,39.041,138.357,-14.022,4.821,-28.219],[-32.823,43.016,133.879,-8.115,10.571,-40.027],[-42.727,42.259,115.718,1.747,20.953,-49.736],[-39.318,35.315,101.274,-2.494,19.674,-52.446],[-24.345,24.539,88.810,2.353,25.549,-44.290],[0.000,70.000,44.000,0.000,66.000,0.000]],rawLen:5.83,len:3.82}];
  function csRad(qd) { return qd.map(function (x) { return x * CS_D; }); }
  function csCaps(q) { var F = a6Frames(q); return [[[0, 0, 0], F[1].p], [F[1].p, F[2].p], [F[2].p, F[4].p], [F[4].p, F[6].p]]; }
  function csAt(a, b, t) { return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]; }
  function csPointBox(p, B) {
    var s = 0;
    for (var i = 0; i < 3; i++) { var c = Math.min(Math.max(p[i], B.lo[i]), B.hi[i]); s += (p[i] - c) * (p[i] - c); }
    return Math.sqrt(s);
  }
  function csSegBox(a, b, B) {
    var lo = 0, hi = 1;
    for (var k = 0; k < 60; k++) {
      var t1 = lo + (hi - lo) / 3, t2 = hi - (hi - lo) / 3;
      if (csPointBox(csAt(a, b, t1), B) < csPointBox(csAt(a, b, t2), B)) hi = t2; else lo = t1;
    }
    return csPointBox(csAt(a, b, (lo + hi) / 2), B);
  }
  function csSegSeg(p1, q1, p2, q2) {
    function sub(u, v) { return [u[0] - v[0], u[1] - v[1], u[2] - v[2]]; } function dot(u, v) { return u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; }
    var d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2);
    var a = dot(d1, d1), e = dot(d2, d2), b = dot(d1, d2), c = dot(d1, r), f = dot(d2, r), den = a * e - b * b;
    var s = den > 1e-12 ? Math.min(Math.max((b * f - c * e) / den, 0), 1) : 0, t = (b * s + f) / e;
    if (t < 0) { t = 0; s = Math.min(Math.max(-c / a, 0), 1); } else if (t > 1) { t = 1; s = Math.min(Math.max((b - c) / a, 0), 1); }
    var x = sub(csAt(p1, q1, s), csAt(p2, q2, t)); return Math.sqrt(dot(x, x));
  }
  function csClear(q) {
    var C = csCaps(q), best = { d: 1e9, what: "" };
    function see(d, w) { if (d < best.d) best = { d: d, what: w }; }
    for (var i = 1; i < 4; i++) CS_BOX.forEach(function (B) { see(csSegBox(C[i][0], C[i][1], B) - CS_R[i], CS_LINK[i] + " and " + B.name); });
    [[0, 2], [0, 3], [1, 3]].forEach(function (p) { see(csSegSeg(C[p[0]][0], C[p[0]][1], C[p[1]][0], C[p[1]][1]) - CS_R[p[0]] - CS_R[p[1]], CS_LINK[p[0]] + " and " + CS_LINK[p[1]]); });
    return best;
  }
  // The slice: shoulder -120..120 and elbow -150..150 every 2 degrees, the wrist at 180 - both.
  // 0 free, 1 beyond a limit, 2 within 5 mm of something. Then A* on it, as plan.cpp does.
  var CS_NS = 121, CS_NE = 151;
  function csPose(s, e) { var S = -120 + 2 * s, E = -150 + 2 * e; return [0, S, E, 0, 180 - S - E, 0]; }
  function csSlice() {
    if (csSlice.c) return csSlice.c;
    var NS = CS_NS, NE = CS_NE, cell = new Uint8Array(NS * NE), counts = [0, 0, 0];
    for (var s = 0; s < NS; s++) for (var e = 0; e < NE; e++) {
      var qd = csPose(s, e), q = csRad(qd), out = false;
      for (var i = 0; i < 6; i++) if (q[i] < -A6_LIM[i] * CS_D || q[i] > A6_LIM[i] * CS_D) out = true;
      var v = out ? 1 : (csClear(q).d < 0.005 ? 2 : 0); cell[s * NE + e] = v; counts[v]++;
    }
    var s0 = (32 + 120) / 2, e0 = (144 + 150) / 2, s1 = (70 + 120) / 2, e1 = (44 + 150) / 2, goal = s1 * NE + e1;
    function hh(s, e) { return 2 * Math.sqrt((s - s1) * (s - s1) + (e - e1) * (e - e1)); }
    var cost = new Float64Array(NS * NE).fill(1e18), came = new Int32Array(NS * NE).fill(-1), done = new Uint8Array(NS * NE), order = [];
    var heap = [], added = 0;
    function less(x, y) { return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]); }
    function push(x) { heap.push(x); var i = heap.length - 1; while (i > 0) { var p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; var t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; } }
    function pop() {
      var top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; var i = 0; for (;;) { var l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && less(heap[l], heap[m])) m = l; if (r < heap.length && less(heap[r], heap[m])) m = r; if (m === i) break; var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m; } }
      return top;
    }
    cost[s0 * NE + e0] = 0; push([hh(s0, e0), added++, s0 * NE + e0]);
    while (heap.length) {
      var c = pop()[2]; if (done[c]) continue; done[c] = 1; order.push(c); if (c === goal) break;
      var cs = Math.floor(c / NE), ce = c % NE;
      for (var ds = -1; ds <= 1; ds++) for (var de = -1; de <= 1; de++) {
        var ns = cs + ds, ne = ce + de, n = ns * NE + ne;
        if ((ds === 0 && de === 0) || ns < 0 || ns >= NS || ne < 0 || ne >= NE || cell[n] || done[n]) continue;
        var g = cost[c] + 2 * Math.sqrt(ds * ds + de * de);
        if (g < cost[n]) { cost[n] = g; came[n] = c; push([g + hh(ns, ne), added++, n]); }
      }
    }
    var path = []; for (var k = goal; k >= 0; k = came[k]) path.unshift(csPose(Math.floor(k / NE), k % NE));
    return (csSlice.c = { cell: cell, counts: counts, order: order, path: path });
  }
  function csLen(P) { var L = 0; for (var k = 1; k < P.length; k++) { var s = 0; for (var i = 0; i < 6; i++) s += Math.pow((P[k][i] - P[k - 1][i]) * CS_D, 2); L += Math.sqrt(s); } return L; }
  // The plan for the chosen planner: its path (degrees), and for RRT its trees' nodes in the order
  // they grew, each with its parent's angles. Also the tool's position at 201 points along the path.
  function csPlan(mode, cut) {
    var key = mode + "|" + cut; if (!csPlan.c) csPlan.c = {}; if (csPlan.c[key]) return csPlan.c[key];
    var P, nodes = [], grown;
    if (mode === 0) { var S = csSlice(); P = S.path; grown = S.order.length; }
    else {
      var R = CS_RRT[mode - 1], trees = [[], []]; P = cut ? R.path : R.raw;
      R.nodes.forEach(function (n) { var q = n.slice(2), t = trees[n[0]]; nodes.push({ tree: n[0], q: q, from: n[1] >= 0 ? t[n[1]] : null }); t.push(q); });
      grown = nodes.length;
    }
    var cum = [0]; for (var k = 1; k < P.length; k++) cum.push(cum[k - 1] + csLen([P[k - 1], P[k]]));
    function at(u) {
      var L = u * cum[cum.length - 1], k = 1; while (k < P.length - 1 && cum[k] < L) k++;
      var f = cum[k] > cum[k - 1] ? (L - cum[k - 1]) / (cum[k] - cum[k - 1]) : 1; f = Math.min(1, Math.max(0, f));
      return P[k - 1].map(function (x, i) { return x + f * (P[k][i] - x); });
    }
    var tips = []; for (var j = 0; j <= 200; j++) tips.push(a6Frames(csRad(at(j / 200)))[6].p);
    return (csPlan.c[key] = { P: P, len: cum[cum.length - 1], at: at, tips: tips, nodes: nodes, grown: grown });
  }
  function csState(s) {
    var p = csPlan(s.mode, s.cut), grow = Math.min(1, s.t / 0.45), move = Math.min(1, Math.max(0, (s.t - 0.5) / 0.5));
    var qd = s.t < 0.5 ? CS_START.slice() : p.at(move);
    return { p: p, grow: grow, move: move, n: Math.floor(grow * p.grown + 1e-9), qd: qd, q: csRad(qd) };
  }
  var CS_NAMES = ["A* on the slice", "RRT-Connect, seed 1", "RRT-Connect, seed 2", "RRT-Connect, seed 3"];
  S.cspace = {
    title: "Reaching over a crate: a slice of joint space, and RRT-Connect",
    animate: true,
    aspect: 0.52,
    duration: function () { return 12000; },
    camera3d: { position: [1.55, -1.75, 1.25], target: [0.3, 0, 0.35] },
    zoom: [0.6, 6],
    controls: [
      { key: "mode", label: "planner (0 A* on the slice, 1 to 3 RRT-Connect with seeds 1 to 3)", min: 0, max: 3, step: 1, value: 0 },
      { key: "cut", label: "shortcut RRT's path (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 1 },
      { key: "caps", label: "show the capsules (0 no, 1 yes)", min: 0, max: 1, step: 1, value: 1 }
    ],
    readout: function (s) {
      var A = csState(s), c = csClear(A.q), p = A.p;
      var what = s.mode === 0 ? csSlice().order.length + " cells expanded" : CS_RRT[s.mode - 1].samples + " samples, " + p.nodes.length + " nodes";
      return CS_NAMES[s.mode] + (s.mode && !s.cut ? " (not shortcut)" : "") + ": " + what + ", path <b>" + p.P.length + " poses, " + p.len.toFixed(2) + " rad</b> &nbsp; clearance now " + (c.d * 1000).toFixed(0) + " mm (" + c.what + ")";
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = csState(s), p = A.p, mono = "ui-monospace, Menlo, monospace", lw = w * 0.44, wood = th.dark ? "#8a6a45" : "#c9a273";
      // the side view
      var u = Math.min((lw - 20) / 1.4, (h - 40) / 1.1), ox = 10 + 0.35 * u, oy = h - 30;
      function X(v) { return ox + v[0] * u; } function Y(v) { return oy - v[2] * u; }
      ctx.fillStyle = th.dark ? "#4d535c" : "#d8d0c0"; ctx.fillRect(X([-0.30, 0, 0]), oy, 1.3 * u, 0.04 * u);
      var B = CS_BOX[1]; ctx.fillStyle = wood; ctx.fillRect(X(B.lo), Y(B.hi), (B.hi[0] - B.lo[0]) * u, (B.hi[2] - B.lo[2]) * u);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.beginPath();
      var shown = Math.round(A.move * 200);
      for (var k = 0; k <= shown && s.t >= 0.5; k++) { var tp = p.tips[k]; if (k) ctx.lineTo(X(tp), Y(tp)); else ctx.moveTo(X(tp), Y(tp)); }
      ctx.stroke();
      var C = csCaps(A.q);
      ctx.lineCap = "round";
      if (s.caps) C.forEach(function (c, i) { ctx.strokeStyle = th.accent; ctx.globalAlpha = 0.25; ctx.lineWidth = 2 * CS_R[i] * u; ctx.beginPath(); ctx.moveTo(X(c[0]), Y(c[0])); ctx.lineTo(X(c[1]), Y(c[1])); ctx.stroke(); });
      ctx.globalAlpha = 1; ctx.strokeStyle = th.ink; ctx.lineWidth = 4; ctx.beginPath();
      C.forEach(function (c, i) { if (!i) ctx.moveTo(X(c[0]), Y(c[0])); ctx.lineTo(X(c[1]), Y(c[1])); }); ctx.stroke(); ctx.lineCap = "butt";
      [CS_START, CS_GOAL].forEach(function (qd, i) { var tp = a6Frames(csRad(qd))[6].p; ctx.fillStyle = i ? "#3b74d4" : th.accent; ctx.beginPath(); ctx.arc(X(tp), Y(tp), 4, 0, 7); ctx.fill(); });
      ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("from the side: the crate, the arm" + (s.caps ? " and its capsules" : "") + ", the tool's path", 10, 8);
      // the slice of joint space
      var S = csSlice(), gx = lw + 50, gy = 26, gh = h - 70, cw = Math.min((w - gx - 12) / CS_NS, gh / CS_NE), gw = cw * CS_NS; gh = cw * CS_NE;
      var dk = th.dark ? 1 : 0;
      if (!csSlice.img || csSlice.img.dk !== dk) {
        var cv = document.createElement("canvas"); cv.width = CS_NS; cv.height = CS_NE; var c2 = cv.getContext("2d"), im = c2.createImageData(CS_NS, CS_NE);
        var col = dk ? [[42, 47, 54], [62, 67, 75], [138, 58, 44]] : [[247, 244, 238], [214, 208, 198], [231, 160, 140]];
        for (var a = 0; a < CS_NS; a++) for (var b = 0; b < CS_NE; b++) { var o = ((CS_NE - 1 - b) * CS_NS + a) * 4, v = col[S.cell[a * CS_NE + b]]; im.data[o] = v[0]; im.data[o + 1] = v[1]; im.data[o + 2] = v[2]; im.data[o + 3] = 255; }
        c2.putImageData(im, 0, 0); cv.dk = dk; csSlice.img = cv;
      }
      ctx.imageSmoothingEnabled = false; ctx.drawImage(csSlice.img, gx, gy, gw, gh); ctx.imageSmoothingEnabled = true;
      function SX(d) { return gx + ((d + 120) / 2 + 0.5) * cw; } function SY(d) { return gy + gh - ((d + 150) / 2 + 0.5) * cw; }
      if (s.mode === 0) {
        ctx.fillStyle = th.accent; ctx.globalAlpha = 0.35;
        for (var k2 = 0; k2 < A.n; k2++) { var cc = S.order[k2]; ctx.fillRect(gx + Math.floor(cc / CS_NE) * cw, gy + gh - (cc % CS_NE + 1) * cw, cw, cw); }
        ctx.globalAlpha = 1;
      } else {
        ctx.lineWidth = 1;
        for (var k3 = 0; k3 < A.n; k3++) { var nd = p.nodes[k3]; if (!nd.from) continue; ctx.strokeStyle = nd.tree ? "#3b74d4" : th.accent; ctx.beginPath(); ctx.moveTo(SX(nd.from[1]), SY(nd.from[2])); ctx.lineTo(SX(nd.q[1]), SY(nd.q[2])); ctx.stroke(); }
      }
      if (A.grow >= 1) { ctx.strokeStyle = th.ink; ctx.lineWidth = 2.5; ctx.beginPath(); p.P.forEach(function (q, i) { if (i) ctx.lineTo(SX(q[1]), SY(q[2])); else ctx.moveTo(SX(q[1]), SY(q[2])); }); ctx.stroke(); }
      [CS_START, CS_GOAL].forEach(function (qd, i) { ctx.fillStyle = i ? "#3b74d4" : th.accent; ctx.beginPath(); ctx.arc(SX(qd[1]), SY(qd[2]), 5, 0, 7); ctx.fill(); });
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(SX(A.qd[1]), SY(A.qd[2]), 7, 0, 7); ctx.stroke();
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = th.dim; ctx.textAlign = "center"; ctx.textBaseline = "top";
      [-120, -60, 0, 60, 120].forEach(function (d) { ctx.fillText(d, SX(d), gy + gh + 4); });
      ctx.fillText("shoulder (deg)", gx + gw / 2, gy + gh + 18);
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      [-150, -75, 0, 75, 150].forEach(function (d) { ctx.fillText(d, gx - 4, SY(d)); });
      ctx.save(); ctx.translate(gx - 34, gy + gh / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillText("elbow (deg)", 0, 0); ctx.restore();
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(s.mode === 0 ? "the slice, gripper pointing down: red hits, grey beyond a limit" : "the trees by shoulder and elbow only (their other joints differ)", gx, 8);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTable(T, th));
      var B = CS_BOX[1], Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var crate = new T.Mesh(new Rounded(B.hi[0] - B.lo[0], B.hi[1] - B.lo[1], B.hi[2] - B.lo[2], 2, 0.006), new T.MeshStandardMaterial({ color: 0xb98b57, roughness: 0.85 }));
      crate.position.set((B.lo[0] + B.hi[0]) / 2, 0, B.hi[2] / 2); crate.castShadow = crate.receiveShadow = true; scene.add(crate);
      var slatMat = new T.MeshStandardMaterial({ color: 0x8f6a40, roughness: 0.9 });
      [0.06, 0.15, 0.24].forEach(function (z) { var sl = new T.Mesh(new T.BoxGeometry(B.hi[0] - B.lo[0] + 0.006, B.hi[1] - B.lo[1] + 0.006, 0.012), slatMat); sl.position.set(crate.position.x, 0, z); scene.add(sl); });
      var arm = makeArm6(T, th); scene.add(arm.group); arm.grip(0.05);
      var capMat = new T.MeshStandardMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.22, depthWrite: false });
      var caps = CS_R.map(function (r) {
        var g = new T.Group(), body = new T.Mesh(new T.CylinderGeometry(r, r, 1, 24, 1, true), capMat), e1 = new T.Mesh(new T.SphereGeometry(r, 20, 12), capMat), e2 = e1.clone();
        g.add(body); g.add(e1); g.add(e2); scene.add(g); return { g: g, body: body, e1: e1, e2: e2 };
      });
      function line(n, color) { var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); var l = new T.Line(geo, new T.LineBasicMaterial({ color: new T.Color(color) })); scene.add(l); return l; }
      var trail = line(201, th.accent);
      var treeGeo = new T.BufferGeometry(); treeGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(2000 * 6), 3)); treeGeo.setAttribute("color", new T.BufferAttribute(new Float32Array(2000 * 6), 3));
      var tree = new T.LineSegments(treeGeo, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8 })); scene.add(tree);
      [CS_START, CS_GOAL].forEach(function (qd, i) { var m = new T.Mesh(new T.SphereGeometry(0.012, 16, 10), new T.MeshBasicMaterial({ color: new T.Color(i ? "#3b74d4" : th.accent) })); var tp = a6Frames(csRad(qd))[6].p; m.position.set(tp[0], tp[1], tp[2]); scene.add(m); });
      return { T: T, arm: arm, caps: caps, trail: trail, tree: tree, treeKey: "", accent: new T.Color(th.accent), blue: new T.Color("#3b74d4") };
    },
    update3d: function (h, s) {
      var A = csState(s), p = A.p, T = h.T;
      h.arm.set(A.q);
      var C = csCaps(A.q), up = new T.Vector3(0, 1, 0);
      h.caps.forEach(function (c, i) {
        c.g.visible = !!s.caps; if (!s.caps) return;
        var a = new T.Vector3(C[i][0][0], C[i][0][1], C[i][0][2]), b = new T.Vector3(C[i][1][0], C[i][1][1], C[i][1][2]), d = b.clone().sub(a), L = d.length();
        c.body.scale.set(1, L, 1); c.body.position.copy(a.clone().add(b).multiplyScalar(0.5)); c.body.quaternion.setFromUnitVectors(up, d.normalize());
        c.e1.position.copy(a); c.e2.position.copy(b);
      });
      var pos = h.trail.geometry.attributes.position, n = s.t >= 0.5 ? Math.round(A.move * 200) + 1 : 0;
      for (var k = 0; k < n; k++) pos.setXYZ(k, p.tips[k][0], p.tips[k][1], p.tips[k][2]);
      pos.needsUpdate = true; h.trail.geometry.setDrawRange(0, n); h.trail.geometry.computeBoundingSphere();
      var key = s.mode + "|" + s.cut;
      if (h.treeKey !== key) {
        h.treeKey = key;
        var tp = h.tree.geometry.attributes.position, tc = h.tree.geometry.attributes.color;
        p.nodes.forEach(function (nd, j) {
          var a = a6Frames(csRad(nd.q))[6].p, b = nd.from ? a6Frames(csRad(nd.from))[6].p : a, c = nd.tree ? h.blue : h.accent;
          tp.setXYZ(2 * j, b[0], b[1], b[2]); tp.setXYZ(2 * j + 1, a[0], a[1], a[2]);
          tc.setXYZ(2 * j, c.r, c.g, c.b); tc.setXYZ(2 * j + 1, c.r, c.g, c.b);
        });
        tp.needsUpdate = tc.needsUpdate = true; h.tree.geometry.computeBoundingSphere();
      }
      h.tree.geometry.setDrawRange(0, 2 * A.n); h.tree.visible = s.mode > 0;
    }
  };


  // ---- 14.6: pick and place ----
  // Replayed from the lesson's pick.cpp (rec.cpp writes PK_RUNS): the camera's points, subsampled,
  // with what each was found to be, the box as seen, and the arm and box every 0.1 s.
  var PK_RUNS = [
{real:[0.200,0.160,30.0],seen:[0.2002,0.1598,30.30,0.1000,0.0503,0.0596],ok:1,steps:[[3,"straight in joint space",1.17],[4,"straight line, 12 IK solutions",1.70],[5,"fingers closed",0.50],[6,"straight line, 12 IK solutions",1.70],[7,"RRT-Connect, 4 pieces",4.39],[8,"straight line, 12 IK solutions",1.70],[9,"fingers opened",0.50],[10,"straight line, 12 IK solutions",1.70]],pts:"797,531,-2,0;797,503,0,0;797,478,-2,0;796,449,1,0;796,422,2,0;796,396,1,0;798,371,-3,0;797,344,-1,0;795,315,4,0;797,290,-1,0;795,262,3,0;797,237,-1,0;797,210,-1,0;797,184,-1,0;796,156,2,0;796,130,1,0;797,103,0,0;799,77,-5,0;797,50,-1,0;795,23,3,0;796,-3,2,0;796,-30,1,0;795,-56,3,0;796,-83,1,0;797,-110,-1,0;796,-136,2,0;797,-163,0,0;796,-189,3,0;797,-217,-2,0;797,-244,-1,0;797,-270,0,0;796,-296,1,0;797,-323,0,0;796,-349,2,0;796,-376,3,0;796,-402,2,0;797,-430,-1,0;796,-456,1,0;797,-483,0,0;797,-511,-1,0;770,530,-1,0;769,502,2,0;769,476,2,0;769,449,3,0;770,423,1,0;769,396,2,0;770,370,1,0;771,345,-4,0;770,316,1,0;769,290,1,0;771,264,-2,0;769,236,2,0;770,210,0,0;770,183,1,0;771,157,-1,0;770,130,-1,0;769,103,2,0;770,77,1,0;769,50,1,0;769,23,3,0;771,-3,-1,0;771,-30,-2,0;770,-57,-1,0;770,-83,0,0;771,-110,-3,0;768,-136,6,0;770,-163,0,0;770,-190,-1,0;770,-217,0,0;769,-243,2,0;770,-270,-1,0;770,-297,-1,0;771,-324,-4,0;770,-350,1,0;770,-376,1,0;769,-403,2,0;769,-429,3,0;770,-456,1,0;771,-484,-2,0;771,-511,-1,0;744,531,-2,0;744,505,-3,0;743,476,1,0;743,449,1,0;743,423,1,0;744,397,-2,0;744,370,-1,0;743,343,1,0;743,316,1,0;743,290,1,0;742,263,2,0;744,237,-1,0;742,209,3,0;744,183,-1,0;743,156,1,0;742,130,3,0;743,103,1,0;743,77,2,0;744,50,-1,0;743,23,1,0;743,-3,0,0;743,-30,2,0;742,-56,3,0;744,-83,-1,0;743,-110,0,0;743,-137,0,0;744,-163,-1,0;743,-190,0,0;744,-217,-2,0;743,-243,2,0;743,-269,2,0;743,-297,0,0;744,-324,-1,0;744,-350,-1,0;744,-377,-2,0;743,-403,0,0;744,-431,-1,0;743,-456,2,0;744,-484,-1,0;743,-509,2,0;718,533,-5,0;717,504,0,0;716,476,2,0;717,450,-1,0;715,422,4,0;717,397,-1,0;716,370,1,0;717,343,0,0;716,316,2,0;717,291,-2,0;718,264,-4,0;716,236,1,0;717,210,-1,0;717,183,0,0;717,157,0,0;716,130,1,0;717,103,-1,0;717,77,-2,0;716,50,3,0;717,23,0,0;716,-3,1,0;716,-30,2,0;717,-57,-1,0;716,-83,2,0;717,-110,0,0;718,-137,-4,0;716,-163,1,0;716,-190,1,0;717,-217,0,0;717,-244,-2,0;716,-269,2,0;716,-296,1,0;716,-323,2,0;717,-350,-1,0;716,-376,1,0;717,-403,1,0;717,-430,-1,0;716,-456,1,0;717,-483,0,0;717,-511,-1,0;689,529,2,0;689,502,4,0;689,476,2,0;689,449,2,0;690,424,-1,0;689,396,2,0;689,369,2,0;690,343,0,0;690,317,0,0;691,291,-2,0;690,263,1,0;689,236,2,0;690,210,-2,0;689,183,3,0;690,157,-1,0;690,130,2,0;690,103,1,0;689,76,3,0;690,50,0,0;690,23,0,0;689,-3,3,0;690,-30,1,0;691,-57,-4,0;690,-83,-1,0;689,-110,3,0;690,-136,2,0;690,-163,-1,0;691,-191,-4,0;691,-217,-2,0;690,-243,-1,0;689,-270,2,0;689,-296,3,0;689,-323,2,0;690,-350,1,0;690,-377,-1,0;691,-404,-2,0;689,-429,3,0;690,-456,1,0;690,-483,2,0;691,-511,-2,0;664,531,-1,0;663,503,0,0;663,476,2,0;663,450,1,0;663,424,0,0;663,395,3,0;663,369,2,0;663,343,2,0;664,317,-1,0;664,291,-2,0;664,264,-1,0;663,236,2,0;664,210,-1,0;662,183,4,0;663,156,1,0;662,130,4,0;664,104,-2,0;664,77,-1,0;664,50,-3,0;663,23,0,0;663,-3,0,0;664,-30,-3,0;664,-57,-1,0;663,-83,1,0;663,-110,0,0;663,-137,0,0;663,-163,0,0;664,-190,-1,0;664,-217,-2,0;663,-243,1,0;663,-270,0,0;665,-298,-5,0;663,-323,1,0;663,-350,1,0;664,-377,-2,0;664,-404,-1,0;663,-429,2,0;664,-458,-3,0;664,-485,-3,0;663,-510,0,0;636,529,2,0;637,503,0,0;637,477,0,0;637,451,-2,0;637,424,-1,0;637,397,-1,0;637,370,-1,0;636,343,1,0;637,316,1,0;637,291,-2,0;636,263,1,0;637,237,-3,0;637,211,-3,0;636,183,2,0;637,157,-1,0;638,131,-4,0;636,103,1,0;636,77,2,0;636,50,1,0;636,23,1,0;637,-3,-3,0;636,-30,1,0;638,-57,-4,0;636,-83,2,0;636,-110,3,0;637,-137,-1,0;637,-164,-2,0;636,-190,3,0;637,-217,0,0;637,-243,1,0;637,-271,-3,0;637,-297,0,0;636,-322,3,0;636,-349,3,0;637,-377,-1,0;636,-402,3,0;637,-430,0,0;637,-457,-1,0;637,-484,0,0;637,-511,-2,0;610,531,-2,0;610,504,-2,0;610,476,1,0;610,450,-1,0;610,424,-1,0;609,395,3,0;610,371,-2,0;611,345,-5,0;610,317,-1,0;610,290,1,0;609,263,2,0;610,237,0,0;610,210,-2,0;610,183,0,0;611,157,-4,0;610,130,1,0;611,104,-3,0;611,77,-5,0;610,50,1,0;610,23,-1,0;610,-3,2,0;610,-30,0,0;610,-57,0,0;610,-83,2,0;610,-110,0,0;610,-137,-2,0;610,-163,2,0;610,-190,-1,0;611,-217,-4,0;610,-243,0,0;610,-270,-1,0;610,-297,-2,0;610,-323,2,0;610,-350,0,0;610,-377,-2,0;610,-404,-1,0;610,-431,-2,0;609,-455,4,0;611,-486,-5,0;610,-510,-1,0;584,531,-2,0;583,503,1,0;584,478,-3,0;583,450,0,0;583,423,1,0;583,396,0,0;583,369,2,0;583,343,1,0;583,316,1,0;583,290,-1,0;584,264,-1,0;583,236,3,0;584,210,-1,0;584,184,-3,0;583,156,2,0;584,130,-2,0;584,104,-3,0;583,77,-1,0;584,50,-3,0;583,23,1,0;583,-3,-1,0;583,-30,2,0;583,-57,0,0;583,-83,2,0;583,-110,-1,0;584,-137,-1,0;583,-163,3,0;583,-190,1,0;583,-217,1,0;583,-243,1,0;582,-269,5,0;583,-297,0,0;583,-323,0,0;583,-349,2,0;583,-376,1,0;583,-402,4,0;584,-431,-1,0;583,-456,1,0;583,-483,0,0;583,-510,1,0;557,530,-1,0;557,504,-1,0;556,475,3,0;557,452,-4,0;557,423,0,0;557,397,0,0;557,370,1,0;556,343,2,0;557,316,1,0;556,289,2,0;557,263,1,0;556,236,3,0;557,210,-1,0;557,183,0,0;557,157,0,0;557,130,-1,0;557,103,0,0;557,77,-1,0;556,50,3,0;557,23,-3,0;557,-3,-2,0;557,-30,-3,0;557,-57,0,0;557,-83,0,0;556,-110,2,0;557,-137,0,0;556,-163,1,0;557,-190,0,0;557,-217,-1,0;556,-243,3,0;556,-270,1,0;557,-297,0,0;557,-325,-4,0;557,-351,-2,0;557,-379,-5,0;557,-403,0,0;557,-431,-3,0;557,-457,0,0;556,-482,2,0;557,-511,-2,0;530,529,2,0;530,504,0,0;530,477,0,0;530,450,0,0;530,424,-1,0;530,398,-2,0;530,369,1,0;530,343,1,0;530,316,2,0;530,289,2,0;530,264,-2,0;530,237,-1,0;530,210,-2,0;530,184,-2,0;530,157,-1,0;530,130,-2,0;531,104,-6,0;530,77,1,0;530,50,0,0;530,23,-1,0;530,-3,0,0;530,-30,-4,0;530,-57,0,0;530,-83,3,0;530,-110,-2,0;530,-137,-2,0;530,-164,-3,0;530,-190,1,0;530,-217,-1,0;530,-243,2,0;530,-269,2,0;530,-296,2,0;530,-323,2,0;530,-350,0,0;530,-378,-3,0;530,-404,-3,0;530,-430,0,0;530,-455,3,0;530,-483,1,0;530,-510,0,0;503,530,0,0;503,502,3,0;503,477,0,0;503,450,0,0;503,423,0,0;503,396,1,0;503,369,2,0;503,343,1,0;503,316,2,0;503,289,3,0;503,263,3,0;503,237,-1,0;503,210,2,0;504,184,-5,0;503,157,-2,0;503,130,0,0;503,103,-1,0;503,77,-1,0;503,50,2,0;503,23,0,0;503,-3,1,0;503,-30,0,0;503,-57,-1,0;503,-83,0,0;503,-110,2,0;503,-137,-1,0;503,-163,0,0;503,-190,1,0;503,-217,-1,0;503,-243,0,0;503,-270,1,0;503,-297,0,0;503,-322,5,0;503,-350,-1,0;504,-378,-4,0;503,-404,-1,0;503,-430,-1,0;504,-458,-2,0;503,-482,2,0;503,-508,4,0;477,531,-2,0;477,503,1,0;477,478,-2,0;477,450,0,0;477,424,-1,0;477,398,-3,0;477,370,0,0;477,343,1,0;477,316,1,0;477,290,-1,0;477,263,0,0;477,236,2,0;477,210,0,0;477,184,-2,0;477,157,1,0;477,130,2,0;477,103,2,0;476,76,2,0;477,50,-5,0;477,23,-2,0;476,-3,3,0;477,-30,1,0;477,-57,2,0;477,-83,1,0;477,-110,-3,0;477,-137,0,0;477,-164,-2,0;477,-190,0,0;477,-217,-1,0;477,-243,2,0;477,-270,2,0;476,-296,3,0;477,-324,-1,0;476,-349,3,0;477,-376,2,0;477,-406,-6,0;477,-430,-1,0;477,-457,-1,0;477,-484,-2,0;477,-511,-1,0;450,530,0,0;450,503,0,0;450,477,-1,0;450,449,2,0;450,423,1,0;450,397,0,0;450,370,0,0;450,344,-3,0;450,316,1,0;450,290,1,0;450,263,1,0;450,237,0,0;450,209,4,0;450,183,0,0;450,157,0,0;450,130,-2,0;450,104,-2,0;450,77,0,0;450,50,0,0;450,23,-3,0;450,-3,-2,0;450,-30,0,0;450,-57,-3,0;450,-83,1,0;450,-109,6,0;450,-137,0,0;450,-164,-2,0;450,-190,0,0;450,-217,-1,0;450,-243,0,0;450,-270,2,0;450,-296,2,0;450,-324,-1,0;450,-350,-1,0;450,-376,1,0;450,-403,1,0;450,-429,2,0;450,-456,0,0;450,-484,-2,0;450,-510,0,0;423,530,0,0;423,506,-5,0;423,475,3,0;423,451,-2,0;423,424,-1,0;423,396,1,0;423,370,1,0;423,344,-1,0;423,317,-1,0;423,289,2,0;416,184,301,1;416,166,298,1;416,147,302,1;416,129,298,1;416,109,302,1;416,91,301,1;416,72,303,1;416,54,301,1;416,35,295,1;416,16,304,1;416,-2,299,1;416,-21,300,1;416,-39,304,1;416,-58,301,1;416,-77,302,1;416,-96,301,1;416,-114,303,1;416,-132,304,1;416,-152,300,1;416,-170,300,1;416,-189,300,1;423,-297,-1,0;423,-323,2,0;423,-350,-1,0;423,-377,-2,0;423,-404,-2,0;423,-429,3,0;423,-456,1,0;423,-484,-1,0;423,-511,-1,0;397,531,-3,0;397,504,-2,0;397,477,0,0;397,449,2,0;397,422,3,0;397,398,-3,0;397,371,-2,0;397,344,-3,0;397,317,0,0;397,291,-2,0;398,184,302,1;398,166,298,1;398,147,300,1;398,128,302,1;398,109,302,1;398,91,303,1;398,72,301,1;398,54,294,1;398,35,302,1;398,16,300,1;398,-2,301,1;398,-21,297,1;398,-40,298,1;398,-58,302,1;398,-77,303,1;398,-96,299,1;398,-114,301,1;398,-133,298,1;398,-151,303,1;398,-171,298,1;398,-188,302,1;397,-296,1,0;397,-323,1,0;397,-349,2,0;397,-376,2,0;397,-403,1,0;397,-429,2,0;397,-456,1,0;397,-483,0,0;397,-509,3,0;370,530,0,0;370,504,-2,0;370,477,0,0;370,449,1,0;370,423,1,0;370,396,1,0;370,370,-1,0;370,343,0,0;370,317,-1,0;370,290,0,0;379,185,296,1;379,165,304,1;379,147,301,1;379,129,299,1;379,110,298,1;379,91,303,1;379,72,300,1;379,53,303,1;379,35,298,1;379,16,299,1;379,-2,302,1;379,-21,299,1;379,-40,299,1;379,-58,299,1;379,-77,298,1;379,-96,299,1;379,-114,301,1;379,-134,296,1;379,-152,300,1;379,-170,302,1;379,-189,299,1;370,-297,-2,0;370,-324,-1,0;370,-350,1,0;370,-377,0,0;370,-404,-2,0;370,-430,1,0;370,-457,-2,0;370,-483,1,0;370,-508,3,0;343,529,3,0;343,504,-1,0;343,478,-3,0;343,451,-3,0;343,425,-3,0;343,397,0,0;343,369,2,0;343,342,3,0;343,317,0,0;343,290,0,0;360,184,302,1;360,165,301,1;360,147,299,1;360,128,301,1;360,110,300,1;360,91,300,1;360,72,301,1;360,54,300,1;360,35,299,1;360,16,303,1;360,-2,300,1;360,-21,300,1;360,-40,302,1;360,-58,300,1;360,-77,302,1;360,-96,300,1;360,-114,303,1;360,-133,300,1;360,-152,299,1;360,-171,296,1;360,-189,300,1;343,-297,0,0;343,-324,-1,0;343,-351,-2,0;343,-376,1,0;343,-402,2,0;344,-429,3,0;343,-456,2,0;343,-484,-2,0;343,-510,-1,0;317,529,3,0;317,503,1,0;317,475,3,0;317,451,-1,0;317,423,0,0;317,395,3,0;317,369,2,0;317,343,0,0;316,318,-4,0;317,290,0,0;342,185,299,1;341,167,296,1;342,147,301,1;341,129,298,1;342,109,302,1;342,90,306,1;342,72,299,1;342,53,303,1;342,35,300,1;341,16,297,1;341,-2,298,1;342,-21,299,1;342,-40,301,1;342,-58,301,1;342,-77,299,1;342,-96,299,1;342,-114,300,1;341,-133,297,1;342,-152,300,1;341,-171,298,1;342,-188,305,1;317,-297,0,0;316,-324,-3,0;317,-350,-1,0;317,-377,0,0;317,-404,-2,0;317,-430,0,0;317,-457,-1,0;317,-483,1,0;317,-510,1,0;290,531,-2,0;290,504,-1,0;290,477,-2,0;290,451,-1,0;290,423,1,0;290,398,-3,0;290,370,0,0;290,343,1,0;290,316,3,0;290,290,1,0;323,184,300,1;323,165,301,1;323,147,299,1;323,129,297,1;323,110,301,1;323,91,297,1;323,73,298,1;323,54,301,1;323,35,303,1;323,16,300,1;323,-2,300,1;323,-21,299,1;323,-40,299,1;323,-58,302,1;323,-77,301,1;323,-96,298,1;323,-115,298,1;323,-133,299,1;323,-152,299,1;323,-171,299,1;323,-189,300,1;290,-296,1,0;290,-322,3,0;290,-350,0,0;290,-376,2,0;290,-403,0,0;290,-429,3,0;290,-456,0,0;290,-485,-3,0;290,-510,0,0;263,531,-1,0;264,502,2,0;263,477,-1,0;263,450,-1,0;264,422,4,0;263,397,0,0;263,370,1,0;263,345,-4,0;263,317,-1,0;263,291,-3,0;304,184,301,1;304,165,301,1;304,147,300,1;304,129,297,1;304,110,297,1;305,91,302,1;304,72,299,1;305,54,302,1;305,35,303,1;305,16,302,1;304,-2,295,1;305,-21,301,1;304,-40,297,1;304,-58,299,1;304,-77,296,1;304,-96,300,1;304,-114,300,1;304,-133,299,1;304,-152,297,1;304,-170,300,1;304,-189,300,1;264,-296,2,0;263,-324,-1,0;264,-349,3,0;263,-376,1,0;263,-403,1,0;263,-431,-1,0;263,-457,-1,0;264,-482,2,0;263,-510,1,0;256,164,37,2;253,166,62,2;251,161,51,2;248,158,30,2;237,530,-1,0;237,502,3,0;237,477,-1,0;237,450,1,0;237,422,3,0;236,398,-3,0;236,371,-2,0;237,342,3,0;237,316,1,0;237,290,0,0;237,264,-1,0;237,236,3,0;237,210,0,0;247,178,62,2;247,172,63,2;247,166,62,2;246,160,57,2;244,156,42,2;239,154,15,0;237,130,4,0;236,104,-2,0;237,77,2,0;237,50,-1,0;237,23,1,0;236,-3,-3,0;237,-30,2,0;237,-57,1,0;237,-83,0,0;237,-110,3,0;237,-137,0,0;236,-164,-4,0;237,-190,0,0;237,-217,0,0;237,-243,-1,0;236,-271,-3,0;236,-298,-4,0;237,-323,2,0;237,-350,1,0;237,-376,3,0;236,-404,-2,0;237,-430,0,0;236,-458,-2,0;237,-482,2,0;237,-510,0,0;239,193,53,2;239,186,54,2;241,178,63,2;240,172,60,2;241,166,62,2;241,159,65,2;240,154,58,2;236,151,33,2;234,197,61,2;234,191,60,2;234,185,59,2;234,178,61,2;234,172,63,2;234,166,59,2;235,159,64,2;234,154,60,2;231,150,42,2;227,147,21,2;227,204,58,2;227,198,56,2;228,191,62,2;228,185,59,2;228,179,60,2;227,173,55,2;228,166,60,2;228,160,61,2;228,153,62,2;227,148,58,2;223,145,35,2;219,141,15,2;210,529,1,0;210,503,0,0;210,478,-3,0;210,450,1,0;210,424,-2,0;210,396,2,0;210,370,1,0;210,343,0,0;210,316,1,0;210,290,2,0;210,264,-1,0;210,237,1,0;221,198,57,2;221,191,59,2;221,185,60,2;222,178,61,2;221,173,58,2;221,166,58,2;222,160,61,2;222,153,62,2;221,148,56,2;220,142,51,2;215,140,24,2;210,130,2,0;211,103,4,0;210,77,2,0;210,50,0,0;210,23,-2,0;210,-3,1,0;210,-30,-2,0;210,-57,-2,0;210,-83,-1,0;210,-110,2,0;210,-137,0,0;210,-164,-1,0;210,-190,-1,0;210,-217,0,0;211,-243,3,0;210,-270,0,0;210,-297,0,0;210,-323,0,0;210,-350,-1,0;210,-376,1,0;209,-404,-3,0;210,-430,1,0;210,-456,2,0;210,-483,0,0;210,-509,2,0;215,198,59,2;216,190,64,2;215,185,59,2;215,179,59,2;215,173,58,2;215,166,60,2;215,160,58,2;215,154,59,2;215,147,61,2;215,141,60,2;212,137,42,2;209,191,61,2;209,184,63,2;208,179,57,2;209,172,61,2;210,165,63,2;209,160,62,2;208,154,56,2;209,147,62,2;208,141,57,2;208,135,56,2;203,133,30,2;202,185,59,2;203,179,60,2;203,172,62,2;202,166,59,2;202,160,59,2;203,154,60,2;203,147,60,2;203,141,60,2;203,134,62,2;199,131,41,2;194,127,20,2;184,529,2,0;183,503,0,0;184,476,2,0;183,451,-3,0;183,424,-2,0;183,397,0,0;183,370,-1,0;183,343,0,0;183,317,0,0;184,290,1,0;183,264,-2,0;183,237,-1,0;184,210,2,0;195,186,56,2;196,179,58,2;197,172,61,2;197,166,62,2;196,160,57,2;197,153,61,2;197,147,62,2;196,141,59,2;196,135,57,2;196,129,57,2;190,126,31,2;183,104,-2,0;184,76,2,0;184,50,1,0;183,23,-1,0;183,-3,-1,0;184,-30,1,0;183,-57,0,0;183,-83,0,0;184,-110,1,0;183,-137,0,0;183,-163,0,0;183,-190,-1,0;184,-216,2,0;183,-243,0,0;183,-271,-3,0;183,-297,0,0;183,-323,0,0;183,-350,-1,0;184,-376,2,0;183,-404,-1,0;183,-430,0,0;183,-458,-2,0;183,-484,-1,0;183,-511,-1,0;191,178,63,2;191,172,63,2;191,166,62,2;190,160,61,2;190,153,61,2;190,148,57,2;190,141,60,2;190,135,58,2;190,128,60,2;187,124,45,2;182,121,22,2;184,179,60,2;184,172,60,2;185,165,64,2;184,160,60,2;184,153,62,2;184,147,60,2;184,141,60,2;184,135,60,2;184,128,63,2;184,122,59,2;179,119,38,2;178,172,60,2;178,166,60,2;178,159,63,2;178,153,61,2;177,148,58,2;177,141,57,2;177,135,58,2;177,129,58,2;177,123,56,2;175,117,51,2;170,113,27,2;157,530,0,0;156,505,-2,0;157,477,0,0;158,448,4,0;157,423,2,0;157,396,2,0;157,370,0,0;157,343,1,0;156,317,-2,0;157,290,0,0;157,263,0,0;156,237,-2,0;157,210,0,0;157,183,1,0;171,166,60,2;171,160,58,2;171,154,58,2;171,147,59,2;171,141,58,2;172,134,65,2;172,128,63,2;171,123,58,2;172,116,62,2;157,103,0,0;156,77,-2,0;157,50,1,0;157,23,0,0;156,-3,-2,0;157,-30,1,0;156,-57,-1,0;157,-83,3,0;156,-110,-1,0;157,-137,0,0;157,-163,3,0;157,-190,2,0;156,-217,-3,0;157,-243,2,0;157,-270,1,0;156,-297,-2,0;157,-323,0,0;158,-349,3,0;156,-377,-1,0;156,-404,-1,0;156,-431,-3,0;157,-457,0,0;157,-483,1,0;157,-509,3,0;166,165,64,2;165,160,59,2;166,153,62,2;166,147,64,2;165,141,62,2;164,135,58,2;165,129,59,2;165,122,61,2;158,161,56,2;159,153,60,2;158,148,58,2;159,141,63,2;158,135,57,2;152,160,58,2;152,154,59,2;153,147,60,2;130,530,0,0;130,503,0,0;131,475,4,0;131,449,2,0;130,423,0,0;131,396,2,0;130,370,0,0;129,345,-4,0;130,317,0,0;130,290,1,0;130,263,0,0;130,237,-1,0;130,210,0,0;130,183,-1,0;146,154,59,2;130,157,0,0;129,130,-2,0;130,103,-1,0;130,77,0,0;131,50,4,0;129,23,-3,0;129,-3,-3,0;130,-30,-1,0;130,-57,-1,0;131,-83,3,0;130,-110,0,0;130,-136,2,0;129,-164,-2,0;130,-190,0,0;129,-217,-3,0;129,-244,-2,0;130,-270,0,0;130,-296,1,0;130,-324,-1,0;130,-350,1,0;130,-377,-1,0;130,-404,0,0;130,-430,1,0;130,-456,1,0;129,-484,-2,0;130,-509,1,0;103,531,-3,0;103,503,0,0;104,476,2,0;104,449,1,0;103,423,0,0;103,397,0,0;103,371,-2,0;104,343,1,0;103,317,-1,0;103,290,0,0;103,264,-1,0;104,236,3,0;102,211,-4,0;102,184,-4,0;104,156,3,0;103,130,0,0;103,103,0,0;105,76,5,0;103,50,0,0;105,23,4,0;104,-3,1,0;104,-30,2,0;103,-57,0,0;103,-83,0,0;103,-110,0,0;104,-136,2,0;104,-163,3,0;102,-191,-4,0;103,-217,-1,0;103,-243,0,0;103,-271,-2,0;103,-297,-1,0;104,-322,4,0;103,-350,-1,0;103,-378,-2,0;103,-404,-1,0;104,-429,2,0;103,-457,0,0;103,-484,-1,0;105,-508,4,0;77,529,1,0;78,502,4,0;76,478,-3,0;76,450,-1,0;77,423,0,0;77,396,2,0;77,369,2,0;76,344,-1,0;77,316,1,0;77,290,1,0;77,263,1,0;77,236,2,0;77,210,1,0;76,184,-3,0;77,157,1,0;77,130,0,0;76,103,-1,0;77,77,2,0;77,50,2,0;78,23,4,0;76,-3,-1,0;78,-30,3,0;77,-57,1,0;77,-83,2,0;76,-110,-2,0;78,-136,4,0;77,-163,0,0;78,-189,3,0;76,-217,-2,0;76,-244,-1,0;76,-271,-2,0;77,-296,1,0;77,-323,0,0;77,-350,0,0;76,-377,-2,0;76,-405,-3,0;76,-431,-3,0;76,-457,-1,0;77,-484,0,0;77,-509,2,0;50,530,1,0;49,505,-4,0;51,476,2,0;50,450,-1,0;49,424,-2,0;50,397,-1,0;51,369,2,0;51,343,2,0;51,316,3,0;50,290,1,0;51,263,3,0;50,237,-1,0;50,210,-1,0;50,183,0,0;50,157,-1,0;50,130,-1,0;51,103,2,0;50,77,0,0;50,50,1,0;51,23,2,0;50,-3,0,0;50,-30,0,0;50,-57,-1,0;51,-83,3,0;51,-110,4,0;50,-137,0,0;51,-163,2,0;52,-189,5,0;51,-216,2,0;49,-244,-2,0;51,-270,2,0;50,-297,-1,0;49,-324,-3,0;50,-350,1,0;51,-376,2,0;50,-403,0,0;51,-429,3,0;51,-456,3,0;50,-484,-1,0;51,-509,3,0;24,530,0,0;23,503,0,0;24,476,1,0;23,450,-1,0;23,424,-1,0;23,397,0,0;24,370,1,0;25,342,3,0;24,316,2,0;23,290,-2,0;24,263,1,0;22,237,-3,0;25,209,3,0;24,183,1,0;25,156,4,0;23,130,0,0;24,103,2,0;25,76,3,0;24,50,2,0;24,23,2,0;25,-3,4,0;23,-30,0,0;24,-57,3,0;23,-83,0,0;22,-110,-3,0;24,-136,2,0;22,-164,-3,0;24,-190,3,0;23,-217,0,0;23,-243,0,0;25,-269,5,0;22,-298,-4,0;24,-323,1,0;23,-351,-2,0;24,-376,1,0;23,-403,0,0;24,-430,1,0;22,-458,-3,0;23,-484,-1,0;24,-509,1,0;",tl:[[0.00,0.00,-10.00,130.00,0.00,60.00,0.00,0.080,3,0.2000,0.1600,0.0300,30.00],[0.10,0.57,-9.57,130.04,-0.00,59.53,0.12,0.080,3,0.2000,0.1600,0.0300,30.00],[0.20,2.29,-8.29,130.16,-0.00,58.13,0.49,0.080,3,0.2000,0.1600,0.0300,30.00],[0.30,5.16,-6.15,130.35,-0.00,55.79,1.11,0.080,3,0.2000,0.1600,0.0300,30.00],[0.40,9.17,-3.15,130.63,-0.00,52.52,1.97,0.080,3,0.2000,0.1600,0.0300,30.00],[0.50,14.32,0.70,130.99,-0.00,48.32,3.08,0.080,3,0.2000,0.1600,0.0300,30.00],[0.60,20.05,4.98,131.38,-0.00,43.64,4.31,0.080,3,0.2000,0.1600,0.0300,30.00],[0.70,25.74,9.23,131.77,-0.00,39.00,5.54,0.080,3,0.2000,0.1600,0.0300,30.00],[0.80,30.60,12.86,132.10,-0.00,35.04,6.58,0.080,3,0.2000,0.1600,0.0300,30.00],[0.90,34.31,15.63,132.36,-0.00,32.01,7.38,0.080,3,0.2000,0.1600,0.0300,30.00],[1.00,36.87,17.54,132.54,-0.00,29.92,7.93,0.080,3,0.2000,0.1600,0.0300,30.00],[1.10,38.29,18.60,132.63,-0.00,28.76,8.24,0.080,3,0.2000,0.1600,0.0300,30.00],[1.17,38.60,18.83,132.66,-0.00,28.51,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[1.27,38.60,19.03,132.70,-0.00,28.26,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[1.37,38.60,19.63,132.84,-0.00,27.53,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[1.47,38.60,20.62,133.08,-0.00,26.30,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[1.57,38.60,22.05,133.36,-0.00,24.60,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[1.67,38.60,23.91,133.68,-0.00,22.41,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[1.77,38.60,26.02,133.96,-0.00,20.01,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[1.87,38.60,28.18,134.17,-0.00,17.65,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[1.97,38.60,30.37,134.31,-0.00,15.32,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.07,38.60,32.59,134.36,-0.00,13.05,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.17,38.60,34.83,134.35,-0.00,10.82,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.27,38.60,37.08,134.25,-0.00,8.66,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.37,38.60,39.34,134.08,-0.00,6.57,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.47,38.60,41.38,133.87,-0.00,4.75,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.57,38.60,42.96,133.66,-0.00,3.38,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.67,38.60,44.09,133.48,-0.00,2.43,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.77,38.60,44.77,133.38,-0.00,1.86,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.87,38.60,44.99,133.34,-0.00,1.67,8.30,0.080,4,0.2000,0.1600,0.0300,30.00],[2.87,38.60,44.99,133.34,-0.00,1.67,8.30,0.080,5,0.2000,0.1600,0.0300,30.00],[2.97,38.60,44.99,133.34,-0.00,1.67,8.30,0.074,5,0.2000,0.1600,0.0300,30.00],[3.07,38.60,44.99,133.34,-0.00,1.67,8.30,0.068,5,0.2000,0.1600,0.0300,30.00],[3.17,38.60,44.99,133.34,-0.00,1.67,8.30,0.062,5,0.2000,0.1600,0.0300,30.00],[3.27,38.60,44.99,133.34,-0.00,1.67,8.30,0.056,5,0.2000,0.1600,0.0300,30.00],[3.37,38.60,44.99,133.34,-0.00,1.67,8.30,0.050,6,0.2000,0.1600,0.0300,30.00],[3.47,38.60,44.77,133.38,-0.00,1.86,8.30,0.050,6,0.2000,0.1600,0.0310,30.00],[3.57,38.60,44.09,133.48,-0.00,2.43,8.30,0.050,6,0.2000,0.1600,0.0340,30.00],[3.67,38.60,42.96,133.66,-0.00,3.38,8.30,0.050,6,0.2000,0.1600,0.0390,30.00],[3.77,38.60,41.38,133.87,-0.00,4.75,8.30,0.050,6,0.2000,0.1600,0.0460,30.00],[3.87,38.60,39.34,134.08,-0.00,6.57,8.30,0.050,6,0.2000,0.1600,0.0550,30.00],[3.97,38.60,37.08,134.25,-0.00,8.66,8.30,0.050,6,0.2000,0.1600,0.0650,30.00],[4.07,38.60,34.83,134.35,-0.00,10.82,8.30,0.050,6,0.2000,0.1600,0.0750,30.00],[4.17,38.60,32.59,134.36,-0.00,13.05,8.30,0.050,6,0.2000,0.1600,0.0850,30.00],[4.27,38.60,30.37,134.31,-0.00,15.32,8.30,0.050,6,0.2000,0.1600,0.0950,30.00],[4.37,38.60,28.18,134.17,-0.00,17.65,8.30,0.050,6,0.2000,0.1600,0.1050,30.00],[4.47,38.60,26.02,133.96,-0.00,20.01,8.30,0.050,6,0.2000,0.1600,0.1150,30.00],[4.57,38.60,23.91,133.68,-0.00,22.41,8.30,0.050,6,0.2000,0.1600,0.1250,30.00],[4.67,38.60,22.05,133.36,-0.00,24.60,8.30,0.050,6,0.2000,0.1600,0.1340,30.00],[4.77,38.60,20.62,133.08,-0.00,26.30,8.30,0.050,6,0.2000,0.1600,0.1410,30.00],[4.87,38.60,19.63,132.84,-0.00,27.53,8.30,0.050,6,0.2000,0.1600,0.1460,30.00],[4.97,38.60,19.03,132.70,-0.00,28.26,8.30,0.050,6,0.2000,0.1600,0.1490,30.00],[5.07,38.60,18.83,132.66,-0.00,28.51,8.30,0.050,7,0.2000,0.1600,0.1500,30.00],[5.17,39.00,19.14,132.59,0.50,27.94,8.80,0.050,7,0.1998,0.1633,0.1488,29.46],[5.27,40.20,20.07,132.40,2.00,26.22,10.28,0.050,7,0.1991,0.1730,0.1452,27.83],[5.37,42.19,21.59,132.08,4.49,23.37,12.73,0.050,7,0.1978,0.1887,0.1393,25.03],[5.47,43.99,22.98,131.80,6.74,20.79,14.95,0.050,7,0.1963,0.2024,0.1341,22.41],[5.57,44.99,23.75,131.64,7.99,19.36,16.19,0.050,7,0.1954,0.2098,0.1312,20.92],[5.67,45.21,23.92,131.56,8.28,19.04,16.47,0.050,7,0.1954,0.2117,0.1307,20.57],[5.77,45.05,23.91,130.71,8.32,19.03,16.55,0.050,7,0.2011,0.2164,0.1330,20.27],[5.87,44.69,23.88,128.70,8.43,19.02,16.73,0.050,7,0.2145,0.2272,0.1388,19.53],[5.97,44.12,23.84,125.55,8.60,19.01,17.02,0.050,7,0.2356,0.2436,0.1492,18.32],[6.07,43.38,23.78,121.45,8.82,18.99,17.40,0.050,7,0.2628,0.2636,0.1649,16.62],[6.17,42.77,23.73,118.12,8.99,18.97,17.71,0.050,7,0.2848,0.2788,0.1795,15.13],[6.27,42.38,23.70,115.92,9.11,18.96,17.91,0.050,7,0.2990,0.2883,0.1899,14.09],[6.37,42.19,23.69,114.88,9.17,18.96,18.01,0.050,7,0.3057,0.2926,0.1951,13.58],[6.47,42.07,23.77,114.58,9.10,19.02,18.01,0.050,7,0.3077,0.2932,0.1959,13.51],[6.57,41.42,24.27,113.34,8.63,19.41,17.92,0.050,7,0.3164,0.2940,0.1977,13.37],[6.67,40.18,25.24,110.94,7.72,20.15,17.76,0.050,7,0.3331,0.2949,0.2012,13.09],[6.77,38.35,26.68,107.41,6.39,21.25,17.52,0.050,7,0.3581,0.2949,0.2066,12.67],[6.87,35.93,28.58,102.72,4.62,22.71,17.20,0.050,7,0.3913,0.2923,0.2140,12.10],[6.97,33.01,30.86,97.09,2.50,24.46,16.82,0.050,7,0.4312,0.2852,0.2231,11.41],[7.07,30.05,33.18,91.36,0.34,26.24,16.43,0.050,7,0.4712,0.2736,0.2329,10.71],[7.17,27.09,35.50,85.63,-1.82,28.02,16.05,0.050,7,0.5103,0.2576,0.2430,10.01],[7.27,24.12,37.83,79.90,-3.98,29.80,15.66,0.050,7,0.5480,0.2374,0.2534,9.32],[7.37,21.16,40.15,74.17,-6.14,31.58,15.27,0.050,7,0.5837,0.2131,0.2643,8.65],[7.47,18.19,42.47,68.44,-8.30,33.36,14.88,0.050,7,0.6172,0.1849,0.2755,8.00],[7.57,15.23,44.80,62.71,-10.46,35.14,14.49,0.050,7,0.6479,0.1530,0.2870,7.36],[7.67,12.26,47.12,56.98,-12.62,36.92,14.11,0.050,7,0.6754,0.1178,0.2989,6.74],[7.77,9.33,49.42,51.32,-14.76,38.68,13.72,0.050,7,0.6992,0.0800,0.3109,6.14],[7.87,6.86,51.35,46.55,-16.56,40.16,13.40,0.050,7,0.7163,0.0461,0.3212,5.64],[7.97,4.98,52.82,42.92,-17.92,41.29,13.15,0.050,7,0.7274,0.0193,0.3291,5.26],[8.07,3.70,53.83,40.44,-18.86,42.06,12.99,0.050,7,0.7340,0.0005,0.3345,5.00],[8.17,3.01,54.37,39.10,-19.36,42.48,12.89,0.050,7,0.7372,-0.0098,0.3375,4.86],[8.27,2.82,54.47,38.89,-19.43,42.59,12.94,0.050,7,0.7376,-0.0125,0.3377,4.64],[8.37,1.94,54.46,39.42,-18.98,43.07,13.90,0.050,7,0.7344,-0.0233,0.3320,1.81],[8.47,0.01,54.44,40.61,-18.00,44.14,16.00,0.050,7,0.7264,-0.0465,0.3198,-4.23],[8.57,-2.97,54.40,42.43,-16.48,45.79,19.25,0.050,7,0.7121,-0.0811,0.3014,-13.05],[8.67,-7.01,54.36,44.90,-14.43,48.01,23.65,0.050,7,0.6889,-0.1251,0.2776,-24.12],[8.77,-12.04,54.30,47.98,-11.88,50.79,29.12,0.050,7,0.6547,-0.1748,0.2499,-36.83],[8.87,-17.30,54.24,51.20,-9.20,53.69,34.85,0.050,7,0.6136,-0.2202,0.2235,-49.26],[8.97,-22.56,54.18,54.41,-6.53,56.60,40.58,0.050,7,0.5686,-0.2583,0.1999,-61.21],[9.07,-27.23,54.12,57.28,-4.16,59.18,45.67,0.050,7,0.5264,-0.2859,0.1814,-71.70],[9.17,-30.86,54.08,59.49,-2.32,61.18,49.62,0.050,7,0.4928,-0.3031,0.1688,-79.87],[9.27,-33.43,54.05,61.07,-1.01,62.60,52.42,0.050,7,0.4688,-0.3133,0.1607,-85.72],[9.37,-34.95,54.03,62.00,-0.24,63.43,54.07,0.050,7,0.4546,-0.3184,0.1563,-89.22],[9.47,-35.42,54.03,62.28,0.00,63.69,54.58,0.050,8,0.4502,-0.3199,0.1550,-90.30],[9.57,-35.42,54.11,62.32,0.00,63.57,54.58,0.050,8,0.4502,-0.3199,0.1540,-90.30],[9.67,-35.42,54.36,62.45,0.00,63.19,54.58,0.050,8,0.4503,-0.3199,0.1510,-90.30],[9.77,-35.42,54.78,62.66,0.00,62.57,54.58,0.050,8,0.4502,-0.3199,0.1460,-90.30],[9.87,-35.42,55.38,62.91,0.00,61.71,54.58,0.050,8,0.4503,-0.3199,0.1390,-90.30],[9.97,-35.42,56.18,63.20,0.00,60.62,54.58,0.050,8,0.4503,-0.3199,0.1300,-90.30],[10.07,-35.42,57.10,63.46,0.00,59.45,54.58,0.050,8,0.4503,-0.3199,0.1200,-90.30],[10.17,-35.42,58.04,63.66,0.00,58.30,54.58,0.050,8,0.4503,-0.3199,0.1100,-90.30],[10.27,-35.42,59.01,63.79,0.00,57.19,54.58,0.050,8,0.4503,-0.3199,0.1000,-90.30],[10.37,-35.42,60.02,63.87,0.00,56.11,54.58,0.050,8,0.4503,-0.3199,0.0900,-90.30],[10.47,-35.42,61.05,63.89,0.00,55.07,54.58,0.050,8,0.4503,-0.3199,0.0800,-90.30],[10.57,-35.42,62.10,63.84,0.00,54.05,54.58,0.050,8,0.4503,-0.3199,0.0700,-90.30],[10.67,-35.42,63.19,63.74,0.00,53.07,54.58,0.050,8,0.4503,-0.3199,0.0600,-90.30],[10.77,-35.42,64.19,63.59,0.00,52.22,54.58,0.050,8,0.4503,-0.3199,0.0510,-90.30],[10.87,-35.42,64.97,63.45,0.00,51.58,54.58,0.050,8,0.4502,-0.3199,0.0440,-90.30],[10.97,-35.42,65.55,63.32,0.00,51.14,54.58,0.050,8,0.4503,-0.3199,0.0390,-90.30],[11.07,-35.42,65.89,63.24,0.00,50.87,54.58,0.050,8,0.4502,-0.3199,0.0360,-90.30],[11.17,-35.42,66.01,63.21,-0.00,50.78,54.58,0.050,9,0.4502,-0.3199,0.0350,-90.30],[11.27,-35.42,66.01,63.21,-0.00,50.78,54.58,0.056,9,0.4502,-0.3199,0.0350,-90.30],[11.37,-35.42,66.01,63.21,-0.00,50.78,54.58,0.062,9,0.4502,-0.3199,0.0350,-90.30],[11.47,-35.42,66.01,63.21,-0.00,50.78,54.58,0.068,9,0.4502,-0.3199,0.0350,-90.30],[11.57,-35.42,66.01,63.21,-0.00,50.78,54.58,0.074,9,0.4502,-0.3199,0.0350,-90.30],[11.67,-35.42,66.01,63.21,-0.00,50.78,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[11.77,-35.42,65.89,63.24,0.00,50.87,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[11.87,-35.42,65.55,63.32,0.00,51.14,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[11.97,-35.42,64.97,63.45,0.00,51.58,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.07,-35.42,64.19,63.59,0.00,52.22,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.17,-35.42,63.19,63.74,0.00,53.07,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.27,-35.42,62.10,63.84,0.00,54.05,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.37,-35.42,61.05,63.89,0.00,55.07,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.47,-35.42,60.02,63.87,0.00,56.11,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.57,-35.42,59.01,63.79,0.00,57.19,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.67,-35.42,58.04,63.66,0.00,58.30,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.77,-35.42,57.10,63.46,0.00,59.45,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.87,-35.42,56.18,63.20,0.00,60.62,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[12.97,-35.42,55.38,62.91,0.00,61.71,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[13.07,-35.42,54.78,62.66,0.00,62.57,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[13.17,-35.42,54.36,62.45,0.00,63.19,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[13.27,-35.42,54.11,62.32,0.00,63.57,54.58,0.080,10,0.4502,-0.3199,0.0350,-90.30],[13.37,-35.42,54.03,62.28,0.00,63.69,54.58,0.080,11,0.4502,-0.3199,0.0350,-90.30]]},
{real:[0.200,0.160,-60.0],seen:[0.2000,0.1602,-58.95,0.1014,0.0503,0.0598],ok:1,steps:[[3,"straight in joint space",1.94],[4,"straight line, 12 IK solutions",1.70],[5,"fingers closed",0.50],[6,"straight line, 12 IK solutions",1.70],[7,"RRT-Connect, 3 pieces",3.86],[8,"straight line, 12 IK solutions",1.70],[9,"fingers opened",0.50],[10,"straight line, 12 IK solutions",1.70]],pts:"797,531,-2,0;797,503,0,0;797,478,-2,0;796,449,1,0;796,422,2,0;796,396,1,0;798,371,-3,0;797,344,-1,0;795,315,4,0;797,290,-1,0;795,262,3,0;797,237,-1,0;797,210,-1,0;797,184,-1,0;796,156,2,0;796,130,1,0;797,103,0,0;799,77,-5,0;797,50,-1,0;795,23,3,0;796,-3,2,0;796,-30,1,0;795,-56,3,0;796,-83,1,0;797,-110,-1,0;796,-136,2,0;797,-163,0,0;796,-189,3,0;797,-217,-2,0;797,-244,-1,0;797,-270,0,0;796,-296,1,0;797,-323,0,0;796,-349,2,0;796,-376,3,0;796,-402,2,0;797,-430,-1,0;796,-456,1,0;797,-483,0,0;797,-511,-1,0;770,530,-1,0;769,502,2,0;769,476,2,0;769,449,3,0;770,423,1,0;769,396,2,0;770,370,1,0;771,345,-4,0;770,316,1,0;769,290,1,0;771,264,-2,0;769,236,2,0;770,210,0,0;770,183,1,0;771,157,-1,0;770,130,-1,0;769,103,2,0;770,77,1,0;769,50,1,0;769,23,3,0;771,-3,-1,0;771,-30,-2,0;770,-57,-1,0;770,-83,0,0;771,-110,-3,0;768,-136,6,0;770,-163,0,0;770,-190,-1,0;770,-217,0,0;769,-243,2,0;770,-270,-1,0;770,-297,-1,0;771,-324,-4,0;770,-350,1,0;770,-376,1,0;769,-403,2,0;769,-429,3,0;770,-456,1,0;771,-484,-2,0;771,-511,-1,0;744,531,-2,0;744,505,-3,0;743,476,1,0;743,449,1,0;743,423,1,0;744,397,-2,0;744,370,-1,0;743,343,1,0;743,316,1,0;743,290,1,0;742,263,2,0;744,237,-1,0;742,209,3,0;744,183,-1,0;743,156,1,0;742,130,3,0;743,103,1,0;743,77,2,0;744,50,-1,0;743,23,1,0;743,-3,0,0;743,-30,2,0;742,-56,3,0;744,-83,-1,0;743,-110,0,0;743,-137,0,0;744,-163,-1,0;743,-190,0,0;744,-217,-2,0;743,-243,2,0;743,-269,2,0;743,-297,0,0;744,-324,-1,0;744,-350,-1,0;744,-377,-2,0;743,-403,0,0;744,-431,-1,0;743,-456,2,0;744,-484,-1,0;743,-509,2,0;718,533,-5,0;717,504,0,0;716,476,2,0;717,450,-1,0;715,422,4,0;717,397,-1,0;716,370,1,0;717,343,0,0;716,316,2,0;717,291,-2,0;718,264,-4,0;716,236,1,0;717,210,-1,0;717,183,0,0;717,157,0,0;716,130,1,0;717,103,-1,0;717,77,-2,0;716,50,3,0;717,23,0,0;716,-3,1,0;716,-30,2,0;717,-57,-1,0;716,-83,2,0;717,-110,0,0;718,-137,-4,0;716,-163,1,0;716,-190,1,0;717,-217,0,0;717,-244,-2,0;716,-269,2,0;716,-296,1,0;716,-323,2,0;717,-350,-1,0;716,-376,1,0;717,-403,1,0;717,-430,-1,0;716,-456,1,0;717,-483,0,0;717,-511,-1,0;689,529,2,0;689,502,4,0;689,476,2,0;689,449,2,0;690,424,-1,0;689,396,2,0;689,369,2,0;690,343,0,0;690,317,0,0;691,291,-2,0;690,263,1,0;689,236,2,0;690,210,-2,0;689,183,3,0;690,157,-1,0;690,130,2,0;690,103,1,0;689,76,3,0;690,50,0,0;690,23,0,0;689,-3,3,0;690,-30,1,0;691,-57,-4,0;690,-83,-1,0;689,-110,3,0;690,-136,2,0;690,-163,-1,0;691,-191,-4,0;691,-217,-2,0;690,-243,-1,0;689,-270,2,0;689,-296,3,0;689,-323,2,0;690,-350,1,0;690,-377,-1,0;691,-404,-2,0;689,-429,3,0;690,-456,1,0;690,-483,2,0;691,-511,-2,0;664,531,-1,0;663,503,0,0;663,476,2,0;663,450,1,0;663,424,0,0;663,395,3,0;663,369,2,0;663,343,2,0;664,317,-1,0;664,291,-2,0;664,264,-1,0;663,236,2,0;664,210,-1,0;662,183,4,0;663,156,1,0;662,130,4,0;664,104,-2,0;664,77,-1,0;664,50,-3,0;663,23,0,0;663,-3,0,0;664,-30,-3,0;664,-57,-1,0;663,-83,1,0;663,-110,0,0;663,-137,0,0;663,-163,0,0;664,-190,-1,0;664,-217,-2,0;663,-243,1,0;663,-270,0,0;665,-298,-5,0;663,-323,1,0;663,-350,1,0;664,-377,-2,0;664,-404,-1,0;663,-429,2,0;664,-458,-3,0;664,-485,-3,0;663,-510,0,0;636,529,2,0;637,503,0,0;637,477,0,0;637,451,-2,0;637,424,-1,0;637,397,-1,0;637,370,-1,0;636,343,1,0;637,316,1,0;637,291,-2,0;636,263,1,0;637,237,-3,0;637,211,-3,0;636,183,2,0;637,157,-1,0;638,131,-4,0;636,103,1,0;636,77,2,0;636,50,1,0;636,23,1,0;637,-3,-3,0;636,-30,1,0;638,-57,-4,0;636,-83,2,0;636,-110,3,0;637,-137,-1,0;637,-164,-2,0;636,-190,3,0;637,-217,0,0;637,-243,1,0;637,-271,-3,0;637,-297,0,0;636,-322,3,0;636,-349,3,0;637,-377,-1,0;636,-402,3,0;637,-430,0,0;637,-457,-1,0;637,-484,0,0;637,-511,-2,0;610,531,-2,0;610,504,-2,0;610,476,1,0;610,450,-1,0;610,424,-1,0;609,395,3,0;610,371,-2,0;611,345,-5,0;610,317,-1,0;610,290,1,0;609,263,2,0;610,237,0,0;610,210,-2,0;610,183,0,0;611,157,-4,0;610,130,1,0;611,104,-3,0;611,77,-5,0;610,50,1,0;610,23,-1,0;610,-3,2,0;610,-30,0,0;610,-57,0,0;610,-83,2,0;610,-110,0,0;610,-137,-2,0;610,-163,2,0;610,-190,-1,0;611,-217,-4,0;610,-243,0,0;610,-270,-1,0;610,-297,-2,0;610,-323,2,0;610,-350,0,0;610,-377,-2,0;610,-404,-1,0;610,-431,-2,0;609,-455,4,0;611,-486,-5,0;610,-510,-1,0;584,531,-2,0;583,503,1,0;584,478,-3,0;583,450,0,0;583,423,1,0;583,396,0,0;583,369,2,0;583,343,1,0;583,316,1,0;583,290,-1,0;584,264,-1,0;583,236,3,0;584,210,-1,0;584,184,-3,0;583,156,2,0;584,130,-2,0;584,104,-3,0;583,77,-1,0;584,50,-3,0;583,23,1,0;583,-3,-1,0;583,-30,2,0;583,-57,0,0;583,-83,2,0;583,-110,-1,0;584,-137,-1,0;583,-163,3,0;583,-190,1,0;583,-217,1,0;583,-243,1,0;582,-269,5,0;583,-297,0,0;583,-323,0,0;583,-349,2,0;583,-376,1,0;583,-402,4,0;584,-431,-1,0;583,-456,1,0;583,-483,0,0;583,-510,1,0;557,530,-1,0;557,504,-1,0;556,475,3,0;557,452,-4,0;557,423,0,0;557,397,0,0;557,370,1,0;556,343,2,0;557,316,1,0;556,289,2,0;557,263,1,0;556,236,3,0;557,210,-1,0;557,183,0,0;557,157,0,0;557,130,-1,0;557,103,0,0;557,77,-1,0;556,50,3,0;557,23,-3,0;557,-3,-2,0;557,-30,-3,0;557,-57,0,0;557,-83,0,0;556,-110,2,0;557,-137,0,0;556,-163,1,0;557,-190,0,0;557,-217,-1,0;556,-243,3,0;556,-270,1,0;557,-297,0,0;557,-325,-4,0;557,-351,-2,0;557,-379,-5,0;557,-403,0,0;557,-431,-3,0;557,-457,0,0;556,-482,2,0;557,-511,-2,0;530,529,2,0;530,504,0,0;530,477,0,0;530,450,0,0;530,424,-1,0;530,398,-2,0;530,369,1,0;530,343,1,0;530,316,2,0;530,289,2,0;530,264,-2,0;530,237,-1,0;530,210,-2,0;530,184,-2,0;530,157,-1,0;530,130,-2,0;531,104,-6,0;530,77,1,0;530,50,0,0;530,23,-1,0;530,-3,0,0;530,-30,-4,0;530,-57,0,0;530,-83,3,0;530,-110,-2,0;530,-137,-2,0;530,-164,-3,0;530,-190,1,0;530,-217,-1,0;530,-243,2,0;530,-269,2,0;530,-296,2,0;530,-323,2,0;530,-350,0,0;530,-378,-3,0;530,-404,-3,0;530,-430,0,0;530,-455,3,0;530,-483,1,0;530,-510,0,0;503,530,0,0;503,502,3,0;503,477,0,0;503,450,0,0;503,423,0,0;503,396,1,0;503,369,2,0;503,343,1,0;503,316,2,0;503,289,3,0;503,263,3,0;503,237,-1,0;503,210,2,0;504,184,-5,0;503,157,-2,0;503,130,0,0;503,103,-1,0;503,77,-1,0;503,50,2,0;503,23,0,0;503,-3,1,0;503,-30,0,0;503,-57,-1,0;503,-83,0,0;503,-110,2,0;503,-137,-1,0;503,-163,0,0;503,-190,1,0;503,-217,-1,0;503,-243,0,0;503,-270,1,0;503,-297,0,0;503,-322,5,0;503,-350,-1,0;504,-378,-4,0;503,-404,-1,0;503,-430,-1,0;504,-458,-2,0;503,-482,2,0;503,-508,4,0;477,531,-2,0;477,503,1,0;477,478,-2,0;477,450,0,0;477,424,-1,0;477,398,-3,0;477,370,0,0;477,343,1,0;477,316,1,0;477,290,-1,0;477,263,0,0;477,236,2,0;477,210,0,0;477,184,-2,0;477,157,1,0;477,130,2,0;477,103,2,0;476,76,2,0;477,50,-5,0;477,23,-2,0;476,-3,3,0;477,-30,1,0;477,-57,2,0;477,-83,1,0;477,-110,-3,0;477,-137,0,0;477,-164,-2,0;477,-190,0,0;477,-217,-1,0;477,-243,2,0;477,-270,2,0;476,-296,3,0;477,-324,-1,0;476,-349,3,0;477,-376,2,0;477,-406,-6,0;477,-430,-1,0;477,-457,-1,0;477,-484,-2,0;477,-511,-1,0;450,530,0,0;450,503,0,0;450,477,-1,0;450,449,2,0;450,423,1,0;450,397,0,0;450,370,0,0;450,344,-3,0;450,316,1,0;450,290,1,0;450,263,1,0;450,237,0,0;450,209,4,0;450,183,0,0;450,157,0,0;450,130,-2,0;450,104,-2,0;450,77,0,0;450,50,0,0;450,23,-3,0;450,-3,-2,0;450,-30,0,0;450,-57,-3,0;450,-83,1,0;450,-109,6,0;450,-137,0,0;450,-164,-2,0;450,-190,0,0;450,-217,-1,0;450,-243,0,0;450,-270,2,0;450,-296,2,0;450,-324,-1,0;450,-350,-1,0;450,-376,1,0;450,-403,1,0;450,-429,2,0;450,-456,0,0;450,-484,-2,0;450,-510,0,0;423,530,0,0;423,506,-5,0;423,475,3,0;423,451,-2,0;423,424,-1,0;423,396,1,0;423,370,1,0;423,344,-1,0;423,317,-1,0;423,289,2,0;416,184,301,1;416,166,298,1;416,147,302,1;416,129,298,1;416,109,302,1;416,91,301,1;416,72,303,1;416,54,301,1;416,35,295,1;416,16,304,1;416,-2,299,1;416,-21,300,1;416,-39,304,1;416,-58,301,1;416,-77,302,1;416,-96,301,1;416,-114,303,1;416,-132,304,1;416,-152,300,1;416,-170,300,1;416,-189,300,1;423,-297,-1,0;423,-323,2,0;423,-350,-1,0;423,-377,-2,0;423,-404,-2,0;423,-429,3,0;423,-456,1,0;423,-484,-1,0;423,-511,-1,0;397,531,-3,0;397,504,-2,0;397,477,0,0;397,449,2,0;397,422,3,0;397,398,-3,0;397,371,-2,0;397,344,-3,0;397,317,0,0;397,291,-2,0;398,184,302,1;398,166,298,1;398,147,300,1;398,128,302,1;398,109,302,1;398,91,303,1;398,72,301,1;398,54,294,1;398,35,302,1;398,16,300,1;398,-2,301,1;398,-21,297,1;398,-40,298,1;398,-58,302,1;398,-77,303,1;398,-96,299,1;398,-114,301,1;398,-133,298,1;398,-151,303,1;398,-171,298,1;398,-188,302,1;397,-296,1,0;397,-323,1,0;397,-349,2,0;397,-376,2,0;397,-403,1,0;397,-429,2,0;397,-456,1,0;397,-483,0,0;397,-509,3,0;370,530,0,0;370,504,-2,0;370,477,0,0;370,449,1,0;370,423,1,0;370,396,1,0;370,370,-1,0;370,343,0,0;370,317,-1,0;370,290,0,0;379,185,296,1;379,165,304,1;379,147,301,1;379,129,299,1;379,110,298,1;379,91,303,1;379,72,300,1;379,53,303,1;379,35,298,1;379,16,299,1;379,-2,302,1;379,-21,299,1;379,-40,299,1;379,-58,299,1;379,-77,298,1;379,-96,299,1;379,-114,301,1;379,-134,296,1;379,-152,300,1;379,-170,302,1;379,-189,299,1;370,-297,-2,0;370,-324,-1,0;370,-350,1,0;370,-377,0,0;370,-404,-2,0;370,-430,1,0;370,-457,-2,0;370,-483,1,0;370,-508,3,0;343,529,3,0;343,504,-1,0;343,478,-3,0;343,451,-3,0;343,425,-3,0;343,397,0,0;343,369,2,0;343,342,3,0;343,317,0,0;343,290,0,0;360,184,302,1;360,165,301,1;360,147,299,1;360,128,301,1;360,110,300,1;360,91,300,1;360,72,301,1;360,54,300,1;360,35,299,1;360,16,303,1;360,-2,300,1;360,-21,300,1;360,-40,302,1;360,-58,300,1;360,-77,302,1;360,-96,300,1;360,-114,303,1;360,-133,300,1;360,-152,299,1;360,-171,296,1;360,-189,300,1;343,-297,0,0;343,-324,-1,0;343,-351,-2,0;343,-376,1,0;343,-402,2,0;344,-429,3,0;343,-456,2,0;343,-484,-2,0;343,-510,-1,0;317,529,3,0;317,503,1,0;317,475,3,0;317,451,-1,0;317,423,0,0;317,395,3,0;317,369,2,0;317,343,0,0;316,318,-4,0;317,290,0,0;342,185,299,1;341,167,296,1;342,147,301,1;341,129,298,1;342,109,302,1;342,90,306,1;342,72,299,1;342,53,303,1;342,35,300,1;341,16,297,1;341,-2,298,1;342,-21,299,1;342,-40,301,1;342,-58,301,1;342,-77,299,1;342,-96,299,1;342,-114,300,1;341,-133,297,1;342,-152,300,1;341,-171,298,1;342,-188,305,1;317,-297,0,0;316,-324,-3,0;317,-350,-1,0;317,-377,0,0;317,-404,-2,0;317,-430,0,0;317,-457,-1,0;317,-483,1,0;317,-510,1,0;290,531,-2,0;290,504,-1,0;290,477,-2,0;290,451,-1,0;290,423,1,0;290,398,-3,0;290,370,0,0;290,343,1,0;290,316,3,0;290,290,1,0;323,184,300,1;323,165,301,1;323,147,299,1;323,129,297,1;323,110,301,1;323,91,297,1;323,73,298,1;323,54,301,1;323,35,303,1;323,16,300,1;323,-2,300,1;323,-21,299,1;323,-40,299,1;323,-58,302,1;323,-77,301,1;323,-96,298,1;323,-115,298,1;323,-133,299,1;323,-152,299,1;323,-171,299,1;323,-189,300,1;290,-296,1,0;290,-322,3,0;290,-350,0,0;290,-376,2,0;290,-403,0,0;290,-429,3,0;290,-456,0,0;290,-485,-3,0;290,-510,0,0;263,531,-1,0;264,502,2,0;263,477,-1,0;263,450,-1,0;264,422,4,0;263,397,0,0;263,370,1,0;263,345,-4,0;263,317,-1,0;263,291,-3,0;304,184,301,1;304,165,301,1;304,147,300,1;304,129,297,1;304,110,297,1;305,91,302,1;304,72,299,1;305,54,302,1;305,35,303,1;305,16,302,1;304,-2,295,1;305,-21,301,1;304,-40,297,1;304,-58,299,1;304,-77,296,1;304,-96,300,1;304,-114,300,1;304,-133,299,1;304,-152,297,1;304,-170,300,1;304,-189,300,1;264,-296,2,0;263,-324,-1,0;264,-349,3,0;263,-376,1,0;263,-403,1,0;263,-431,-1,0;263,-457,-1,0;264,-482,2,0;263,-510,1,0;237,530,-1,0;237,502,3,0;237,477,-1,0;237,450,1,0;237,422,3,0;236,398,-3,0;236,371,-2,0;237,342,3,0;237,316,1,0;237,290,0,0;237,264,-1,0;237,236,3,0;237,210,0,0;237,183,3,0;236,157,-2,0;246,129,58,2;242,126,33,2;236,104,-2,0;237,77,2,0;237,50,-1,0;237,23,1,0;236,-3,-3,0;237,-30,2,0;237,-57,1,0;237,-83,0,0;237,-110,3,0;237,-137,0,0;236,-164,-4,0;237,-190,0,0;237,-217,0,0;237,-243,-1,0;236,-271,-3,0;236,-298,-4,0;237,-323,2,0;237,-350,1,0;237,-376,3,0;236,-404,-2,0;237,-430,0,0;236,-458,-2,0;237,-482,2,0;237,-510,0,0;240,142,56,2;241,134,63,2;240,128,61,2;238,124,48,2;231,156,44,2;233,148,55,2;234,141,60,2;234,134,62,2;234,129,58,2;234,122,59,2;230,119,37,2;228,160,61,2;228,153,62,2;227,148,58,2;227,141,59,2;228,134,64,2;228,128,62,2;228,122,61,2;226,117,50,2;221,114,23,2;210,529,1,0;210,503,0,0;210,478,-3,0;210,450,1,0;210,424,-2,0;210,396,2,0;210,370,1,0;210,343,0,0;210,316,1,0;210,290,2,0;210,264,-1,0;210,237,1,0;209,211,-3,0;221,173,58,2;221,166,58,2;222,160,61,2;222,153,62,2;221,148,56,2;221,141,60,2;221,135,58,2;221,129,58,2;222,122,62,2;221,116,60,2;217,112,37,2;211,103,4,0;210,77,2,0;210,50,0,0;210,23,-2,0;210,-3,1,0;210,-30,-2,0;210,-57,-2,0;210,-83,-1,0;210,-110,2,0;210,-137,0,0;210,-164,-1,0;210,-190,-1,0;210,-217,0,0;211,-243,3,0;210,-270,0,0;210,-297,0,0;210,-323,0,0;210,-350,-1,0;210,-376,1,0;209,-404,-3,0;210,-430,1,0;210,-456,2,0;210,-483,0,0;210,-509,2,0;214,186,52,2;215,179,59,2;215,173,58,2;215,166,60,2;215,160,58,2;215,154,59,2;215,147,61,2;215,141,60,2;215,134,62,2;215,129,57,2;215,122,58,2;216,115,64,2;214,110,56,2;208,107,25,2;209,191,61,2;209,184,63,2;208,179,57,2;209,172,61,2;210,165,63,2;209,160,62,2;208,154,56,2;209,147,62,2;208,141,57,2;209,134,62,2;209,128,60,2;209,122,62,2;208,116,56,2;208,110,57,2;205,106,40,2;203,204,60,2;202,198,59,2;203,191,61,2;202,185,59,2;203,179,60,2;203,172,62,2;202,166,59,2;202,160,59,2;203,154,60,2;203,147,60,2;203,141,60,2;203,134,62,2;202,129,57,2;203,122,61,2;203,116,60,2;202,110,59,2;184,529,2,0;183,503,0,0;184,476,2,0;183,451,-3,0;183,424,-2,0;183,397,0,0;183,370,-1,0;183,343,0,0;183,317,0,0;184,290,1,0;183,264,-2,0;183,237,-1,0;196,210,59,2;196,204,60,2;197,197,62,2;197,191,61,2;195,186,56,2;196,179,58,2;197,172,61,2;197,166,62,2;196,160,57,2;197,153,61,2;197,147,62,2;196,141,59,2;196,135,57,2;196,129,59,2;196,122,58,2;183,104,-2,0;184,76,2,0;184,50,1,0;183,23,-1,0;183,-3,-1,0;184,-30,1,0;183,-57,0,0;183,-83,0,0;184,-110,1,0;183,-137,0,0;183,-163,0,0;183,-190,-1,0;184,-216,2,0;183,-243,0,0;183,-271,-3,0;183,-297,0,0;183,-323,0,0;183,-350,-1,0;184,-376,2,0;183,-404,-1,0;183,-430,0,0;183,-458,-2,0;183,-484,-1,0;183,-511,-1,0;190,210,62,2;190,204,59,2;190,197,61,2;190,191,58,2;190,185,60,2;191,178,63,2;191,172,63,2;191,166,62,2;190,160,61,2;190,153,61,2;190,148,57,2;190,141,60,2;190,135,58,2;190,128,60,2;183,204,58,2;184,197,62,2;184,191,62,2;184,184,63,2;184,179,60,2;184,172,60,2;185,165,64,2;184,160,60,2;184,153,62,2;184,147,60,2;184,141,60,2;177,204,58,2;178,197,63,2;178,191,60,2;177,185,59,2;177,179,58,2;178,172,60,2;178,166,60,2;178,159,63,2;178,153,61,2;157,530,0,0;156,505,-2,0;157,477,0,0;158,448,4,0;157,423,2,0;157,396,2,0;157,370,0,0;157,343,1,0;156,317,-2,0;157,290,0,0;157,263,0,0;156,237,-2,0;171,197,60,2;171,192,58,2;171,185,58,2;171,179,58,2;172,172,61,2;171,166,60,2;171,160,58,2;156,157,-1,0;156,130,-2,0;157,103,0,0;156,77,-2,0;157,50,1,0;157,23,0,0;156,-3,-2,0;157,-30,1,0;156,-57,-1,0;157,-83,3,0;156,-110,-1,0;157,-137,0,0;157,-163,3,0;157,-190,2,0;156,-217,-3,0;157,-243,2,0;157,-270,1,0;156,-297,-2,0;157,-323,0,0;158,-349,3,0;156,-377,-1,0;156,-404,-1,0;156,-431,-3,0;157,-457,0,0;157,-483,1,0;157,-509,3,0;164,198,58,2;165,191,60,2;165,185,61,2;165,178,61,2;165,172,61,2;159,191,61,2;159,185,61,2;130,530,0,0;130,503,0,0;131,475,4,0;131,449,2,0;130,423,0,0;131,396,2,0;130,370,0,0;129,345,-4,0;130,317,0,0;130,290,1,0;130,263,0,0;130,237,-1,0;130,210,0,0;130,183,-1,0;130,157,0,0;129,130,-2,0;130,103,-1,0;130,77,0,0;131,50,4,0;129,23,-3,0;129,-3,-3,0;130,-30,-1,0;130,-57,-1,0;131,-83,3,0;130,-110,0,0;130,-136,2,0;129,-164,-2,0;130,-190,0,0;129,-217,-3,0;129,-244,-2,0;130,-270,0,0;130,-296,1,0;130,-324,-1,0;130,-350,1,0;130,-377,-1,0;130,-404,0,0;130,-430,1,0;130,-456,1,0;129,-484,-2,0;130,-509,1,0;103,531,-3,0;103,503,0,0;104,476,2,0;104,449,1,0;103,423,0,0;103,397,0,0;103,371,-2,0;104,343,1,0;103,317,-1,0;103,290,0,0;103,264,-1,0;104,236,3,0;102,211,-4,0;102,184,-4,0;104,156,3,0;103,130,0,0;103,103,0,0;105,76,5,0;103,50,0,0;105,23,4,0;104,-3,1,0;104,-30,2,0;103,-57,0,0;103,-83,0,0;103,-110,0,0;104,-136,2,0;104,-163,3,0;102,-191,-4,0;103,-217,-1,0;103,-243,0,0;103,-271,-2,0;103,-297,-1,0;104,-322,4,0;103,-350,-1,0;103,-378,-2,0;103,-404,-1,0;104,-429,2,0;103,-457,0,0;103,-484,-1,0;105,-508,4,0;77,529,1,0;78,502,4,0;76,478,-3,0;76,450,-1,0;77,423,0,0;77,396,2,0;77,369,2,0;76,344,-1,0;77,316,1,0;77,290,1,0;77,263,1,0;77,236,2,0;77,210,1,0;76,184,-3,0;77,157,1,0;77,130,0,0;76,103,-1,0;77,77,2,0;77,50,2,0;78,23,4,0;76,-3,-1,0;78,-30,3,0;77,-57,1,0;77,-83,2,0;76,-110,-2,0;78,-136,4,0;77,-163,0,0;78,-189,3,0;76,-217,-2,0;76,-244,-1,0;76,-271,-2,0;77,-296,1,0;77,-323,0,0;77,-350,0,0;76,-377,-2,0;76,-405,-3,0;76,-431,-3,0;76,-457,-1,0;77,-484,0,0;77,-509,2,0;50,530,1,0;49,505,-4,0;51,476,2,0;50,450,-1,0;49,424,-2,0;50,397,-1,0;51,369,2,0;51,343,2,0;51,316,3,0;50,290,1,0;51,263,3,0;50,237,-1,0;50,210,-1,0;50,183,0,0;50,157,-1,0;50,130,-1,0;51,103,2,0;50,77,0,0;50,50,1,0;51,23,2,0;50,-3,0,0;50,-30,0,0;50,-57,-1,0;51,-83,3,0;51,-110,4,0;50,-137,0,0;51,-163,2,0;52,-189,5,0;51,-216,2,0;49,-244,-2,0;51,-270,2,0;50,-297,-1,0;49,-324,-3,0;50,-350,1,0;51,-376,2,0;50,-403,0,0;51,-429,3,0;51,-456,3,0;50,-484,-1,0;51,-509,3,0;24,530,0,0;23,503,0,0;24,476,1,0;23,450,-1,0;23,424,-1,0;23,397,0,0;24,370,1,0;25,342,3,0;24,316,2,0;23,290,-2,0;24,263,1,0;22,237,-3,0;25,209,3,0;24,183,1,0;25,156,4,0;23,130,0,0;24,103,2,0;25,76,3,0;24,50,2,0;24,23,2,0;25,-3,4,0;23,-30,0,0;24,-57,3,0;23,-83,0,0;22,-110,-3,0;24,-136,2,0;22,-164,-3,0;24,-190,3,0;23,-217,0,0;23,-243,0,0;25,-269,5,0;22,-298,-4,0;24,-323,1,0;23,-351,-2,0;24,-376,1,0;23,-403,0,0;24,-430,1,0;22,-458,-3,0;23,-484,-1,0;24,-509,1,0;",tl:[[0.00,0.00,-10.00,130.00,0.00,60.00,0.00,0.080,3,0.2000,0.1600,0.0300,-60.00],[0.10,0.27,-9.80,130.02,-0.00,59.78,-0.57,0.080,3,0.2000,0.1600,0.0300,-60.00],[0.20,1.08,-9.20,130.07,-0.00,59.12,-2.29,0.080,3,0.2000,0.1600,0.0300,-60.00],[0.30,2.42,-8.20,130.17,-0.00,58.03,-5.16,0.080,3,0.2000,0.1600,0.0300,-60.00],[0.40,4.31,-6.79,130.29,-0.00,56.50,-9.17,0.080,3,0.2000,0.1600,0.0300,-60.00],[0.50,6.73,-4.99,130.46,-0.00,54.53,-14.32,0.080,3,0.2000,0.1600,0.0300,-60.00],[0.60,9.42,-2.98,130.64,-0.00,52.34,-20.05,0.080,3,0.2000,0.1600,0.0300,-60.00],[0.70,12.11,-0.98,130.83,-0.00,50.15,-25.78,0.080,3,0.2000,0.1600,0.0300,-60.00],[0.80,14.80,1.03,131.01,-0.00,47.96,-31.51,0.080,3,0.2000,0.1600,0.0300,-60.00],[0.90,17.49,3.03,131.19,-0.00,45.78,-37.24,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.00,20.19,5.04,131.38,-0.00,43.59,-42.97,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.10,22.88,7.04,131.56,-0.00,41.40,-48.70,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.20,25.57,9.05,131.74,-0.00,39.21,-54.43,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.30,28.26,11.05,131.93,-0.00,37.02,-60.16,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.40,30.95,13.06,132.11,-0.00,34.84,-65.89,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.50,33.54,14.98,132.29,-0.00,32.73,-71.40,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.60,35.62,16.54,132.43,-0.00,31.04,-75.84,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.70,37.17,17.69,132.53,-0.00,29.78,-79.13,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.80,38.18,18.44,132.60,-0.00,28.96,-81.28,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.90,38.65,18.79,132.63,-0.00,28.57,-82.28,0.080,3,0.2000,0.1600,0.0300,-60.00],[1.94,38.69,18.82,132.64,-0.00,28.54,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.04,38.69,19.02,132.68,-0.00,28.30,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.14,38.69,19.61,132.82,-0.00,27.56,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.24,38.69,20.61,133.06,-0.00,26.34,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.34,38.69,22.03,133.34,-0.00,24.63,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.44,38.69,23.89,133.66,-0.00,22.45,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.54,38.69,26.00,133.95,-0.00,20.05,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.64,38.69,28.16,134.16,-0.00,17.68,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.74,38.69,30.35,134.29,-0.00,15.36,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.84,38.69,32.57,134.35,-0.00,13.08,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[2.94,38.69,34.81,134.33,-0.00,10.86,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[3.04,38.69,37.06,134.24,-0.00,8.70,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[3.14,38.69,39.32,134.07,-0.00,6.61,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[3.24,38.69,41.36,133.85,-0.00,4.79,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[3.34,38.69,42.94,133.65,-0.00,3.41,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[3.44,38.69,44.07,133.47,-0.00,2.46,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[3.54,38.69,44.74,133.37,-0.00,1.89,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[3.64,38.69,44.97,133.33,-0.00,1.70,-82.36,0.080,4,0.2000,0.1600,0.0300,-60.00],[3.64,38.69,44.97,133.33,-0.00,1.70,-82.36,0.080,5,0.2000,0.1600,0.0300,-60.00],[3.74,38.69,44.97,133.33,-0.00,1.70,-82.36,0.074,5,0.2000,0.1600,0.0300,-60.00],[3.84,38.69,44.97,133.33,-0.00,1.70,-82.36,0.068,5,0.2000,0.1600,0.0300,-60.00],[3.94,38.69,44.97,133.33,-0.00,1.70,-82.36,0.062,5,0.2000,0.1600,0.0300,-60.00],[4.04,38.69,44.97,133.33,-0.00,1.70,-82.36,0.056,5,0.2000,0.1600,0.0300,-60.00],[4.14,38.69,44.97,133.33,-0.00,1.70,-82.36,0.050,6,0.2000,0.1600,0.0300,-60.00],[4.24,38.69,44.74,133.37,-0.00,1.89,-82.36,0.050,6,0.2000,0.1600,0.0310,-60.00],[4.34,38.69,44.07,133.47,-0.00,2.46,-82.36,0.050,6,0.2000,0.1600,0.0340,-60.00],[4.44,38.69,42.94,133.65,-0.00,3.41,-82.36,0.050,6,0.2000,0.1600,0.0390,-60.00],[4.54,38.69,41.36,133.85,-0.00,4.79,-82.36,0.050,6,0.2000,0.1600,0.0460,-60.00],[4.64,38.69,39.32,134.07,-0.00,6.61,-82.36,0.050,6,0.2000,0.1600,0.0550,-60.00],[4.74,38.69,37.06,134.24,-0.00,8.70,-82.36,0.050,6,0.2000,0.1600,0.0650,-60.00],[4.84,38.69,34.81,134.33,-0.00,10.86,-82.36,0.050,6,0.2000,0.1600,0.0750,-60.00],[4.94,38.69,32.57,134.35,-0.00,13.08,-82.36,0.050,6,0.2000,0.1600,0.0850,-60.00],[5.04,38.69,30.35,134.29,-0.00,15.36,-82.36,0.050,6,0.2000,0.1600,0.0950,-60.00],[5.14,38.69,28.16,134.16,-0.00,17.68,-82.36,0.050,6,0.2000,0.1600,0.1050,-60.00],[5.24,38.69,26.00,133.95,-0.00,20.05,-82.36,0.050,6,0.2000,0.1600,0.1150,-60.00],[5.34,38.69,23.89,133.66,-0.00,22.45,-82.36,0.050,6,0.2000,0.1600,0.1250,-60.00],[5.44,38.69,22.03,133.34,-0.00,24.63,-82.36,0.050,6,0.2000,0.1600,0.1340,-60.00],[5.54,38.69,20.61,133.06,-0.00,26.34,-82.36,0.050,6,0.2000,0.1600,0.1410,-60.00],[5.64,38.69,19.61,132.82,-0.00,27.56,-82.36,0.050,6,0.2000,0.1600,0.1460,-60.00],[5.74,38.69,19.02,132.68,-0.00,28.30,-82.36,0.050,6,0.2000,0.1600,0.1490,-60.00],[5.84,38.69,18.82,132.64,-0.00,28.54,-82.36,0.050,7,0.2000,0.1600,0.1500,-60.00],[5.94,39.09,19.00,132.41,-0.32,28.32,-81.79,0.050,7,0.2010,0.1624,0.1498,-59.89],[6.04,40.29,19.54,131.73,-1.29,27.67,-80.07,0.050,7,0.2039,0.1697,0.1491,-59.56],[6.14,42.28,20.43,130.59,-2.90,26.57,-77.21,0.050,7,0.2081,0.1824,0.1480,-59.01],[6.24,45.08,21.68,129.00,-5.16,25.04,-73.20,0.050,7,0.2126,0.2013,0.1467,-58.23],[6.34,48.67,23.29,126.96,-8.06,23.07,-68.04,0.050,7,0.2159,0.2272,0.1452,-57.18],[6.44,52.61,25.06,124.72,-11.24,20.91,-62.39,0.050,7,0.2159,0.2574,0.1437,-55.94],[6.54,55.92,26.54,122.84,-13.91,19.10,-57.65,0.050,7,0.2129,0.2838,0.1427,-54.79],[6.64,58.42,27.66,121.41,-15.93,17.73,-54.06,0.050,7,0.2085,0.3043,0.1420,-53.85],[6.74,60.12,28.42,120.44,-17.31,16.80,-51.61,0.050,7,0.2046,0.3183,0.1415,-53.17],[6.84,61.03,28.83,119.93,-18.04,16.30,-50.32,0.050,7,0.2021,0.3258,0.1413,-52.79],[6.94,61.12,28.93,119.76,-18.16,16.24,-50.13,0.050,7,0.2023,0.3273,0.1413,-52.76],[7.04,60.22,29.33,118.77,-18.08,16.63,-50.68,0.050,7,0.2105,0.3287,0.1420,-53.25],[7.14,58.28,30.19,116.63,-17.91,17.47,-51.88,0.050,7,0.2283,0.3310,0.1435,-54.31],[7.24,55.31,31.52,113.34,-17.64,18.76,-53.72,0.050,7,0.2563,0.3328,0.1459,-55.96],[7.34,51.29,33.31,108.91,-17.28,20.51,-56.21,0.050,7,0.2949,0.3316,0.1495,-58.21],[7.44,46.31,35.54,103.42,-16.83,22.67,-59.29,0.050,7,0.3435,0.3242,0.1542,-61.05],[7.54,41.12,37.86,97.69,-16.37,24.92,-62.50,0.050,7,0.3939,0.3094,0.1596,-64.04],[7.64,35.93,40.17,91.96,-15.90,27.18,-65.71,0.050,7,0.4433,0.2874,0.1653,-67.07],[7.74,30.73,42.49,86.23,-15.43,29.43,-68.92,0.050,7,0.4907,0.2584,0.1713,-70.13],[7.84,25.54,44.81,80.50,-14.97,31.68,-72.13,0.050,7,0.5350,0.2228,0.1777,-73.23],[7.94,20.35,47.12,74.77,-14.50,33.93,-75.34,0.050,7,0.5754,0.1808,0.1843,-76.35],[8.04,15.24,49.41,69.13,-14.04,36.15,-78.50,0.050,7,0.6104,0.1338,0.1910,-79.44],[8.14,10.98,51.31,64.42,-13.66,38.00,-81.13,0.050,7,0.6357,0.0909,0.1967,-82.02],[8.24,7.75,52.75,60.86,-13.37,39.40,-83.13,0.050,7,0.6520,0.0563,0.2011,-83.99],[8.34,5.56,53.72,58.45,-13.17,40.35,-84.48,0.050,7,0.6617,0.0320,0.2041,-85.32],[8.44,4.42,54.23,57.19,-13.07,40.85,-85.19,0.050,7,0.6664,0.0190,0.2057,-86.02],[8.54,4.14,54.32,56.99,-13.02,40.98,-85.40,0.050,7,0.6669,0.0158,0.2058,-86.16],[8.64,3.13,54.31,57.12,-12.69,41.56,-86.42,0.050,7,0.6643,0.0043,0.2038,-86.38],[8.74,0.98,54.29,57.41,-11.98,42.80,-88.59,0.050,7,0.6582,-0.0196,0.1998,-86.80],[8.84,-2.30,54.27,57.85,-10.90,44.68,-91.91,0.050,7,0.6471,-0.0551,0.1938,-87.35],[8.94,-6.71,54.24,58.44,-9.45,47.22,-96.37,0.050,7,0.6290,-0.1006,0.1864,-87.95],[9.04,-12.17,54.19,59.17,-7.66,50.35,-101.89,0.050,7,0.6022,-0.1529,0.1782,-88.55],[9.14,-17.83,54.15,59.93,-5.79,53.60,-107.62,0.050,7,0.5699,-0.2021,0.1707,-89.09],[9.24,-23.40,54.11,60.67,-3.96,56.81,-113.26,0.050,7,0.5345,-0.2452,0.1644,-89.64],[9.34,-28.05,54.07,61.29,-2.42,59.48,-117.97,0.050,7,0.5028,-0.2772,0.1601,-90.14],[9.44,-31.57,54.05,61.76,-1.27,61.50,-121.53,0.050,7,0.4779,-0.2989,0.1574,-90.56],[9.54,-33.96,54.03,62.08,-0.48,62.87,-123.94,0.050,7,0.4606,-0.3124,0.1559,-90.86],[9.64,-35.21,54.02,62.25,-0.07,63.59,-125.21,0.050,7,0.4514,-0.3191,0.1551,-91.03],[9.70,-35.42,54.02,62.28,0.00,63.71,-125.42,0.050,8,0.4499,-0.3202,0.1550,-91.05],[9.80,-35.42,54.10,62.32,0.00,63.58,-125.42,0.050,8,0.4499,-0.3202,0.1540,-91.05],[9.90,-35.42,54.35,62.44,0.00,63.21,-125.42,0.050,8,0.4499,-0.3202,0.1510,-91.05],[10.00,-35.42,54.77,62.65,0.00,62.58,-125.42,0.050,8,0.4499,-0.3202,0.1460,-91.05],[10.10,-35.42,55.37,62.91,0.00,61.72,-125.42,0.050,8,0.4499,-0.3202,0.1390,-91.05],[10.20,-35.42,56.17,63.19,0.00,60.64,-125.42,0.050,8,0.4499,-0.3202,0.1300,-91.05],[10.30,-35.42,57.08,63.45,0.00,59.46,-125.42,0.050,8,0.4499,-0.3202,0.1200,-91.05],[10.40,-35.42,58.03,63.65,0.00,58.32,-125.42,0.050,8,0.4499,-0.3202,0.1100,-91.05],[10.50,-35.42,59.00,63.79,0.00,57.20,-125.42,0.050,8,0.4499,-0.3202,0.1000,-91.05],[10.60,-35.42,60.01,63.87,0.00,56.12,-125.42,0.050,8,0.4499,-0.3202,0.0900,-91.05],[10.70,-35.42,61.04,63.89,0.00,55.08,-125.42,0.050,8,0.4499,-0.3202,0.0800,-91.05],[10.80,-35.42,62.09,63.84,0.00,54.06,-125.42,0.050,8,0.4499,-0.3202,0.0700,-91.05],[10.90,-35.42,63.18,63.74,0.00,53.09,-125.42,0.050,8,0.4499,-0.3202,0.0600,-91.05],[11.00,-35.42,64.17,63.59,0.00,52.24,-125.42,0.050,8,0.4499,-0.3202,0.0510,-91.05],[11.10,-35.42,64.96,63.45,0.00,51.59,-125.42,0.050,8,0.4499,-0.3202,0.0440,-91.05],[11.20,-35.42,65.53,63.32,0.00,51.15,-125.42,0.050,8,0.4499,-0.3202,0.0390,-91.05],[11.30,-35.42,65.88,63.24,0.00,50.88,-125.42,0.050,8,0.4499,-0.3202,0.0360,-91.05],[11.40,-35.42,65.99,63.22,0.00,50.79,-125.42,0.050,9,0.4499,-0.3202,0.0350,-91.05],[11.50,-35.42,65.99,63.22,0.00,50.79,-125.42,0.056,9,0.4499,-0.3202,0.0350,-91.05],[11.60,-35.42,65.99,63.22,0.00,50.79,-125.42,0.062,9,0.4499,-0.3202,0.0350,-91.05],[11.70,-35.42,65.99,63.22,0.00,50.79,-125.42,0.068,9,0.4499,-0.3202,0.0350,-91.05],[11.80,-35.42,65.99,63.22,0.00,50.79,-125.42,0.074,9,0.4499,-0.3202,0.0350,-91.05],[11.90,-35.42,65.99,63.22,0.00,50.79,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.00,-35.42,65.88,63.24,0.00,50.88,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.10,-35.42,65.53,63.32,0.00,51.15,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.20,-35.42,64.96,63.45,0.00,51.59,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.30,-35.42,64.17,63.59,0.00,52.24,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.40,-35.42,63.18,63.74,0.00,53.09,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.50,-35.42,62.09,63.84,0.00,54.06,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.60,-35.42,61.04,63.89,0.00,55.08,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.70,-35.42,60.01,63.87,0.00,56.12,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.80,-35.42,59.00,63.79,0.00,57.20,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[12.90,-35.42,58.03,63.65,0.00,58.32,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[13.00,-35.42,57.08,63.45,0.00,59.46,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[13.10,-35.42,56.17,63.19,0.00,60.64,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[13.20,-35.42,55.37,62.91,0.00,61.72,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[13.30,-35.42,54.77,62.65,0.00,62.58,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[13.40,-35.42,54.35,62.44,0.00,63.21,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[13.50,-35.42,54.10,62.32,0.00,63.58,-125.42,0.080,10,0.4499,-0.3202,0.0350,-91.05],[13.60,-35.42,54.02,62.28,0.00,63.71,-125.42,0.080,11,0.4499,-0.3202,0.0350,-91.05]]},
{real:[0.250,0.050,0.0],seen:[0.2337,0.0502,0.14,0.0635,0.0442,0.0598],ok:0,steps:[[3,"straight in joint space",1.07],[4,"straight line, 12 IK solutions",1.70],[5,"fingers closed",0.50],[6,"failed: the line hits held box and crate",0]],pts:"797,531,-2,0;797,503,0,0;797,478,-2,0;796,449,1,0;796,422,2,0;796,396,1,0;798,371,-3,0;797,344,-1,0;795,315,4,0;797,290,-1,0;795,262,3,0;797,237,-1,0;797,210,-1,0;797,184,-1,0;796,156,2,0;796,130,1,0;797,103,0,0;799,77,-5,0;797,50,-1,0;795,23,3,0;796,-3,2,0;796,-30,1,0;795,-56,3,0;796,-83,1,0;797,-110,-1,0;796,-136,2,0;797,-163,0,0;796,-189,3,0;797,-217,-2,0;797,-244,-1,0;797,-270,0,0;796,-296,1,0;797,-323,0,0;796,-349,2,0;796,-376,3,0;796,-402,2,0;797,-430,-1,0;796,-456,1,0;797,-483,0,0;797,-511,-1,0;770,530,-1,0;769,502,2,0;769,476,2,0;769,449,3,0;770,423,1,0;769,396,2,0;770,370,1,0;771,345,-4,0;770,316,1,0;769,290,1,0;771,264,-2,0;769,236,2,0;770,210,0,0;770,183,1,0;771,157,-1,0;770,130,-1,0;769,103,2,0;770,77,1,0;769,50,1,0;769,23,3,0;771,-3,-1,0;771,-30,-2,0;770,-57,-1,0;770,-83,0,0;771,-110,-3,0;768,-136,6,0;770,-163,0,0;770,-190,-1,0;770,-217,0,0;769,-243,2,0;770,-270,-1,0;770,-297,-1,0;771,-324,-4,0;770,-350,1,0;770,-376,1,0;769,-403,2,0;769,-429,3,0;770,-456,1,0;771,-484,-2,0;771,-511,-1,0;744,531,-2,0;744,505,-3,0;743,476,1,0;743,449,1,0;743,423,1,0;744,397,-2,0;744,370,-1,0;743,343,1,0;743,316,1,0;743,290,1,0;742,263,2,0;744,237,-1,0;742,209,3,0;744,183,-1,0;743,156,1,0;742,130,3,0;743,103,1,0;743,77,2,0;744,50,-1,0;743,23,1,0;743,-3,0,0;743,-30,2,0;742,-56,3,0;744,-83,-1,0;743,-110,0,0;743,-137,0,0;744,-163,-1,0;743,-190,0,0;744,-217,-2,0;743,-243,2,0;743,-269,2,0;743,-297,0,0;744,-324,-1,0;744,-350,-1,0;744,-377,-2,0;743,-403,0,0;744,-431,-1,0;743,-456,2,0;744,-484,-1,0;743,-509,2,0;718,533,-5,0;717,504,0,0;716,476,2,0;717,450,-1,0;715,422,4,0;717,397,-1,0;716,370,1,0;717,343,0,0;716,316,2,0;717,291,-2,0;718,264,-4,0;716,236,1,0;717,210,-1,0;717,183,0,0;717,157,0,0;716,130,1,0;717,103,-1,0;717,77,-2,0;716,50,3,0;717,23,0,0;716,-3,1,0;716,-30,2,0;717,-57,-1,0;716,-83,2,0;717,-110,0,0;718,-137,-4,0;716,-163,1,0;716,-190,1,0;717,-217,0,0;717,-244,-2,0;716,-269,2,0;716,-296,1,0;716,-323,2,0;717,-350,-1,0;716,-376,1,0;717,-403,1,0;717,-430,-1,0;716,-456,1,0;717,-483,0,0;717,-511,-1,0;689,529,2,0;689,502,4,0;689,476,2,0;689,449,2,0;690,424,-1,0;689,396,2,0;689,369,2,0;690,343,0,0;690,317,0,0;691,291,-2,0;690,263,1,0;689,236,2,0;690,210,-2,0;689,183,3,0;690,157,-1,0;690,130,2,0;690,103,1,0;689,76,3,0;690,50,0,0;690,23,0,0;689,-3,3,0;690,-30,1,0;691,-57,-4,0;690,-83,-1,0;689,-110,3,0;690,-136,2,0;690,-163,-1,0;691,-191,-4,0;691,-217,-2,0;690,-243,-1,0;689,-270,2,0;689,-296,3,0;689,-323,2,0;690,-350,1,0;690,-377,-1,0;691,-404,-2,0;689,-429,3,0;690,-456,1,0;690,-483,2,0;691,-511,-2,0;664,531,-1,0;663,503,0,0;663,476,2,0;663,450,1,0;663,424,0,0;663,395,3,0;663,369,2,0;663,343,2,0;664,317,-1,0;664,291,-2,0;664,264,-1,0;663,236,2,0;664,210,-1,0;662,183,4,0;663,156,1,0;662,130,4,0;664,104,-2,0;664,77,-1,0;664,50,-3,0;663,23,0,0;663,-3,0,0;664,-30,-3,0;664,-57,-1,0;663,-83,1,0;663,-110,0,0;663,-137,0,0;663,-163,0,0;664,-190,-1,0;664,-217,-2,0;663,-243,1,0;663,-270,0,0;665,-298,-5,0;663,-323,1,0;663,-350,1,0;664,-377,-2,0;664,-404,-1,0;663,-429,2,0;664,-458,-3,0;664,-485,-3,0;663,-510,0,0;636,529,2,0;637,503,0,0;637,477,0,0;637,451,-2,0;637,424,-1,0;637,397,-1,0;637,370,-1,0;636,343,1,0;637,316,1,0;637,291,-2,0;636,263,1,0;637,237,-3,0;637,211,-3,0;636,183,2,0;637,157,-1,0;638,131,-4,0;636,103,1,0;636,77,2,0;636,50,1,0;636,23,1,0;637,-3,-3,0;636,-30,1,0;638,-57,-4,0;636,-83,2,0;636,-110,3,0;637,-137,-1,0;637,-164,-2,0;636,-190,3,0;637,-217,0,0;637,-243,1,0;637,-271,-3,0;637,-297,0,0;636,-322,3,0;636,-349,3,0;637,-377,-1,0;636,-402,3,0;637,-430,0,0;637,-457,-1,0;637,-484,0,0;637,-511,-2,0;610,531,-2,0;610,504,-2,0;610,476,1,0;610,450,-1,0;610,424,-1,0;609,395,3,0;610,371,-2,0;611,345,-5,0;610,317,-1,0;610,290,1,0;609,263,2,0;610,237,0,0;610,210,-2,0;610,183,0,0;611,157,-4,0;610,130,1,0;611,104,-3,0;611,77,-5,0;610,50,1,0;610,23,-1,0;610,-3,2,0;610,-30,0,0;610,-57,0,0;610,-83,2,0;610,-110,0,0;610,-137,-2,0;610,-163,2,0;610,-190,-1,0;611,-217,-4,0;610,-243,0,0;610,-270,-1,0;610,-297,-2,0;610,-323,2,0;610,-350,0,0;610,-377,-2,0;610,-404,-1,0;610,-431,-2,0;609,-455,4,0;611,-486,-5,0;610,-510,-1,0;584,531,-2,0;583,503,1,0;584,478,-3,0;583,450,0,0;583,423,1,0;583,396,0,0;583,369,2,0;583,343,1,0;583,316,1,0;583,290,-1,0;584,264,-1,0;583,236,3,0;584,210,-1,0;584,184,-3,0;583,156,2,0;584,130,-2,0;584,104,-3,0;583,77,-1,0;584,50,-3,0;583,23,1,0;583,-3,-1,0;583,-30,2,0;583,-57,0,0;583,-83,2,0;583,-110,-1,0;584,-137,-1,0;583,-163,3,0;583,-190,1,0;583,-217,1,0;583,-243,1,0;582,-269,5,0;583,-297,0,0;583,-323,0,0;583,-349,2,0;583,-376,1,0;583,-402,4,0;584,-431,-1,0;583,-456,1,0;583,-483,0,0;583,-510,1,0;557,530,-1,0;557,504,-1,0;556,475,3,0;557,452,-4,0;557,423,0,0;557,397,0,0;557,370,1,0;556,343,2,0;557,316,1,0;556,289,2,0;557,263,1,0;556,236,3,0;557,210,-1,0;557,183,0,0;557,157,0,0;557,130,-1,0;557,103,0,0;557,77,-1,0;556,50,3,0;557,23,-3,0;557,-3,-2,0;557,-30,-3,0;557,-57,0,0;557,-83,0,0;556,-110,2,0;557,-137,0,0;556,-163,1,0;557,-190,0,0;557,-217,-1,0;556,-243,3,0;556,-270,1,0;557,-297,0,0;557,-325,-4,0;557,-351,-2,0;557,-379,-5,0;557,-403,0,0;557,-431,-3,0;557,-457,0,0;556,-482,2,0;557,-511,-2,0;530,529,2,0;530,504,0,0;530,477,0,0;530,450,0,0;530,424,-1,0;530,398,-2,0;530,369,1,0;530,343,1,0;530,316,2,0;530,289,2,0;530,264,-2,0;530,237,-1,0;530,210,-2,0;530,184,-2,0;530,157,-1,0;530,130,-2,0;531,104,-6,0;530,77,1,0;530,50,0,0;530,23,-1,0;530,-3,0,0;530,-30,-4,0;530,-57,0,0;530,-83,3,0;530,-110,-2,0;530,-137,-2,0;530,-164,-3,0;530,-190,1,0;530,-217,-1,0;530,-243,2,0;530,-269,2,0;530,-296,2,0;530,-323,2,0;530,-350,0,0;530,-378,-3,0;530,-404,-3,0;530,-430,0,0;530,-455,3,0;530,-483,1,0;530,-510,0,0;503,530,0,0;503,502,3,0;503,477,0,0;503,450,0,0;503,423,0,0;503,396,1,0;503,369,2,0;503,343,1,0;503,316,2,0;503,289,3,0;503,263,3,0;503,237,-1,0;503,210,2,0;504,184,-5,0;503,157,-2,0;503,130,0,0;503,103,-1,0;503,77,-1,0;503,50,2,0;503,23,0,0;503,-3,1,0;503,-30,0,0;503,-57,-1,0;503,-83,0,0;503,-110,2,0;503,-137,-1,0;503,-163,0,0;503,-190,1,0;503,-217,-1,0;503,-243,0,0;503,-270,1,0;503,-297,0,0;503,-322,5,0;503,-350,-1,0;504,-378,-4,0;503,-404,-1,0;503,-430,-1,0;504,-458,-2,0;503,-482,2,0;503,-508,4,0;477,531,-2,0;477,503,1,0;477,478,-2,0;477,450,0,0;477,424,-1,0;477,398,-3,0;477,370,0,0;477,343,1,0;477,316,1,0;477,290,-1,0;477,263,0,0;477,236,2,0;477,210,0,0;477,184,-2,0;477,157,1,0;477,130,2,0;477,103,2,0;476,76,2,0;477,50,-5,0;477,23,-2,0;476,-3,3,0;477,-30,1,0;477,-57,2,0;477,-83,1,0;477,-110,-3,0;477,-137,0,0;477,-164,-2,0;477,-190,0,0;477,-217,-1,0;477,-243,2,0;477,-270,2,0;476,-296,3,0;477,-324,-1,0;476,-349,3,0;477,-376,2,0;477,-406,-6,0;477,-430,-1,0;477,-457,-1,0;477,-484,-2,0;477,-511,-1,0;450,530,0,0;450,503,0,0;450,477,-1,0;450,449,2,0;450,423,1,0;450,397,0,0;450,370,0,0;450,344,-3,0;450,316,1,0;450,290,1,0;450,263,1,0;450,237,0,0;450,209,4,0;450,183,0,0;450,157,0,0;450,130,-2,0;450,104,-2,0;450,77,0,0;450,50,0,0;450,23,-3,0;450,-3,-2,0;450,-30,0,0;450,-57,-3,0;450,-83,1,0;450,-109,6,0;450,-137,0,0;450,-164,-2,0;450,-190,0,0;450,-217,-1,0;450,-243,0,0;450,-270,2,0;450,-296,2,0;450,-324,-1,0;450,-350,-1,0;450,-376,1,0;450,-403,1,0;450,-429,2,0;450,-456,0,0;450,-484,-2,0;450,-510,0,0;423,530,0,0;423,506,-5,0;423,475,3,0;423,451,-2,0;423,424,-1,0;423,396,1,0;423,370,1,0;423,344,-1,0;423,317,-1,0;423,289,2,0;416,184,301,1;416,166,298,1;416,147,302,1;416,129,298,1;416,109,302,1;416,91,301,1;416,72,303,1;416,54,301,1;416,35,295,1;416,16,304,1;416,-2,299,1;416,-21,300,1;416,-39,304,1;416,-58,301,1;416,-77,302,1;416,-96,301,1;416,-114,303,1;416,-132,304,1;416,-152,300,1;416,-170,300,1;416,-189,300,1;423,-297,-1,0;423,-323,2,0;423,-350,-1,0;423,-377,-2,0;423,-404,-2,0;423,-429,3,0;423,-456,1,0;423,-484,-1,0;423,-511,-1,0;397,531,-3,0;397,504,-2,0;397,477,0,0;397,449,2,0;397,422,3,0;397,398,-3,0;397,371,-2,0;397,344,-3,0;397,317,0,0;397,291,-2,0;398,184,302,1;398,166,298,1;398,147,300,1;398,128,302,1;398,109,302,1;398,91,303,1;398,72,301,1;398,54,294,1;398,35,302,1;398,16,300,1;398,-2,301,1;398,-21,297,1;398,-40,298,1;398,-58,302,1;398,-77,303,1;398,-96,299,1;398,-114,301,1;398,-133,298,1;398,-151,303,1;398,-171,298,1;398,-188,302,1;397,-296,1,0;397,-323,1,0;397,-349,2,0;397,-376,2,0;397,-403,1,0;397,-429,2,0;397,-456,1,0;397,-483,0,0;397,-509,3,0;370,530,0,0;370,504,-2,0;370,477,0,0;370,449,1,0;370,423,1,0;370,396,1,0;370,370,-1,0;370,343,0,0;370,317,-1,0;370,290,0,0;379,185,296,1;379,165,304,1;379,147,301,1;379,129,299,1;379,110,298,1;379,91,303,1;379,72,300,1;379,53,303,1;379,35,298,1;379,16,299,1;379,-2,302,1;379,-21,299,1;379,-40,299,1;379,-58,299,1;379,-77,298,1;379,-96,299,1;379,-114,301,1;379,-134,296,1;379,-152,300,1;379,-170,302,1;379,-189,299,1;370,-297,-2,0;370,-324,-1,0;370,-350,1,0;370,-377,0,0;370,-404,-2,0;370,-430,1,0;370,-457,-2,0;370,-483,1,0;370,-508,3,0;343,529,3,0;343,504,-1,0;343,478,-3,0;343,451,-3,0;343,425,-3,0;343,397,0,0;343,369,2,0;343,342,3,0;343,317,0,0;343,290,0,0;360,184,302,1;360,165,301,1;360,147,299,1;360,128,301,1;360,110,300,1;360,91,300,1;360,72,301,1;360,54,300,1;360,35,299,1;360,16,303,1;360,-2,300,1;360,-21,300,1;360,-40,302,1;360,-58,300,1;360,-77,302,1;360,-96,300,1;360,-114,303,1;360,-133,300,1;360,-152,299,1;360,-171,296,1;360,-189,300,1;343,-297,0,0;343,-324,-1,0;343,-351,-2,0;343,-376,1,0;343,-402,2,0;344,-429,3,0;343,-456,2,0;343,-484,-2,0;343,-510,-1,0;317,529,3,0;317,503,1,0;317,475,3,0;317,451,-1,0;317,423,0,0;317,395,3,0;317,369,2,0;317,343,0,0;316,318,-4,0;317,290,0,0;342,185,299,1;341,167,296,1;342,147,301,1;341,129,298,1;342,109,302,1;342,90,306,1;342,72,299,1;342,53,303,1;342,35,300,1;341,16,297,1;341,-2,298,1;342,-21,299,1;342,-40,301,1;342,-58,301,1;342,-77,299,1;342,-96,299,1;342,-114,300,1;341,-133,297,1;342,-152,300,1;341,-171,298,1;342,-188,305,1;317,-297,0,0;316,-324,-3,0;317,-350,-1,0;317,-377,0,0;317,-404,-2,0;317,-430,0,0;317,-457,-1,0;317,-483,1,0;317,-510,1,0;290,531,-2,0;290,504,-1,0;290,477,-2,0;290,451,-1,0;290,423,1,0;290,398,-3,0;290,370,0,0;290,343,1,0;290,316,3,0;290,290,1,0;323,184,300,1;323,165,301,1;323,147,299,1;323,129,297,1;323,110,301,1;323,91,297,1;323,73,298,1;323,54,301,1;323,35,303,1;323,16,300,1;323,-2,300,1;323,-21,299,1;323,-40,299,1;323,-58,302,1;323,-77,301,1;323,-96,298,1;323,-115,298,1;323,-133,299,1;323,-152,299,1;323,-171,299,1;323,-189,300,1;290,-296,1,0;290,-322,3,0;290,-350,0,0;290,-376,2,0;290,-403,0,0;290,-429,3,0;290,-456,0,0;290,-485,-3,0;290,-510,0,0;263,531,-1,0;264,502,2,0;263,477,-1,0;263,450,-1,0;264,422,4,0;263,397,0,0;263,370,1,0;263,345,-4,0;263,317,-1,0;263,291,-3,0;304,184,301,1;304,165,301,1;304,147,300,1;304,129,297,1;304,110,297,1;305,91,302,1;304,72,299,1;305,54,302,1;305,35,303,1;305,16,302,1;304,-2,295,1;305,-21,301,1;304,-40,297,1;304,-58,299,1;304,-77,296,1;304,-96,300,1;304,-114,300,1;304,-133,299,1;304,-152,297,1;304,-170,300,1;304,-189,300,1;264,-296,2,0;263,-324,-1,0;264,-349,3,0;263,-376,1,0;263,-403,1,0;263,-431,-1,0;263,-457,-1,0;264,-482,2,0;263,-510,1,0;265,72,59,2;265,66,61,2;265,60,59,2;265,53,59,2;265,47,59,2;265,41,61,2;265,34,60,2;265,28,60,2;259,72,61,2;259,66,62,2;259,60,59,2;259,53,57,2;259,47,62,2;259,41,59,2;259,34,60,2;259,28,59,2;253,72,62,2;253,66,60,2;252,60,57,2;253,53,63,2;253,47,60,2;253,41,64,2;253,34,59,2;253,28,61,2;237,530,-1,0;237,502,3,0;237,477,-1,0;237,450,1,0;237,422,3,0;236,398,-3,0;236,371,-2,0;237,342,3,0;237,316,1,0;237,290,0,0;237,264,-1,0;237,236,3,0;237,210,0,0;237,183,3,0;236,157,-2,0;237,130,4,0;236,104,-2,0;247,72,62,2;247,66,60,2;246,60,58,2;246,53,59,2;246,47,59,2;246,41,60,2;247,34,64,2;246,28,58,2;237,23,1,0;236,-3,-3,0;237,-30,2,0;237,-57,1,0;237,-83,0,0;237,-110,3,0;237,-137,0,0;236,-164,-4,0;237,-190,0,0;237,-217,0,0;237,-243,-1,0;236,-271,-3,0;236,-298,-4,0;237,-323,2,0;237,-350,1,0;237,-376,3,0;236,-404,-2,0;237,-430,0,0;236,-458,-2,0;237,-482,2,0;237,-510,0,0;240,72,60,2;240,66,61,2;240,59,61,2;240,53,58,2;240,47,61,2;240,41,57,2;240,35,59,2;240,28,60,2;234,72,62,2;234,66,62,2;234,60,58,2;233,53,56,2;234,47,59,2;235,41,64,2;234,35,58,2;234,28,58,2;228,72,61,2;228,66,61,2;227,60,59,2;228,53,61,2;227,47,58,2;227,41,58,2;228,34,60,2;228,28,63,2;210,529,1,0;210,503,0,0;210,478,-3,0;210,450,1,0;210,424,-2,0;210,396,2,0;210,370,1,0;210,343,0,0;210,316,1,0;210,290,2,0;210,264,-1,0;210,237,1,0;209,211,-3,0;210,184,-2,0;209,157,-4,0;210,130,2,0;211,103,4,0;222,72,62,2;221,66,59,2;221,60,59,2;221,53,59,2;221,47,60,2;221,41,59,2;221,35,59,2;221,28,60,2;210,23,-2,0;210,-3,1,0;210,-30,-2,0;210,-57,-2,0;210,-83,-1,0;210,-110,2,0;210,-137,0,0;210,-164,-1,0;210,-190,-1,0;210,-217,0,0;211,-243,3,0;210,-270,0,0;210,-297,0,0;210,-323,0,0;210,-350,-1,0;210,-376,1,0;209,-404,-3,0;210,-430,1,0;210,-456,2,0;210,-483,0,0;210,-509,2,0;215,72,57,2;215,66,60,2;214,60,56,2;215,53,59,2;216,47,63,2;215,41,59,2;215,35,57,2;215,28,57,2;209,72,63,2;209,66,60,2;209,60,60,2;209,53,59,2;208,47,57,2;209,41,60,2;209,34,60,2;209,28,61,2;203,72,60,2;203,66,63,2;203,59,61,2;203,53,60,2;202,47,57,2;203,41,60,2;203,34,64,2;203,28,61,2;184,529,2,0;183,503,0,0;184,476,2,0;183,451,-3,0;183,424,-2,0;183,397,0,0;183,370,-1,0;183,343,0,0;183,317,0,0;184,290,1,0;183,264,-2,0;183,237,-1,0;184,210,2,0;184,183,1,0;184,156,2,0;183,130,-2,0;183,104,-2,0;184,76,2,0;184,50,1,0;183,23,-1,0;183,-3,-1,0;184,-30,1,0;183,-57,0,0;183,-83,0,0;184,-110,1,0;183,-137,0,0;183,-163,0,0;183,-190,-1,0;184,-216,2,0;183,-243,0,0;183,-271,-3,0;183,-297,0,0;183,-323,0,0;183,-350,-1,0;184,-376,2,0;183,-404,-1,0;183,-430,0,0;183,-458,-2,0;183,-484,-1,0;183,-511,-1,0;157,530,0,0;156,505,-2,0;157,477,0,0;158,448,4,0;157,423,2,0;157,396,2,0;157,370,0,0;157,343,1,0;156,317,-2,0;157,290,0,0;157,263,0,0;156,237,-2,0;157,210,0,0;157,183,1,0;156,157,-1,0;156,130,-2,0;157,103,0,0;156,77,-2,0;157,50,1,0;157,23,0,0;156,-3,-2,0;157,-30,1,0;156,-57,-1,0;157,-83,3,0;156,-110,-1,0;157,-137,0,0;157,-163,3,0;157,-190,2,0;156,-217,-3,0;157,-243,2,0;157,-270,1,0;156,-297,-2,0;157,-323,0,0;158,-349,3,0;156,-377,-1,0;156,-404,-1,0;156,-431,-3,0;157,-457,0,0;157,-483,1,0;157,-509,3,0;130,530,0,0;130,503,0,0;131,475,4,0;131,449,2,0;130,423,0,0;131,396,2,0;130,370,0,0;129,345,-4,0;130,317,0,0;130,290,1,0;130,263,0,0;130,237,-1,0;130,210,0,0;130,183,-1,0;130,157,0,0;129,130,-2,0;130,103,-1,0;130,77,0,0;131,50,4,0;129,23,-3,0;129,-3,-3,0;130,-30,-1,0;130,-57,-1,0;131,-83,3,0;130,-110,0,0;130,-136,2,0;129,-164,-2,0;130,-190,0,0;129,-217,-3,0;129,-244,-2,0;130,-270,0,0;130,-296,1,0;130,-324,-1,0;130,-350,1,0;130,-377,-1,0;130,-404,0,0;130,-430,1,0;130,-456,1,0;129,-484,-2,0;130,-509,1,0;103,531,-3,0;103,503,0,0;104,476,2,0;104,449,1,0;103,423,0,0;103,397,0,0;103,371,-2,0;104,343,1,0;103,317,-1,0;103,290,0,0;103,264,-1,0;104,236,3,0;102,211,-4,0;102,184,-4,0;104,156,3,0;103,130,0,0;103,103,0,0;105,76,5,0;103,50,0,0;105,23,4,0;104,-3,1,0;104,-30,2,0;103,-57,0,0;103,-83,0,0;103,-110,0,0;104,-136,2,0;104,-163,3,0;102,-191,-4,0;103,-217,-1,0;103,-243,0,0;103,-271,-2,0;103,-297,-1,0;104,-322,4,0;103,-350,-1,0;103,-378,-2,0;103,-404,-1,0;104,-429,2,0;103,-457,0,0;103,-484,-1,0;105,-508,4,0;77,529,1,0;78,502,4,0;76,478,-3,0;76,450,-1,0;77,423,0,0;77,396,2,0;77,369,2,0;76,344,-1,0;77,316,1,0;77,290,1,0;77,263,1,0;77,236,2,0;77,210,1,0;76,184,-3,0;77,157,1,0;77,130,0,0;76,103,-1,0;77,77,2,0;77,50,2,0;78,23,4,0;76,-3,-1,0;78,-30,3,0;77,-57,1,0;77,-83,2,0;76,-110,-2,0;78,-136,4,0;77,-163,0,0;78,-189,3,0;76,-217,-2,0;76,-244,-1,0;76,-271,-2,0;77,-296,1,0;77,-323,0,0;77,-350,0,0;76,-377,-2,0;76,-405,-3,0;76,-431,-3,0;76,-457,-1,0;77,-484,0,0;77,-509,2,0;50,530,1,0;49,505,-4,0;51,476,2,0;50,450,-1,0;49,424,-2,0;50,397,-1,0;51,369,2,0;51,343,2,0;51,316,3,0;50,290,1,0;51,263,3,0;50,237,-1,0;50,210,-1,0;50,183,0,0;50,157,-1,0;50,130,-1,0;51,103,2,0;50,77,0,0;50,50,1,0;51,23,2,0;50,-3,0,0;50,-30,0,0;50,-57,-1,0;51,-83,3,0;51,-110,4,0;50,-137,0,0;51,-163,2,0;52,-189,5,0;51,-216,2,0;49,-244,-2,0;51,-270,2,0;50,-297,-1,0;49,-324,-3,0;50,-350,1,0;51,-376,2,0;50,-403,0,0;51,-429,3,0;51,-456,3,0;50,-484,-1,0;51,-509,3,0;24,530,0,0;23,503,0,0;24,476,1,0;23,450,-1,0;23,424,-1,0;23,397,0,0;24,370,1,0;25,342,3,0;24,316,2,0;23,290,-2,0;24,263,1,0;22,237,-3,0;25,209,3,0;24,183,1,0;25,156,4,0;23,130,0,0;24,103,2,0;25,76,3,0;24,50,2,0;24,23,2,0;25,-3,4,0;23,-30,0,0;24,-57,3,0;23,-83,0,0;22,-110,-3,0;24,-136,2,0;22,-164,-3,0;24,-190,3,0;23,-217,0,0;23,-243,0,0;25,-269,5,0;22,-298,-4,0;24,-323,1,0;23,-351,-2,0;24,-376,1,0;23,-403,0,0;24,-430,1,0;22,-458,-3,0;23,-484,-1,0;24,-509,1,0;",tl:[[0.00,0.00,-10.00,130.00,0.00,60.00,0.00,0.080,3,0.2500,0.0500,0.0300,0.00],[0.10,0.21,-9.53,130.10,-0.00,59.43,0.21,0.080,3,0.2500,0.0500,0.0300,0.00],[0.20,0.85,-8.12,130.41,-0.00,57.71,0.84,0.080,3,0.2500,0.0500,0.0300,0.00],[0.30,1.90,-5.77,130.92,-0.00,54.84,1.88,0.080,3,0.2500,0.0500,0.0300,0.00],[0.40,3.38,-2.47,131.64,-0.00,50.83,3.35,0.080,3,0.2500,0.0500,0.0300,0.00],[0.50,5.29,1.76,132.56,-0.00,45.68,5.23,0.080,3,0.2500,0.0500,0.0300,0.00],[0.60,7.39,6.43,133.58,-0.00,39.99,7.30,0.080,3,0.2500,0.0500,0.0300,0.00],[0.70,9.18,10.41,134.45,-0.00,35.14,9.07,0.080,3,0.2500,0.0500,0.0300,0.00],[0.80,10.55,13.45,135.11,-0.00,31.43,10.42,0.080,3,0.2500,0.0500,0.0300,0.00],[0.90,11.49,15.55,135.57,-0.00,28.88,11.36,0.080,3,0.2500,0.0500,0.0300,0.00],[1.00,12.01,16.71,135.82,-0.00,27.46,11.87,0.080,3,0.2500,0.0500,0.0300,0.00],[1.07,12.13,16.96,135.88,-0.00,27.16,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[1.17,12.13,17.18,135.93,-0.00,26.89,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[1.27,12.13,17.82,136.08,-0.00,26.11,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[1.37,12.13,18.88,136.32,-0.00,24.80,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[1.47,12.13,20.40,136.63,-0.00,22.97,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[1.57,12.13,22.40,136.96,-0.00,20.63,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[1.67,12.13,24.67,137.27,-0.00,18.06,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[1.77,12.13,26.99,137.49,-0.00,15.52,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[1.87,12.13,29.34,137.64,-0.00,13.03,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[1.97,12.13,31.72,137.70,-0.00,10.58,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[2.07,12.13,34.11,137.68,-0.00,8.20,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[2.17,12.13,36.52,137.58,-0.00,5.89,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[2.27,12.13,38.94,137.40,-0.00,3.66,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[2.37,12.13,41.11,137.18,-0.00,1.72,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[2.47,12.13,42.79,136.96,-0.00,0.25,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[2.57,12.13,43.99,136.77,-0.00,-0.76,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[2.67,12.13,44.70,136.66,-0.00,-1.36,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[2.77,12.13,44.94,136.62,-0.00,-1.57,11.98,0.080,4,0.2500,0.0500,0.0300,0.00],[2.77,12.13,44.94,136.62,-0.00,-1.57,11.98,0.080,5,0.2500,0.0500,0.0300,0.00],[2.87,12.13,44.94,136.62,-0.00,-1.57,11.98,0.074,5,0.2500,0.0500,0.0300,0.00],[2.97,12.13,44.94,136.62,-0.00,-1.57,11.98,0.068,5,0.2500,0.0500,0.0300,0.00],[3.07,12.13,44.94,136.62,-0.00,-1.57,11.98,0.062,5,0.2500,0.0500,0.0300,0.00],[3.17,12.13,44.94,136.62,-0.00,-1.57,11.98,0.056,5,0.2500,0.0500,0.0300,0.00],[3.27,12.13,44.94,136.62,-0.00,-1.57,11.98,0.050,12,0.2500,0.0500,0.0300,0.00]]},
{real:[0.700,0.300,30.0],seen:[0.6994,0.2999,29.37,0.1009,0.0503,0.0597],ok:0,steps:[[2,"failed: cannot reach above the box",0]],pts:"797,531,-2,0;797,503,0,0;797,478,-2,0;796,449,1,0;796,422,2,0;796,396,1,0;798,371,-3,0;797,344,-1,0;795,315,4,0;797,290,-1,0;795,262,3,0;797,237,-1,0;797,210,-1,0;797,184,-1,0;796,156,2,0;796,130,1,0;797,103,0,0;799,77,-5,0;797,50,-1,0;795,23,3,0;796,-3,2,0;796,-30,1,0;795,-56,3,0;796,-83,1,0;797,-110,-1,0;796,-136,2,0;797,-163,0,0;796,-189,3,0;797,-217,-2,0;797,-244,-1,0;797,-270,0,0;796,-296,1,0;797,-323,0,0;796,-349,2,0;796,-376,3,0;796,-402,2,0;797,-430,-1,0;796,-456,1,0;797,-483,0,0;797,-511,-1,0;754,303,61,2;770,530,-1,0;769,502,2,0;769,476,2,0;769,449,3,0;770,423,1,0;769,396,2,0;770,370,1,0;771,345,-4,0;748,317,60,2;747,310,62,2;748,304,61,2;751,301,51,2;769,290,1,0;771,264,-2,0;769,236,2,0;770,210,0,0;770,183,1,0;771,157,-1,0;770,130,-1,0;769,103,2,0;770,77,1,0;769,50,1,0;769,23,3,0;771,-3,-1,0;771,-30,-2,0;770,-57,-1,0;770,-83,0,0;771,-110,-3,0;768,-136,6,0;770,-163,0,0;770,-190,-1,0;770,-217,0,0;769,-243,2,0;770,-270,-1,0;770,-297,-1,0;771,-324,-4,0;770,-350,1,0;770,-376,1,0;769,-403,2,0;769,-429,3,0;770,-456,1,0;771,-484,-2,0;771,-511,-1,0;742,323,58,2;741,316,62,2;741,309,63,2;742,304,59,2;741,297,61,2;735,335,59,2;735,329,61,2;737,324,56,2;735,316,61,2;735,309,62,2;735,303,62,2;735,297,61,2;735,291,61,2;730,342,58,2;728,334,63,2;728,328,62,2;729,323,59,2;729,317,59,2;730,311,58,2;729,304,61,2;728,297,63,2;729,292,60,2;744,531,-2,0;744,505,-3,0;743,476,1,0;743,449,1,0;743,423,1,0;744,397,-2,0;744,370,-1,0;723,342,58,2;724,336,57,2;724,330,58,2;722,322,61,2;723,316,60,2;723,311,58,2;723,304,60,2;722,297,61,2;723,292,58,2;722,285,61,2;743,290,1,0;742,263,2,0;744,237,-1,0;742,209,3,0;744,183,-1,0;743,156,1,0;742,130,3,0;743,103,1,0;743,77,2,0;744,50,-1,0;743,23,1,0;743,-3,0,0;743,-30,2,0;742,-56,3,0;744,-83,-1,0;743,-110,0,0;743,-137,0,0;744,-163,-1,0;743,-190,0,0;744,-217,-2,0;743,-243,2,0;743,-269,2,0;743,-297,0,0;744,-324,-1,0;744,-350,-1,0;744,-377,-2,0;743,-403,0,0;744,-431,-1,0;743,-456,2,0;744,-484,-1,0;743,-509,2,0;717,335,60,2;717,329,60,2;717,323,58,2;716,316,60,2;716,310,61,2;716,303,62,2;716,298,60,2;716,291,61,2;716,284,63,2;711,330,58,2;710,322,61,2;709,316,62,2;709,309,63,2;710,304,61,2;710,298,60,2;709,291,62,2;710,285,60,2;711,280,57,2;704,329,61,2;705,323,58,2;704,317,59,2;705,311,56,2;705,305,58,2;705,298,58,2;705,293,56,2;703,284,63,2;704,279,59,2;707,275,52,2;718,533,-5,0;717,504,0,0;716,476,2,0;717,450,-1,0;715,422,4,0;717,397,-1,0;716,370,1,0;698,323,60,2;697,316,61,2;698,310,60,2;697,303,61,2;697,297,62,2;697,291,62,2;698,285,59,2;697,279,61,2;698,273,58,2;718,264,-4,0;716,236,1,0;717,210,-1,0;717,183,0,0;717,157,0,0;716,130,1,0;717,103,-1,0;717,77,-2,0;716,50,3,0;717,23,0,0;716,-3,1,0;716,-30,2,0;717,-57,-1,0;716,-83,2,0;717,-110,0,0;718,-137,-4,0;716,-163,1,0;716,-190,1,0;717,-217,0,0;717,-244,-2,0;716,-269,2,0;716,-296,1,0;716,-323,2,0;717,-350,-1,0;716,-376,1,0;717,-403,1,0;717,-430,-1,0;716,-456,1,0;717,-483,0,0;717,-511,-1,0;692,323,58,2;691,316,62,2;691,310,62,2;692,304,60,2;692,299,57,2;692,292,58,2;691,285,60,2;692,279,58,2;692,274,57,2;692,267,59,2;685,316,60,2;685,310,61,2;684,303,64,2;684,296,64,2;686,292,58,2;685,285,59,2;684,278,63,2;684,272,62,2;686,267,57,2;679,316,61,2;680,311,56,2;679,304,58,2;679,297,61,2;679,291,61,2;679,286,59,2;679,279,58,2;679,273,58,2;679,266,61,2;679,260,59,2;689,529,2,0;689,502,4,0;689,476,2,0;689,449,2,0;690,424,-1,0;689,396,2,0;689,369,2,0;690,343,0,0;673,311,57,2;672,304,61,2;673,298,60,2;673,291,60,2;674,286,56,2;673,279,58,2;673,273,58,2;673,266,60,2;672,259,62,2;677,258,45,2;690,263,1,0;689,236,2,0;690,210,-2,0;689,183,3,0;690,157,-1,0;690,130,2,0;690,103,1,0;689,76,3,0;690,50,0,0;690,23,0,0;689,-3,3,0;690,-30,1,0;691,-57,-4,0;690,-83,-1,0;689,-110,3,0;690,-136,2,0;690,-163,-1,0;691,-191,-4,0;691,-217,-2,0;690,-243,-1,0;689,-270,2,0;689,-296,3,0;689,-323,2,0;690,-350,1,0;690,-377,-1,0;691,-404,-2,0;689,-429,3,0;690,-456,1,0;690,-483,2,0;691,-511,-2,0;667,304,59,2;666,297,62,2;666,291,61,2;667,286,59,2;666,278,62,2;667,273,59,2;666,266,61,2;666,260,61,2;667,255,57,2;677,258,21,2;660,304,60,2;659,297,62,2;661,293,56,2;660,285,62,2;660,279,59,2;660,273,59,2;661,267,58,2;663,263,51,2;666,260,38,2;669,256,29,2;653,297,63,2;653,290,63,2;653,284,62,2;655,280,55,2;657,276,47,2;659,272,41,2;660,267,37,2;663,263,25,2;667,260,13,2;664,531,-1,0;663,503,0,0;663,476,2,0;663,450,1,0;663,424,0,0;663,395,3,0;663,369,2,0;663,343,2,0;648,298,59,2;648,292,58,2;649,287,54,2;652,284,43,2;654,280,34,2;657,276,26,2;659,272,18,2;661,267,10,2;664,264,-1,0;663,236,2,0;664,210,-1,0;662,183,4,0;663,156,1,0;662,130,4,0;664,104,-2,0;664,77,-1,0;664,50,-3,0;663,23,0,0;663,-3,0,0;664,-30,-3,0;664,-57,-1,0;663,-83,1,0;663,-110,0,0;663,-137,0,0;663,-163,0,0;664,-190,-1,0;664,-217,-2,0;663,-243,1,0;663,-270,0,0;665,-298,-5,0;663,-323,1,0;663,-350,1,0;664,-377,-2,0;664,-404,-1,0;663,-429,2,0;664,-458,-3,0;664,-485,-3,0;663,-510,0,0;645,296,46,2;647,292,36,2;649,288,28,2;651,284,21,2;654,280,12,2;644,296,24,2;646,292,15,2;636,529,2,0;637,503,0,0;637,477,0,0;637,451,-2,0;637,424,-1,0;637,397,-1,0;637,370,-1,0;636,343,1,0;637,316,1,0;637,291,-2,0;636,263,1,0;637,237,-3,0;637,211,-3,0;636,183,2,0;637,157,-1,0;638,131,-4,0;636,103,1,0;636,77,2,0;636,50,1,0;636,23,1,0;637,-3,-3,0;636,-30,1,0;638,-57,-4,0;636,-83,2,0;636,-110,3,0;637,-137,-1,0;637,-164,-2,0;636,-190,3,0;637,-217,0,0;637,-243,1,0;637,-271,-3,0;637,-297,0,0;636,-322,3,0;636,-349,3,0;637,-377,-1,0;636,-402,3,0;637,-430,0,0;637,-457,-1,0;637,-484,0,0;637,-511,-2,0;610,531,-2,0;610,504,-2,0;610,476,1,0;610,450,-1,0;610,424,-1,0;609,395,3,0;610,371,-2,0;611,345,-5,0;610,317,-1,0;610,290,1,0;609,263,2,0;610,237,0,0;610,210,-2,0;610,183,0,0;611,157,-4,0;610,130,1,0;611,104,-3,0;611,77,-5,0;610,50,1,0;610,23,-1,0;610,-3,2,0;610,-30,0,0;610,-57,0,0;610,-83,2,0;610,-110,0,0;610,-137,-2,0;610,-163,2,0;610,-190,-1,0;611,-217,-4,0;610,-243,0,0;610,-270,-1,0;610,-297,-2,0;610,-323,2,0;610,-350,0,0;610,-377,-2,0;610,-404,-1,0;610,-431,-2,0;609,-455,4,0;611,-486,-5,0;610,-510,-1,0;584,531,-2,0;583,503,1,0;584,478,-3,0;583,450,0,0;583,423,1,0;583,396,0,0;583,369,2,0;583,343,1,0;583,316,1,0;583,290,-1,0;584,264,-1,0;583,236,3,0;584,210,-1,0;584,184,-3,0;583,156,2,0;584,130,-2,0;584,104,-3,0;583,77,-1,0;584,50,-3,0;583,23,1,0;583,-3,-1,0;583,-30,2,0;583,-57,0,0;583,-83,2,0;583,-110,-1,0;584,-137,-1,0;583,-163,3,0;583,-190,1,0;583,-217,1,0;583,-243,1,0;582,-269,5,0;583,-297,0,0;583,-323,0,0;583,-349,2,0;583,-376,1,0;583,-402,4,0;584,-431,-1,0;583,-456,1,0;583,-483,0,0;583,-510,1,0;557,530,-1,0;557,504,-1,0;556,475,3,0;557,452,-4,0;557,423,0,0;557,397,0,0;557,370,1,0;556,343,2,0;557,316,1,0;556,289,2,0;557,263,1,0;556,236,3,0;557,210,-1,0;557,183,0,0;557,157,0,0;557,130,-1,0;557,103,0,0;557,77,-1,0;556,50,3,0;557,23,-3,0;557,-3,-2,0;557,-30,-3,0;557,-57,0,0;557,-83,0,0;556,-110,2,0;557,-137,0,0;556,-163,1,0;557,-190,0,0;557,-217,-1,0;556,-243,3,0;556,-270,1,0;557,-297,0,0;557,-325,-4,0;557,-351,-2,0;557,-379,-5,0;557,-403,0,0;557,-431,-3,0;557,-457,0,0;556,-482,2,0;557,-511,-2,0;530,529,2,0;530,504,0,0;530,477,0,0;530,450,0,0;530,424,-1,0;530,398,-2,0;530,369,1,0;530,343,1,0;530,316,2,0;530,289,2,0;530,264,-2,0;530,237,-1,0;530,210,-2,0;530,184,-2,0;530,157,-1,0;530,130,-2,0;531,104,-6,0;530,77,1,0;530,50,0,0;530,23,-1,0;530,-3,0,0;530,-30,-4,0;530,-57,0,0;530,-83,3,0;530,-110,-2,0;530,-137,-2,0;530,-164,-3,0;530,-190,1,0;530,-217,-1,0;530,-243,2,0;530,-269,2,0;530,-296,2,0;530,-323,2,0;530,-350,0,0;530,-378,-3,0;530,-404,-3,0;530,-430,0,0;530,-455,3,0;530,-483,1,0;530,-510,0,0;503,530,0,0;503,502,3,0;503,477,0,0;503,450,0,0;503,423,0,0;503,396,1,0;503,369,2,0;503,343,1,0;503,316,2,0;503,289,3,0;503,263,3,0;503,237,-1,0;503,210,2,0;504,184,-5,0;503,157,-2,0;503,130,0,0;503,103,-1,0;503,77,-1,0;503,50,2,0;503,23,0,0;503,-3,1,0;503,-30,0,0;503,-57,-1,0;503,-83,0,0;503,-110,2,0;503,-137,-1,0;503,-163,0,0;503,-190,1,0;503,-217,-1,0;503,-243,0,0;503,-270,1,0;503,-297,0,0;503,-322,5,0;503,-350,-1,0;504,-378,-4,0;503,-404,-1,0;503,-430,-1,0;504,-458,-2,0;503,-482,2,0;503,-508,4,0;477,531,-2,0;477,503,1,0;477,478,-2,0;477,450,0,0;477,424,-1,0;477,398,-3,0;477,370,0,0;477,343,1,0;477,316,1,0;477,290,-1,0;477,263,0,0;477,236,2,0;477,210,0,0;477,184,-2,0;477,157,1,0;477,130,2,0;477,103,2,0;476,76,2,0;477,50,-5,0;477,23,-2,0;476,-3,3,0;477,-30,1,0;477,-57,2,0;477,-83,1,0;477,-110,-3,0;477,-137,0,0;477,-164,-2,0;477,-190,0,0;477,-217,-1,0;477,-243,2,0;477,-270,2,0;476,-296,3,0;477,-324,-1,0;476,-349,3,0;477,-376,2,0;477,-406,-6,0;477,-430,-1,0;477,-457,-1,0;477,-484,-2,0;477,-511,-1,0;450,530,0,0;450,503,0,0;450,477,-1,0;450,449,2,0;450,423,1,0;450,397,0,0;450,370,0,0;450,344,-3,0;450,316,1,0;450,290,1,0;450,263,1,0;450,237,0,0;450,209,4,0;450,183,0,0;450,157,0,0;450,130,-2,0;450,104,-2,0;450,77,0,0;450,50,0,0;450,23,-3,0;450,-3,-2,0;450,-30,0,0;450,-57,-3,0;450,-83,1,0;450,-109,6,0;450,-137,0,0;450,-164,-2,0;450,-190,0,0;450,-217,-1,0;450,-243,0,0;450,-270,2,0;450,-296,2,0;450,-324,-1,0;450,-350,-1,0;450,-376,1,0;450,-403,1,0;450,-429,2,0;450,-456,0,0;450,-484,-2,0;450,-510,0,0;423,530,0,0;423,506,-5,0;423,475,3,0;423,451,-2,0;423,424,-1,0;423,396,1,0;423,370,1,0;423,344,-1,0;423,317,-1,0;423,289,2,0;416,184,301,1;416,166,298,1;416,147,302,1;416,129,298,1;416,109,302,1;416,91,301,1;416,72,303,1;416,54,301,1;416,35,295,1;416,16,304,1;416,-2,299,1;416,-21,300,1;416,-39,304,1;416,-58,301,1;416,-77,302,1;416,-96,301,1;416,-114,303,1;416,-132,304,1;416,-152,300,1;416,-170,300,1;416,-189,300,1;423,-297,-1,0;423,-323,2,0;423,-350,-1,0;423,-377,-2,0;423,-404,-2,0;423,-429,3,0;423,-456,1,0;423,-484,-1,0;423,-511,-1,0;397,531,-3,0;397,504,-2,0;397,477,0,0;397,449,2,0;397,422,3,0;397,398,-3,0;397,371,-2,0;397,344,-3,0;397,317,0,0;397,291,-2,0;398,184,302,1;398,166,298,1;398,147,300,1;398,128,302,1;398,109,302,1;398,91,303,1;398,72,301,1;398,54,294,1;398,35,302,1;398,16,300,1;398,-2,301,1;398,-21,297,1;398,-40,298,1;398,-58,302,1;398,-77,303,1;398,-96,299,1;398,-114,301,1;398,-133,298,1;398,-151,303,1;398,-171,298,1;398,-188,302,1;397,-296,1,0;397,-323,1,0;397,-349,2,0;397,-376,2,0;397,-403,1,0;397,-429,2,0;397,-456,1,0;397,-483,0,0;397,-509,3,0;370,530,0,0;370,504,-2,0;370,477,0,0;370,449,1,0;370,423,1,0;370,396,1,0;370,370,-1,0;370,343,0,0;370,317,-1,0;370,290,0,0;379,185,296,1;379,165,304,1;379,147,301,1;379,129,299,1;379,110,298,1;379,91,303,1;379,72,300,1;379,53,303,1;379,35,298,1;379,16,299,1;379,-2,302,1;379,-21,299,1;379,-40,299,1;379,-58,299,1;379,-77,298,1;379,-96,299,1;379,-114,301,1;379,-134,296,1;379,-152,300,1;379,-170,302,1;379,-189,299,1;370,-297,-2,0;370,-324,-1,0;370,-350,1,0;370,-377,0,0;370,-404,-2,0;370,-430,1,0;370,-457,-2,0;370,-483,1,0;370,-508,3,0;343,529,3,0;343,504,-1,0;343,478,-3,0;343,451,-3,0;343,425,-3,0;343,397,0,0;343,369,2,0;343,342,3,0;343,317,0,0;343,290,0,0;360,184,302,1;360,165,301,1;360,147,299,1;360,128,301,1;360,110,300,1;360,91,300,1;360,72,301,1;360,54,300,1;360,35,299,1;360,16,303,1;360,-2,300,1;360,-21,300,1;360,-40,302,1;360,-58,300,1;360,-77,302,1;360,-96,300,1;360,-114,303,1;360,-133,300,1;360,-152,299,1;360,-171,296,1;360,-189,300,1;343,-297,0,0;343,-324,-1,0;343,-351,-2,0;343,-376,1,0;343,-402,2,0;344,-429,3,0;343,-456,2,0;343,-484,-2,0;343,-510,-1,0;317,529,3,0;317,503,1,0;317,475,3,0;317,451,-1,0;317,423,0,0;317,395,3,0;317,369,2,0;317,343,0,0;316,318,-4,0;317,290,0,0;342,185,299,1;341,167,296,1;342,147,301,1;341,129,298,1;342,109,302,1;342,90,306,1;342,72,299,1;342,53,303,1;342,35,300,1;341,16,297,1;341,-2,298,1;342,-21,299,1;342,-40,301,1;342,-58,301,1;342,-77,299,1;342,-96,299,1;342,-114,300,1;341,-133,297,1;342,-152,300,1;341,-171,298,1;342,-188,305,1;317,-297,0,0;316,-324,-3,0;317,-350,-1,0;317,-377,0,0;317,-404,-2,0;317,-430,0,0;317,-457,-1,0;317,-483,1,0;317,-510,1,0;290,531,-2,0;290,504,-1,0;290,477,-2,0;290,451,-1,0;290,423,1,0;290,398,-3,0;290,370,0,0;290,343,1,0;290,316,3,0;290,290,1,0;323,184,300,1;323,165,301,1;323,147,299,1;323,129,297,1;323,110,301,1;323,91,297,1;323,73,298,1;323,54,301,1;323,35,303,1;323,16,300,1;323,-2,300,1;323,-21,299,1;323,-40,299,1;323,-58,302,1;323,-77,301,1;323,-96,298,1;323,-115,298,1;323,-133,299,1;323,-152,299,1;323,-171,299,1;323,-189,300,1;290,-296,1,0;290,-322,3,0;290,-350,0,0;290,-376,2,0;290,-403,0,0;290,-429,3,0;290,-456,0,0;290,-485,-3,0;290,-510,0,0;263,531,-1,0;264,502,2,0;263,477,-1,0;263,450,-1,0;264,422,4,0;263,397,0,0;263,370,1,0;263,345,-4,0;263,317,-1,0;263,291,-3,0;304,184,301,1;304,165,301,1;304,147,300,1;304,129,297,1;304,110,297,1;305,91,302,1;304,72,299,1;305,54,302,1;305,35,303,1;305,16,302,1;304,-2,295,1;305,-21,301,1;304,-40,297,1;304,-58,299,1;304,-77,296,1;304,-96,300,1;304,-114,300,1;304,-133,299,1;304,-152,297,1;304,-170,300,1;304,-189,300,1;264,-296,2,0;263,-324,-1,0;264,-349,3,0;263,-376,1,0;263,-403,1,0;263,-431,-1,0;263,-457,-1,0;264,-482,2,0;263,-510,1,0;237,530,-1,0;237,502,3,0;237,477,-1,0;237,450,1,0;237,422,3,0;236,398,-3,0;236,371,-2,0;237,342,3,0;237,316,1,0;237,290,0,0;237,264,-1,0;237,236,3,0;237,210,0,0;237,183,3,0;236,157,-2,0;237,130,4,0;236,104,-2,0;237,77,2,0;237,50,-1,0;237,23,1,0;236,-3,-3,0;237,-30,2,0;237,-57,1,0;237,-83,0,0;237,-110,3,0;237,-137,0,0;236,-164,-4,0;237,-190,0,0;237,-217,0,0;237,-243,-1,0;236,-271,-3,0;236,-298,-4,0;237,-323,2,0;237,-350,1,0;237,-376,3,0;236,-404,-2,0;237,-430,0,0;236,-458,-2,0;237,-482,2,0;237,-510,0,0;210,529,1,0;210,503,0,0;210,478,-3,0;210,450,1,0;210,424,-2,0;210,396,2,0;210,370,1,0;210,343,0,0;210,316,1,0;210,290,2,0;210,264,-1,0;210,237,1,0;209,211,-3,0;210,184,-2,0;209,157,-4,0;210,130,2,0;211,103,4,0;210,77,2,0;210,50,0,0;210,23,-2,0;210,-3,1,0;210,-30,-2,0;210,-57,-2,0;210,-83,-1,0;210,-110,2,0;210,-137,0,0;210,-164,-1,0;210,-190,-1,0;210,-217,0,0;211,-243,3,0;210,-270,0,0;210,-297,0,0;210,-323,0,0;210,-350,-1,0;210,-376,1,0;209,-404,-3,0;210,-430,1,0;210,-456,2,0;210,-483,0,0;210,-509,2,0;184,529,2,0;183,503,0,0;184,476,2,0;183,451,-3,0;183,424,-2,0;183,397,0,0;183,370,-1,0;183,343,0,0;183,317,0,0;184,290,1,0;183,264,-2,0;183,237,-1,0;184,210,2,0;184,183,1,0;184,156,2,0;183,130,-2,0;183,104,-2,0;184,76,2,0;184,50,1,0;183,23,-1,0;183,-3,-1,0;184,-30,1,0;183,-57,0,0;183,-83,0,0;184,-110,1,0;183,-137,0,0;183,-163,0,0;183,-190,-1,0;184,-216,2,0;183,-243,0,0;183,-271,-3,0;183,-297,0,0;183,-323,0,0;183,-350,-1,0;184,-376,2,0;183,-404,-1,0;183,-430,0,0;183,-458,-2,0;183,-484,-1,0;183,-511,-1,0;157,530,0,0;156,505,-2,0;157,477,0,0;158,448,4,0;157,423,2,0;157,396,2,0;157,370,0,0;157,343,1,0;156,317,-2,0;157,290,0,0;157,263,0,0;156,237,-2,0;157,210,0,0;157,183,1,0;156,157,-1,0;156,130,-2,0;157,103,0,0;156,77,-2,0;157,50,1,0;157,23,0,0;156,-3,-2,0;157,-30,1,0;156,-57,-1,0;157,-83,3,0;156,-110,-1,0;157,-137,0,0;157,-163,3,0;157,-190,2,0;156,-217,-3,0;157,-243,2,0;157,-270,1,0;156,-297,-2,0;157,-323,0,0;158,-349,3,0;156,-377,-1,0;156,-404,-1,0;156,-431,-3,0;157,-457,0,0;157,-483,1,0;157,-509,3,0;130,530,0,0;130,503,0,0;131,475,4,0;131,449,2,0;130,423,0,0;131,396,2,0;130,370,0,0;129,345,-4,0;130,317,0,0;130,290,1,0;130,263,0,0;130,237,-1,0;130,210,0,0;130,183,-1,0;130,157,0,0;129,130,-2,0;130,103,-1,0;130,77,0,0;131,50,4,0;129,23,-3,0;129,-3,-3,0;130,-30,-1,0;130,-57,-1,0;131,-83,3,0;130,-110,0,0;130,-136,2,0;129,-164,-2,0;130,-190,0,0;129,-217,-3,0;129,-244,-2,0;130,-270,0,0;130,-296,1,0;130,-324,-1,0;130,-350,1,0;130,-377,-1,0;130,-404,0,0;130,-430,1,0;130,-456,1,0;129,-484,-2,0;130,-509,1,0;103,531,-3,0;103,503,0,0;104,476,2,0;104,449,1,0;103,423,0,0;103,397,0,0;103,371,-2,0;104,343,1,0;103,317,-1,0;103,290,0,0;103,264,-1,0;104,236,3,0;102,211,-4,0;102,184,-4,0;104,156,3,0;103,130,0,0;103,103,0,0;105,76,5,0;103,50,0,0;105,23,4,0;104,-3,1,0;104,-30,2,0;103,-57,0,0;103,-83,0,0;103,-110,0,0;104,-136,2,0;104,-163,3,0;102,-191,-4,0;103,-217,-1,0;103,-243,0,0;103,-271,-2,0;103,-297,-1,0;104,-322,4,0;103,-350,-1,0;103,-378,-2,0;103,-404,-1,0;104,-429,2,0;103,-457,0,0;103,-484,-1,0;105,-508,4,0;77,529,1,0;78,502,4,0;76,478,-3,0;76,450,-1,0;77,423,0,0;77,396,2,0;77,369,2,0;76,344,-1,0;77,316,1,0;77,290,1,0;77,263,1,0;77,236,2,0;77,210,1,0;76,184,-3,0;77,157,1,0;77,130,0,0;76,103,-1,0;77,77,2,0;77,50,2,0;78,23,4,0;76,-3,-1,0;78,-30,3,0;77,-57,1,0;77,-83,2,0;76,-110,-2,0;78,-136,4,0;77,-163,0,0;78,-189,3,0;76,-217,-2,0;76,-244,-1,0;76,-271,-2,0;77,-296,1,0;77,-323,0,0;77,-350,0,0;76,-377,-2,0;76,-405,-3,0;76,-431,-3,0;76,-457,-1,0;77,-484,0,0;77,-509,2,0;50,530,1,0;49,505,-4,0;51,476,2,0;50,450,-1,0;49,424,-2,0;50,397,-1,0;51,369,2,0;51,343,2,0;51,316,3,0;50,290,1,0;51,263,3,0;50,237,-1,0;50,210,-1,0;50,183,0,0;50,157,-1,0;50,130,-1,0;51,103,2,0;50,77,0,0;50,50,1,0;51,23,2,0;50,-3,0,0;50,-30,0,0;50,-57,-1,0;51,-83,3,0;51,-110,4,0;50,-137,0,0;51,-163,2,0;52,-189,5,0;51,-216,2,0;49,-244,-2,0;51,-270,2,0;50,-297,-1,0;49,-324,-3,0;50,-350,1,0;51,-376,2,0;50,-403,0,0;51,-429,3,0;51,-456,3,0;50,-484,-1,0;51,-509,3,0;24,530,0,0;23,503,0,0;24,476,1,0;23,450,-1,0;23,424,-1,0;23,397,0,0;24,370,1,0;25,342,3,0;24,316,2,0;23,290,-2,0;24,263,1,0;22,237,-3,0;25,209,3,0;24,183,1,0;25,156,4,0;23,130,0,0;24,103,2,0;25,76,3,0;24,50,2,0;24,23,2,0;25,-3,4,0;23,-30,0,0;24,-57,3,0;23,-83,0,0;22,-110,-3,0;24,-136,2,0;22,-164,-3,0;24,-190,3,0;23,-217,0,0;23,-243,0,0;25,-269,5,0;22,-298,-4,0;24,-323,1,0;23,-351,-2,0;24,-376,1,0;23,-403,0,0;24,-430,1,0;22,-458,-3,0;23,-484,-1,0;24,-509,1,0;",tl:[[0.00,0.00,-10.00,130.00,0.00,60.00,0.00,0.080,12,0.7000,0.3000,0.0300,30.00]]}];
  var PK_STEPS = ["look", "find", "plan grasp", "approach", "descend", "close", "lift", "carry", "lower", "open", "retreat", "done", "failed"];
  var PK_NAMES = ["the box at (0.20, 0.16), turned 30°", "the box turned -60°", "the box against the crate", "the box out of reach"];
  var PK_PLACE = [0.45, -0.32, 90], PK_LOOK = 3;   // seconds of looking before the arm moves
  function pkRun(k) {
    var R = PK_RUNS[k];
    if (!R.P) { R.P = R.pts.split(";").filter(function (x) { return x; }).map(function (x) { var v = x.split(",").map(Number); return [v[0] / 1000, v[1] / 1000, v[2] / 1000, v[3]]; }); }
    return R;
  }
  function pkState(s) {
    var R = pkRun(s.run), tl = R.tl, T = tl[tl.length - 1][0], t = s.t * (T + PK_LOOK) - PK_LOOK;
    var r, step;
    if (t >= T - 1e-6 && t > -1e-6) { r = tl[tl.length - 1]; step = R.ok ? 11 : 12; }
    else if (t <= 0) { r = tl[0]; step = Math.min(2, Math.floor((t + PK_LOOK) / PK_LOOK * 3)); if (!R.ok && R.steps.length === 1 && t > -PK_LOOK / 3) step = R.steps[0][0]; }
    else {
      var k = 0; while (k < tl.length - 2 && tl[k + 1][0] <= t) k++;
      var a = tl[k], b = tl[k + 1] || a, f = b[0] > a[0] ? Math.min(1, (t - a[0]) / (b[0] - a[0])) : 0;
      r = a.map(function (x, i) { return i === 8 ? a[8] : x + f * (b[i] - x); }); step = a[8];
    }
    var see = t > -PK_LOOK * 2 / 3;   // the cloud and the box found after the first second
    return { R: R, t: t, T: T, r: r, step: step, q: r.slice(1, 7).map(function (d) { return d * Math.PI / 180; }), gap: r[7], box: [r[9], r[10], r[11], r[12]], see: see };
  }
  function pkRect(cx, cy, yaw, L, W) {
    var c = Math.cos(yaw * Math.PI / 180), s = Math.sin(yaw * Math.PI / 180);
    return [[L, W], [-L, W], [-L, -W], [L, -W]].map(function (p) { return [cx + (p[0] * c - p[1] * s) / 2, cy + (p[0] * s + p[1] * c) / 2]; });
  }
  S.pick = {
    title: "Pick and place: camera, box, grasp, carry",
    animate: true,
    aspect: 0.52,
    duration: function (s) { var R = pkRun(s.run || 0); return (R.tl[R.tl.length - 1][0] + PK_LOOK) * 1000; },
    camera3d: { position: [1.5, -1.6, 1.3], target: [0.3, -0.05, 0.2] },
    zoom: [0.6, 6],
    controls: [{ key: "run", label: "the task (0 the box at (0.20, 0.16), 1 turned -60°, 2 against the crate, 3 out of reach)", min: 0, max: 3, step: 1, value: 0 }],
    readout: function (s) {
      var A = pkState(s), R = A.R, last = R.steps[R.steps.length - 1], out = PK_NAMES[s.run] + ": <b>" + PK_STEPS[A.step] + "</b>";
      if (A.see) out += " &nbsp; seen " + R.seen[3].toFixed(3) + " x " + R.seen[4].toFixed(3) + " m, yaw " + R.seen[2].toFixed(1) + "°";
      if (A.t >= A.T) out += R.ok ? " &nbsp; placed " + (Math.hypot(A.box[0] - PK_PLACE[0], A.box[1] - PK_PLACE[1]) * 1000).toFixed(1) + " mm from the mark, in " + A.T.toFixed(2) + " s" : " &nbsp; <span class=\"over\">" + last[1] + "</span>";
      return out;
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = pkState(s), R = A.R, mono = "ui-monospace, Menlo, monospace", lw = w * 0.5, red = "#c2412d", blue = "#3b74d4";
      var u = Math.min((lw - 20) / 1.12, (h - 30) / 1.0), cx = 10 + 0.56 * u, cy = h - 20 - 0.12 * u;
      function X(p) { return cx - p[1] * u; } function Y(p) { return cy - p[0] * u; }
      function poly(P, stroke, fill, dash) { ctx.beginPath(); P.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.setLineDash(dash || []); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); } }
      poly([[-0.1, -0.55], [0.85, -0.55], [0.85, 0.55], [-0.1, 0.55]], th.line, th.dark ? "#2a2f36" : "#f2eee6");
      poly([[0.30, -0.20], [0.42, -0.20], [0.42, 0.20], [0.30, 0.20]], null, th.dark ? "#8a6a45" : "#c9a273");
      if (A.see) R.P.forEach(function (p) {
        ctx.fillStyle = p[3] === 2 ? th.accent : p[3] === 1 ? (th.dark ? "#b48a5a" : "#8f6a40") : th.dim;
        ctx.globalAlpha = p[3] ? 0.9 : 0.35; ctx.fillRect(X(p) - 1.5, Y(p) - 1.5, 3, 3);
      });
      ctx.globalAlpha = 1;
      poly(pkRect(PK_PLACE[0], PK_PLACE[1], PK_PLACE[2], 0.10, 0.05), blue, null, [4, 3]);
      poly(pkRect(A.box[0], A.box[1], A.box[3], 0.10, 0.05), th.ink, th.dark ? "#a07a50" : "#d8b585");
      if (A.see) poly(pkRect(R.seen[0], R.seen[1], R.seen[2], R.seen[3], R.seen[4]), th.accent, null, [5, 3]);
      var F = a6Frames(A.q), pts = [[0, 0, 0]].concat(F.map(function (f) { return f.p; }));
      ctx.strokeStyle = th.ink; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath();
      pts.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.stroke(); ctx.lineCap = "butt";
      ctx.fillStyle = th.ink; ctx.beginPath(); ctx.arc(X(pts[0]), Y(pts[0]), 6, 0, 7); ctx.fill();
      ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("from above: the camera's points, the box (dashed: as seen), the mark", 10, 6);
      // the steps
      var sx = lw + 30, sy = 30, rowH = Math.min(22, (h - 50) / 12);
      ctx.font = "12px " + mono;
      var how = {}; R.steps.forEach(function (st) { how[st[0]] = st; });
      for (var i = 0; i < 12; i++) {
        var y = sy + i * rowH, cur = i === A.step || (A.step === 12 && how[i] && how[i][1].indexOf("failed") === 0), info = how[i];
        var reached = A.step >= i && A.step !== 12 || (A.step === 12 && info);
        if (cur) { ctx.fillStyle = th.accent; ctx.globalAlpha = 0.18; ctx.fillRect(sx - 6, y - 3, w - sx - 4, rowH - 2); ctx.globalAlpha = 1; }
        ctx.fillStyle = cur ? th.ink : reached ? th.ink : th.dim;
        ctx.fillText(PK_STEPS[i], sx, y);
        if (info && (reached || A.t >= A.T)) { var failed = info[1].indexOf("failed") === 0; ctx.fillStyle = failed ? red : th.dim; ctx.fillText(info[1] + (info[2] ? "  " + info[2].toFixed(2) + " s" : ""), sx + 95, y); }
      }
      if (i < 12) ctx.fillText("", 0, 0);
      ctx.fillStyle = th.dim; ctx.fillText("t = " + Math.max(0, A.t).toFixed(1) + " s", sx, sy + 12 * rowH + 4);
    },
    setup3d: function (T, scene, th) {
      scene.add(makeTable(T, th));
      var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
      var crate = new T.Mesh(new Rounded(0.12, 0.40, 0.30, 2, 0.006), new T.MeshStandardMaterial({ color: 0xb98b57, roughness: 0.85 }));
      crate.position.set(0.36, 0, 0.15); crate.castShadow = crate.receiveShadow = true; scene.add(crate);
      var slat = new T.MeshStandardMaterial({ color: 0x8f6a40, roughness: 0.9 });
      [0.06, 0.15, 0.24].forEach(function (z) { var m = new T.Mesh(new T.BoxGeometry(0.126, 0.406, 0.012), slat); m.position.set(0.36, 0, z); scene.add(m); });
      var arm = makeArm6(T, th); scene.add(arm.group);
      var box = new T.Mesh(new Rounded(0.10, 0.05, 0.06, 2, 0.004), new T.MeshStandardMaterial({ color: 0xd2a86e, roughness: 0.8 })); box.castShadow = true; scene.add(box);
      var seen = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), new T.LineBasicMaterial({ color: new T.Color(th.accent) })); scene.add(seen);
      var mark = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.10, 0.05, 0.001)), new T.LineBasicMaterial({ color: new T.Color("#3b74d4") }));
      mark.position.set(PK_PLACE[0], PK_PLACE[1], 0.001); mark.rotation.z = PK_PLACE[2] * Math.PI / 180; scene.add(mark);
      // the camera, and the edges of what it sees
      var cam = new T.Group(); cam.position.set(0.40, 0, 1.0); scene.add(cam);
      var body = new T.Mesh(new T.BoxGeometry(0.06, 0.16, 0.04), new T.MeshStandardMaterial({ color: 0x2b3037, metalness: 0.4, roughness: 0.5 })); body.position.z = 0.02; cam.add(body);
      [-0.045, 0.045].forEach(function (y) { var l = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.006, 20), new T.MeshStandardMaterial({ color: 0x111111 })); l.rotation.x = Math.PI / 2; l.position.set(0, y, -0.002); cam.add(l); });
      var fr = []; [[-1, -1], [-1, 1], [1, 1], [1, -1]].forEach(function (c) { fr.push(0.40, 0, 1.0, 0.40 + c[0] * 0.4, c[1] * 0.5333, 0); });
      var fg = new T.BufferGeometry(); fg.setAttribute("position", new T.BufferAttribute(new Float32Array(fr), 3));
      var frustum = new T.LineSegments(fg, new T.LineBasicMaterial({ color: new T.Color(th.dim), transparent: true, opacity: 0.35 })); scene.add(frustum);
      var cloud = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ size: 0.009, vertexColors: true })); scene.add(cloud);
      return { arm: arm, box: box, seen: seen, cloud: cloud, key: -1, T: T, th: th };
    },
    update3d: function (h, s) {
      var A = pkState(s), R = A.R, T = h.T;
      h.arm.set(A.q); h.arm.grip(A.gap);
      h.box.position.set(A.box[0], A.box[1], A.box[2]); h.box.rotation.set(0, 0, A.box[3] * Math.PI / 180);
      h.seen.visible = A.see; h.seen.scale.set(R.seen[3], R.seen[4], R.seen[5]); h.seen.position.set(R.seen[0], R.seen[1], R.seen[5] / 2); h.seen.rotation.z = R.seen[2] * Math.PI / 180;
      if (h.key !== s.run) {
        h.key = s.run;
        var pos = [], col = [], c0 = new T.Color(h.th.dark ? 0x8a9099 : 0x9aa0a8), c1 = new T.Color(0x8f6a40), c2 = new T.Color(h.th.accent);
        R.P.forEach(function (p) { pos.push(p[0], p[1], p[2] + 0.002); var c = p[3] === 2 ? c2 : p[3] === 1 ? c1 : c0; col.push(c.r, c.g, c.b); });
        var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("color", new T.BufferAttribute(new Float32Array(col), 3));
        h.cloud.geometry.dispose(); h.cloud.geometry = g;
      }
      h.cloud.visible = A.see && A.t < 0.5;   // the cloud while looking; the real things after
    }
  };


  // ---- 15.1: balance, the inverted pendulum ----
  // balancer.hpp and balance.cpp ported: the full equations stepped every 1 ms, the controller
  // every 10 ms, LQR designed on the page by the same series and Riccati iteration.
  var BL = { base: 0.5, body: 1.0, l: 0.20, I: 1.0 * 0.4 * 0.4 / 12, roll: 0.1, most: 10, g: 9.81 };
  var BL_STRAY = [0.05, 0.2, 1, 5], BL_NAMES = ["no control", "PD on the tilt", "LQR"], BL_D = Math.PI / 180;
  function blStep(s, F, push, dt) {
    var m = BL.body, l = BL.l, c = Math.cos(s.tilt), sn = Math.sin(s.tilt);
    var a = BL.base + m, b = m * l * c, d = BL.I + m * l * l, det = a * d - b * b;
    var r0 = F + push - BL.roll * s.speed + m * l * sn * s.rate * s.rate, r1 = m * BL.g * l * sn + push * l * c;
    var acc = (d * r0 - b * r1) / det, ang = (a * r1 - b * r0) / det;
    var speed = s.speed + acc * dt, rate = s.rate + ang * dt;
    return { x: s.x + speed * dt, speed: speed, tilt: s.tilt + rate * dt, rate: rate };
  }
  function blMul(A, B) { var n = A.length, m = B[0].length, k = B.length, C = []; for (var i = 0; i < n; i++) { C.push([]); for (var j = 0; j < m; j++) { var s = 0; for (var q = 0; q < k; q++) s += A[i][q] * B[q][j]; C[i].push(s); } } return C; }
  function blT(A) { return A[0].map(function (_, j) { return A.map(function (r) { return r[j]; }); }); }
  function blAdd(A, B, f) { return A.map(function (r, i) { return r.map(function (x, j) { return x + (f === undefined ? 1 : f) * B[i][j]; }); }); }
  function blEye() { return [0, 1, 2, 3].map(function (i) { return [0, 1, 2, 3].map(function (j) { return i === j ? 1 : 0; }); }); }
  // The gains for a given "how far it may stray", as lqr() in balancer.hpp.
  function blGains(stray) {
    if (!blGains.c) blGains.c = {}; if (blGains.c[stray]) return blGains.c[stray];
    var m = BL.body, l = BL.l, a = BL.base + m, b = m * l, d = BL.I + m * l * l, det = a * d - b * b;
    var Mi = [[d / det, -b / det], [-b / det, a / det]];
    var A = [[0, 1, 0, 0], [0, -Mi[0][0] * BL.roll, Mi[0][1] * m * BL.g * l, 0], [0, 0, 0, 1], [0, -Mi[1][0] * BL.roll, Mi[1][1] * m * BL.g * l, 0]];
    var B = [[0], [Mi[0][0]], [0], [Mi[1][0]]], dt = 0.01;
    var term = blEye(), S = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], Ad = blEye();
    for (var k = 0; k < 20; k++) {
      S = blAdd(S, term, dt / (k + 1));
      term = blMul(term, A).map(function (r) { return r.map(function (x) { return x * dt / (k + 1); }); });
      Ad = blAdd(Ad, term);
    }
    var Bd = blMul(S, B), Q = [[1 / (stray * stray), 0, 0, 0], [0, 0, 0, 0], [0, 0, 1 / 0.0025, 0], [0, 0, 0, 0]], R = 0.01, P = Q;
    function gain(P) { var PB = blMul(P, Bd), s = R + blMul(blT(Bd), PB)[0][0]; return blMul(blT(PB), Ad)[0].map(function (x) { return x / s; }); }
    for (var n = 1; n <= 100000; n++) {   // the symmetric form, as in balancer.hpp
      var K = gain(P), C = blAdd(Ad, blMul(Bd, [K]), -1);
      var next = blAdd(blAdd(Q, blMul(blT([K]), [K]), R), blMul(blMul(blT(C), P), C));
      var change = 0, big = 0;
      for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { change = Math.max(change, Math.abs(next[i][j] - P[i][j])); big = Math.max(big, Math.abs(next[i][j])); }
      P = next; if (change < 1e-9 * big) break;
    }
    return (blGains.c[stray] = K);
  }
  // Ten seconds of the balancer, as simulate() in balance.cpp, a sample every 10 ms.
  function blRun(mode, tilt0, shove, stray) {
    var key = [mode, tilt0, shove, stray].join("|"); if (!blRun.c) blRun.c = {}; if (blRun.c[key]) return blRun.c[key];
    var K = blGains(stray), s = { x: 0, speed: 0, tilt: tilt0 * BL_D, rate: 0 }, F = 0, out = [], fell = -1;
    var worst = 0, most = 0, far = 0;
    for (var k = 0; k < 10000; k++) {
      var t = k * 0.001;
      if (k % 10 === 0) {
        F = mode === 1 ? 40 * s.tilt + 4 * s.rate : mode === 2 ? -(K[0] * s.x + K[1] * s.speed + K[2] * s.tilt + K[3] * s.rate) : 0;
        F = Math.min(BL.most, Math.max(-BL.most, F));
      }
      var push = t >= 0.5 && t < 0.6 ? shove : 0;
      if (k % 10 === 0) out.push({ t: t, x: s.x, speed: s.speed, tilt: s.tilt, F: F, push: push });
      s = blStep(s, F, push, 0.001);
      worst = Math.max(worst, Math.abs(s.tilt)); most = Math.max(most, Math.abs(F)); far = Math.max(far, Math.abs(s.x));
      if (Math.abs(s.tilt) > Math.PI / 2) { fell = t + 0.001; break; }
    }
    var last = out[out.length - 1];
    while (out.length < 1001) out.push({ t: out.length * 0.01, x: last.x, speed: 0, tilt: last.tilt > 0 ? Math.PI / 2 : -Math.PI / 2, F: 0, push: 0, down: true });
    if (fell < 0) out[1000] = { t: 10, x: s.x, speed: s.speed, tilt: s.tilt, F: F, push: 0 };
    return (blRun.c[key] = { R: out, fell: fell, worst: worst, most: most, far: far, end: s, K: K });
  }
  function blFix(v, d) { var t = v.toFixed(d); return /^-0\.0*$/.test(t) ? t.slice(1) : t; }   // no "-0.000"
  function blState(s) { var run = blRun(s.mode, s.tilt0, s.shove, BL_STRAY[s.stray]), k = Math.min(1000, Math.round(s.t * 1000)); return { run: run, k: k, r: run.R[k] }; }

  // A two-wheeled balancing robot: wheels 0.10 m across on an axle, a 0.40 m body standing on it.
  function makeBalancer(T, th) {
    var shell = new T.MeshStandardMaterial({ color: 0xe4e7eb, metalness: 0.15, roughness: 0.42 });
    var dark = new T.MeshStandardMaterial({ color: 0x2b3037, metalness: 0.35, roughness: 0.45 });
    var paint = new T.MeshStandardMaterial({ color: new T.Color(th.accent), metalness: 0.1, roughness: 0.5 });
    var rubber = new T.MeshStandardMaterial({ color: 0x141518, metalness: 0.0, roughness: 0.92 });
    var metal = new T.MeshStandardMaterial({ color: 0xb9bec5, metalness: 0.85, roughness: 0.3 });
    var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
    function put(parent, mesh, x, y, z) { mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; }
    var root = new T.Group(), axle = new T.Group(); axle.position.z = 0.05; root.add(axle);
    var body = new T.Group(); axle.add(body);   // turns about the axle by the tilt
    put(body, new T.Mesh(new Rounded(0.07, 0.15, 0.1, 3, 0.012), dark), 0, 0, 0.02);                // motors and gearboxes
    put(body, new T.Mesh(new Rounded(0.06, 0.13, 0.33, 4, 0.016), shell), 0, 0, 0.215);              // the body
    put(body, new T.Mesh(new Rounded(0.062, 0.132, 0.02, 3, 0.006), paint), 0, 0, 0.33);           // a band of colour
    put(body, new T.Mesh(new Rounded(0.035, 0.1, 0.12, 3, 0.01), dark), -0.035, 0, 0.17);          // battery on the back
    put(body, new T.Mesh(new Rounded(0.07, 0.14, 0.03, 3, 0.012), dark), 0, 0, 0.395);            // the top
    var imu = put(body, new T.Mesh(new T.BoxGeometry(0.012, 0.03, 0.03), paint), 0.034, 0, 0.0);   // the IMU, at the axle
    imu.castShadow = false;
    var wheels = [-1, 1].map(function (side) {
      var w = new T.Group(); w.position.y = side * 0.1; axle.add(w);
      var tyre = put(w, new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.028, 40), rubber), 0, 0, 0);
      put(w, new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.03, 6), metal), 0, 0, 0);   // six-sided, so the turning shows
      return w;
    });
    var arrow = new T.Group(); body.add(arrow); arrow.position.z = BL.l;
    var shaft = put(arrow, new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.12, 16), paint), -0.12, 0, 0); shaft.rotation.z = Math.PI / 2;
    var head = put(arrow, new T.Mesh(new T.ConeGeometry(0.022, 0.05, 20), paint), -0.04, 0, 0); head.rotation.z = -Math.PI / 2;
    return {
      group: root, arrow: arrow,
      set: function (x, tilt) { root.position.x = x; body.rotation.y = tilt; wheels.forEach(function (w) { w.rotation.y = x / 0.05; }); }
    };
  }

  S.balance = {
    title: "Balancing on two wheels",
    animate: true,
    aspect: 0.5,
    duration: function () { return 10000; },
    camera3d: { position: [0.3, -1.6, 0.75], target: [0, 0, 0.2] },
    zoom: [0.5, 6],
    controls: [
      { key: "mode", label: "controller (0 none, 1 PD on the tilt, 2 LQR)", min: 0, max: 2, step: 1, value: 2 },
      { key: "tilt0", label: "starting tilt", min: 0, max: 30, step: 1, value: 5, unit: "°" },
      { key: "shove", label: "shove at 0.5 s, for 0.1 s", min: 0, max: 30, step: 1, value: 0, unit: "N" },
      { key: "stray", label: "LQR: how far it may stray (0 0.05 m, 1 0.2 m, 2 1 m, 3 5 m)", min: 0, max: 3, step: 1, value: 1 }
    ],
    readout: function (s) {
      var A = blState(s), r = A.r, run = A.run;
      var txt = BL_NAMES[s.mode] + ": t = " + r.t.toFixed(2) + " s &nbsp; tilt <b>" + blFix(r.tilt / BL_D, 2) + "°</b> &nbsp; x " + blFix(r.x, 3) + " m &nbsp; force " + blFix(r.F, 2) + " N";
      if (run.fell >= 0 && r.t >= run.fell) txt += " &nbsp; <span class=\"over\">on the floor after " + run.fell.toFixed(2) + " s</span>";
      if (s.mode === 2) txt += " &nbsp; K = " + run.K.map(function (k) { return k.toFixed(2); }).join(", ");
      return txt;
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = blState(s), r = A.r, mono = "ui-monospace, Menlo, monospace", lw = w * 0.42, red = "#c2412d";
      // the robot from the side; the view follows it, with a mark every 0.1 m on the floor
      var u = Math.min((lw - 20) / 1.1, (h - 40) / 0.62), cx = lw / 2, fy = h - 28;
      function X(x) { return cx + (x - r.x) * u; }
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, lw, h); ctx.clip();
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(lw, fy); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.lineWidth = 1;
      for (var m = Math.floor((r.x - 1) * 10); m <= Math.ceil((r.x + 1) * 10); m++) {
        var gx = X(m / 10); ctx.beginPath(); ctx.moveTo(gx, fy); ctx.lineTo(gx, fy + (m % 10 === 0 ? 9 : 4)); ctx.stroke();
        if (m % 10 === 0) ctx.fillText((m / 10) + " m", gx, fy + 11);
      }
      ctx.strokeStyle = th.accent; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(0), fy - 0.55 * u); ctx.lineTo(X(0), fy); ctx.stroke(); ctx.setLineDash([]);
      var ax = X(r.x), ay = fy - 0.05 * u, top = [ax + 0.4 * Math.sin(r.tilt) * u, ay - 0.4 * Math.cos(r.tilt) * u];
      ctx.strokeStyle = th.ink; ctx.lineWidth = 0.06 * u; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(top[0], top[1]); ctx.stroke(); ctx.lineCap = "butt";
      ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(ax + 0.2 * Math.sin(r.tilt) * u, ay - 0.2 * Math.cos(r.tilt) * u, 0.018 * u, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = th.dark ? "#4d535c" : "#2b3037"; ctx.beginPath(); ctx.arc(ax, ay, 0.05 * u, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = th.dark ? "#aeb4bc" : "#b9bec5"; ctx.lineWidth = 2; var wa = r.x / 0.05;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + Math.cos(wa) * 0.045 * u, ay + Math.sin(wa) * 0.045 * u); ctx.stroke();
      function arrow(x0, y0, len, col) {
        if (Math.abs(len) < 1) return; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + len, y0); ctx.stroke();
        var d = len > 0 ? 1 : -1; ctx.beginPath(); ctx.moveTo(x0 + len + d * 8, y0); ctx.lineTo(x0 + len - d * 2, y0 - 6); ctx.lineTo(x0 + len - d * 2, y0 + 6); ctx.fill();
      }
      arrow(ax, ay, r.F * 6, th.accent);
      if (r.push) arrow(ax + 0.2 * Math.sin(r.tilt) * u - r.push * 4 - 10, ay - 0.2 * Math.cos(r.tilt) * u, r.push * 4, red);
      ctx.restore();
      ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("from the side; dashed: where it started", 10, 8);
      ctx.fillText("green arrow: the motors' force", 10, 22);
      // tilt and position against time
      var gx0 = lw + 50, gw = w - gx0 - 14, gh = (h - 64) / 2;
      [{ y: 12, f: function (q) { return q.tilt / BL_D; }, top: 10, name: "tilt (°), ±10 shown" }, { y: 36 + gh, f: function (q) { return q.x; }, top: 1, name: "x (m), ±1 shown" }].forEach(function (P) {
        function GX(t) { return gx0 + t / 10 * gw; } function GY(v) { return P.y + gh / 2 - Math.max(-P.top, Math.min(P.top, v)) / P.top * gh / 2; }
        ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(gx0, P.y, gw, gh);
        ctx.beginPath(); ctx.moveTo(gx0, GY(0)); ctx.lineTo(gx0 + gw, GY(0)); ctx.stroke();
        ctx.fillStyle = th.dim; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText("+" + P.top, gx0 - 4, P.y + 4); ctx.fillText("0", gx0 - 4, GY(0)); ctx.fillText("-" + P.top, gx0 - 4, P.y + gh - 4);
        ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.beginPath();
        for (var k = 0; k <= A.k; k += 2) { var q = A.run.R[k]; if (k) ctx.lineTo(GX(q.t), GY(P.f(q))); else ctx.moveTo(GX(q.t), GY(P.f(q))); }
        ctx.stroke();
        ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(P.name + ", 0 to 10 s", gx0 + 4, P.y + 3);
      });
    },
    setup3d: function (T, scene, th) {
      // a plain floor that stays under the robot, and seven labelled 9 m strips, -3 to 60 m,
      // that slide under it as it drives
      var floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.006; scene.add(floor);
      var track = new T.Group(); scene.add(track);
      for (var k = 0; k < 7; k++) { var strip = makeTrack(T, th, 8, true, -3 + 9 * k); strip.position.x = -3 + 9 * k; track.add(strip); }
      var bot = makeBalancer(T, th); scene.add(bot.group);
      return { bot: bot, track: track };
    },
    update3d: function (h, s) {   // the view follows the robot: the track moves under it, as in 2D
      var r = blState(s).r;
      h.bot.set(r.x, r.tilt); h.bot.group.position.x = 0;
      h.track.position.x = -r.x;
      h.bot.arrow.visible = r.push > 0;
    }
  };


  // ---- 15.2: gaits ----
  // quadruped.hpp ported: feet, support polygon, margin and leg IK, for the five rows of gait.cpp.
  var QD = { hl: 0.25, hw: 0.12, h: 0.30, a: 0.20, b: 0.20, lift: 0.06 };
  var QD_LEGS = ["LF", "RF", "LH", "RH"];
  var QD_GAITS = [
    { name: "walk, duty 0.75", period: 1.2, duty: 0.75, phase: [0.25, 0.75, 0, 0.5], speed: 0.2 },
    { name: "walk, duty 0.85", period: 1.2, duty: 0.85, phase: [0.25, 0.75, 0, 0.5], speed: 0.2 },
    { name: "trot", period: 0.5, duty: 0.5, phase: [0, 0.5, 0.5, 0], speed: 0.5 },
    { name: "pace", period: 0.5, duty: 0.5, phase: [0, 0.5, 0, 0.5], speed: 0.5 },
    { name: "bound", period: 0.4, duty: 0.5, phase: [0, 0, 0.5, 0.5], speed: 0.8 }];
  function qdHip(leg) { return [leg < 2 ? QD.hl : -QD.hl, leg % 2 === 0 ? QD.hw : -QD.hw]; }
  function qdFoot(G, u) {
    var stride = G.speed * G.duty * G.period;
    if (u < G.duty) return { x: stride / 2 - stride * u / G.duty, z: 0, down: true };
    var s = (u - G.duty) / (1 - G.duty), along = (1 - Math.cos(Math.PI * s)) / 2;
    return { x: -stride / 2 + stride * along, z: QD.lift * Math.sin(Math.PI * s), down: false };
  }
  function qdPhase(G, leg, t) { var u = t / G.period - G.phase[leg]; return u - Math.floor(u); }
  function qdHull(p) {
    p = p.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var h = [];
    for (var pass = 0; pass < 2; pass++) {
      var start = h.length;
      p.forEach(function (pt) { while (h.length >= start + 2 && cross(h[h.length - 2], h[h.length - 1], pt) <= 0) h.pop(); h.push(pt); });
      h.pop(); p.reverse();
    }
    return h;
  }
  function qdSeg(a, b, p) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    var t = L2 > 0 ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  function qdMargin(feet, c) {
    var h = feet.length >= 3 ? qdHull(feet) : feet;
    if (h.length < 3) return h.length === 1 ? -Math.hypot(c[0] - h[0][0], c[1] - h[0][1]) : -qdSeg(h[0], h[1], c);
    var best = 1e9, inside = true;
    for (var i = 0; i < h.length; i++) {
      var a = h[i], b = h[(i + 1) % h.length];
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) inside = false;
      best = Math.min(best, qdSeg(a, b, c));
    }
    return inside ? best : -best;
  }
  function qdIK(x, z) {
    var d = Math.hypot(x, z), c = (d * d - QD.a * QD.a - QD.b * QD.b) / (2 * QD.a * QD.b), knee = Math.acos(Math.max(-1, Math.min(1, c)));
    return { hip: Math.atan2(x, -z) - Math.atan2(QD.b * Math.sin(knee), QD.a + QD.b * Math.cos(knee)), knee: knee };
  }
  // Everything at time t: each foot, the feet down, their hull and the margin, the body's x.
  function qdAt(G, t) {
    var legs = [], down = [];
    for (var leg = 0; leg < 4; leg++) {
      var f = qdFoot(G, qdPhase(G, leg, t)), hp = qdHip(leg);
      f.p = [hp[0] + f.x, hp[1]]; f.ik = qdIK(f.x, f.z - QD.h); legs.push(f);
      if (f.down) down.push(f.p);
    }
    var m = qdMargin(down, [0, 0]); if (Math.abs(m) < 1e-9) m = 0;   // on the edge, to rounding
    return { t: t, legs: legs, down: down, hull: down.length >= 3 ? qdHull(down) : down, margin: m, x: G.speed * t };
  }
  function qdState(s) { var G = QD_GAITS[s.gait]; return { G: G, A: qdAt(G, s.t * 2 * G.period) }; }   // two cycles

  // A dog-sized four-legged robot: hips 0.50 m apart along the body, 0.24 m across, two 0.20 m links per leg.
  function makeQuadruped(T, th) {
    var shell = new T.MeshStandardMaterial({ color: 0xe4e7eb, metalness: 0.15, roughness: 0.42 });
    var dark = new T.MeshStandardMaterial({ color: 0x2b3037, metalness: 0.35, roughness: 0.45 });
    var paint = new T.MeshStandardMaterial({ color: new T.Color(th.accent), metalness: 0.1, roughness: 0.5 });
    var rubber = new T.MeshStandardMaterial({ color: 0x141518, metalness: 0.0, roughness: 0.92 });
    var metal = new T.MeshStandardMaterial({ color: 0xb9bec5, metalness: 0.85, roughness: 0.3 });
    var Rounded = T.RoundedBoxGeometry || T.BoxGeometry;
    function put(parent, mesh, x, y, z) { mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; }
    var root = new T.Group();
    put(root, new T.Mesh(new Rounded(0.62, 0.2, 0.11, 4, 0.03), shell), 0, 0, QD.h + 0.035);
    put(root, new T.Mesh(new Rounded(0.4, 0.16, 0.02, 3, 0.008), dark), -0.02, 0, QD.h + 0.095);
    put(root, new T.Mesh(new Rounded(0.05, 0.18, 0.07, 3, 0.02), dark), 0.315, 0, QD.h + 0.04);      // the head: a camera
    [-1, 1].forEach(function (side) { var lens = put(root, new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 0.01, 24), paint), 0.342, side * 0.045, QD.h + 0.045); lens.rotation.z = Math.PI / 2; });
    var legs = [0, 1, 2, 3].map(function (leg) {
      var hp = qdHip(leg), side = leg % 2 === 0 ? 1 : -1;
      var hip = new T.Group(); hip.position.set(hp[0], hp[1] + side * 0.035, QD.h); root.add(hip);
      put(hip, new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.05, 32), dark), 0, 0, 0);          // the hip's motor
      var cap = put(hip, new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.006, 32), paint), 0, side * 0.027, 0);
      put(hip, new T.Mesh(new Rounded(0.045, 0.035, QD.a, 3, 0.012), shell), 0, side * 0.005, -QD.a / 2);   // thigh
      var knee = new T.Group(); knee.position.set(0, side * 0.005, -QD.a); hip.add(knee);
      put(knee, new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.045, 24), dark), 0, 0, 0);
      var shin = put(knee, new T.Mesh(new T.CylinderGeometry(0.012, 0.016, QD.b, 16), metal), 0, 0, -QD.b / 2); shin.rotation.x = Math.PI / 2;
      put(knee, new T.Mesh(new T.SphereGeometry(0.022, 24, 16), rubber), 0, 0, -QD.b);           // the foot
      return { hip: hip, knee: knee };
    });
    return {
      group: root,
      set: function (A) { A.legs.forEach(function (f, i) { legs[i].hip.rotation.y = -f.ik.hip; legs[i].knee.rotation.y = -f.ik.knee; }); }
    };
  }

  S.gait = {
    title: "How four legs take turns",
    animate: true,
    aspect: 0.5,
    duration: function () { return 6000; },
    camera3d: { position: [0.9, -1.5, 0.9], target: [0, 0, 0.2] },
    zoom: [0.6, 6],
    controls: [
      { key: "gait", label: "gait (0 walk 0.75, 1 walk 0.85, 2 trot, 3 pace, 4 bound)", min: 0, max: 4, step: 1, value: 0 }
    ],
    readout: function (s) {
      var Q = qdState(s), G = Q.G, A = Q.A, m = A.margin;
      return G.name + ", " + G.speed + " m/s: t = " + A.t.toFixed(2) + " s &nbsp; feet down: " + A.down.length +
        " &nbsp; margin <b" + (m <= 0 ? " class=\"over\"" : "") + ">" + (m * 100).toFixed(1) + " cm</b>" + (m <= 0 ? " (could not stand still)" : "");
    },
    draw2d: function (ctx, w, h, s, th) {
      var Q = qdState(s), G = Q.G, A = Q.A, mono = "ui-monospace, Menlo, monospace", lw = w * 0.45, red = "#c2412d";
      // from above, following the body: feet, support polygon, centre of mass
      var u = Math.min((lw - 20) / 0.8, (h - 40) / 0.5), cx = lw / 2, cy = h / 2 + 6;
      function X(p) { return cx + p[0] * u; } function Y(p) { return cy - p[1] * u; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1;
      for (var m = Math.floor((A.x - 0.4) * 10); m <= Math.ceil((A.x + 0.4) * 10); m++) { var gx = X([m / 10 - A.x, 0]); ctx.beginPath(); ctx.moveTo(gx, cy - 0.25 * u); ctx.lineTo(gx, cy + 0.25 * u); ctx.stroke(); }
      ctx.strokeStyle = th.dim; ctx.strokeRect(X([-0.31, 0]), Y([0, 0.1]), 0.62 * u, 0.2 * u);
      if (A.hull.length >= 3) {
        ctx.fillStyle = A.margin > 0 ? "rgba(11,122,92,0.18)" : "rgba(194,65,45,0.18)"; ctx.beginPath();
        A.hull.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = A.margin > 0 ? th.accent : red; ctx.lineWidth = 2; ctx.beginPath();
      A.hull.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); if (A.hull.length >= 3) ctx.closePath(); ctx.stroke();
      A.legs.forEach(function (f, i) {
        var hp = qdHip(i); ctx.strokeStyle = th.dim; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(hp), Y(hp)); ctx.lineTo(X(f.p), Y(f.p)); ctx.stroke();
        ctx.beginPath(); ctx.arc(X(f.p), Y(f.p), 7, 0, 2 * Math.PI);
        if (f.down) { ctx.fillStyle = th.ink; ctx.fill(); } else { ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.stroke(); }
        ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(QD_LEGS[i], X(f.p), Y(f.p) + (i % 2 === 0 ? -16 : 16));
      });
      ctx.fillStyle = A.margin > 0 ? th.accent : red; ctx.beginPath(); ctx.arc(X([0, 0]), Y([0, 0]), 5, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("from above; filled: on the ground; dot: centre of mass", 10, 8);
      // the footfall diagram: when each foot is on the ground, over two cycles
      var gx0 = lw + 40, gw = w - gx0 - 14, rh = Math.max(20, (h - 84) / 6.4), top = 30;
      ctx.fillText("on the ground, two cycles", gx0, 8);
      for (var leg = 0; leg < 4; leg++) {
        var y = top + leg * (rh + 10);
        ctx.fillStyle = th.dim; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(QD_LEGS[leg], gx0 - 6, y + rh / 2);
        ctx.strokeStyle = th.line; ctx.strokeRect(gx0, y, gw, rh);
        ctx.fillStyle = th.accent;
        for (var k = 0; k < 400; k++) { var t = (k + 0.5) / 400 * 2 * G.period; if (qdFoot(G, qdPhase(G, leg, t)).down) ctx.fillRect(gx0 + k / 400 * gw, y + 3, gw / 400 + 0.5, rh - 6); }
      }
      var yb = top + 4 * (rh + 10);
      ctx.strokeStyle = th.line; ctx.strokeRect(gx0, yb, gw, rh * 1.6);
      ctx.fillStyle = th.dim; ctx.textAlign = "right"; ctx.fillText("margin", gx0 - 6, yb + rh * 0.8);
      var mm = 0.04, mid = yb + rh * 0.8; ctx.beginPath(); ctx.moveTo(gx0, mid); ctx.lineTo(gx0 + gw, mid); ctx.stroke();
      ctx.strokeStyle = th.ink; ctx.lineWidth = 1.5; ctx.beginPath();
      for (var j = 0; j <= 400; j++) { var mv = qdAt(G, j / 400 * 2 * G.period).margin, yy = mid - Math.max(-mm, Math.min(mm, mv)) / mm * rh * 0.8; if (j) ctx.lineTo(gx0 + j / 400 * gw, yy); else ctx.moveTo(gx0 + j / 400 * gw, yy); }
      ctx.stroke();
      ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText("±4 cm shown", gx0 + 4, yb + rh * 1.6 + 4);
      var cxl = gx0 + s.t * gw; ctx.strokeStyle = red; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cxl, top - 4); ctx.lineTo(cxl, yb + rh * 1.6); ctx.stroke();
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.006; scene.add(floor);
      var track = new T.Group(); scene.add(track);
      for (var k = 0; k < 2; k++) { var strip = makeTrack(T, th, 8, true, -3 + 9 * k); strip.position.x = -3 + 9 * k; track.add(strip); }
      var dog = makeQuadruped(T, th); scene.add(dog.group);
      var poly = new T.Mesh(new T.BufferGeometry(), decal(new T.MeshBasicMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false }), 2));
      poly.position.z = 0.003; scene.add(poly);
      var com = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.004, 24), decal(new T.MeshBasicMaterial({ color: new T.Color(th.accent) }), 2));
      com.rotation.x = Math.PI / 2; com.position.z = 0.004; scene.add(com);
      var drop = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, QD.h, 8), new T.MeshBasicMaterial({ color: new T.Color(th.accent), transparent: true, opacity: 0.6 }));
      drop.rotation.x = Math.PI / 2; drop.position.z = QD.h / 2; scene.add(drop);
      return { dog: dog, track: track, poly: poly, com: com, drop: drop, T: T, accent: new T.Color(th.accent).getHex() };
    },
    update3d: function (h, s) {   // the view follows the body: the track moves under it
      var A = qdState(s).A, T = h.T, red = 0xc2412d;
      h.dog.set(A); h.track.position.x = -A.x;
      var pts = A.hull, pos = [];
      if (pts.length >= 3) for (var i = 1; i + 1 < pts.length; i++) pos.push(pts[0][0], pts[0][1], 0, pts[i][0], pts[i][1], 0, pts[i + 1][0], pts[i + 1][1], 0);
      else if (pts.length === 2) { var dx = pts[1][0] - pts[0][0], dy = pts[1][1] - pts[0][1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * 0.008, ny = dx / L * 0.008;
        pos.push(pts[0][0] + nx, pts[0][1] + ny, 0, pts[1][0] + nx, pts[1][1] + ny, 0, pts[1][0] - nx, pts[1][1] - ny, 0, pts[0][0] + nx, pts[0][1] + ny, 0, pts[1][0] - nx, pts[1][1] - ny, 0, pts[0][0] - nx, pts[0][1] - ny, 0); }
      h.poly.geometry.dispose(); var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); h.poly.geometry = geo;
      var col = A.margin > 0 ? h.accent : red;   // red when it could not stand still
      [h.poly, h.com, h.drop].forEach(function (m) { m.material.color.setHex(col); });
    }
  };

  var CL_RUNS = [
{name:"the person, 90 s",track:0,crashed:-1.00,laps:2.17,far:0.076,path:[[3.750,0.000,1.300],[3.772,0.097,1.370],[3.790,0.196,1.404],[3.803,0.295,1.447],[3.813,0.395,1.502],[3.817,0.494,1.541],[3.817,0.594,1.590],[3.810,0.694,1.661],[3.798,0.793,1.702],[3.783,0.892,1.747],[3.763,0.990,1.789],[3.739,1.087,1.835],[3.708,1.182,1.914],[3.671,1.275,1.988],[3.627,1.365,2.039],[3.579,1.453,2.098],[3.526,1.537,2.143],[3.468,1.619,2.224],[3.403,1.695,2.284],[3.336,1.769,2.325],[3.266,1.840,2.371],[3.192,1.908,2.416],[3.114,1.971,2.502],[3.032,2.028,2.576],[2.946,2.078,2.627],[2.857,2.125,2.684],[2.766,2.166,2.725],[2.674,2.204,2.775],[2.579,2.237,2.831],[2.483,2.265,2.860],[2.386,2.289,2.917],[2.288,2.308,2.966],[2.189,2.323,3.014],[2.090,2.334,3.035],[1.990,2.342,3.072],[1.890,2.348,3.093],[1.790,2.350,3.139],[1.690,2.347,3.197],[1.591,2.340,3.223],[1.491,2.328,3.280],[1.393,2.311,3.332],[1.295,2.290,3.385],[1.199,2.264,3.413],[1.102,2.237,3.435],[1.007,2.206,3.461],[0.912,2.175,3.465],[0.818,2.142,3.483],[0.724,2.108,3.480],[0.629,2.076,3.451],[0.533,2.048,3.415],[0.436,2.024,3.366],[0.339,2.001,3.369],[0.241,1.981,3.317],[0.142,1.968,3.266],[0.042,1.959,3.213],[-0.058,1.955,3.159],[-0.158,1.957,3.087],[-0.257,1.966,3.035],[-0.357,1.978,3.005],[-0.455,1.994,2.963],[-0.553,2.014,2.941],[-0.651,2.036,2.911],[-0.748,2.060,2.900],[-0.845,2.086,2.870],[-0.941,2.112,2.891],[-1.038,2.138,2.870],[-1.135,2.162,2.913],[-1.232,2.184,2.914],[-1.330,2.206,2.931],[-1.428,2.227,2.923],[-1.526,2.246,2.973],[-1.625,2.260,3.010],[-1.724,2.272,3.037],[-1.824,2.279,3.094],[-1.924,2.281,3.133],[-2.024,2.279,3.185],[-2.123,2.271,3.237],[-2.223,2.259,3.271],[-2.322,2.244,3.286],[-2.420,2.228,3.322],[-2.518,2.206,3.390],[-2.614,2.178,3.437],[-2.709,2.146,3.489],[-2.801,2.109,3.549],[-2.891,2.065,3.611],[-2.979,2.017,3.673],[-3.064,1.964,3.706],[-3.147,1.908,3.758],[-3.226,1.847,3.823],[-3.301,1.781,3.879],[-3.374,1.712,3.915],[-3.443,1.640,3.964],[-3.505,1.562,4.073],[-3.561,1.479,4.137],[-3.612,1.393,4.201],[-3.658,1.304,4.246],[-3.702,1.214,4.278],[-3.739,1.122,4.357],[-3.771,1.027,4.409],[-3.797,0.930,4.484],[-3.816,0.832,4.549],[-3.829,0.733,4.611],[-3.835,0.633,4.668],[-3.837,0.533,4.725],[-3.834,0.433,4.763],[-3.826,0.334,4.820],[-3.812,0.234,4.865],[-3.794,0.136,4.922],[-3.770,0.039,4.971],[-3.741,-0.057,5.034],[-3.705,-0.150,5.098],[-3.666,-0.242,5.135],[-3.622,-0.332,5.165],[-3.577,-0.421,5.198],[-3.528,-0.508,5.231],[-3.476,-0.594,5.265],[-3.421,-0.677,5.308],[-3.364,-0.759,5.350],[-3.303,-0.838,5.389],[-3.238,-0.914,5.431],[-3.172,-0.990,5.432],[-3.105,-1.064,5.464],[-3.035,-1.136,5.483],[-2.964,-1.206,5.503],[-2.891,-1.274,5.559],[-2.817,-1.341,5.551],[-2.742,-1.407,5.579],[-2.664,-1.469,5.619],[-2.584,-1.530,5.633],[-2.503,-1.589,5.666],[-2.420,-1.645,5.709],[-2.337,-1.700,5.707],[-2.253,-1.754,5.715],[-2.168,-1.808,5.719],[-2.084,-1.861,5.721],[-1.998,-1.913,5.745],[-1.913,-1.965,5.738],[-1.827,-2.016,5.758],[-1.739,-2.064,5.785],[-1.651,-2.111,5.814],[-1.561,-2.155,5.820],[-1.471,-2.199,5.832],[-1.381,-2.242,5.851],[-1.290,-2.283,5.854],[-1.199,-2.325,5.864],[-1.107,-2.365,5.879],[-1.014,-2.401,5.918],[-0.920,-2.436,5.937],[-0.826,-2.468,5.980],[-0.730,-2.495,6.013],[-0.633,-2.520,6.045],[-0.535,-2.543,6.069],[-0.437,-2.563,6.092],[-0.339,-2.581,6.124],[-0.240,-2.593,6.185],[-0.140,-2.601,6.211],[-0.040,-2.606,6.240],[0.060,-2.606,6.312],[0.160,-2.600,6.352],[0.259,-2.589,6.402],[0.358,-2.575,6.437],[0.457,-2.557,6.471],[0.555,-2.537,6.496],[0.652,-2.515,6.524],[0.749,-2.490,6.555],[0.845,-2.461,6.588],[0.940,-2.431,6.591],[1.035,-2.399,6.628],[1.128,-2.363,6.658],[1.220,-2.324,6.702],[1.311,-2.283,6.715],[1.401,-2.240,6.740],[1.491,-2.195,6.741],[1.580,-2.150,6.757],[1.669,-2.104,6.764],[1.756,-2.056,6.795],[1.843,-2.006,6.821],[1.929,-1.955,6.811],[2.015,-1.904,6.825],[2.101,-1.853,6.810],[2.187,-1.802,6.839],[2.271,-1.747,6.889],[2.353,-1.690,6.886],[2.433,-1.631,6.929],[2.513,-1.570,6.942],[2.591,-1.507,6.965],[2.669,-1.445,6.967],[2.746,-1.381,6.975],[2.823,-1.317,6.983],[2.899,-1.252,6.993],[2.973,-1.186,7.013],[3.045,-1.116,7.064],[3.115,-1.044,7.112],[3.179,-0.968,7.173],[3.241,-0.889,7.192],[3.301,-0.809,7.227],[3.359,-0.727,7.245],[3.415,-0.645,7.252],[3.470,-0.562,7.286],[3.521,-0.475,7.328],[3.568,-0.387,7.378],[3.612,-0.297,7.411],[3.654,-0.206,7.437],[3.692,-0.114,7.476],[3.726,-0.020,7.524],[3.756,0.075,7.570],[3.781,0.172,7.615],[3.801,0.270,7.667],[3.817,0.369,7.720],[3.826,0.468,7.788],[3.828,0.568,7.851],[3.825,0.668,7.900],[3.817,0.768,7.957],[3.803,0.867,8.026],[3.782,0.965,8.116],[3.753,1.061,8.151],[3.721,1.155,8.211],[3.685,1.248,8.237],[3.642,1.339,8.323],[3.594,1.426,8.376],[3.542,1.511,8.440],[3.482,1.592,8.523],[3.418,1.669,8.559],[3.350,1.741,8.640],[3.278,1.811,8.667],[3.203,1.877,8.714],[3.126,1.941,8.769],[3.043,1.997,8.856],[2.958,2.049,8.906],[2.869,2.096,8.957],[2.779,2.139,8.990],[2.687,2.179,9.041],[2.594,2.214,9.080],[2.499,2.245,9.137],[2.402,2.271,9.156],[2.305,2.294,9.223],[2.206,2.310,9.277],[2.107,2.323,9.308],[2.007,2.332,9.353],[1.908,2.337,9.387],[1.808,2.338,9.427],[1.708,2.334,9.481],[1.608,2.326,9.520],[1.509,2.315,9.541],[1.410,2.300,9.590],[1.311,2.282,9.620],[1.214,2.259,9.669],[1.117,2.234,9.693],[1.021,2.205,9.706],[0.925,2.177,9.713],[0.830,2.147,9.747],[0.735,2.116,9.748],[0.640,2.086,9.725],[0.544,2.057,9.704],[0.447,2.031,9.679],[0.350,2.009,9.627],[0.251,1.991,9.589],[0.152,1.977,9.545],[0.053,1.968,9.495],[-0.047,1.965,9.426],[-0.147,1.969,9.367],[-0.247,1.978,9.330],[-0.346,1.988,9.312],[-0.445,2.003,9.258],[-0.543,2.022,9.207],[-0.640,2.045,9.181],[-0.737,2.071,9.149],[-0.833,2.099,9.148],[-0.929,2.126,9.157],[-1.025,2.153,9.151],[-1.122,2.180,9.162],[-1.218,2.206,9.162],[-1.315,2.231,9.186],[-1.413,2.252,9.231],[-1.511,2.271,9.232],[-1.609,2.289,9.256],[-1.708,2.304,9.286],[-1.808,2.313,9.358],[-1.908,2.317,9.404],[-2.008,2.316,9.465],[-2.108,2.309,9.503],[-2.207,2.299,9.539],[-2.306,2.285,9.591],[-2.404,2.264,9.653],[-2.500,2.238,9.716],[-2.595,2.206,9.763],[-2.689,2.171,9.794],[-2.781,2.132,9.827],[-2.871,2.089,9.892],[-2.959,2.042,9.934],[-3.046,1.992,9.962],[-3.129,1.937,10.037],[-3.209,1.876,10.084],[-3.285,1.812,10.143],[-3.358,1.743,10.216],[-3.426,1.669,10.279],[-3.489,1.592,10.341],[-3.545,1.509,10.429],[-3.596,1.423,10.478],[-3.642,1.335,10.537],[-3.683,1.243,10.611],[-3.717,1.149,10.681],[-3.744,1.053,10.746],[-3.765,0.955,10.803],[-3.782,0.857,10.840],[-3.793,0.757,10.911],[-3.798,0.657,10.963],[-3.800,0.557,10.985],[-3.799,0.458,11.026],[-3.794,0.358,11.058],[-3.784,0.258,11.121],[-3.769,0.159,11.172],[-3.748,0.062,11.239],[-3.721,-0.035,11.290],[-3.689,-0.130,11.327],[-3.655,-0.224,11.357],[-3.618,-0.316,11.390],[-3.577,-0.408,11.432],[-3.532,-0.497,11.477],[-3.482,-0.584,11.538],[-3.429,-0.668,11.563],[-3.373,-0.751,11.615],[-3.312,-0.830,11.664],[-3.249,-0.908,11.689],[-3.185,-0.985,11.688],[-3.119,-1.060,11.727],[-3.051,-1.133,11.754],[-2.980,-1.203,11.815],[-2.906,-1.271,11.837],[-2.831,-1.337,11.840],[-2.756,-1.403,11.836],[-2.680,-1.469,11.865],[-2.603,-1.532,11.887],[-2.524,-1.594,11.908],[-2.444,-1.654,11.932],[-2.364,-1.713,11.939],[-2.282,-1.770,11.967],[-2.199,-1.826,11.963],[-2.116,-1.881,12.006],[-2.030,-1.933,12.041],[-1.943,-1.982,12.046],[-1.855,-2.030,12.074],[-1.766,-2.076,12.088],[-1.677,-2.122,12.105],[-1.587,-2.166,12.125],[-1.497,-2.208,12.139],[-1.406,-2.249,12.138],[-1.314,-2.288,12.168],[-1.221,-2.326,12.187],[-1.127,-2.361,12.233],[-1.033,-2.394,12.232],[-0.939,-2.427,12.234],[-0.844,-2.460,12.235],[-0.749,-2.489,12.282],[-0.652,-2.516,12.316],[-0.555,-2.537,12.369],[-0.456,-2.555,12.399],[-0.357,-2.570,12.426],[-0.258,-2.582,12.449],[-0.158,-2.589,12.518],[-0.058,-2.593,12.532],[0.042,-2.596,12.534],[0.142,-2.598,12.561],[0.241,-2.594,12.622],[0.341,-2.586,12.658],[0.440,-2.574,12.698],[0.539,-2.558,12.751],[0.637,-2.537,12.795],[0.734,-2.512,12.827],[0.830,-2.485,12.847],[0.926,-2.456,12.872],[1.020,-2.424,12.906],[1.114,-2.388,12.921],[1.207,-2.351,12.960],[1.299,-2.312,12.969],[1.390,-2.272,12.994],[1.480,-2.227,13.044],[1.567,-2.179,13.089],[1.653,-2.128,13.103],[1.738,-2.075,13.127],[1.823,-2.023,13.103],[1.910,-1.972,13.092],[1.996,-1.922,13.104],[2.082,-1.870,13.113],[2.166,-1.817,13.141],[2.250,-1.761,13.149],[2.332,-1.705,13.173],[2.414,-1.648,13.188],[2.495,-1.589,13.203],[2.575,-1.529,13.211],[2.654,-1.467,13.232],[2.731,-1.405,13.260],[2.808,-1.341,13.254],[2.884,-1.275,13.289],[2.958,-1.208,13.310],[3.031,-1.140,13.340],[3.102,-1.069,13.362],[3.170,-0.996,13.398],[3.235,-0.920,13.444],[3.297,-0.841,13.484],[3.355,-0.760,13.515],[3.412,-0.678,13.552],[3.466,-0.593,13.570],[3.517,-0.507,13.622],[3.564,-0.419,13.658],[3.608,-0.330,13.692],[3.649,-0.238,13.728],[3.687,-0.146,13.760],[3.723,-0.052,13.786],[3.754,0.043,13.846],[3.779,0.139,13.910],[3.799,0.237,13.970],[3.812,0.337,14.030],[3.820,0.436,14.080],[3.819,0.536,14.171],[3.815,0.636,14.197],[3.806,0.736,14.238],[3.795,0.835,14.251],[3.780,0.934,14.317],[3.758,1.031,14.377],[3.731,1.128,14.425],[3.699,1.222,14.487],[3.660,1.315,14.566],[3.615,1.404,14.634],[3.564,1.489,14.698],[3.507,1.572,14.780],[3.444,1.650,14.813],[3.380,1.726,14.859],[3.311,1.798,14.924],[3.237,1.866,14.998],[3.159,1.929,15.045],[3.080,1.989,15.080],[2.997,2.045,15.141],[2.910,2.095,15.192],[2.821,2.140,15.249],[2.731,2.184,15.276],[2.639,2.224,15.308],[2.545,2.259,15.367],[2.451,2.290,15.410],[2.354,2.317,15.466],[2.256,2.337,15.523],[2.158,2.353,15.561],[2.058,2.364,15.620],[1.958,2.369,15.681],[1.858,2.369,15.728],[1.758,2.363,15.793],[1.659,2.353,15.824],[1.560,2.342,15.826],[1.461,2.327,15.894],[1.363,2.305,15.934],[1.267,2.280,15.982]]},
{name:"clone: straight line",track:0,crashed:-1.00,laps:2.94,far:0.092,path:[[3.750,0.000,1.300],[3.774,0.097,1.348],[3.793,0.195,1.396],[3.807,0.294,1.443],[3.817,0.394,1.491],[3.822,0.494,1.540],[3.822,0.594,1.589],[3.817,0.693,1.639],[3.807,0.793,1.690],[3.792,0.892,1.743],[3.772,0.990,1.798],[3.746,1.086,1.854],[3.714,1.181,1.911],[3.678,1.274,1.969],[3.635,1.365,2.029],[3.588,1.453,2.089],[3.535,1.538,2.150],[3.477,1.619,2.211],[3.414,1.697,2.273],[3.347,1.771,2.334],[3.275,1.840,2.395],[3.199,1.906,2.455],[3.120,1.966,2.514],[3.037,2.022,2.571],[2.951,2.073,2.627],[2.862,2.119,2.681],[2.771,2.161,2.734],[2.678,2.197,2.785],[2.583,2.229,2.834],[2.487,2.257,2.882],[2.390,2.279,2.928],[2.292,2.298,2.972],[2.193,2.312,3.013],[2.093,2.323,3.052],[1.993,2.329,3.089],[1.893,2.332,3.120],[1.793,2.333,3.140],[1.693,2.332,3.164],[1.594,2.328,3.191],[1.494,2.321,3.222],[1.394,2.311,3.255],[1.295,2.298,3.290],[1.197,2.281,3.328],[1.099,2.259,3.371],[1.002,2.234,3.417],[0.907,2.204,3.461],[0.812,2.173,3.449],[0.716,2.144,3.425],[0.620,2.117,3.412],[0.523,2.091,3.404],[0.427,2.065,3.400],[0.330,2.040,3.395],[0.233,2.015,3.381],[0.135,1.994,3.350],[0.037,1.975,3.306],[-0.062,1.962,3.253],[-0.162,1.955,3.196],[-0.262,1.954,3.119],[-0.361,1.961,3.051],[-0.461,1.974,2.989],[-0.559,1.992,2.937],[-0.656,2.015,2.894],[-0.753,2.042,2.860],[-0.848,2.071,2.836],[-0.943,2.102,2.825],[-1.038,2.133,2.832],[-1.134,2.163,2.843],[-1.230,2.191,2.860],[-1.326,2.218,2.881],[-1.423,2.242,2.907],[-1.521,2.263,2.937],[-1.619,2.281,2.972],[-1.718,2.296,3.010],[-1.818,2.307,3.051],[-1.917,2.313,3.095],[-2.017,2.315,3.142],[-2.117,2.312,3.191],[-2.217,2.304,3.241],[-2.316,2.291,3.292],[-2.414,2.272,3.344],[-2.512,2.249,3.397],[-2.607,2.221,3.450],[-2.702,2.187,3.504],[-2.794,2.149,3.557],[-2.884,2.105,3.611],[-2.972,2.057,3.666],[-3.056,2.004,3.721],[-3.138,1.946,3.776],[-3.217,1.884,3.831],[-3.291,1.818,3.887],[-3.362,1.748,3.944],[-3.429,1.673,4.001],[-3.492,1.595,4.059],[-3.550,1.514,4.118],[-3.602,1.429,4.177],[-3.650,1.341,4.236],[-3.693,1.250,4.296],[-3.730,1.158,4.356],[-3.761,1.063,4.415],[-3.787,0.966,4.475],[-3.807,0.868,4.534],[-3.821,0.769,4.592],[-3.829,0.669,4.649],[-3.832,0.569,4.705],[-3.830,0.469,4.759],[-3.822,0.370,4.811],[-3.809,0.271,4.863],[-3.790,0.172,4.913],[-3.768,0.075,4.961],[-3.740,-0.021,5.008],[-3.708,-0.116,5.054],[-3.672,-0.209,5.098],[-3.632,-0.301,5.141],[-3.588,-0.391,5.182],[-3.541,-0.479,5.222],[-3.490,-0.565,5.261],[-3.436,-0.649,5.298],[-3.379,-0.731,5.326],[-3.320,-0.812,5.354],[-3.259,-0.891,5.382],[-3.195,-0.968,5.410],[-3.130,-1.044,5.438],[-3.062,-1.117,5.466],[-2.992,-1.189,5.494],[-2.921,-1.259,5.521],[-2.847,-1.327,5.548],[-2.772,-1.393,5.574],[-2.695,-1.457,5.599],[-2.617,-1.519,5.623],[-2.537,-1.579,5.647],[-2.456,-1.637,5.669],[-2.373,-1.693,5.691],[-2.289,-1.748,5.711],[-2.205,-1.801,5.730],[-2.119,-1.853,5.747],[-2.033,-1.903,5.763],[-1.945,-1.952,5.778],[-1.857,-2.000,5.792],[-1.769,-2.046,5.805],[-1.680,-2.092,5.817],[-1.590,-2.136,5.829],[-1.500,-2.179,5.841],[-1.409,-2.221,5.854],[-1.318,-2.262,5.868],[-1.226,-2.301,5.892],[-1.133,-2.338,5.918],[-1.039,-2.372,5.942],[-0.944,-2.404,5.965],[-0.849,-2.434,5.988],[-0.753,-2.462,6.011],[-0.656,-2.487,6.036],[-0.559,-2.510,6.062],[-0.461,-2.530,6.090],[-0.362,-2.547,6.120],[-0.263,-2.562,6.153],[-0.164,-2.573,6.187],[-0.064,-2.580,6.224],[0.036,-2.583,6.263],[0.136,-2.583,6.303],[0.236,-2.578,6.344],[0.335,-2.570,6.386],[0.435,-2.557,6.425],[0.533,-2.541,6.459],[0.631,-2.521,6.491],[0.729,-2.499,6.524],[0.825,-2.473,6.556],[0.921,-2.444,6.587],[1.016,-2.412,6.617],[1.110,-2.378,6.646],[1.203,-2.341,6.673],[1.294,-2.301,6.699],[1.385,-2.259,6.723],[1.475,-2.216,6.745],[1.564,-2.170,6.765],[1.652,-2.122,6.783],[1.740,-2.074,6.799],[1.826,-2.023,6.814],[1.912,-1.972,6.828],[1.997,-1.920,6.840],[2.081,-1.866,6.852],[2.165,-1.812,6.864],[2.248,-1.756,6.876],[2.331,-1.700,6.888],[2.413,-1.642,6.901],[2.494,-1.583,6.915],[2.574,-1.524,6.931],[2.653,-1.462,6.954],[2.730,-1.399,6.983],[2.805,-1.333,7.010],[2.879,-1.265,7.035],[2.951,-1.196,7.060],[3.021,-1.125,7.085],[3.090,-1.052,7.111],[3.156,-0.977,7.136],[3.221,-0.901,7.163],[3.283,-0.822,7.191],[3.343,-0.742,7.220],[3.401,-0.661,7.251],[3.456,-0.577,7.283],[3.508,-0.492,7.317],[3.557,-0.405,7.353],[3.603,-0.316,7.391],[3.645,-0.226,7.432],[3.684,-0.133,7.474],[3.719,-0.040,7.519],[3.749,0.056,7.565],[3.774,0.153,7.614],[3.795,0.250,7.664],[3.811,0.349,7.716],[3.821,0.449,7.770],[3.826,0.548,7.825],[3.825,0.648,7.881],[3.819,0.748,7.938],[3.807,0.847,7.995],[3.790,0.946,8.054],[3.766,1.043,8.114],[3.737,1.139,8.173],[3.702,1.232,8.234],[3.661,1.324,8.294],[3.615,1.413,8.355],[3.564,1.498,8.415],[3.508,1.581,8.476],[3.446,1.660,8.536],[3.381,1.735,8.596],[3.310,1.806,8.655],[3.236,1.873,8.714],[3.158,1.936,8.772],[3.076,1.994,8.828],[2.992,2.047,8.884],[2.904,2.095,8.937],[2.815,2.139,8.990],[2.723,2.178,9.041],[2.629,2.213,9.091],[2.533,2.243,9.139],[2.437,2.268,9.187],[2.339,2.289,9.232],[2.240,2.306,9.274],[2.141,2.318,9.314],[2.041,2.327,9.353],[1.941,2.331,9.390],[1.841,2.333,9.413],[1.741,2.333,9.435],[1.642,2.331,9.461],[1.542,2.325,9.490],[1.442,2.317,9.522],[1.343,2.305,9.557],[1.244,2.289,9.593],[1.146,2.270,9.634],[1.049,2.247,9.679],[0.953,2.219,9.724],[0.858,2.187,9.748],[0.762,2.157,9.720],[0.666,2.130,9.701],[0.570,2.103,9.691],[0.473,2.077,9.685],[0.377,2.052,9.681],[0.280,2.027,9.672],[0.182,2.003,9.650],[0.085,1.983,9.611],[-0.014,1.968,9.562],[-0.114,1.957,9.507],[-0.214,1.953,9.438],[-0.314,1.957,9.366],[-0.413,1.966,9.301],[-0.512,1.982,9.244],[-0.609,2.003,9.196],[-0.706,2.028,9.158],[-0.802,2.057,9.129],[-0.898,2.087,9.110],[-0.993,2.118,9.111],[-1.088,2.148,9.120],[-1.184,2.178,9.134],[-1.280,2.205,9.153],[-1.376,2.231,9.177],[-1.474,2.253,9.205],[-1.572,2.273,9.238],[-1.670,2.290,9.274],[-1.770,2.302,9.314],[-1.869,2.311,9.357],[-1.969,2.315,9.403],[-2.069,2.314,9.450],[-2.169,2.308,9.500],[-2.268,2.297,9.550],[-2.367,2.282,9.602],[-2.465,2.261,9.655],[-2.561,2.235,9.708],[-2.656,2.204,9.761],[-2.750,2.168,9.815],[-2.841,2.127,9.869],[-2.930,2.081,9.923],[-3.016,2.030,9.977],[-3.099,1.975,10.032],[-3.179,1.915,10.088],[-3.256,1.850,10.143],[-3.329,1.782,10.200],[-3.398,1.710,10.257],[-3.462,1.633,10.315],[-3.522,1.553,10.373],[-3.578,1.470,10.432],[-3.628,1.384,10.491],[-3.673,1.294,10.550],[-3.713,1.203,10.610],[-3.747,1.109,10.670],[-3.775,1.013,10.729],[-3.798,0.915,10.789],[-3.815,0.817,10.848],[-3.826,0.717,10.905],[-3.831,0.618,10.961],[-3.831,0.518,11.016],[-3.826,0.418,11.069],[-3.815,0.318,11.121],[-3.800,0.220,11.172],[-3.779,0.122,11.221],[-3.754,0.025,11.269],[-3.724,-0.070,11.315],[-3.690,-0.164,11.360],[-3.652,-0.257,11.404],[-3.610,-0.348,11.446],[-3.564,-0.436,11.486],[-3.515,-0.523,11.526],[-3.462,-0.609,11.563],[-3.407,-0.692,11.595],[-3.349,-0.773,11.623],[-3.289,-0.853,11.651],[-3.226,-0.931,11.680],[-3.162,-1.008,11.708],[-3.095,-1.082,11.736],[-3.026,-1.155,11.764],[-2.956,-1.226,11.791],[-2.883,-1.294,11.818],[-2.809,-1.361,11.845],[-2.733,-1.426,11.870],[-2.655,-1.489,11.895],[-2.576,-1.550,11.919],[-2.495,-1.609,11.942],[-2.413,-1.666,11.964],[-2.330,-1.722,11.985],[-2.246,-1.776,12.004],[-2.160,-1.828,12.022],[-2.074,-1.879,12.039],[-1.987,-1.929,12.054],[-1.900,-1.977,12.069],[-1.812,-2.024,12.082],[-1.723,-2.070,12.094],[-1.633,-2.115,12.107],[-1.543,-2.158,12.119],[-1.453,-2.201,12.131],[-1.362,-2.242,12.144],[-1.270,-2.282,12.162],[-1.178,-2.320,12.188],[-1.084,-2.356,12.213],[-0.990,-2.389,12.237],[-0.895,-2.420,12.260],[-0.799,-2.449,12.283],[-0.703,-2.475,12.307],[-0.606,-2.499,12.333],[-0.508,-2.521,12.360],[-0.410,-2.540,12.389],[-0.311,-2.555,12.420],[-0.212,-2.568,12.454],[-0.112,-2.577,12.489],[-0.012,-2.582,12.527],[0.088,-2.584,12.567],[0.188,-2.581,12.607],[0.287,-2.574,12.649],[0.387,-2.564,12.690],[0.486,-2.549,12.726],[0.584,-2.531,12.759],[0.682,-2.510,12.792],[0.779,-2.486,12.824],[0.875,-2.458,12.855],[0.970,-2.428,12.886],[1.065,-2.395,12.915],[1.158,-2.359,12.944],[1.250,-2.320,12.970],[1.342,-2.280,12.995],[1.432,-2.237,13.018],[1.521,-2.192,13.039],[1.610,-2.146,13.058],[1.698,-2.097,13.075],[1.784,-2.048,13.090],[1.871,-1.997,13.105],[1.956,-1.945,13.118],[2.041,-1.892,13.130],[2.125,-1.838,13.142],[2.208,-1.783,13.153],[2.291,-1.727,13.165],[2.373,-1.670,13.178],[2.455,-1.612,13.191],[2.535,-1.553,13.206],[2.615,-1.492,13.223],[2.693,-1.430,13.252],[2.769,-1.365,13.280],[2.844,-1.298,13.306],[2.917,-1.230,13.332],[2.988,-1.159,13.357],[3.057,-1.087,13.382],[3.124,-1.013,13.407],[3.190,-0.938,13.433],[3.253,-0.860,13.461],[3.314,-0.781,13.489],[3.373,-0.700,13.519],[3.430,-0.618,13.551],[3.483,-0.533,13.584],[3.534,-0.447,13.619],[3.581,-0.359,13.656],[3.625,-0.270,13.695],[3.666,-0.178,13.737],[3.702,-0.085,13.780],[3.735,0.010,13.826],[3.762,0.106,13.874],[3.786,0.203,13.923],[3.804,0.301,13.974],[3.817,0.401,14.027],[3.824,0.500,14.081],[3.826,0.600,14.137],[3.823,0.700,14.193],[3.814,0.800,14.251],[3.799,0.899,14.309],[3.778,0.996,14.368],[3.752,1.093,14.428],[3.719,1.187,14.488],[3.682,1.280,14.548],[3.638,1.370,14.609],[3.589,1.457,14.669],[3.536,1.542,14.730],[3.477,1.622,14.790],[3.413,1.699,14.850],[3.345,1.773,14.910],[3.272,1.841,14.969],[3.196,1.906,15.027],[3.116,1.966,15.085],[3.033,2.022,15.140],[2.947,2.073,15.195],[2.858,2.119,15.248],[2.767,2.160,15.300],[2.674,2.197,15.350],[2.580,2.229,15.399],[2.483,2.257,15.447],[2.386,2.280,15.494],[2.288,2.298,15.537],[2.189,2.313,15.578],[2.089,2.323,15.618],[1.990,2.330,15.656],[1.890,2.333,15.687],[1.790,2.334,15.707],[1.690,2.332,15.731],[1.590,2.328,15.759],[1.490,2.321,15.790],[1.391,2.311,15.823],[1.292,2.297,15.858],[1.193,2.280,15.897],[1.095,2.259,15.940],[0.999,2.233,15.985],[0.903,2.203,16.029],[0.808,2.171,16.017],[0.713,2.143,15.993],[0.616,2.115,15.979],[0.520,2.089,15.971],[0.423,2.063,15.966],[0.327,2.038,15.960],[0.229,2.014,15.946],[0.132,1.992,15.915],[0.034,1.974,15.870],[-0.066,1.962,15.817],[-0.165,1.954,15.759],[-0.265,1.954,15.683],[-0.365,1.961,15.615],[-0.464,1.974,15.553],[-0.562,1.993,15.501],[-0.660,2.016,15.458],[-0.756,2.043,15.425],[-0.852,2.072,15.401],[-0.947,2.103,15.391],[-1.042,2.134,15.398],[-1.137,2.164,15.409],[-1.233,2.192,15.426],[-1.330,2.219,15.448],[-1.427,2.243,15.474],[-1.524,2.264,15.505],[-1.623,2.282,15.539],[-1.722,2.297,15.578],[-1.821,2.307,15.619],[-1.921,2.313,15.664],[-2.021,2.315,15.710],[-2.121,2.311,15.759],[-2.220,2.303,15.809],[-2.319,2.290,15.860],[-2.418,2.272,15.913],[-2.515,2.248,15.965],[-2.611,2.219,16.018],[-2.705,2.186,16.072],[-2.797,2.147,16.126],[-2.887,2.103,16.180],[-2.975,2.055,16.234],[-3.059,2.002,16.289],[-3.141,1.944,16.344],[-3.219,1.882,16.400],[-3.294,1.816,16.456],[-3.365,1.745,16.512],[-3.432,1.671,16.570],[-3.494,1.592,16.628],[-3.551,1.511,16.686],[-3.604,1.426,16.745],[-3.652,1.338,16.805],[-3.694,1.247,16.864],[-3.731,1.154,16.924],[-3.762,1.059,16.984],[-3.788,0.963,17.043],[-3.807,0.865,17.103],[-3.821,0.765,17.161],[-3.830,0.666,17.217],[-3.832,0.566,17.273],[-3.829,0.466,17.327],[-3.821,0.366,17.380],[-3.808,0.267,17.431],[-3.790,0.169,17.481],[-3.767,0.072,17.529],[-3.739,-0.025,17.576],[-3.707,-0.119,17.622],[-3.671,-0.212,17.666],[-3.631,-0.304,17.709],[-3.587,-0.394,17.750],[-3.539,-0.482,17.790],[-3.488,-0.568,17.828],[-3.434,-0.652,17.864],[-3.377,-0.734,17.893],[-3.318,-0.815,17.921],[-3.257,-0.894,17.949],[-3.193,-0.971,17.977],[-3.128,-1.046,18.005],[-3.060,-1.120,18.033],[-2.990,-1.192,18.061],[-2.918,-1.261,18.088],[-2.845,-1.329,18.115],[-2.769,-1.395,18.141],[-2.693,-1.459,18.166],[-2.614,-1.521,18.191],[-2.534,-1.581,18.214],[-2.453,-1.639,18.237],[-2.370,-1.695,18.258],[-2.286,-1.750,18.278],[-2.202,-1.803,18.297],[-2.116,-1.855,18.314],[-2.030,-1.905,18.330],[-1.942,-1.954,18.345],[-1.854,-2.001,18.359],[-1.766,-2.048,18.372],[-1.677,-2.093,18.384],[-1.587,-2.137,18.396],[-1.497,-2.180,18.408],[-1.406,-2.222,18.421],[-1.315,-2.263,18.435],[-1.223,-2.302,18.459],[-1.130,-2.339,18.484],[-1.036,-2.373,18.509],[-0.941,-2.405,18.532],[-0.845,-2.435,18.555],[-0.749,-2.463,18.579],[-0.653,-2.488,18.603],[-0.555,-2.511,18.630],[-0.457,-2.531,18.658],[-0.359,-2.548,18.688],[-0.260,-2.562,18.720],[-0.160,-2.573,18.755],[-0.061,-2.580,18.792],[0.039,-2.583,18.831],[0.139,-2.583,18.871],[0.239,-2.578,18.912],[0.339,-2.569,18.954],[0.438,-2.556,18.992],[0.537,-2.540,19.026],[0.635,-2.521,19.059],[0.732,-2.498,19.091],[0.829,-2.472,19.123],[0.924,-2.443,19.155],[1.019,-2.411,19.185],[1.113,-2.377,19.214],[1.206,-2.339,19.241],[1.298,-2.300,19.267],[1.388,-2.258,19.290],[1.478,-2.214,19.312],[1.567,-2.168,19.332],[1.655,-2.121,19.350],[1.742,-2.072,19.366],[1.829,-2.022,19.381],[1.915,-1.970,19.395],[2.000,-1.918,19.407],[2.084,-1.864,19.419],[2.168,-1.810,19.431],[2.251,-1.754,19.443],[2.334,-1.698,19.455],[2.415,-1.640,19.468],[2.496,-1.581,19.482],[2.577,-1.522,19.498],[2.655,-1.460,19.521],[2.733,-1.396,19.550],[2.808,-1.331,19.577],[2.882,-1.263,19.602],[2.953,-1.194,19.628],[3.024,-1.122,19.653]]},
{name:"clone: with inverse ranges",track:0,crashed:11.90,laps:0.29,far:0.356,path:[[3.750,0.000,1.300],[3.774,0.097,1.347],[3.793,0.195,1.395],[3.808,0.294,1.444],[3.817,0.394,1.494],[3.822,0.494,1.544],[3.821,0.594,1.595],[3.816,0.693,1.648],[3.805,0.793,1.701],[3.788,0.891,1.755],[3.767,0.989,1.810],[3.739,1.085,1.867],[3.707,1.180,1.923],[3.669,1.272,1.981],[3.626,1.363,2.039],[3.577,1.450,2.098],[3.524,1.535,2.156],[3.466,1.616,2.215],[3.403,1.694,2.273],[3.336,1.767,2.332],[3.264,1.837,2.389],[3.189,1.903,2.447],[3.110,1.964,2.503],[3.027,2.021,2.559],[2.942,2.073,2.613],[2.854,2.121,2.667],[2.764,2.163,2.719],[2.671,2.202,2.770],[2.577,2.235,2.820],[2.481,2.264,2.869],[2.384,2.288,2.917],[2.286,2.307,2.963],[2.187,2.322,3.008],[2.088,2.333,3.051],[1.988,2.339,3.093],[1.888,2.341,3.134],[1.788,2.339,3.179],[1.688,2.333,3.221],[1.589,2.323,3.260],[1.490,2.309,3.297],[1.391,2.291,3.330],[1.293,2.270,3.359],[1.196,2.247,3.384],[1.099,2.222,3.405],[1.003,2.195,3.422],[0.907,2.167,3.432],[0.811,2.139,3.415],[0.714,2.114,3.383],[0.617,2.092,3.336],[0.518,2.077,3.265],[0.418,2.070,3.194],[0.318,2.068,3.132],[0.218,2.073,3.062],[0.119,2.086,2.978],[0.022,2.108,2.884],[-0.073,2.140,2.785],[-0.165,2.180,2.693],[-0.252,2.228,2.613],[-0.337,2.282,2.545],[-0.417,2.341,2.487],[-0.456,2.373,2.460]]},
{name:"after DAgger round 1",track:0,crashed:-1.00,laps:2.94,far:0.083,path:[[3.750,0.000,1.300],[3.774,0.097,1.349],[3.793,0.195,1.399],[3.807,0.294,1.448],[3.816,0.394,1.497],[3.820,0.494,1.547],[3.820,0.594,1.597],[3.814,0.694,1.648],[3.803,0.793,1.700],[3.787,0.892,1.753],[3.765,0.989,1.807],[3.739,1.086,1.862],[3.707,1.180,1.918],[3.669,1.273,1.975],[3.627,1.364,2.032],[3.579,1.451,2.091],[3.526,1.536,2.149],[3.468,1.618,2.208],[3.406,1.696,2.267],[3.339,1.770,2.326],[3.268,1.841,2.384],[3.193,1.907,2.442],[3.114,1.968,2.499],[3.032,2.026,2.555],[2.947,2.078,2.611],[2.859,2.126,2.666],[2.769,2.168,2.719],[2.676,2.206,2.772],[2.582,2.239,2.824],[2.486,2.268,2.874],[2.389,2.291,2.923],[2.290,2.310,2.971],[2.191,2.324,3.019],[2.092,2.333,3.064],[1.992,2.338,3.107],[1.892,2.339,3.148],[1.792,2.336,3.185],[1.692,2.330,3.221],[1.593,2.320,3.254],[1.494,2.306,3.286],[1.395,2.290,3.315],[1.297,2.271,3.342],[1.199,2.250,3.367],[1.102,2.226,3.390],[1.005,2.200,3.411],[0.909,2.172,3.429],[0.813,2.144,3.421],[0.717,2.117,3.407],[0.620,2.092,3.395],[0.523,2.068,3.383],[0.426,2.044,3.371],[0.329,2.022,3.358],[0.231,2.002,3.339],[0.132,1.984,3.311],[0.033,1.970,3.266],[-0.066,1.961,3.207],[-0.166,1.959,3.139],[-0.266,1.963,3.072],[-0.366,1.974,3.009],[-0.464,1.991,2.953],[-0.562,2.012,2.906],[-0.658,2.038,2.870],[-0.754,2.066,2.847],[-0.850,2.096,2.836],[-0.945,2.126,2.844],[-1.041,2.154,2.859],[-1.137,2.181,2.876],[-1.234,2.206,2.896],[-1.332,2.229,2.918],[-1.429,2.250,2.944],[-1.528,2.268,2.973],[-1.627,2.283,3.005],[-1.726,2.294,3.041],[-1.826,2.302,3.078],[-1.926,2.306,3.119],[-2.026,2.305,3.162],[-2.125,2.300,3.206],[-2.225,2.291,3.253],[-2.324,2.277,3.301],[-2.422,2.258,3.350],[-2.519,2.235,3.400],[-2.615,2.206,3.452],[-2.709,2.172,3.504],[-2.802,2.134,3.558],[-2.892,2.090,3.612],[-2.979,2.042,3.666],[-3.064,1.989,3.722],[-3.146,1.931,3.778],[-3.224,1.869,3.835],[-3.298,1.802,3.892],[-3.369,1.732,3.949],[-3.436,1.657,4.008],[-3.497,1.578,4.066],[-3.555,1.496,4.125],[-3.607,1.411,4.184],[-3.654,1.323,4.243],[-3.696,1.232,4.301],[-3.733,1.139,4.360],[-3.764,1.044,4.418],[-3.789,0.948,4.476],[-3.809,0.850,4.533],[-3.824,0.751,4.589],[-3.833,0.651,4.645],[-3.836,0.551,4.700],[-3.834,0.451,4.754],[-3.826,0.351,4.808],[-3.813,0.252,4.860],[-3.796,0.154,4.911],[-3.773,0.057,4.961],[-3.745,-0.040,5.009],[-3.713,-0.134,5.056],[-3.677,-0.227,5.102],[-3.636,-0.319,5.146],[-3.592,-0.408,5.188],[-3.544,-0.496,5.229],[-3.492,-0.582,5.269],[-3.437,-0.665,5.308],[-3.379,-0.747,5.344],[-3.319,-0.826,5.377],[-3.256,-0.904,5.408],[-3.190,-0.979,5.437],[-3.122,-1.053,5.464],[-3.053,-1.125,5.491],[-2.982,-1.195,5.516],[-2.909,-1.263,5.541],[-2.834,-1.330,5.565],[-2.758,-1.395,5.587],[-2.680,-1.458,5.610],[-2.601,-1.519,5.631],[-2.521,-1.579,5.651],[-2.440,-1.637,5.670],[-2.357,-1.693,5.688],[-2.274,-1.749,5.704],[-2.189,-1.803,5.720],[-2.104,-1.855,5.735],[-2.019,-1.907,5.749],[-1.932,-1.957,5.763],[-1.845,-2.006,5.776],[-1.757,-2.054,5.789],[-1.669,-2.100,5.803],[-1.580,-2.146,5.818],[-1.490,-2.190,5.834],[-1.399,-2.232,5.851],[-1.308,-2.273,5.872],[-1.216,-2.311,5.899],[-1.122,-2.347,5.924],[-1.028,-2.381,5.948],[-0.933,-2.412,5.972],[-0.838,-2.442,5.995],[-0.741,-2.469,6.020],[-0.644,-2.493,6.045],[-0.547,-2.515,6.071],[-0.449,-2.535,6.099],[-0.350,-2.551,6.129],[-0.251,-2.564,6.161],[-0.152,-2.574,6.195],[-0.052,-2.581,6.231],[0.048,-2.584,6.268],[0.148,-2.583,6.307],[0.248,-2.578,6.346],[0.348,-2.569,6.386],[0.447,-2.557,6.427],[0.545,-2.540,6.467],[0.643,-2.519,6.505],[0.740,-2.495,6.540],[0.836,-2.468,6.572],[0.932,-2.437,6.603],[1.026,-2.404,6.631],[1.120,-2.368,6.658],[1.212,-2.330,6.682],[1.304,-2.290,6.705],[1.394,-2.248,6.725],[1.484,-2.204,6.744],[1.573,-2.159,6.761],[1.662,-2.112,6.776],[1.749,-2.064,6.790],[1.836,-2.015,6.804],[1.923,-1.964,6.817],[2.008,-1.913,6.829],[2.093,-1.860,6.842],[2.178,-1.806,6.855],[2.261,-1.752,6.869],[2.344,-1.695,6.884],[2.426,-1.638,6.900],[2.507,-1.579,6.918],[2.587,-1.519,6.938],[2.665,-1.457,6.962],[2.742,-1.393,6.989],[2.817,-1.327,7.015],[2.890,-1.259,7.040],[2.962,-1.189,7.065],[3.032,-1.118,7.090],[3.100,-1.044,7.115],[3.166,-0.969,7.141],[3.230,-0.893,7.168],[3.292,-0.814,7.196],[3.352,-0.734,7.227],[3.409,-0.652,7.258],[3.463,-0.568,7.292],[3.515,-0.482,7.328],[3.563,-0.394,7.366],[3.607,-0.305,7.406],[3.648,-0.214,7.447],[3.685,-0.121,7.490],[3.718,-0.026,7.536],[3.747,0.069,7.582],[3.771,0.167,7.631],[3.790,0.265,7.680],[3.804,0.364,7.731],[3.813,0.463,7.784],[3.817,0.563,7.838],[3.815,0.663,7.892],[3.808,0.763,7.948],[3.795,0.862,8.005],[3.776,0.960,8.063],[3.752,1.057,8.121],[3.722,1.153,8.180],[3.686,1.246,8.239],[3.646,1.337,8.299],[3.599,1.426,8.358],[3.548,1.512,8.418],[3.491,1.594,8.478],[3.430,1.673,8.537],[3.364,1.748,8.596],[3.294,1.819,8.654],[3.219,1.886,8.711],[3.142,1.949,8.768],[3.060,2.007,8.824],[2.976,2.061,8.879],[2.889,2.110,8.934],[2.799,2.154,8.987],[2.707,2.194,9.040],[2.613,2.228,9.091],[2.518,2.258,9.141],[2.421,2.283,9.190],[2.323,2.303,9.238],[2.224,2.319,9.286],[2.125,2.330,9.332],[2.025,2.336,9.376],[1.925,2.339,9.417],[1.825,2.337,9.455],[1.725,2.332,9.492],[1.626,2.323,9.526],[1.526,2.311,9.558],[1.428,2.296,9.588],[1.329,2.278,9.616],[1.231,2.257,9.642],[1.134,2.234,9.666],[1.037,2.209,9.687],[0.941,2.182,9.707],[0.845,2.153,9.713],[0.749,2.126,9.698],[0.653,2.099,9.685],[0.556,2.074,9.673],[0.459,2.051,9.661],[0.361,2.028,9.648],[0.264,2.007,9.631],[0.165,1.988,9.606],[0.067,1.972,9.566],[-0.033,1.961,9.511],[-0.133,1.957,9.443],[-0.233,1.959,9.375],[-0.332,1.968,9.310],[-0.431,1.983,9.252],[-0.529,2.004,9.202],[-0.626,2.028,9.162],[-0.722,2.056,9.135],[-0.817,2.086,9.120],[-0.913,2.116,9.122],[-1.009,2.145,9.136],[-1.105,2.172,9.153],[-1.201,2.198,9.171],[-1.298,2.222,9.193],[-1.396,2.243,9.218],[-1.494,2.262,9.246],[-1.593,2.278,9.277],[-1.692,2.291,9.311],[-1.792,2.300,9.348],[-1.892,2.305,9.388],[-1.992,2.306,9.430],[-2.092,2.303,9.474],[-2.191,2.295,9.520],[-2.291,2.282,9.567],[-2.389,2.265,9.616],[-2.487,2.243,9.666],[-2.583,2.216,9.717],[-2.678,2.184,9.770],[-2.770,2.147,9.823],[-2.861,2.106,9.876],[-2.950,2.059,9.931],[-3.035,2.007,9.986],[-3.118,1.951,10.042],[-3.198,1.891,10.098],[-3.274,1.825,10.155],[-3.346,1.756,10.213],[-3.413,1.683,10.271],[-3.477,1.605,10.329],[-3.536,1.525,10.388],[-3.590,1.441,10.447],[-3.639,1.353,10.506],[-3.683,1.263,10.565],[-3.721,1.171,10.623],[-3.754,1.077,10.682],[-3.781,0.981,10.739],[-3.803,0.883,10.797],[-3.819,0.784,10.853],[-3.830,0.685,10.909],[-3.835,0.585,10.965],[-3.835,0.485,11.019],[-3.829,0.385,11.073],[-3.818,0.286,11.126],[-3.802,0.187,11.177],[-3.781,0.089,11.227],[-3.755,-0.007,11.276],[-3.725,-0.102,11.323],[-3.690,-0.196,11.370],[-3.651,-0.288,11.414],[-3.607,-0.378,11.457],[-3.561,-0.467,11.499],[-3.510,-0.553,11.539],[-3.456,-0.637,11.577],[-3.399,-0.719,11.615],[-3.340,-0.800,11.650],[-3.277,-0.878,11.681],[-3.212,-0.954,11.711],[-3.146,-1.028,11.738],[-3.077,-1.101,11.765],[-3.006,-1.171,11.791],[-2.934,-1.240,11.816],[-2.859,-1.307,11.840],[-2.784,-1.373,11.863],[-2.707,-1.436,11.885],[-2.628,-1.498,11.907],[-2.548,-1.559,11.927],[-2.467,-1.617,11.946],[-2.385,-1.674,11.965],[-2.302,-1.730,11.982],[-2.218,-1.784,11.998],[-2.133,-1.837,12.013],[-2.048,-1.889,12.028],[-1.962,-1.940,12.041],[-1.875,-1.989,12.055],[-1.787,-2.037,12.068],[-1.699,-2.084,12.082],[-1.610,-2.130,12.096],[-1.520,-2.175,12.111],[-1.430,-2.218,12.128],[-1.339,-2.259,12.148],[-1.247,-2.298,12.173],[-1.154,-2.335,12.199],[-1.060,-2.370,12.223],[-0.966,-2.402,12.247],[-0.870,-2.432,12.271],[-0.774,-2.460,12.294],[-0.677,-2.485,12.319],[-0.580,-2.508,12.345],[-0.482,-2.528,12.373],[-0.384,-2.546,12.402],[-0.285,-2.560,12.433],[-0.185,-2.571,12.467],[-0.086,-2.579,12.502],[0.014,-2.583,12.539],[0.114,-2.584,12.577],[0.214,-2.580,12.616],[0.314,-2.573,12.656],[0.413,-2.561,12.696],[0.512,-2.546,12.737],[0.610,-2.527,12.775],[0.707,-2.504,12.811],[0.804,-2.477,12.845],[0.900,-2.448,12.876],[0.994,-2.416,12.905],[1.088,-2.381,12.932],[1.181,-2.344,12.958],[1.273,-2.304,12.981],[1.364,-2.263,13.002],[1.454,-2.219,13.021],[1.543,-2.174,13.039],[1.632,-2.128,13.054],[1.720,-2.080,13.069],[1.807,-2.031,13.083],[1.893,-1.981,13.096],[1.979,-1.930,13.108],[2.065,-1.878,13.121],[2.149,-1.825,13.134],[2.233,-1.770,13.147],[2.316,-1.715,13.162],[2.398,-1.658,13.178],[2.480,-1.599,13.195],[2.560,-1.540,13.214],[2.639,-1.478,13.236],[2.716,-1.415,13.263],[2.792,-1.349,13.289],[2.866,-1.282,13.315],[2.938,-1.213,13.340],[3.008,-1.142,13.365],[3.077,-1.069,13.390],[3.144,-0.995,13.415],[3.209,-0.919,13.442],[3.271,-0.841,13.470],[3.332,-0.761,13.499],[3.390,-0.680,13.531],[3.445,-0.596,13.564],[3.497,-0.511,13.599],[3.547,-0.424,13.636],[3.593,-0.335,13.675],[3.635,-0.245,13.716],[3.673,-0.152,13.759],[3.708,-0.059,13.803],[3.738,0.037,13.849],[3.763,0.133,13.897],[3.784,0.231,13.946],[3.800,0.330,13.997],[3.811,0.429,14.049],[3.816,0.529,14.102],[3.816,0.629,14.157],[3.811,0.729,14.212],[3.800,0.828,14.269],[3.783,0.927,14.326],[3.761,1.025,14.384],[3.733,1.121,14.443],[3.699,1.215,14.502],[3.660,1.307,14.562],[3.615,1.396,14.621],[3.566,1.483,14.681],[3.511,1.566,14.741],[3.451,1.647,14.800],[3.387,1.723,14.859],[3.318,1.796,14.917],[3.245,1.864,14.975],[3.168,1.928,15.032],[3.088,1.988,15.088],[3.005,2.043,15.144],[2.919,2.094,15.199],[2.830,2.140,15.252],[2.738,2.181,15.305],[2.645,2.217,15.357],[2.550,2.248,15.408],[2.454,2.275,15.457],[2.356,2.297,15.505],[2.258,2.314,15.553],[2.159,2.327,15.600],[2.059,2.335,15.644],[1.959,2.338,15.686],[1.859,2.338,15.726],[1.759,2.334,15.763],[1.660,2.326,15.798],[1.560,2.315,15.830],[1.461,2.301,15.861],[1.363,2.284,15.890],[1.265,2.264,15.917],[1.167,2.242,15.941],[1.070,2.218,15.963],[0.974,2.191,15.984],[0.878,2.163,16.000],[0.782,2.135,15.984],[0.685,2.109,15.971],[0.589,2.083,15.959],[0.491,2.059,15.947],[0.394,2.036,15.935],[0.297,2.015,15.920],[0.198,1.995,15.899],[0.100,1.978,15.864],[0.001,1.965,15.814],[-0.099,1.959,15.751],[-0.199,1.959,15.682],[-0.299,1.965,15.616],[-0.398,1.978,15.555],[-0.496,1.997,15.502],[-0.593,2.020,15.459],[-0.690,2.047,15.427],[-0.785,2.076,15.408],[-0.881,2.106,15.402],[-0.976,2.135,15.415],[-1.072,2.163,15.431],[-1.169,2.189,15.449],[-1.266,2.214,15.469],[-1.363,2.236,15.493],[-1.461,2.256,15.519],[-1.560,2.273,15.549],[-1.659,2.287,15.583],[-1.758,2.297,15.619],[-1.858,2.303,15.657],[-1.958,2.306,15.699],[-2.058,2.304,15.742],[-2.158,2.298,15.787],[-2.257,2.287,15.834],[-2.356,2.271,15.883],[-2.454,2.251,15.932],[-2.551,2.226,15.983],[-2.646,2.195,16.035],[-2.740,2.160,16.088],[-2.831,2.120,16.141],[-2.921,2.075,16.196],[-3.007,2.025,16.251],[-3.091,1.971,16.306],[-3.172,1.911,16.363],[-3.249,1.848,16.420],[-3.322,1.780,16.477],[-3.391,1.708,16.535],[-3.456,1.632,16.593],[-3.517,1.552,16.652],[-3.572,1.469,16.710],[-3.623,1.383,16.769],[-3.669,1.294,16.828],[-3.709,1.202,16.887],[-3.744,1.108,16.945],[-3.773,1.013,17.003],[-3.797,0.916,17.061],[-3.815,0.817,17.118],[-3.827,0.718,17.174],[-3.834,0.618,17.229],[-3.836,0.519,17.284],[-3.832,0.419,17.338],[-3.823,0.319,17.391],[-3.808,0.220,17.443],[-3.789,0.122,17.494],[-3.764,0.025,17.543],[-3.735,-0.071,17.591],[-3.702,-0.165,17.637],[-3.664,-0.257,17.683],[-3.622,-0.348,17.726],[-3.577,-0.437,17.768],[-3.527,-0.524,17.809],[-3.475,-0.609,17.848],[-3.419,-0.692,17.886],[-3.360,-0.773,17.922],[-3.298,-0.852,17.954],[-3.234,-0.929,17.984],[-3.168,-1.004,18.012],[-3.100,-1.077,18.040],[-3.030,-1.148,18.066],[-2.958,-1.218,18.091],[-2.884,-1.285,18.115],[-2.809,-1.351,18.139],[-2.733,-1.415,18.161],[-2.654,-1.478,18.183],[-2.575,-1.539,18.204],[-2.494,-1.598,18.223],[-2.413,-1.655,18.242],[-2.330,-1.712,18.260],[-2.246,-1.766,18.276],[-2.162,-1.820,18.291],[-2.077,-1.872,18.306],[-1.990,-1.923,18.320],[-1.904,-1.973,18.333],[-1.816,-2.021,18.347],[-1.728,-2.069,18.360],[-1.640,-2.115,18.374],[-1.550,-2.160,18.389],[-1.460,-2.204,18.406],[-1.370,-2.245,18.424],[-1.278,-2.285,18.448],[-1.185,-2.323,18.474],[-1.092,-2.358,18.499],[-0.997,-2.391,18.522],[-0.902,-2.422,18.546],[-0.806,-2.450,18.570],[-0.710,-2.477,18.594],[-0.613,-2.500,18.619],[-0.515,-2.522,18.646],[-0.417,-2.540,18.675],[-0.318,-2.556,18.706],[-0.219,-2.568,18.738],[-0.119,-2.577,18.773],[-0.019,-2.582,18.809],[0.081,-2.584,18.847],[0.181,-2.582,18.886],[0.281,-2.576,18.926],[0.380,-2.566,18.966],[0.479,-2.551,19.007],[0.577,-2.533,19.046],[0.675,-2.512,19.083],[0.772,-2.486,19.117],[0.868,-2.458,19.149],[0.963,-2.427,19.179],[1.057,-2.393,19.207],[1.150,-2.356,19.233],[1.242,-2.318,19.256],[1.333,-2.277,19.278],[1.424,-2.234,19.298],[1.513,-2.190,19.316],[1.602,-2.144,19.332],[1.690,-2.096,19.347],[1.778,-2.048,19.361],[1.865,-1.998,19.374],[1.951,-1.947,19.387],[2.036,-1.896,19.400],[2.121,-1.843,19.412],[2.205,-1.789,19.426],[2.289,-1.733,19.440],[2.371,-1.677,19.455],[2.453,-1.619,19.472],[2.533,-1.560,19.491],[2.613,-1.499,19.512],[2.690,-1.436,19.538],[2.767,-1.372,19.564],[2.841,-1.305,19.590],[2.914,-1.236,19.615],[2.985,-1.166,19.640],[3.054,-1.094,19.664]]},
{name:"after DAgger round 3",track:0,crashed:-1.00,laps:2.95,far:0.089,path:[[3.750,0.000,1.300],[3.774,0.097,1.349],[3.793,0.195,1.399],[3.807,0.294,1.448],[3.816,0.394,1.497],[3.820,0.494,1.547],[3.819,0.594,1.598],[3.814,0.694,1.649],[3.803,0.793,1.701],[3.786,0.892,1.754],[3.765,0.989,1.808],[3.738,1.086,1.863],[3.706,1.180,1.919],[3.669,1.273,1.975],[3.626,1.363,2.033],[3.578,1.451,2.091],[3.525,1.536,2.149],[3.468,1.618,2.208],[3.405,1.696,2.267],[3.338,1.770,2.326],[3.267,1.841,2.384],[3.192,1.907,2.441],[3.113,1.968,2.498],[3.031,2.025,2.555],[2.946,2.078,2.610],[2.858,2.126,2.665],[2.768,2.168,2.719],[2.676,2.206,2.771],[2.581,2.240,2.823],[2.485,2.268,2.873],[2.388,2.291,2.922],[2.290,2.310,2.970],[2.191,2.324,3.018],[2.091,2.334,3.063],[1.992,2.339,3.107],[1.892,2.340,3.148],[1.792,2.337,3.188],[1.692,2.330,3.225],[1.592,2.319,3.260],[1.493,2.305,3.292],[1.395,2.288,3.322],[1.297,2.269,3.349],[1.199,2.247,3.373],[1.102,2.222,3.395],[1.006,2.196,3.415],[0.910,2.168,3.430],[0.814,2.140,3.420],[0.717,2.114,3.404],[0.621,2.089,3.388],[0.523,2.065,3.372],[0.426,2.043,3.355],[0.328,2.023,3.336],[0.229,2.005,3.314],[0.131,1.990,3.286],[0.031,1.978,3.244],[-0.068,1.971,3.189],[-0.168,1.970,3.128],[-0.268,1.975,3.068],[-0.368,1.986,3.012],[-0.466,2.002,2.962],[-0.564,2.023,2.920],[-0.661,2.047,2.887],[-0.758,2.073,2.865],[-0.854,2.101,2.854],[-0.950,2.130,2.856],[-1.046,2.157,2.870],[-1.142,2.183,2.886],[-1.239,2.207,2.905],[-1.337,2.229,2.927],[-1.435,2.249,2.951],[-1.533,2.266,2.979],[-1.632,2.280,3.010],[-1.732,2.291,3.044],[-1.831,2.299,3.081],[-1.931,2.302,3.121],[-2.031,2.302,3.163],[-2.131,2.297,3.207],[-2.231,2.288,3.253],[-2.330,2.274,3.301],[-2.428,2.255,3.350],[-2.525,2.231,3.401],[-2.621,2.202,3.452],[-2.715,2.169,3.505],[-2.807,2.130,3.559],[-2.897,2.086,3.613],[-2.985,2.038,3.668],[-3.069,1.985,3.724],[-3.151,1.927,3.781],[-3.229,1.864,3.838],[-3.303,1.797,3.895],[-3.374,1.726,3.953],[-3.440,1.651,4.011],[-3.502,1.573,4.070],[-3.558,1.491,4.129],[-3.610,1.405,4.188],[-3.657,1.317,4.247],[-3.699,1.226,4.306],[-3.735,1.133,4.364],[-3.766,1.037,4.422],[-3.791,0.941,4.480],[-3.810,0.843,4.537],[-3.824,0.744,4.593],[-3.833,0.644,4.649],[-3.836,0.544,4.704],[-3.833,0.444,4.758],[-3.825,0.344,4.811],[-3.812,0.245,4.863],[-3.794,0.147,4.914],[-3.771,0.050,4.963],[-3.743,-0.046,5.011],[-3.711,-0.141,5.058],[-3.674,-0.234,5.104],[-3.634,-0.325,5.147],[-3.589,-0.415,5.190],[-3.541,-0.503,5.231],[-3.489,-0.588,5.270],[-3.434,-0.672,5.309],[-3.376,-0.753,5.346],[-3.315,-0.832,5.380],[-3.252,-0.910,5.411],[-3.186,-0.985,5.441],[-3.118,-1.059,5.469],[-3.049,-1.130,5.496],[-2.977,-1.200,5.521],[-2.903,-1.268,5.546],[-2.828,-1.334,5.570],[-2.752,-1.398,5.593],[-2.674,-1.461,5.615],[-2.595,-1.522,5.636],[-2.514,-1.581,5.655],[-2.433,-1.639,5.674],[-2.350,-1.695,5.691],[-2.266,-1.750,5.707],[-2.182,-1.804,5.722],[-2.097,-1.856,5.736],[-2.011,-1.908,5.750],[-1.924,-1.958,5.763],[-1.837,-2.007,5.776],[-1.750,-2.055,5.789],[-1.661,-2.101,5.803],[-1.572,-2.147,5.817],[-1.482,-2.191,5.833],[-1.392,-2.233,5.851],[-1.300,-2.274,5.872],[-1.208,-2.312,5.897],[-1.115,-2.349,5.921],[-1.021,-2.383,5.945],[-0.926,-2.414,5.969],[-0.830,-2.444,5.993],[-0.734,-2.471,6.018],[-0.637,-2.496,6.044],[-0.540,-2.518,6.072],[-0.442,-2.537,6.101],[-0.343,-2.553,6.132],[-0.244,-2.566,6.165],[-0.144,-2.576,6.199],[-0.044,-2.582,6.235],[0.055,-2.584,6.273],[0.155,-2.583,6.312],[0.255,-2.578,6.351],[0.355,-2.569,6.391],[0.454,-2.555,6.431],[0.553,-2.538,6.471],[0.650,-2.517,6.508],[0.747,-2.493,6.543],[0.843,-2.465,6.576],[0.938,-2.434,6.607],[1.033,-2.401,6.636],[1.126,-2.365,6.662],[1.218,-2.326,6.686],[1.310,-2.286,6.709],[1.400,-2.243,6.729],[1.490,-2.199,6.747],[1.579,-2.154,6.763],[1.667,-2.107,6.778],[1.755,-2.058,6.792],[1.842,-2.009,6.805],[1.928,-1.958,6.818],[2.014,-1.907,6.830],[2.099,-1.854,6.842],[2.183,-1.800,6.855],[2.267,-1.745,6.869],[2.349,-1.689,6.884],[2.431,-1.632,6.901],[2.512,-1.573,6.919],[2.592,-1.513,6.939],[2.670,-1.451,6.963],[2.747,-1.387,6.988],[2.822,-1.321,7.013],[2.896,-1.253,7.038],[2.967,-1.183,7.063],[3.037,-1.112,7.088],[3.106,-1.039,7.114],[3.172,-0.964,7.140],[3.236,-0.887,7.168],[3.298,-0.808,7.198],[3.357,-0.728,7.229],[3.414,-0.646,7.261],[3.468,-0.562,7.296],[3.519,-0.476,7.333],[3.567,-0.388,7.371],[3.611,-0.298,7.411],[3.652,-0.207,7.453],[3.688,-0.114,7.496],[3.721,-0.019,7.541],[3.749,0.077,7.588],[3.772,0.174,7.636],[3.791,0.272,7.686],[3.804,0.372,7.737],[3.813,0.471,7.789],[3.816,0.571,7.843],[3.813,0.671,7.897],[3.806,0.771,7.953],[3.792,0.870,8.010],[3.773,0.968,8.067],[3.749,1.065,8.125],[3.718,1.160,8.184],[3.682,1.253,8.243],[3.641,1.345,8.303],[3.594,1.433,8.363],[3.542,1.518,8.422],[3.485,1.601,8.482],[3.424,1.679,8.541],[3.358,1.754,8.600],[3.287,1.825,8.658],[3.213,1.892,8.715],[3.135,1.954,8.772],[3.053,2.012,8.828],[2.968,2.065,8.883],[2.881,2.114,8.938],[2.791,2.158,8.991],[2.699,2.197,9.044],[2.605,2.231,9.095],[2.510,2.260,9.145],[2.413,2.285,9.193],[2.315,2.305,9.241],[2.216,2.320,9.289],[2.116,2.331,9.335],[2.017,2.337,9.378],[1.917,2.339,9.420],[1.817,2.337,9.461],[1.717,2.331,9.498],[1.617,2.322,9.534],[1.518,2.309,9.567],[1.419,2.293,9.598],[1.321,2.274,9.625],[1.224,2.252,9.650],[1.126,2.229,9.673],[1.030,2.203,9.693],[0.934,2.175,9.710],[0.838,2.147,9.707],[0.742,2.120,9.691],[0.645,2.095,9.675],[0.548,2.071,9.659],[0.450,2.049,9.642],[0.352,2.028,9.624],[0.254,2.010,9.603],[0.155,1.994,9.577],[0.056,1.981,9.539],[-0.043,1.972,9.486],[-0.143,1.970,9.427],[-0.243,1.974,9.366],[-0.343,1.983,9.309],[-0.442,1.998,9.258],[-0.540,2.017,9.213],[-0.637,2.041,9.178],[-0.734,2.067,9.153],[-0.830,2.094,9.139],[-0.926,2.123,9.136],[-1.022,2.150,9.150],[-1.118,2.177,9.165],[-1.215,2.201,9.184],[-1.313,2.224,9.204],[-1.410,2.244,9.228],[-1.509,2.262,9.255],[-1.608,2.277,9.286],[-1.707,2.289,9.319],[-1.807,2.297,9.355],[-1.907,2.302,9.394],[-2.007,2.302,9.435],[-2.106,2.299,9.479],[-2.206,2.290,9.525],[-2.305,2.278,9.572],[-2.404,2.260,9.621],[-2.501,2.237,9.671],[-2.597,2.210,9.722],[-2.692,2.177,9.775],[-2.785,2.140,9.828],[-2.875,2.098,9.883],[-2.963,2.050,9.938],[-3.049,1.998,9.993],[-3.131,1.942,10.050],[-3.210,1.880,10.107],[-3.285,1.815,10.164],[-3.357,1.745,10.222],[-3.424,1.671,10.280],[-3.487,1.593,10.339],[-3.545,1.511,10.398],[-3.598,1.427,10.456],[-3.646,1.339,10.515],[-3.689,1.249,10.574],[-3.726,1.156,10.633],[-3.759,1.061,10.691],[-3.785,0.965,10.749],[-3.806,0.867,10.806],[-3.821,0.768,10.862],[-3.831,0.669,10.918],[-3.835,0.569,10.973],[-3.834,0.469,11.028],[-3.828,0.369,11.081],[-3.816,0.270,11.133],[-3.799,0.171,11.184],[-3.777,0.074,11.234],[-3.751,-0.023,11.283],[-3.719,-0.118,11.330],[-3.684,-0.211,11.376],[-3.644,-0.303,11.420],[-3.601,-0.393,11.463],[-3.553,-0.481,11.504],[-3.503,-0.567,11.544],[-3.448,-0.651,11.582],[-3.391,-0.733,11.620],[-3.331,-0.813,11.655],[-3.268,-0.891,11.687],[-3.203,-0.967,11.717],[-3.136,-1.040,11.745],[-3.066,-1.112,11.772],[-2.995,-1.183,11.798],[-2.922,-1.251,11.823],[-2.847,-1.318,11.847],[-2.771,-1.382,11.870],[-2.693,-1.445,11.893],[-2.614,-1.507,11.914],[-2.534,-1.566,11.934],[-2.453,-1.625,11.952],[-2.371,-1.681,11.970],[-2.287,-1.737,11.986],[-2.203,-1.791,12.002],[-2.118,-1.843,12.016],[-2.032,-1.895,12.030],[-1.946,-1.945,12.043],[-1.859,-1.995,12.056],[-1.771,-2.043,12.069],[-1.683,-2.090,12.082],[-1.594,-2.135,12.097],[-1.505,-2.180,12.112],[-1.414,-2.223,12.129],[-1.323,-2.264,12.149],[-1.231,-2.303,12.174],[-1.138,-2.340,12.199],[-1.044,-2.374,12.222],[-0.950,-2.407,12.246],[-0.854,-2.437,12.270],[-0.758,-2.464,12.295],[-0.661,-2.490,12.321],[-0.564,-2.512,12.348],[-0.466,-2.532,12.377],[-0.368,-2.549,12.407],[-0.269,-2.563,12.440],[-0.169,-2.574,12.474],[-0.069,-2.581,12.509],[0.031,-2.584,12.547],[0.131,-2.584,12.585],[0.230,-2.579,12.624],[0.330,-2.571,12.664],[0.429,-2.559,12.704],[0.528,-2.543,12.744],[0.626,-2.523,12.782],[0.723,-2.499,12.818],[0.819,-2.472,12.851],[0.915,-2.442,12.883],[1.009,-2.409,12.912],[1.103,-2.374,12.939],[1.195,-2.336,12.964],[1.287,-2.296,12.987],[1.378,-2.254,13.007],[1.468,-2.210,13.026],[1.557,-2.165,13.043],[1.645,-2.118,13.058],[1.733,-2.070,13.072],[1.820,-2.021,13.085],[1.907,-1.971,13.098],[1.992,-1.920,13.110],[2.078,-1.867,13.122],[2.162,-1.814,13.135],[2.246,-1.759,13.149],[2.329,-1.703,13.164],[2.411,-1.646,13.180],[2.492,-1.588,13.197],[2.572,-1.528,13.217],[2.651,-1.466,13.239],[2.728,-1.403,13.265],[2.804,-1.337,13.290],[2.878,-1.270,13.315],[2.950,-1.201,13.340],[3.020,-1.130,13.365],[3.089,-1.057,13.390],[3.156,-0.983,13.417],[3.220,-0.906,13.445],[3.283,-0.828,13.473],[3.343,-0.748,13.504],[3.400,-0.666,13.536],[3.455,-0.583,13.570],[3.507,-0.497,13.606],[3.555,-0.410,13.644],[3.601,-0.321,13.684],[3.642,-0.230,13.725],[3.680,-0.137,13.768],[3.713,-0.043,13.813],[3.742,0.053,13.859],[3.767,0.150,13.907],[3.786,0.248,13.957],[3.801,0.347,14.007],[3.811,0.446,14.059],[3.815,0.546,14.112],[3.815,0.646,14.167],[3.808,0.746,14.222],[3.796,0.845,14.279],[3.779,0.944,14.336],[3.755,1.041,14.394],[3.726,1.137,14.453],[3.692,1.230,14.512],[3.652,1.322,14.571],[3.606,1.411,14.631],[3.556,1.497,14.691],[3.500,1.580,14.750],[3.440,1.660,14.810],[3.374,1.736,14.869],[3.305,1.808,14.927],[3.232,1.876,14.984],[3.154,1.939,15.041],[3.074,1.998,15.097],[2.990,2.053,15.153],[2.903,2.102,15.207],[2.814,2.147,15.261],[2.722,2.188,15.314],[2.629,2.223,15.365],[2.533,2.254,15.416],[2.437,2.279,15.465],[2.339,2.301,15.513],[2.241,2.317,15.560],[2.141,2.329,15.607],[2.042,2.336,15.651],[1.942,2.339,15.693],[1.842,2.338,15.734],[1.742,2.333,15.773],[1.642,2.324,15.808],[1.543,2.312,15.842],[1.444,2.297,15.873],[1.346,2.279,15.902],[1.248,2.258,15.927],[1.151,2.235,15.950],[1.054,2.209,15.971],[0.958,2.182,15.989],[0.862,2.154,15.995],[0.766,2.127,15.978],[0.669,2.101,15.962],[0.572,2.077,15.946],[0.474,2.054,15.930],[0.377,2.033,15.912],[0.279,2.014,15.892],[0.180,1.997,15.867],[0.081,1.983,15.833],[-0.019,1.974,15.784],[-0.119,1.970,15.725],[-0.219,1.972,15.664],[-0.318,1.980,15.606],[-0.417,1.994,15.553],[-0.516,2.012,15.507],[-0.613,2.034,15.469],[-0.710,2.060,15.441],[-0.806,2.087,15.424],[-0.902,2.116,15.419],[-0.998,2.144,15.430],[-1.094,2.170,15.445],[-1.191,2.195,15.462],[-1.288,2.218,15.482],[-1.386,2.239,15.505],[-1.484,2.258,15.531],[-1.583,2.274,15.561],[-1.682,2.286,15.593],[-1.782,2.296,15.629],[-1.882,2.301,15.667],[-1.982,2.303,15.708],[-2.082,2.300,15.751],[-2.181,2.293,15.796],[-2.281,2.281,15.843],[-2.379,2.265,15.892],[-2.477,2.243,15.942],[-2.573,2.217,15.993],[-2.668,2.186,16.045],[-2.762,2.150,16.098],[-2.853,2.109,16.152],[-2.942,2.063,16.207],[-3.028,2.012,16.263],[-3.111,1.956,16.319],[-3.191,1.896,16.376],[-3.267,1.831,16.433],[-3.339,1.762,16.491],[-3.408,1.689,16.549],[-3.471,1.612,16.607],[-3.531,1.532,16.666],[-3.585,1.448,16.725],[-3.635,1.361,16.784],[-3.679,1.271,16.843],[-3.718,1.179,16.901],[-3.751,1.085,16.960],[-3.779,0.989,17.018],[-3.801,0.892,17.075],[-3.818,0.793,17.131],[-3.829,0.694,17.187],[-3.835,0.594,17.243],[-3.835,0.494,17.297],[-3.830,0.394,17.351],[-3.819,0.295,17.404],[-3.804,0.196,17.455],[-3.783,0.098,17.505],[-3.758,0.001,17.554],[-3.728,-0.094,17.601],[-3.693,-0.188,17.648],[-3.655,-0.280,17.692],[-3.612,-0.371,17.735],[-3.566,-0.459,17.777],[-3.516,-0.546,17.817],[-3.462,-0.630,17.856],[-3.406,-0.713,17.894],[-3.346,-0.793,17.930],[-3.284,-0.872,17.962],[-3.219,-0.948,17.993],[-3.152,-1.022,18.021],[-3.084,-1.095,18.049],[-3.013,-1.165,18.075],[-2.940,-1.234,18.100],[-2.866,-1.301,18.125],[-2.790,-1.366,18.148],[-2.713,-1.430,18.170],[-2.634,-1.492,18.192],[-2.554,-1.552,18.212],[-2.473,-1.610,18.231],[-2.391,-1.667,18.249],[-2.308,-1.723,18.266],[-2.224,-1.777,18.281],[-2.139,-1.830,18.296],[-2.054,-1.882,18.310],[-1.968,-1.933,18.323],[-1.881,-1.982,18.336],[-1.793,-2.031,18.349],[-1.705,-2.078,18.362],[-1.616,-2.124,18.376],[-1.527,-2.169,18.391],[-1.437,-2.212,18.408],[-1.346,-2.254,18.427],[-1.254,-2.294,18.451],[-1.161,-2.331,18.476],[-1.068,-2.366,18.500],[-0.973,-2.399,18.523],[-0.878,-2.430,18.547],[-0.782,-2.458,18.572],[-0.686,-2.484,18.597],[-0.588,-2.507,18.624],[-0.491,-2.528,18.652],[-0.392,-2.545,18.683],[-0.293,-2.560,18.715],[-0.194,-2.571,18.748],[-0.094,-2.579,18.784],[0.006,-2.584,18.820],[0.106,-2.584,18.859],[0.206,-2.581,18.898],[0.305,-2.574,18.937],[0.405,-2.562,18.977],[0.504,-2.547,19.017],[0.602,-2.528,19.056],[0.699,-2.505,19.092],[0.796,-2.479,19.126],[0.891,-2.450,19.158],[0.986,-2.418,19.188],[1.080,-2.383,19.215],[1.172,-2.346,19.241],[1.264,-2.306,19.264],[1.355,-2.265,19.285],[1.445,-2.221,19.305],[1.535,-2.177,19.322],[1.623,-2.130,19.338],[1.711,-2.082,19.352],[1.798,-2.034,19.365],[1.885,-1.984,19.378],[1.971,-1.933,19.390],[2.056,-1.880,19.403],[2.141,-1.827,19.415],[2.225,-1.773,19.429],[2.308,-1.717,19.443],[2.391,-1.661,19.459],[2.472,-1.603,19.476],[2.552,-1.543,19.495],[2.631,-1.482,19.516],[2.709,-1.419,19.542],[2.785,-1.354,19.567],[2.859,-1.287,19.592],[2.932,-1.218,19.617],[3.003,-1.148,19.642],[3.072,-1.075,19.667]]},
{name:"new track: straight line",track:1,crashed:-1.00,laps:3.43,far:0.101,path:[[2.875,0.000,1.098],[2.918,0.090,1.148],[2.956,0.183,1.198],[2.989,0.277,1.249],[3.018,0.373,1.303],[3.041,0.470,1.359],[3.058,0.569,1.418],[3.070,0.668,1.481],[3.075,0.768,1.547],[3.073,0.868,1.617],[3.063,0.967,1.691],[3.047,1.066,1.768],[3.022,1.163,1.847],[2.990,1.258,1.928],[2.950,1.349,2.011],[2.903,1.437,2.093],[2.849,1.521,2.176],[2.788,1.600,2.259],[2.721,1.674,2.341],[2.647,1.742,2.422],[2.569,1.805,2.502],[2.486,1.860,2.584],[2.398,1.909,2.662],[2.308,1.951,2.737],[2.214,1.986,2.808],[2.118,2.015,2.876],[2.021,2.037,2.939],[1.922,2.053,2.997],[1.823,2.064,3.052],[1.723,2.070,3.103],[1.623,2.072,3.136],[1.523,2.070,3.166],[1.423,2.066,3.199],[1.324,2.058,3.235],[1.224,2.046,3.273],[1.125,2.031,3.313],[1.027,2.011,3.361],[0.931,1.986,3.412],[0.835,1.956,3.464],[0.740,1.924,3.460],[0.645,1.894,3.447],[0.550,1.864,3.441],[0.454,1.834,3.440],[0.359,1.805,3.441],[0.263,1.776,3.434],[0.167,1.749,3.397],[0.069,1.727,3.342],[-0.030,1.711,3.280],[-0.129,1.701,3.209],[-0.229,1.700,3.126],[-0.329,1.706,3.053],[-0.428,1.719,2.990],[-0.526,1.737,2.936],[-0.624,1.761,2.891],[-0.720,1.788,2.856],[-0.815,1.817,2.837],[-0.911,1.847,2.832],[-1.006,1.878,2.833],[-1.101,1.908,2.841],[-1.197,1.937,2.857],[-1.293,1.963,2.881],[-1.391,1.987,2.914],[-1.489,2.007,2.955],[-1.587,2.023,3.004],[-1.687,2.033,3.059],[-1.787,2.038,3.121],[-1.887,2.035,3.188],[-1.986,2.026,3.260],[-2.085,2.010,3.334],[-2.182,1.986,3.410],[-2.277,1.955,3.488],[-2.369,1.917,3.566],[-2.458,1.871,3.646],[-2.543,1.818,3.725],[-2.624,1.759,3.805],[-2.699,1.694,3.885],[-2.769,1.622,3.965],[-2.834,1.546,4.046],[-2.891,1.464,4.126],[-2.943,1.378,4.206],[-2.987,1.289,4.285],[-3.024,1.196,4.364],[-3.053,1.100,4.443],[-3.075,1.003,4.521],[-3.089,0.904,4.599],[-3.095,0.804,4.677],[-3.094,0.704,4.751],[-3.086,0.604,4.823],[-3.071,0.505,4.892],[-3.049,0.408,4.957],[-3.021,0.312,5.019],[-2.987,0.218,5.078],[-2.948,0.126,5.129],[-2.905,0.035,5.176],[-2.858,-0.053,5.217],[-2.808,-0.139,5.250],[-2.755,-0.224,5.280],[-2.700,-0.308,5.308],[-2.642,-0.389,5.338],[-2.582,-0.469,5.370],[-2.519,-0.547,5.403],[-2.454,-0.623,5.436],[-2.386,-0.696,5.468],[-2.316,-0.768,5.499],[-2.244,-0.837,5.525],[-2.171,-0.905,5.546],[-2.096,-0.972,5.559],[-2.021,-1.037,5.565],[-1.946,-1.103,5.564],[-1.871,-1.170,5.556],[-1.796,-1.236,5.545],[-1.723,-1.304,5.529],[-1.651,-1.374,5.512],[-1.580,-1.444,5.492],[-1.511,-1.516,5.472],[-1.443,-1.590,5.453],[-1.376,-1.664,5.437],[-1.310,-1.739,5.428],[-1.245,-1.815,5.431],[-1.179,-1.890,5.435],[-1.112,-1.965,5.442],[-1.045,-2.039,5.454],[-0.977,-2.112,5.471],[-0.907,-2.183,5.495],[-0.835,-2.253,5.528],[-0.760,-2.320,5.570],[-0.683,-2.383,5.622],[-0.601,-2.441,5.685],[-0.516,-2.493,5.757],[-0.428,-2.539,5.838],[-0.335,-2.577,5.924],[-0.240,-2.607,6.012],[-0.142,-2.629,6.101],[-0.043,-2.641,6.190],[0.057,-2.645,6.280],[0.157,-2.640,6.372],[0.256,-2.625,6.461],[0.353,-2.602,6.546],[0.448,-2.571,6.629],[0.540,-2.533,6.707],[0.629,-2.488,6.780],[0.715,-2.436,6.844],[0.798,-2.380,6.899],[0.878,-2.320,6.943],[0.955,-2.257,6.982],[1.030,-2.191,7.021],[1.103,-2.122,7.060],[1.172,-2.050,7.099],[1.239,-1.976,7.137],[1.303,-1.899,7.172],[1.364,-1.820,7.203],[1.424,-1.739,7.227],[1.482,-1.658,7.242],[1.539,-1.576,7.247],[1.596,-1.494,7.245],[1.654,-1.412,7.235],[1.712,-1.331,7.219],[1.773,-1.251,7.198],[1.835,-1.173,7.176],[1.899,-1.096,7.154],[1.964,-1.020,7.133],[2.031,-0.946,7.114],[2.099,-0.873,7.098],[2.168,-0.801,7.086],[2.238,-0.729,7.083],[2.307,-0.657,7.092],[2.376,-0.584,7.103],[2.443,-0.510,7.117],[2.510,-0.435,7.133],[2.575,-0.360,7.153],[2.638,-0.282,7.177],[2.700,-0.203,7.206],[2.758,-0.122,7.240],[2.814,-0.039,7.279],[2.866,0.046,7.324],[2.914,0.134,7.374],[2.957,0.224,7.429],[2.995,0.317,7.489],[3.027,0.411,7.554],[3.052,0.508,7.623],[3.071,0.606,7.695],[3.082,0.706,7.770],[3.085,0.806,7.848],[3.081,0.906,7.927],[3.069,1.005,8.008],[3.048,1.103,8.090],[3.020,1.199,8.172],[2.984,1.292,8.254],[2.940,1.382,8.336],[2.890,1.468,8.418],[2.832,1.549,8.499],[2.768,1.626,8.580],[2.698,1.698,8.660],[2.622,1.763,8.739],[2.542,1.823,8.819],[2.457,1.875,8.897],[2.368,1.922,8.972],[2.276,1.961,9.045],[2.182,1.994,9.114],[2.086,2.021,9.179],[1.988,2.041,9.240],[1.889,2.056,9.297],[1.789,2.066,9.350],[1.690,2.070,9.400],[1.590,2.071,9.428],[1.490,2.069,9.459],[1.390,2.063,9.493],[1.290,2.054,9.529],[1.191,2.041,9.568],[1.092,2.024,9.610],[0.995,2.003,9.660],[0.898,1.977,9.712],[0.803,1.946,9.745],[0.708,1.915,9.729],[0.612,1.886,9.722],[0.517,1.856,9.721],[0.421,1.827,9.723],[0.326,1.798,9.725],[0.230,1.769,9.709],[0.133,1.743,9.665],[0.035,1.723,9.607],[-0.064,1.709,9.544],[-0.163,1.701,9.467],[-0.263,1.702,9.387],[-0.363,1.710,9.317],[-0.462,1.725,9.256],[-0.560,1.745,9.205],[-0.657,1.769,9.163],[-0.753,1.797,9.130],[-0.848,1.827,9.118],[-0.943,1.858,9.114],[-1.039,1.888,9.118],[-1.134,1.918,9.128],[-1.230,1.946,9.147],[-1.327,1.972,9.174],[-1.424,1.994,9.210],[-1.522,2.013,9.254],[-1.621,2.027,9.305],[-1.721,2.035,9.363],[-1.821,2.038,9.427],[-1.921,2.033,9.496],[-2.020,2.022,9.568],[-2.118,2.003,9.643],[-2.215,1.976,9.720],[-2.309,1.943,9.798],[-2.400,1.902,9.877],[-2.488,1.854,9.956],[-2.571,1.799,10.036],[-2.650,1.737,10.116],[-2.724,1.670,10.196],[-2.792,1.597,10.276],[-2.854,1.518,10.356],[-2.910,1.435,10.436],[-2.958,1.348,10.516],[-3.000,1.257,10.596],[-3.034,1.163,10.675],[-3.061,1.067,10.753],[-3.081,0.969,10.831],[-3.092,0.869,10.909],[-3.096,0.770,10.986],[-3.092,0.670,11.060],[-3.081,0.570,11.130],[-3.064,0.472,11.198],[-3.040,0.375,11.262],[-3.010,0.279,11.323],[-2.974,0.186,11.379],[-2.934,0.094,11.429],[-2.889,0.005,11.474],[-2.841,-0.083,11.513],[-2.790,-0.169,11.544],[-2.736,-0.253,11.573],[-2.680,-0.336,11.601],[-2.622,-0.417,11.632],[-2.561,-0.496,11.665],[-2.497,-0.573,11.698],[-2.431,-0.648,11.731],[-2.362,-0.721,11.762],[-2.292,-0.792,11.791],[-2.219,-0.861,11.816],[-2.145,-0.928,11.834],[-2.070,-0.994,11.845],[-1.995,-1.060,11.848],[-1.920,-1.126,11.845],[-1.845,-1.192,11.836],[-1.771,-1.260,11.823],[-1.698,-1.328,11.807],[-1.626,-1.398,11.788],[-1.556,-1.469,11.768],[-1.487,-1.541,11.749],[-1.420,-1.615,11.731],[-1.353,-1.690,11.715],[-1.288,-1.765,11.714],[-1.222,-1.840,11.717],[-1.155,-1.915,11.721],[-1.089,-1.990,11.729],[-1.021,-2.064,11.743],[-0.952,-2.136,11.762],[-0.882,-2.207,11.788],[-0.809,-2.276,11.824],[-0.734,-2.341,11.869],[-0.655,-2.403,11.925],[-0.572,-2.459,11.991],[-0.486,-2.510,12.067],[-0.396,-2.553,12.150],[-0.303,-2.589,12.237],[-0.206,-2.616,12.325],[-0.108,-2.634,12.415],[-0.009,-2.644,12.504],[0.091,-2.644,12.595],[0.191,-2.636,12.686],[0.289,-2.618,12.774],[0.386,-2.593,12.858],[0.480,-2.559,12.939],[0.571,-2.518,13.016],[0.659,-2.471,13.086],[0.744,-2.418,13.148],[0.826,-2.360,13.199],[0.905,-2.299,13.240],[0.982,-2.235,13.279],[1.056,-2.167,13.318],[1.127,-2.097,13.357],[1.196,-2.025,13.396],[1.261,-1.949,13.433],[1.325,-1.872,13.467],[1.385,-1.792,13.495],[1.444,-1.711,13.516],[1.501,-1.630,13.528],[1.559,-1.547,13.531],[1.616,-1.465,13.526],[1.674,-1.384,13.513],[1.733,-1.303,13.495],[1.794,-1.224,13.474],[1.857,-1.146,13.452],[1.921,-1.070,13.430],[1.987,-0.994,13.409],[2.054,-0.921,13.392],[2.123,-0.848,13.377],[2.192,-0.776,13.366],[2.262,-0.704,13.368],[2.331,-0.632,13.378],[2.399,-0.559,13.390],[2.467,-0.485,13.405],[2.533,-0.410,13.422],[2.597,-0.333,13.444],[2.660,-0.255,13.469],[2.720,-0.176,13.500],[2.778,-0.094,13.536],[2.833,-0.010,13.577],[2.883,0.076,13.624],[2.929,0.165,13.676],[2.971,0.256,13.733],[3.007,0.349,13.795],[3.036,0.445,13.861],[3.059,0.542,13.931],[3.075,0.641,14.004],[3.084,0.740,14.080],[3.085,0.840,14.158],[3.078,0.940,14.238],[3.063,1.039,14.319],[3.039,1.136,14.401],[3.008,1.231,14.483],[2.970,1.323,14.565],[2.924,1.412,14.648],[2.870,1.496,14.729],[2.810,1.576,14.810],[2.744,1.651,14.891],[2.672,1.721,14.970],[2.595,1.784,15.049],[2.513,1.841,15.129],[2.427,1.892,15.206],[2.337,1.936,15.281],[2.244,1.973,15.352],[2.149,2.004,15.420],[2.052,2.029,15.484],[1.954,2.047,15.543],[1.855,2.060,15.599],[1.755,2.068,15.651],[1.655,2.070,15.694],[1.555,2.070,15.723],[1.455,2.067,15.754],[1.355,2.060,15.789],[1.256,2.050,15.826],[1.157,2.035,15.865],[1.059,2.017,15.910],[0.961,1.994,15.960],[0.865,1.966,16.013],[0.771,1.934,16.027],[0.675,1.904,16.012],[0.580,1.874,16.006],[0.484,1.845,16.005],[0.389,1.815,16.007],[0.293,1.786,16.005],[0.197,1.758,15.979],[0.100,1.734,15.928],[0.002,1.716,15.867],[-0.098,1.704,15.803],[-0.198,1.700,15.722],[-0.297,1.703,15.644],[-0.397,1.714,15.577],[-0.495,1.730,15.520],[-0.593,1.752,15.472],[-0.690,1.778,15.432],[-0.785,1.807,15.407],[-0.881,1.837,15.400],[-0.976,1.868,15.398],[-1.071,1.898,15.404],[-1.167,1.927,15.417],[-1.263,1.955,15.438],[-1.360,1.979,15.468],[-1.458,2.001,15.506],[-1.556,2.018,15.553],[-1.655,2.030,15.607],[-1.755,2.037,15.667],[-1.855,2.037,15.733],[-1.955,2.030,15.803],[-2.054,2.016,15.876],[-2.151,1.995,15.952],[-2.247,1.966,16.029],[-2.340,1.930,16.108],[-2.430,1.886,16.187],[-2.517,1.836,16.267],[-2.599,1.779,16.346],[-2.676,1.715,16.426],[-2.748,1.646,16.507],[-2.814,1.571,16.587],[-2.874,1.491,16.667],[-2.927,1.406,16.747],[-2.973,1.317,16.826],[-3.013,1.225,16.906],[-3.044,1.131,16.985],[-3.069,1.034,17.063],[-3.085,0.935,17.141],[-3.094,0.835,17.219],[-3.095,0.736,17.295],[-3.089,0.636,17.367],[-3.076,0.537,17.437],[-3.056,0.439,17.503],[-3.030,0.342,17.566],[-2.998,0.247,17.626],[-2.961,0.155,17.680],[-2.919,0.064,17.728],[-2.873,-0.025,17.771],[-2.824,-0.112,17.807],[-2.772,-0.198,17.837],[-2.717,-0.281,17.865],[-2.661,-0.364,17.895],[-2.601,-0.444,17.926],[-2.539,-0.523,17.959],[-2.475,-0.599,17.992],[-2.408,-0.673,18.025],[-2.339,-0.745,18.056],[-2.267,-0.815,18.084],[-2.194,-0.884,18.106],[-2.120,-0.951,18.122],[-2.045,-1.017,18.130],[-1.969,-1.082,18.131],[-1.894,-1.149,18.125],[-1.820,-1.215,18.115],[-1.746,-1.283,18.101],[-1.674,-1.352,18.084],[-1.602,-1.422,18.065],[-1.533,-1.493,18.045],[-1.464,-1.566,18.026],[-1.397,-1.640,18.008],[-1.331,-1.716,17.994],[-1.265,-1.791,17.997],[-1.199,-1.866,18.000],[-1.133,-1.941,18.006],[-1.066,-2.015,18.016],[-0.998,-2.089,18.031],[-0.929,-2.161,18.053],[-0.858,-2.231,18.083],[-0.784,-2.299,18.121],[-0.707,-2.363,18.170],[-0.627,-2.423,18.230],[-0.544,-2.477,18.299],[-0.456,-2.526,18.378],[-0.365,-2.566,18.462],[-0.270,-2.599,18.550],[-0.173,-2.623,18.639],[-0.074,-2.638,18.728],[0.025,-2.645,18.818],[0.125,-2.642,18.909],[0.225,-2.631,19.000],[0.322,-2.610,19.086],[0.418,-2.582,19.169],[0.511,-2.546,19.249],[0.602,-2.503,19.324],[0.689,-2.453,19.391],[0.772,-2.399,19.450],[0.853,-2.340,19.497],[0.931,-2.277,19.537],[1.007,-2.212,19.575],[1.080,-2.144,19.614],[1.151,-2.073,19.653],[1.218,-1.999,19.692],[1.283,-1.923,19.728],[1.345,-1.845,19.760],[1.405,-1.765,19.786],[1.464,-1.684,19.804],[1.521,-1.602,19.813],[1.578,-1.520,19.813],[1.635,-1.438,19.805],[1.694,-1.356,19.791],[1.754,-1.276,19.771],[1.815,-1.197,19.749],[1.878,-1.120,19.727],[1.943,-1.044,19.706],[2.010,-0.969,19.686],[2.077,-0.896,19.669],[2.146,-0.823,19.656],[2.216,-0.751,19.647],[2.286,-0.680,19.654],[2.354,-0.607,19.665],[2.422,-0.534,19.677],[2.489,-0.460,19.693],[2.555,-0.384,19.712],[2.619,-0.307,19.735],[2.681,-0.229,19.763],[2.741,-0.148,19.795],[2.797,-0.066,19.833],[2.850,0.019,19.876],[2.900,0.106,19.925],[2.944,0.195,19.978],[2.984,0.287,20.037],[3.017,0.381,20.100],[3.045,0.477,20.168],[3.066,0.575,20.239],[3.079,0.674,20.313],[3.085,0.774,20.390],[3.083,0.874,20.468],[3.073,0.973,20.549],[3.056,1.072,20.630],[3.030,1.168,20.712],[2.996,1.263,20.794],[2.955,1.354,20.876],[2.906,1.441,20.958],[2.851,1.524,21.040],[2.789,1.602,21.121],[2.720,1.676,21.201],[2.647,1.743,21.280],[2.568,1.804,21.360],[2.484,1.859,21.439],[2.397,1.908,21.515],[2.306,1.949,21.589],[2.212,1.984,21.659],[2.116,2.013,21.726],[2.019,2.035,21.788],[1.920,2.052,21.846],[1.821,2.063,21.900],[1.721,2.069,21.951],[1.621,2.071,21.984],[1.521,2.070,22.014],[1.421,2.065,22.047],[1.322,2.058,22.083],[1.222,2.046,22.122],[1.124,2.030,22.162],[1.026,2.011,22.210],[0.929,1.986,22.262],[0.833,1.956,22.314],[0.739,1.924,22.310],[0.643,1.893,22.297],[0.548,1.864,22.291],[0.452,1.834,22.290],[0.357,1.805,22.291],[0.261,1.775,22.283],[0.165,1.749,22.246],[0.067,1.727,22.190],[-0.031,1.711,22.128],[-0.131,1.701,22.057],[-0.231,1.700,21.974],[-0.331,1.706,21.901],[-0.430,1.719,21.839],[-0.528,1.738,21.785],[-0.625,1.761,21.740],[-0.722,1.788,21.705],[-0.817,1.818,21.686],[-0.912,1.848,21.681],[-1.008,1.878,21.682],[-1.103,1.908,21.691],[-1.199,1.937,21.707],[-1.295,1.964,21.731],[-1.392,1.988,21.764],[-1.490,2.008,21.805],[-1.589,2.023,21.854],[-1.689,2.033,21.910],[-1.788,2.038,21.972],[-1.888,2.035,22.039],[-1.988,2.026,22.111],[-2.087,2.010,22.185],[-2.184,1.986,22.261],[-2.279,1.954,22.339],[-2.371,1.916,22.417],[-2.460,1.870,22.497],[-2.545,1.817,22.576],[-2.625,1.758,22.656],[-2.701,1.692,22.736],[-2.771,1.621,22.816],[-2.835,1.544,22.897],[-2.892,1.463,22.977],[-2.943,1.377,23.057]]},
{name:"new track: with inverse ranges",track:1,crashed:9.70,laps:0.28,far:0.352,path:[[2.875,0.000,1.098],[2.917,0.091,1.152],[2.955,0.183,1.208],[2.987,0.278,1.264],[3.014,0.374,1.323],[3.035,0.472,1.383],[3.049,0.571,1.446],[3.058,0.671,1.511],[3.060,0.771,1.578],[3.055,0.870,1.648],[3.042,0.970,1.721],[3.023,1.068,1.796],[2.996,1.164,1.873],[2.961,1.258,1.952],[2.920,1.349,2.032],[2.871,1.436,2.113],[2.815,1.519,2.194],[2.753,1.597,2.275],[2.684,1.670,2.355],[2.610,1.737,2.433],[2.531,1.798,2.511],[2.448,1.853,2.586],[2.360,1.902,2.660],[2.270,1.944,2.731],[2.176,1.980,2.799],[2.081,2.010,2.865],[1.984,2.033,2.928],[1.885,2.051,2.989],[1.786,2.063,3.046],[1.686,2.069,3.101],[1.586,2.069,3.156],[1.486,2.064,3.209],[1.387,2.055,3.260],[1.288,2.040,3.307],[1.190,2.021,3.348],[1.092,1.998,3.383],[0.996,1.972,3.414],[0.900,1.944,3.441],[0.805,1.914,3.439],[0.708,1.886,3.407],[0.611,1.863,3.360],[0.513,1.845,3.293],[0.413,1.835,3.206],[0.313,1.834,3.122],[0.214,1.841,3.036],[0.115,1.859,2.924],[0.020,1.889,2.773],[-0.069,1.934,2.615],[-0.151,1.991,2.484],[-0.189,2.023,2.435]]},
{name:"new track: after DAgger",track:1,crashed:-1.00,laps:3.44,far:0.105,path:[[2.875,0.000,1.098],[2.917,0.091,1.154],[2.955,0.183,1.209],[2.987,0.278,1.266],[3.013,0.374,1.323],[3.034,0.472,1.382],[3.049,0.571,1.442],[3.058,0.671,1.504],[3.061,0.771,1.569],[3.057,0.870,1.636],[3.046,0.970,1.706],[3.028,1.068,1.778],[3.003,1.165,1.853],[2.971,1.260,1.931],[2.931,1.351,2.010],[2.884,1.439,2.090],[2.830,1.524,2.172],[2.769,1.603,2.254],[2.702,1.677,2.336],[2.629,1.746,2.417],[2.551,1.808,2.497],[2.469,1.864,2.573],[2.382,1.914,2.648],[2.292,1.957,2.721],[2.199,1.994,2.792],[2.103,2.024,2.861],[2.006,2.048,2.927],[1.908,2.065,2.992],[1.808,2.076,3.054],[1.709,2.082,3.112],[1.609,2.081,3.165],[1.509,2.076,3.215],[1.409,2.065,3.262],[1.310,2.051,3.306],[1.212,2.032,3.345],[1.115,2.009,3.379],[1.018,1.984,3.411],[0.922,1.956,3.439],[0.827,1.925,3.453],[0.731,1.895,3.440],[0.636,1.867,3.427],[0.539,1.839,3.414],[0.443,1.813,3.401],[0.346,1.789,3.386],[0.249,1.765,3.369],[0.151,1.745,3.340],[0.052,1.728,3.289],[-0.047,1.717,3.220],[-0.147,1.714,3.143],[-0.247,1.719,3.070],[-0.346,1.730,3.003],[-0.445,1.747,2.945],[-0.542,1.770,2.900],[-0.639,1.796,2.868],[-0.735,1.824,2.853],[-0.831,1.852,2.861],[-0.927,1.879,2.872],[-1.023,1.905,2.887],[-1.121,1.929,2.907],[-1.218,1.951,2.931],[-1.316,1.970,2.959],[-1.415,1.986,2.993],[-1.514,1.998,3.031],[-1.614,2.007,3.075],[-1.714,2.011,3.123],[-1.814,2.009,3.176],[-1.913,2.002,3.233],[-2.013,1.989,3.294],[-2.111,1.970,3.359],[-2.207,1.945,3.427],[-2.302,1.912,3.499],[-2.394,1.873,3.574],[-2.483,1.827,3.651],[-2.567,1.774,3.730],[-2.648,1.714,3.811],[-2.723,1.648,3.893],[-2.792,1.576,3.976],[-2.855,1.499,4.060],[-2.912,1.416,4.144],[-2.961,1.329,4.228],[-3.003,1.238,4.311],[-3.037,1.144,4.393],[-3.064,1.048,4.474],[-3.083,0.950,4.553],[-3.094,0.851,4.628],[-3.098,0.751,4.702],[-3.094,0.651,4.773],[-3.084,0.551,4.842],[-3.067,0.453,4.909],[-3.043,0.356,4.973],[-3.014,0.260,5.034],[-2.979,0.166,5.093],[-2.938,0.075,5.150],[-2.893,-0.014,5.202],[-2.843,-0.101,5.250],[-2.790,-0.185,5.296],[-2.732,-0.267,5.339],[-2.672,-0.347,5.377],[-2.608,-0.424,5.412],[-2.542,-0.499,5.443],[-2.474,-0.573,5.469],[-2.405,-0.644,5.492],[-2.334,-0.715,5.509],[-2.262,-0.784,5.520],[-2.189,-0.853,5.526],[-2.116,-0.922,5.525],[-2.044,-0.991,5.520],[-1.972,-1.060,5.512],[-1.901,-1.130,5.502],[-1.830,-1.201,5.488],[-1.761,-1.273,5.474],[-1.693,-1.346,5.458],[-1.625,-1.420,5.444],[-1.559,-1.495,5.431],[-1.494,-1.571,5.421],[-1.429,-1.647,5.417],[-1.364,-1.723,5.427],[-1.298,-1.798,5.444],[-1.230,-1.872,5.461],[-1.161,-1.944,5.480],[-1.091,-2.015,5.500],[-1.019,-2.085,5.524],[-0.945,-2.152,5.552],[-0.870,-2.218,5.584],[-0.792,-2.280,5.621],[-0.711,-2.340,5.663],[-0.628,-2.395,5.711],[-0.542,-2.447,5.766],[-0.454,-2.493,5.827],[-0.362,-2.533,5.894],[-0.268,-2.567,5.967],[-0.172,-2.593,6.045],[-0.073,-2.612,6.128],[0.026,-2.622,6.214],[0.126,-2.623,6.301],[0.226,-2.616,6.387],[0.324,-2.601,6.473],[0.421,-2.577,6.557],[0.516,-2.545,6.639],[0.608,-2.505,6.718],[0.697,-2.459,6.793],[0.782,-2.406,6.864],[0.863,-2.348,6.926],[0.941,-2.285,6.986],[1.015,-2.218,7.041],[1.085,-2.147,7.091],[1.152,-2.073,7.134],[1.216,-1.996,7.169],[1.278,-1.918,7.195],[1.339,-1.838,7.212],[1.398,-1.758,7.219],[1.458,-1.677,7.219],[1.517,-1.597,7.214],[1.577,-1.517,7.205],[1.638,-1.438,7.193],[1.700,-1.359,7.179],[1.764,-1.282,7.163],[1.828,-1.205,7.145],[1.894,-1.130,7.128],[1.961,-1.056,7.112],[2.029,-0.983,7.099],[2.098,-0.910,7.090],[2.168,-0.838,7.087],[2.237,-0.766,7.091],[2.305,-0.693,7.109],[2.372,-0.619,7.128],[2.438,-0.543,7.148],[2.501,-0.466,7.169],[2.564,-0.388,7.193],[2.624,-0.308,7.219],[2.682,-0.227,7.248],[2.737,-0.143,7.281],[2.789,-0.058,7.317],[2.838,0.029,7.357],[2.884,0.118,7.400],[2.925,0.209,7.448],[2.961,0.302,7.500],[2.993,0.397,7.557],[3.018,0.494,7.617],[3.038,0.592,7.681],[3.051,0.691,7.749],[3.057,0.791,7.820],[3.056,0.891,7.895],[3.047,0.991,7.973],[3.030,1.089,8.054],[3.005,1.186,8.136],[2.972,1.280,8.220],[2.932,1.372,8.305],[2.883,1.459,8.390],[2.828,1.542,8.475],[2.765,1.620,8.559],[2.697,1.693,8.642],[2.622,1.760,8.723],[2.543,1.821,8.802],[2.459,1.875,8.878],[2.371,1.923,8.952],[2.280,1.964,9.023],[2.187,1.999,9.093],[2.091,2.028,9.160],[1.993,2.050,9.225],[1.895,2.066,9.288],[1.795,2.076,9.348],[1.695,2.080,9.404],[1.595,2.079,9.456],[1.496,2.073,9.505],[1.396,2.062,9.551],[1.297,2.047,9.594],[1.199,2.028,9.632],[1.102,2.005,9.665],[1.005,1.979,9.696],[0.909,1.951,9.724],[0.814,1.921,9.728],[0.718,1.891,9.715],[0.622,1.864,9.702],[0.526,1.837,9.689],[0.429,1.812,9.675],[0.332,1.788,9.660],[0.234,1.766,9.642],[0.136,1.746,9.612],[0.038,1.730,9.562],[-0.062,1.721,9.493],[-0.162,1.718,9.418],[-0.262,1.724,9.347],[-0.361,1.735,9.281],[-0.459,1.753,9.226],[-0.557,1.776,9.182],[-0.653,1.802,9.152],[-0.749,1.830,9.142],[-0.845,1.857,9.150],[-0.942,1.884,9.161],[-1.039,1.909,9.176],[-1.136,1.932,9.196],[-1.234,1.954,9.220],[-1.332,1.972,9.249],[-1.431,1.988,9.283],[-1.530,1.999,9.322],[-1.630,2.007,9.366],[-1.730,2.010,9.414],[-1.830,2.008,9.467],[-1.929,2.000,9.525],[-2.028,1.986,9.586],[-2.126,1.966,9.652],[-2.223,1.939,9.721],[-2.317,1.906,9.793],[-2.408,1.866,9.868],[-2.496,1.818,9.946],[-2.581,1.764,10.025],[-2.660,1.704,10.107],[-2.734,1.637,10.189],[-2.803,1.564,10.273],[-2.865,1.486,10.357],[-2.920,1.402,10.441],[-2.968,1.315,10.525],[-3.009,1.224,10.608],[-3.042,1.129,10.690],[-3.067,1.032,10.770],[-3.085,0.934,10.848],[-3.095,0.835,10.924],[-3.098,0.735,10.997],[-3.093,0.635,11.068],[-3.082,0.535,11.136],[-3.063,0.437,11.203],[-3.039,0.340,11.266],[-3.009,0.245,11.327],[-2.973,0.152,11.386],[-2.931,0.061,11.442],[-2.885,-0.028,11.494],[-2.835,-0.115,11.541],[-2.781,-0.199,11.586],[-2.723,-0.280,11.628],[-2.662,-0.359,11.666],[-2.598,-0.436,11.700],[-2.532,-0.511,11.731],[-2.463,-0.584,11.756],[-2.393,-0.656,11.778],[-2.322,-0.726,11.794],[-2.250,-0.795,11.805],[-2.177,-0.864,11.809],[-2.105,-0.933,11.808],[-2.032,-1.002,11.802],[-1.961,-1.071,11.794],[-1.889,-1.142,11.783],[-1.819,-1.213,11.769],[-1.750,-1.285,11.754],[-1.682,-1.358,11.739],[-1.615,-1.432,11.725],[-1.549,-1.507,11.712],[-1.484,-1.583,11.703],[-1.419,-1.659,11.700],[-1.354,-1.735,11.713],[-1.287,-1.810,11.730],[-1.219,-1.883,11.747],[-1.150,-1.956,11.766],[-1.079,-2.026,11.787],[-1.007,-2.096,11.811],[-0.933,-2.163,11.840],[-0.857,-2.228,11.872],[-0.779,-2.290,11.910],[-0.698,-2.349,11.953],[-0.615,-2.404,12.003],[-0.528,-2.454,12.058],[-0.439,-2.500,12.120],[-0.347,-2.539,12.188],[-0.253,-2.572,12.262],[-0.156,-2.597,12.341],[-0.058,-2.614,12.425],[0.042,-2.623,12.511],[0.142,-2.623,12.598],[0.242,-2.614,12.684],[0.340,-2.597,12.770],[0.437,-2.572,12.854],[0.531,-2.539,12.935],[0.623,-2.498,13.013],[0.711,-2.451,13.088],[0.795,-2.397,13.158],[0.876,-2.338,13.219],[0.953,-2.275,13.278],[1.026,-2.207,13.333],[1.096,-2.135,13.381],[1.163,-2.061,13.423],[1.227,-1.984,13.457],[1.288,-1.905,13.482],[1.348,-1.825,13.497],[1.408,-1.745,13.503],[1.467,-1.664,13.502],[1.527,-1.584,13.496],[1.587,-1.504,13.486],[1.648,-1.425,13.474],[1.710,-1.347,13.460],[1.774,-1.269,13.443],[1.839,-1.193,13.426],[1.905,-1.118,13.408],[1.972,-1.044,13.393],[2.040,-0.971,13.380],[2.109,-0.899,13.372],[2.179,-0.827,13.370],[2.248,-0.755,13.378],[2.316,-0.681,13.396],[2.383,-0.607,13.415],[2.448,-0.531,13.434],[2.511,-0.454,13.456],[2.573,-0.375,13.480],[2.633,-0.295,13.506],[2.691,-0.213,13.536],[2.745,-0.130,13.569],[2.797,-0.044,13.606],[2.846,0.043,13.646],[2.890,0.133,13.691],[2.931,0.224,13.739],[2.967,0.318,13.792],[2.997,0.413,13.849],[3.022,0.510,13.910],[3.040,0.608,13.975],[3.052,0.707,14.043],[3.057,0.807,14.115],[3.055,0.907,14.191],[3.045,1.006,14.269],[3.026,1.105,14.350],[3.000,1.201,14.433],[2.966,1.295,14.517],[2.924,1.386,14.602],[2.875,1.473,14.687],[2.818,1.555,14.772],[2.755,1.633,14.856],[2.685,1.704,14.938],[2.610,1.770,15.020],[2.530,1.830,15.098],[2.445,1.883,15.173],[2.357,1.930,15.247],[2.265,1.971,15.318],[2.171,2.004,15.387],[2.075,2.032,15.453],[1.978,2.053,15.518],[1.879,2.068,15.581],[1.779,2.077,15.640],[1.679,2.080,15.696],[1.579,2.078,15.747],[1.480,2.071,15.796],[1.380,2.060,15.841],[1.281,2.044,15.884],[1.183,2.024,15.921],[1.086,2.001,15.954],[0.990,1.975,15.984],[0.894,1.946,16.011],[0.799,1.915,16.015],[0.703,1.886,16.002],[0.607,1.858,15.989],[0.511,1.831,15.976],[0.414,1.805,15.962],[0.317,1.781,15.947],[0.220,1.758,15.928],[0.122,1.738,15.893],[0.023,1.723,15.836],[-0.077,1.715,15.763],[-0.177,1.714,15.686],[-0.276,1.721,15.615],[-0.375,1.734,15.550],[-0.474,1.754,15.496],[-0.571,1.777,15.455],[-0.667,1.804,15.428],[-0.763,1.832,15.423],[-0.859,1.860,15.432],[-0.956,1.886,15.444],[-1.052,1.912,15.460],[-1.150,1.935,15.480],[-1.247,1.956,15.505],[-1.346,1.974,15.535],[-1.444,1.990,15.570],[-1.544,2.001,15.610],[-1.644,2.008,15.654],[-1.744,2.010,15.704],[-1.843,2.007,15.758],[-1.943,1.999,15.816],[-2.042,1.984,15.878],[-2.140,1.963,15.945],[-2.236,1.935,16.014],[-2.330,1.901,16.087],[-2.421,1.860,16.162],[-2.508,1.812,16.240],[-2.592,1.757,16.320],[-2.671,1.695,16.401],[-2.744,1.627,16.484],[-2.812,1.554,16.568],[-2.873,1.475,16.652],[-2.927,1.391,16.736],[-2.974,1.303,16.819],[-3.014,1.211,16.902],[-3.046,1.116,16.984],[-3.070,1.019,17.064],[-3.087,0.920,17.142],[-3.096,0.821,17.217],[-3.097,0.721,17.290],[-3.092,0.621,17.360],[-3.079,0.522,17.429],[-3.060,0.424,17.495],[-3.035,0.327,17.558],[-3.004,0.232,17.618],[-2.967,0.139,17.677],[-2.925,0.048,17.732],[-2.879,-0.040,17.783],[-2.828,-0.126,17.830],[-2.773,-0.210,17.875],[-2.715,-0.291,17.917],[-2.653,-0.370,17.954],[-2.589,-0.447,17.988],[-2.522,-0.521,18.018],[-2.454,-0.594,18.043],[-2.384,-0.666,18.064],[-2.312,-0.736,18.079],[-2.240,-0.805,18.089],[-2.167,-0.873,18.092],[-2.095,-0.942,18.091],[-2.023,-1.011,18.085],[-1.951,-1.081,18.076],[-1.880,-1.151,18.064],[-1.810,-1.223,18.051],[-1.741,-1.295,18.036],[-1.673,-1.368,18.020],[-1.606,-1.443,18.006],[-1.540,-1.518,17.994],[-1.475,-1.594,17.985],[-1.410,-1.670,17.983],[-1.344,-1.745,18.000],[-1.278,-1.820,18.017],[-1.209,-1.893,18.034],[-1.140,-1.965,18.052],[-1.069,-2.036,18.074],[-0.997,-2.105,18.098],[-0.923,-2.172,18.127],[-0.846,-2.236,18.160],[-0.768,-2.298,18.199],[-0.686,-2.356,18.243],[-0.603,-2.411,18.293],[-0.516,-2.461,18.349],[-0.426,-2.505,18.412],[-0.334,-2.544,18.481],[-0.239,-2.576,18.555],[-0.142,-2.600,18.635],[-0.044,-2.616,18.719],[0.056,-2.623,18.806],[0.156,-2.622,18.893],[0.255,-2.613,18.979],[0.354,-2.594,19.065],[0.450,-2.568,19.148],[0.544,-2.534,19.230],[0.635,-2.492,19.307],[0.723,-2.444,19.382],[0.806,-2.389,19.450],[0.887,-2.330,19.511],[0.963,-2.266,19.570],[1.036,-2.197,19.623],[1.106,-2.125,19.671],[1.172,-2.050,19.711],[1.235,-1.973,19.744],[1.297,-1.894,19.767],[1.357,-1.814,19.781],[1.416,-1.733,19.786],[1.475,-1.653,19.784],[1.535,-1.573,19.778],[1.595,-1.493,19.768],[1.657,-1.414,19.755],[1.719,-1.336,19.741],[1.783,-1.259,19.724],[1.848,-1.183,19.707],[1.914,-1.108,19.689],[1.981,-1.034,19.674],[2.050,-0.961,19.662],[2.119,-0.889,19.655],[2.188,-0.817,19.654],[2.257,-0.744,19.665],[2.325,-0.671,19.682],[2.392,-0.596,19.701],[2.457,-0.520,19.721],[2.520,-0.443,19.742],[2.581,-0.364,19.767],[2.641,-0.284,19.793],[2.698,-0.202,19.824],[2.753,-0.118,19.857],[2.804,-0.032,19.894],[2.852,0.056,19.935],[2.896,0.145,19.980],[2.936,0.237,20.029],[2.971,0.331,20.083],[3.001,0.426,20.140],[3.025,0.523,20.201],[3.043,0.622,20.267],[3.054,0.721,20.336],[3.057,0.821,20.409],[3.054,0.921,20.485],[3.043,1.020,20.563],[3.023,1.118,20.645],[2.996,1.215,20.727],[2.961,1.308,20.812],[2.918,1.398,20.897],[2.867,1.485,20.982],[2.810,1.566,21.067],[2.746,1.643,21.150],[2.675,1.714,21.233],[2.599,1.779,21.314],[2.518,1.838,21.392],[2.433,1.890,21.467],[2.344,1.936,21.540],[2.252,1.976,21.611],[2.158,2.009,21.679],[2.062,2.035,21.746],[1.964,2.056,21.810],[1.865,2.070,21.873],[1.765,2.078,21.931],[1.665,2.080,21.986],[1.565,2.078,22.037],[1.466,2.070,22.086],[1.366,2.058,22.131],[1.268,2.041,22.172],[1.170,2.021,22.209],[1.073,1.997,22.241],[0.976,1.971,22.271],[0.881,1.942,22.297],[0.785,1.911,22.292],[0.690,1.883,22.279],[0.593,1.855,22.266],[0.497,1.829,22.253],[0.400,1.804,22.239],[0.303,1.780,22.223],[0.205,1.758,22.203],[0.107,1.739,22.167],[0.008,1.725,22.110],[-0.091,1.718,22.036],[-0.191,1.718,21.962],[-0.291,1.725,21.891],[-0.390,1.739,21.828],[-0.488,1.759,21.776],[-0.585,1.783,21.736],[-0.682,1.809,21.711],[-0.778,1.837,21.708],[-0.874,1.865,21.717],[-0.970,1.891,21.730],[-1.067,1.916,21.747],[-1.164,1.939,21.768],[-1.262,1.960,21.794],[-1.361,1.977,21.824],[-1.460,1.992,21.860],[-1.559,2.002,21.900],[-1.659,2.009,21.946],[-1.759,2.010,21.996],[-1.859,2.006,22.050],[-1.958,1.997,22.109],[-2.057,1.981,22.172],[-2.155,1.959,22.238],[-2.250,1.930,22.308],[-2.344,1.895,22.381],[-2.434,1.853,22.457],[-2.521,1.803,22.535],[-2.604,1.747,22.615],[-2.682,1.685,22.697],[-2.755,1.616,22.780],[-2.822,1.542,22.864],[-2.882,1.462,22.948],[-2.935,1.377,23.032],[-2.981,1.289,23.115],[-3.019,1.196,23.198],[-3.050,1.101,23.279]]},
  ];

  // ---- 15.3: learning from demonstrations ----
  // track.hpp's tracks and lidar ported; the runs themselves are replayed from clone.cpp
  // (CL_RUNS, a pose every 0.2 s, written by the scratch rec.cpp), since a crash is too
  // sensitive to rounding to re-run with JavaScript's own sin and cos.
  var CL_TRACKS = [[3.0, 0.25, 0.12], [2.5, 0.15, 0.2]], CL_RAYS = [-60, -30, 0, 30, 60].map(function (a) { return a * Math.PI / 180; });
  function clTrack(k) {
    if (!clTrack.c) clTrack.c = {}; if (clTrack.c[k]) return clTrack.c[k];
    var P = CL_TRACKS[k], N = 600, c = [], L = [], R = [];
    for (var i = 0; i < N; i++) { var a = 2 * Math.PI * i / N, r = P[0] * (1 + P[1] * Math.cos(2 * a) + P[2] * Math.sin(3 * a)); c.push([r * Math.cos(a), r * Math.sin(a)]); }
    for (var j = 0; j < N; j++) {
      var p = c[(j + 1) % N], q = c[(j + N - 1) % N], dx = p[0] - q[0], dy = p[1] - q[1], n = Math.hypot(dx, dy);
      L.push([c[j][0] - 0.5 * dy / n, c[j][1] + 0.5 * dx / n]); R.push([c[j][0] + 0.5 * dy / n, c[j][1] - 0.5 * dx / n]);
    }
    return (clTrack.c[k] = { centre: c, left: L, right: R });
  }
  function clCast(t, o, a) {
    var d = [Math.cos(a), Math.sin(a)], best = 3, N = t.centre.length;
    [t.left, t.right].forEach(function (W) {
      for (var i = 0; i < N; i++) {
        var A = W[i], B = W[(i + 1) % N], e = [B[0] - A[0], B[1] - A[1]], den = d[0] * e[1] - d[1] * e[0];
        if (Math.abs(den) < 1e-12) continue;
        var ax = A[0] - o[0], ay = A[1] - o[1], s = (ax * e[1] - ay * e[0]) / den, u = (ax * d[1] - ay * d[0]) / den;
        if (s > 0 && s < best && u >= 0 && u <= 1) best = s;
      }
    });
    return best;
  }
  // The pose at time t (s), between the recorded ones; how long the run lasts.
  function clState(s) {
    var run = CL_RUNS[s.run], P = run.path, end = run.crashed > 0 ? run.crashed : (P.length - 1) * 0.2;
    var t = s.t * end, f = t / 0.2, k = Math.min(P.length - 2, Math.floor(f)), u = Math.min(1, f - k);
    if (run.crashed > 0 && k === P.length - 2) { var last = (P.length - 2) * 0.2; u = Math.min(1, (t - last) / (run.crashed - last)); }
    var a = P[k], b = P[k + 1], dh = Math.atan2(Math.sin(b[2] - a[2]), Math.cos(b[2] - a[2]));
    var pose = [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1]), a[2] + u * dh];
    var tr = clTrack(run.track), rays = CL_RAYS.map(function (ra) { return clCast(tr, pose, pose[2] + ra); });
    return { run: run, t: t, k: k, pose: pose, track: tr, rays: rays, hit: run.crashed > 0 && t >= run.crashed - 1e-9 };
  }
  var CL_NAMES = CL_RUNS.map(function (r) { return r.name; });
  S.clone = {
    title: "Copying a person's driving",
    animate: true,
    aspect: 0.55,
    duration: function (s) { var r = CL_RUNS[s.run]; return Math.max(2500, (r.crashed > 0 ? r.crashed : 120) * 100); },
    camera3d: { position: [0, -6.2, 6.0], target: [0, 0, 0] },
    zoom: [1.5, 20],
    controls: [
      { key: "run", label: "run (0 the person, 1 straight line, 2 with inverse ranges, 3 DAgger 1, 4 DAgger 3, 5 to 7 a new track)", min: 0, max: 7, step: 1, value: 2 }
    ],
    readout: function (s) {
      var A = clState(s), r = A.run;
      return r.name + ": t = " + A.t.toFixed(1) + " s &nbsp; rays " + A.rays.map(function (x) { return x.toFixed(2); }).join(", ") + " m" +
        (A.hit ? " &nbsp; <span class=\"over\">hit the wall after " + r.crashed.toFixed(2) + " s</span>" : (s.t >= 1 ? " &nbsp; " + r.laps.toFixed(2) + " laps, never more than " + r.far.toFixed(3) + " m from the centre" : ""));
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = clState(s), tr = A.track, mono = "ui-monospace, Menlo, monospace", red = "#c2412d";
      var u = Math.min((w - 20) / 9.2, (h - 30) / 8.4), cx = w / 2, cy = h / 2 + 6;
      function X(p) { return cx + p[0] * u; } function Y(p) { return cy - p[1] * u; }
      function line(P, close) { ctx.beginPath(); P.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); if (close) ctx.closePath(); ctx.stroke(); }
      ctx.fillStyle = th.dark ? "#2e333a" : "#f1eee6"; ctx.beginPath();
      tr.left.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.closePath();
      tr.right.slice().reverse().forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.closePath(); ctx.fill("evenodd");
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; line(tr.left, true); line(tr.right, true);
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.setLineDash([4, 5]); line(tr.centre, true); ctx.setLineDash([]);
      var P = A.run.path.slice(0, A.k + 1).concat([A.pose]);
      ctx.strokeStyle = A.hit ? red : th.accent; ctx.lineWidth = 2; line(P, false);
      var p = A.pose;
      ctx.strokeStyle = th.dim; ctx.lineWidth = 1;
      A.rays.forEach(function (d, i) { var a = p[2] + CL_RAYS[i]; ctx.beginPath(); ctx.moveTo(X(p), Y(p)); ctx.lineTo(X([p[0] + d * Math.cos(a), p[1] + d * Math.sin(a)]), Y([p[0] + d * Math.cos(a), p[1] + d * Math.sin(a)])); ctx.stroke(); });
      ctx.save(); ctx.translate(X(p), Y(p)); ctx.rotate(-p[2]); ctx.fillStyle = A.hit ? red : th.ink; ctx.fillRect(-0.15 * u, -0.15 * u, 0.3 * u, 0.3 * u);
      ctx.fillStyle = th.accent; ctx.fillRect(0.08 * u, -0.05 * u, 0.07 * u, 0.1 * u); ctx.restore();
      ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("from above; grey lines: the five lidar rays; dashed: the centre line, which only the person sees", 10, 8);
    },
    setup3d: function (T, scene, th) {
      var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.006; scene.add(floor);
      var wallMat = new T.MeshStandardMaterial({ color: th.dark ? 0x59606a : 0xb7b2a6, roughness: 0.7 });
      var lane = decal(new T.MeshStandardMaterial({ color: th.dark ? 0x2e333a : 0xf7f5ef, roughness: 0.95 }), 1);
      var tracks = [0, 1].map(function (k) {
        var tr = clTrack(k), g = new T.Group(), N = tr.centre.length, pos = [];
        for (var i = 0; i < N; i++) { var j = (i + 1) % N, a = tr.left[i], b = tr.left[j], c = tr.right[i], d = tr.right[j]; pos.push(a[0], a[1], 0, c[0], c[1], 0, b[0], b[1], 0, b[0], b[1], 0, c[0], c[1], 0, d[0], d[1], 0); }
        var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
        var m = new T.Mesh(geo, lane); m.receiveShadow = true; m.position.z = 0.001; m.material.side = T.DoubleSide; g.add(m);
        [tr.left, tr.right].forEach(function (W) {   // a low wall, 0.12 m high and 4 cm thick
          for (var i = 0; i < N; i += 2) { var A = W[i], B = W[(i + 2) % N], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
            var piece = new T.Mesh(new T.BoxGeometry(L + 0.01, 0.04, 0.12), wallMat); piece.position.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0.06);
            piece.rotation.z = Math.atan2(B[1] - A[1], B[0] - A[0]); piece.castShadow = true; piece.receiveShadow = true; g.add(piece); }
        });
        scene.add(g); return g;
      });
      var rover = makeRover(T, th.accent); rover.group.scale.set(0.55, 0.55, 0.55); scene.add(rover.group);
      var rays = CL_RAYS.map(function () {
        var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(new Float32Array(6), 3));
        var l = new T.Line(geo, new T.LineBasicMaterial({ color: new T.Color(th.accent) })); scene.add(l); return l;
      });
      return { tracks: tracks, rover: rover, rays: rays };
    },
    update3d: function (h, s) {
      var A = clState(s), p = A.pose;
      h.tracks[0].visible = A.run.track === 0; h.tracks[1].visible = A.run.track === 1;
      h.rover.group.position.set(p[0], p[1], 0); h.rover.group.rotation.z = p[2];
      var lz = 0.315 * 0.55, lx = p[0] + 0.08 * 0.55 * Math.cos(p[2]), ly = p[1] + 0.08 * 0.55 * Math.sin(p[2]);
      A.rays.forEach(function (d, i) { var a = p[2] + CL_RAYS[i], arr = h.rays[i].geometry.attributes.position.array;
        arr[0] = lx; arr[1] = ly; arr[2] = lz; arr[3] = p[0] + d * Math.cos(a); arr[4] = p[1] + d * Math.sin(a); arr[5] = lz; h.rays[i].geometry.attributes.position.needsUpdate = true; });
    }
  };



  // ---- 15.4: learning by trial ----
  // trial.hpp's episode() ported on top of 15.1's blStep; the search itself is recorded from
  // rec.cpp (seed 1, 100 a generation): every member's position and tilt gains and its falls.
  var TR_GENS = [
{mean:[2.762850508031983,-67.791131481572478,-135.3509095426557,85.824620171442731],best:-1.5683,m:[[-203,-603,0],[10,-98,0],[50,-22,0],[114,-61,4],[52,-107,4],[-428,-76,4],[-32,-48,4],[12,-199,4],[322,-70,4],[130,-71,4],[-127,-46,4],[135,-306,4],[164,-155,4],[22,-171,4],[378,-293,4],[226,-227,4],[-117,-182,4],[-76,-38,4],[-319,-153,4],[-60,-133,4],[-295,-216,4],[-152,-203,4],[-139,-231,4],[120,34,4],[7,74,4],[23,293,4],[208,2,4],[-197,-18,4],[58,2,4],[139,111,4],[84,360,4],[122,504,4],[-289,7,4],[-168,228,4],[34,2,4],[40,-4,4],[-20,35,4],[437,444,4],[6,188,4],[-200,102,4],[-98,155,4],[297,82,4],[-230,40,4],[-295,23,4],[160,54,4],[-45,276,4],[-36,210,4],[-196,197,4],[-40,88,4],[-46,156,4],[-299,66,4],[-243,4,4],[-54,548,4],[242,-163,4],[-6,149,4],[16,-253,4],[270,40,4],[86,-313,4],[-291,-121,4],[-134,-149,4],[530,638,4],[252,175,4],[237,-120,4],[-105,-19,4],[135,-76,4],[-40,-189,4],[85,-196,4],[-96,249,4],[382,-201,4],[-173,-89,4],[-227,-51,4],[-317,221,4],[89,142,4],[473,-418,4],[128,119,4],[-323,221,4],[-157,-106,4],[-55,269,4],[-76,145,4],[185,-81,4],[60,35,4],[-275,5,4],[400,-292,4],[-91,-308,4],[-101,337,4],[-356,335,4],[63,38,4],[11,-240,4],[142,-431,4],[-285,-264,4],[-145,-21,4],[-258,-475,4],[117,-201,4],[87,18,4],[166,-406,4],[-30,11,4],[30,-130,0],[114,-76,1],[166,9,2],[98,80,3]]},
{mean:[-73.438932980940095,-165.21563384151059,-151.86282984251912,53.061291284763705],best:-0.6193,m:[[-135,-452,0],[-14,-129,0],[-200,-142,0],[270,-109,4],[98,-80,4],[-177,-110,4],[-187,-98,4],[-256,-42,4],[167,-245,4],[-300,-112,4],[-65,-67,4],[156,-203,4],[155,-486,4],[282,-233,4],[213,-447,4],[96,-317,4],[140,-63,4],[266,-50,4],[-7,-149,4],[-269,-22,4],[-125,-31,4],[-22,-351,4],[30,-418,4],[298,-195,4],[413,-285,4],[-61,-304,4],[-33,-174,4],[-151,-103,4],[-84,-272,4],[-399,-367,4],[-89,-292,4],[-102,-390,4],[-158,-264,4],[-195,-156,4],[-103,-120,4],[-65,-53,4],[-73,-104,4],[-133,-367,4],[-536,-268,4],[-4,-82,4],[-335,-284,4],[-260,-160,4],[-42,-241,4],[-101,-180,4],[-131,-162,4],[-112,-144,4],[-31,-366,4],[422,-215,4],[-389,-143,4],[293,-3,4],[1,6,4],[418,138,4],[199,76,4],[78,78,4],[104,55,4],[342,103,4],[76,3,4],[-234,119,4],[141,17,4],[99,32,4],[-204,-11,4],[154,114,4],[74,12,4],[109,11,4],[-98,24,4],[-8,19,4],[-301,327,4],[-60,10,4],[-94,124,4],[-113,38,4],[-324,91,4],[-101,158,4],[381,-301,4],[59,-305,4],[132,-343,4],[-146,-250,4],[100,-108,4],[77,-82,4],[213,14,4],[379,-135,4],[80,-425,4],[-441,17,4],[139,34,4],[72,-164,4],[-92,-5,4],[-28,-139,4],[171,-142,4],[28,-427,4],[-190,-49,4],[-143,42,4],[-81,-307,4],[-266,-160,4],[-49,-35,4],[162,-346,4],[-152,-259,4],[-204,-389,4],[-162,-217,4],[74,-31,4],[-92,-305,4],[100,-231,4]]},
{mean:[-96.95067997750634,-176.39996810206208,-228.54999154813891,-98.388958742711182],best:-0.6927,m:[[-75,-323,0],[-193,-279,0],[-90,-252,0],[-13,-177,0],[-40,-275,0],[37,-219,0],[-190,-321,0],[-231,-220,0],[-51,-67,0],[-124,-153,1],[-154,-137,0],[236,-12,4],[203,-98,4],[118,-98,4],[149,-67,4],[-120,-26,4],[28,-107,4],[-60,-20,4],[23,-511,4],[76,-186,4],[43,-37,4],[-3,-33,4],[34,-418,4],[115,-152,4],[-99,-49,4],[190,-71,4],[-152,-86,4],[70,-307,4],[364,-235,4],[144,-348,4],[-240,-30,4],[-134,-163,4],[-12,-207,4],[-43,-289,4],[-26,-49,4],[-107,-69,4],[87,-144,4],[-139,-29,4],[-179,-64,4],[-29,-224,4],[-134,-152,4],[-231,-188,4],[-181,-52,4],[-220,-71,4],[-55,-250,4],[-201,-119,4],[-259,-238,4],[-262,-220,4],[-294,-221,4],[-71,-287,4],[-281,-260,4],[-251,-281,4],[-144,-212,4],[-180,-221,4],[-74,-191,4],[-310,-290,4],[-83,-231,4],[-126,-240,4],[-246,-342,4],[-110,-220,4],[-153,-235,4],[-216,-193,4],[-112,-291,4],[-271,-309,4],[-79,-211,4],[-92,-424,4],[-69,-261,4],[-147,-230,4],[-313,-205,4],[-324,-210,4],[-267,-121,4],[-192,-139,4],[-199,-292,4],[-235,-317,4],[-188,-122,4],[-216,-54,4],[-167,-125,4],[-324,-236,4],[-141,-124,4],[103,37,4],[29,31,4],[297,7,4],[142,192,4],[-227,1,4],[77,27,4],[-203,-6,4],[-293,-9,4],[43,-215,4],[-147,-164,4],[-195,-277,4],[273,-272,4],[-403,-114,4],[-288,-153,4],[-421,-215,4],[-190,-138,4],[-131,-102,4],[-80,-186,4],[92,-159,4],[54,22,4],[70,-149,3]]},
{mean:[-89.189815646767244,-169.94699049415786,-266.52827022696323,-70.731941332508654],best:-0.7806,m:[[-100,-322,0],[-162,-344,0],[-191,-335,0],[-57,-185,0],[-54,-203,0],[-61,-214,0],[-79,-275,0],[-90,-250,0],[-66,-219,0],[-32,-319,0],[-76,-130,0],[-104,-244,0],[-64,-100,0],[-22,-173,0],[-45,-205,0],[-89,-123,0],[10,-335,0],[-109,-330,0],[-46,-165,0],[-67,-303,0],[-161,-383,0],[-33,-322,0],[-92,-296,0],[-18,-344,0],[-103,-343,0],[-127,-254,0],[-104,-210,0],[-37,-367,0],[-158,-240,0],[-6,-116,0],[-70,-407,0],[-124,-355,0],[-39,-193,0],[-152,-299,0],[-110,-347,0],[-28,-246,0],[-15,-268,0],[-149,-264,0],[-78,-214,0],[-59,-146,0],[-146,-396,0],[-140,-198,0],[-169,-320,0],[-164,-251,0],[-119,-204,0],[-154,-160,0],[-90,-187,0],[-144,-125,0],[-38,-173,0],[-131,-208,0],[-113,-174,0],[-114,-175,0],[20,-273,0],[-157,-268,0],[-131,-191,0],[-52,-234,1],[-20,-250,0],[-199,-124,0],[-152,-134,0],[-20,-176,2],[29,-338,0],[-16,-60,3],[-183,-181,0],[-213,-177,0],[-125,-191,0],[-80,-227,0],[-65,-167,4],[-65,-259,4],[-194,-241,4],[-105,-269,4],[-134,-260,0],[-163,-376,4],[-127,-243,4],[-160,-217,4],[-2,-182,4],[-71,-165,4],[-212,-261,0],[-165,-347,4],[-146,-277,0],[-74,-235,4],[-58,-311,4],[-64,-323,4],[-131,-252,4],[-112,-91,4],[-105,-303,0],[-219,-107,4],[-225,-121,4],[-129,-37,4],[-214,-133,4],[-218,-135,4],[-107,-63,4],[-169,-184,4],[-190,-261,4],[-159,-195,4],[-159,-181,4],[-202,-215,4],[-80,-170,4],[53,-335,0],[105,-263,4],[113,-143,1]]},
{mean:[-90.16349088514589,-136.49693768830605,-325.49476147349327,-67.106891941579036],best:-0.6946,m:[[-85,-325,0],[-70,-278,0],[-146,-344,0],[-82,-353,0],[-113,-316,0],[-75,-278,0],[-135,-369,0],[-62,-301,0],[-62,-363,0],[-73,-328,0],[-101,-338,0],[-117,-295,0],[-135,-285,0],[-63,-342,0],[-114,-339,0],[-107,-285,0],[-114,-349,0],[-90,-275,0],[-104,-254,0],[-88,-224,0],[-120,-252,0],[-96,-237,0],[-59,-237,0],[-87,-190,0],[-126,-212,0],[-90,-267,0],[-142,-249,0],[-40,-301,0],[-42,-314,0],[-101,-187,0],[-223,-245,0],[-85,-188,0],[-79,-151,0],[-46,-159,0],[-177,-203,0],[-171,-252,0],[-15,-320,0],[-86,-113,0],[-6,-320,0],[-45,-360,0],[-147,-335,0],[-43,-267,0],[-72,-318,0],[-119,-256,0],[-81,-302,0],[-26,-310,0],[-78,-239,0],[-103,-183,0],[-58,-219,0],[-41,-214,0],[-148,-272,0],[-53,-113,0],[-201,-272,0],[-6,-308,0],[-85,-223,0],[-115,-230,0],[-131,-225,0],[-150,-246,0],[-73,-170,0],[-151,-194,0],[-82,-140,0],[-120,-165,0],[-124,-344,0],[12,-358,0],[-191,-252,0],[-125,-232,1],[-29,-213,1],[-138,-273,1],[-205,-307,1],[-60,-279,1],[-53,-161,1],[-110,-314,1],[-102,-318,1],[-161,-347,3],[-65,-281,4],[-53,-282,4],[3,-363,4],[-32,-316,4],[-71,-252,4],[-126,-290,4],[-82,-293,4],[-86,-277,4],[-114,-307,4],[-112,-227,4],[-141,-241,4],[26,-225,4],[-108,-182,4],[-158,-246,4],[-143,-266,4],[-26,-296,4],[-196,-399,4],[-187,-289,4],[-99,-304,4],[-125,-289,4],[-9,-305,4],[-166,-217,4],[-102,-339,4],[-111,-371,4],[-88,-288,4],[-130,-325,4]]},
{mean:[-90.332882573053283,-119.53674421183798,-358.13733412955355,-61.708618767614951],best:-0.6024,m:[[-91,-369,0],[-96,-347,0],[-84,-366,0],[-98,-370,0],[-74,-369,0],[-100,-347,0],[-113,-348,0],[-103,-362,0],[-51,-382,0],[-92,-322,0],[-84,-334,0],[-89,-353,0],[-92,-352,0],[-110,-324,0],[-109,-322,0],[-64,-334,0],[-79,-367,0],[-119,-312,0],[-88,-319,0],[-81,-321,0],[-118,-350,0],[-132,-401,0],[-108,-330,0],[-100,-318,0],[-91,-302,0],[-74,-372,0],[-123,-330,0],[-103,-336,0],[-113,-322,0],[-95,-325,0],[-72,-355,0],[-58,-318,0],[-67,-333,0],[-107,-299,0],[-80,-337,0],[-51,-322,0],[-65,-360,0],[-94,-315,0],[-119,-315,0],[-47,-327,0],[-75,-350,0],[-79,-342,0],[-107,-280,0],[-74,-283,0],[-67,-351,0],[-62,-350,0],[-117,-338,0],[-111,-336,0],[-61,-370,0],[-93,-340,0],[-113,-326,0],[-106,-303,0],[-127,-311,0],[-117,-302,0],[-74,-276,0],[-109,-306,0],[-117,-306,0],[-43,-361,0],[-84,-251,0],[-55,-342,0],[-74,-272,0],[-53,-328,0],[-95,-294,0],[-104,-287,0],[-69,-305,0],[-67,-314,0],[-87,-373,0],[-114,-265,0],[-117,-275,0],[-62,-284,0],[-55,-325,0],[-121,-264,0],[-70,-340,0],[-66,-275,0],[-64,-342,0],[-51,-254,0],[-41,-355,0],[-96,-256,0],[-34,-341,0],[-24,-303,0],[-29,-330,0],[-26,-310,0],[-88,-329,0],[-89,-335,0],[-115,-348,0],[-100,-323,0],[-88,-309,0],[-108,-284,0],[-71,-332,0],[-128,-306,0],[-57,-344,0],[-92,-306,0],[-103,-278,0],[-64,-301,0],[-123,-314,0],[-83,-351,0],[-155,-316,0],[-87,-292,0],[-80,-277,0],[-28,-275,4]]},
{mean:[-92.496662908275681,-105.39104828319368,-371.25359360265099,-57.592920140349257],best:-0.5899,m:[[-104,-398,0],[-108,-396,0],[-81,-376,0],[-79,-352,0],[-97,-374,0],[-88,-368,0],[-91,-371,0],[-98,-346,0],[-76,-369,0],[-104,-363,0],[-95,-363,0],[-109,-372,0],[-83,-375,0],[-90,-396,0],[-76,-366,0],[-119,-362,0],[-92,-361,0],[-72,-402,0],[-115,-382,0],[-81,-342,0],[-105,-359,0],[-97,-333,0],[-115,-368,0],[-75,-351,0],[-83,-335,0],[-110,-359,0],[-72,-378,0],[-93,-370,0],[-84,-333,0],[-107,-350,0],[-107,-365,0],[-105,-367,0],[-91,-355,0],[-103,-362,0],[-88,-362,0],[-85,-358,0],[-90,-366,0],[-95,-352,0],[-84,-343,0],[-85,-329,0],[-81,-355,0],[-85,-346,0],[-74,-372,0],[-108,-348,0],[-96,-346,0],[-116,-377,0],[-84,-365,0],[-87,-327,0],[-78,-349,0],[-96,-368,0],[-100,-356,0],[-105,-349,0],[-105,-369,0],[-90,-365,0],[-98,-376,0],[-95,-338,0],[-93,-349,0],[-112,-367,0],[-74,-339,0],[-90,-348,0],[-84,-365,0],[-103,-343,0],[-100,-326,0],[-113,-357,0],[-89,-334,0],[-84,-336,0],[-105,-345,0],[-120,-361,0],[-109,-366,0],[-87,-352,0],[-101,-355,0],[-115,-353,0],[-105,-357,0],[-73,-327,0],[-55,-346,0],[-82,-349,0],[-83,-347,0],[-92,-359,0],[-108,-346,0],[-73,-358,0],[-116,-364,0],[-64,-347,0],[-114,-349,0],[-100,-335,0],[-86,-313,0],[-76,-367,0],[-117,-327,0],[-76,-341,0],[-60,-356,0],[-114,-358,0],[-63,-325,0],[-58,-354,0],[-59,-358,0],[-62,-346,0],[-96,-366,0],[-104,-375,0],[-96,-348,0],[-81,-402,0],[-110,-375,0],[-102,-375,0]]},
{mean:[-91.392581744824838,-104.45969313108836,-390.8919842154516,-55.647152135931904],best:-0.5816,m:[[-98,-411,0],[-91,-409,0],[-90,-376,0],[-91,-379,0],[-83,-370,0],[-94,-410,0],[-86,-395,0],[-93,-390,0],[-91,-372,0],[-97,-397,0],[-84,-384,0],[-96,-393,0],[-91,-378,0],[-100,-382,0],[-94,-380,0],[-85,-397,0],[-90,-385,0],[-79,-388,0],[-85,-381,0],[-90,-370,0],[-99,-376,0],[-96,-408,0],[-98,-376,0],[-110,-394,0],[-82,-367,0],[-85,-380,0],[-102,-373,0],[-102,-374,0],[-75,-399,0],[-107,-389,0],[-94,-358,0],[-88,-364,0],[-79,-377,0],[-91,-394,0],[-81,-370,0],[-100,-374,0],[-86,-381,0],[-93,-371,0],[-95,-377,0],[-103,-378,0],[-82,-373,0],[-99,-364,0],[-108,-391,0],[-78,-378,0],[-93,-355,0],[-73,-365,0],[-83,-365,0],[-81,-354,0],[-92,-360,0],[-75,-357,0],[-89,-360,0],[-78,-370,0],[-92,-357,0],[-97,-368,0],[-94,-381,0],[-70,-361,0],[-91,-359,0],[-97,-369,0],[-97,-351,0],[-117,-378,0],[-106,-382,0],[-94,-362,0],[-108,-370,0],[-106,-363,0],[-87,-370,0],[-104,-369,0],[-94,-363,0],[-99,-349,0],[-102,-369,0],[-93,-359,0],[-87,-366,0],[-81,-365,0],[-85,-371,0],[-105,-384,0],[-100,-363,0],[-75,-353,0],[-105,-356,0],[-95,-352,0],[-88,-362,0],[-93,-345,0],[-106,-362,0],[-112,-370,0],[-94,-346,0],[-120,-377,0],[-108,-360,0],[-86,-339,0],[-106,-357,0],[-82,-343,0],[-98,-355,0],[-117,-361,0],[-112,-369,0],[-112,-354,0],[-100,-338,0],[-94,-337,0],[-61,-396,0],[-121,-375,0],[-100,-353,0],[-122,-356,0],[-82,-339,0],[-124,-336,0]]},
{mean:[-90.329773960370304,-102.32408255695424,-408.46737741271278,-50.541488389683728],best:-0.5669,m:[[-95,-414,0],[-83,-411,0],[-90,-414,0],[-90,-408,0],[-94,-411,0],[-88,-400,0],[-93,-400,0],[-95,-409,0],[-85,-416,0],[-89,-402,0],[-91,-390,0],[-97,-398,0],[-89,-400,0],[-88,-379,0],[-89,-381,0],[-99,-407,0],[-86,-399,0],[-89,-395,0],[-97,-393,0],[-88,-410,0],[-88,-393,0],[-88,-402,0],[-91,-418,0],[-86,-400,0],[-88,-408,0],[-97,-405,0],[-92,-386,0],[-87,-417,0],[-95,-415,0],[-90,-387,0],[-87,-393,0],[-96,-397,0],[-90,-394,0],[-92,-384,0],[-93,-415,0],[-93,-395,0],[-96,-425,0],[-85,-404,0],[-83,-401,0],[-100,-414,0],[-89,-392,0],[-89,-399,0],[-100,-403,0],[-88,-385,0],[-88,-397,0],[-95,-377,0],[-91,-385,0],[-91,-380,0],[-88,-387,0],[-91,-403,0],[-91,-377,0],[-92,-404,0],[-102,-391,0],[-83,-375,0],[-87,-391,0],[-88,-376,0],[-88,-378,0],[-88,-391,0],[-93,-382,0],[-94,-386,0],[-85,-399,0],[-95,-366,0],[-94,-393,0],[-92,-407,0],[-90,-410,0],[-91,-383,0],[-93,-403,0],[-88,-371,0],[-97,-394,0],[-97,-397,0],[-99,-396,0],[-92,-376,0],[-93,-388,0],[-79,-376,0],[-94,-373,0],[-92,-388,0],[-90,-364,0],[-90,-384,0],[-88,-398,0],[-91,-376,0],[-87,-369,0],[-84,-386,0],[-101,-382,0],[-88,-381,0],[-85,-391,0],[-89,-378,0],[-92,-399,0],[-93,-376,0],[-87,-385,0],[-95,-400,0],[-86,-337,0],[-89,-374,0],[-97,-364,0],[-96,-375,0],[-92,-367,0],[-85,-366,0],[-95,-381,0],[-100,-368,0],[-81,-364,0],[-94,-366,0]]},
{mean:[-90.523707377148725,-97.503531462717405,-410.73230461483013,-47.997164940673215],best:-0.5621,m:[[-87,-410,0],[-91,-408,0],[-97,-412,0],[-92,-421,0],[-94,-417,0],[-94,-407,0],[-90,-404,0],[-81,-413,0],[-87,-411,0],[-92,-404,0],[-90,-409,0],[-89,-411,0],[-96,-414,0],[-90,-424,0],[-90,-411,0],[-92,-404,0],[-90,-403,0],[-82,-409,0],[-92,-422,0],[-90,-410,0],[-97,-414,0],[-90,-409,0],[-93,-407,0],[-95,-408,0],[-92,-406,0],[-91,-407,0],[-88,-409,0],[-92,-407,0],[-95,-416,0],[-86,-402,0],[-87,-418,0],[-93,-409,0],[-97,-410,0],[-90,-405,0],[-89,-418,0],[-90,-420,0],[-92,-411,0],[-91,-410,0],[-88,-405,0],[-96,-402,0],[-93,-404,0],[-94,-401,0],[-94,-411,0],[-93,-412,0],[-91,-401,0],[-93,-404,0],[-83,-415,0],[-89,-401,0],[-90,-409,0],[-95,-420,0],[-97,-416,0],[-88,-408,0],[-94,-405,0],[-94,-412,0],[-97,-409,0],[-96,-405,0],[-90,-409,0],[-90,-401,0],[-97,-410,0],[-91,-407,0],[-85,-409,0],[-86,-411,0],[-85,-411,0],[-84,-419,0],[-90,-409,0],[-84,-411,0],[-88,-403,0],[-89,-415,0],[-92,-416,0],[-87,-409,0],[-91,-417,0],[-92,-407,0],[-83,-401,0],[-91,-409,0],[-84,-410,0],[-92,-418,0],[-90,-406,0],[-90,-403,0],[-102,-405,0],[-95,-415,0],[-85,-411,0],[-92,-400,0],[-85,-408,0],[-99,-405,0],[-88,-417,0],[-93,-414,0],[-83,-403,0],[-88,-405,0],[-88,-406,0],[-85,-411,0],[-85,-409,0],[-86,-411,0],[-85,-409,0],[-81,-408,0],[-84,-409,0],[-89,-392,0],[-82,-402,0],[-85,-397,0],[-82,-419,0],[-81,-393,0]]},
{mean:[-88.712357802225739,-96.08778951286628,-416.21488670227376,-46.816226603354714],best:-0.5602,m:[[-88,-412,0],[-91,-422,0],[-87,-420,0],[-94,-414,0],[-88,-417,0],[-90,-411,0],[-86,-411,0],[-89,-412,0],[-85,-422,0],[-90,-422,0],[-95,-425,0],[-89,-411,0],[-89,-416,0],[-92,-409,0],[-93,-418,0],[-94,-413,0],[-97,-415,0],[-89,-420,0],[-86,-416,0],[-92,-412,0],[-98,-412,0],[-90,-415,0],[-90,-408,0],[-95,-416,0],[-92,-413,0],[-96,-416,0],[-91,-411,0],[-90,-414,0],[-91,-418,0],[-94,-411,0],[-94,-404,0],[-92,-417,0],[-88,-404,0],[-92,-406,0],[-89,-416,0],[-88,-411,0],[-86,-413,0],[-87,-414,0],[-96,-413,0],[-85,-415,0],[-89,-401,0],[-94,-410,0],[-98,-408,0],[-98,-413,0],[-93,-410,0],[-87,-408,0],[-87,-406,0],[-90,-415,0],[-86,-412,0],[-89,-417,0],[-84,-416,0],[-96,-413,0],[-89,-406,0],[-87,-416,0],[-92,-406,0],[-95,-415,0],[-89,-418,0],[-86,-406,0],[-91,-402,0],[-93,-416,0],[-97,-413,0],[-98,-422,0],[-82,-405,0],[-90,-412,0],[-84,-406,0],[-93,-417,0],[-87,-410,0],[-86,-411,0],[-97,-408,0],[-92,-412,0],[-97,-413,0],[-83,-415,0],[-97,-414,0],[-94,-398,0],[-83,-428,0],[-95,-409,0],[-96,-406,0],[-82,-403,0],[-104,-418,0],[-94,-415,0],[-84,-413,0],[-92,-405,0],[-98,-405,0],[-80,-407,0],[-78,-418,0],[-83,-417,0],[-87,-410,0],[-84,-405,0],[-92,-413,0],[-90,-396,0],[-96,-398,0],[-103,-409,0],[-85,-415,0],[-91,-410,0],[-98,-402,0],[-104,-410,0],[-98,-412,0],[-96,-402,0],[-83,-409,0],[-98,-393,0]]},
{mean:[-88.622421988113899,-94.120791262386732,-420.22874899169625,-44.773775224923952],best:-0.5579,m:[[-90,-422,0],[-88,-419,0],[-93,-422,0],[-85,-410,0],[-91,-424,0],[-87,-420,0],[-89,-421,0],[-89,-423,0],[-90,-419,0],[-85,-424,0],[-89,-431,0],[-87,-417,0],[-93,-420,0],[-89,-411,0],[-92,-427,0],[-90,-416,0],[-89,-419,0],[-92,-423,0],[-89,-415,0],[-88,-423,0],[-91,-421,0],[-91,-422,0],[-92,-419,0],[-92,-416,0],[-86,-415,0],[-88,-415,0],[-93,-415,0],[-91,-416,0],[-88,-419,0],[-88,-411,0],[-87,-419,0],[-86,-415,0],[-87,-416,0],[-91,-422,0],[-90,-424,0],[-90,-418,0],[-86,-417,0],[-87,-411,0],[-83,-417,0],[-83,-416,0],[-90,-413,0],[-90,-418,0],[-91,-416,0],[-93,-421,0],[-89,-418,0],[-88,-411,0],[-86,-419,0],[-86,-415,0],[-88,-413,0],[-87,-418,0],[-92,-410,0],[-88,-418,0],[-92,-412,0],[-93,-421,0],[-87,-419,0],[-87,-412,0],[-95,-420,0],[-89,-416,0],[-86,-416,0],[-86,-412,0],[-88,-413,0],[-85,-420,0],[-89,-418,0],[-85,-407,0],[-87,-415,0],[-87,-408,0],[-88,-414,0],[-86,-423,0],[-87,-417,0],[-82,-418,0],[-84,-426,0],[-93,-407,0],[-86,-425,0],[-92,-415,0],[-86,-419,0],[-86,-416,0],[-85,-418,0],[-86,-423,0],[-84,-413,0],[-84,-414,0],[-86,-414,0],[-88,-412,0],[-90,-406,0],[-90,-411,0],[-92,-423,0],[-82,-412,0],[-82,-409,0],[-89,-419,0],[-83,-417,0],[-86,-408,0],[-93,-414,0],[-87,-410,0],[-89,-413,0],[-85,-417,0],[-92,-406,0],[-80,-426,0],[-87,-417,0],[-82,-421,0],[-88,-402,0],[-85,-413,0]]},
{mean:[-89.350180887320178,-92.487349553735626,-423.41738326361087,-43.763467823691194],best:-0.5573,m:[[-90,-425,0],[-89,-426,0],[-90,-427,0],[-87,-417,0],[-90,-430,0],[-90,-421,0],[-90,-424,0],[-89,-420,0],[-86,-418,0],[-92,-425,0],[-90,-413,0],[-90,-424,0],[-89,-420,0],[-89,-420,0],[-90,-423,0],[-88,-422,0],[-90,-418,0],[-92,-419,0],[-87,-422,0],[-89,-421,0],[-91,-424,0],[-88,-420,0],[-90,-416,0],[-89,-423,0],[-90,-417,0],[-90,-416,0],[-90,-423,0],[-86,-422,0],[-90,-413,0],[-89,-412,0],[-88,-422,0],[-84,-420,0],[-92,-418,0],[-86,-422,0],[-93,-424,0],[-86,-427,0],[-89,-420,0],[-92,-417,0],[-88,-421,0],[-85,-426,0],[-87,-418,0],[-85,-416,0],[-88,-425,0],[-93,-421,0],[-89,-416,0],[-86,-420,0],[-89,-420,0],[-91,-418,0],[-91,-424,0],[-86,-425,0],[-89,-416,0],[-89,-423,0],[-86,-429,0],[-85,-418,0],[-94,-425,0],[-88,-416,0],[-90,-422,0],[-89,-417,0],[-92,-421,0],[-87,-419,0],[-87,-420,0],[-86,-418,0],[-89,-420,0],[-87,-418,0],[-88,-422,0],[-84,-422,0],[-90,-423,0],[-87,-423,0],[-92,-412,0],[-91,-430,0],[-89,-414,0],[-88,-424,0],[-93,-417,0],[-94,-415,0],[-89,-412,0],[-85,-427,0],[-85,-423,0],[-90,-419,0],[-92,-417,0],[-93,-420,0],[-88,-419,0],[-82,-424,0],[-86,-418,0],[-87,-420,0],[-90,-425,0],[-89,-422,0],[-86,-422,0],[-94,-420,0],[-92,-417,0],[-90,-414,0],[-86,-421,0],[-83,-417,0],[-84,-420,0],[-87,-420,0],[-86,-414,0],[-89,-418,0],[-93,-414,0],[-92,-420,0],[-87,-418,0],[-85,-419,0]]},
{mean:[-88.760810306940115,-90.64958601197479,-428.75275682426468,-43.355858981431474],best:-0.5570,m:[[-89,-428,0],[-88,-429,0],[-87,-426,0],[-90,-428,0],[-88,-429,0],[-90,-429,0],[-90,-431,0],[-89,-428,0],[-89,-432,0],[-87,-428,0],[-91,-429,0],[-88,-424,0],[-91,-422,0],[-88,-430,0],[-87,-429,0],[-92,-428,0],[-90,-425,0],[-90,-423,0],[-88,-429,0],[-90,-424,0],[-89,-424,0],[-92,-423,0],[-89,-426,0],[-88,-422,0],[-91,-425,0],[-89,-429,0],[-91,-423,0],[-88,-424,0],[-92,-427,0],[-90,-426,0],[-87,-427,0],[-91,-425,0],[-91,-427,0],[-90,-424,0],[-89,-430,0],[-93,-425,0],[-90,-427,0],[-89,-424,0],[-92,-425,0],[-91,-425,0],[-87,-424,0],[-89,-425,0],[-89,-420,0],[-86,-424,0],[-92,-429,0],[-89,-426,0],[-91,-420,0],[-90,-418,0],[-90,-428,0],[-90,-425,0],[-87,-427,0],[-90,-429,0],[-85,-419,0],[-91,-421,0],[-87,-422,0],[-89,-427,0],[-92,-426,0],[-90,-419,0],[-89,-423,0],[-87,-418,0],[-89,-427,0],[-87,-419,0],[-91,-423,0],[-89,-428,0],[-91,-415,0],[-86,-424,0],[-89,-425,0],[-90,-417,0],[-87,-428,0],[-91,-421,0],[-88,-421,0],[-90,-420,0],[-90,-419,0],[-86,-425,0],[-87,-428,0],[-90,-426,0],[-94,-429,0],[-95,-424,0],[-89,-417,0],[-91,-419,0],[-95,-423,0],[-89,-420,0],[-90,-420,0],[-90,-410,0],[-89,-420,0],[-91,-415,0],[-93,-428,0],[-91,-422,0],[-91,-427,0],[-90,-421,0],[-92,-423,0],[-95,-422,0],[-89,-427,0],[-92,-420,0],[-89,-417,0],[-91,-424,0],[-89,-417,0],[-91,-429,0],[-94,-420,0],[-92,-418,0]]},
{mean:[-88.925886019677577,-89.23828284849553,-427.44492423389136,-42.753002846334631],best:-0.5568,m:[[-88,-428,0],[-89,-427,0],[-88,-428,0],[-89,-426,0],[-89,-426,0],[-90,-431,0],[-90,-429,0],[-88,-429,0],[-89,-425,0],[-89,-426,0],[-89,-426,0],[-86,-428,0],[-88,-430,0],[-86,-428,0],[-90,-424,0],[-88,-428,0],[-88,-430,0],[-90,-431,0],[-88,-427,0],[-91,-432,0],[-89,-426,0],[-90,-425,0],[-90,-430,0],[-88,-427,0],[-89,-431,0],[-90,-428,0],[-87,-428,0],[-90,-425,0],[-91,-432,0],[-86,-427,0],[-86,-427,0],[-89,-427,0],[-88,-429,0],[-89,-432,0],[-86,-427,0],[-91,-431,0],[-89,-432,0],[-91,-429,0],[-91,-428,0],[-86,-432,0],[-87,-431,0],[-89,-428,0],[-88,-426,0],[-89,-428,0],[-89,-431,0],[-88,-429,0],[-91,-427,0],[-89,-428,0],[-93,-431,0],[-91,-427,0],[-87,-428,0],[-89,-428,0],[-93,-433,0],[-88,-429,0],[-90,-426,0],[-87,-430,0],[-90,-427,0],[-89,-430,0],[-86,-426,0],[-93,-429,0],[-89,-430,0],[-86,-427,0],[-90,-429,0],[-89,-433,0],[-90,-427,0],[-89,-429,0],[-90,-427,0],[-90,-426,0],[-88,-427,0],[-87,-430,0],[-90,-424,0],[-91,-430,0],[-87,-428,0],[-91,-429,0],[-87,-429,0],[-86,-434,0],[-94,-428,0],[-87,-428,0],[-91,-431,0],[-86,-429,0],[-90,-431,0],[-89,-431,0],[-88,-430,0],[-88,-428,0],[-91,-428,0],[-84,-426,0],[-89,-430,0],[-88,-429,0],[-85,-426,0],[-89,-426,0],[-91,-431,0],[-90,-428,0],[-86,-430,0],[-86,-431,0],[-87,-431,0],[-87,-430,0],[-89,-429,0],[-85,-425,0],[-88,-432,0],[-86,-430,0]]},
{mean:[-88.757910006057543,-88.847108584700237,-428.05594959019174,-42.555556143210488],best:-0.5568,m:[[-89,-428,0],[-89,-427,0],[-89,-430,0],[-89,-428,0],[-88,-428,0],[-88,-430,0],[-89,-427,0],[-90,-426,0],[-88,-428,0],[-89,-427,0],[-90,-430,0],[-87,-427,0],[-89,-429,0],[-89,-425,0],[-90,-427,0],[-89,-428,0],[-89,-427,0],[-90,-430,0],[-90,-429,0],[-89,-430,0],[-89,-426,0],[-88,-426,0],[-88,-427,0],[-88,-424,0],[-90,-428,0],[-89,-428,0],[-89,-431,0],[-88,-424,0],[-89,-428,0],[-89,-426,0],[-90,-425,0],[-91,-431,0],[-90,-428,0],[-91,-432,0],[-89,-430,0],[-90,-426,0],[-89,-426,0],[-88,-426,0],[-90,-428,0],[-88,-429,0],[-89,-428,0],[-89,-428,0],[-88,-426,0],[-90,-426,0],[-89,-429,0],[-89,-427,0],[-90,-424,0],[-89,-429,0],[-89,-430,0],[-88,-431,0],[-89,-426,0],[-89,-428,0],[-90,-427,0],[-90,-424,0],[-91,-427,0],[-88,-429,0],[-91,-428,0],[-88,-426,0],[-91,-429,0],[-87,-432,0],[-90,-424,0],[-91,-425,0],[-87,-430,0],[-88,-431,0],[-89,-431,0],[-90,-428,0],[-89,-432,0],[-90,-430,0],[-89,-425,0],[-87,-425,0],[-90,-427,0],[-89,-428,0],[-88,-427,0],[-88,-428,0],[-88,-430,0],[-88,-427,0],[-89,-429,0],[-89,-429,0],[-88,-432,0],[-89,-424,0],[-89,-424,0],[-88,-426,0],[-89,-431,0],[-89,-426,0],[-89,-428,0],[-89,-433,0],[-88,-429,0],[-88,-428,0],[-90,-430,0],[-89,-429,0],[-91,-430,0],[-89,-424,0],[-90,-431,0],[-88,-429,0],[-89,-425,0],[-88,-428,0],[-88,-431,0],[-89,-431,0],[-91,-427,0],[-88,-434,0]]},
{mean:[-88.033831832680065,-87.496612650878973,-426.74568292536196,-42.021136698278731],best:-0.5567,m:[[-87,-425,0],[-87,-427,0],[-89,-426,0],[-88,-426,0],[-89,-423,0],[-88,-429,0],[-88,-427,0],[-89,-427,0],[-88,-429,0],[-87,-428,0],[-89,-426,0],[-89,-427,0],[-88,-428,0],[-90,-427,0],[-89,-426,0],[-88,-427,0],[-89,-429,0],[-89,-429,0],[-88,-429,0],[-90,-426,0],[-89,-428,0],[-90,-425,0],[-89,-431,0],[-90,-428,0],[-90,-424,0],[-88,-427,0],[-90,-429,0],[-89,-426,0],[-89,-427,0],[-89,-426,0],[-90,-427,0],[-89,-426,0],[-89,-428,0],[-89,-428,0],[-90,-429,0],[-88,-427,0],[-90,-425,0],[-88,-429,0],[-88,-425,0],[-88,-430,0],[-90,-427,0],[-88,-428,0],[-89,-430,0],[-89,-430,0],[-88,-428,0],[-89,-427,0],[-89,-427,0],[-89,-431,0],[-91,-432,0],[-88,-426,0],[-90,-427,0],[-90,-427,0],[-88,-431,0],[-90,-428,0],[-89,-430,0],[-87,-428,0],[-89,-430,0],[-89,-428,0],[-91,-430,0],[-87,-428,0],[-90,-428,0],[-88,-428,0],[-88,-427,0],[-90,-429,0],[-88,-428,0],[-89,-426,0],[-90,-427,0],[-88,-428,0],[-89,-428,0],[-89,-429,0],[-88,-428,0],[-88,-430,0],[-89,-429,0],[-87,-428,0],[-88,-427,0],[-89,-428,0],[-87,-430,0],[-87,-427,0],[-87,-430,0],[-89,-427,0],[-87,-429,0],[-89,-427,0],[-90,-428,0],[-90,-429,0],[-89,-429,0],[-89,-428,0],[-86,-427,0],[-88,-430,0],[-89,-430,0],[-88,-433,0],[-87,-428,0],[-91,-427,0],[-88,-428,0],[-90,-430,0],[-88,-429,0],[-90,-427,0],[-88,-428,0],[-87,-429,0],[-88,-429,0],[-89,-429,0]]},
{mean:[-87.364081213098402,-87.273029952344572,-424.56874766995429,-41.753617173127168],best:-0.5566,m:[[-88,-423,0],[-87,-425,0],[-88,-425,0],[-86,-422,0],[-87,-425,0],[-87,-426,0],[-87,-424,0],[-88,-425,0],[-86,-425,0],[-89,-426,0],[-89,-424,0],[-88,-427,0],[-88,-427,0],[-86,-425,0],[-89,-428,0],[-88,-427,0],[-87,-427,0],[-88,-425,0],[-88,-424,0],[-89,-426,0],[-87,-427,0],[-87,-424,0],[-88,-427,0],[-89,-428,0],[-89,-425,0],[-88,-427,0],[-89,-425,0],[-88,-427,0],[-89,-426,0],[-85,-419,0],[-89,-423,0],[-89,-427,0],[-87,-428,0],[-88,-428,0],[-87,-427,0],[-88,-425,0],[-87,-426,0],[-88,-425,0],[-88,-427,0],[-89,-425,0],[-87,-423,0],[-90,-426,0],[-89,-425,0],[-89,-426,0],[-85,-424,0],[-87,-425,0],[-89,-424,0],[-87,-428,0],[-88,-427,0],[-87,-428,0],[-88,-425,0],[-87,-428,0],[-89,-424,0],[-89,-427,0],[-87,-427,0],[-87,-424,0],[-88,-429,0],[-89,-424,0],[-88,-430,0],[-89,-425,0],[-88,-426,0],[-86,-425,0],[-88,-427,0],[-88,-429,0],[-88,-426,0],[-89,-426,0],[-89,-426,0],[-88,-428,0],[-88,-429,0],[-88,-429,0],[-86,-428,0],[-87,-428,0],[-89,-429,0],[-88,-429,0],[-86,-427,0],[-87,-426,0],[-88,-428,0],[-88,-425,0],[-88,-425,0],[-89,-428,0],[-86,-428,0],[-89,-428,0],[-90,-425,0],[-90,-426,0],[-88,-425,0],[-89,-426,0],[-90,-431,0],[-89,-429,0],[-91,-429,0],[-87,-426,0],[-88,-428,0],[-88,-428,0],[-90,-426,0],[-89,-428,0],[-89,-429,0],[-88,-426,0],[-87,-430,0],[-87,-427,0],[-91,-426,0],[-85,-426,0]]},
{mean:[-87.256794429909277,-86.994280653102493,-423.41920308862029,-41.482183326887004],best:-0.5566,m:[[-87,-423,0],[-87,-423,0],[-87,-424,0],[-87,-424,0],[-88,-424,0],[-87,-424,0],[-87,-422,0],[-88,-424,0],[-87,-424,0],[-87,-422,0],[-87,-425,0],[-89,-422,0],[-88,-424,0],[-87,-421,0],[-87,-424,0],[-87,-422,0],[-87,-425,0],[-87,-424,0],[-88,-427,0],[-87,-425,0],[-88,-423,0],[-89,-424,0],[-89,-426,0],[-89,-423,0],[-89,-423,0],[-88,-425,0],[-89,-427,0],[-88,-424,0],[-88,-427,0],[-88,-426,0],[-87,-427,0],[-87,-426,0],[-88,-427,0],[-86,-426,0],[-85,-425,0],[-87,-425,0],[-89,-425,0],[-87,-425,0],[-87,-425,0],[-89,-428,0],[-87,-425,0],[-89,-423,0],[-86,-425,0],[-88,-425,0],[-88,-424,0],[-89,-423,0],[-89,-423,0],[-88,-427,0],[-86,-424,0],[-89,-428,0],[-86,-423,0],[-87,-425,0],[-87,-425,0],[-87,-424,0],[-86,-426,0],[-86,-425,0],[-89,-426,0],[-87,-429,0],[-87,-423,0],[-89,-426,0],[-88,-425,0],[-88,-426,0],[-90,-422,0],[-87,-426,0],[-87,-425,0],[-89,-427,0],[-87,-424,0],[-85,-425,0],[-85,-425,0],[-88,-424,0],[-85,-425,0],[-88,-423,0],[-87,-426,0],[-90,-424,0],[-88,-422,0],[-87,-426,0],[-87,-425,0],[-85,-425,0],[-85,-426,0],[-88,-425,0],[-89,-425,0],[-88,-427,0],[-89,-425,0],[-87,-424,0],[-87,-427,0],[-87,-423,0],[-87,-425,0],[-86,-429,0],[-84,-426,0],[-86,-424,0],[-86,-425,0],[-86,-424,0],[-85,-425,0],[-89,-424,0],[-86,-426,0],[-85,-424,0],[-87,-422,0],[-88,-429,0],[-89,-424,0],[-87,-425,0]]},
{mean:[-86.795653698307731,-86.229915282116963,-422.21296878049441,-41.307486200999151],best:-0.5566,m:[[-87,-422,0],[-86,-421,0],[-87,-422,0],[-87,-422,0],[-87,-422,0],[-87,-422,0],[-87,-423,0],[-87,-423,0],[-87,-422,0],[-86,-422,0],[-87,-423,0],[-88,-423,0],[-88,-422,0],[-86,-423,0],[-88,-424,0],[-88,-422,0],[-86,-423,0],[-88,-423,0],[-86,-423,0],[-88,-423,0],[-86,-424,0],[-87,-425,0],[-88,-423,0],[-87,-424,0],[-87,-423,0],[-87,-422,0],[-88,-423,0],[-88,-422,0],[-88,-424,0],[-87,-425,0],[-87,-423,0],[-89,-424,0],[-87,-423,0],[-88,-425,0],[-87,-425,0],[-86,-424,0],[-87,-421,0],[-87,-421,0],[-88,-424,0],[-87,-422,0],[-86,-425,0],[-86,-425,0],[-87,-422,0],[-88,-425,0],[-87,-423,0],[-88,-424,0],[-86,-424,0],[-87,-425,0],[-86,-423,0],[-86,-422,0],[-88,-425,0],[-87,-426,0],[-88,-424,0],[-88,-424,0],[-87,-422,0],[-86,-423,0],[-86,-423,0],[-86,-425,0],[-88,-424,0],[-86,-424,0],[-89,-423,0],[-88,-422,0],[-86,-425,0],[-88,-423,0],[-88,-425,0],[-86,-425,0],[-87,-423,0],[-86,-424,0],[-86,-424,0],[-87,-425,0],[-88,-425,0],[-90,-424,0],[-86,-424,0],[-87,-422,0],[-88,-423,0],[-87,-424,0],[-85,-423,0],[-86,-425,0],[-84,-425,0],[-87,-425,0],[-87,-422,0],[-89,-423,0],[-87,-424,0],[-88,-425,0],[-90,-423,0],[-88,-425,0],[-87,-423,0],[-88,-424,0],[-88,-422,0],[-87,-423,0],[-85,-422,0],[-88,-424,0],[-84,-424,0],[-87,-423,0],[-87,-424,0],[-89,-423,0],[-86,-423,0],[-86,-424,0],[-89,-424,0],[-86,-425,0]]},
{mean:[-86.648263743875702,-86.10723066336773,-421.24943476140254,-41.234833129066914],best:-0.5566,m:[[-87,-420,0],[-87,-422,0],[-87,-422,0],[-86,-421,0],[-86,-420,0],[-87,-422,0],[-87,-421,0],[-87,-421,0],[-87,-421,0],[-86,-422,0],[-87,-422,0],[-87,-421,0],[-87,-421,0],[-87,-422,0],[-86,-422,0],[-87,-422,0],[-87,-420,0],[-87,-422,0],[-87,-423,0],[-86,-422,0],[-87,-423,0],[-87,-422,0],[-87,-420,0],[-86,-421,0],[-86,-422,0],[-85,-422,0],[-86,-423,0],[-86,-423,0],[-88,-422,0],[-87,-422,0],[-88,-422,0],[-87,-422,0],[-86,-423,0],[-87,-423,0],[-87,-422,0],[-87,-421,0],[-88,-422,0],[-86,-421,0],[-86,-423,0],[-86,-423,0],[-88,-421,0],[-87,-423,0],[-86,-424,0],[-87,-422,0],[-86,-420,0],[-85,-422,0],[-87,-422,0],[-86,-423,0],[-86,-422,0],[-86,-422,0],[-87,-422,0],[-87,-423,0],[-86,-422,0],[-87,-422,0],[-86,-422,0],[-86,-420,0],[-86,-422,0],[-84,-422,0],[-89,-421,0],[-87,-424,0],[-88,-421,0],[-87,-423,0],[-87,-421,0],[-87,-422,0],[-88,-423,0],[-89,-423,0],[-86,-421,0],[-86,-423,0],[-88,-422,0],[-89,-421,0],[-86,-423,0],[-86,-423,0],[-88,-423,0],[-88,-422,0],[-87,-422,0],[-87,-422,0],[-86,-423,0],[-86,-422,0],[-85,-424,0],[-86,-421,0],[-86,-423,0],[-86,-422,0],[-87,-422,0],[-87,-422,0],[-87,-422,0],[-88,-423,0],[-85,-422,0],[-88,-421,0],[-87,-422,0],[-88,-422,0],[-87,-422,0],[-87,-422,0],[-86,-425,0],[-84,-422,0],[-86,-422,0],[-86,-422,0],[-87,-423,0],[-88,-421,0],[-86,-421,0],[-89,-422,0]]},
{mean:[-86.568707561802825,-86.245948357769592,-420.33619532107321,-41.134267656640418],best:-0.5565,m:[[-86,-419,0],[-86,-421,0],[-87,-421,0],[-86,-420,0],[-86,-419,0],[-88,-419,0],[-86,-421,0],[-87,-421,0],[-87,-422,0],[-87,-420,0],[-87,-421,0],[-87,-422,0],[-87,-421,0],[-86,-422,0],[-86,-421,0],[-88,-421,0],[-86,-421,0],[-88,-421,0],[-87,-422,0],[-87,-420,0],[-86,-422,0],[-87,-422,0],[-87,-422,0],[-85,-421,0],[-85,-421,0],[-86,-422,0],[-87,-421,0],[-87,-423,0],[-86,-421,0],[-86,-421,0],[-87,-420,0],[-86,-421,0],[-87,-420,0],[-86,-421,0],[-87,-422,0],[-88,-421,0],[-86,-422,0],[-88,-422,0],[-85,-422,0],[-87,-422,0],[-87,-421,0],[-87,-422,0],[-87,-423,0],[-87,-422,0],[-86,-421,0],[-86,-422,0],[-86,-421,0],[-87,-424,0],[-85,-421,0],[-88,-422,0],[-88,-423,0],[-88,-421,0],[-86,-423,0],[-86,-422,0],[-86,-422,0],[-86,-420,0],[-85,-421,0],[-89,-421,0],[-86,-423,0],[-87,-420,0],[-88,-420,0],[-87,-421,0],[-86,-421,0],[-87,-422,0],[-86,-420,0],[-88,-423,0],[-87,-421,0],[-86,-423,0],[-85,-423,0],[-86,-423,0],[-87,-421,0],[-87,-421,0],[-86,-422,0],[-87,-422,0],[-89,-421,0],[-86,-421,0],[-88,-420,0],[-89,-420,0],[-87,-419,0],[-88,-422,0],[-87,-420,0],[-85,-421,0],[-88,-423,0],[-86,-421,0],[-86,-421,0],[-87,-421,0],[-87,-421,0],[-85,-420,0],[-87,-421,0],[-90,-420,0],[-84,-423,0],[-86,-423,0],[-86,-421,0],[-87,-422,0],[-86,-422,0],[-88,-421,0],[-87,-421,0],[-87,-421,0],[-88,-420,0],[-83,-421,0]]},
{mean:[-86.584111620296,-86.118848770976314,-419.09585166383874,-40.935492758304541],best:-0.5565,m:[[-85,-417,0],[-86,-419,0],[-87,-420,0],[-87,-419,0],[-87,-420,0],[-87,-418,0],[-87,-420,0],[-86,-419,0],[-86,-420,0],[-86,-419,0],[-86,-419,0],[-86,-421,0],[-86,-419,0],[-88,-419,0],[-87,-421,0],[-87,-421,0],[-87,-420,0],[-87,-420,0],[-87,-421,0],[-88,-421,0],[-86,-418,0],[-87,-423,0],[-87,-421,0],[-87,-421,0],[-86,-420,0],[-86,-421,0],[-86,-421,0],[-87,-422,0],[-86,-420,0],[-86,-421,0],[-86,-422,0],[-87,-419,0],[-87,-422,0],[-85,-419,0],[-87,-420,0],[-87,-420,0],[-86,-421,0],[-87,-422,0],[-87,-421,0],[-87,-419,0],[-86,-421,0],[-88,-423,0],[-88,-419,0],[-87,-421,0],[-86,-423,0],[-87,-423,0],[-86,-422,0],[-86,-420,0],[-85,-421,0],[-88,-421,0],[-89,-418,0],[-86,-422,0],[-88,-421,0],[-88,-422,0],[-89,-420,0],[-86,-419,0],[-88,-422,0],[-86,-421,0],[-86,-422,0],[-85,-420,0],[-88,-420,0],[-86,-421,0],[-87,-420,0],[-88,-421,0],[-86,-418,0],[-87,-421,0],[-86,-419,0],[-88,-420,0],[-86,-419,0],[-88,-421,0],[-87,-421,0],[-86,-418,0],[-87,-423,0],[-89,-420,0],[-86,-421,0],[-86,-420,0],[-87,-422,0],[-84,-421,0],[-86,-423,0],[-85,-419,0],[-88,-419,0],[-86,-422,0],[-87,-423,0],[-88,-421,0],[-86,-422,0],[-87,-423,0],[-88,-420,0],[-85,-420,0],[-86,-421,0],[-86,-421,0],[-89,-420,0],[-84,-421,0],[-86,-421,0],[-87,-419,0],[-85,-420,0],[-87,-420,0],[-86,-422,0],[-87,-421,0],[-86,-418,0],[-86,-421,0]]},
{mean:[-86.272080144165926,-85.989801130813376,-417.8659815004558,-40.999774766738661],best:-0.5565,m:[[-87,-416,0],[-87,-419,0],[-86,-419,0],[-85,-418,0],[-87,-418,0],[-85,-416,0],[-86,-416,0],[-86,-418,0],[-87,-418,0],[-86,-420,0],[-86,-420,0],[-87,-421,0],[-86,-420,0],[-86,-419,0],[-87,-419,0],[-87,-418,0],[-87,-422,0],[-85,-420,0],[-87,-419,0],[-86,-419,0],[-88,-418,0],[-88,-419,0],[-86,-419,0],[-88,-421,0],[-87,-420,0],[-87,-417,0],[-86,-420,0],[-85,-419,0],[-87,-420,0],[-85,-420,0],[-86,-419,0],[-86,-416,0],[-87,-418,0],[-88,-418,0],[-85,-419,0],[-87,-420,0],[-87,-420,0],[-87,-421,0],[-88,-422,0],[-87,-416,0],[-88,-417,0],[-87,-417,0],[-87,-418,0],[-85,-418,0],[-87,-423,0],[-86,-421,0],[-88,-420,0],[-88,-419,0],[-87,-418,0],[-88,-417,0],[-85,-419,0],[-86,-419,0],[-87,-420,0],[-87,-417,0],[-88,-421,0],[-84,-419,0],[-87,-420,0],[-87,-419,0],[-87,-419,0],[-86,-419,0],[-87,-418,0],[-86,-418,0],[-85,-420,0],[-87,-420,0],[-85,-421,0],[-87,-417,0],[-89,-421,0],[-85,-421,0],[-87,-420,0],[-87,-419,0],[-87,-419,0],[-85,-421,0],[-85,-418,0],[-87,-417,0],[-88,-420,0],[-86,-420,0],[-86,-420,0],[-88,-419,0],[-88,-421,0],[-87,-416,0],[-87,-417,0],[-85,-421,0],[-86,-419,0],[-86,-422,0],[-86,-420,0],[-86,-420,0],[-87,-418,0],[-87,-418,0],[-88,-418,0],[-86,-415,0],[-89,-420,0],[-86,-419,0],[-84,-420,0],[-87,-419,0],[-88,-418,0],[-87,-417,0],[-87,-421,0],[-88,-418,0],[-87,-419,0],[-87,-419,0]]},
{mean:[-86.134597902119935,-85.88527562396186,-416.63013867491986,-40.876426249689075],best:-0.5564,m:[[-86,-415,0],[-86,-416,0],[-86,-417,0],[-86,-416,0],[-85,-418,0],[-86,-416,0],[-87,-415,0],[-86,-417,0],[-86,-417,0],[-87,-419,0],[-86,-416,0],[-87,-417,0],[-86,-418,0],[-87,-418,0],[-84,-417,0],[-87,-419,0],[-85,-416,0],[-85,-419,0],[-88,-417,0],[-88,-416,0],[-87,-417,0],[-87,-418,0],[-87,-416,0],[-87,-420,0],[-87,-421,0],[-86,-420,0],[-86,-420,0],[-85,-420,0],[-84,-418,0],[-88,-417,0],[-87,-418,0],[-87,-418,0],[-85,-416,0],[-87,-420,0],[-88,-414,0],[-88,-418,0],[-86,-421,0],[-88,-419,0],[-87,-417,0],[-85,-419,0],[-85,-421,0],[-84,-417,0],[-88,-418,0],[-85,-415,0],[-88,-421,0],[-87,-419,0],[-86,-418,0],[-88,-416,0],[-85,-418,0],[-84,-416,0],[-85,-418,0],[-87,-420,0],[-85,-416,0],[-87,-415,0],[-87,-418,0],[-86,-419,0],[-85,-421,0],[-86,-417,0],[-86,-418,0],[-86,-417,0],[-86,-418,0],[-87,-419,0],[-87,-419,0],[-85,-418,0],[-85,-421,0],[-87,-416,0],[-86,-417,0],[-87,-418,0],[-85,-417,0],[-86,-417,0],[-85,-420,0],[-88,-417,0],[-85,-419,0],[-88,-415,0],[-86,-416,0],[-84,-420,0],[-88,-420,0],[-84,-422,0],[-84,-419,0],[-88,-421,0],[-88,-420,0],[-88,-416,0],[-84,-417,0],[-87,-420,0],[-86,-418,0],[-87,-415,0],[-85,-418,0],[-89,-418,0],[-88,-417,0],[-85,-420,0],[-89,-420,0],[-86,-420,0],[-88,-421,0],[-82,-415,0],[-88,-419,0],[-86,-415,0],[-88,-416,0],[-87,-419,0],[-84,-419,0],[-85,-420,0]]},
{mean:[-85.645318535389023,-85.36308997953229,-415.39005939244601,-40.742852731101969],best:-0.5564,m:[[-85,-414,0],[-86,-415,0],[-85,-416,0],[-86,-416,0],[-86,-414,0],[-86,-416,0],[-85,-414,0],[-85,-417,0],[-86,-415,0],[-86,-417,0],[-86,-415,0],[-85,-417,0],[-87,-415,0],[-86,-418,0],[-87,-414,0],[-86,-417,0],[-86,-418,0],[-86,-416,0],[-86,-418,0],[-87,-414,0],[-86,-417,0],[-87,-416,0],[-87,-418,0],[-86,-417,0],[-87,-416,0],[-86,-415,0],[-87,-419,0],[-86,-418,0],[-86,-417,0],[-87,-419,0],[-85,-417,0],[-87,-417,0],[-86,-416,0],[-86,-420,0],[-86,-417,0],[-86,-417,0],[-87,-418,0],[-85,-418,0],[-87,-417,0],[-86,-419,0],[-86,-416,0],[-86,-415,0],[-85,-418,0],[-87,-417,0],[-86,-418,0],[-88,-415,0],[-86,-415,0],[-86,-419,0],[-86,-417,0],[-87,-416,0],[-85,-416,0],[-84,-417,0],[-85,-418,0],[-88,-418,0],[-86,-416,0],[-85,-419,0],[-88,-413,0],[-88,-419,0],[-86,-416,0],[-85,-417,0],[-86,-417,0],[-84,-419,0],[-85,-418,0],[-86,-417,0],[-88,-416,0],[-88,-419,0],[-87,-418,0],[-85,-417,0],[-87,-417,0],[-86,-416,0],[-85,-418,0],[-84,-419,0],[-88,-417,0],[-86,-420,0],[-88,-417,0],[-86,-414,0],[-85,-416,0],[-86,-416,0],[-87,-417,0],[-86,-417,0],[-86,-417,0],[-88,-415,0],[-88,-417,0],[-85,-420,0],[-84,-416,0],[-88,-417,0],[-86,-414,0],[-88,-417,0],[-86,-416,0],[-87,-419,0],[-87,-419,0],[-86,-417,0],[-86,-415,0],[-84,-415,0],[-87,-414,0],[-85,-422,0],[-87,-418,0],[-86,-418,0],[-85,-420,0],[-87,-417,0]]},
{mean:[-85.73816543660142,-85.183209906588331,-414.77935125265986,-40.588062001207433],best:-0.5564,m:[[-85,-414,0],[-85,-415,0],[-86,-412,0],[-86,-415,0],[-86,-415,0],[-86,-415,0],[-86,-414,0],[-85,-415,0],[-86,-416,0],[-85,-416,0],[-85,-417,0],[-85,-416,0],[-87,-416,0],[-85,-416,0],[-86,-418,0],[-86,-415,0],[-84,-416,0],[-87,-417,0],[-85,-416,0],[-87,-415,0],[-85,-416,0],[-85,-417,0],[-86,-415,0],[-85,-417,0],[-85,-418,0],[-86,-413,0],[-86,-419,0],[-85,-417,0],[-86,-418,0],[-86,-414,0],[-84,-417,0],[-87,-417,0],[-86,-412,0],[-87,-417,0],[-84,-414,0],[-85,-419,0],[-87,-415,0],[-86,-416,0],[-86,-415,0],[-88,-416,0],[-87,-418,0],[-85,-416,0],[-86,-418,0],[-85,-416,0],[-86,-418,0],[-86,-414,0],[-84,-414,0],[-84,-413,0],[-87,-416,0],[-86,-416,0],[-87,-415,0],[-85,-414,0],[-86,-415,0],[-85,-415,0],[-86,-415,0],[-86,-418,0],[-85,-414,0],[-85,-417,0],[-88,-417,0],[-86,-418,0],[-85,-416,0],[-86,-417,0],[-86,-417,0],[-85,-419,0],[-85,-412,0],[-87,-414,0],[-88,-416,0],[-86,-414,0],[-84,-417,0],[-87,-415,0],[-85,-416,0],[-87,-417,0],[-86,-413,0],[-87,-412,0],[-87,-413,0],[-85,-417,0],[-84,-417,0],[-87,-415,0],[-84,-417,0],[-86,-415,0],[-85,-414,0],[-85,-417,0],[-86,-417,0],[-85,-417,0],[-84,-416,0],[-87,-416,0],[-85,-418,0],[-85,-415,0],[-85,-418,0],[-86,-417,0],[-86,-417,0],[-84,-416,0],[-84,-417,0],[-87,-413,0],[-86,-417,0],[-84,-416,0],[-85,-417,0],[-85,-413,0],[-85,-415,0],[-86,-415,0]]},
{mean:[-85.315162182478659,-84.542774196534594,-413.19025293676907,-40.271195605800656],best:-0.5563,m:[[-84,-410,0],[-85,-413,0],[-86,-413,0],[-86,-413,0],[-85,-414,0],[-86,-414,0],[-86,-413,0],[-86,-413,0],[-84,-413,0],[-86,-415,0],[-86,-414,0],[-86,-414,0],[-85,-414,0],[-85,-415,0],[-86,-414,0],[-87,-415,0],[-86,-414,0],[-86,-415,0],[-86,-414,0],[-87,-411,0],[-85,-415,0],[-85,-415,0],[-84,-414,0],[-86,-414,0],[-85,-413,0],[-85,-415,0],[-85,-417,0],[-85,-412,0],[-86,-415,0],[-86,-416,0],[-85,-415,0],[-85,-414,0],[-87,-417,0],[-87,-416,0],[-86,-413,0],[-87,-413,0],[-86,-417,0],[-84,-412,0],[-87,-412,0],[-87,-414,0],[-86,-418,0],[-86,-413,0],[-87,-417,0],[-85,-416,0],[-84,-417,0],[-86,-416,0],[-87,-415,0],[-85,-414,0],[-87,-414,0],[-85,-417,0],[-85,-414,0],[-87,-414,0],[-84,-414,0],[-87,-413,0],[-86,-413,0],[-84,-415,0],[-87,-417,0],[-86,-415,0],[-83,-417,0],[-84,-416,0],[-87,-415,0],[-86,-414,0],[-85,-415,0],[-85,-418,0],[-84,-417,0],[-86,-415,0],[-86,-413,0],[-87,-414,0],[-87,-414,0],[-84,-416,0],[-85,-415,0],[-86,-414,0],[-86,-414,0],[-87,-414,0],[-87,-414,0],[-84,-413,0],[-87,-415,0],[-86,-416,0],[-85,-415,0],[-87,-415,0],[-86,-414,0],[-86,-415,0],[-86,-415,0],[-84,-417,0],[-86,-413,0],[-85,-415,0],[-88,-415,0],[-87,-416,0],[-86,-414,0],[-86,-415,0],[-86,-417,0],[-87,-417,0],[-85,-414,0],[-84,-415,0],[-86,-413,0],[-85,-416,0],[-85,-416,0],[-84,-417,0],[-85,-416,0],[-86,-415,0]]},
{mean:[-84.972074336573456,-83.905013257551701,-411.32939229094939,-39.995361662535075],best:-0.5563,m:[[-85,-411,0],[-84,-411,0],[-85,-411,0],[-84,-413,0],[-85,-411,0],[-86,-411,0],[-85,-412,0],[-85,-413,0],[-86,-407,0],[-85,-413,0],[-85,-412,0],[-84,-411,0],[-85,-413,0],[-85,-413,0],[-86,-413,0],[-86,-414,0],[-86,-411,0],[-84,-413,0],[-85,-415,0],[-85,-411,0],[-86,-411,0],[-85,-412,0],[-84,-414,0],[-86,-415,0],[-85,-411,0],[-86,-414,0],[-85,-412,0],[-84,-413,0],[-87,-411,0],[-85,-414,0],[-86,-415,0],[-84,-414,0],[-84,-413,0],[-85,-416,0],[-85,-414,0],[-87,-413,0],[-86,-414,0],[-84,-410,0],[-85,-412,0],[-86,-411,0],[-85,-415,0],[-87,-410,0],[-83,-411,0],[-84,-413,0],[-85,-413,0],[-85,-411,0],[-87,-412,0],[-87,-415,0],[-83,-414,0],[-84,-411,0],[-87,-413,0],[-86,-416,0],[-84,-414,0],[-85,-414,0],[-85,-416,0],[-84,-411,0],[-86,-412,0],[-87,-413,0],[-86,-415,0],[-86,-412,0],[-87,-411,0],[-83,-413,0],[-84,-413,0],[-84,-414,0],[-84,-417,0],[-87,-416,0],[-87,-413,0],[-84,-415,0],[-83,-413,0],[-87,-411,0],[-86,-412,0],[-84,-416,0],[-86,-414,0],[-83,-411,0],[-87,-413,0],[-85,-410,0],[-86,-413,0],[-86,-415,0],[-86,-415,0],[-83,-413,0],[-87,-415,0],[-85,-413,0],[-86,-411,0],[-86,-413,0],[-87,-413,0],[-86,-412,0],[-87,-412,0],[-86,-409,0],[-89,-416,0],[-87,-413,0],[-87,-413,0],[-85,-415,0],[-83,-411,0],[-86,-414,0],[-89,-418,0],[-83,-413,0],[-85,-416,0],[-87,-412,0],[-85,-412,0],[-87,-411,0]]},
{mean:[-84.540234614135215,-83.860334966674998,-409.26728995440078,-39.871289024775834],best:-0.5562,m:[[-85,-407,0],[-84,-408,0],[-84,-408,0],[-85,-410,0],[-85,-410,0],[-85,-409,0],[-85,-409,0],[-85,-410,0],[-84,-410,0],[-84,-411,0],[-85,-411,0],[-85,-412,0],[-85,-409,0],[-84,-411,0],[-84,-410,0],[-85,-412,0],[-84,-411,0],[-85,-413,0],[-83,-409,0],[-82,-405,0],[-85,-414,0],[-85,-414,0],[-85,-411,0],[-86,-413,0],[-84,-412,0],[-84,-408,0],[-85,-415,0],[-86,-412,0],[-86,-407,0],[-84,-412,0],[-85,-410,0],[-84,-407,0],[-84,-411,0],[-85,-411,0],[-85,-413,0],[-85,-408,0],[-86,-413,0],[-86,-412,0],[-84,-415,0],[-84,-415,0],[-85,-411,0],[-84,-411,0],[-85,-410,0],[-84,-412,0],[-85,-416,0],[-85,-413,0],[-86,-414,0],[-85,-412,0],[-85,-413,0],[-84,-413,0],[-84,-411,0],[-85,-415,0],[-86,-412,0],[-86,-411,0],[-82,-408,0],[-84,-415,0],[-85,-413,0],[-85,-413,0],[-85,-412,0],[-87,-415,0],[-85,-410,0],[-85,-413,0],[-85,-412,0],[-84,-409,0],[-85,-414,0],[-84,-412,0],[-84,-414,0],[-86,-412,0],[-85,-412,0],[-84,-410,0],[-84,-412,0],[-86,-411,0],[-86,-409,0],[-84,-415,0],[-86,-412,0],[-85,-408,0],[-86,-411,0],[-85,-411,0],[-85,-414,0],[-86,-413,0],[-86,-415,0],[-83,-414,0],[-84,-411,0],[-85,-414,0],[-85,-411,0],[-87,-414,0],[-86,-406,0],[-86,-409,0],[-85,-411,0],[-85,-412,0],[-85,-412,0],[-84,-409,0],[-86,-408,0],[-84,-410,0],[-87,-413,0],[-85,-411,0],[-85,-413,0],[-84,-411,0],[-84,-415,0],[-86,-412,0]]},
{mean:[-84.399460592778581,-83.992895719658151,-408.07615091430011,-39.991212020257045],best:-0.5562,m:[[-84,-408,0],[-84,-407,0],[-84,-408,0],[-85,-405,0],[-85,-408,0],[-84,-409,0],[-85,-408,0],[-85,-409,0],[-84,-410,0],[-85,-408,0],[-83,-408,0],[-85,-408,0],[-84,-411,0],[-84,-409,0],[-84,-410,0],[-83,-410,0],[-85,-409,0],[-85,-408,0],[-86,-406,0],[-84,-410,0],[-83,-409,0],[-83,-409,0],[-85,-411,0],[-85,-410,0],[-84,-409,0],[-83,-409,0],[-83,-409,0],[-85,-411,0],[-85,-409,0],[-85,-411,0],[-84,-409,0],[-84,-411,0],[-85,-412,0],[-85,-411,0],[-84,-409,0],[-85,-410,0],[-85,-409,0],[-84,-409,0],[-86,-410,0],[-84,-412,0],[-84,-408,0],[-86,-408,0],[-84,-412,0],[-86,-410,0],[-83,-409,0],[-83,-410,0],[-82,-409,0],[-83,-407,0],[-84,-413,0],[-85,-408,0],[-85,-408,0],[-86,-409,0],[-85,-410,0],[-86,-408,0],[-85,-410,0],[-85,-409,0],[-86,-412,0],[-83,-410,0],[-86,-408,0],[-86,-411,0],[-84,-407,0],[-85,-408,0],[-84,-411,0],[-85,-410,0],[-83,-411,0],[-84,-410,0],[-85,-409,0],[-85,-409,0],[-85,-409,0],[-84,-413,0],[-85,-409,0],[-83,-410,0],[-85,-409,0],[-84,-411,0],[-84,-408,0],[-83,-410,0],[-86,-409,0],[-86,-409,0],[-85,-411,0],[-85,-410,0],[-84,-408,0],[-83,-407,0],[-84,-407,0],[-87,-409,0],[-83,-410,0],[-84,-408,0],[-84,-409,0],[-86,-410,0],[-85,-412,0],[-84,-413,0],[-86,-405,0],[-84,-411,0],[-84,-406,0],[-84,-408,0],[-83,-411,0],[-85,-407,0],[-85,-411,0],[-83,-409,0],[-87,-411,0],[-85,-409,0]]},
{mean:[-83.88639220886165,-83.454642596879154,-406.85286957780022,-39.906817047645788],best:-0.5562,m:[[-84,-406,0],[-84,-408,0],[-84,-407,0],[-85,-408,0],[-84,-407,0],[-84,-408,0],[-84,-406,0],[-82,-405,0],[-84,-408,0],[-85,-406,0],[-85,-407,0],[-84,-407,0],[-85,-409,0],[-84,-405,0],[-84,-409,0],[-84,-408,0],[-83,-407,0],[-84,-407,0],[-84,-409,0],[-84,-410,0],[-84,-409,0],[-85,-407,0],[-85,-410,0],[-84,-411,0],[-84,-406,0],[-84,-410,0],[-84,-404,0],[-83,-409,0],[-84,-409,0],[-84,-409,0],[-85,-406,0],[-83,-408,0],[-85,-407,0],[-85,-409,0],[-84,-411,0],[-83,-410,0],[-86,-408,0],[-83,-410,0],[-84,-408,0],[-85,-407,0],[-85,-408,0],[-85,-409,0],[-86,-410,0],[-85,-409,0],[-85,-409,0],[-84,-407,0],[-86,-409,0],[-84,-412,0],[-85,-406,0],[-84,-410,0],[-84,-409,0],[-85,-407,0],[-85,-409,0],[-85,-410,0],[-83,-410,0],[-86,-408,0],[-83,-408,0],[-85,-411,0],[-85,-407,0],[-85,-411,0],[-85,-410,0],[-84,-411,0],[-86,-408,0],[-85,-408,0],[-84,-409,0],[-85,-408,0],[-86,-408,0],[-86,-406,0],[-84,-411,0],[-84,-408,0],[-84,-408,0],[-82,-407,0],[-85,-405,0],[-83,-407,0],[-83,-409,0],[-85,-409,0],[-85,-409,0],[-85,-410,0],[-83,-411,0],[-86,-413,0],[-84,-404,0],[-82,-413,0],[-85,-406,0],[-85,-407,0],[-85,-409,0],[-85,-409,0],[-84,-407,0],[-86,-410,0],[-84,-408,0],[-85,-410,0],[-85,-407,0],[-85,-410,0],[-84,-409,0],[-85,-408,0],[-85,-412,0],[-86,-406,0],[-85,-408,0],[-87,-409,0],[-88,-405,0],[-85,-405,0]]},
{mean:[-83.677151997603332,-83.188794266704107,-405.71309449294012,-39.577218516314524],best:-0.5561,m:[[-84,-404,0],[-84,-406,0],[-83,-406,0],[-84,-406,0],[-83,-406,0],[-84,-407,0],[-84,-406,0],[-83,-406,0],[-85,-404,0],[-83,-407,0],[-84,-407,0],[-82,-405,0],[-85,-405,0],[-84,-406,0],[-85,-407,0],[-84,-409,0],[-82,-407,0],[-84,-407,0],[-85,-407,0],[-84,-406,0],[-85,-407,0],[-83,-406,0],[-85,-407,0],[-85,-409,0],[-83,-406,0],[-83,-407,0],[-84,-405,0],[-85,-409,0],[-84,-406,0],[-84,-406,0],[-83,-407,0],[-85,-406,0],[-83,-406,0],[-83,-409,0],[-82,-406,0],[-82,-407,0],[-85,-409,0],[-84,-408,0],[-82,-406,0],[-83,-405,0],[-85,-404,0],[-86,-409,0],[-83,-408,0],[-84,-407,0],[-84,-405,0],[-84,-407,0],[-85,-405,0],[-82,-407,0],[-84,-407,0],[-84,-407,0],[-84,-407,0],[-86,-406,0],[-83,-405,0],[-81,-406,0],[-84,-407,0],[-84,-408,0],[-85,-408,0],[-85,-406,0],[-85,-406,0],[-85,-409,0],[-84,-407,0],[-85,-406,0],[-84,-405,0],[-85,-407,0],[-84,-405,0],[-83,-408,0],[-84,-408,0],[-85,-408,0],[-81,-407,0],[-82,-407,0],[-83,-410,0],[-84,-407,0],[-82,-408,0],[-84,-408,0],[-83,-405,0],[-84,-407,0],[-85,-406,0],[-83,-409,0],[-81,-407,0],[-86,-406,0],[-82,-406,0],[-85,-405,0],[-84,-406,0],[-84,-405,0],[-83,-408,0],[-83,-407,0],[-83,-407,0],[-84,-407,0],[-85,-407,0],[-86,-405,0],[-86,-407,0],[-85,-405,0],[-85,-407,0],[-82,-406,0],[-83,-408,0],[-83,-407,0],[-82,-408,0],[-82,-406,0],[-85,-406,0],[-86,-407,0]]},
{mean:[-83.092666979810431,-82.528640335151692,-404.97095432887278,-39.286744519421354],best:-0.5561,m:[[-84,-405,0],[-84,-405,0],[-84,-405,0],[-83,-404,0],[-84,-406,0],[-82,-404,0],[-82,-405,0],[-84,-405,0],[-82,-404,0],[-83,-406,0],[-83,-407,0],[-83,-406,0],[-84,-406,0],[-84,-403,0],[-84,-407,0],[-83,-407,0],[-84,-405,0],[-85,-406,0],[-84,-403,0],[-84,-407,0],[-82,-407,0],[-83,-406,0],[-83,-404,0],[-83,-405,0],[-84,-405,0],[-85,-405,0],[-82,-407,0],[-82,-406,0],[-84,-406,0],[-83,-409,0],[-84,-406,0],[-84,-408,0],[-83,-407,0],[-85,-405,0],[-83,-405,0],[-83,-405,0],[-85,-405,0],[-83,-406,0],[-85,-405,0],[-86,-406,0],[-83,-405,0],[-82,-405,0],[-81,-407,0],[-86,-407,0],[-86,-405,0],[-82,-406,0],[-82,-407,0],[-84,-408,0],[-85,-404,0],[-84,-406,0],[-83,-406,0],[-84,-407,0],[-82,-403,0],[-83,-407,0],[-84,-407,0],[-83,-407,0],[-84,-406,0],[-84,-406,0],[-84,-406,0],[-83,-406,0],[-83,-406,0],[-83,-405,0],[-81,-407,0],[-85,-404,0],[-84,-407,0],[-84,-404,0],[-85,-405,0],[-85,-407,0],[-82,-406,0],[-83,-408,0],[-84,-407,0],[-85,-405,0],[-85,-404,0],[-81,-404,0],[-84,-405,0],[-85,-406,0],[-85,-404,0],[-83,-406,0],[-84,-405,0],[-82,-406,0],[-82,-406,0],[-85,-404,0],[-83,-407,0],[-85,-407,0],[-85,-406,0],[-83,-403,0],[-83,-406,0],[-82,-406,0],[-83,-406,0],[-83,-403,0],[-83,-405,0],[-84,-407,0],[-82,-407,0],[-83,-404,0],[-85,-404,0],[-84,-407,0],[-85,-408,0],[-84,-404,0],[-84,-407,0],[-83,-408,0]]},
{mean:[-83.107914313335257,-82.368633228562842,-404.21688633362976,-39.284444432092833],best:-0.5560,m:[[-83,-402,0],[-83,-404,0],[-82,-404,0],[-82,-404,0],[-82,-404,0],[-83,-403,0],[-83,-405,0],[-84,-405,0],[-84,-406,0],[-84,-404,0],[-82,-405,0],[-82,-405,0],[-83,-405,0],[-84,-405,0],[-84,-406,0],[-83,-404,0],[-84,-405,0],[-82,-404,0],[-84,-405,0],[-84,-407,0],[-83,-403,0],[-84,-404,0],[-83,-405,0],[-82,-405,0],[-83,-405,0],[-83,-407,0],[-83,-406,0],[-83,-404,0],[-83,-408,0],[-82,-404,0],[-83,-402,0],[-82,-406,0],[-83,-403,0],[-84,-405,0],[-83,-406,0],[-83,-406,0],[-82,-402,0],[-83,-405,0],[-84,-406,0],[-81,-405,0],[-84,-405,0],[-81,-404,0],[-84,-406,0],[-84,-404,0],[-85,-405,0],[-85,-407,0],[-83,-404,0],[-84,-407,0],[-81,-405,0],[-84,-402,0],[-83,-407,0],[-84,-404,0],[-85,-403,0],[-82,-406,0],[-83,-405,0],[-84,-405,0],[-85,-404,0],[-82,-404,0],[-83,-404,0],[-82,-406,0],[-82,-404,0],[-81,-405,0],[-83,-406,0],[-82,-407,0],[-84,-406,0],[-86,-406,0],[-82,-404,0],[-82,-405,0],[-85,-406,0],[-84,-404,0],[-86,-405,0],[-80,-406,0],[-83,-406,0],[-81,-404,0],[-81,-405,0],[-80,-404,0],[-81,-407,0],[-84,-406,0],[-82,-405,0],[-81,-406,0],[-84,-406,0],[-83,-405,0],[-84,-405,0],[-84,-406,0],[-80,-405,0],[-81,-405,0],[-80,-405,0],[-84,-406,0],[-82,-406,0],[-80,-406,0],[-82,-405,0],[-84,-405,0],[-84,-404,0],[-84,-405,0],[-83,-404,0],[-83,-405,0],[-85,-404,0],[-84,-404,0],[-83,-404,0],[-83,-403,0]]},
{mean:[-83.086407269227308,-82.358536635531664,-403.13539739655602,-39.16952608780057],best:-0.5560,m:[[-83,-402,0],[-83,-403,0],[-83,-403,0],[-83,-403,0],[-82,-403,0],[-83,-404,0],[-82,-404,0],[-83,-403,0],[-83,-404,0],[-84,-403,0],[-83,-405,0],[-84,-403,0],[-83,-404,0],[-82,-404,0],[-82,-402,0],[-83,-406,0],[-83,-405,0],[-83,-405,0],[-83,-403,0],[-82,-402,0],[-84,-403,0],[-84,-404,0],[-84,-405,0],[-83,-406,0],[-83,-406,0],[-82,-403,0],[-82,-405,0],[-82,-403,0],[-84,-404,0],[-84,-404,0],[-83,-405,0],[-84,-405,0],[-83,-405,0],[-83,-407,0],[-81,-404,0],[-84,-404,0],[-82,-404,0],[-83,-403,0],[-82,-406,0],[-84,-403,0],[-84,-404,0],[-82,-406,0],[-84,-406,0],[-85,-403,0],[-85,-402,0],[-84,-407,0],[-82,-403,0],[-84,-403,0],[-82,-403,0],[-81,-404,0],[-82,-404,0],[-84,-405,0],[-83,-406,0],[-83,-406,0],[-84,-402,0],[-84,-406,0],[-82,-402,0],[-83,-405,0],[-83,-407,0],[-85,-402,0],[-82,-405,0],[-81,-403,0],[-81,-405,0],[-83,-406,0],[-82,-406,0],[-86,-406,0],[-84,-404,0],[-82,-407,0],[-81,-405,0],[-86,-406,0],[-83,-405,0],[-82,-405,0],[-83,-404,0],[-83,-406,0],[-82,-404,0],[-86,-405,0],[-83,-404,0],[-82,-403,0],[-84,-404,0],[-82,-406,0],[-83,-405,0],[-82,-405,0],[-82,-403,0],[-84,-405,0],[-83,-404,0],[-85,-404,0],[-82,-406,0],[-84,-407,0],[-84,-404,0],[-82,-405,0],[-82,-405,0],[-84,-404,0],[-82,-405,0],[-84,-405,0],[-82,-405,0],[-83,-404,0],[-85,-405,0],[-83,-406,0],[-84,-404,0],[-82,-405,0]]},
{mean:[-82.885681938011459,-82.32270017904888,-402.00766044730017,-39.164313282122663],best:-0.5560,m:[[-83,-401,0],[-83,-402,0],[-82,-400,0],[-83,-401,0],[-83,-403,0],[-83,-403,0],[-83,-402,0],[-83,-403,0],[-84,-402,0],[-83,-403,0],[-82,-404,0],[-84,-402,0],[-84,-402,0],[-82,-403,0],[-83,-402,0],[-83,-403,0],[-83,-404,0],[-83,-403,0],[-83,-403,0],[-84,-403,0],[-84,-402,0],[-84,-404,0],[-84,-404,0],[-82,-403,0],[-84,-401,0],[-84,-403,0],[-82,-404,0],[-83,-405,0],[-83,-404,0],[-82,-403,0],[-85,-402,0],[-82,-404,0],[-83,-403,0],[-84,-403,0],[-82,-404,0],[-82,-401,0],[-83,-403,0],[-81,-403,0],[-83,-403,0],[-85,-403,0],[-82,-404,0],[-82,-403,0],[-82,-405,0],[-84,-404,0],[-84,-402,0],[-82,-401,0],[-84,-403,0],[-84,-402,0],[-83,-404,0],[-84,-403,0],[-85,-404,0],[-84,-405,0],[-83,-403,0],[-83,-405,0],[-84,-403,0],[-84,-401,0],[-82,-404,0],[-82,-404,0],[-84,-402,0],[-83,-402,0],[-82,-404,0],[-84,-403,0],[-84,-404,0],[-83,-404,0],[-82,-400,0],[-82,-402,0],[-82,-403,0],[-85,-403,0],[-83,-403,0],[-83,-403,0],[-83,-402,0],[-85,-402,0],[-84,-402,0],[-84,-404,0],[-83,-403,0],[-84,-403,0],[-82,-402,0],[-83,-404,0],[-83,-404,0],[-85,-403,0],[-82,-401,0],[-83,-404,0],[-85,-406,0],[-85,-401,0],[-84,-404,0],[-83,-402,0],[-83,-405,0],[-83,-404,0],[-84,-405,0],[-82,-403,0],[-83,-403,0],[-82,-404,0],[-84,-403,0],[-84,-402,0],[-81,-402,0],[-84,-403,0],[-82,-403,0],[-82,-403,0],[-83,-405,0],[-84,-404,0]]},
{mean:[-82.50942792887065,-81.820377542700527,-400.82538852975716,-38.94334347511608],best:-0.5560,m:[[-83,-400,0],[-83,-400,0],[-83,-401,0],[-82,-401,0],[-81,-401,0],[-82,-399,0],[-83,-402,0],[-83,-402,0],[-82,-401,0],[-83,-402,0],[-82,-401,0],[-83,-400,0],[-82,-400,0],[-83,-402,0],[-83,-401,0],[-82,-402,0],[-84,-400,0],[-83,-402,0],[-82,-400,0],[-82,-401,0],[-82,-402,0],[-84,-402,0],[-83,-403,0],[-82,-403,0],[-84,-402,0],[-83,-401,0],[-83,-399,0],[-84,-402,0],[-83,-402,0],[-83,-402,0],[-83,-403,0],[-83,-404,0],[-82,-403,0],[-82,-404,0],[-82,-402,0],[-82,-404,0],[-84,-403,0],[-84,-403,0],[-82,-404,0],[-83,-402,0],[-83,-402,0],[-82,-403,0],[-81,-398,0],[-84,-401,0],[-84,-402,0],[-84,-403,0],[-83,-402,0],[-83,-401,0],[-82,-400,0],[-84,-404,0],[-83,-403,0],[-82,-404,0],[-83,-404,0],[-82,-404,0],[-82,-403,0],[-84,-403,0],[-83,-400,0],[-83,-400,0],[-83,-401,0],[-82,-401,0],[-85,-400,0],[-83,-402,0],[-83,-402,0],[-85,-401,0],[-84,-401,0],[-84,-401,0],[-84,-401,0],[-82,-402,0],[-83,-402,0],[-82,-401,0],[-83,-402,0],[-84,-400,0],[-83,-404,0],[-83,-403,0],[-82,-402,0],[-81,-401,0],[-82,-402,0],[-83,-404,0],[-83,-402,0],[-84,-404,0],[-82,-401,0],[-83,-407,0],[-82,-402,0],[-83,-401,0],[-82,-402,0],[-84,-399,0],[-83,-402,0],[-83,-400,0],[-84,-399,0],[-80,-403,0],[-82,-401,0],[-83,-404,0],[-83,-400,0],[-82,-400,0],[-83,-401,0],[-84,-402,0],[-83,-404,0],[-83,-402,0],[-84,-402,0],[-81,-401,0]]},
{mean:[-82.208216202960244,-81.519539051713366,-399.9346859449451,-38.667719547764335],best:-0.5560,m:[[-83,-398,0],[-82,-401,0],[-82,-399,0],[-82,-400,0],[-81,-400,0],[-83,-401,0],[-82,-398,0],[-82,-400,0],[-83,-402,0],[-82,-401,0],[-83,-402,0],[-81,-398,0],[-82,-402,0],[-83,-401,0],[-82,-401,0],[-82,-402,0],[-82,-400,0],[-81,-401,0],[-82,-403,0],[-83,-400,0],[-82,-400,0],[-84,-400,0],[-81,-401,0],[-82,-401,0],[-81,-402,0],[-83,-397,0],[-82,-403,0],[-81,-399,0],[-81,-402,0],[-83,-403,0],[-83,-402,0],[-82,-402,0],[-83,-402,0],[-82,-403,0],[-83,-401,0],[-83,-400,0],[-83,-399,0],[-82,-401,0],[-81,-400,0],[-83,-403,0],[-81,-400,0],[-82,-401,0],[-84,-400,0],[-83,-401,0],[-81,-401,0],[-83,-402,0],[-83,-400,0],[-81,-401,0],[-84,-401,0],[-82,-402,0],[-83,-401,0],[-84,-399,0],[-82,-398,0],[-83,-403,0],[-82,-398,0],[-83,-401,0],[-83,-399,0],[-81,-400,0],[-84,-400,0],[-82,-400,0],[-84,-400,0],[-82,-401,0],[-83,-398,0],[-81,-398,0],[-84,-405,0],[-83,-400,0],[-82,-402,0],[-81,-401,0],[-84,-402,0],[-85,-402,0],[-83,-400,0],[-81,-403,0],[-81,-403,0],[-84,-401,0],[-84,-400,0],[-83,-401,0],[-81,-399,0],[-83,-403,0],[-82,-401,0],[-84,-402,0],[-84,-402,0],[-83,-400,0],[-82,-402,0],[-84,-403,0],[-81,-401,0],[-83,-401,0],[-83,-403,0],[-80,-401,0],[-84,-402,0],[-82,-401,0],[-84,-403,0],[-83,-401,0],[-82,-404,0],[-80,-401,0],[-82,-402,0],[-83,-403,0],[-82,-401,0],[-83,-401,0],[-85,-402,0],[-84,-402,0]]},
{mean:[-81.823917846616865,-81.282590375147095,-398.47889946769953,-38.584500262787039],best:-0.5559,m:[[-82,-397,0],[-81,-398,0],[-82,-398,0],[-82,-399,0],[-83,-398,0],[-82,-399,0],[-81,-399,0],[-82,-400,0],[-81,-399,0],[-81,-399,0],[-81,-399,0],[-82,-400,0],[-82,-397,0],[-83,-400,0],[-82,-400,0],[-82,-400,0],[-83,-399,0],[-82,-400,0],[-82,-402,0],[-83,-402,0],[-82,-399,0],[-82,-401,0],[-82,-398,0],[-83,-399,0],[-82,-399,0],[-83,-400,0],[-83,-402,0],[-83,-397,0],[-83,-398,0],[-83,-400,0],[-81,-399,0],[-81,-399,0],[-84,-401,0],[-82,-401,0],[-82,-400,0],[-80,-400,0],[-83,-401,0],[-83,-400,0],[-83,-398,0],[-83,-404,0],[-83,-402,0],[-82,-400,0],[-83,-401,0],[-83,-403,0],[-82,-400,0],[-80,-400,0],[-82,-403,0],[-83,-399,0],[-81,-401,0],[-82,-402,0],[-83,-400,0],[-81,-400,0],[-81,-403,0],[-82,-399,0],[-83,-400,0],[-82,-401,0],[-82,-400,0],[-82,-402,0],[-84,-402,0],[-82,-401,0],[-84,-398,0],[-84,-401,0],[-84,-402,0],[-82,-403,0],[-81,-399,0],[-83,-398,0],[-80,-402,0],[-83,-400,0],[-82,-401,0],[-83,-399,0],[-82,-405,0],[-81,-398,0],[-81,-400,0],[-82,-399,0],[-81,-401,0],[-82,-401,0],[-82,-401,0],[-83,-400,0],[-82,-404,0],[-82,-402,0],[-82,-399,0],[-83,-400,0],[-81,-398,0],[-81,-400,0],[-83,-400,0],[-83,-400,0],[-82,-403,0],[-83,-403,0],[-82,-400,0],[-84,-399,0],[-83,-401,0],[-82,-402,0],[-82,-398,0],[-82,-401,0],[-82,-398,0],[-82,-398,0],[-82,-400,0],[-82,-400,0],[-82,-400,0],[-83,-400,0]]},
  ];
  var TR_LQR = [-39.233614025852155,-38.794191322960508,-201.90432158722723,-18.966466289865444], TR_TILT = [0.022932147458344428,-0.23261943296627741,-542.03894221096311,-13.961853672538993], TR_DELAY = [-39.787161952704544,-66.714929112735817,-128.24489410814988,-29.94345343002454];
  var TR_STARTS = [{ x: 0, speed: 0, tilt: 5 * BL_D, rate: 0 }, { x: 0, speed: 0, tilt: -3 * BL_D, rate: 0 }, { x: 0.2, speed: 0, tilt: 0, rate: 0 }, { x: 0, speed: 0.3, tilt: 0, rate: 0 }];
  var TR_START_NAMES = ["leaning 5° forwards", "leaning 3° back", "0.2 m from home", "rolling at 0.3 m/s"];
  var TR_WHO = ["this generation's mean", "LQR", "rewarded for the tilt alone", "searched with delays 0 to 30 ms"];
  // One episode, as episode() in trial.hpp, with a sample every 10 ms for the replay.
  function trRun(K, start, lag, seconds) {
    var key = [K.join(","), start, lag, seconds].join("|"); if (!trRun.c) trRun.c = {}; if (trRun.c[key]) return trRun.c[key];
    var s = Object.assign({}, TR_STARTS[start]), waiting = [], F = 0, R = 0, out = [], fell = -1, steps = Math.round(seconds * 1000);
    for (var i = 0; i <= lag; i++) waiting.push(0);
    for (var k = 0; k < steps; k++) {
      if (k % 10 === 0) {
        waiting.push(Math.min(BL.most, Math.max(-BL.most, -(K[0] * s.x + K[1] * s.speed + K[2] * s.tilt + K[3] * s.rate))));
        waiting.shift(); F = waiting[0];
        out.push({ t: k * 0.001, x: s.x, tilt: s.tilt, F: F, R: R });
      }
      s = blStep(s, F, 0, 0.001);
      if (Math.abs(s.tilt) > Math.PI / 2) { fell = (k + 1) * 0.001; R -= 100 + 10 * (seconds - fell); break; }
      R -= (s.tilt * s.tilt / 0.0025 + s.x * s.x / 0.04 + F * F / 100) * 0.001;
    }
    var n = steps / 10, last = out[out.length - 1];
    while (out.length <= n) out.push({ t: out.length * 0.01, x: last.x, tilt: last.tilt > 0 ? Math.PI / 2 : -Math.PI / 2, F: 0, R: R, down: true });
    if (fell < 0) out[n] = { t: seconds, x: s.x, tilt: s.tilt, F: F, R: R };
    return (trRun.c[key] = { R: out, fell: fell, reward: R, end: s });
  }
  function trGains(s) { return s.who === 0 ? TR_GENS[s.gen - 1].mean : s.who === 1 ? TR_LQR : s.who === 2 ? TR_TILT : TR_DELAY; }
  function trState(s) {
    var secs = s.long ? 60 : 10, run = trRun(trGains(s), s.start, Math.round(s.delay / 10), secs), n = secs * 100, k = Math.min(n, Math.round(s.t * n));
    return { run: run, k: k, r: run.R[k], secs: secs };
  }

  S.trial = {
    title: "Searching for gains by trying them",
    animate: true,
    aspect: 0.5,
    duration: function () { return 10000; },
    camera3d: { position: [0.3, -1.6, 0.75], target: [0, 0, 0.2] },
    zoom: [0.5, 6],
    controls: [
      { key: "gen", label: "generation of the search", min: 1, max: 40, step: 1, value: 1 },
      { key: "who", label: "gains (0 the generation's mean, 1 LQR, 2 tilt-only reward, 3 searched with delays)", min: 0, max: 3, step: 1, value: 0 },
      { key: "start", label: "start (0 leaning 5°, 1 leaning −3°, 2 0.2 m away, 3 rolling)", min: 0, max: 3, step: 1, value: 0 },
      { key: "delay", label: "delay before the force arrives", min: 0, max: 40, step: 10, value: 0, unit: "ms" },
      { key: "long", label: "length (0 10 s, 1 60 s, played 6 times faster)", min: 0, max: 1, step: 1, value: 0 }
    ],
    readout: function (s) {
      var A = trState(s), r = A.r, run = A.run, K = trGains(s);
      var txt = (s.who === 0 ? "generation " + s.gen + "'s mean" : TR_WHO[s.who]) + ", " + TR_START_NAMES[s.start] + (s.delay ? ", force " + s.delay + " ms late" : "") +
        ": t = " + r.t.toFixed(2) + " s &nbsp; tilt <b>" + blFix(r.tilt / BL_D, 2) + "°</b> &nbsp; x " + blFix(r.x, 3) + " m &nbsp; full reward " + blFix(r.R, 3);
      if (run.fell >= 0 && r.t >= run.fell) txt += " &nbsp; <span class=\"over\">on the floor after " + run.fell.toFixed(2) + " s</span>";
      return txt + " &nbsp; K = " + K.map(function (k) { return k.toFixed(1); }).join(", ");
    },
    draw2d: function (ctx, w, h, s, th) {
      var A = trState(s), r = A.r, mono = "ui-monospace, Menlo, monospace", lw = w * 0.4, red = "#c2412d";
      // the robot from the side, as in 15.1; the view follows it
      var u = Math.min((lw - 20) / 1.1, (h - 40) / 0.62), cx = lw / 2, fy = h - 28;
      function X(x) { return cx + (x - r.x) * u; }
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, lw, h); ctx.clip();
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(lw, fy); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.font = "11px " + mono; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.lineWidth = 1;
      for (var m = Math.floor((r.x - 1) * 10); m <= Math.ceil((r.x + 1) * 10); m++) {
        var gx = X(m / 10); ctx.beginPath(); ctx.moveTo(gx, fy); ctx.lineTo(gx, fy + (m % 10 === 0 ? 9 : 4)); ctx.stroke();
        if (m % 10 === 0) ctx.fillText((m / 10) + " m", gx, fy + 11);
      }
      ctx.strokeStyle = th.accent; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(0), fy - 0.55 * u); ctx.lineTo(X(0), fy); ctx.stroke(); ctx.setLineDash([]);
      var ax = X(r.x), ay = fy - 0.05 * u, top = [ax + 0.4 * Math.sin(r.tilt) * u, ay - 0.4 * Math.cos(r.tilt) * u];
      ctx.strokeStyle = th.ink; ctx.lineWidth = 0.06 * u; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(top[0], top[1]); ctx.stroke(); ctx.lineCap = "butt";
      ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(ax + 0.2 * Math.sin(r.tilt) * u, ay - 0.2 * Math.cos(r.tilt) * u, 0.018 * u, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = th.dark ? "#4d535c" : "#2b3037"; ctx.beginPath(); ctx.arc(ax, ay, 0.05 * u, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = th.dark ? "#aeb4bc" : "#b9bec5"; ctx.lineWidth = 2; var wa = r.x / 0.05;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + Math.cos(wa) * 0.045 * u, ay + Math.sin(wa) * 0.045 * u); ctx.stroke();
      if (Math.abs(r.F) * 6 >= 1) {
        var len = r.F * 6, d = len > 0 ? 1 : -1; ctx.strokeStyle = th.accent; ctx.fillStyle = th.accent; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + len, ay); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ax + len + d * 8, ay); ctx.lineTo(ax + len - d * 2, ay - 6); ctx.lineTo(ax + len - d * 2, ay + 6); ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("from the side; dashed: where it started", 10, 8);
      ctx.fillText("green arrow: the motors' force", 10, 22);
      // the generation: each member's tilt gain across, position gain up
      var px = lw + 56, pw = w - px - 16, ph = (h - 70) * 0.6, py = 12, lim = 700;
      function PX(k2) { return px + (Math.max(-lim, Math.min(lim, k2)) + lim) / (2 * lim) * pw; }
      function PY(k0) { return py + ph / 2 - Math.max(-lim, Math.min(lim, k0)) / lim * ph / 2; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(px, py, pw, ph);
      ctx.beginPath(); ctx.moveTo(PX(0), py); ctx.lineTo(PX(0), py + ph); ctx.moveTo(px, PY(0)); ctx.lineTo(px + pw, PY(0)); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.textAlign = "center"; ctx.textBaseline = "top";
      [-600, -300, 0, 300, 600].forEach(function (v) { ctx.fillText(v, PX(v), py + ph + 3); });
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      [-600, 0, 600].forEach(function (v) { ctx.fillText(v, px - 4, PY(v)); });
      var G = TR_GENS[s.gen - 1];
      G.m.forEach(function (q, i) {
        ctx.fillStyle = q[2] ? red : th.accent; ctx.globalAlpha = q[2] ? 0.55 : 0.9;
        ctx.beginPath(); ctx.arc(PX(q[1]), PY(q[0]), i < 10 ? 4 : 2.6, 0, 2 * Math.PI); ctx.fill();
        if (i < 10) { ctx.globalAlpha = 1; ctx.strokeStyle = th.ink; ctx.lineWidth = 1; ctx.stroke(); }
      });
      ctx.globalAlpha = 1;
      function cross(k0, k2, col, size) { ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(PX(k2) - size, PY(k0) - size); ctx.lineTo(PX(k2) + size, PY(k0) + size); ctx.moveTo(PX(k2) - size, PY(k0) + size); ctx.lineTo(PX(k2) + size, PY(k0) - size); ctx.stroke(); }
      cross(G.mean[0], G.mean[2], th.ink, 6);
      ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(PX(TR_LQR[2]), PY(TR_LQR[0]), 7, 0, 2 * Math.PI); ctx.stroke();
      ctx.fillStyle = th.dim; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("generation " + s.gen + ": tilt gain across, position gain up", px + 4, py + 3);
      ctx.fillText("green stayed up, red fell; ringed: the 10 kept", px + 4, py + 17);
      ctx.fillText("x: their mean; circle: LQR", px + 4, py + 31);
      var up = G.m.filter(function (q) { return !q[2]; }).length;
      ctx.textAlign = "right"; ctx.fillText(up + " of 100 never fell", px + pw - 4, py + 3);
      // the best member's score, generation by generation
      var gy = py + ph + 26, gh = h - gy - 22, lo = -1.6, hi = -0.5;
      function GX(g) { return px + (g - 1) / 39 * pw; } function GY(v) { return gy + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * gh; }
      ctx.strokeStyle = th.line; ctx.lineWidth = 1; ctx.strokeRect(px, gy, pw, gh);
      ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(px, GY(-0.5512)); ctx.lineTo(px + pw, GY(-0.5512)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = th.accent; ctx.lineWidth = 2; ctx.beginPath();
      TR_GENS.forEach(function (g, i) { if (i) ctx.lineTo(GX(i + 1), GY(g.best)); else ctx.moveTo(GX(1), GY(g.best)); }); ctx.stroke();
      ctx.fillStyle = th.ink; ctx.beginPath(); ctx.arc(GX(s.gen), GY(G.best), 4, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = th.dim; ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText("-0.5", px - 4, GY(-0.5)); ctx.fillText("-1.6", px - 4, GY(-1.6));
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.textBaseline = "bottom"; ctx.fillText("best member's score, generations 1 to 40; dashed: LQR, -0.5512", px + 4, gy + gh - 3); ctx.textBaseline = "top";
      ctx.fillText("generation " + s.gen + ": " + G.best.toFixed(4), px + 4, gy + gh + 4);
    },
    setup3d: function (T, scene, th) {   // as 15.1: the strips slide under the robot
      var floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
      floor.receiveShadow = true; floor.position.z = -0.006; scene.add(floor);
      var track = new T.Group(); scene.add(track);
      for (var k = 0; k < 7; k++) { var strip = makeTrack(T, th, 8, true, -3 + 9 * k); strip.position.x = -3 + 9 * k; track.add(strip); }
      var bot = makeBalancer(T, th); scene.add(bot.group); bot.arrow.visible = false;
      return { bot: bot, track: track };
    },
    update3d: function (h, s) {
      var r = trState(s).r;
      h.bot.set(r.x, r.tilt); h.bot.group.position.x = 0;
      h.track.position.x = -r.x;
    }
  };

  if (window.CFR_mountScenes) window.CFR_mountScenes();
})();
