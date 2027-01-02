const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');
const Track = require('../js/track.js');
const Physics = require('../js/physics.js');
const Tutorial = require('../js/tutorial.js');
function createHarness() {
  const listeners = { window: {}, document: {} }, rafs = [], elements = {}, reads = [], writes = [], tutorialCalls = [];
  const metrics = { steps: 0, offTime: 0, anyOff: 0, walls: 0, brakeSteps: 0, throttleSteps: 0, finite: true };
  let latest = null, lastCommand = null, inputCalls = 0;
  function on(group, name, fn) { (listeners[group][name] || (listeners[group][name] = [])).push(fn); }
  function classList(initial) {
    const values = new Set(initial || []);
    return { toggle(name, force) { if (force === undefined) force = !values.has(name); if (force) values.add(name); else values.delete(name); }, contains(name) { return values.has(name); } };
  }
  function element(id) {
    if (!elements[id]) elements[id] = { id, style: {}, textContent: '', listeners: {}, classList: classList(id === 'start' ? ['show'] : []), addEventListener(name, fn) { this.listeners[name] = fn; } };
    return elements[id];
  }
  const canvas = element('game'); canvas.focus = function () { this.focused = true; };
  const circuit = element('circuit'); circuit.tagName = 'SELECT'; circuit.value = 'coastal';
  const kart = element('kart'); kart.tagName = 'SELECT'; kart.value = 'classic';
  const mode = element('mode'); mode.tagName = 'SELECT'; mode.value = 'course';
  const assist = element('assist'); assist.tagName = 'SELECT'; assist.value = 'normale';
  const startButton = element('start-button'); startButton.tagName = 'BUTTON';
  startButton.click = function () { if (this.listeners.click) this.listeners.click({ target: this }); };
  const pill = element('pill'); element('kart-specs'); element('mode-help'); element('fps');
  const document = { hidden: false, activeElement: null, getElementById: element,
    querySelector(selector) { return selector === '.pill' ? pill : null; }, addEventListener(name, fn) { on('document', name, fn); } };
  const physics = {
    KART: Physics.KART,
    selectKart(id) { Physics.selectKart(id); },
    setDrivingAssist(id) { Physics.setDrivingAssist(id); },
    kartProfiles() { return Physics.kartProfiles(); },
    createState(track, s, lateral) { return Physics.createState(track, s, lateral); },
    step(st, cmd, dt, track) {
      lastCommand = cmd;
      Physics.step(st, cmd, dt, track);
      const speed = Math.hypot(st.u, st.v), beta = Math.atan2(st.v, st.u);
      metrics.steps++;
      metrics.finite = metrics.finite && [st.x, st.y, st.heading, st.u, st.v, st.r, st.rpm].every(Number.isFinite);
      if (st.allWheelsOff) metrics.offTime += dt;
      if (st.offTrack) metrics.anyOff += dt;
      if (st.wall) metrics.walls++;
      if (cmd.brake > 0) metrics.brakeSteps++;
      if (cmd.throttle > 0) metrics.throttleSteps++;
      if (Math.abs(beta) > Math.PI / 4 && speed > 2) metrics.firstSpin = metrics.firstSpin || metrics.steps * dt;
    }
  };
  const box = {
    console,
    Track: { build(id) { return Track.build(id); } }, Physics: physics,
    Tutorial: { create(track, K, id) { const bot = Tutorial.create(track, K, id); tutorialCalls.push({ id, mass: K.mass, maxRPM: K.maxRPM, points: bot.line.length }); return bot; } },
    window: { addEventListener(name, fn) { on('window', name, fn); } }, document,
    requestAnimationFrame(fn) { rafs.push(fn); return rafs.length; },
    localStorage: { getItem(key) { reads.push(key); return null; }, setItem(key, value) { writes.push([key, value]); } },
    Input: { init() {}, state() {
      inputCalls++;
      if (element('start').classList.contains('show')) return { throttle: 0, brake: 0, lightBrake: 0, reverse: 0, steer: 0 };
      if (mode.value === 'tutoriel') throw new Error('Le clavier joueur ne doit pas être lu pendant le tutoriel');
      return { throttle: 1, brake: 0, lightBrake: 0, reverse: 0, steer: 0 };
    } },
    Sound: { ensure() {}, update() {}, setPaused() {}, toggleMute() {} },
    Render: { init() {}, build() {}, makeKart() {}, disposeKart() {}, setPaused() {}, toggleCamera() {},
      render(st, track, timing, dt, opts) { latest = { st, timing, opts }; } }
  };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/game.js'), 'utf8'), box, { filename: 'game.js' });
  function fire(group, name) { for (const fn of listeners[group][name] || []) fn({}); }
  fire('window', 'DOMContentLoaded');
  return { elements, reads, writes, tutorialCalls, metrics, pill,
    frameAt(t) { const fn = rafs.shift(); if (!fn) throw new Error('Image attendue absente'); fn(t); },
    clickStart() { startButton.click(); },
    changeMode(id) { mode.value = id; mode.listeners.change(); },
    changeKart(id) { kart.value = id; kart.listeners.change(); },
    getLatest() { return latest; }, getLastCommand() { return lastCommand; }, getInputCalls() { return inputCalls; } };
}
const tutorial = createHarness();
assert.strictEqual(tutorial.tutorialCalls.length, 0, 'le mode Course ne construit pas de bot');
assert.strictEqual(tutorial.elements['start-button'].textContent, 'DÉPART');
const readsBeforeTutorial = tutorial.reads.length;
tutorial.changeMode('tutoriel');
tutorial.changeKart('sprint');
assert.strictEqual(tutorial.reads.length, readsBeforeTutorial, 'le tutoriel ne charge pas les records joueur');
assert.strictEqual(tutorial.tutorialCalls.length, 2);
assert.deepStrictEqual(tutorial.tutorialCalls[tutorial.tutorialCalls.length - 1], { id: 'sprint', mass: 190, maxRPM: 12500, points: 720 });
assert.strictEqual(tutorial.elements['start-button'].textContent, 'LANCER LE TUTORIEL');
assert(tutorial.pill.textContent.includes('TUTORIEL BOT SPRINT'), tutorial.pill.textContent);
assert(tutorial.elements['mode-help'].textContent.includes('aucun record'));
tutorial.clickStart();
let clock = 0;
while ((!tutorial.getLatest() || tutorial.getLatest().timing.lap < 2) && clock < 120000) {
  clock += 1000 / 60;
  tutorial.frameAt(clock);
}
const latest = tutorial.getLatest();
assert(latest && latest.timing.lap === 2, 'le bot doit terminer un tour dans la vraie boucle');
assert(Number.isFinite(latest.timing.last) && latest.timing.last > 30 && latest.timing.last < 120, String(latest.timing.last));
assert.strictEqual(latest.timing.best, null, 'aucun record ne doit être affecté au bot');
assert.strictEqual(tutorial.writes.length, 0, 'aucune écriture localStorage pendant le tutoriel');
assert.strictEqual(latest.opts.tutorial, true);
assert(latest.opts.tutorialLine && latest.opts.tutorialLine.length === 720, 'la trajectoire doit être transmise à la minimap');
assert.strictEqual(tutorial.metrics.offTime, 0);
assert.strictEqual(tutorial.metrics.anyOff, 0);
assert.strictEqual(tutorial.metrics.walls, 0);
assert.strictEqual(tutorial.metrics.firstSpin, undefined);
assert(tutorial.metrics.finite && tutorial.metrics.brakeSteps > 0 && tutorial.metrics.throttleSteps > 0);
console.log(JSON.stringify({ mode: 'tutoriel', kart: 'sprint', lapTime: latest.timing.last, best: latest.timing.best,
  writes: tutorial.writes.length, inputCalls: tutorial.getInputCalls(), metrics: tutorial.metrics, tutorialCalls: tutorial.tutorialCalls }, null, 2));
console.log('PASS tutoriel dans game.js: kart du menu, clavier ignoré, ligne transmise et aucun record écrit');
const course = createHarness();
course.clickStart();
for (let i = 0; i < 12; i++) course.frameAt(i * 1000 / 60);
assert.strictEqual(course.tutorialCalls.length, 0);
assert(course.getInputCalls() > 0, 'le mode Course doit lire le clavier');
assert.strictEqual(course.getLastCommand().throttle, 1);
assert.strictEqual(course.getLatest().opts.tutorialLine, null);
assert.strictEqual(course.getLatest().opts.tutorial, false);
console.log('PASS mode Course inchangé: clavier joueur actif et aucun bot construit');
Physics.selectKart('classic');
Physics.setDrivingAssist('normale');
