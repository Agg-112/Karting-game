// Son moteur synthétisé (WebAudio, aucun fichier) : monocylindre 2 temps,
// fréquence d'allumage = régime / 60, avec harmonique et filtre passe-bas.
var Sound = (function () {
  'use strict';

  var ctx = null, master, filter, gain, osc1, osc2, oscGain2;
  var muted = false, paused = false, level = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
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

  function applyGain() {
    if (!ctx) return;
    gain.gain.setTargetAtTime(muted || paused ? 0 : level, ctx.currentTime, 0.05);
  }

  function update(rpm, throttle, speed) {
    if (!ctx) return;
    var t = ctx.currentTime;
    var f = Math.max(25, rpm / 60);
    osc1.frequency.setTargetAtTime(f, t, 0.05);
    osc2.frequency.setTargetAtTime(f * 2.01, t, 0.05);
    filter.frequency.setTargetAtTime(400 + rpm * 0.22 + throttle * 900, t, 0.08);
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
