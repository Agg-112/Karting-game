if (typeof TRACK_DATA === "undefined" && typeof require !== "undefined") { globalThis.TRACK_DATA = require("./track-data.js"); }
// Circuit Nürburgring GP-Strecke — ligne centrale de données cartographiques réelles, unités en mètres.
var Track = {
  HALF_WIDTH: 5.8,   // demi-largeur de la piste (11,6 m de large)
  RUNOFF: 2.2,       // bande d'herbe avant les murs de pneus
  WALL_DIST: 8.0,    // distance centre -> face interne des pneus
  TIRE_RADIUS: 0.45, // demi-épaisseur d’un mur de pneus (m)
  TIRE_HEIGHT: 0.85, // hauteur des murs de pneus (m)
  SEGMENT: 2.0,      // échantillonnage de la ligne centrale (m)

  // Points de contrôle du circuit (boucle fermée)
  // Source : TUMFTM/racetrack-database, tracks/Nuerburgring.csv (ligne centrale OSM lissée), en mètres.
  // Le tableau global TRACK_DATA est chargé avant ce fichier par index.html.
  CONTROL: null,

  build: function (circuitId) {
    var selectedData=TRACK_DATA;
    if(circuitId==='coastal'||circuitId==='forest'){var n=720, phase=circuitId==='coastal'?0.3:1.1;selectedData=[];for(var z=0;z<n;z++){var t=z*2*Math.PI/n, r=(circuitId==='coastal'?128:145)+ (circuitId==='coastal'?27:35)*Math.sin(3*t+phase)+(circuitId==='coastal'?13:18)*Math.sin(5*t-phase*.7);selectedData.push([r*Math.cos(t),r*.73*Math.sin(t)]);}}
    // Données cartographiques déjà lissées (échantillonnage source ~5 m). Sens horaire conservé.
    var pts = selectedData.map(function (p) { return { x: p[0], y: p[1] }; });
    var N = pts.length, cum = [0];
    for (var k = 1; k <= N; k++) {
      var aa = pts[k - 1], bb = pts[k % N];
      cum.push(cum[k - 1] + Math.hypot(bb.x - aa.x, bb.y - aa.y));
    }
    var total = cum[N];
    var SEG = total / N;

    // 4. Cap, abscisse curviligne et courbure en chaque point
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
      for (var o = -24; o <= 24; o++) {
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
      clockwise: true,
      source: circuitId==='coastal'?'Circuit original Côte d’Azur':(circuitId==='forest'?'Circuit original Forêt':'TUMFTM/racetrack-database — Nuerburgring.csv'),
      id:circuitId||'nurburgring', name:circuitId==='coastal'?'Côte d’Azur':(circuitId==='forest'?'Forêt':'Nürburgring GP'),
      pointAt: pointAt,
      nearest: nearest
    };
  }
};

if (typeof module !== 'undefined' && module.exports) { module.exports = Track; }
