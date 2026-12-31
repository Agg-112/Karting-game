const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');

function createHarness(withGame) {
  const listeners = {};
  const panelListeners = {};
  const timeouts = [];
  let interval = null;
  let intervalDelay = null;
  let pageFocus = true;
  let throttle = 0;
  const canvas = {
    id: 'game', tagName: 'CANVAS', focused: false,
    focus() { this.focused = true; box.document.activeElement = this; }
  };
  const output = { textContent: '' };
  const panel = {
    addEventListener(name, fn) { (panelListeners[name] || (panelListeners[name] = [])).push(fn); }
  };
  const elements = {
    game: canvas,
    'input-diagnostics': panel,
    'input-diagnostics-data': output,
    fps: { textContent: '60 FPS' },
    speed: { textContent: '000' },
    chrono: { textContent: '00:00.000' }
  };
  const box = {
    window: { addEventListener(name, fn) { (listeners[name] || (listeners[name] = [])).push(fn); } },
    document: {
      hidden: false,
      activeElement: canvas,
      hasFocus() { return pageFocus; },
      getElementById(id) { return elements[id] || null; }
    },
    setInterval(fn, delay) { interval = fn; intervalDelay = delay; return 1; },
    setTimeout(fn) { timeouts.push(fn); return timeouts.length; }
  };
  if (withGame) {
    box.Input = { state: () => ({ throttle, brake: 0, reverse: 0, steer: 0 }) };
    box.Game = {};
  }
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/input-diagnostics.js'), 'utf8'), box, { filename: 'input-diagnostics.js' });
  return {
    box, output, canvas,
    fireWindow(name, event = {}) { for (const fn of listeners[name] || []) fn(event); },
    firePanel(name) { for (const fn of panelListeners[name] || []) fn({}); },
    flushTimeouts() { while (timeouts.length) timeouts.shift()(); },
    refresh() { interval(); },
    setThrottle(value) { throttle = value; },
    setPageFocus(value) { pageFocus = value; },
    getIntervalDelay() { return intervalDelay; }
  };
}

const normal = createHarness(true);
assert.equal(normal.getIntervalDelay(), 250);
assert(normal.output.textContent.includes('keydown: 0'));
assert(normal.output.textContent.includes('Q=0'));
assert(normal.output.textContent.includes('Game chargé'));
normal.fireWindow('keydown', { key: 'q', code: 'KeyA' });
normal.setThrottle(1);
normal.flushTimeouts();
assert(normal.output.textContent.includes('keydown: 1'));
assert(normal.output.textContent.includes('touche: q'));
assert(normal.output.textContent.includes('code physique: KeyA'));
assert(normal.output.textContent.includes('Q=1'));
normal.fireWindow('keyup', { key: 'q', code: 'KeyA' });
normal.setThrottle(0);
normal.flushTimeouts();
assert(normal.output.textContent.includes('keyup: 1'));
assert(normal.output.textContent.includes('Q=0'));
normal.fireWindow('pointerdown');
assert(normal.output.textContent.includes('clics: 1'));
normal.firePanel('pointerdown');
assert.equal(normal.canvas.focused, true);
normal.setPageFocus(false);
normal.box.document.hidden = true;
normal.refresh();
assert(normal.output.textContent.includes('Focus page: false'));
assert(normal.output.textContent.includes('document caché: true'));
normal.fireWindow('error', { message: 'Erreur JavaScript test' });
assert(normal.output.textContent.includes('Erreur JavaScript test'));
normal.fireWindow('error', { target: { src: 'js/three.min.js' } });
assert(normal.output.textContent.includes('js/three.min.js'));
normal.fireWindow('unhandledrejection', { reason: new Error('Promesse test') });
assert(normal.output.textContent.includes('Promesse test'));

const broken = createHarness(false);
assert(broken.output.textContent.includes('Input absent'));
assert(broken.output.textContent.includes('Game absent'));
broken.fireWindow('keydown', { key: 'ArrowLeft', code: 'ArrowLeft' });
broken.flushTimeouts();
assert(broken.output.textContent.includes('keydown: 1'));
assert(broken.output.textContent.includes('touche: ArrowLeft'));
assert(broken.output.textContent.includes('Input absent'));

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert(html.includes('id="input-diagnostics"'));
assert(html.includes('js/input-diagnostics.js'));
assert(html.indexOf('id="input-diagnostics"') < html.indexOf('js/input-diagnostics.js'));
assert(html.indexOf('js/input-diagnostics.js') < html.indexOf('js/three.min.js'));
assert(html.indexOf('js/input-diagnostics.js') < html.indexOf('js/game.js'));
console.log('PASS diagnostic clavier visible: événements, focus, Input, FPS, erreurs et fonctionnement sans Game');
