// Physique du kart — modèle « bicycle » à 3 degrés de liberté (u, v, r).
// Repère kart : x vers l'avant, y vers la gauche, lacet r positif sens trigonométrique.
// - Forces latérales pneus : Pacejka simplifiée + ellipse de friction (combiné longitudinal/latéral)
// - Transferts de charge longitudinaux (freinage/accélération)
// - Moteur 2 temps, transmission directe (ni boîte ni embrayage simulés, à la demande)
// - Frein arrière + répartiteur avant, traînée aéro, résistances au roulement
// - Herbe hors piste (adhérence réduite) et collision avec les murs de pneus
var Physics = (function () {
  'use strict';

  var KART = {
    mass: 210,          // kart + pilote + équipement (kg)
    Iz: 260,            // inertie en lacet (kg.m²)
    a: 0.57,            // distance centre de gravité -> essieu avant (m)
    b: 0.47,            // distance centre de gravité -> essieu arrière (m)
    h: 0.30,            // hauteur du centre de gravité (m)
    minAxleLoad: 200,   // charge minimale par essieu (N)
    wheelRadius: 0.14,  // rayon roue arrière (m)
    finalDrive: 5.4,    // rapport de transmission final (couronne/pignon)
    eff: 0.90,          // rendement transmission
    maxRPM: 12500,      // rupteur
    idleRPM: 2400,
    engineBrake: 5.0,   // couple de frein moteur (N.m)
    maxSteer: 0.50,     // braquage max aux roues (~28°, utilisé à basse vitesse)
    steerRate: 3.0,     // vitesse de braquage (rad/s)
    steerReturn: 5.0,   // vitesse de retour au centre (rad/s)
    gripSteer: 18.0,    // aide clavier : braquage max = gripSteer / v² (plein braquage = limite d'adhérence)
    muFront: 1.45,      // adhérence essieu avant (léger sous-virage de base, stable)
    muRear: 1.65,       // adhérence essieu arrière (slicks chauds)
    muGrass: 0.55,      // adhérence sur l'herbe
    reverseForce: 500,  // force de marche arrière de dégagement (N)
    maxReverse: 4.0,    // vitesse max de marche arrière (m/s)
    CdA: 0.55,          // traînée aéro (Cx * surface)
    rho: 1.225,         // masse volumique de l'air
    rrRoad: 0.015,      // résistance au roulement sur piste
    rrGrass: 0.15,      // résistance au roulement sur herbe
    brakeMax: 2200,     // force de freinage max (N) ~ 1 g
    yawDamping: 10.0    // amortissement de lacet (N.m.s)
  };

  var G = 9.81;

  // Courbe de couple moteur (type Rotax Max 125) : [tr/min, N.m]
  var TORQUE = [
    [0, 10], [2000, 13], [3500, 17], [5000, 21], [6500, 24.5],
    [8000, 26], [9000, 25.5], [10500, 22], [11500, 16], [12200, 9], [12500, 0]
  ];

  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }

  function engineTorque(rpm) {
    if (rpm <= TORQUE[0][0]) return TORQUE[0][1];
    for (var i = 1; i < TORQUE.length; i++) {
      if (rpm <= TORQUE[i][0]) {
        var p0 = TORQUE[i - 1], p1 = TORQUE[i];
        var f = (rpm - p0[0]) / (p1[0] - p0[0]);
        return p0[1] + (p1[1] - p0[1]) * f;
      }
    }
    return 0;
  }

  // Force latérale d'un essieu : Pacejka simplifiée, limitée par l'ellipse de friction.
  // alpha = angle roue - angle vitesse (rad). Fx = force longitudinale sur l'essieu (N).
  function tireForce(alpha, Fz, mu, Fx) {
    var Fmax = mu * Math.max(Fz, 0);
    var avail = Math.sqrt(Math.max(0, Fmax * Fmax - Fx * Fx));
    return avail * Math.sin(1.45 * Math.atan(9.0 * alpha));
  }

  function axleLoads(axLong) {
    var L = KART.a + KART.b;
    var staticFront = KART.mass * G * KART.b / L;
    var staticRear = KART.mass * G * KART.a / L;
    var transfer = clamp(KART.mass * axLong * KART.h / L,
      KART.minAxleLoad - staticRear, staticFront - KART.minAxleLoad);
    return { front: staticFront - transfer, rear: staticRear + transfer };
  }

  function createState(track, s, lateral) {
    var p = track.pointAt(s);
    var lx = -Math.sin(p.heading), ly = Math.cos(p.heading);
    return {
      x: p.x + lx * lateral, y: p.y + ly * lateral,
      heading: p.heading,
      u: 0, v: 0, r: 0,          // vitesses dans le repère kart (avant, gauche, lacet)
      steer: 0,                  // angle de braquage réel (rad)
      rpm: KART.idleRPM,
      axPrev: 0,                 // accélération longitudinale inertielle précédente
      s: s, lateral: lateral,
      hint: Math.floor(s / track.segment),
      offTrack: false, wall: false, wheelspin: false, reverseActive: false
    };
  }

  function step(st, cmd, dt, track) {
    var speedAbs = Math.abs(st.u);
    var planarSpeed = Math.hypot(st.u, st.v);
    st.wall = false;

    // 1. Direction : braquage progressif. À vitesse élevée, le braquage max est
    // limité à environ la limite d'adhérence (un pilote ne braque jamais à fond
    // à 100 km/h) ; à basse vitesse, le braquage mécanique complet est disponible.
    var maxSteerNow = Math.min(KART.maxSteer, KART.gripSteer / Math.max(speedAbs * speedAbs, 9));
    var target = cmd.steer * maxSteerNow;
    var rate = Math.abs(target) < Math.abs(st.steer) ? KART.steerReturn : KART.steerRate;
    var ds = clamp(target - st.steer, -rate * dt, rate * dt);
    st.steer += ds;

    // 2. Moteur + transmission directe (pas d'embrayage ni de boîte simulés)
    var wheelRPM = Math.abs(st.u) / (2 * Math.PI * KART.wheelRadius) * 60 * KART.finalDrive;
    st.rpm = clamp(Math.max(wheelRPM, KART.idleRPM), 0, KART.maxRPM * 1.02);
    var Fdrive = engineTorque(st.rpm) * cmd.throttle *
      KART.finalDrive * KART.eff / KART.wheelRadius;
    // Frein moteur : s'oppose au sens de marche, nul à l'arrêt
    Fdrive -= (1 - cmd.throttle) * KART.engineBrake *
      KART.finalDrive * KART.eff / KART.wheelRadius * clamp(st.u / 2, -1, 1);
    if (st.rpm >= KART.maxRPM) Fdrive = Math.min(Fdrive, 0); // rupteur

    // Marche arrière (touche dédiée) : uniquement véhicule immobile
    if (!cmd.reverse) st.reverseActive = false;
    else if (!st.reverseActive && planarSpeed < 0.3 && cmd.throttle === 0) st.reverseActive = true;
    if (st.u > 0.3 || cmd.throttle > 0) st.reverseActive = false;
    var reverseF = 0;
    if (st.reverseActive && st.u > -KART.maxReverse) reverseF = -KART.reverseForce;

    // 3. Forces longitudinales de base
    var offTrack = st.offTrack;
    var muF = offTrack ? KART.muGrass : KART.muFront;
    var muR = offTrack ? KART.muGrass : KART.muRear;
    var drag = 0.5 * KART.rho * KART.CdA * st.u * speedAbs;
    var rrCoef = offTrack ? KART.rrGrass : KART.rrRoad;
    var rr = rrCoef * KART.mass * G * clamp(st.u / 0.5, -1, 1);
    var brakeF = cmd.brake * KART.brakeMax * clamp(st.u / 0.5, 0, 1);

    // 4. Transferts de charge : la somme des deux essieux reste égale au poids
    var loads = axleLoads(st.axPrev);
    var Fzf = loads.front;
    var Fzr = loads.rear;

    // Patinage de la roue arrière : la force motrice est plafonnée par l'adhérence.
    // Sans cela, l'ellipse de friction annulerait toute garde latérale sur l'herbe.
    var tractionMax = muR * Fzr * 0.95;
    st.wheelspin = Fdrive > tractionMax;
    if (Fdrive > tractionMax) Fdrive = tractionMax;
    if (reverseF < -tractionMax) reverseF = -tractionMax;

    // Répartition de freinage proportionnelle aux charges dynamiques (réglage optimal),
    // plafonnée à l'adhérence de chaque essieu pour éviter les blocages systématiques.
    var FzTot = Fzf + Fzr;
    var brakeFront = Math.min(brakeF * Fzf / FzTot, muF * Fzf);
    var brakeRear = Math.min(brakeF * Fzr / FzTot, muR * Fzr);
    var FxFront = -brakeFront;
    var FxRear = Fdrive + reverseF - brakeRear - drag - rr;
    var Fx = Fdrive + reverseF - drag - rr - brakeFront - brakeRear;

    // 5. Angles de dérive et forces latérales (ellipse de friction par essieu)
    var uDenom = st.u >= 0 ? Math.max(st.u, 0.8) : Math.min(st.u, -0.8);
    var alphaF = st.steer - Math.atan2(st.v + KART.a * st.r, uDenom);
    var alphaR = -Math.atan2(st.v - KART.b * st.r, uDenom);
    var Fyf = tireForce(alphaF, Fzf, muF, FxFront);
    var Fyr = tireForce(alphaR, Fzr, muR, FxRear);
    if (speedAbs < 0.4) { // évite les oscillations à l'arrêt
      Fyf *= speedAbs / 0.4;
      Fyr *= speedAbs / 0.4;
    }
    if (st.u < -0.2) { Fyf *= 0.25; Fyr *= 0.25; } // marche arrière : manœuvre à basse vitesse

    // 6. Intégration des équations du mouvement (repère kart)
    var cosD = Math.cos(st.steer), sinD = Math.sin(st.steer);
    var axLong = (Fx - Fyf * sinD) / KART.mass;
    var ax = axLong + st.v * st.r;
    var ay = (Fyf * cosD + Fyr) / KART.mass - st.u * st.r;
    var rdot = (KART.a * Fyf * cosD - KART.b * Fyr - KART.yawDamping * st.r) / KART.Iz;
    st.u += ax * dt;
    st.v += ay * dt;
    st.r += rdot * dt;
    if (speedAbs < 0.4) { st.r *= 0.90; st.v *= 0.90; }
    st.axPrev = axLong;
    st.heading += st.r * dt;

    var cosH = Math.cos(st.heading), sinH = Math.sin(st.heading);
    var vwX = st.u * cosH - st.v * sinH;
    var vwY = st.u * sinH + st.v * cosH;
    st.x += vwX * dt;
    st.y += vwY * dt;

    // 7. Limits de piste : herbe puis mur de pneus
    var info = track.nearest(st.x, st.y, st.hint);
    st.hint = info.index;
    st.s = info.s;
    st.lateral = info.lateral;
    st.offTrack = Math.abs(info.lateral) > track.halfWidth;

    if (Math.abs(info.lateral) > track.wallDist) {
      var sign = info.lateral > 0 ? 1 : -1;
      var over = Math.abs(info.lateral) - track.wallDist;
      var p = track.pointAt(info.s);
      var lx = -Math.sin(p.heading), ly = Math.cos(p.heading);
      st.x -= lx * sign * over;
      st.y -= ly * sign * over;
      st.lateral = sign * track.wallDist;
      var nX = lx * sign, nY = ly * sign; // normale sortante
      var vn = vwX * nX + vwY * nY;
      if (vn > 0) {
        vwX -= 1.25 * vn * nX; // rebond (restitution 0.25)
        vwY -= 1.25 * vn * nY;
        vwX *= 0.82; vwY *= 0.82; // perte par frottement contre le mur
        st.u = vwX * cosH + vwY * sinH;
        st.v = -vwX * sinH + vwY * cosH;
        st.r += -sign * vn * 0.04;
        st.wall = true;
      }
    }
  }

  return { KART: KART, createState: createState, step: step, engineTorque: engineTorque, axleLoads: axleLoads };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = Physics; }
