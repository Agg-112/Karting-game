// Physique du kart — châssis rigide à 3 degrés de liberté et quatre pneus indépendants.
// Repère kart : x vers l'avant, y vers la gauche, lacet r positif sens trigonométrique.
var Physics = (function () {
  'use strict';

  var KART = {
    mass: 210,
    Iz: 125, // Estimation châssis + roues/pilote ; inertie en lacet plus cohérente pour 210 kg.
    a: 0.57,
    b: 0.47,
    h: 0.30,
    halfTrackFront: 0.64,
    halfTrackRear: 0.68,
    leftStaticRatio: 0.50,
    frontRollRatio: 0.45,
    minWheelLoad: 20,
    wheelRadius: 0.14,
    finalDrive: 5.4,
    eff: 0.90,
    maxRPM: 12500,
    idleRPM: 2400,
    engineBrake: 5.0,
    maxSteer: 0.50,
    steerRate: 3.0,
    steerReturn: 5.0,
    gripSteer: 18.0,
    ackermann: 1.0,
    muFront: 1.45,
    muRear: 1.65,
    muGrass: 0.55,
    tireLoadExponent: 0.90,
    reverseForce: 500,
    maxReverse: 4.0,
    CdA: 0.55,
    downforceArea: 0.10,
    aeroBalanceFront: 0.45,
    aeroCpX: -0.25,
    aeroCpH: 0.55,
    rho: 1.225,
    rrRoad: 0.015,
    rrGrass: 0.15,
    brakeMax: 2200,
    lightBrakeRatio: 0.15,
    yawDamping: 10.0,
    powerScale: 1, topSpeedScale: 1, brakingScale: 1, stabilityScale: 1,
    gripScale: 1
  };
  var PROFILES = {
    classic:{name:'Classique',color:'#e10600',mass:210,powerScale:1,topSpeedScale:1,brakingScale:1,gripScale:1,stabilityScale:1},
    sprint:{name:'Sprint',color:'#f4a900',mass:190,powerScale:1,topSpeedScale:1.04,brakingScale:.96,gripScale:1,stabilityScale:1},
    endurance:{name:'Endurance',color:'#1679d2',mass:225,powerScale:.93,topSpeedScale:.96,brakingScale:1.08,gripScale:1.08,stabilityScale:1.12}
  };
  var activeKart='classic';
  var activeAssist='normale';
  function selectKart(id){
    var p=PROFILES[id]||PROFILES.classic;
    activeKart=id in PROFILES?id:'classic';
    activeAssist='normale';
    KART.maxRPM=12500;
    KART.gripSteer=18;
    KART.steerRate=3;
    KART.steerReturn=5;
    Object.keys(p).forEach(function(k){if(k in KART)KART[k]=p[k];});
    KART.muFront=1.45*KART.gripScale;
    KART.muRear=1.65*KART.gripScale;
    KART.brakeMax=2200*KART.brakingScale;
    KART.yawDamping=10*KART.stabilityScale;
    KART.powerScale=p.powerScale;
    KART.topSpeedScale=p.topSpeedScale;
    KART.stabilityScale=p.stabilityScale;
    return p;
  }
  function setDrivingAssist(mode){
    selectKart(activeKart);
    activeAssist=mode==='facile'?'facile':'normale';
    if(activeAssist==='facile'){
      KART.maxRPM=7000;
      KART.gripSteer=14*KART.gripScale;
      KART.steerRate=1.5;
      KART.steerReturn=8;
      KART.yawDamping=60*KART.stabilityScale;
    }
    return activeAssist;
  }
  function kartProfiles(){return PROFILES;}
  selectKart('classic');

  var G = 9.81;
  var TORQUE = [
    [0, 10], [2000, 13], [3500, 17], [5000, 21], [6500, 24.5],
    [8000, 26], [9000, 25.5], [10500, 22], [11500, 16], [12200, 9], [12500, 0]
  ];
  var WHEELS = [
    { x: KART.a, y: KART.halfTrackFront, front: true, left: true },
    { x: KART.a, y: -KART.halfTrackFront, front: true, left: false },
    { x: -KART.b, y: KART.halfTrackRear, front: false, left: true },
    { x: -KART.b, y: -KART.halfTrackRear, front: false, left: false }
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

  function tireCapacity(fz, mu) {
    if (fz <= 0) return 0;
    var nominal = KART.mass * G / 4;
    return mu * nominal * Math.pow(fz / nominal, KART.tireLoadExponent);
  }

  function normalizeLoads(raw, total) {
    var loads = [0, 0, 0, 0];
    var active = [true, true, true, true];
    var remaining = total;
    for (var iteration = 0; iteration < 4; iteration++) {
      var weightSum = 0, count = 0;
      for (var i = 0; i < 4; i++) {
        if (active[i]) {
          weightSum += Math.max(0, raw[i]);
          count++;
        }
      }
      if (count === 0) break;
      var equal = weightSum <= 1e-9;
      if (equal) weightSum = count;
      var below = -1;
      for (var j = 0; j < 4; j++) {
        if (!active[j]) continue;
        var weight = equal ? 1 : Math.max(0, raw[j]);
        if (remaining * weight / weightSum < KART.minWheelLoad) {
          below = j;
          break;
        }
      }
      if (below >= 0) {
        loads[below] = KART.minWheelLoad;
        active[below] = false;
        remaining -= KART.minWheelLoad;
        continue;
      }
      for (var k = 0; k < 4; k++) {
        if (!active[k]) continue;
        var activeWeight = equal ? 1 : Math.max(0, raw[k]);
        loads[k] = remaining * activeWeight / weightSum;
      }
      return loads;
    }
    return loads;
  }

  function wheelLoads(axLong, ayLong, aeroFy, downforce) {
    var L = KART.a + KART.b;
    var weight = KART.mass * G;
    var staticFront = weight * KART.b / L;
    var staticRear = weight * KART.a / L;
    var longitudinalTransfer = KART.mass * axLong * KART.h / L;
    var front = staticFront - longitudinalTransfer + downforce * KART.aeroBalanceFront;
    var rear = staticRear + longitudinalTransfer + downforce * (1 - KART.aeroBalanceFront);
    var lateralMoment = KART.mass * ayLong * KART.h - KART.aeroCpH * aeroFy;
    var frontLateral = lateralMoment * KART.frontRollRatio / (2 * KART.halfTrackFront);
    var rearLateral = lateralMoment * (1 - KART.frontRollRatio) / (2 * KART.halfTrackRear);
    var left = KART.leftStaticRatio;
    var raw = [
      front * left - frontLateral,
      front * (1 - left) + frontLateral,
      rear * left - rearLateral,
      rear * (1 - left) + rearLateral
    ];
    var total = Math.max(4 * KART.minWheelLoad, weight + downforce);
    return normalizeLoads(raw, total);
  }

  function axleLoads(axLong) {
    var loads = wheelLoads(axLong, 0, 0, 0);
    return { front: loads[0] + loads[1], rear: loads[2] + loads[3] };
  }

  function aeroForces(u, v) {
    var speed = Math.hypot(u, v);
    if (speed < 1e-6) return { fx: 0, fy: 0, yaw: 0, downforce: 0 };
    var pressure = 0.5 * KART.rho * speed * speed;
    var fx = -pressure * KART.CdA * u / speed;
    var fy = -pressure * KART.CdA * v / speed;
    return {
      fx: fx,
      fy: fy,
      yaw: KART.aeroCpX * fy,
      downforce: pressure * KART.downforceArea
    };
  }

  function ackermann(delta, left) {
    var L = KART.a + KART.b;
    var track = 2 * KART.halfTrackFront;
    var tangent = Math.tan(delta);
    var denominator = left ? L - 0.5 * track * tangent : L + 0.5 * track * tangent;
    var angle = Math.atan2(L * tangent, denominator);
    return delta + (angle - delta) * KART.ackermann;
  }

  function createState(track, s, lateral) {
    var p = track.pointAt(s);
    var lx = -Math.sin(p.heading), ly = Math.cos(p.heading);
    return {
      x: p.x + lx * lateral,
      y: p.y + ly * lateral,
      heading: p.heading,
      u: 0, v: 0, r: 0,
      steer: 0,
      rpm: KART.idleRPM,
      axPrev: 0,
      ayPrev: 0,
      aeroFyPrev: 0,
      aeroDownforce: 0,
      s: s,
      lateral: lateral,
      hint: Math.floor(s / track.segment),
      offTrack: false,
      allWheelsOff: false,
      wall: false,
      wheelspin: false,
      locked: false,
      brakeCommand: 0,
      reverseActive: false,
      wheelLoads: wheelLoads(0, 0, 0, 0),
      wheelOff: [false, false, false, false],
      wheelSteer: [0, 0, 0, 0],
      wheelSlip: [0, 0, 0, 0],
      wheelFx: [0, 0, 0, 0],
      wheelFy: [0, 0, 0, 0]
    };
  }

  function step(st, cmd, dt, track) {
    var planarSpeed = Math.hypot(st.u, st.v);
    st.wall = false;
    st.wheelspin = false;
    st.locked = false;

    // Aide de stabilité progressive : inactive jusqu'à 70 km/h, pleinement active à 90.
    // Réduit le cap d'accélération latérale demandé et ralentit les inversions rapides.
    var assistT = clamp((planarSpeed - 70 / 3.6) / (20 / 3.6), 0, 1);
    var assist = assistT * assistT * (3 - 2 * assistT);
    var maxLatAccel = KART.gripSteer * (1 - 0.55 * assist);
    var maxSteerNow = Math.min(KART.maxSteer, maxLatAccel / Math.max(planarSpeed * planarSpeed, 9));
    var target = cmd.steer * maxSteerNow;
    var rate = (Math.abs(target) < Math.abs(st.steer) ? KART.steerReturn : KART.steerRate) * (1 - 0.40 * assist);
    st.steer += clamp(target - st.steer, -rate * dt, rate * dt);

    var wheelRPM = Math.abs(st.u) / (2 * Math.PI * KART.wheelRadius) * 60 * KART.finalDrive;
    st.rpm = clamp(Math.max(wheelRPM, KART.idleRPM), 0, KART.maxRPM * 1.02 * KART.topSpeedScale);
    var drive = engineTorque(st.rpm / KART.topSpeedScale) * KART.powerScale * cmd.throttle * KART.finalDrive * KART.eff / KART.wheelRadius;
    if (st.rpm >= KART.maxRPM * KART.topSpeedScale) drive = 0;
    drive -= (1 - cmd.throttle) * KART.engineBrake * KART.finalDrive * KART.eff /
      KART.wheelRadius * clamp(st.u / 2, -1, 1);

    if (!cmd.reverse) st.reverseActive = false;
    else if (!st.reverseActive && planarSpeed < 0.3 && cmd.throttle === 0) st.reverseActive = true;
    if (st.u > 0.3 || cmd.throttle > 0) st.reverseActive = false;
    if (st.reverseActive && st.u > -KART.maxReverse) drive -= KART.reverseForce;

    var cosStart = Math.cos(st.heading), sinStart = Math.sin(st.heading);
    var offCount = 0;
    for (var w = 0; w < 4; w++) {
      var geometry = WHEELS[w];
      var wheelX = st.x + cosStart * geometry.x - sinStart * geometry.y;
      var wheelY = st.y + sinStart * geometry.x + cosStart * geometry.y;
      var surface = track.nearest(wheelX, wheelY, st.hint);
      var off = Math.abs(surface.lateral) > track.halfWidth;
      st.wheelOff[w] = off;
      if (off) offCount++;
    }
    st.offTrack = offCount > 0;
    st.allWheelsOff = offCount === 4;

    var aero = aeroForces(st.u, st.v);
    var loads = wheelLoads(st.axPrev, st.ayPrev, st.aeroFyPrev, aero.downforce);
    st.wheelLoads = loads;
    st.aeroDownforce = aero.downforce;

    var frontLoad = loads[0] + loads[1];
    var rearLoad = loads[2] + loads[3];
    var totalLoad = frontLoad + rearLoad;
    var serviceBrake = clamp(cmd.brake || 0, 0, 1);
    var lightBrake = clamp(cmd.lightBrake || 0, 0, 1);
    var brakeCommand = Math.max(serviceBrake, lightBrake * KART.lightBrakeRatio);
    st.brakeCommand = brakeCommand;
    var brake = brakeCommand * KART.brakeMax * clamp(planarSpeed / 0.5, 0, 1);
    var brakeFront = brake * frontLoad / totalLoad;
    var brakeRear = brake - brakeFront;

    var fxTires = 0, fyTires = 0, yawTires = 0;
    for (var i = 0; i < 4; i++) {
      var wheel = WHEELS[i];
      var delta = wheel.front ? ackermann(st.steer, wheel.left) : 0;
      var cosD = Math.cos(delta), sinD = Math.sin(delta);
      var vx = st.u - st.r * wheel.y;
      var vy = st.v + st.r * wheel.x;
      var vLong = vx * cosD + vy * sinD;
      var vLat = -vx * sinD + vy * cosD;
      var direction = clamp(vLong / 0.5, -1, 1);
      var axleLoad = wheel.front ? frontLoad : rearLoad;
      var brakeShare = wheel.front ? brakeFront * loads[i] / axleLoad : brakeRear * loads[i] / axleLoad;
      var driveShare = wheel.front ? 0 : drive * loads[i] / rearLoad;
      var rrCoef = st.wheelOff[i] ? KART.rrGrass : KART.rrRoad;
      var resistance = brakeShare + rrCoef * loads[i];
      var fxDemand = driveShare - resistance * direction;
      var mu = st.wheelOff[i] ? KART.muGrass : (wheel.front ? KART.muFront : KART.muRear);
      var capacity = tireCapacity(loads[i], mu);
      var fx = clamp(fxDemand, -capacity, capacity);
      if (fxDemand > capacity && driveShare > 0) st.wheelspin = true;
      if (fxDemand < -capacity && brakeShare > 0) st.locked = true;
      var available = Math.sqrt(Math.max(0, capacity * capacity - fx * fx));
      var slip = Math.atan2(vLat, Math.max(Math.abs(vLong), 0.8));
      var fy = -available * Math.sin(1.45 * Math.atan(9.0 * slip));
      var wheelSpeed = Math.hypot(vx, vy);
      if (wheelSpeed < 0.4) {
        fy *= wheelSpeed / 0.4;
      }
      var fxBody = fx * cosD - fy * sinD;
      var fyBody = fx * sinD + fy * cosD;
      fxTires += fxBody;
      fyTires += fyBody;
      yawTires += wheel.x * fyBody - wheel.y * fxBody;
      st.wheelSteer[i] = delta;
      st.wheelSlip[i] = slip;
      st.wheelFx[i] = fxBody;
      st.wheelFy[i] = fyBody;
    }

    var fxTotal = fxTires + aero.fx;
    var fyTotal = fyTires + aero.fy;
    var yawDamping = KART.yawDamping + 14 * assist;
    var yawTotal = yawTires + aero.yaw - yawDamping * st.r;
    var axLong = fxTotal / KART.mass;
    var ayLong = fyTotal / KART.mass;
    var ax = axLong + st.v * st.r;
    var ay = ayLong - st.u * st.r;
    var rdot = yawTotal / KART.Iz;
    st.u += ax * dt;
    st.v += ay * dt;
    st.r += rdot * dt;
    if (planarSpeed < 0.4) {
      st.r *= 0.90;
      st.v *= 0.90;
    }
    st.axPrev = axLong;
    st.ayPrev = ayLong;
    st.aeroFyPrev = aero.fy;
    st.heading += st.r * dt;

    var cosH = Math.cos(st.heading), sinH = Math.sin(st.heading);
    var vwX = st.u * cosH - st.v * sinH;
    var vwY = st.u * sinH + st.v * cosH;
    st.x += vwX * dt;
    st.y += vwY * dt;

    var info = track.nearest(st.x, st.y, st.hint);
    st.hint = info.index;
    st.s = info.s;
    st.lateral = info.lateral;

    if (Math.abs(info.lateral) > track.wallDist) {
      var sign = info.lateral > 0 ? 1 : -1;
      var over = Math.abs(info.lateral) - track.wallDist;
      var p = track.pointAt(info.s);
      var lx = -Math.sin(p.heading), ly = Math.cos(p.heading);
      st.x -= lx * sign * over;
      st.y -= ly * sign * over;
      st.lateral = sign * track.wallDist;
      var nX = lx * sign, nY = ly * sign;
      var vn = vwX * nX + vwY * nY;
      if (vn > 0) {
        vwX -= 1.25 * vn * nX;
        vwY -= 1.25 * vn * nY;
        vwX *= 0.82;
        vwY *= 0.82;
        st.u = vwX * cosH + vwY * sinH;
        st.v = -vwX * sinH + vwY * cosH;
        st.r += -sign * vn * 0.04;
        st.wall = true;
      }
    }
  }

  return {
    KART: KART, selectKart:selectKart, setDrivingAssist:setDrivingAssist, kartProfiles:kartProfiles,
    get activeKart(){return activeKart;}, get activeAssist(){return activeAssist;},
    createState: createState,
    step: step,
    engineTorque: engineTorque,
    tireCapacity: tireCapacity,
    wheelLoads: wheelLoads,
    axleLoads: axleLoads,
    aeroForces: aeroForces,
    ackermann: ackermann
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = Physics; }
