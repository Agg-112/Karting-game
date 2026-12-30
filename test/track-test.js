// Validation géométrique du circuit : longueur, rayon mini, dégagements entre portions.
const Track = require('../js/track.js');

const t = Track.build();
console.log('Longueur :', t.length.toFixed(1), 'm —', t.count, 'points');

let minR = Infinity, minRAt = 0;
for (let i = 0; i < t.count; i++) {
  const k = Math.abs(t.pts[i].curvature);
  if (k > 1e-6) {
    const R = 1 / k;
    if (R < minR) { minR = R; minRAt = t.pts[i].s; }
  }
}
console.log('Rayon mini :', minR.toFixed(1), 'm à s =', minRAt.toFixed(0), 'm');

// Dégagement minimal entre points non voisins (séparation > 30 m sur le tracé)
let minClear = Infinity, clearAt = null;
for (let i = 0; i < t.count; i++) {
  for (let j = i + 1; j < t.count; j++) {
    let ds = Math.abs(t.pts[i].s - t.pts[j].s);
    ds = Math.min(ds, t.length - ds);
    if (ds < 30) continue;
    const d = Math.hypot(t.pts[i].x - t.pts[j].x, t.pts[i].y - t.pts[j].y);
    if (d < minClear) { minClear = d; clearAt = [t.pts[i].s.toFixed(0), t.pts[j].s.toFixed(0)]; }
  }
}
console.log('Dégagement mini entre portions éloignées :', minClear.toFixed(1), 'm (s =', clearAt, ')');
console.log('Largeur piste + murs :', 2 * t.wallDist, 'm');

const wallConstantsOk = Math.abs(t.wallDist - (t.halfWidth + t.runoff)) < 1e-9 &&
  t.tireRadius > 0 && t.tireHeight > 0;
let segmentsOk = true;
for (let i = 0; i < t.count; i++) {
  const p = t.pts[i];
  if (Math.abs(p.len2 - (p.dx * p.dx + p.dy * p.dy)) > 1e-9) segmentsOk = false;
}
console.log('Constantes largeur, herbe et murs cohérentes :', wallConstantsOk);
console.log('Segments précalculés cohérents :', segmentsOk);

let signedArea = 0;
for (let i = 0; i < t.count; i++) { const a=t.pts[i], b=t.pts[(i+1)%t.count]; signedArea += a.x*b.y-b.x*a.y; }
console.log('Sens horaire :', signedArea < 0);

const ok = minR > 8 && minClear > 2 * t.wallDist + 2 && t.length > 5000 &&
  t.length < 5300 && wallConstantsOk && segmentsOk && signedArea < 0;
console.log(ok ? 'CIRCUIT VALIDE' : 'CIRCUIT A CORRIGER');

// Vitesse max théorique par point (adhérence 1.55 g) pour repérer les virages
const mu = 1.55, g = 9.81;
let slowest = [];
for (let i = 0; i < t.count; i += 10) {
  const k = Math.abs(t.pts[i].curvature);
  const v = k > 1e-6 ? Math.sqrt(mu * g / k) * 3.6 : 999;
  slowest.push({ s: t.pts[i].s.toFixed(0), v: v.toFixed(0) });
}
slowest.sort((a, b) => a.v - b.v);
console.log('Points les plus lents (s m, km/h théorique) :', slowest.slice(0, 8));
process.exit(ok ? 0 : 1);
