const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../TEST-CLAVIER.html'), 'utf8');

assert(!/<script\b[^>]*\bsrc\s*=/i.test(html), 'le test minimal ne doit charger aucun script externe');
assert(!/<canvas\b/i.test(html), 'le test minimal ne doit contenir aucun canvas');
assert(!/https?:\/\//i.test(html), 'le test minimal ne doit contacter aucune ressource réseau');
assert(html.includes('onclick="this.textContent=\'BOUTON NATIF CLIQUÉ\''), 'le bouton natif doit avoir son propre gestionnaire inline');
assert(html.includes('oninput="document.getElementById(\'nativeValue\').textContent=this.value"'), 'le champ natif doit afficher sa valeur sans dépendre des compteurs');
assert(html.includes('background:#fff'), 'le test minimal doit avoir un fond blanc distinct de l’écran bleu du jeu');

const source = html.match(/<script>([\s\S]*?)<\/script>/i);
assert(source, 'le script inline des compteurs doit être présent');
const listeners = { window: {}, button: {}, input: {} };
function on(group, name, fn) { (listeners[group][name] || (listeners[group][name] = [])).push(fn); }
function element(id) {
  return {
    id,
    tagName: id === 'nativeInput' ? 'INPUT' : 'BUTTON',
    style: {},
    textContent: '',
    value: '',
    addEventListener(name, fn) { on(id === 'nativeButton' ? 'button' : 'input', name, fn); }
  };
}
const elements = {
  nativeButton: element('nativeButton'),
  nativeInput: element('nativeInput'),
  results: element('results'),
  nativeValue: element('nativeValue')
};
const box = {
  window: { addEventListener(name, fn) { on('window', name, fn); } },
  document: {
    activeElement: elements.nativeButton,
    hasFocus() { return true; },
    getElementById(id) { return elements[id] || null; }
  }
};
vm.createContext(box);
vm.runInContext(source[1], box, { filename: 'TEST-CLAVIER-inline.js' });
function fire(group, name, event = {}) { for (const fn of listeners[group][name] || []) fn(event); }

assert(elements.results.textContent.includes('keydown : 0, keyup : 0'));
fire('button', 'click');
fire('window', 'click');
fire('window', 'pointerdown');
assert(elements.results.textContent.includes('Clics sur le bouton : 1'));
assert(elements.results.textContent.includes('Clics reçus par window : 1'));
assert(elements.results.textContent.includes('pointerdown reçus par window : 1'));
fire('window', 'keydown', { key: 'q', code: 'KeyA' });
fire('window', 'keyup', { key: 'q', code: 'KeyA' });
assert(elements.results.textContent.includes('keydown : 1, keyup : 1'));
assert(elements.results.textContent.includes('Dernière touche : q | code physique : KeyA'));
elements.nativeInput.value = 'q';
fire('input', 'input');
assert(elements.results.textContent.includes('Événements input du champ : 1'));
console.log('PASS test minimal autonome: bouton natif, champ natif, clics, pointerdown, clavier et input sans ressource externe');
