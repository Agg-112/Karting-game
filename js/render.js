// Rendu perspective (caméra derrière le kart) : ciel, herbe, piste, murs de pneus, kart, HUD.
// Projection exacte au sol (piste à plat) : pas de décor, juste la route et son environnement.
var Render = (function () {
  'use strict';

  var canvas, ctx, W, H, focal, horizon, skyGrad;
  var CAM = { dist: 4.4, height: 2.1, follow: 3.5 };
  var DRAW_DIST = 320, BEHIND = 80, NEAR = 0.6;
  var cam = { x: 0, y: 0, heading: 0, s: 0, init: false, cos: 1, sin: 0 };

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
  }

  function resize() {
    var dpr = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    focal = H * 0.85;
    horizon = H * 0.40;
    skyGrad = ctx.createLinearGradient(0, 0, 0, horizon + 40);
    skyGrad.addColorStop(0, '#2f7fd0');
    skyGrad.addColorStop(0.75, '#87c3ee');
    skyGrad.addColorStop(1, '#d8eefb');
  }

  function angleDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  // Projection d'un point monde (wx, wy) à la hauteur h (m) dans la caméra.
  function project(wx, wy, h) {
    var dx = wx - cam.x, dy = wy - cam.y;
    var z = dx * cam.cos + dy * cam.sin;
    if (z < NEAR) return null;
    var rx = dx * cam.sin - dy * cam.cos;
    return {
      x: W / 2 + focal * rx / z,
      y: horizon + focal * (CAM.height - h) / z,
      z: z
    };
  }

  function setScreen(p) {
    if (p.z >= NEAR) {
      p.sx = W / 2 + focal * p.x / p.z;
      p.sy = horizon + focal * p.y / p.z;
    }
    return p;
  }

  function updateCameraPoint(p, wx, wy, h) {
    var dx = wx - cam.x, dy = wy - cam.y;
    p.z = dx * cam.cos + dy * cam.sin;
    p.x = dx * cam.sin - dy * cam.cos;
    p.y = CAM.height - h;
    return setScreen(p);
  }

  function cameraPoint(wx, wy, h) {
    return updateCameraPoint({ x: 0, y: 0, z: 0, sx: 0, sy: 0 }, wx, wy, h);
  }

  function clipNear(points) {
    var out = [];
    for (var i = 0; i < points.length; i++) {
      var current = points[i];
      var previous = points[(i + points.length - 1) % points.length];
      var currentInside = current.z >= NEAR;
      var previousInside = previous.z >= NEAR;
      if (currentInside !== previousInside) {
        var t = (NEAR - previous.z) / (current.z - previous.z);
        out.push(setScreen({
          x: previous.x + (current.x - previous.x) * t,
          y: previous.y + (current.y - previous.y) * t,
          z: NEAR, sx: 0, sy: 0
        }));
      }
      if (currentInside) out.push(current);
    }
    return out;
  }

  function fillPolygon(points, fill) {
    if (points.length < 3) return;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(points[0].sx, points[0].sy);
    for (var i = 1; i < points.length; i++) ctx.lineTo(points[i].sx, points[i].sy);
    ctx.closePath();
    ctx.fill();
  }

  function quad(a, b, c, d, fill) {
    if (a.z >= NEAR && b.z >= NEAR && c.z >= NEAR && d.z >= NEAR) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.lineTo(c.sx, c.sy);
      ctx.lineTo(d.sx, d.sy);
      ctx.closePath();
      ctx.fill();
      return;
    }
    if (a.z < NEAR && b.z < NEAR && c.z < NEAR && d.z < NEAR) return;
    fillPolygon(clipNear([a, b, c, d]), fill);
  }

  var offsets = [], offsetsWidth = -1, offsetsWall = -1;

  function getOffsets(track) {
    if (offsetsWidth !== track.halfWidth || offsetsWall !== track.wallDist) {
      var hw = track.halfWidth;
      var outer = Math.max(40, track.wallDist + 34);
      offsets = [outer, hw, hw - 0.25, -hw + 0.25, -hw, -outer];
      offsetsWidth = track.halfWidth;
      offsetsWall = track.wallDist;
    }
    return offsets;
  }

  function segmentVisible(A, B) {
    for (var i = 0; i < A.pts.length; i++) {
      if (A.pts[i].z >= NEAR || B.pts[i].z >= NEAR) return true;
    }
    return false;
  }

  var sectionPool = [], sectionPoolCount = -1;

  function newCameraPoint() {
    return { x: 0, y: 0, z: 0, sx: 0, sy: 0 };
  }

  function getSectionPool(count) {
    if (sectionPoolCount !== count) {
      sectionPool = [];
      for (var k = 0; k <= count; k++) {
        var pts = [];
        for (var o = 0; o < 6; o++) pts.push(newCameraPoint());
        sectionPool.push({
          s: 0, p: { x: 0, y: 0, heading: 0 }, lx: 0, ly: 0, pts: pts,
          wlBase: newCameraPoint(), wlTop: newCameraPoint(),
          wrBase: newCameraPoint(), wrTop: newCameraPoint()
        });
      }
      sectionPoolCount = count;
    }
    return sectionPool;
  }

  function buildSections(track) {
    var count = Math.floor((DRAW_DIST + BEHIND) / track.segment);
    var sections = getSectionPool(count);
    var startS = cam.s - BEHIND;
    var sectionOffsets = getOffsets(track);
    for (var k = 0; k <= count; k++) {
      var sec = sections[k];
      var s = startS + k * track.segment;
      var p = track.pointAt(s, sec.p);
      var lx = -Math.sin(p.heading), ly = Math.cos(p.heading);
      sec.s = s;
      sec.lx = lx;
      sec.ly = ly;
      for (var o = 0; o < sectionOffsets.length; o++) {
        updateCameraPoint(sec.pts[o], p.x + lx * sectionOffsets[o], p.y + ly * sectionOffsets[o], 0);
      }
      var wall = track.wallDist;
      updateCameraPoint(sec.wlBase, p.x + lx * wall, p.y + ly * wall, 0);
      updateCameraPoint(sec.wlTop, p.x + lx * wall, p.y + ly * wall, track.tireHeight);
      updateCameraPoint(sec.wrBase, p.x - lx * wall, p.y - ly * wall, 0);
      updateCameraPoint(sec.wrTop, p.x - lx * wall, p.y - ly * wall, track.tireHeight);
    }
    return sections;
  }

  function drawStartLine(A, B, track) {
    // Damier sur la portion qui enjambe s = 0
    var bands = 8, hw = track.halfWidth;
    for (var i = 0; i < bands; i++) {
      var o1 = hw - (2 * hw) * i / bands;
      var o2 = hw - (2 * hw) * (i + 1) / bands;
      var a1 = cameraPoint(A.p.x + A.lx * o1, A.p.y + A.ly * o1, 0);
      var a2 = cameraPoint(A.p.x + A.lx * o2, A.p.y + A.ly * o2, 0);
      var b1 = cameraPoint(B.p.x + B.lx * o1, B.p.y + B.ly * o1, 0);
      var b2 = cameraPoint(B.p.x + B.lx * o2, B.p.y + B.ly * o2, 0);
      quad(a1, a2, b2, b1, i % 2 === 0 ? '#f2f2f2' : '#202024');
    }
  }

  function tireColor(index) {
    return index % 7 === 3 ? '#b03030' : (index % 7 === 5 ? '#e8e8e8' : '#26262a');
  }

  function drawTireWall(sec, side, track, index) {
    var off = side * (track.wallDist + track.tireRadius);
    var wx = sec.p.x + sec.lx * off, wy = sec.p.y + sec.ly * off;
    var base = project(wx, wy, 0);
    if (!base) return;
    var topY = horizon + focal * (CAM.height - track.tireHeight) / base.z;
    var w = focal * (2 * track.tireRadius) / base.z;
    if (w < 0.6 || w > W) return;
    ctx.fillStyle = tireColor(index);
    var x = base.x - w / 2, y = topY, h = base.y - topY;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, Math.min(w / 3, 4));
      ctx.fill();
    } else {
      ctx.fillRect(x, y, w, h);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x, base.y - Math.max(1, h * 0.12), w, Math.max(1, h * 0.12));
  }

  function drawTireWallSegment(A, B, side, index) {
    var aBase = side > 0 ? A.wlBase : A.wrBase;
    var aTop = side > 0 ? A.wlTop : A.wrTop;
    var bBase = side > 0 ? B.wlBase : B.wrBase;
    var bTop = side > 0 ? B.wlTop : B.wrTop;
    quad(aBase, bBase, bTop, aTop, tireColor(index));
  }

  function drawWorld(st, track) {
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, horizon + 2);
    ctx.fillStyle = '#3d9a4e';
    ctx.fillRect(0, horizon, W, H - horizon);

    var sections = buildSections(track);
    var L = track.length;
    for (var k = sections.length - 2; k >= 0; k--) {
      var B = sections[k + 1], A = sections[k];
      if (!segmentVisible(A, B)) continue;
      var shade = Math.floor(((A.s % L) + L) % L / 8) % 2 === 0 ? '#3d9a4e' : '#44a556';
      quad(A.pts[0], A.pts[5], B.pts[5], B.pts[0], shade);       // herbe
      quad(A.pts[1], A.pts[4], B.pts[4], B.pts[1], '#45454a');   // asphalte
      quad(A.pts[1], A.pts[2], B.pts[2], B.pts[1], '#e8e8e8');   // ligne gauche
      quad(A.pts[3], A.pts[4], B.pts[4], B.pts[3], '#e8e8e8');   // ligne droite

      var sA = ((A.s % L) + L) % L, sB = ((B.s % L) + L) % L;
      if (sA > sB) drawStartLine(A, B, track);

      drawTireWallSegment(A, B, 1, k);
      drawTireWallSegment(A, B, -1, k + 3);
      if (k % 2 === 0) {
        drawTireWall(A, 1, track, k);
        drawTireWall(A, -1, track, k + 3);
      }
    }
  }

  function drawKart(st) {
    var pos = project(st.x, st.y, 0);
    if (!pos) return;
    var scale = focal / pos.z;
    var rel = Math.max(-0.9, Math.min(0.9, angleDiff(st.heading, cam.heading)));
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(-rel);
    ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.78, 0.20, 0, 0, 2 * Math.PI);
    ctx.fill();

    ctx.fillStyle = '#1a1a1e';
    ctx.fillRect(-0.70, -0.32, 0.28, 0.32); // roue arrière gauche
    ctx.fillRect(0.42, -0.32, 0.28, 0.32);  // roue arrière droite
    ctx.fillStyle = '#2e2e32';
    ctx.fillRect(-0.42, -0.18, 0.84, 0.10); // plateau
    ctx.fillStyle = '#9a9aa0';
    ctx.fillRect(-0.74, -0.26, 1.48, 0.06); // pare-chocs arrière
    ctx.fillStyle = '#7a7a80';
    ctx.fillRect(0.10, -0.44, 0.30, 0.22);  // moteur
    ctx.fillStyle = '#55555a';
    ctx.fillRect(0.14, -0.52, 0.22, 0.10);  // culasse
    ctx.fillStyle = '#17171a';
    ctx.fillRect(-0.24, -0.74, 0.48, 0.52); // baquet
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-0.27, -0.98, 0.54, 0.36); // combinaison pilote
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.moveTo(-0.24, -0.92); ctx.lineTo(-0.16, -0.72);
    ctx.moveTo(0.24, -0.92); ctx.lineTo(0.16, -0.72);
    ctx.stroke();
    ctx.fillStyle = '#20202a';
    ctx.fillRect(-0.20, -0.76, 0.40, 0.05); // volant
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath();
    ctx.arc(0, -1.10, 0.155, 0, 2 * Math.PI); // casque
    ctx.fill();
    ctx.fillStyle = '#2f6fb2';
    ctx.beginPath();
    ctx.arc(0, -1.10, 0.155, Math.PI * 0.15, Math.PI * 0.85);
    ctx.fill();
    ctx.restore();
  }

  function formatTime(t) {
    if (!Number.isFinite(t)) return '--:--.---';
    var m = Math.floor(t / 60);
    var s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3);
  }

  function drawHUD(st, timing, opts) {
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(10,20,30,0.55)';
    ctx.fillRect(16, 16, 250, 104);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('TOUR ' + timing.lap, 28, 26);
    ctx.font = '700 30px ui-monospace, monospace';
    ctx.fillText(formatTime(timing.time), 28, 44);
    ctx.font = '500 13px ui-monospace, monospace';
    ctx.fillStyle = '#cfe3f5';
    ctx.fillText('Dernier  ' + formatTime(timing.last), 28, 82);
    ctx.fillText('Record   ' + formatTime(timing.best), 28, 100);
    if (timing.invalid) {
      ctx.fillStyle = '#ffb0a0';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText('Tour invalide', 150, 26);
    }

    var kmh = Math.round(Math.hypot(st.u, st.v) * 3.6);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 46px ui-monospace, monospace';
    ctx.fillText(String(kmh), W - 24, H - 108);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#cfe3f5';
    ctx.fillText('km/h', W - 24, H - 56);

    var barW = 190, barH = 10, bx = W - 24 - barW, by = H - 34;
    ctx.fillStyle = 'rgba(10,20,30,0.55)';
    ctx.fillRect(bx, by, barW, barH);
    var rpmFrac = Math.min(1, st.rpm / Physics.KART.maxRPM);
    ctx.fillStyle = rpmFrac > 0.92 ? '#e74c3c' : (rpmFrac > 0.75 ? '#f1c40f' : '#2ecc71');
    ctx.fillRect(bx, by, barW * rpmFrac, barH);
    ctx.textAlign = 'left';

    if (st.offTrack) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffcf5c';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText('HORS PISTE', W / 2, 26);
      ctx.textAlign = 'left';
    }

    if (opts.hintAlpha > 0) {
      ctx.globalAlpha = opts.hintAlpha;
      ctx.fillStyle = 'rgba(10,20,30,0.55)';
      ctx.fillRect(16, H - 52, 560, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = '500 14px system-ui, sans-serif';
      ctx.fillText('← → direction   Q accélérer   A freiner   Z reculer (à l’arrêt)   R réinitialiser   M son   P pause', 28, H - 42);
      ctx.globalAlpha = 1;
    }

    if (opts.paused) {
      ctx.fillStyle = 'rgba(5,15,25,0.45)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 40px system-ui, sans-serif';
      ctx.fillText('PAUSE', W / 2, H / 2 - 20);
      ctx.font = '500 16px system-ui, sans-serif';
      ctx.fillText('Appuie sur P pour repartir', W / 2, H / 2 + 30);
      ctx.textAlign = 'left';
    }
  }

  function render(st, track, timing, dtReal, opts) {
    if (!cam.init) {
      cam.heading = st.heading;
      cam.init = true;
    }
    if (!opts.paused) {
      cam.heading += angleDiff(st.heading, cam.heading) * Math.min(1, dtReal * CAM.follow);
    }
    cam.cos = Math.cos(cam.heading);
    cam.sin = Math.sin(cam.heading);
    cam.x = st.x - cam.cos * CAM.dist;
    cam.y = st.y - cam.sin * CAM.dist;
    cam.s = track.nearest(cam.x, cam.y, st.hint).s;

    drawWorld(st, track);
    drawKart(st);
    drawHUD(st, timing, opts);
  }

  return { init: init, render: render };
})();
