/* NEON BREAKOUT — Arcade.
   Modern brick-breaker: angle-based paddle physics, sub-stepped ball motion
   (no tunneling through bricks at high speed), multi-hit bricks, four power-ups
   (multiball / expand / slow / extra-life), combo scoring and procedural levels.
   Bricks are stored as grid indices and their rectangles are derived from the
   live canvas size, so the field reflows cleanly on resize. */
(function (A) {
  'use strict';
  var M = A.Math, Au = A.Audio;
  var FONT = '"Rajdhani","Segoe UI",system-ui,sans-serif';
  var PTYPES = { multi: { c: '#00f0ff', t: 'M' }, expand: { c: '#39ff14', t: 'W' }, slow: { c: '#ffd740', t: 'S' }, life: { c: '#ff4081', t: '+' } };

  function create(mount, api) {
    var cv = A.Canvas.create(mount);
    var input = new A.Input(cv.canvas);
    var particles = new A.ParticleSystem(900);
    var shake = new A.Shake();

    var paddle, balls, bricks, powerups, cols, rows;
    var state, level, lives, score, combo, baseSpeed;
    var expandTimer, slowTimer, paddleFlash, banner, prevBest, newRecord;

    function newGame() {
      level = 1; lives = 3; score = 0; combo = 0;
      baseSpeed = 360; expandTimer = 0; slowTimer = 0; paddleFlash = 0; banner = 2;
      prevBest = api.getHigh(); newRecord = false;
      powerups = [];
      var w = cv.w || 600, h = cv.h || 700;
      paddle = { x: w / 2, y: h - 46, w: Math.min(150, w * 0.22), h: 16, baseW: Math.min(150, w * 0.22), targetW: Math.min(150, w * 0.22) };
      buildLevel();
      resetBall();
      state = 'ready';
      Au.resume();
    }

    function buildLevel() {
      cols = 9; rows = Math.min(8, 3 + level);
      bricks = [];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          if (level > 1 && (r + c) % 7 === 0 && M.chance(0.5)) continue;
          var hp = Math.min(3, 1 + Math.floor((rows - 1 - r) / 2));
          bricks.push({ col: c, row: r, hp: hp, maxHp: hp, hue: (r * 40 + level * 18) % 360, alive: true });
        }
      }
    }

    function brickLayout() {
      var w = cv.w, padX = 12, gapX = 6, gapY = 6, top = 72, bh = 24;
      var bw = (w - padX * 2 - gapX * (cols - 1)) / cols;
      return { padX: padX, gapX: gapX, gapY: gapY, top: top, bw: bw, bh: bh };
    }
    function brickRect(b, BL) {
      return { x: BL.padX + b.col * (BL.bw + BL.gapX), y: BL.top + b.row * (BL.bh + BL.gapY), w: BL.bw, h: BL.bh };
    }
    function brickColor(b) { return 'hsl(' + b.hue + ',95%,' + (40 + (b.hp / b.maxHp) * 22) + '%)'; }
    function bricksAlive() { var n = 0; for (var i = 0; i < bricks.length; i++) if (bricks[i].alive) n++; return n; }

    function resetBall() {
      balls = [{ x: paddle.x, y: paddle.y - paddle.h / 2 - 9, vx: 0, vy: 0, r: 8, trail: [] }];
      powerups = [];
    }

    function launch() {
      if (state !== 'ready') return;
      state = 'playing';
      var b = balls[0]; if (!b) return;
      var ang = -Math.PI / 2 + M.rand(-0.25, 0.25);
      b.vx = Math.cos(ang) * baseSpeed; b.vy = Math.sin(ang) * baseSpeed;
      Au.bounce();
    }

    cv.onResize = function (w, h) {
      if (!paddle) return;
      paddle.y = h - 46;
      paddle.x = M.clamp(paddle.x, paddle.w / 2, w - paddle.w / 2);
      for (var i = 0; i < balls.length; i++) balls[i].x = M.clamp(balls[i].x, balls[i].r, w - balls[i].r);
    };

    input.onPointerDown = function () {
      if (state === 'over') newGame();
      else if (state === 'ready') launch();
      else Au.resume();
    };
    input.onKeyDown = function (code) {
      if (code === 'Space' || code === 'Enter') {
        if (state === 'over') newGame();
        else if (state === 'ready') launch();
      }
    };

    // ---- update ----
    function update(dt) {
      if (cv.w < 2) return;
      var w = cv.w, h = cv.h;
      if (banner > 0) banner -= dt;
      if (paddleFlash > 0) paddleFlash = Math.max(0, paddleFlash - dt * 4);
      if (expandTimer > 0) { expandTimer -= dt; if (expandTimer <= 0) paddle.targetW = paddle.baseW; }
      if (slowTimer > 0) slowTimer -= dt;

      paddle.w = M.damp(paddle.w, paddle.targetW, 14, dt);
      movePaddle(dt, w);

      if (state === 'ready') {
        var b0 = balls[0];
        if (b0) { b0.x = paddle.x; b0.y = paddle.y - paddle.h / 2 - b0.r - 1; b0.trail.length = 0; }
      } else if (state === 'playing') {
        updateBalls(dt, w, h);
        updatePowerups(dt, w, h);
        if (bricksAlive() === 0) nextLevel();
      }
      particles.update(dt);
      shake.update(dt, 16);
    }

    function movePaddle(dt, w) {
      var usingKeys = input.isDown('ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD');
      if (usingKeys) {
        var dir = (input.isDown('ArrowRight', 'KeyD') ? 1 : 0) - (input.isDown('ArrowLeft', 'KeyA') ? 1 : 0);
        paddle.x += dir * 860 * dt;
      } else if (input.pointer.active) {
        paddle.x = M.damp(paddle.x, input.pointer.x, 24, dt);
      }
      paddle.x = M.clamp(paddle.x, paddle.w / 2, w - paddle.w / 2);
    }

    function updateBalls(dt, w, h) {
      var spd = baseSpeed * (slowTimer > 0 ? 0.6 : 1);
      for (var i = balls.length - 1; i >= 0; i--) {
        var b = balls[i];
        var mag = Math.hypot(b.vx, b.vy) || 1;
        b.vx = b.vx / mag * spd; b.vy = b.vy / mag * spd;
        var steps = Math.max(1, Math.ceil(spd * dt / (b.r * 0.8)));
        var sub = dt / steps, lost = false;
        for (var s = 0; s < steps; s++) {
          b.x += b.vx * sub; b.y += b.vy * sub;
          if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
          else if (b.x > w - b.r) { b.x = w - b.r; b.vx = -Math.abs(b.vx); }
          if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }
          collideBricks(b);
          collidePaddle(b);
          if (b.y - b.r > h) { lost = true; break; }
        }
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 12) b.trail.shift();
        if (lost) {
          particles.emit({ x: b.x, y: h - 2, color: '#ff4081', count: 10, speed: 160, life: 0.5, size: 3 });
          balls.splice(i, 1);
        }
      }
      if (balls.length === 0) loseLife();
    }

    function collideBricks(b) {
      var BL = brickLayout();
      for (var k = 0; k < bricks.length; k++) {
        var br = bricks[k]; if (!br.alive) continue;
        var R = brickRect(br, BL);
        var nx = M.clamp(b.x, R.x, R.x + R.w), ny = M.clamp(b.y, R.y, R.y + R.h);
        var dx = b.x - nx, dy = b.y - ny;
        if (dx * dx + dy * dy <= b.r * b.r) {
          if (dx === 0 && dy === 0) b.vy = -b.vy;
          else if (Math.abs(dx) > Math.abs(dy)) b.vx = dx > 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
          else b.vy = dy > 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
          var d = Math.hypot(dx, dy) || 1;
          b.x = nx + dx / d * (b.r + 0.5); b.y = ny + dy / d * (b.r + 0.5);
          hitBrick(br, R);
          return;
        }
      }
    }

    function hitBrick(br, R) {
      var cx = R.x + R.w / 2, cy = R.y + R.h / 2;
      if (br.hp > 1) {
        br.hp--; Au.hit(); shake.add(0.04);
        particles.emit({ x: cx, y: cy, color: brickColor(br), count: 4, speed: 130, life: 0.3, size: 2 });
      } else {
        br.alive = false; combo++;
        score += Math.round(br.maxHp * 10 * (1 + combo * 0.4));
        Au.merge(Math.min(9, 2 + (combo >> 1)));
        shake.add(Math.min(0.4, 0.08 + combo * 0.02));
        particles.emit({ x: cx, y: cy, color: brickColor(br), count: 18, speed: 250, life: 0.6, size: 3 });
        if (M.chance(0.16)) {
          var type = M.pick(['multi', 'expand', 'slow', 'life', 'multi', 'expand']);
          powerups.push({ x: cx, y: cy, w: 30, h: 16, vy: 135, type: type });
        }
        api.saveScore(score);
      }
    }

    function collidePaddle(b) {
      if (b.vy <= 0) return;
      var px = paddle.x - paddle.w / 2, py = paddle.y - paddle.h / 2;
      var nx = M.clamp(b.x, px, px + paddle.w), ny = M.clamp(b.y, py, py + paddle.h);
      var dx = b.x - nx, dy = b.y - ny;
      if (dx * dx + dy * dy <= b.r * b.r) {
        var hit = M.clamp((b.x - paddle.x) / (paddle.w / 2), -1, 1);
        var ang = hit * 1.05;
        var spd = Math.hypot(b.vx, b.vy);
        b.vx = spd * Math.sin(ang); b.vy = -Math.abs(spd * Math.cos(ang));
        b.y = paddle.y - paddle.h / 2 - b.r - 0.5;
        combo = 0; paddleFlash = 1; Au.bounce();
      }
    }

    function updatePowerups(dt, w, h) {
      var pr = { x: paddle.x - paddle.w / 2, y: paddle.y - paddle.h / 2, w: paddle.w, h: paddle.h };
      for (var i = powerups.length - 1; i >= 0; i--) {
        var p = powerups[i];
        p.y += p.vy * dt;
        if (M.rectHit({ x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h }, pr)) {
          applyPowerup(p.type);
          particles.emit({ x: p.x, y: p.y, color: PTYPES[p.type].c, count: 14, speed: 200, life: 0.5, size: 3 });
          powerups.splice(i, 1); continue;
        }
        if (p.y - p.h > h) powerups.splice(i, 1);
      }
    }

    function applyPowerup(type) {
      Au.powerup();
      if (type === 'multi') {
        var add = [];
        for (var i = 0; i < balls.length; i++) {
          var b = balls[i];
          for (var j = 0; j < 2; j++) {
            var ang = -Math.PI / 2 + M.rand(-0.7, 0.7);
            var spd = Math.hypot(b.vx, b.vy) || baseSpeed;
            add.push({ x: b.x, y: b.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: b.r, trail: [] });
          }
        }
        balls = balls.concat(add).slice(0, 14);
      } else if (type === 'expand') {
        paddle.targetW = Math.min(cv.w * 0.5, paddle.baseW * 1.7); expandTimer = 12;
      } else if (type === 'slow') { slowTimer = 8; }
      else if (type === 'life') { lives++; }
    }

    function loseLife() {
      lives--; combo = 0; shake.add(0.55); Au.explosion();
      if (lives <= 0) { state = 'over'; newRecord = score > prevBest; api.saveScore(score); Au.gameover(); }
      else { resetBall(); state = 'ready'; }
    }

    function nextLevel() {
      level++; banner = 2; Au.levelup();
      baseSpeed = Math.min(640, 350 + level * 22);
      buildLevel(); resetBall(); state = 'ready';
    }

    // ---- render ----
    function render() {
      if (cv.w < 2) return;
      var ctx = cv.ctx, w = cv.w, h = cv.h;
      var bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a0a18'); bg.addColorStop(1, '#0c0420');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      drawGrid(ctx, w, h);

      ctx.save();
      ctx.translate(shake.x, shake.y);

      // bricks
      var BL = brickLayout();
      for (var k = 0; k < bricks.length; k++) {
        var br = bricks[k]; if (!br.alive) continue;
        var R = brickRect(br, BL);
        var col = brickColor(br);
        ctx.save();
        ctx.shadowColor = col; ctx.shadowBlur = 12;
        ctx.fillStyle = col;
        roundRect(ctx, R.x, R.y, R.w, R.h, 5); ctx.fill();
        if (br.maxHp > 1) {
          ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff';
          ctx.fillRect(R.x + 3, R.y + 3, (R.w - 6) * (br.hp / br.maxHp), 2);
        }
        ctx.restore();
      }

      // powerups
      for (k = 0; k < powerups.length; k++) {
        var p = powerups[k], def = PTYPES[p.type];
        ctx.save();
        ctx.shadowColor = def.c; ctx.shadowBlur = 14; ctx.fillStyle = def.c;
        roundRect(ctx, p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, 5); ctx.fill();
        ctx.shadowBlur = 0; ctx.fillStyle = '#06121a';
        ctx.font = '800 13px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(def.t, p.x, p.y + 1);
        ctx.restore();
      }

      // ball trails + balls
      for (k = 0; k < balls.length; k++) {
        var b = balls[k];
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (var ti = 0; ti < b.trail.length; ti++) {
          var tp = b.trail[ti], a = ti / b.trail.length;
          ctx.globalAlpha = a * 0.5; ctx.fillStyle = '#00f0ff';
          ctx.beginPath(); ctx.arc(tp.x, tp.y, b.r * a, 0, M.TAU); ctx.fill();
        }
        ctx.restore();
        ctx.save();
        ctx.shadowColor = '#bffcff'; ctx.shadowBlur = 16; ctx.fillStyle = '#eafffe';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, M.TAU); ctx.fill();
        ctx.restore();
      }

      // paddle
      ctx.save();
      ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = 18;
      var pg = ctx.createLinearGradient(0, paddle.y - paddle.h / 2, 0, paddle.y + paddle.h / 2);
      pg.addColorStop(0, '#bffcff'); pg.addColorStop(1, '#00b8d4');
      ctx.fillStyle = pg;
      roundRect(ctx, paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h, paddle.h / 2); ctx.fill();
      if (paddleFlash > 0) { ctx.globalAlpha = paddleFlash; ctx.fillStyle = '#fff'; ctx.fill(); }
      ctx.restore();

      particles.draw(ctx);
      ctx.restore();

      drawHUD(ctx, w, h);

      if (banner > 0 && state !== 'over') {
        ctx.save(); ctx.globalAlpha = Math.min(1, banner);
        ctx.textAlign = 'center'; ctx.fillStyle = '#00f0ff';
        ctx.font = '800 30px ' + FONT; ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = 16;
        ctx.fillText('LEVEL ' + level, w / 2, h * 0.4);
        ctx.restore();
      }
      if (state === 'ready') hint(ctx, w, h, 'Move with mouse / arrows', 'Click or SPACE to launch');
      if (state === 'over') {
        overlay(ctx, w, h, newRecord ? 'NEW RECORD!' : 'GAME OVER',
          ['Score  ' + score.toLocaleString(), 'Best  ' + api.getHigh().toLocaleString(), '', 'Click or SPACE to play again']);
      }
    }

    function drawGrid(ctx, w, h) {
      ctx.save(); ctx.strokeStyle = 'rgba(80,60,160,0.12)'; ctx.lineWidth = 1;
      for (var x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (var y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.restore();
    }

    function drawHUD(ctx, w, h) {
      ctx.save(); ctx.textBaseline = 'top';
      ctx.fillStyle = '#eafffe'; ctx.font = '800 24px ' + FONT;
      ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = 8;
      ctx.fillText(score.toLocaleString(), 14, 12);
      ctx.shadowBlur = 0;
      ctx.font = '600 12px ' + FONT; ctx.fillStyle = '#ff7ae0';
      ctx.textAlign = 'center'; ctx.fillText('LEVEL ' + level, w / 2, 14);
      if (combo > 1) { ctx.fillStyle = '#39ff14'; ctx.font = '800 18px ' + FONT; ctx.fillText('x' + combo + ' COMBO', w / 2, 30); }
      ctx.textAlign = 'left';
      // lives
      for (var i = 0; i < lives; i++) {
        var lx = w - 18 - i * 22, ly = 22;
        ctx.fillStyle = '#ff4081'; ctx.shadowColor = '#ff4081'; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.moveTo(lx, ly - 7); ctx.lineTo(lx + 7, ly); ctx.lineTo(lx, ly + 7); ctx.lineTo(lx - 7, ly); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    var loop = new A.Loop(update, render);
    newGame();
    loop.start();
    return { destroy: function () { loop.stop(); input.destroy(); cv.destroy(); } };
  }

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
  function hint(ctx, w, h, a, b) {
    ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#cfefff'; ctx.font = '600 16px ' + FONT;
    ctx.fillText(a, w / 2, h - 96); ctx.fillStyle = '#7af9ff'; ctx.font = '700 18px ' + FONT;
    ctx.fillText(b, w / 2, h - 72); ctx.restore();
  }
  function overlay(ctx, w, h, title, lines) {
    ctx.save(); ctx.fillStyle = 'rgba(6,4,18,0.74)'; ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#00f0ff'; ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = 22;
    ctx.font = '800 ' + Math.min(46, w * 0.1) + 'px ' + FONT;
    ctx.fillText(title, w / 2, h / 2 - 70); ctx.shadowBlur = 0;
    ctx.font = '600 17px ' + FONT; ctx.fillStyle = '#cfefff';
    for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], w / 2, h / 2 - 10 + i * 26);
    ctx.restore();
  }

  A.registerGame({
    id: 'neon-breakout',
    title: 'Neon Breakout',
    category: 'Arcade',
    blurb: 'Brick-breaker reimagined: combo multipliers, multiball, expanding paddles and endless procedural levels.',
    accent: '#00f0ff',
    create: create,
    thumb: function (ctx, w, h) {
      var bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0a0a18'); bg.addColorStop(1, '#0c0420');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      var cols = 5, pad = 10, gap = 5, bw = (w - pad * 2 - gap * (cols - 1)) / cols;
      for (var r = 0; r < 3; r++) for (var c = 0; c < cols; c++) {
        ctx.fillStyle = 'hsl(' + ((r * 50 + c * 20) % 360) + ',95%,55%)';
        roundRect(ctx, pad + c * (bw + gap), 18 + r * 16, bw, 11, 3); ctx.fill();
      }
      ctx.fillStyle = '#bffcff'; ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = 10;
      roundRect(ctx, w / 2 - 26, h - 24, 52, 9, 4); ctx.fill();
      ctx.beginPath(); ctx.arc(w / 2 + 14, h - 40, 6, 0, Math.PI * 2); ctx.fillStyle = '#eafffe'; ctx.fill();
    }
  });
})(window.Arcade);
