// Clavier (disposition AZERTY française, touches lues par leur caractère) :
// flèches gauche/droite = direction, Q = accélérer, A = freiner fort, W = freiner léger, Z = reculer (à l'arrêt).
// R = réinitialiser, M = son, P ou Échap = pause.
var Input = (function () {
  'use strict';

  var keys = {};
  var callbacks = {};

  function norm(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  function clearKeys() { keys = {}; }

  function onKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) { clearKeys(); return; }
    var k = norm(e);
    if (callbacks.menuOpen && callbacks.menuOpen()) return;
    if (k.indexOf('Arrow') === 0 || k === ' ') e.preventDefault();
    if (e.repeat) return;
    keys[k] = true;
    if (['q','a','w','z','ArrowLeft','ArrowRight'].indexOf(k)>=0 && callbacks.onFirstInput) callbacks.onFirstInput();
    if (k === 'r' && callbacks.onReset) callbacks.onReset();
    if (k === 'm' && callbacks.onMute) callbacks.onMute();
    if (k === 'c' && callbacks.onCamera) callbacks.onCamera();
    if ((k === 'p' || k === 'Escape') && callbacks.onPause) callbacks.onPause(k);
  }

  function onKeyUp(e) {
    keys[norm(e)] = false;
  }

  function init(cb) {
    callbacks = cb || {};
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', function () { keys = {}; });
  }

  function state() {
    return {
      throttle: keys['q'] ? 1 : 0,
      brake: keys['a'] ? 1 : 0,
      lightBrake: keys['w'] ? 1 : 0,
      reverse: keys['z'] ? 1 : 0,
      steer: (keys['ArrowLeft'] ? 1 : 0) - (keys['ArrowRight'] ? 1 : 0)
    };
  }

  return { init: init, state: state };
})();
