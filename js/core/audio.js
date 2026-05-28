/* Synthetic sound engine built on the Web Audio API.
   No audio assets — every effect is generated from oscillators/noise.
   The context is created lazily and resumed on the first user gesture
   (browsers block autoplay before interaction). */
(function (A) {
  'use strict';
  var ctx = null, master = null;
  var muted = (A.Store && A.Store.get('muted', '0') === '1');
  var VOL = 0.45;

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOL;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  // Single oscillator blip with attack/exp-decay envelope.
  function tone(freq, dur, type, vol, when) {
    if (muted) return;
    var c = ensure(); if (!c) return;
    var t0 = c.currentTime + (when || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.3), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  // Pitch glide.
  function slide(f1, f2, dur, type, vol) {
    if (muted) return;
    var c = ensure(); if (!c) return;
    var t0 = c.currentTime;
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sawtooth';
    osc.frequency.setValueAtTime(f1, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t0 + dur);
    g.gain.setValueAtTime(Math.max(0.0002, vol || 0.3), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  // Filtered white-noise burst (impacts/explosions).
  function noise(dur, vol, cutoff) {
    if (muted) return;
    var c = ensure(); if (!c) return;
    var t0 = c.currentTime;
    var n = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, n, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = c.createBufferSource(); src.buffer = buf;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 1400;
    var g = c.createGain(); g.gain.value = vol || 0.4;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  A.Audio = {
    // semantic effect hooks used by games
    blip: function () { tone(880, 0.07, 'square', 0.22); },
    move: function () { tone(300, 0.04, 'sine', 0.12); },
    merge: function (level) { tone(280 + (level || 0) * 55, 0.13, 'triangle', 0.3); tone(560 + (level || 0) * 90, 0.1, 'sine', 0.15, 0.02); },
    hit: function () { tone(170, 0.07, 'square', 0.22); },
    bounce: function () { tone(440, 0.05, 'square', 0.18); },
    pickup: function () { tone(680, 0.06, 'square', 0.22); tone(1020, 0.08, 'square', 0.18, 0.05); },
    powerup: function () { slide(420, 1180, 0.28, 'sawtooth', 0.22); },
    levelup: function () { tone(523, 0.1, 'square', 0.28); tone(659, 0.1, 'square', 0.28, 0.1); tone(784, 0.16, 'square', 0.28, 0.2); },
    explosion: function () { noise(0.4, 0.5, 1100); tone(85, 0.32, 'sawtooth', 0.3); },
    gameover: function () { slide(520, 70, 0.75, 'sawtooth', 0.32); },
    eat: function (n) { tone(440 + ((n || 0) % 12) * 30, 0.07, 'square', 0.22); },

    // raw generators (exposed for custom use)
    tone: tone, slide: slide, noise: noise,

    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : VOL;
      if (A.Store) A.Store.set('muted', muted ? '1' : '0');
      return muted;
    },
    isMuted: function () { return muted; },
    resume: function () { ensure(); }
  };
})(window.Arcade);
