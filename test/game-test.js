const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

function run(file, box) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', file), 'utf8'), box, { filename: file });
}

// Physical keys are released on blur and system shortcuts cannot stick throttle.
{
  const listeners = {};
  const box = { window: { addEventListener: (name, fn) => { listeners[name] = fn; } } };
  vm.createContext(box); run('input.js', box); box.Input.init({});
  const ev = (key, opts = {}) => ({ key, preventDefault() {}, repeat: false, ...opts });
  listeners.keydown(ev('q')); assert.equal(box.Input.state().throttle, 1);
  listeners.keydown(ev('q', { metaKey: true })); assert.equal(box.Input.state().throttle, 0);
  listeners.keydown(ev('q')); listeners.blur(); assert.equal(box.Input.state().throttle, 0);
  listeners.keydown(ev('ArrowLeft')); assert.equal(box.Input.state().steer, 1);
  listeners.keyup(ev('ArrowLeft')); assert.equal(box.Input.state().steer, 0);
  listeners.keydown(ev('w')); assert.equal(box.Input.state().lightBrake, 1);
  assert.equal(box.Input.state().brake, 0);
  listeners.keyup(ev('w')); assert.equal(box.Input.state().lightBrake, 0);
  listeners.keydown(ev('a')); listeners.keydown(ev('w'));
  assert.equal(box.Input.state().brake, 1);
  assert.equal(box.Input.state().lightBrake, 1);
  listeners.keyup(ev('a')); listeners.keyup(ev('w'));
  console.log('PASS input: Cmd shortcut, blur release held keys and independent W light brake');
}

// Exercise the game's actual ordered, signed gate/lap logic with a deterministic track-motion driver.
{
  const listeners = {}, documentListeners = {}, rafs = [];
  const track = { length: 100, count: 100, segment: 1, halfWidth: 4,
    pointAt(s) { return { x: s, y: 0, heading: 0 }; } };
  let desiredS = 0, desiredOff = false, captured, receivedCmd, pauseSound = false, renderPaused = false;
  const physics = {
    createState(_tr, s) { return { x: s, y: 0, heading: 0, u: 0, v: 0, r: 0, steer: 0,
      rpm: 2400, s, lateral: 0, allWheelsOff: false, offTrack: false, wheelOff: [false,false,false,false], wheelSlip: [0,0,0,0] }; },
    step(st, command) { receivedCmd = command; st.s = desiredS; st.x = desiredS; st.y = 0; st.u = 0; st.v = 0; st.allWheelsOff = desiredOff; st.offTrack = desiredOff; }
  };
  const cmd = { throttle: 0, brake: 0, lightBrake: 0, reverse: 0, steer: 0 };
  const box = { console, Track: { build: () => track }, Physics: physics,
    window: { addEventListener: (n, f) => { listeners[n] = f; } },
    document: { hidden: false, getElementById: () => ({}), addEventListener: (n,f) => { documentListeners[n] = f; } },
    requestAnimationFrame: f => rafs.push(f), localStorage: { getItem: () => null, setItem() {} },
    Render: { init(){}, build(){}, makeKart(){}, setPaused(v){renderPaused=v;}, render(st,tr,timing,dt,opts){ captured={st,tr,timing,opts}; }, toggleCamera(){} },
    Input: { init(cb){ box.callbacks=cb; }, state:()=>cmd },
    Sound: { ensure(){}, update(){}, setPaused(v){pauseSound=v;}, toggleMute(){} }
  };
  vm.createContext(box); run('game.js', box); listeners.DOMContentLoaded();
  let clock=0;
  function tickTo(s) { desiredS=s; clock+=1000/60; const fn=rafs.shift(); assert(fn,'expected scheduled frame'); fn(clock); }
  tickTo(92); // first frame, no meaningful progress
  // Reach the start gate through all sequential checkpoints; teleporting across cannot skip them.
  for (let g=59; g<=63; g++) tickTo(g*100/64+0.01);
  tickTo(100.01);
  assert.equal(captured.timing.started, true, 'forward start-line crossing should start timing');
  assert.equal(captured.timing.lap, 1);
  // A full forward lap remains recordable even when all four wheels leave the track.
  for (let g=1; g<=63; g++) { desiredOff = g === 10; tickTo(100+g*100/64+0.01); }
  desiredOff = false;
  tickTo(200.01);
  assert.equal(captured.timing.lap, 2);
  assert(Number.isFinite(captured.timing.last) && captured.timing.last > 0, 'valid lap accepted');
  assert.equal(captured.timing.invalid, false, 'offtrack no longer invalidates a lap');
  const acceptedBest = captured.timing.best;
  assert(Number.isFinite(acceptedBest), 'offtrack lap is still saved as a record');
  // Reversing over the line is a negative signed delta and must not advance the lap or record.
  const lapBefore = captured.timing.lap, bestBefore = captured.timing.best;
  tickTo(199.90); // wrap-like reverse crossing in normalized track s after previous s=0.01
  assert.equal(captured.timing.lap, lapBefore);
  assert.equal(captured.timing.best, bestBefore);
  assert.equal(acceptedBest, bestBefore);
  box.callbacks.onReset();
  tickTo(200.01);
  assert.equal(captured.timing.lap, lapBefore, 'reset followed by an immediate line crossing must not complete a lap');
  assert.equal(captured.timing.best, bestBefore, 'reset must not create a partial-lap record');
  console.log('PASS game: valid ordered lap accepted; reverse-over-line and reset exploits rejected');
  cmd.lightBrake = 1;
  tickTo(200.01);
  assert.equal(receivedCmd.lightBrake, 1, 'W must reach the physics command');
  assert.equal(receivedCmd.brake, 0, 'W must remain independent from the full brake');
  cmd.lightBrake = 0;
  console.log('PASS game: W light brake reaches physics independently');
  box.callbacks.onPause();
  const timeAtPause=captured.timing.time;
  const queued=rafs.shift(); assert(queued,'pause should leave at most one pending frame');
  clock+=1000/60; queued(clock);
  assert.equal(captured.timing.time,timeAtPause);
  assert.equal(pauseSound,true);
  assert.equal(renderPaused,true);
  assert.equal(rafs.length,0,'paused loop must stop scheduling frames');
  box.callbacks.onPause(); assert.equal(pauseSound,false);
  assert.equal(rafs.length,1,'resume must schedule exactly one loop');
  assert(!fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').includes('id="invalid"'), 'invalid-tour alert is removed from HTML');
  console.log('PASS game: pause freezes timing/render state and resumes');
}
