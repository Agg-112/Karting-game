const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');
const listeners = { window: {}, document: {} };
const rafs = [];
const fpsElement = { textContent: '— FPS' };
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
  document: { hidden: false, getElementById: id => id === 'fps' ? fpsElement : {}, addEventListener: (name, fn) => on('document', name, fn) },
  requestAnimationFrame: fn => { rafs.push(fn); return rafs.length; },
  localStorage: { getItem: () => null, setItem() {} },
  Render: { init() {}, build() {}, makeKart() {}, setPaused() {}, render() {}, toggleCamera() {} },
  Sound: { ensure() {}, update() {}, setPaused() {}, toggleMute() {} }
};
vm.createContext(box);
run('input.js', box);
run('game.js', box);
function fire(group, name, event = {}) { for (const fn of listeners[group][name] || []) fn(event); }
fire('window', 'DOMContentLoaded');
function frameAt(t) { const fn = rafs.shift(); assert(fn, 'image attendue absente'); fn(t); }
function key(key) {
  const event = { key, repeat: false, metaKey: false, ctrlKey: false, altKey: false, preventDefault() {} };
  fire('document', 'keydown', event);
  fire('window', 'keydown', event);
  fire('window', 'keyup', event);
}
for (let i = 0; i <= 10; i++) {
  frameAt(i * 50);
  if (i === 5) assert.equal(fpsElement.textContent, '— FPS', 'aucune valeur avant 500 ms');
}
assert.equal(fpsElement.textContent, '20 FPS');
key('p');
assert.equal(fpsElement.textContent, '— FPS');
frameAt(550);
assert.equal(rafs.length, 0);
assert.equal(fpsElement.textContent, '— FPS');
key('p');
assert.equal(fpsElement.textContent, '— FPS');
for (let i = 0; i <= 10; i++) frameAt(600 + i * 100);
assert.equal(fpsElement.textContent, '10 FPS');
console.log('PASS fps: mesure à 500 ms, 20 puis 10 FPS et réinitialisation pendant la pause');
