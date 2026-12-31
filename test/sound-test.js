const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const source = fs.readFileSync(path.join(__dirname, '../js/sound.js'), 'utf8');
function load(flags = {}) {
  const warnings = [];
  function param() {
    return { value: 0, setTargetAtTime() { if (flags.param) throw new Error('Paramètre audio bloqué'); } };
  }
  function node() {
    return { gain: param(), frequency: param(), connect() {}, start() { if (flags.start) throw new Error('Oscillateur bloqué'); } };
  }
  class FakeAudioContext {
    constructor() {
      if (flags.failConstructor) throw new Error('AudioContext bloqué');
      this.state = flags.suspended ? 'suspended' : 'running';
      this.currentTime = 0;
      this.destination = {};
      this.resumeCaught = false;
      FakeAudioContext.last = this;
    }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createOscillator() { return node(); }
    resume() {
      const context = this;
      if (flags.resumeThrow) throw new Error('Reprise bloquée');
      return { catch(fn) { context.resumeCaught = true; fn(new Error('Reprise refusée')); } };
    }
    close() { return Promise.resolve(); }
  }
  const box = { console: { warn(...args) { warnings.push(args); } }, window: { AudioContext: FakeAudioContext } };
  vm.createContext(box);
  vm.runInContext(source, box, { filename: 'sound.js' });
  return { Sound: box.Sound, FakeAudioContext, warnings };
}
function exercise(Sound) {
  assert.doesNotThrow(() => Sound.ensure());
  assert.doesNotThrow(() => Sound.update(6000, 1, 20));
  assert.doesNotThrow(() => Sound.setPaused(true));
  assert.doesNotThrow(() => Sound.setPaused(false));
  assert.doesNotThrow(() => Sound.toggleMute());
}
for (const flags of [{ failConstructor: true }, { start: true }, { param: true }, { resumeThrow: true, suspended: true }]) {
  const { Sound } = load(flags);
  exercise(Sound);
}
const normal = load();
exercise(normal.Sound);
const resumed = load({ suspended: true });
resumed.Sound.ensure();
resumed.Sound.ensure();
assert.equal(resumed.FakeAudioContext.last.resumeCaught, true, 'la promesse de reprise doit être interceptée');
console.log('PASS sound: constructeur, oscillateurs, paramètres, reprise et fonctionnement normal sans bloquer le jeu');
