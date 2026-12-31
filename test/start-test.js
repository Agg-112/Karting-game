const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = process.env.KART_ROOT || path.join(__dirname, '..');
function createHarness(audioError, updateError) {
  const listeners = { window: {}, document: {} };
  const rafs = [];
  const elements = {};
  function on(group, name, fn) { (listeners[group][name] || (listeners[group][name] = [])).push(fn); }
  function element(id) {
    if (!elements[id]) elements[id] = { id, style: {}, textContent: '', classList: { toggle() {} } };
    return elements[id];
  }
  const canvas = element('game');
  canvas.focused = false;
  canvas.focus = function () { this.focused = true; };
  element('fps').textContent = '— FPS';
  const track = { length: 100, count: 100, segment: 1, halfWidth: 4, wallDist: 6,
    pointAt(s) { return { x: s, y: 0, heading: 0 }; } };
  let renderedStarted = null, renderCount = 0, lastThrottle = null, audioCalls = 0, audioReady = false;
  const pauseStates = [];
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
      render(st, tr, timing, dt, opts) { renderedStarted = opts.started; renderCount++; } },
    Sound: { ensure() { audioCalls++; audioReady = true; if (audioError) throw new Error('Audio bloqué'); }, update() { if (audioReady && updateError) throw new Error('Update audio bloqué'); }, setPaused(value) { pauseStates.push(value); }, toggleMute() {} }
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
    pointerDown() { fire('window', 'pointerdown', {}); },
    visibility(hidden) { box.document.hidden = hidden; fire('document', 'visibilitychange', {}); },
    getStarted() { return renderedStarted; },
    getThrottle() { return lastThrottle; },
    getAudioCalls() { return audioCalls; },
    getRenderCount() { return renderCount; },
    getPauseStates() { return pauseStates.slice(); }
  };
}
let failures = 0;
function check(name, condition) { console.log((condition ? 'PASS ' : 'DEFAUT ') + name); if (!condition) failures++; }
const direct = createHarness(false, false);
direct.frameAt(0);
check('le jeu est actif dès la première frame sans touche', direct.getStarted() === true);
check('le canvas reçoit le focus à l’initialisation', direct.elements.game.focused === true);
check('la première frame est bien rendue', direct.getRenderCount() === 1);
const keyboard = createHarness(true, false);
keyboard.frameAt(0);
const keyboardError = keyboard.keyDown('q');
keyboard.frameAt(20);
keyboard.keyUp('q');
check('une erreur audio ne s’échappe pas du clavier', keyboardError === null);
check('Q reste transmis à la physique', keyboard.getThrottle() === 1);
check('le rendu continue après Q malgré la panne audio', keyboard.getRenderCount() >= 2);
const update = createHarness(false, true);
update.frameAt(0);
update.keyDown('q');
let updateFrameError = null;
try { update.frameAt(20); } catch (error) { updateFrameError = error; }
update.keyUp('q');
check('une panne de Sound.update ne stoppe pas la frame', updateFrameError === null);
check('le rendu continue malgré une panne de Sound.update', update.getRenderCount() >= 2);
const pointer = createHarness(false, false);
pointer.frameAt(0);
const audioBefore = pointer.getAudioCalls();
pointer.pointerDown();
check('un clic sur la scène initialise l’audio', pointer.getAudioCalls() === audioBefore + 1);
check('un clic sur la scène donne le focus au canvas', pointer.elements.game.focused === true);
const visibility = createHarness(false, false);
visibility.frameAt(0);
visibility.visibility(true);
visibility.visibility(false);
const visibilityKeyError = visibility.keyDown('q');
let visibilityFrameError = null;
try { visibility.frameAt(20); visibility.frameAt(40); } catch (error) { visibilityFrameError = error; }
visibility.keyUp('q');
check('Q accélère après un passage en arrière-plan puis au premier plan', visibilityKeyError === null && visibilityFrameError === null && visibility.getThrottle() === 1 && visibility.getRenderCount() >= 2);
check('le son reprend au retour au premier plan', visibility.getPauseStates().join(',') === 'true,false');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const renderSource = fs.readFileSync(path.join(root, 'js/render.js'), 'utf8');
check('aucun écran de démarrage dans le HTML', !html.includes('id="start"'));
check('ancien bouton de démarrage supprimé', !html.includes('CLIQUER ICI'));
check('le canvas peut recevoir le focus', html.includes('id="game" tabindex="0"'));
check('les diagnostics sont chargés avant le jeu', html.includes('<script src="js/diagnostics.js"></script>'));
check('le HUD tolère l’absence de l’ancien écran', renderSource.includes('if(start)start.classList.toggle'));
console.log(failures === 0 ? 'TOUS LES TESTS DE DÉMARRAGE DIRECT PASSENT' : failures + ' DEFAUT(S) DE DÉMARRAGE');
process.exit(failures ? 1 : 0);
