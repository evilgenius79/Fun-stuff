/* High-score persistence. Uses localStorage, falls back to in-memory
   storage when localStorage is unavailable (e.g. some file:// contexts
   or privacy modes) so the arcade never crashes. */
(function (A) {
  'use strict';
  var PREFIX = 'neonArcade:';
  var mem = {};
  var ok = true;

  try {
    var probe = '__neon_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
  } catch (e) { ok = false; }

  function read(key) {
    try { return ok ? window.localStorage.getItem(PREFIX + key) : (key in mem ? mem[key] : null); }
    catch (e) { return key in mem ? mem[key] : null; }
  }
  function write(key, val) {
    try { if (ok) { window.localStorage.setItem(PREFIX + key, val); return; } }
    catch (e) { /* fall through to memory */ }
    mem[key] = val;
  }

  A.Store = {
    persistent: function () { return ok; },

    getHigh: function (id) {
      var v = parseInt(read('high:' + id), 10);
      return isNaN(v) ? 0 : v;
    },
    // Returns true if a new record was set.
    setHigh: function (id, score) {
      score = Math.floor(score) || 0;
      if (score > this.getHigh(id)) { write('high:' + id, String(score)); return true; }
      return false;
    },

    get: function (key, def) {
      var v = read(key);
      return (v === null || v === undefined) ? def : v;
    },
    set: function (key, val) { write(key, String(val)); }
  };
})(window.Arcade);
