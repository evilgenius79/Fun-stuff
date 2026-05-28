/* Trauma-based screen shake (Squirrel Eiserloh model).
   add() injects trauma 0..1; offset scales with trauma^2 for a punchy,
   non-linear feel and decays over time. Apply {x,y} as a canvas translate. */
(function (A) {
  'use strict';

  function Shake() { this.trauma = 0; this.x = 0; this.y = 0; this.decay = 1.6; }

  Shake.prototype.add = function (amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  };

  Shake.prototype.update = function (dt, maxOffset) {
    var m = maxOffset || 18;
    var s = this.trauma * this.trauma;
    this.x = (Math.random() * 2 - 1) * m * s;
    this.y = (Math.random() * 2 - 1) * m * s;
    this.trauma -= this.decay * dt;
    if (this.trauma < 0) this.trauma = 0;
  };

  A.Shake = Shake;
})(window.Arcade);
