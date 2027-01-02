const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');

function createHarness() {
  const listeners = { window: {}, document: {} }, rafs = [], elements = {};
  const buildCalls = [], selectCalls = [], assistCalls = [], storageReads = [], pauseStates = [];
  let callbacks = null, renderedStarted = null, lastThrottle = null, createCalls = 0, audioCalls = 0;
  function on(group, name, fn) { (listeners[group][name] || (listeners[group][name] = [])).push(fn); }
  function classList(initial) {
    const values = new Set(initial || []);
    return {
      toggle(name, force) { if (force === undefined) force = !values.has(name); if (force) values.add(name); else values.delete(name); return force; },
      add(name) { values.add(name); }, remove(name) { values.delete(name); }, contains(name) { return values.has(name); }
    };
  }
  function element(id) {
    if (!elements[id]) elements[id] = { id, style: {}, textContent: '', classList: classList(id === 'start' ? ['show'] : []), listeners: {},
      addEventListener(name, fn) { this.listeners[name] = fn; } };
    return elements[id];
  }
  const canvas = element('game'); canvas.focus = function () { this.focused = true; };
  const circuit = element('circuit'); circuit.tagName = 'SELECT'; circuit.value = 'nurburgring';
  const kart = element('kart'); kart.tagName = 'SELECT'; kart.value = 'classic';
  const mode = element('mode'); mode.tagName = 'SELECT'; mode.value = 'course';
  const assist = element('assist'); assist.tagName = 'SELECT'; assist.value = 'facile';
  const startButton = element('start-button'); startButton.tagName = 'BUTTON';
  startButton.click = function () { if (this.listeners.click) this.listeners.click({ target: this }); };
  element('kart-specs'); element('fps');
  const document = { hidden: false, activeElement: null, getElementById: element, querySelector: () => null,
    addEventListener: (name, fn) => on('document', name, fn) };
  circuit.focus = kart.focus = function () { document.activeElement = this; };
  const track = { length: 100, count: 100, segment: 1, halfWidth: 4, wallDist: 6, name: 'Circuit',
    pointAt: s => ({ x: s, y: 0, heading: 0 }) };
  const physics = {
    selectKart(id) { selectCalls.push(id); },
    setDrivingAssist(id) { assistCalls.push(id); },
    kartProfiles: () => ({ classic: { mass: 210, powerScale: 1, topSpeedScale: 1, gripScale: 1, brakingScale: 1, stabilityScale: 1 },
      sprint: { mass: 190, powerScale: 1, topSpeedScale: 1.04, gripScale: 1, brakingScale: .96, stabilityScale: 1 },
      endurance: { mass: 225, powerScale: .93, topSpeedScale: .96, gripScale: 1.08, brakingScale: 1.08, stabilityScale: 1.12 } }),
    createState(_track, s) { createCalls++; return { x: s, y: 0, heading: 0, u: 0, v: 0, r: 0, steer: 0, rpm: 2400, s, lateral: 0,
      allWheelsOff: false, offTrack: false, wheelOff: [false, false, false, false], wheelSlip: [0, 0, 0, 0] }; },
    step(st, cmd) { lastThrottle = cmd.throttle; }
  };
  const box = { console: { warn() {}, log() {} }, Track: { build(id) { buildCalls.push(id); return track; } }, Physics: physics,
    window: { addEventListener: (name, fn) => on('window', name, fn) }, document,
    requestAnimationFrame: fn => { rafs.push(fn); return rafs.length; },
    localStorage: { getItem(key) { storageReads.push(key); return null; }, setItem() {} },
    Render: { init() {}, build() {}, makeKart() {}, disposeKart() {}, setPaused(v) { pauseStates.push(['render', v]); }, toggleCamera() {},
      render(st, tr, timing, dt, opts) { renderedStarted = opts.started; element('start').classList.toggle('show', !opts.started); } },
    Sound: { ensure() { audioCalls++; }, update() {}, setPaused(v) { pauseStates.push(['sound', v]); }, toggleMute() {} } };
  vm.createContext(box);
  for (const file of ['input.js', 'game.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), box, { filename: file });
  function fire(group, name, event = {}) { for (const fn of listeners[group][name] || []) fn(event); }
  fire('window', 'DOMContentLoaded');
  return { elements, rafs, buildCalls, selectCalls, assistCalls, storageReads, pauseStates,
    frameAt(t) { const fn = rafs.shift(); if (!fn) throw new Error('Image attendue absente'); fn(t); },
    keyDown(key, target) { const event = { key, target, repeat: false, metaKey: false, ctrlKey: false, altKey: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; fire('document', 'keydown', event); fire('window', 'keydown', event); return event; },
    keyUp(key) { fire('window', 'keyup', { key }); },
    clickStart() { startButton.click(); },
    changeCircuit(id) { circuit.value = id; circuit.listeners.change(); },
    changeKart(id) { kart.value = id; kart.listeners.change(); },
    changeMode(id) { mode.value = id; mode.listeners.change(); },
    changeAssist(id) { assist.value = id; assist.listeners.change(); },
    getStarted() { return renderedStarted; }, getThrottle() { return lastThrottle; },
    getCreateCalls() { return createCalls; }, getAudioCalls() { return audioCalls; },
    focusCircuit() { document.activeElement = circuit; },
    menuShown() { return element('start').classList.contains('show'); }
  };
}

let failures = 0;
function check(name, condition, detail) { console.log((condition ? 'PASS ' : 'DEFAUT ') + name + (detail ? ' — ' + detail : '')); if (!condition) failures++; }
function startDefault(h) { h.frameAt(0); h.clickStart(); h.frameAt(20); }

{
  const h = createHarness();
  h.frameAt(0); h.keyDown('q'); h.frameAt(20); h.keyUp('q');
  check('Q ne contourne pas le menu', h.getStarted() === false && h.getThrottle() === 0);
  h.focusCircuit();
  const arrow = h.keyDown('ArrowDown', h.elements.circuit); h.keyUp('ArrowDown');
  check('les flèches restent natives dans les sélecteurs', arrow.defaultPrevented === false);
  h.changeCircuit('coastal'); h.changeKart('sprint');
  check('la sélection configure le circuit et le kart', h.buildCalls.includes('coastal') && h.selectCalls.includes('sprint'), JSON.stringify({ builds: h.buildCalls, karts: h.selectCalls }));
  check('le menu applique le mode Facile par défaut', h.assistCalls.length > 0 && h.assistCalls[0] === 'facile', JSON.stringify(h.assistCalls));
  h.changeAssist('normale');
  check('le sélecteur change le mode de conduite', h.assistCalls[h.assistCalls.length - 1] === 'normale', JSON.stringify(h.assistCalls));
  check('le record est séparé par circuit et kart', h.storageReads.includes('kart-trainer-best-v1:coastal:sprint'), JSON.stringify(h.storageReads));
  h.clickStart();
  check('DÉPART masque immédiatement le menu', !h.menuShown());
  h.frameAt(40); h.keyDown('q'); h.frameAt(60); h.keyUp('q');
  check('DÉPART puis Q lance la course', h.getStarted() === true && h.getThrottle() === 1 && h.getAudioCalls() === 1);
}
{
  const h = createHarness(), reads = h.storageReads.length;
  check('le menu démarre en Course libre', h.elements['start-button'].textContent === 'DÉPART');
  h.changeMode('tutoriel');
  check('le sélecteur affiche le départ du tutoriel', h.elements['start-button'].textContent === 'LANCER LE TUTORIEL');
  check('le tutoriel explique l’absence de record', h.elements['mode-help'].textContent.includes('aucun record'));
  check('le tutoriel ne charge pas les records', h.storageReads.length === reads, JSON.stringify(h.storageReads));
  h.changeMode('course');
  check('le retour Course rétablit DÉPART et les records', h.elements['start-button'].textContent === 'DÉPART' && h.storageReads.length > reads);
}
{
  const h = createHarness(); h.frameAt(0); h.keyDown('Enter'); h.frameAt(20);
  check('Entrée confirme le menu', h.getStarted() === true && !h.menuShown());
}
{
  const h = createHarness(); startDefault(h);
  h.keyDown('Escape'); h.keyUp('Escape');
  check('Échap conserve la pause et ne rouvre pas le menu', h.pauseStates.some(x => x[0] === 'sound' && x[1] === true) && h.menuShown() === false && h.getStarted() === true, JSON.stringify(h.pauseStates));
  h.frameAt(40);
  check('la pause Échap arrête la boucle', h.rafs.length === 0, String(h.rafs.length));
  h.keyDown('Escape'); h.keyUp('Escape');
  check('Échap reprend la course', h.pauseStates[h.pauseStates.length - 1][1] === false && h.rafs.length === 1 && !h.menuShown());
}
{
  const h = createHarness(); startDefault(h);
  const before = h.getCreateCalls(); h.keyDown('r'); h.keyUp('r');
  check('R réinitialise sans ouvrir le menu', h.getCreateCalls() === before + 1 && h.getStarted() === true && !h.menuShown(), 'créations ' + before + ' -> ' + h.getCreateCalls());
}
console.log(failures === 0 ? 'TOUS LES CONTROLES DU MENU PASSENT' : failures + ' DEFAUT(S) DU MENU');
process.exit(failures ? 1 : 0);
