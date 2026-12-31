const assert = require('assert');
const Physics = require('../js/physics.js');
const K = Physics.KART;
const DT = 1 / 120;
const track = {
  length: 1e9, count: 5e8, halfWidth: 1e6, wallDist: 1e9, segment: 2,
  pointAt: s => ({ x: s, y: 0, heading: 0 }),
  nearest: (x, y) => ({ index: Math.floor(x / 2), s: x, lateral: y, heading: 0 })
};

function measure(serviceBrake, lightBrake) {
  const st = Physics.createState(track, 0, 0);
  st.u = 20;
  st.rpm = 9000;
  for (let i = 0; i < 60; i++) Physics.step(st, { throttle: 1, brake: 0, lightBrake: 0, reverse: 0, steer: 0.5 }, DT, track);
  const initialU = st.u;
  let locked = false;
  let minLoad = Infinity;
  for (let i = 0; i < 60; i++) {
    Physics.step(st, { throttle: 0, brake: serviceBrake, lightBrake, reverse: 0, steer: 0.5 }, DT, track);
    locked = locked || st.locked;
    minLoad = Math.min(minLoad, ...st.wheelLoads);
  }
  return {
    st,
    command: st.brakeCommand,
    decel: (initialU - st.u) / 0.5,
    front: st.wheelLoads[0] + st.wheelLoads[1],
    radius: Math.abs(st.u / st.r),
    locked,
    minLoad,
    finite: [st.x, st.y, st.heading, st.u, st.v, st.r, ...st.wheelLoads].every(Number.isFinite)
  };
}

const coast = measure(0, 0);
const light = measure(0, 1);
const full = measure(1, 0);
const combined = measure(1, 1);
const frontGain = light.front - coast.front;
const extraDecel = light.decel - coast.decel;
console.log('Frein léger W :', {
  commande: light.command,
  décélération: light.decel.toFixed(3) + ' m/s²',
  surplusParRapportAuLâcher: extraDecel.toFixed(3) + ' m/s²',
  chargeAvant: light.front.toFixed(1) + ' N',
  surplusAvant: frontGain.toFixed(1) + ' N',
  rayon: light.radius.toFixed(1) + ' m',
  rayonSansW: coast.radius.toFixed(1) + ' m',
  chargeMinimale: light.minLoad.toFixed(1) + ' N'
});
assert.strictEqual(K.lightBrakeRatio, 0.15);
assert(Math.abs(light.command - 0.15) < 1e-9);
assert.strictEqual(coast.command, 0);
assert.strictEqual(full.command, 1);
assert.strictEqual(combined.command, 1, 'A et W ensemble ne doivent pas additionner les freins');
assert(light.finite && coast.finite && full.finite);
assert(extraDecel > 0.5 && extraDecel < 3, 'W doit ralentir légèrement, sans approcher le freinage d’urgence');
assert(frontGain > 60, 'W doit produire un transfert de charge avant net');
assert(light.front < full.front, 'W doit laisser moins de charge avant que A');
assert(light.radius < coast.radius * 0.95, 'W doit améliorer la rotation dans le scénario de virage');
assert(light.radius < full.radius, 'Le frein léger doit mieux tourner que le frein fort dans ce scénario');
assert(full.decel > light.decel * 2.5, 'A doit rester nettement plus fort que W');
assert(!light.locked, 'W ne doit pas bloquer les roues');
assert(light.minLoad >= K.minWheelLoad - 1e-6, 'Aucune roue ne doit passer sous sa charge minimale');

const stopped = Physics.createState(track, 0, 0);
for (let i = 0; i < 120; i++) Physics.step(stopped, { throttle: 0, brake: 0, lightBrake: 1, reverse: 0, steer: 0 }, DT, track);
assert(Math.abs(stopped.u) < 0.1 && !stopped.reverseActive, 'W à l’arrêt ne doit pas faire reculer');
Physics.step(stopped, { throttle: 0, brake: 0, lightBrake: 0, reverse: 0, steer: 0 }, DT, track);
assert.strictEqual(stopped.brakeCommand, 0, 'Relâcher W doit supprimer le frein léger');
console.log('PASS frein léger W: transfert avant réel, meilleure rotation, A prioritaire et arrêt sans marche arrière');
