/* requestAnimationFrame game loop with delta-time clamping.
   dt is clamped so that a backgrounded tab (huge dt on return) can't
   tunnel objects through walls or fast-forward the simulation. */
(function (A) {
  'use strict';

  function Loop(update, render) {
    this.update = update;     // update(dt) — dt in seconds
    this.render = render;     // render(dt)
    this.running = false;
    this.raf = null;
    this.last = 0;
    var self = this;
    this._tick = function (now) {
      if (!self.running) return;
      var dt = (now - self.last) / 1000;
      self.last = now;
      if (dt > 0.05) dt = 0.05;   // clamp ~20fps worst-case step
      if (dt < 0) dt = 0;
      self.update(dt);
      self.render(dt);
      self.raf = requestAnimationFrame(self._tick);
    };
  }

  Loop.prototype.start = function () {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._tick);
  };

  Loop.prototype.stop = function () {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  };

  A.Loop = Loop;
})(window.Arcade);
