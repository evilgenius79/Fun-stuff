/* 2048 — Puzzle.
   The merge classic, fully juiced: eased tile slides, merge-pop scaling,
   spawn animations, neon value palette, keyboard + swipe. Move logic follows
   the canonical traversal algorithm; rendering interpolates each tile from its
   previous cell to its target cell during a short slide, then pops merges. */
(function (A) {
  'use strict';
  var M = A.Math, Au = A.Audio;
  var SIZE = 4;
  var SLIDE = 0.10, POP = 0.16, APPEAR = 0.14;
  var FONT = '"Rajdhani","Segoe UI",system-ui,sans-serif';

  function create(mount, api) {
    var cv = A.Canvas.create(mount);
    var input = new A.Input(cv.canvas);
    var particles = new A.ParticleSystem(400);
    var shake = new A.Shake();

    var cells, removing, anim, score, won, winBanner, state, prevBest, newRecord;
    var idc = 0;

    function blankGrid() {
      cells = [];
      for (var r = 0; r < SIZE; r++) { cells.push([null, null, null, null]); }
    }
    function eachTile(fn) {
      for (var r = 0; r < SIZE; r++) for (var c = 0; c < SIZE; c++) if (cells[r][c]) fn(cells[r][c]);
    }
    function emptyCells() {
      var out = [];
      for (var r = 0; r < SIZE; r++) for (var c = 0; c < SIZE; c++) if (!cells[r][c]) out.push({ r: r, c: c });
      return out;
    }
    function spawnRandom() {
      var e = emptyCells();
      if (!e.length) return null;
      var cell = M.pick(e);
      var t = { id: ++idc, value: M.chance(0.9) ? 2 : 4, r: cell.r, c: cell.c, pr: cell.r, pc: cell.c, pop: 0, appear: APPEAR, mergedThisMove: false, willDouble: false, removing: false };
      cells[cell.r][cell.c] = t;
      return t;
    }

    function newGame() {
      blankGrid();
      removing = [];
      anim = { sliding: false, t: 0, dur: SLIDE };
      score = 0; won = false; winBanner = 0; state = 'play';
      prevBest = api.getHigh(); newRecord = false;
      spawnRandom(); spawnRandom();
      Au.resume();
    }

    // ---- move logic ----
    var vectors = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } };
    function within(x, y) { return x >= 0 && x < SIZE && y >= 0 && y < SIZE; }
    function traversals(vec) {
      var rows = [0, 1, 2, 3], cols = [0, 1, 2, 3];
      if (vec.y === 1) rows = [3, 2, 1, 0];
      if (vec.x === 1) cols = [3, 2, 1, 0];
      return { rows: rows, cols: cols };
    }
    function findFarthest(c, r, vec) {
      var pc, pr;
      do { pc = c; pr = r; c += vec.x; r += vec.y; } while (within(c, r) && !cells[r][c]);
      return { fc: pc, fr: pr, nc: c, nr: r };
    }

    function move(dir) {
      if (state !== 'play' || anim.sliding) return;
      var vec = vectors[dir]; if (!vec) return;
      var trav = traversals(vec);
      var moved = false;
      removing = [];
      eachTile(function (t) { t.pr = t.r; t.pc = t.c; t.mergedThisMove = false; t.willDouble = false; });

      for (var i = 0; i < SIZE; i++) {
        for (var j = 0; j < SIZE; j++) {
          var r = trav.rows[i], c = trav.cols[j];
          var tile = cells[r][c];
          if (!tile) continue;
          var f = findFarthest(c, r, vec);
          var nextTile = within(f.nc, f.nr) ? cells[f.nr][f.nc] : null;
          if (nextTile && nextTile.value === tile.value && !nextTile.mergedThisMove) {
            cells[r][c] = null;
            tile.r = f.nr; tile.c = f.nc; tile.removing = true;
            removing.push(tile);
            nextTile.mergedThisMove = true; nextTile.willDouble = true;
            moved = true;
          } else if (f.fr !== r || f.fc !== c) {
            cells[r][c] = null;
            cells[f.fr][f.fc] = tile;
            tile.r = f.fr; tile.c = f.fc;
            moved = true;
          }
        }
      }

      if (moved) { anim.sliding = true; anim.t = 0; Au.move(); }
    }

    function finalize() {
      anim.sliding = false;
      removing = [];
      var L = layout();
      eachTile(function (t) {
        if (t.willDouble) {
          t.value *= 2; score += t.value;
          t.willDouble = false; t.mergedThisMove = false;
          t.pop = POP;
          Au.merge(Math.log(t.value) / Math.LN2);
          if (t.value >= 64) {
            var ctr = cellCenter(L, t.r, t.c);
            var hue = (Math.log(t.value) / Math.LN2 * 32) % 360;
            particles.emit({ x: ctr.x, y: ctr.y, color: 'hsl(' + hue + ',100%,65%)', count: 14, speed: 200, life: 0.5, size: 3 });
            shake.add(Math.min(0.3, 0.05 + t.value / 4096));
          }
          if (t.value >= 2048 && !won) { won = true; winBanner = 3.2; Au.levelup(); }
        }
        t.pr = t.r; t.pc = t.c;
      });
      spawnRandom();
      api.saveScore(score);
      if (!movesAvailable()) { state = 'over'; newRecord = score > prevBest; Au.gameover(); }
    }

    function movesAvailable() {
      for (var r = 0; r < SIZE; r++) for (var c = 0; c < SIZE; c++) {
        var t = cells[r][c];
        if (!t) return true;
        if (c < SIZE - 1 && cells[r][c + 1] && cells[r][c + 1].value === t.value) return true;
        if (r < SIZE - 1 && cells[r + 1][c] && cells[r + 1][c].value === t.value) return true;
      }
      return false;
    }

    // ---- input ----
    var KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
    input.onKeyDown = function (code) {
      if (state === 'over' && (code === 'Space' || code === 'Enter' || code === 'KeyR')) { newGame(); return; }
      if (code === 'KeyR') { newGame(); return; }
      if (KEYMAP[code]) move(KEYMAP[code]);
    };
    input.onSwipe = function (dir) {
      if (state === 'over') { newGame(); return; }
      move(dir);
    };
    input.onPointerDown = function () { if (state === 'over') newGame(); else Au.resume(); };

    // ---- layout ----
    function layout() {
      var w = cv.w, h = cv.h, hud = 78;
      var avail = Math.max(120, Math.min(w - 24, h - hud - 18));
      var gap = avail * 0.028;
      var cell = (avail - gap * (SIZE + 1)) / SIZE;
      var ox = (w - avail) / 2;
      var oy = hud + (h - hud - avail) / 2;
      return { size: avail, gap: gap, cell: cell, ox: ox, oy: oy };
    }
    function cellCenter(L, r, c) {
      return { x: L.ox + L.gap + c * (L.cell + L.gap) + L.cell / 2, y: L.oy + L.gap + r * (L.cell + L.gap) + L.cell / 2 };
    }

    // ---- update / render ----
    function update(dt) {
      if (cv.w < 2) return;
      if (anim.sliding) { anim.t += dt; if (anim.t >= anim.dur) { anim.t = anim.dur; finalize(); } }
      eachTile(function (t) {
        if (t.pop > 0) t.pop = Math.max(0, t.pop - dt);
        if (t.appear > 0) t.appear = Math.max(0, t.appear - dt);
      });
      if (winBanner > 0) winBanner -= dt;
      particles.update(dt);
      shake.update(dt, 9);
    }

    function render() {
      if (cv.w < 2) return;
      var ctx = cv.ctx, w = cv.w, h = cv.h, L = layout();

      var bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0c0a1a'); bg.addColorStop(1, '#160a22');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

      drawHUD(ctx, w, L);

      ctx.save();
      ctx.translate(shake.x, shake.y);

      // board panel
      ctx.fillStyle = 'rgba(120,80,200,0.10)';
      roundRect(ctx, L.ox, L.oy, L.size, L.size, L.size * 0.04); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(170,120,255,0.35)'; ctx.stroke();

      // empty slots
      for (var r = 0; r < SIZE; r++) for (var c = 0; c < SIZE; c++) {
        var ctr = cellCenter(L, r, c);
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        roundRect(ctx, ctr.x - L.cell / 2, ctr.y - L.cell / 2, L.cell, L.cell, L.cell * 0.12); ctx.fill();
      }

      // sliding sources (under)
      if (anim.sliding) { for (var i = 0; i < removing.length; i++) drawTile(ctx, L, removing[i]); }
      // tiles
      eachTile(function (t) { drawTile(ctx, L, t); });

      particles.draw(ctx);
      ctx.restore();

      if (winBanner > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, winBanner);
        ctx.textAlign = 'center'; ctx.fillStyle = '#39ff14';
        ctx.font = '800 28px ' + FONT; ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 16;
        ctx.fillText('2048 REACHED — KEEP GOING!', w / 2, L.oy - 14);
        ctx.restore();
      }

      if (state === 'over') {
        ctx.save();
        ctx.fillStyle = 'rgba(8,4,20,0.74)';
        roundRect(ctx, L.ox, L.oy, L.size, L.size, L.size * 0.04); ctx.fill();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ff4081'; ctx.shadowColor = '#ff4081'; ctx.shadowBlur = 20;
        ctx.font = '800 ' + Math.min(44, L.size * 0.13) + 'px ' + FONT;
        ctx.fillText(newRecord ? 'NEW BEST!' : 'NO MOVES', w / 2, L.oy + L.size / 2 - 40);
        ctx.shadowBlur = 0; ctx.fillStyle = '#ffd6f5'; ctx.font = '600 18px ' + FONT;
        ctx.fillText('Score  ' + score.toLocaleString(), w / 2, L.oy + L.size / 2 + 6);
        ctx.fillStyle = '#cfefff';
        ctx.fillText('Tap / SPACE / R to play again', w / 2, L.oy + L.size / 2 + 38);
        ctx.restore();
      }
    }

    function tileScale(t) {
      var s = 1;
      if (t.appear > 0) s = M.easeOutBack(1 - t.appear / APPEAR);
      if (t.pop > 0) { var p = t.pop / POP; s *= 1 + 0.22 * Math.sin(p * Math.PI); }
      return Math.max(0, s);
    }
    function drawTile(ctx, L, t) {
      var ctr;
      if (anim.sliding) {
        var e = M.easeOutCubic(anim.t / anim.dur);
        var a = cellCenter(L, t.pr, t.pc), b = cellCenter(L, t.r, t.c);
        ctr = { x: M.lerp(a.x, b.x, e), y: M.lerp(a.y, b.y, e) };
      } else { ctr = cellCenter(L, t.r, t.c); }
      var s = L.cell * tileScale(t);
      if (s <= 0) return;
      var x = ctr.x - s / 2, y = ctr.y - s / 2;
      var lv = Math.log(t.value) / Math.LN2;
      var hue = (lv * 32) % 360;
      ctx.save();
      ctx.shadowColor = 'hsl(' + hue + ',100%,60%)'; ctx.shadowBlur = 16;
      var g = ctx.createLinearGradient(x, y, x, y + s);
      g.addColorStop(0, 'hsl(' + hue + ',95%,64%)');
      g.addColorStop(1, 'hsl(' + hue + ',88%,46%)');
      ctx.fillStyle = g;
      roundRect(ctx, x, y, s, s, s * 0.14); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2; ctx.strokeStyle = 'hsla(' + hue + ',100%,82%,0.65)'; ctx.stroke();
      var str = '' + t.value;
      var fs = L.cell * (str.length > 3 ? 0.30 : str.length > 2 ? 0.38 : 0.46);
      ctx.font = '800 ' + fs + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(8,6,20,0.85)';
      ctx.fillText(str, ctr.x, ctr.y + s * 0.02);
      ctx.restore();
    }

    function drawHUD(ctx, w, L) {
      ctx.save();
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#e0c8ff'; ctx.font = '800 30px ' + FONT;
      ctx.shadowColor = '#b388ff'; ctx.shadowBlur = 10;
      ctx.fillText('2048', L.ox, 20);
      ctx.shadowBlur = 0;

      var bw = Math.min(110, (L.size - 10) / 2);
      drawStat(ctx, L.ox + L.size - bw * 2 - 10, 16, bw, 'SCORE', score.toLocaleString());
      drawStat(ctx, L.ox + L.size - bw, 16, bw, 'BEST', Math.max(api.getHigh(), score).toLocaleString());
      ctx.restore();
    }
    function drawStat(ctx, x, y, w, label, val) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      roundRect(ctx, x, y, w, 46, 8); ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a98fd0'; ctx.font = '600 11px ' + FONT;
      ctx.fillText(label, x + w / 2, y + 7);
      ctx.fillStyle = '#fff'; ctx.font = '800 20px ' + FONT;
      ctx.fillText(val, x + w / 2, y + 21);
      ctx.textAlign = 'left';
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

  A.registerGame({
    id: 'merge-2048',
    title: '2048',
    category: 'Puzzle',
    blurb: 'Slide and merge glowing tiles. Chase 2048 — then keep climbing for the high score.',
    accent: '#b388ff',
    create: create,
    thumb: function (ctx, w, h) {
      ctx.fillStyle = '#160a22'; ctx.fillRect(0, 0, w, h);
      var vals = [2, 4, 8, 16, 32, 64, 128, 256, 512];
      var n = 3, pad = w * 0.1, gap = w * 0.04;
      var cell = (w - pad * 2 - gap * (n - 1)) / n;
      for (var i = 0; i < 9; i++) {
        var r = (i / n) | 0, c = i % n;
        var x = pad + c * (cell + gap), y = (h - (cell * n + gap * (n - 1))) / 2 + r * (cell + gap);
        var hue = ((Math.log(vals[i]) / Math.LN2) * 32) % 360;
        ctx.fillStyle = 'hsl(' + hue + ',90%,55%)';
        roundRect(ctx, x, y, cell, cell, cell * 0.16); ctx.fill();
        ctx.fillStyle = 'rgba(8,6,20,0.85)'; ctx.font = '800 ' + cell * 0.34 + 'px "Rajdhani",sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('' + vals[i], x + cell / 2, y + cell / 2);
      }
    }
  });
})(window.Arcade);
