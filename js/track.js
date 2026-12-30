// Circuit du Val Clair — tracé fermé défini par points de contrôle.
// Lissage par découpe d'angles de Chaikin (pas de dépassement de trajectoire),
// puis rééchantillonnage à pas constant. Unités : mètres, piste à plat.
var Track = {
  HALF_WIDTH: 4.0,   // demi-largeur de la piste (8 m de large)
  RUNOFF: 2.0,       // bande d'herbe avant les murs de pneus
  WALL_DIST: 6.0,    // distance centre -> face interne des pneus
  TIRE_RADIUS: 0.45, // demi-épaisseur d’un mur de pneus (m)
  TIRE_HEIGHT: 0.85, // hauteur des murs de pneus (m)
  SEGMENT: 2.0,      // échantillonnage de la ligne centrale (m)

  // Points de contrôle du circuit (boucle fermée)
  CONTROL: [
    [0, 0], [80, 0], [160, 0],          // ligne droite principale
    [205, 12], [225, 45], [222, 85],    // T1 : enchaînement rapide
    [200, 115], [160, 128],             // T2 : balayage
    [120, 122], [95, 100], [65, 95],    // esses
    [40, 110], [5, 115],                // approche du complexe gauche
    [-25, 108], [-45, 88], [-55, 60],   // balayage gauche
    [-30, 40],                          // épingle serrée (droite)
    [-55, 15], [-35, -5]                // dernier virage avant la ligne droite
  ],

  build: function () {
    var SEG = this.SEGMENT;

    // 1. Lissage de Chaikin sur le polygone fermé (3 passes)
    var poly = this.CONTROL.map(function (p) { return { x: p[0], y: p[1] }; });
    for (var pass = 0; pass < 3; pass++) {
      var next = [];
      for (var i = 0; i < poly.length; i++) {
        var a = poly[i], b = poly[(i + 1) % poly.length];
        next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
        next.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
      }
      poly = next;
    }

    // 2. Rééchantillonnage à pas constant le long du polygone lissé
    var cum = [0];
    for (var k = 1; k <= poly.length; k++) {
      var a2 = poly[k - 1], b2 = poly[k % poly.length];
      cum.push(cum[k - 1] + Math.hypot(b2.x - a2.x, b2.y - a2.y));
    }
    var total = cum[poly.length];
    var count = Math.round(total / SEG);
    var pts = [];
    var cursor = 0;
    for (var m = 0; m < count; m++) {
      var target = m * total / count;
      while (cursor < poly.length - 1 && cum[cursor + 1] < target) cursor++;
      var c1 = poly[cursor], c2 = poly[(cursor + 1) % poly.length];
      var segLen = cum[cursor + 1] - cum[cursor];
      var f = segLen > 1e-9 ? (target - cum[cursor]) / segLen : 0;
      pts.push({ x: c1.x + (c2.x - c1.x) * f, y: c1.y + (c2.y - c1.y) * f });
    }

    // 3. Rotation du tableau : s = 0 sur la ligne droite principale (près de x=40, y=0)
    var bestI = 0, bestD = Infinity;
    for (var r0 = 0; r0 < pts.length; r0++) {
      var d = Math.hypot(pts[r0].x - 40, pts[r0].y);
      if (d < bestD) { bestD = d; bestI = r0; }
    }
    pts = pts.slice(bestI).concat(pts.slice(0, bestI));

    // 4. Cap, abscisse curviligne et courbure en chaque point
    var N = pts.length;
    var ds = total / N;
    for (var q = 0; q < N; q++) {
      var prev = pts[(q - 1 + N) % N], nextP = pts[(q + 1) % N];
      pts[q].heading = Math.atan2(nextP.y - prev.y, nextP.x - prev.x);
      pts[q].dx = nextP.x - pts[q].x;
      pts[q].dy = nextP.y - pts[q].y;
      pts[q].len2 = pts[q].dx * pts[q].dx + pts[q].dy * pts[q].dy;
      pts[q].s = q * ds;
    }
    for (var r = 0; r < N; r++) {
      var h0 = pts[(r - 1 + N) % N].heading, h1 = pts[(r + 1) % N].heading;
      var dh = h1 - h0;
      while (dh > Math.PI) dh -= 2 * Math.PI;
      while (dh < -Math.PI) dh += 2 * Math.PI;
      pts[r].curvature = dh / (2 * ds);
    }

    var length = total;

    function pointAt(s, out) {
      var wrapped = s % length;
      if (wrapped < 0) wrapped += length;
      var f = wrapped / length * N;
      var i = Math.floor(f) % N;
      var t = f - Math.floor(f);
      var p1 = pts[i], p2 = pts[(i + 1) % N];
      var dh = p2.heading - p1.heading;
      while (dh > Math.PI) dh -= 2 * Math.PI;
      while (dh < -Math.PI) dh += 2 * Math.PI;
      var result = out || {};
      result.x = p1.x + (p2.x - p1.x) * t;
      result.y = p1.y + (p2.y - p1.y) * t;
      result.heading = p1.heading + dh * t;
      return result;
    }

    // Projection sur la ligne centrale ; recherche locale autour de hint (index).
    function nearest(x, y, hint) {
      var bestDist2 = Infinity, bestIndex = 0, bestT = 0, bestX = 0, bestY = 0;
      for (var o = -40; o <= 40; o++) {
        var i = ((hint + o) % N + N) % N;
        var a = pts[i];
        var t = a.len2 > 1e-9 ? ((x - a.x) * a.dx + (y - a.y) * a.dy) / a.len2 : 0;
        t = Math.max(0, Math.min(1, t));
        var px = a.x + a.dx * t, py = a.y + a.dy * t;
        var d2 = (x - px) * (x - px) + (y - py) * (y - py);
        if (d2 < bestDist2) {
          bestDist2 = d2;
          bestIndex = i;
          bestT = t;
          bestX = px;
          bestY = py;
        }
      }
      var s = (bestIndex + bestT) * length / N;
      var p = pointAt(s);
      var lx = -Math.sin(p.heading), ly = Math.cos(p.heading); // vecteur gauche
      var lateral = (x - bestX) * lx + (y - bestY) * ly;
      return { index: bestIndex, s: s, lateral: lateral, heading: p.heading };
    }

    return {
      length: length,
      count: N,
      pts: pts,
      halfWidth: this.HALF_WIDTH,
      runoff: this.RUNOFF,
      wallDist: this.WALL_DIST,
      tireRadius: this.TIRE_RADIUS,
      tireHeight: this.TIRE_HEIGHT,
      segment: SEG,
      pointAt: pointAt,
      nearest: nearest
    };
  }
};

if (typeof module !== 'undefined' && module.exports) { module.exports = Track; }
