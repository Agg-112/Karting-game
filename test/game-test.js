const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const Track = require('../js/track.js');
const Physics = require('../js/physics.js');

function loadScript(sandbox, name) {
  const file = path.join(__dirname, '../js', name);
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: name });
}

{
  const listeners = {};
  const sandbox = { window: { addEventListener: (name, fn) => { listeners[name] = fn; } } };
  vm.createContext(sandbox);
  loadScript(sandbox, 'input.js');
  sandbox.Input.init({});
  const event = (key, metaKey = false) => ({
    key, metaKey, ctrlKey: false, altKey: false, repeat: false, preventDefault() {}
  });
  listeners.keydown(event('q'));
  listeners.keydown(event('a'));
  listeners.keydown(event('z'));
  listeners.keydown(event('ArrowLeft'));
  assert.deepStrictEqual({ ...sandbox.Input.state() }, { throttle: 1, brake: 1, reverse: 1, steer: 1 });
  listeners.keyup(event('q'));
  listeners.keyup(event('a'));
  listeners.keyup(event('z'));
  listeners.keyup(event('ArrowLeft'));
  listeners.keydown(event('ArrowRight'));
  assert.deepStrictEqual({ ...sandbox.Input.state() }, { throttle: 0, brake: 0, reverse: 0, steer: -1 });
  listeners.keydown(event('q', true));
  assert.strictEqual(sandbox.Input.state().throttle, 0);
  console.log('OK clavier Q/A/Z, flèches et raccourcis système');
}

{
  const listeners = {};
  const store = { 'valclair-best-lap': 'valeur-corrompue' };
  let raf = null, captured = null, callbacks = {};
  let soundPaused = null, soundUpdates = 0;
  const cmd = { throttle: 0, brake: 0, reverse: 0, steer: 0 };
  const sandbox = {
    console, Track, Physics,
    window: {
      addEventListener: (name, fn) => { listeners[name] = fn; },
      localStorage: {
        getItem: key => store[key] || null,
        setItem: (key, value) => { store[key] = value; }
      }
    },
    document: {
      hidden: false,
      getElementById: () => ({}),
      addEventListener: (name, fn) => { listeners[name] = fn; }
    },
    requestAnimationFrame: fn => { raf = fn; },
    Render: {
      init() {},
      render(st, track, timing, dt, opts) { captured = { st, track, timing, opts }; }
    },
    Input: { init(cb) { callbacks = cb; }, state: () => cmd },
    Sound: {
      ensure() {},
      update() { soundUpdates++; },
      setPaused(value) { soundPaused = value; },
      toggleMute() {}
    }
  };
  vm.createContext(sandbox);
  loadScript(sandbox, 'game.js');
  listeners.DOMContentLoaded();
  let time = 0;
  function frames(count) {
    for (let i = 0; i < count; i++) {
      time += 1000 / 60;
      raf(time);
    }
  }
  function placeAt(s, lateral = 0) {
    const p = captured.track.pointAt(s);
    const lx = -Math.sin(p.heading), ly = Math.cos(p.heading);
    Object.assign(captured.st, {
      x: p.x + lx * lateral, y: p.y + ly * lateral, heading: p.heading,
      u: 0, v: 0, r: 0, steer: 0, axPrev: 0, ayPrev: 0, aeroFyPrev: 0,
      s, lateral, offTrack: false, allWheelsOff: false,
      hint: Math.floor(s / captured.track.segment) % captured.track.count
    });
  }

  frames(1);
  const track = captured.track;
  assert.strictEqual(captured.timing.best, null);
  assert.strictEqual(captured.timing.started, false);
  assert(Math.abs(captured.st.s - (track.length - 8)) < 0.001);
  frames(120);
  assert.strictEqual(captured.timing.time, 0);
  assert.strictEqual(captured.timing.started, false);
  console.log('OK chrono à zéro avant le premier franchissement et record corrompu ignoré');

  placeAt(track.length - 0.2);
  frames(1);
  placeAt(0.2);
  frames(1);
  assert.strictEqual(captured.timing.started, true);
  assert.strictEqual(captured.timing.lap, 1);
  assert.strictEqual(captured.timing.last, null);
  assert.strictEqual(captured.timing.best, null);
  assert(captured.timing.time <= 2 / 120);
  console.log('OK premier franchissement : départ du tour sans faux record');

  captured.timing.time = 42;
  captured.timing.invalid = false;
  placeAt(track.length - 0.2);
  frames(1);
  captured.timing.time = 42;
  placeAt(0.2);
  frames(1);
  assert.strictEqual(captured.timing.lap, 2);
  assert(captured.timing.last > 42 && captured.timing.last < 42.02);
  assert.strictEqual(captured.timing.best, captured.timing.last);
  assert.strictEqual(store['valclair-best-lap'], String(captured.timing.best));
  const best = captured.timing.best;
  console.log('OK deuxième franchissement : tour complet chronométré et record sauvegardé');

  captured.timing.time = 30;
  captured.timing.invalid = true;
  placeAt(track.length - 0.2);
  frames(1);
  captured.timing.time = 30;
  captured.timing.invalid = true;
  placeAt(0.2);
  frames(1);
  assert.strictEqual(captured.timing.lap, 3);
  assert(captured.timing.last > 30 && captured.timing.last < 30.02);
  assert.strictEqual(captured.timing.best, best);
  console.log('OK tour invalide exclu du record');

  captured.timing.invalid = false;
  placeAt(100, track.halfWidth + 0.1);
  frames(1);
  assert.strictEqual(captured.st.offTrack, true);
  assert.strictEqual(captured.st.allWheelsOff, false);
  assert.strictEqual(captured.timing.invalid, false);
  placeAt(100, track.halfWidth + 1.0);
  frames(1);
  assert.strictEqual(captured.st.allWheelsOff, true);
  assert.strictEqual(captured.timing.invalid, true);
  console.log('OK alerte dès une roue dehors, invalidation seulement avec les quatre');

  callbacks.onPause();
  const pausedTime = captured.timing.time;
  const updatesBeforePause = soundUpdates;
  frames(60);
  assert.strictEqual(captured.opts.paused, true);
  assert.strictEqual(soundPaused, true);
  assert.strictEqual(captured.timing.time, pausedTime);
  assert.strictEqual(soundUpdates, updatesBeforePause);
  callbacks.onPause();
  assert.strictEqual(soundPaused, false);
  callbacks.onReset();
  frames(1);
  assert.strictEqual(captured.timing.invalid, true);
  assert(Math.abs(captured.st.u) < 0.1);
  console.log('OK pause, silence demandé, reprise et réinitialisation');
}

{
  const nodes = [];
  function param() {
    return {
      value: 0,
      events: [],
      setTargetAtTime(value, time, constant) { this.value = value; this.events.push({ value, time, constant }); }
    };
  }
  function node() {
    const n = { connect() {}, start() {}, frequency: param(), gain: param(), filter: param() };
    nodes.push(n);
    return n;
  }
  class AudioContext {
    constructor() { this.currentTime = 1; this.state = 'running'; this.destination = {}; }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createOscillator() { return node(); }
  }
  const sandbox = { window: { AudioContext } };
  vm.createContext(sandbox);
  loadScript(sandbox, 'sound.js');
  sandbox.Sound.ensure();
  sandbox.Sound.update(6000, 1, 20);
  const gain = nodes[2].gain;
  assert(gain.value > 0);
  sandbox.Sound.setPaused(true);
  assert.strictEqual(gain.value, 0);
  sandbox.Sound.setPaused(false);
  assert(gain.value > 0);
  sandbox.Sound.toggleMute();
  assert.strictEqual(gain.value, 0);
  console.log('OK gain audio : pause à zéro, reprise et mute');
}

console.log('\nTOUS LES TESTS D’INTÉGRATION PASSENT');
