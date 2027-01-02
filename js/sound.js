// Son moteur synthétisé (WebAudio, aucun fichier) : monocylindre 2 temps,
// fréquence d'allumage = régime / 60, avec harmonique et filtre passe-bas.
// Le son est facultatif : en cas de panne audio, il est coupé et le jeu continue.
var Sound = (function () {
  'use strict';

  var ctx = null, master, filter, gain, osc1, osc2, oscGain2;
  var muted = false, paused = false, level = 0, failed = false;

  function ignore() {}

  function disable(error) {
    var broken = ctx;
    ctx = null;
    failed = true;
    if (typeof console !== 'undefined' && console.warn) console.warn('Audio désactivé :', error);
    try {
      var closing = broken && broken.close && broken.close();
      if (closing && closing.catch) closing.catch(ignore);
    } catch (e) { /* contexte déjà inutilisable */ }
  }

  function resume() {
    var pending = ctx.resume();
    if (pending && pending.catch) pending.catch(ignore);
  }

  function build(AC) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1000;
    filter.connect(master);
    gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(filter);
    osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.connect(gain);
    osc1.start();
    oscGain2 = ctx.createGain();
    oscGain2.gain.value = 0.4;
    oscGain2.connect(gain);
    osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.connect(oscGain2);
    osc2.start();
  }

  function ensure() {
    if (failed) return;
    try {
      if (ctx) {
        if (ctx.state === 'suspended') resume();
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) build(AC);
    } catch (error) { disable(error); }
  }

  function applyGain() {
    if (!ctx) return;
    try {
      gain.gain.setTargetAtTime(muted || paused ? 0 : level, ctx.currentTime, 0.05);
    } catch (error) { disable(error); }
  }

  function update(rpm, throttle, speed) {
    if (!ctx) return;
    try {
      var t = ctx.currentTime;
      var f = Math.max(25, rpm / 60);
      osc1.frequency.setTargetAtTime(f, t, 0.05);
      osc2.frequency.setTargetAtTime(f * 2.01, t, 0.05);
      filter.frequency.setTargetAtTime(400 + rpm * 0.22 + throttle * 900, t, 0.08);
    } catch (error) { disable(error); return; }
    level = 0.045 + 0.085 * throttle + Math.min(speed, 35) * 0.0012;
    applyGain();
  }

  function setPaused(value) {
    paused = value;
    applyGain();
  }

  function toggleMute() {
    muted = !muted;
    applyGain();
    return muted;
  }

  return { ensure: ensure, update: update, setPaused: setPaused, toggleMute: toggleMute };
})();
