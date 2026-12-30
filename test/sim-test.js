// Tests de la physique du kart : ligne droite virtuelle + pilote automatique sur le circuit.
const Physics = require('../js/physics.js');
const Track = require('../js/track.js');

const DT = 1 / 120;
const K = Physics.KART;

// Ligne droite infinie selon +x : lateral = y, s = x. Sans murs si open = true.
function straightTrack(open) {
  return {
    length: 1e9, count: 5e8, halfWidth: open ? 1e6 : 4, wallDist: open ? 1e9 : 6, segment: 2,
    pointAt: (s) => ({ x: s, y: 0, heading: 0 }),
    nearest: (x, y) => ({ index: Math.floor(x / 2), s: x, lateral: y, heading: 0 })
  };
}

let failures = 0;
function check(name, cond, detail) {
  console.log((cond ? 'OK  ' : 'ECHEC ') + name + (detail ? ' — ' + detail : ''));
  if (!cond) failures++;
}
function assertFinite(st, label) {
  const vals = [st.x, st.y, st.heading, st.u, st.v, st.r, st.rpm];
  check('finie ' + label, vals.every(Number.isFinite), vals.join(','));
}

// --- 1. Accélération pleine charge ---
{
  const tr = straightTrack(true);
  const st = Physics.createState(tr, 0, 0);
  let t60 = null, t100 = null, top = 0;
  for (let i = 0; i < 120 * 40; i++) {
    Physics.step(st, { throttle: 1, brake: 0, steer: 0 }, DT, tr);
    const kmh = st.u * 3.6;
    if (t60 === null && kmh >= 60) t60 = i * DT;
    if (t100 === null && kmh >= 100) t100 = i * DT;
    top = Math.max(top, kmh);
  }
  assertFinite(st, 'accélération');
  console.log('  0-60 km/h :', t60 && t60.toFixed(2), 's | 0-100 :', t100 && t100.toFixed(2),
    's | vmax :', top.toFixed(1), 'km/h | régime final :', st.rpm.toFixed(0), 'tr/min');
  check('0-60 km/h réaliste (2-8 s)', t60 > 2 && t60 < 8, t60 && t60.toFixed(2));
  check('vmax réaliste (95-140 km/h)', top > 95 && top < 140, top.toFixed(1));
  check('ne dépasse pas le rupteur', st.rpm <= 12500 * 1.02 + 1, st.rpm.toFixed(0));
}

// --- 2. Freinage d'urgence depuis 30 m/s ---
{
  const tr = straightTrack(true);
  const st = Physics.createState(tr, 0, 0);
  st.u = 30; st.rpm = 30 / (2 * Math.PI * 0.14) * 60 * 5.4;
  let maxDecel = 0, prevU = st.u, x0 = st.x;
  for (let i = 0; i < 120 * 10 && st.u > 0.2; i++) {
    Physics.step(st, { throttle: 0, brake: 1, steer: 0 }, DT, tr);
    maxDecel = Math.max(maxDecel, (prevU - st.u) / DT);
    prevU = st.u;
  }
  const stopDist = st.x - x0;
  assertFinite(st, 'freinage');
  console.log('  décélération max :', maxDecel.toFixed(1), 'm/s² | distance 30->0 :', stopDist.toFixed(1), 'm');
  check('freinage réaliste (7-14 m/s²)', maxDecel > 7 && maxDecel < 14, maxDecel.toFixed(1));
  check('s arrête bien', st.u < 0.5, st.u.toFixed(2));
}

// --- 3. Virage en zone dégagée : adhérence latérale plafonnée par mu ---
{
  const tr = straightTrack(true);
  const st = Physics.createState(tr, 0, 0);
  st.u = 15; st.rpm = 8000;
  let maxLatG = 0;
  for (let i = 0; i < 120 * 5; i++) {
    const oldU = st.u, oldV = st.v, oldR = st.r;
    Physics.step(st, { throttle: 0.35, brake: 0, steer: 0.15 }, DT, tr);
    const ay = (st.v - oldV) / DT + oldU * oldR;
    if (i > 120 && oldU > 1 && Math.hypot(oldU, oldV) > 1) {
      maxLatG = Math.max(maxLatG, Math.abs(ay) / 9.81);
    }
  }
  assertFinite(st, 'virage');
  console.log('  latéral max :', maxLatG.toFixed(2), 'g | lacet :', st.r.toFixed(2),
    'rad/s | vitesse :', (st.u * 3.6).toFixed(0), 'km/h');
  check('adhérence latérale <= 1.65 g', maxLatG < 1.65, maxLatG.toFixed(2));
  check('le kart tourne (lacet non nul)', Math.abs(st.r) > 0.05, st.r.toFixed(2));
}

// --- 4. Herbe : décélération plus forte que sur piste ---
{
  const tr = straightTrack(false);
  const st = Physics.createState(tr, 0, 5); // hors piste (halfWidth = 4)
  st.u = 25; st.rpm = 10000;
  for (let i = 0; i < 120; i++) Physics.step(st, { throttle: 0, brake: 0, steer: 0 }, DT, tr);
  const decelGrass = 25 - st.u;
  const st2 = Physics.createState(tr, 0, 0);
  st2.u = 25; st2.rpm = 10000;
  for (let i = 0; i < 120; i++) Physics.step(st2, { throttle: 0, brake: 0, steer: 0 }, DT, tr);
  const decelRoad = 25 - st2.u;
  console.log('  perte en 1 s : herbe', decelGrass.toFixed(2), 'm/s | piste', decelRoad.toFixed(2), 'm/s');
  check('herbe ralentit nettement plus', decelGrass > decelRoad + 0.8,
    decelGrass.toFixed(2) + ' vs ' + decelRoad.toFixed(2));
}

// --- 5. Collision mur : vitesse absorbée, position bornée ---
{
  const tr = straightTrack(false);
  const st = Physics.createState(tr, 0, 0);
  st.u = 20; st.rpm = 10000;
  let hit = false;
  for (let i = 0; i < 120 * 4; i++) {
    Physics.step(st, { throttle: 0.5, brake: 0, steer: 1 }, DT, tr);
    if (st.wall) hit = true;
  }
  assertFinite(st, 'mur');
  check('contact mur détecté', hit);
  check('position bornée par le mur', Math.abs(st.lateral) <= tr.wallDist + 0.01, st.lateral.toFixed(2));
  check('vitesse réduite après impact', st.u < 20, st.u.toFixed(1));
}

// --- 6. Pilote automatique (poursuite pure) : doit boucler le circuit ---
{
  const tr = Track.build();
  const st = Physics.createState(tr, 4, 0);
  const mu = 1.5, g = 9.81;
  let laps = 0, prevS = st.s, lapStart = 0, t = 0, bestLap = Infinity, lastLap = null;
  let offTime = 0, anyWheelOffTime = 0, wallHits = 0, maxSpeed = 0;
  let stuckTime = 0, recovering = 0;
  const lapTimes = [];

  for (let i = 0; i < 120 * 1300 && laps < 3; i++) {
    t = i * DT;
    // --- vitesse cible selon la courbure à venir ---
    let kmax = 1e-6;
    const i0 = Math.floor(st.s / tr.segment);
    for (let o = 0; o < 300; o++) {
      const k = Math.abs(tr.pts[(i0 + o) % tr.count].curvature);
      if (k > kmax) kmax = k;
    }
    const vt = Math.min(33, Math.sqrt(mu * g * 0.7 / kmax));
    let throttle = st.u < vt ? 1 : 0;
    let brake = st.u > vt + 0.5 ? Math.min(1, (st.u - vt) / 3) : 0;

    // --- récupération si coincé : marche arrière puis reprise ---
    const planarSpeed = Math.hypot(st.u, st.v);
    if ((st.wall || planarSpeed < 1) && recovering === 0) stuckTime += DT;
    else stuckTime = Math.max(0, stuckTime - DT * 0.5);
    if (stuckTime > 1.2) { recovering = 1.5; stuckTime = 0; }
    if (recovering > 0) {
      recovering -= DT;
      throttle = 0; brake = 0;
    }
    const reverse = recovering > 0 ? 1 : 0;

    // --- direction : poursuite pure vers un point devant ---
    const Ld = Math.min(18, Math.max(5, 4 + 0.6 * st.u));
    const target = tr.pointAt(st.s + Ld);
    const dx = target.x - st.x, dy = target.y - st.y;
    const cosH = Math.cos(st.heading), sinH = Math.sin(st.heading);
    const localLeft = -dx * sinH + dy * cosH;
    const delta = Math.atan2(2 * (K.a + K.b) * localLeft, Ld * Ld);
    let steer = Math.max(-1, Math.min(1, delta * 4.5));
    if (recovering > 0) steer = -steer;

    Physics.step(st, { throttle, brake, steer, reverse }, DT, tr);
    if (st.allWheelsOff) offTime += DT;
    if (st.offTrack) anyWheelOffTime += DT;
    if (st.wall) wallHits++;
    maxSpeed = Math.max(maxSpeed, Math.hypot(st.u, st.v) * 3.6);

    if (prevS > tr.length * 0.75 && st.s < tr.length * 0.25) {
      laps++;
      lastLap = t - lapStart;
      lapTimes.push(lastLap.toFixed(1));
      bestLap = Math.min(bestLap, lastLap);
      lapStart = t;
    }
    prevS = st.s;
    if (i % 120 === 0 && !Number.isFinite(st.x + st.y + st.u + st.v + st.r)) break;
  }
  console.log('  tours bouclés :', laps, '| temps :', lapTimes.join(', '),
    '| vmax :', maxSpeed.toFixed(0), 'km/h | 4 roues dehors :', offTime.toFixed(1),
    's | au moins 1 roue dehors :', anyWheelOffTime.toFixed(1), 's | contacts mur :', wallHits);
  assertFinite(st, 'pilote auto');
  check('3 tours bouclés', laps >= 3, String(laps));
  check('temps au tour plausible (120-420 s)', bestLap > 120 && bestLap < 420, bestLap.toFixed(1));
  // Robot sommaire (pas de trajectoire idéale) : on tolère jusqu'à 30 % de hors-piste.
  check('pilote auto majoritairement sur piste', offTime < 0.30 * t, offTime.toFixed(1) + ' s / ' + t.toFixed(0) + ' s');
}

// --- 7. Marche arrière (Z) : uniquement à l'arrêt ---
{
  const tr = straightTrack(false);
  const st = Physics.createState(tr, 0, 5.9); // contre le mur, immobile
  st.heading = Math.PI / 2; // nez contre le mur (vers +y)
  let minU = 0;
  for (let i = 0; i < 120 * 3; i++) {
    Physics.step(st, { throttle: 0, brake: 0, steer: 0, reverse: 1 }, DT, tr);
    minU = Math.min(minU, st.u);
  }
  console.log('  vitesse de recul max :', (-minU * 3.6).toFixed(1), 'km/h | lateral final :', st.lateral.toFixed(2));
  check('le kart recule à l arrêt avec Z', minU < -1, minU.toFixed(2));
  check('recul limité en vitesse', minU > -K.maxReverse - 0.5, minU.toFixed(2));

  const st2 = Physics.createState(tr, 0, 0);
  st2.u = 10; // en mouvement
  for (let i = 0; i < 120; i++) {
    Physics.step(st2, { throttle: 0, brake: 0, steer: 0, reverse: 1 }, DT, tr);
  }
  check('Z ignoré quand le kart roule', st2.u > 5 && !st2.reverseActive, st2.u.toFixed(2));

  const st3 = Physics.createState(tr, 0, 0); // immobile, frein A seul : ne recule pas
  for (let i = 0; i < 120; i++) {
    Physics.step(st3, { throttle: 0, brake: 1, steer: 0, reverse: 0 }, DT, tr);
  }
  check('A à l arrêt ne fait pas reculer', Math.abs(st3.u) < 0.1, st3.u.toFixed(2));

  const st4 = Physics.createState(tr, 0, 0);
  st4.v = 5; // glissement latéral : le véhicule n’est pas immobile
  Physics.step(st4, { throttle: 0, brake: 0, steer: 0, reverse: 1 }, DT, tr);
  check('Z ignoré pendant un glissement latéral', !st4.reverseActive);
}

// --- 8. Quatre pneus, transferts de charge et aéro ---
{
  const weight = K.mass * 9.81;
  const sum = loads => loads.reduce((a, b) => a + b, 0);
  const staticLoads = Physics.wheelLoads(0, 0, 0, 0);
  check('charge totale statique égale au poids', Math.abs(sum(staticLoads) - weight) < 1e-6);
  check('balance statique gauche/droite', Math.abs((staticLoads[0] + staticLoads[2]) - (staticLoads[1] + staticLoads[3])) < 1e-6);
  check('balance statique arrière plus chargée', staticLoads[2] + staticLoads[3] > staticLoads[0] + staticLoads[1]);

  const accelerating = Physics.wheelLoads(5, 0, 0, 0);
  check('transfert vers l’arrière à l’accélération', accelerating[2] + accelerating[3] > staticLoads[2] + staticLoads[3]);
  check('délestage de l’avant à l’accélération', accelerating[0] + accelerating[1] < staticLoads[0] + staticLoads[1]);
  const braking = Physics.wheelLoads(-5, 0, 0, 0);
  check('transfert vers l’avant au freinage', braking[0] + braking[1] > staticLoads[0] + staticLoads[1]);

  const leftTurn = Physics.wheelLoads(0, 5, 0, 0);
  check('transfert vers la droite dans un virage à gauche',
    leftTurn[1] > staticLoads[1] && leftTurn[3] > staticLoads[3] &&
    leftTurn[0] < staticLoads[0] && leftTurn[2] < staticLoads[2]);
  const rightTurn = Physics.wheelLoads(0, -5, 0, 0);
  check('transfert symétrique dans un virage à droite',
    rightTurn[0] > staticLoads[0] && rightTurn[2] > staticLoads[2] &&
    rightTurn[1] < staticLoads[1] && rightTurn[3] < staticLoads[3]);

  const extreme = Physics.wheelLoads(0, 100, 0, 0);
  check('charge totale conservée au délestage extrême', Math.abs(sum(extreme) - weight) < 1e-6);
  check('aucune charge négative', Math.min(...extreme) >= K.minWheelLoad - 1e-6, Math.min(...extreme).toFixed(1));
  check('roue intérieure délestée à la charge minimale', extreme.some(load => Math.abs(load - K.minWheelLoad) < 1e-6));

  const nominal = weight / 4;
  const nominalCapacity = Physics.tireCapacity(nominal, K.muRear);
  check('sensibilité des pneus à une charge double',
    Physics.tireCapacity(2 * nominal, K.muRear) < 2 * nominalCapacity &&
    Physics.tireCapacity(2 * nominal, K.muRear) > nominalCapacity);
  check('sensibilité des pneus à une demi-charge',
    Physics.tireCapacity(nominal / 2, K.muRear) > nominalCapacity / 2);

  const aero = Physics.aeroForces(30, 0);
  check('traînée aéro opposée à la vitesse', aero.fx < 0, aero.fx.toFixed(1));
  check('appui aéro positif à vitesse élevée', aero.downforce > 0, aero.downforce.toFixed(1) + ' N');
  const aeroLoads = Physics.wheelLoads(0, 0, 0, aero.downforce);
  check('appui aéro ajouté aux quatre charges', Math.abs(sum(aeroLoads) - weight - aero.downforce) < 1e-6);
  check('appui aéro augmentant la capacité des pneus', aeroLoads.every((load, index) =>
    Physics.tireCapacity(load, K.muRear) > Physics.tireCapacity(staticLoads[index], K.muRear)));
  const sideAero = Physics.aeroForces(20, 5);
  check('force aéro latérale opposée à la dérive', sideAero.fy < 0);
  check('moment aéro stabilisateur', sideAero.yaw > 0, sideAero.yaw.toFixed(2));

  check('Ackermann : roue avant intérieure plus braquée',
    Physics.ackermann(0.2, true) > Physics.ackermann(0.2, false));

  const tr = straightTrack(false);
  const st = Physics.createState(tr, 0, tr.halfWidth - 0.1);
  Physics.step(st, { throttle: 0, brake: 0, reverse: 0, steer: 0 }, DT, tr);
  check('surfaces indépendantes pour chaque roue',
    st.wheelOff.some(Boolean) && st.wheelOff.some(off => !off), st.wheelOff.join(','));
  check('alerte précoce sans quatre roues dehors', st.offTrack && !st.allWheelsOff);

  let globalMaxG = 0;
  for (const speed of [5, 10, 15, 20, 25, 30]) {
    const open = straightTrack(true);
    const state = Physics.createState(open, 0, 0);
    state.u = speed;
    state.rpm = 8000;
    let maxG = 0;
    for (let i = 0; i < 120 * 4; i++) {
      const oldU = state.u, oldV = state.v, oldR = state.r;
      Physics.step(state, { throttle: 0.3, brake: 0, reverse: 0, steer: 1 }, DT, open);
      const ay = (state.v - oldV) / DT + oldU * oldR;
      if (i > 240 && oldU > 1 && Math.hypot(oldU, oldV) > 1) {
        maxG = Math.max(maxG, Math.abs(ay) / 9.81);
      }
    }
    assertFinite(state, 'tête-à-queue ' + speed + ' m/s');
    globalMaxG = Math.max(globalMaxG, maxG);
    console.log('  plein braquage à', speed, 'm/s :', maxG.toFixed(2), 'g');
  }
  check('adhérence bornée même en tête-à-queue', globalMaxG < 1.70, globalMaxG.toFixed(2) + ' g');
}

// --- 9. Frein moteur léger au lâcher : mesures A/B avec et sans ---
{
  const defaultEngineBrake = K.engineBrake;
  function measureLift(engineBrake, steer) {
    const previous = K.engineBrake;
    try {
      K.engineBrake = engineBrake;
      const tr = straightTrack(true);
      const st = Physics.createState(tr, 0, 0);
      st.u = 20;
      st.rpm = 9000;
      for (let i = 0; i < 120; i++) {
        Physics.step(st, { throttle: 1, brake: 0, reverse: 0, steer }, DT, tr);
      }
      const preFront = st.wheelLoads[0] + st.wheelLoads[1];
      const preRadius = Math.abs(st.r) > 1e-6 ? Math.abs(st.u / st.r) : Infinity;
      const preAx = st.axPrev;
      const preU = st.u;
      Physics.step(st, { throttle: 0, brake: 0, reverse: 0, steer }, DT, tr);
      const firstAx = st.axPrev;
      Physics.step(st, { throttle: 0, brake: 0, reverse: 0, steer }, DT, tr);
      const firstFront = st.wheelLoads[0] + st.wheelLoads[1];
      for (let i = 2; i < 60; i++) {
        Physics.step(st, { throttle: 0, brake: 0, reverse: 0, steer }, DT, tr);
      }
      return {
        st, preFront, preRadius, preAx, preU, firstFront, firstAx,
        postFront: st.wheelLoads[0] + st.wheelLoads[1],
        postRadius: Math.abs(st.r) > 1e-6 ? Math.abs(st.u / st.r) : Infinity,
        postU: st.u
      };
    } finally {
      K.engineBrake = previous;
    }
  }

  const off = measureLift(0, 0);
  const on = measureLift(defaultEngineBrake, 0);
  check('frein moteur de loisir conservé à 5 N·m', defaultEngineBrake === 5,
    defaultEngineBrake.toFixed(1) + ' N·m');
  check('aucun frein moteur pendant l’accélération',
    Math.abs(on.preAx - off.preAx) < 1e-9 && Math.abs(on.preU - off.preU) < 1e-9);
  check('frein moteur actif dès le premier pas au lâcher', on.firstAx < off.firstAx,
    (on.firstAx - off.firstAx).toFixed(3) + ' m/s²');
  check('charge avant supplémentaire dès le lâcher', on.firstFront > off.firstFront + 20,
    '+' + (on.firstFront - off.firstFront).toFixed(1) + ' N');
  check('charge avant supplémentaire après 0,5 s', on.postFront > off.postFront + 30,
    '+' + (on.postFront - off.postFront).toFixed(1) + ' N');
  const extraDecel = off.postU - on.postU;
  check('ralentissement supplémentaire léger et borné', extraDecel > 0.05 && extraDecel < 2,
    extraDecel.toFixed(3) + ' m/s après 0,5 s');
  assertFinite(on.st, 'lâcher en ligne droite');

  const cornerOff = measureLift(0, 0.5);
  const cornerOn = measureLift(defaultEngineBrake, 0.5);
  check('transfert avant supplémentaire au lâcher en virage',
    cornerOn.postFront > cornerOff.postFront + 30,
    '+' + (cornerOn.postFront - cornerOff.postFront).toFixed(1) + ' N');
  assertFinite(cornerOn.st, 'lâcher en virage');
  console.log('  virage sans frein moteur : charge avant', cornerOff.postFront.toFixed(1),
    'N | rayon', cornerOff.preRadius.toFixed(1), '->', cornerOff.postRadius.toFixed(1), 'm');
  console.log('  virage avec frein moteur : charge avant', cornerOn.postFront.toFixed(1),
    'N | rayon', cornerOn.preRadius.toFixed(1), '->', cornerOn.postRadius.toFixed(1), 'm');
  console.log('  Les rayons sont mesurés à titre descriptif : aucune réduction n’est garantie.');
  check('paramètre de frein moteur restauré après les mesures A/B', K.engineBrake === defaultEngineBrake);
}

console.log(failures === 0 ? '\nTOUS LES TESTS PASSENT' : '\n' + failures + ' ÉCHEC(S)');
process.exit(failures === 0 ? 0 : 1);
