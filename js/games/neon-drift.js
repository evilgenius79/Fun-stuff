/* NEON DRIFT — Action.
   A free-2D survival dodger. Weave a neon ship through a downward-streaming
   hazard field that scales in speed and density. Grab energy orbs to build a
   combo multiplier. Near-misses pay a bonus. Death = slow-mo + screen shake. */
(function (A) {
  'use strict';
  var M = A.Math, Au = A.Audio;

  function create(mount, api) {
    var cv = A.Canvas.create(mount);
    var input = new A.Input(cv.canvas);
    var particles = new A.ParticleSystem(900);
    var shake = new A.Shake();

    var state = 'ready';            // ready | playing | dying | dead
    var ship, obstacles, orbs, stars, trail;
    var elapsed, score, displayScore, combo, comboTimer, scrollBase;
    var spawnTimer, orbTimer, dieTimer, flash, newRecord, mode;

    function reset() {
      var w = cv.w || 600, h = cv.h || 700;
      ship = { x: w / 2, y: h * 0.78, vx: 0, vy: 0, r: 11, target: { x: w / 2, y: h * 0.78 } };
      obstacles = [];
      orbs = [];
      trail = [];
      elapsed = 0; score = 0; displayScore = 0; combo = 1; comboTimer = 0;
      scrollBase = 190; spawnTimer = 0.6; orbTimer = 2.2; dieTimer = 0; flash = 0;
      newRecord = false; mode = 'pointer';
      if (!stars) seedStars(w, h);
    }

    function seedStars(w, h) {
      stars = [];
      var n = Math.round((w * h) / 9000);
      for (var i = 0; i < n; i++) {
        stars.push({ x: Math.random() * w, y: Math.random() * h, z: 0.3 + Math.random() * 1.7, s: Math.random() * 1.6 + 0.4 });
      }
    }

    cv.onResize = function (w, h) {
      seedStars(w, h);
      if (ship) {
        ship.x = M.clamp(ship.x, ship.r, w - ship.r);
        ship.y = M.clamp(ship.y, ship.r, h - ship.r);
      }
    };

    function startRun() {
      reset();
      state = 'playing';
      Au.resume();
    }

    input.onKeyDown = function (code) {
      if (code === 'Space' || code === 'Enter') {
        if (state === 'ready' || state === 'dead') startRun();
      }
      if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp' || code === 'ArrowDown' ||
          code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD') {
        mode = 'keys';
      }
    };
    input.onPointerDown = function () {
      if (state === 'ready' || state === 'dead') { startRun(); }
      mode = 'pointer';
    };

    function spawnObstacle(w) {
      var level = 1 + Math.floor(elapsed / 14);
      var width = M.rand(38, Math.min(150, 70 + level * 8));
      var x = M.rand(0, w - width);
      var speed = scrollBase + elapsed * 7 + M.rand(-20, 40);
      obstacles.push({
        x: x, y: -40, w: width, h: M.rand(22, 40),
        vy: speed, vx: M.chance(0.25) ? M.rand(-50, 50) : 0,
        hue: M.pick([0, 320, 285, 200]), passed: false, near: false
      });
    }

    function spawnOrb(w) {
      orbs.push({ x: M.rand(28, w - 28), y: -20, r: 9, vy: scrollBase * 0.7 + elapsed * 3, pulse: Math.random() * M.TAU });
    }

    function die() {
      if (state !== 'playing') return;
      state = 'dying';
      dieTimer = 0.75;
      shake.add(1);
      flash = 1;
      Au.explosion();
      for (var i = 0; i < 60; i++) {
        particles.emit({ x: ship.x, y: ship.y, color: M.pick(['#00f0ff', '#ff00e5', '#ffffff', '#7af9ff']),
          speed: M.rand(120, 480), life: M.rand(0.5, 1.1), size: M.rand(2, 5) });
      }
      newRecord = api.saveScore(Math.floor(score));
    }

    function update(dt) {
      if (cv.w < 2) return;
      var w = cv.w, h = cv.h;
      flash = Math.max(0, flash - dt * 3);

      // parallax stars always drift
      var sscroll = (state === 'playing' ? (scrollBase + elapsed * 7) : 60);
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        st.y += sscroll * st.z * dt * 0.25;
        if (st.y > h) { st.y = -2; st.x = Math.random() * w; }
      }

      if (state === 'dying') {
        var sdt = dt * 0.35;            // slow-mo
        particles.update(dt);
        shake.update(dt, 26);
        obstacles.forEach(function (o) { o.y += o.vy * sdt; o.x += o.vx * sdt; });
        dieTimer -= dt;
        if (dieTimer <= 0) { state = 'dead'; Au.gameover(); }
        return;
      }

      if (state !== 'playing') { particles.update(dt); shake.update(dt, 18); return; }

      elapsed += dt;
      // score from distance + active combo
      score += dt * 14 * combo;
      displayScore += (score - displayScore) * Math.min(1, dt * 8);

      if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 1; }

      // ---- ship control ----
      if (mode === 'pointer' && input.pointer.active) {
        ship.x = M.damp(ship.x, M.clamp(input.pointer.x, ship.r, w - ship.r), 16, dt);
        ship.y = M.damp(ship.y, M.clamp(input.pointer.y, ship.r, h - ship.r), 16, dt);
      } else {
        var ax = (input.isDown('ArrowRight', 'KeyD') ? 1 : 0) - (input.isDown('ArrowLeft', 'KeyA') ? 1 : 0);
        var ay = (input.isDown('ArrowDown', 'KeyS') ? 1 : 0) - (input.isDown('ArrowUp', 'KeyW') ? 1 : 0);
        var accel = 2600;
        ship.vx += ax * accel * dt; ship.vy += ay * accel * dt;
        ship.vx *= Math.pow(0.0008, dt); ship.vy *= Math.pow(0.0008, dt);
        var max = 560;
        ship.vx = M.clamp(ship.vx, -max, max); ship.vy = M.clamp(ship.vy, -max, max);
        ship.x = M.clamp(ship.x + ship.vx * dt, ship.r, w - ship.r);
        ship.y = M.clamp(ship.y + ship.vy * dt, ship.r, h - ship.r);
      }

      // thrust trail
      trail.push({ x: ship.x, y: ship.y, t: 0.35 });
      if (trail.length > 26) trail.shift();
      for (var t = trail.length - 1; t >= 0; t--) { trail[t].t -= dt; if (trail[t].t <= 0) trail.splice(t, 1); }
      if (Math.random() < 0.6) {
        particles.emit({ x: ship.x, y: ship.y + ship.r, color: M.pick(['#00f0ff', '#7af9ff']),
          vx: M.rand(-30, 30), vy: M.rand(60, 160), life: 0.4, size: M.rand(1.5, 3), drag: 0.9 });
      }

      // ---- spawns ----
      var level = 1 + Math.floor(elapsed / 14);
      spawnTimer -= dt;
      var interval = Math.max(0.28, 0.95 - elapsed * 0.02);
      if (spawnTimer <= 0) { spawnObstacle(w); spawnTimer = interval * M.rand(0.7, 1.25); }
      orbTimer -= dt;
      if (orbTimer <= 0) { spawnOrb(w); orbTimer = M.rand(1.6, 3.4); }

      // ---- obstacles ----
      for (var oi = obstacles.length - 1; oi >= 0; oi--) {
        var o = obstacles[oi];
        o.y += o.vy * dt; o.x += o.vx * dt;
        if (o.vx) { if (o.x < 0) { o.x = 0; o.vx *= -1; } if (o.x + o.w > w) { o.x = w - o.w; o.vx *= -1; } }
        // collision
        if (M.circleRect(ship.x, ship.y, ship.r - 2, o.x, o.y, o.w, o.h)) { die(); return; }
        // near miss bonus (close vertically/horizontally but not hit)
        if (!o.near) {
          var near = M.circleRect(ship.x, ship.y, ship.r + 16, o.x, o.y, o.w, o.h);
          if (near) {
            o.near = true;
            score += 5 * combo;
            shake.add(0.06);
            Au.blip();
            particles.emit({ x: ship.x, y: ship.y, color: '#fffb96', count: 5, speed: 120, life: 0.35, size: 2 });
          }
        }
        if (o.y > h + 50) obstacles.splice(oi, 1);
      }

      // ---- orbs ----
      for (var ri = orbs.length - 1; ri >= 0; ri--) {
        var orb = orbs[ri];
        orb.y += orb.vy * dt; orb.pulse += dt * 6;
        if (M.circleHit(ship.x, ship.y, ship.r, orb.x, orb.y, orb.r)) {
          combo = Math.min(9, combo + 1); comboTimer = 4;
          score += 30 * combo;
          shake.add(0.12);
          Au.pickup();
          particles.emit({ x: orb.x, y: orb.y, color: '#39ff14', count: 16, speed: 220, life: 0.6, size: 3 });
          orbs.splice(ri, 1);
          continue;
        }
        if (orb.y > h + 30) orbs.splice(ri, 1);
      }

      particles.update(dt);
      shake.update(dt, 18);
    }

    // ---------- rendering ----------
    function drawShip(ctx, x, y, r, glow) {
      ctx.save();
      ctx.translate(x, y);
      ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = glow ? 24 : 14;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.3);
      ctx.lineTo(r, r);
      ctx.lineTo(0, r * 0.5);
      ctx.lineTo(-r, r);
      ctx.closePath();
      var g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, '#bffcff'); g.addColorStop(1, '#00b8d4');
      ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#eafffe'; ctx.stroke();
      ctx.restore();
    }

    function render() {
      if (cv.w < 2) return;
      var ctx = cv.ctx, w = cv.w, h = cv.h;

      // background
      var bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a0a18'); bg.addColorStop(1, '#12061f');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

      // stars
      ctx.save();
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        ctx.globalAlpha = 0.3 + st.z * 0.3;
        ctx.fillStyle = st.z > 1.2 ? '#9fd8ff' : '#5566aa';
        ctx.fillRect(st.x, st.y, st.s, st.s * 2);
      }
      ctx.restore();

      ctx.save();
      ctx.translate(shake.x, shake.y);

      // orbs
      for (i = 0; i < orbs.length; i++) {
        var orb = orbs[i];
        var pr = orb.r + Math.sin(orb.pulse) * 2;
        ctx.save();
        ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 18;
        ctx.fillStyle = '#39ff14';
        ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(orb.x, orb.y, pr, 0, M.TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = '#eaffe0';
        ctx.beginPath(); ctx.arc(orb.x, orb.y, pr * 0.45, 0, M.TAU); ctx.fill();
        ctx.restore();
      }

      // obstacles
      for (i = 0; i < obstacles.length; i++) {
        var o = obstacles[i];
        ctx.save();
        var col = 'hsl(' + o.hue + ',100%,60%)';
        ctx.shadowColor = col; ctx.shadowBlur = 16;
        ctx.fillStyle = 'hsla(' + o.hue + ',100%,55%,0.22)';
        roundRect(ctx, o.x, o.y, o.w, o.h, 7); ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.stroke();
        ctx.restore();
      }

      // ship trail
      for (i = 0; i < trail.length; i++) {
        var tp = trail[i];
        ctx.globalAlpha = (tp.t / 0.35) * 0.4;
        ctx.fillStyle = '#00f0ff';
        ctx.beginPath(); ctx.arc(tp.x, tp.y, ship.r * (tp.t / 0.35) * 0.8, 0, M.TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;

      particles.draw(ctx);

      if (state === 'playing' || state === 'dying') {
        if (state === 'playing') drawShip(ctx, ship.x, ship.y, ship.r, combo > 1);
      }
      ctx.restore();

      // flash
      if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.5) + ')'; ctx.fillRect(0, 0, w, h); }

      drawHUD(ctx, w, h);
    }

    function drawHUD(ctx, w, h) {
      ctx.save();
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#eafffe';
      ctx.font = '700 26px ' + FONT;
      ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = 8;
      ctx.fillText(Math.floor(displayScore).toLocaleString(), 16, 14);
      ctx.shadowBlur = 0;
      ctx.font = '600 12px ' + FONT;
      ctx.fillStyle = '#7af9ff';
      ctx.fillText('SCORE', 16, 44);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#ff7ae0'; ctx.font = '600 12px ' + FONT;
      ctx.fillText('BEST', w - 16, 44);
      ctx.fillStyle = '#ffd6f5'; ctx.font = '700 20px ' + FONT;
      ctx.fillText(api.getHigh().toLocaleString(), w - 16, 16);
      ctx.textAlign = 'left';

      if (combo > 1) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#39ff14'; ctx.font = '800 22px ' + FONT;
        ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 10;
        ctx.fillText('x' + combo, w / 2, 16);
        ctx.shadowBlur = 0; ctx.textAlign = 'left';
      }

      if (state === 'ready') overlay(ctx, w, h, 'NEON DRIFT', ['Move with mouse / WASD / arrows', 'Dodge the blocks · grab green orbs', '', 'Click or press SPACE to launch']);
      if (state === 'dead') overlay(ctx, w, h, newRecord ? 'NEW RECORD!' : 'WRECKED', ['Score  ' + Math.floor(score).toLocaleString(), 'Best  ' + api.getHigh().toLocaleString(), '', 'Click or press SPACE to retry']);
      ctx.restore();
    }

    var loop = new A.Loop(update, render);
    reset();
    loop.start();

    return { destroy: function () { loop.stop(); input.destroy(); cv.destroy(); } };
  }

  // shared helpers
  var FONT = '"Rajdhani","Segoe UI",system-ui,sans-serif';
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function overlay(ctx, w, h, title, lines) {
    ctx.save();
    ctx.fillStyle = 'rgba(6,4,18,0.72)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#00f0ff'; ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = 22;
    ctx.font = '800 ' + Math.min(46, w * 0.1) + 'px ' + FONT;
    ctx.fillText(title, w / 2, h / 2 - 70);
    ctx.shadowBlur = 0; ctx.font = '600 17px ' + FONT;
    ctx.fillStyle = '#cfefff';
    for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], w / 2, h / 2 - 10 + i * 26);
    ctx.restore();
  }

  A.registerGame({
    id: 'neon-drift',
    title: 'Neon Drift',
    category: 'Action',
    blurb: 'Survive an endless, accelerating hazard field. Grab orbs, chain combos, chase the near-miss bonus.',
    accent: '#00f0ff',
    create: create,
    thumb: function (ctx, w, h) {
      var bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a0a18'); bg.addColorStop(1, '#12061f');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'hsla(320,100%,55%,0.25)'; ctx.strokeStyle = 'hsl(320,100%,60%)'; ctx.lineWidth = 2;
      roundRect(ctx, w * 0.18, h * 0.2, w * 0.22, 14, 5); ctx.fill(); ctx.stroke();
      roundRect(ctx, w * 0.55, h * 0.42, w * 0.3, 14, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#39ff14'; ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(w * 0.3, h * 0.62, 7, 0, Math.PI * 2); ctx.fill();
      ctx.shadowColor = '#00f0ff'; ctx.fillStyle = '#bffcff';
      var x = w * 0.6, y = h * 0.75, r = 12;
      ctx.beginPath(); ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r, y + r); ctx.lineTo(x, y + r * 0.5); ctx.lineTo(x - r, y + r); ctx.closePath(); ctx.fill();
    }
  });
})(window.Arcade);
