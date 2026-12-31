const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const listeners = {};
const panel = { hidden: true, textContent: '' };
const box = {
  window: { addEventListener: (name, fn) => { listeners[name] = fn; } },
  document: { getElementById: id => id === 'fatal' ? panel : null }
};
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/diagnostics.js'), 'utf8'), box);
listeners.error({ message: 'Erreur JavaScript test' });
assert.equal(panel.hidden, false);
assert.equal(panel.textContent, 'Erreur de démarrage : Erreur JavaScript test');
panel.hidden = true;
listeners.error({});
assert.equal(panel.hidden, true, 'une erreur de ressource sans message ne doit pas masquer le jeu');
listeners.unhandledrejection({ reason: new Error('Promesse test') });
assert.equal(panel.hidden, false);
assert.equal(panel.textContent, 'Erreur de démarrage : Promesse test');
console.log('PASS diagnostics: erreurs JavaScript et promesses affichées sans faux positif de ressource');
