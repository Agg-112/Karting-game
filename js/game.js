// Boucle de jeu : physique à pas fixe 120 Hz, rendu à chaque frame, chrono au tour.
var Game = (function () {
  'use strict';

  var DT = 1 / 120;
  var track, st, timing, paused = false;
  var acc = 0, lastT = null, elapsed = 0;
  var steerCmd = 0, prevS = 0, lastThrottle = 0;
  var BEST_KEY = 'valclair-best-lap';

  function loadBest() {
    try {
      var v = window.localStorage.getItem(BEST_KEY);
      var value = v ? parseFloat(v) : NaN;
      return Number.isFinite(value) && value > 0 ? value : null;
    } catch (e) { return null; }
  }

  function saveBest(t) {
    try { window.localStorage.setItem(BEST_KEY, String(t)); } catch (e) {}
  }

  function resetKart() {
    st = Physics.createState(track, st.s, 0);
    prevS = st.s;
    steerCmd = 0;
    timing.invalid = timing.started; // réinitialisation = tour non valide
  }

  function init() {
    track = Track.build();
    st = Physics.createState(track, track.length - 8, 0);
    prevS = st.s;
    timing = { lap: 1, time: 0, last: null, best: loadBest(), invalid: false, started: false };

    Render.init(document.getElementById('game'));
    Input.init({
      onFirstInput: function () { Sound.ensure(); },
      onReset: resetKart,
      onMute: function () { Sound.toggleMute(); },
      onPause: function () {
        paused = !paused;
        Sound.setPaused(paused);
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        paused = true;
        Sound.setPaused(true);
      }
    });
    requestAnimationFrame(frame);
  }

  function update(dt) {
    var cmd = Input.state();
    steerCmd += (cmd.steer - steerCmd) * Math.min(1, dt * 6);
    Physics.step(st, {
      throttle: cmd.throttle,
      brake: cmd.brake,
      reverse: cmd.reverse,
      steer: steerCmd
    }, dt, track);

    elapsed += dt;
    lastThrottle = cmd.throttle;
    if (timing.started) {
      timing.time += dt;
      if (st.allWheelsOff) timing.invalid = true;
    }

    if (prevS > track.length * 0.75 && st.s < track.length * 0.25) {
      if (!timing.started) {
        timing.started = true;
        timing.lap = 1;
      } else {
        timing.last = timing.time;
        if (!timing.invalid && (timing.best === null || timing.time < timing.best)) {
          timing.best = timing.time;
          saveBest(timing.best);
        }
        timing.lap++;
      }
      timing.time = 0;
      timing.invalid = false;
    }
    prevS = st.s;
  }

  function frame(t) {
    requestAnimationFrame(frame);
    var dtReal = lastT === null ? 0 : Math.min((t - lastT) / 1000, 0.1);
    lastT = t;
    if (!paused) {
      acc += dtReal;
      while (acc >= DT) {
        update(DT);
        acc -= DT;
      }
      Sound.update(st.rpm, lastThrottle, Math.hypot(st.u, st.v));
    }
    var hintAlpha = Math.max(0, Math.min(1, (15 - elapsed) / 3));
    Render.render(st, track, timing, dtReal, { paused: paused, hintAlpha: hintAlpha });
  }

  return { init: init };
})();

window.addEventListener('DOMContentLoaded', Game.init);
