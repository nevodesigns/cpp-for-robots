// The visual demos used by the lessons. Each one has sliders, a flat drawing (draw2d), and a
// three.js model (setup3d builds it once, update3d moves it to match the sliders).
// World units are metres. In 3D, x runs along the floor in the direction of travel, y across it, z up.
(function () {
  var S = window.CFR_SCENES = window.CFR_SCENES || {};

  // ---- parts shared by the demos ----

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
  function makeTrack(T, th, metres) {
    var root = new T.Group();
    var floor = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshStandardMaterial({ color: th.dark ? 0x23272c : 0xe6e3dc, roughness: 1 }));
    floor.receiveShadow = true; floor.position.set(metres / 2, 0, -0.001);
    root.add(floor);
    var px = 220, c = document.createElement("canvas"); c.width = Math.round((metres + 1) * px); c.height = Math.round(1.3 * px);
    var x = c.getContext("2d");
    x.fillStyle = th.dark ? "#2e333a" : "#f7f5ef"; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = th.dark ? "#59606a" : "#b7b2a6"; x.lineWidth = 6; x.strokeRect(3, 3, c.width - 6, c.height - 6);
    x.fillStyle = th.dark ? "#aeb4bc" : "#5f5b53"; x.font = "600 44px system-ui, sans-serif"; x.textAlign = "center";
    for (var i = 0; i <= metres; i++) {
      var cx = (i + 0.5) * px;
      x.fillRect(cx - 3, 0, 6, i % 5 === 0 ? c.height * 0.42 : c.height * 0.25);
      x.fillText(i + " m", cx, c.height * 0.9);
    }
    var tex = new T.CanvasTexture(c); tex.anisotropy = 8; tex.encoding = T.sRGBEncoding;
    var strip = new T.Mesh(new T.PlaneGeometry(metres + 1, 1.3), new T.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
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
      var trail = new T.Mesh(new T.PlaneGeometry(1, 0.06), new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }));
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
      var trail = new T.Mesh(new T.PlaneGeometry(1, 0.03), new T.MeshStandardMaterial({ color: new T.Color(th.accent), roughness: 0.6 }));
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

  if (window.CFR_mountScenes) window.CFR_mountScenes();
})();
