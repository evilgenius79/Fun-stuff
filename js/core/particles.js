/* Lightweight particle system with additive ("lighter") blending for a
   neon glow. Pooled by capacity — oldest particles drop when full. */
(function (A) {
  'use strict';
  var M = A.Math;

  function ParticleSystem(max) {
    this.list = [];
    this.max = max || 700;
  }

  // opts: { x, y, count, angle, spread, speed, life, size, color, gravity, drag, shape, spin }
  ParticleSystem.prototype.emit = function (opts) {
    var count = opts.count || 1;
    for (var i = 0; i < count; i++) {
      if (this.list.length >= this.max) this.list.shift();
      var ang = (opts.angle !== undefined)
        ? opts.angle + (Math.random() - 0.5) * (opts.spread || 0)
        : Math.random() * M.TAU;
      var spd = (opts.speed || 120) * (0.4 + Math.random() * 0.6);
      var life = (opts.life || 0.6) * (0.7 + Math.random() * 0.6);
      this.list.push({
        x: opts.x, y: opts.y,
        vx: opts.vx !== undefined ? opts.vx : Math.cos(ang) * spd,
        vy: opts.vy !== undefined ? opts.vy : Math.sin(ang) * spd,
        life: life, maxLife: life,
        size: (opts.size || 3) * (0.6 + Math.random() * 0.8),
        color: opts.color || '#fff',
        gravity: opts.gravity || 0,
        drag: opts.drag !== undefined ? opts.drag : 0.94,
        shape: opts.shape || 'circle',
        spin: opts.spin || (Math.random() - 0.5) * 8,
        rot: Math.random() * M.TAU
      });
    }
  };

  // Convenience radial burst.
  ParticleSystem.prototype.burst = function (x, y, color, count, speed, opts) {
    opts = opts || {};
    this.emit({
      x: x, y: y, count: count || 12, color: color, speed: speed || 160,
      life: opts.life || 0.6, size: opts.size || 3, shape: opts.shape || 'circle',
      gravity: opts.gravity || 0, drag: opts.drag
    });
  };

  ParticleSystem.prototype.update = function (dt) {
    var l = this.list;
    for (var i = l.length - 1; i >= 0; i--) {
      var p = l[i];
      p.life -= dt;
      if (p.life <= 0) { l.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      var d = Math.pow(p.drag, dt * 60);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
  };

  ParticleSystem.prototype.draw = function (ctx) {
    var l = this.list;
    if (!l.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < l.length; i++) {
      var p = l[i];
      var a = p.life / p.maxLife;
      if (a < 0) a = 0; if (a > 1) a = 1;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        var s = p.size;
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, M.TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  ParticleSystem.prototype.clear = function () { this.list.length = 0; };
  ParticleSystem.prototype.count = function () { return this.list.length; };

  A.ParticleSystem = ParticleSystem;
})(window.Arcade);
