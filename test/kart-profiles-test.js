const assert = require('assert');
const Physics = require('../js/physics.js');
const DT = 1 / 120;
const open = { length: 1e9, count: 5e8, halfWidth: 1e6, wallDist: 1e9, segment: 2,
  pointAt: s => ({ x: s, y: 0, heading: 0 }),
  nearest: (x, y) => ({ index: Math.floor(x / 2), s: x, lateral: y, heading: 0 }) };

function measure(id) {
  Physics.selectKart(id);
  const st = Physics.createState(open, 0, 0);
  let top = 0, t60 = null;
  for (let i = 0; i < 120 * 40; i++) {
    Physics.step(st, { throttle: 1, brake: 0, lightBrake: 0, reverse: 0, steer: 0 }, DT, open);
    const kmh = st.u * 3.6;
    top = Math.max(top, kmh);
    if (t60 === null && kmh >= 60) t60 = i * DT;
  }
  return { id, top, t60, rpm: st.rpm, mass: Physics.KART.mass,
    muFront: Physics.KART.muFront, muRear: Physics.KART.muRear,
    brakeMax: Physics.KART.brakeMax, yawDamping: Physics.KART.yawDamping };
}

const classic = measure('classic');
const sprint = measure('sprint');
const endurance = measure('endurance');
const restored = measure('classic');
console.log(JSON.stringify({ classic, sprint, endurance }, null, 2));
assert.strictEqual(classic.mass, 210);
assert.strictEqual(sprint.mass, 190);
assert.strictEqual(endurance.mass, 225);
assert(sprint.t60 < classic.t60, 'Sprint doit accélérer plus fort');
assert(endurance.t60 > classic.t60, 'Endurance doit accélérer moins fort');
assert(Math.abs(classic.t60 - 6.75) < 0.2, 'le Classique doit conserver son accélération de référence');
const sprintRatio = sprint.top / classic.top;
const enduranceRatio = endurance.top / classic.top;
assert(sprintRatio > 1.02 && sprintRatio < 1.10, 'la vitesse Sprint doit être supérieure d’environ 4 %: ' + sprintRatio);
assert(enduranceRatio > 0.90 && enduranceRatio < 0.98, 'la vitesse Endurance doit être inférieure d’environ 4 %: ' + enduranceRatio);
assert.strictEqual(sprint.muFront, 1.45);
assert.strictEqual(sprint.muRear, 1.65);
assert.strictEqual(sprint.brakeMax, 2200 * 0.96);
assert.strictEqual(sprint.yawDamping, 10);
assert.strictEqual(endurance.muFront, 1.45 * 1.08);
assert.strictEqual(endurance.brakeMax, 2200 * 1.08);
assert.strictEqual(endurance.yawDamping, 10 * 1.12);
assert.deepStrictEqual(restored, classic, 'revenir au Classique doit restaurer tous les paramètres');
Physics.selectKart('inconnu');
assert.strictEqual(Physics.activeKart, 'classic');
assert.strictEqual(Physics.KART.mass, 210);
Physics.selectKart('classic');
console.log('PASS profils de karts: masses, accélérations, vitesses maximales, grip, freinage et restauration');
