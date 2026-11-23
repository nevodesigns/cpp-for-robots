// The visual demos used by the lessons. Each one: its sliders, a flat drawing, and its solid shapes in 3D.
// World units are metres. In 3D, x runs along the floor in the direction of travel, y across it, z up.
(function () {
  var S = window.CFR_SCENES = window.CFR_SCENES || {};

  // Lesson 1.3: distance = speed x time, on a straight track ten metres long.
  S.drive = {
    title: "A robot driving in a straight line",
    animate: true,
    aspect: 0.42,
    camera: { yaw: -1.35, pitch: 0.42, dist: 6.2, target: [5, 0, 0.2] },
    controls: [
      { key: "speed", label: "speed", min: 0.1, max: 1.5, step: 0.1, value: 0.5, unit: "m/s", digits: 1 },
      { key: "time", label: "time", min: 0, max: 12, step: 1, value: 8, unit: "s" }
    ],
    distance: function (s) { return s.speed * s.time; },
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
      // the distance covered so far
      ctx.strokeStyle = th.accent; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(pad + d * m, y); ctx.stroke();
      // the robot, seen from the side
      var x = pad + d * m, bw = Math.max(34, 0.55 * m), bh = bw * 0.45, wr = bw * 0.16;
      ctx.fillStyle = th.ink; ctx.fillRect(x - bw / 2, y - wr * 2 - bh, bw, bh);
      ctx.fillStyle = th.accent; ctx.fillRect(x - bw * 0.15, y - wr * 2 - bh - 6, bw * 0.3, 6);
      [x - bw * 0.3, x + bw * 0.3].forEach(function (cx) { ctx.fillStyle = th.dim; ctx.beginPath(); ctx.arc(cx, y - wr, wr, 0, 7); ctx.fill(); });
      ctx.fillStyle = th.ink; ctx.fillText((+(d).toFixed(2)) + " m", x, y - wr * 2 - bh - 14);
    },
    build3d: function (s, th) {
      var p = [], d = Math.min(s.speed * s.time, 10) * s.t;
      for (var i = 0; i <= 10; i++) {
        p.push({ type: "line", a: [i, -0.6, 0], b: [i, 0.6, 0], color: th.line, width: 1 });
        if (i % 2 === 0) p.push({ type: "label", at: [i, -0.95, 0], text: i + " m", color: th.dim });
      }
      p.push({ type: "line", a: [0, -0.6, 0], b: [10, -0.6, 0], color: th.line, width: 1 });
      p.push({ type: "line", a: [0, 0.6, 0], b: [10, 0.6, 0], color: th.line, width: 1 });
      p.push({ type: "line", a: [0, 0, 0.001], b: [d, 0, 0.001], color: th.accent, width: 4 });
      var body = "#2b3038", wheel = "#565b63", top = th.accent.charAt(0) === "#" ? th.accent : "#0b7a5c";
      p.push({ type: "box", c: [d, 0, 0.19], s: [0.55, 0.4, 0.18], color: body });
      p.push({ type: "box", c: [d + 0.05, 0, 0.31], s: [0.18, 0.18, 0.06], color: top });
      [[d - 0.17, -0.24], [d + 0.17, -0.24], [d - 0.17, 0.24], [d + 0.17, 0.24]].forEach(function (w) {
        p.push({ type: "cyl", c: [w[0], w[1], 0.1], r: 0.1, len: 0.07, color: wheel });
      });
      return p;
    }
  };

  if (window.CFR_mountScenes) window.CFR_mountScenes();
})();
