/* Shell UI: header, homepage (hero + hall of fame + filterable card grid),
   category pages, and the game view that mounts/destroys games and wires them
   to the high-score store + audio. Pure DOM, no framework. */
(function (A) {
  'use strict';

  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) for (var k in props) {
      if (k === 'class') n.className = props[k];
      else if (k === 'html') n.innerHTML = props[k];
      else if (k === 'text') n.textContent = props[k];
      else if (k.slice(0, 2) === 'on' && typeof props[k] === 'function') n.addEventListener(k.slice(2), props[k]);
      else n.setAttribute(k, props[k]);
    }
    if (kids) { if (!(kids instanceof Array)) kids = [kids]; kids.forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }); }
    return n;
  }

  var app, activeGame = null, viewCleanup = null, headerBest = null;

  function clearView() {
    if (activeGame) { try { activeGame.destroy(); } catch (e) {} activeGame = null; }
    if (viewCleanup) { try { viewCleanup(); } catch (e) {} viewCleanup = null; }
    headerBest = null;
    app.innerHTML = '';
  }

  // ---- thumbnail ----
  function thumbCanvas(game, w, h) {
    var c = el('canvas', { class: 'thumb' });
    var dpr = window.devicePixelRatio || 1;
    c.width = w * dpr; c.height = h * dpr;
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    try { game.thumb(ctx, w, h); } catch (e) { ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h); }
    return c;
  }

  function gameCard(game) {
    var best = A.Store.getHigh(game.id);
    var card = el('a', { class: 'card', href: '#/g/' + game.id, style: '--accent:' + game.accent });
    card.appendChild(thumbCanvas(game, 320, 170));
    card.appendChild(el('div', { class: 'card-body' }, [
      el('div', { class: 'card-top' }, [
        el('h3', { text: game.title }),
        el('span', { class: 'badge', text: game.category })
      ]),
      el('p', { class: 'blurb', text: game.blurb }),
      el('div', { class: 'card-foot' }, [
        el('span', { class: 'best', html: 'BEST <b>' + best.toLocaleString() + '</b>' }),
        el('span', { class: 'play', text: 'PLAY ▶' })
      ])
    ]));
    return card;
  }

  function grid(games) {
    var g = el('div', { class: 'grid' });
    games.forEach(function (game) { g.appendChild(gameCard(game)); });
    return g;
  }

  // ---- views ----
  function renderHome() {
    var games = A.allGames();
    var featured = games[0];

    var hero = el('section', { class: 'hero' }, [
      el('div', { class: 'hero-inner' }, [
        el('p', { class: 'kicker', text: 'INSERT COIN · PLAYER ONE' }),
        el('h1', { class: 'hero-title', html: 'NEON <span>ARCADE</span>' }),
        el('p', { class: 'hero-sub', text: 'A hand-built collection of fast, juicy browser games. No installs, no loading screens — just press play.' }),
        el('div', { class: 'hero-cta' }, [
          el('a', { class: 'btn primary', href: '#/g/' + featured.id, text: 'PLAY ' + featured.title.toUpperCase() }),
          el('a', { class: 'btn', href: '#games', text: 'BROWSE ALL' })
        ])
      ])
    ]);

    // hall of fame
    var rows = games.map(function (game) {
      var best = A.Store.getHigh(game.id);
      return el('a', { class: 'hof-row', href: '#/g/' + game.id, style: '--accent:' + game.accent }, [
        el('span', { class: 'hof-dot' }),
        el('span', { class: 'hof-name', text: game.title }),
        el('span', { class: 'hof-cat', text: game.category }),
        el('span', { class: 'hof-score', text: best > 0 ? best.toLocaleString() : '—' })
      ]);
    });
    var hof = el('section', { class: 'hof' }, [
      el('h2', { class: 'section-title', html: '<span>★</span> HALL OF FAME' }),
      el('div', { class: 'hof-list' }, rows),
      el('p', { class: 'hof-note', text: A.Store.persistent() ? 'High scores are saved on this device.' : 'Heads up: storage is unavailable, scores reset on reload.' })
    ]);

    // category filter
    var chips = el('div', { class: 'chips' });
    chips.appendChild(el('button', { class: 'chip active', 'data-cat': 'All', text: 'All' }));
    A.categories.forEach(function (cat) {
      if (A.gamesByCategory(cat).length) chips.appendChild(el('button', { class: 'chip', 'data-cat': cat, text: cat }));
    });
    var gridWrap = el('div', {}, grid(games));
    chips.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      chips.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('active'); });
      b.classList.add('active');
      var cat = b.getAttribute('data-cat');
      var list = cat === 'All' ? games : A.gamesByCategory(cat);
      gridWrap.innerHTML = '';
      gridWrap.appendChild(grid(list));
    });

    var gamesSec = el('section', { class: 'games', id: 'games' }, [
      el('h2', { class: 'section-title', html: '<span>◉</span> GAME CABINET' }),
      chips, gridWrap
    ]);

    app.appendChild(el('div', { class: 'page' }, [hero, hof, gamesSec]));
  }

  function renderCategory(cat) {
    var list = A.gamesByCategory(cat);
    var head = el('section', { class: 'page-head' }, [
      el('a', { class: 'back', href: '#/', text: '‹ BACK' }),
      el('h2', { class: 'section-title', text: cat.toUpperCase() })
    ]);
    app.appendChild(el('div', { class: 'page' }, [head, list.length ? grid(list) : el('p', { class: 'empty', text: 'No games here yet.' })]));
  }

  function renderGame(id) {
    var game = A.getGame(id);
    if (!game) { A.Router.home(); return; }

    headerBest = el('b', { text: A.Store.getHigh(id).toLocaleString() });
    var head = el('div', { class: 'game-head', style: '--accent:' + game.accent }, [
      el('a', { class: 'back', href: '#/', text: '‹ LOBBY' }),
      el('div', { class: 'game-id' }, [
        el('h2', { text: game.title }),
        el('span', { class: 'badge', text: game.category })
      ]),
      el('div', { class: 'game-best', html: 'BEST ' }, [headerBest])
    ]);

    var stage = el('div', { class: 'stage' });
    var wrap = el('div', { class: 'game-view' }, [head, stage]);
    app.appendChild(wrap);

    var api = {
      accent: game.accent,
      audio: A.Audio,
      getHigh: function () { return A.Store.getHigh(id); },
      saveScore: function (score) {
        var rec = A.Store.setHigh(id, score);
        if (rec && headerBest) headerBest.textContent = A.Store.getHigh(id).toLocaleString();
        return rec;
      }
    };

    // Defer creation a frame so the stage has a measured size.
    requestAnimationFrame(function () {
      if (A.Router.parse().param !== id) return; // navigated away already
      activeGame = game.create(stage, api);
    });

    // Esc returns to lobby.
    var onKey = function (e) { if (e.key === 'Escape') A.Router.home(); };
    window.addEventListener('keydown', onKey);
    viewCleanup = function () { window.removeEventListener('keydown', onKey); };
  }

  // ---- mute button ----
  function syncMute(btn) {
    var m = A.Audio.isMuted();
    btn.classList.toggle('muted', m);
    btn.textContent = m ? '🔇' : '🔊';
    btn.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
  }

  function buildHeader() {
    var muteBtn = el('button', { class: 'mute', title: 'Toggle sound' });
    syncMute(muteBtn);
    muteBtn.addEventListener('click', function () { A.Audio.resume(); A.Audio.toggleMute(); syncMute(muteBtn); });

    return el('header', { class: 'site-header' }, [
      el('a', { class: 'logo', href: '#/' }, [
        el('span', { class: 'logo-mark', text: '◈' }),
        el('span', { class: 'logo-text', html: 'NEON<b>ARCADE</b>' })
      ]),
      el('nav', { class: 'site-nav' }, [el('a', { href: '#/', text: 'Lobby' }), el('a', { href: '#games', text: 'Games' })]),
      muteBtn
    ]);
  }

  function route(r) {
    clearView();
    if (r.name === 'game') renderGame(r.param);
    else if (r.name === 'category') renderCategory(r.param);
    else renderHome();
    if (r.name !== 'game') window.scrollTo(0, 0);
  }

  function boot() {
    document.body.appendChild(buildHeader());
    app = el('main', { id: 'app' });
    document.body.appendChild(app);
    document.body.appendChild(el('footer', { class: 'site-footer', html: 'Built from scratch with vanilla JS + Canvas · <b>NEON ARCADE</b>' }));
    document.body.appendChild(el('div', { class: 'scanlines' }));

    // First gesture unlocks the audio context.
    var unlock = function () { A.Audio.resume(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    A.Router.onRoute = route;
    A.Router.start();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.Arcade);
