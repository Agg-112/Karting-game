const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = process.env.KART_ROOT || path.join(__dirname, '..');
const listeners = { window: {}, document: {} };
const rafs = [];
const pauseStates = [];
const renderPauseStates = [];
function on(group, name, fn) { (listeners[group][name] || (listeners[group][name] = [])).push(fn); }
function run(file, box) { vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), box, { filename: file }); }
const track = { length: 100, count: 100, segment: 1, halfWidth: 4, wallDist: 6,
  pointAt(s) { return { x: s, y: 0, heading: 0 }; } };
const physics = {
  createState(_track, s) { return { x: s, y: 0, heading: 0, u: 0, v: 0, r: 0, steer: 0, rpm: 2400, s, lateral: 0, allWheelsOff: false, offTrack: false, wheelOff: [false, false, false, false], wheelSlip: [0, 0, 0, 0] }; },
  step() {}
};
const box = {
  console,
  Track: { build: () => track }, Physics: physics,
  window: { addEventListener: (name, fn) => on('window', name, fn) },
  document: { hidden: false, getElementById: () => ({}), addEventListener: (name, fn) => on('document', name, fn) },
  requestAnimationFrame: fn => { rafs.push(fn); return rafs.length; },
  localStorage: { getItem: () => null, setItem() {} },
  Render: { init() {}, build() {}, makeKart() {}, setPaused(v) { renderPauseStates.push(v); }, render() {}, toggleCamera() {} },
  Sound: { ensure() {}, update() {}, setPaused(v) { pauseStates.push(v); }, toggleMute() {} }
};
vm.createContext(box);
run('input.js', box);
run('game.js', box);
function fire(group, name, event = {}) { for (const fn of listeners[group][name] || []) fn(event); }
fire('window', 'DOMContentLoaded');
let clock = 0;
function nextFrame() { const fn = rafs.shift(); assert(fn, 'image attendue absente'); fn(clock += 1000 / 60); }
nextFrame();
function key(key) {
  const event = { key, repeat: false, metaKey: false, ctrlKey: false, altKey: false, preventDefault() {} };
  fire('document', 'keydown', event);
  fire('window', 'keydown', event);
  fire('window', 'keyup', event);
}
key('p');
nextFrame();
assert.equal(pauseStates[pauseStates.length - 1], true);
key('p');
console.log('États sound après deux appuis :', pauseStates);
console.log('États render après deux appuis :', renderPauseStates);
console.log('Images en file après le deuxième appui :', rafs.length);
nextFrame();
console.log('Images en file après consumption :', rafs.length);
assert.equal(pauseStates[pauseStates.length - 1], false, 'le deuxième appui doit reprendre le jeu');
assert.equal(renderPauseStates[renderPauseStates.length - 1], false);
assert(rafs.length > 0, 'la boucle doit continuer après reprise');
console.log('PASS pause navigateur : pause puis reprise avec un seul gestionnaire');
key('p');
assert.equal(pauseStates[pauseStates.length - 1], true);
assert.equal(rafs.length, 1);
key('p');
assert.equal(pauseStates[pauseStates.length - 1], false);
assert.equal(rafs.length, 1, 'une reprise rapide ne doit pas doubler la boucle');
nextFrame();
assert.equal(pauseStates[pauseStates.length - 1], false);
assert.equal(rafs.length, 1);
console.log('PASS pause rapide : aucune boucle requestAnimationFrame dupliquée');
key('p');
box.document.hidden = true;
fire('document', 'visibilitychange');
box.document.hidden = false;
fire('document', 'visibilitychange');
assert.equal(pauseStates[pauseStates.length - 1], true, 'le retour au premier plan ne doit pas annuler une pause manuelle');
assert.equal(renderPauseStates[renderPauseStates.length - 1], true);
key('p');
assert.equal(pauseStates[pauseStates.length - 1], false);
nextFrame();
assert.equal(rafs.length, 1);
console.log('PASS pause manuelle préservée après un passage en arrière-plan');
