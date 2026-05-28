/* Unified input: keyboard state, discrete key callbacks, pointer
   position (mouse + touch in canvas-local CSS pixels) and swipe gestures.
   Each game creates one Input bound to its canvas and calls destroy() on teardown. */
(function (A) {
  'use strict';

  function Input(canvas) {
    this.canvas = canvas;
    this.keys = Object.create(null);             // code -> true while held
    this.pointer = { x: 0, y: 0, down: false, active: false };
    this.onKeyDown = null;                        // (code, event)
    this.onSwipe = null;                          // ('up'|'down'|'left'|'right')
    this.onPointerDown = null;                    // (x, y)
    this.onPointerUp = null;                      // (x, y)

    this._touchStart = null;
    this._bind();
  }

  var ARROWS = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Space: 1 };

  Input.prototype._local = function (clientX, clientY) {
    var r = this.canvas.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  };

  Input.prototype._bind = function () {
    var self = this;

    this._kd = function (e) {
      var code = e.code || e.key;
      // Prevent page scroll for game control keys.
      if (ARROWS[code]) e.preventDefault();
      if (!self.keys[code]) {
        self.keys[code] = true;
        if (self.onKeyDown) self.onKeyDown(code, e);
      }
    };
    this._ku = function (e) { self.keys[e.code || e.key] = false; };

    this._pd = function (e) {
      var p = self._local(e.clientX, e.clientY);
      self.pointer.x = p.x; self.pointer.y = p.y;
      self.pointer.down = true; self.pointer.active = true;
      if (self.onPointerDown) self.onPointerDown(p.x, p.y);
    };
    this._pm = function (e) {
      var p = self._local(e.clientX, e.clientY);
      self.pointer.x = p.x; self.pointer.y = p.y;
      self.pointer.active = true;
    };
    this._pu = function (e) {
      self.pointer.down = false;
      if (self.onPointerUp) self.onPointerUp(self.pointer.x, self.pointer.y);
    };

    // Touch (also drives pointer + swipe)
    this._ts = function (e) {
      var t = e.touches[0]; if (!t) return;
      e.preventDefault();
      var p = self._local(t.clientX, t.clientY);
      self.pointer.x = p.x; self.pointer.y = p.y;
      self.pointer.down = true; self.pointer.active = true;
      self._touchStart = { x: t.clientX, y: t.clientY, t: performance.now() };
      if (self.onPointerDown) self.onPointerDown(p.x, p.y);
    };
    this._tm = function (e) {
      var t = e.touches[0]; if (!t) return;
      e.preventDefault();
      var p = self._local(t.clientX, t.clientY);
      self.pointer.x = p.x; self.pointer.y = p.y; self.pointer.active = true;
    };
    this._te = function (e) {
      self.pointer.down = false;
      if (self.onPointerUp) self.onPointerUp(self.pointer.x, self.pointer.y);
      if (self._touchStart && self.onSwipe) {
        var ch = e.changedTouches[0];
        if (ch) {
          var dx = ch.clientX - self._touchStart.x;
          var dy = ch.clientY - self._touchStart.y;
          var adx = Math.abs(dx), ady = Math.abs(dy);
          if (Math.max(adx, ady) > 24) {
            self.onSwipe(adx > ady ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
          }
        }
      }
      self._touchStart = null;
    };

    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    this.canvas.addEventListener('mousedown', this._pd);
    window.addEventListener('mousemove', this._pm);
    window.addEventListener('mouseup', this._pu);
    this.canvas.addEventListener('touchstart', this._ts, { passive: false });
    this.canvas.addEventListener('touchmove', this._tm, { passive: false });
    this.canvas.addEventListener('touchend', this._te);
  };

  Input.prototype.isDown = function () {
    for (var i = 0; i < arguments.length; i++) if (this.keys[arguments[i]]) return true;
    return false;
  };

  Input.prototype.destroy = function () {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    this.canvas.removeEventListener('mousedown', this._pd);
    window.removeEventListener('mousemove', this._pm);
    window.removeEventListener('mouseup', this._pu);
    this.canvas.removeEventListener('touchstart', this._ts);
    this.canvas.removeEventListener('touchmove', this._tm);
    this.canvas.removeEventListener('touchend', this._te);
  };

  A.Input = Input;
})(window.Arcade);
