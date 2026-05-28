/* NEON SNAKE — Classic.
   Grid snake with smoothly interpolated motion between cells, pulsing food,
   scaling speed, particle bursts on eat and a death explosion + screen shake.
   Each segment is rendered by lerping from the cell behind it toward its own
   cell using the fractional step progress, which gives the snake a fluid glide
   instead of the usual hard grid hops. */
(function (A) {
  'use strict';
  var M = A.Math, Au = A.Audio;
  var FONT = '"Rajdhani","Segoe UI",system-ui,sans-serif';
  var GRID = 18;
  var DIRS = { up: { r: -1, c: 0 }, down: { r: 1, c: 0 }, left: { r: 0, c: -1 }, right: { r: 0, c: 1 } };

  function create(mount, api) {
    var cv = A.Canvas.create(mount);
    var input = new A.Input(cv.canvas);
    var particles = new A.ParticleSystem(500);
    var shake = new A.Shake();

    var cells, dir, nextDir, tailFrom, food, foodPulse;
    var acc, stepTime, eaten, score, state, prevBest, newRecord, foodEaten;

    function newGame() {
      var mid = (GRID / 2) | 0;
      cells = [{ r: mid, c: 5 }, { r: mid, c: 4 }, { r: mid, c: 3 }];
      dir = DIRS.right; nextDir = dir;
      tailFrom = { r: mid, c: 2 };
      acc = 0; stepTime = 0.16; eaten = 0; foodEaten = 0; score = 0;
      state = 'ready'; prevBest = api.getHigh(); newRecord = false;
      placeFood(); foodPulse = 0;
      Au.resume();
    }

    function placeFood() {
      var occupied = {};
      for (var i = 0; i < cells.length; i++) occupied[cells[i].r + ',' + cells[i].c] = true;
      var empty = [];
      for (var r = 0; r < GRID; r++) for (var c = 0; c < GRID; c++) if (!occupied[r + ',' + c]) empty.push({ r: r, c: c });
      food = empty.length ? M.pick(empty) : null;
    }

    function setDir(name) {
      var d = DIRS[name]; if (!d) return;
      if (d.r === -dir.r && d.c === -dir.c) return; // no reversing
      nextDir = d;
    }

    function step() {
      dir = nextDir;
      var head = cells[0];
      var nh = { r: head.r + dir.r, c: head.c + dir.c };

      // death: walls
      if (nh.r < 0 || nh.c < 0 || nh.r >= GRID || nh.c >= GRID) return die(nh);
      // death: self (tail moves away unless eating, so exclude last)
      for (var i = 0; i < cells.length - 1; i++) {
        if (cells[i].r === nh.r && cells[i].c === nh.c) return die(nh);
      }

      var eating = food && nh.r === food.r && nh.c === food.c;
      var oldTail = cells[cells.length - 1];
      cells.unshift(nh);
      if (eating) {
        tailFrom = { r: oldTail.r, c: oldTail.c };
        eaten++; foodEaten++; score = foodEaten * 10 + (cells.length - 3) * 2;
        stepTime = Math.max(0.06, 0.16 - foodEaten * 0.005);
        Au.eat(foodEaten);
        shake.add(0.18);
        var fc = cellCenter(food.r, food.c);
        particles.emit({ x: fc.x, y: fc.y, color: '#ff2d6f', count: 16, speed: 200, life: 0.55, size: 3 });
        particles.emit({ x: fc.x, y: fc.y, color: '#ffd740', count: 8, speed: 120, life: 0.4, size: 2 });
        api.saveScore(score);
        placeFood();
        if (!food) { state = 'over'; newRecord = score > prevBest; Au.levelup(); } // grid filled = win
      } else {
        tailFrom = { r: oldTail.r, c: oldTail.c };
        cells.pop();
      }
    }

    function die(at) {
      state = 'over'; newRecord = score > prevBest;
      api.saveScore(score);
      shake.add(1); Au.explosion();
      var p = cellCenter(M.clamp(at.r, 0, GRID - 1), M.clamp(at.c, 0, GRID - 1));
      for (var i = 0; i < 50; i++) {
        particles.emit({ x: p.x, y: p.y, color: M.pick(['#39ff14', '#00f0ff', '#ffffff', '#9dff5e']),
          speed: M.rand(120, 420), life: M.rand(0.5, 1), size: M.rand(2, 5) });
      }
      setTimeout(function () { if (state === 'over') Au.gameover(); }, 250);
    }

    // ---- input ----
    var KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
    input.onKeyDown = function (code) {
      if (code === 'Space' || code === 'Enter') {
        if (state === 'ready') state = 'playing';
        else if (state === 'over') newGame();
        return;
      }
      if (KEYMAP[code]) { if (state === 'ready') state = 'playing'; setDir(KEYMAP[code]); }
    };
    input.onSwipe = function (d) {
      if (state === 'over') { newGame(); return; }
      if (state === 'ready') state = 'playing';
      setDir(d);
    };
    input.onPointerDown = function () {
      if (state === 'ready') state = 'playing';
      else if (state === 'over') newGame();
    };

    // ---- layout ----
    function field() {
      var w = cv.w, h = cv.h, hud = 58, margin = 12;
      var side = Math.max(120, Math.min(w - margin * 2, h - hud - margin));
      var cell = side / GRID;
      return { side: cell * GRID, cell: cell, ox: (w - cell * GRID) / 2, oy: hud + (h - hud - cell * GRID) / 2 };
    }
    function cellCenter(r, c) {
      var F = field();
      return { x: F.ox + c * F.cell + F.cell / 2, y: F.oy + r * F.cell + F.cell / 2 };
    }

    // ---- update / render ----
    function update(dt) {
      if (cv.w < 2) return;
      particles.update(dt); shake.update(dt, 14);
      foodPulse += dt * 5;
      if (state !== 'playing') return;
      acc += dt;
      var guard = 0;
      while (acc >= stepTime && guard < 5) { acc -= stepTime; step(); guard++; if (state !== 'playing') break; }
    }

    function render() {
      if (cv.w < 2) return;
      var ctx = cv.ctx, w = cv.w, h = cv.h, F = field();
      var bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#06120a'); bg.addColorStop(1, '#0a1810');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(shake.x, shake.y);

      // board + grid
      ctx.fillStyle = 'rgba(57,255,20,0.05)';
      roundRect(ctx, F.ox, F.oy, F.side, F.side, 10); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(57,255,20,0.3)'; ctx.stroke();
      ctx.save(); ctx.beginPath(); roundRect(ctx, F.ox, F.oy, F.side, F.side, 10); ctx.clip();
      ctx.strokeStyle = 'rgba(57,255,20,0.07)'; ctx.lineWidth = 1;
      for (var g = 1; g < GRID; g++) {
        ctx.beginPath(); ctx.moveTo(F.ox + g * F.cell, F.oy); ctx.lineTo(F.ox + g * F.cell, F.oy + F.side); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(F.ox, F.oy + g * F.cell); ctx.lineTo(F.ox + F.side, F.oy + g * F.cell); ctx.stroke();
      }
      ctx.restore();

      // food
      if (food) {
        var fc = cellCenter(food.r, food.c);
        var pr = F.cell * 0.34 + Math.sin(foodPulse) * F.cell * 0.05;
        ctx.save(); ctx.shadowColor = '#ff2d6f'; ctx.shadowBlur = 18; ctx.fillStyle = '#ff2d6f';
        ctx.beginPath(); ctx.arc(fc.x, fc.y, pr, 0, M.TAU); ctx.fill();
        ctx.fillStyle = '#ffd6e4'; ctx.beginPath(); ctx.arc(fc.x - pr * 0.3, fc.y - pr * 0.3, pr * 0.3, 0, M.TAU); ctx.fill();
        ctx.restore();
      }

      // snake
      var prog = (state === 'playing') ? M.clamp(acc / stepTime, 0, 1) : 1;
      var n = cells.length;
      for (var i = n - 1; i >= 0; i--) {
        var from = (i < n - 1) ? cells[i + 1] : tailFrom;
        var toC = cells[i];
        var fx = F.ox + from.c * F.cell + F.cell / 2, fy = F.oy + from.r * F.cell + F.cell / 2;
        var tx = F.ox + toC.c * F.cell + F.cell / 2, ty = F.oy + toC.r * F.cell + F.cell / 2;
        var x = M.lerp(fx, tx, prog), y = M.lerp(fy, ty, prog);
        var sz = F.cell * (i === 0 ? 0.92 : 0.82);
        var lit = 50 + (1 - i / n) * 18;
        ctx.save();
        ctx.shadowColor = '#39ff14'; ctx.shadowBlur = i === 0 ? 20 : 12;
        ctx.fillStyle = 'hsl(110,100%,' + lit + '%)';
        roundRect(ctx, x - sz / 2, y - sz / 2, sz, sz, sz * 0.3); ctx.fill();
        ctx.restore();
        if (i === 0) {
          ctx.fillStyle = '#06120a';
          var ex = dir.c * sz * 0.18, ey = dir.r * sz * 0.18;
          var ox2 = -dir.r * sz * 0.2, oy2 = dir.c * sz * 0.2;
          dot(ctx, x + ex + ox2, y + ey + oy2, sz * 0.1);
          dot(ctx, x + ex - ox2, y + ey - oy2, sz * 0.1);
        }
      }

      particles.draw(ctx);
      ctx.restore();

      drawHUD(ctx, w);
      if (state === 'ready') overlay(ctx, w, h, 'NEON SNAKE', ['Steer with arrows / WASD / swipe', 'Eat the orbs · don\'t bite yourself', '', 'Press any direction or SPACE to slither']);
      if (state === 'over') overlay(ctx, w, h, newRecord ? 'NEW RECORD!' : 'GAME OVER', ['Score  ' + score.toLocaleString(), 'Length  ' + cells.length, 'Best  ' + api.getHigh().toLocaleString(), '', 'Tap / SPACE to retry']);
    }

    function drawHUD(ctx, w) {
      ctx.save(); ctx.textBaseline = 'top';
      ctx.fillStyle = '#9dff5e'; ctx.font = '800 24px ' + FONT; ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 8;
      ctx.fillText(score.toLocaleString(), 14, 14); ctx.shadowBlur = 0;
      ctx.textAlign = 'right'; ctx.fillStyle = '#ff7ae0'; ctx.font = '600 12px ' + FONT;
      ctx.fillText('BEST', w - 14, 32);
      ctx.fillStyle = '#ffd6f5'; ctx.font = '700 20px ' + FONT;
      ctx.fillText(Math.max(api.getHigh(), score).toLocaleString(), w - 14, 12);
      ctx.restore();
    }

    var loop = new A.Loop(update, render);
    newGame();
    loop.start();
    return { destroy: function () { loop.stop(); input.destroy(); cv.destroy(); } };
  }

  function dot(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, M.TAU); ctx.fill(); }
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
    ctx.save(); ctx.fillStyle = 'rgba(4,12,6,0.74)'; ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#39ff14'; ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 22;
    ctx.font = '800 ' + Math.min(44, w * 0.1) + 'px ' + FONT;
    ctx.fillText(title, w / 2, h / 2 - 78); ctx.shadowBlur = 0;
    ctx.font = '600 16px ' + FONT; ctx.fillStyle = '#dfffd0';
    for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], w / 2, h / 2 - 18 + i * 25);
    ctx.restore();
  }

  A.registerGame({
    id: 'neon-snake',
    title: 'Neon Snake',
    category: 'Classic',
    blurb: 'The timeless serpent, supercharged: fluid gliding motion, accelerating tempo and juicy neon trails.',
    accent: '#39ff14',
    create: create,
    thumb: function (ctx, w, h) {
      var bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#06120a'); bg.addColorStop(1, '#0a1810');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      var pts = [[0.25, 0.7], [0.4, 0.7], [0.55, 0.7], [0.55, 0.5], [0.55, 0.32], [0.7, 0.32]];
      for (var i = pts.length - 1; i >= 0; i--) {
        ctx.fillStyle = 'hsl(110,100%,' + (50 + (1 - i / pts.length) * 18) + '%)';
        ctx.shadowColor = '#39ff14'; ctx.shadowBlur = i === pts.length - 1 ? 16 : 8;
        var s = w * 0.1;
        roundRect(ctx, pts[i][0] * w - s / 2, pts[i][1] * h - s / 2, s, s, s * 0.3); ctx.fill();
      }
      ctx.shadowColor = '#ff2d6f'; ctx.fillStyle = '#ff2d6f';
      ctx.beginPath(); ctx.arc(w * 0.3, h * 0.35, w * 0.06, 0, Math.PI * 2); ctx.fill();
    }
  });
})(window.Arcade);
