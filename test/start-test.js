const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');
function createHarness(audioError, updateError) {
  const listeners = { window: {}, document: {} };
  const rafs = [];
  const elements = {};
  function on(group, name, fn) { (listeners[group][name] || (listeners[group][name] = [])).push(fn); }
  function classList(initial) {
    const values = new Set(initial);
    return {
      toggle(name, force) { if (force === undefined) force = !values.has(name); if (force) values.add(name); else values.delete(name); return force; },
      contains(name) { return values.has(name); }
    };
  }
  function element(id) {
    if (!elements[id]) elements[id] = { id, style: {}, textContent: '', classList: classList(id === 'start' ? ['show'] : []) };
    return elements[id];
  }
  const canvas = element('game');
  canvas.focused = false;
  canvas.focus = function () { this.focused = true; };
  const start = element('start');
  start.listeners = {};
  start.addEventListener = function (name, fn) { this.listeners[name] = fn; };
  element('fps').textContent = '— FPS';
  const track = { length: 100, count: 100, segment: 1, halfWidth: 4, wallDist: 6,
    pointAt(s) { return { x: s, y: 0, heading: 0 }; } };
  let renderedStarted = null, lastThrottle = null, audioCalls = 0, audioReady = false;
  const physics = {
    createState(_track, s) { return { x: s, y: 0, heading: 0, u: 0, v: 0, r: 0, steer: 0, rpm: 2400, s, lateral: 0, allWheelsOff: false, offTrack: false, wheelOff: [false, false, false, false], wheelSlip: [0, 0, 0, 0] }; },
    step(st, cmd) { lastThrottle = cmd.throttle; }
  };
  const box = {
    console: { warn() {}, log() {} },
    Track: { build: () => track }, Physics: physics,
    window: { addEventListener: (name, fn) => on('window', name, fn) },
    document: { hidden: false, getElementById: element, addEventListener: (name, fn) => on('document', name, fn) },
    requestAnimationFrame: fn => { rafs.push(fn); return rafs.length; },
    localStorage: { getItem: () => null, setItem() {} },
    Render: { init() {}, build() {}, makeKart() {}, setPaused() {}, toggleCamera() {},
      render(st, tr, timing, dt, opts) { renderedStarted = opts.started; start.classList.toggle('show', !opts.started); } },
    Sound: { ensure() { audioCalls++; audioReady = true; if (audioError) throw new Error('Audio bloqué'); }, update() { if (audioReady && updateError) throw new Error('Update audio bloqué'); }, setPaused() {}, toggleMute() {} }
  };
  vm.createContext(box);
  for (const file of ['input.js', 'game.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), box, { filename: file });
  function fire(group, name, event = {}) { for (const fn of listeners[group][name] || []) fn(event); }
  fire('window', 'DOMContentLoaded');
  return {
    elements, rafs,
    frameAt(t) { const fn = rafs.shift(); if (!fn) throw new Error('Image attendue absente'); fn(t); },
    keyDown(key) {
      const event = { key, repeat: false, metaKey: false, ctrlKey: false, altKey: false, preventDefault() {} };
      try { fire('document', 'keydown', event); fire('window', 'keydown', event); } catch (caught) { return caught; }
      return null;
    },
    keyUp(key) { fire('window', 'keyup', { key }); },
    clickStart() { if (!start.listeners.click) return false; start.listeners.click({ target: start }); return true; },
    getStarted() { return renderedStarted; },
    getThrottle() { return lastThrottle; },
    getAudioCalls() { return audioCalls; }
  };
}
let failures = 0;
function check(name, condition) { console.log((condition ? 'PASS ' : 'DEFAUT ') + name); if (!condition) failures++; }
const keyboard = createHarness(true);
keyboard.frameAt(0);
const keyboardError = keyboard.keyDown('q');
keyboard.frameAt(20);
keyboard.keyUp('q');
check('une erreur audio ne s’échappe pas du clavier', keyboardError === null);
check('Q démarre même si l’audio est bloqué', keyboard.getStarted() === true);
check('le voile de départ est masqué après Q', !keyboard.elements.start.classList.contains('show'));
check('Q atteint la physique', keyboard.getThrottle() === 1);
const click = createHarness(false);
click.frameAt(0);
const clicked = click.clickStart();
click.frameAt(20);
check('un clic de démarrage est disponible', clicked);
check('le clic démarre le jeu', click.getStarted() === true);
check('le clic masque le voile', !click.elements.start.classList.contains('show'));
check('le clic donne le focus au canvas', click.elements.game.focused === true);
check('le clic initialise l’audio une fois', click.getAudioCalls() === 1);
const update = createHarness(false, true);
update.frameAt(0);
update.keyDown('q');
let updateFrameError = null;
try { update.frameAt(20); } catch (error) { updateFrameError = error; }
update.keyUp('q');
check('une panne de Sound.update ne stoppe pas la frame', updateFrameError === null);
check('le rendu masque le voile malgré une panne de Sound.update', update.getStarted() === true && !update.elements.start.classList.contains('show'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
check('le bouton de démarrage est présent', html.includes('<button type="button" class="cta">'));
check('le canvas peut recevoir le focus', html.includes('id="game" tabindex="0"'));
check('les diagnostics sont chargés avant le jeu', html.includes('<script src="js/diagnostics.js"></script>'));
console.log(failures === 0 ? 'TOUS LES TESTS DE DÉMARRAGE PASSENT' : failures + ' DEFAUT(S) DE DÉMARRAGE');
process.exit(failures ? 1 : 0);
