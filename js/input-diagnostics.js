(function () {
  'use strict';

  var panel = document.getElementById('input-diagnostics');
  var output = document.getElementById('input-diagnostics-data');
  if (!panel || !output) return;

  var keyDowns = 0, keyUps = 0, pointerDowns = 0;
  var lastKey = 'aucune', lastCode = '—', lastEvent = 'aucun';
  var errors = [];

  function elementText(id) {
    var element = document.getElementById(id);
    return element ? element.textContent : 'élément absent';
  }

  function activeElement() {
    var element = document.activeElement;
    return element ? element.id || element.tagName : 'aucun';
  }

  function inputState() {
    try {
      if (typeof Input === 'undefined') return 'Input absent';
      var state = Input.state();
      return 'Q=' + state.throttle + ' A=' + state.brake + ' Z=' + state.reverse + ' direction=' + state.steer;
    } catch (error) {
      return 'erreur Input: ' + error.message;
    }
  }

  function gameState() {
    return typeof Game === 'undefined' ? 'Game absent' : 'Game chargé';
  }

  function refresh() {
    var pageFocus = typeof document.hasFocus === 'function' ? document.hasFocus() : 'inconnu';
    output.textContent =
      'Événements reçus par la page — keydown: ' + keyDowns + ', keyup: ' + keyUps + ', clics: ' + pointerDowns + '\n' +
      'Dernier événement: ' + lastEvent + ' | touche: ' + lastKey + ' | code physique: ' + lastCode + '\n' +
      'Focus page: ' + pageFocus + ' | élément actif: ' + activeElement() + ' | document caché: ' + document.hidden + '\n' +
      'Commandes visibles par Input — ' + inputState() + ' | ' + gameState() + '\n' +
      'Affichage — FPS: ' + elementText('fps') + ' | vitesse: ' + elementText('speed') + ' | chrono: ' + elementText('chrono') + '\n' +
      'Erreurs: ' + (errors.length ? errors.join(' | ') : 'aucune');
  }

  function recordKey(event, name) {
    if (name === 'keydown') keyDowns++;
    else keyUps++;
    lastEvent = name;
    lastKey = String(event.key || 'undefined');
    lastCode = String(event.code || 'absent');
    refresh();
    if (typeof setTimeout === 'function') setTimeout(refresh, 0);
  }

  function recordError(event) {
    var target = event.target;
    var resource = target && (target.src || target.href);
    var message = event.message || resource || 'erreur sans détail';
    errors.push(String(message));
    if (errors.length > 4) errors.shift();
    refresh();
  }

  function recordRejection(event) {
    var reason = event.reason;
    errors.push(String(reason && reason.message || reason || 'promesse rejetée'));
    if (errors.length > 4) errors.shift();
    refresh();
  }

  window.addEventListener('keydown', function (event) { recordKey(event, 'keydown'); }, true);
  window.addEventListener('keyup', function (event) { recordKey(event, 'keyup'); }, true);
  window.addEventListener('pointerdown', function () { pointerDowns++; refresh(); }, true);
  window.addEventListener('error', recordError, true);
  window.addEventListener('unhandledrejection', recordRejection);
  panel.addEventListener('pointerdown', function () {
    var canvas = document.getElementById('game');
    if (canvas && canvas.focus) canvas.focus();
    refresh();
  });

  refresh();
  setInterval(refresh, 250);
})();
