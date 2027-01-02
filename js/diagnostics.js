(function () {
  'use strict';
  function show(message) {
    var panel = document.getElementById('fatal');
    if (!panel) return;
    panel.hidden = false;
    panel.textContent = 'Erreur de démarrage : ' + message;
  }
  window.addEventListener('error', function (event) {
    if (event.message) show(event.message);
  });
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    show(String(reason && reason.message || reason || 'erreur inconnue'));
  });
})();
