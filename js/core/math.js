/* Math + collision helpers shared by all games. */
(function (A) {
  'use strict';
  var M = {
    TAU: Math.PI * 2,

    clamp: function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    // Frame-rate independent smoothing factor for lerp toward a target.
    damp: function (a, b, lambda, dt) { return M.lerp(a, b, 1 - Math.exp(-lambda * dt)); },

    rand: function (min, max) { return min + Math.random() * (max - min); },
    randInt: function (min, max) { return Math.floor(min + Math.random() * (max - min + 1)); },
    pick: function (arr) { return arr[(Math.random() * arr.length) | 0]; },
    chance: function (p) { return Math.random() < p; },

    dist2: function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; },
    dist: function (ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); },

    // Easing
    easeOutCubic: function (t) { var f = t - 1; return f * f * f + 1; },
    easeOutBack: function (t) { var c1 = 1.70158, c3 = c1 + 1, f = t - 1; return 1 + c3 * f * f * f + c1 * f * f; },
    easeInOutQuad: function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },

    // circle vs circle
    circleHit: function (ax, ay, ar, bx, by, br) {
      var r = ar + br;
      return M.dist2(ax, ay, bx, by) <= r * r;
    },

    // axis-aligned rect overlap, rects are {x,y,w,h}
    rectHit: function (a, b) {
      return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    },

    // circle (cx,cy,cr) vs rect (rx,ry,rw,rh). Returns true on overlap.
    circleRect: function (cx, cy, cr, rx, ry, rw, rh) {
      var nx = M.clamp(cx, rx, rx + rw);
      var ny = M.clamp(cy, ry, ry + rh);
      return M.dist2(cx, cy, nx, ny) <= cr * cr;
    }
  };
  A.Math = M;
})(window.Arcade);
