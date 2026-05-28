/* Neon Arcade — global namespace + game registry.
   Loaded first; every other script attaches to window.Arcade. */
(function () {
  'use strict';
  var A = window.Arcade || {};
  window.Arcade = A;

  A.version = '1.0.0';

  // Ordered list of categories shown in the shell.
  A.categories = ['Action', 'Puzzle', 'Arcade', 'Classic'];

  // Registered games. Each game definition:
  // { id, title, category, blurb, accent, create(mount, api) -> { destroy() }, thumb(ctx,w,h) }
  A._games = [];

  A.registerGame = function (def) {
    if (!def || !def.id) throw new Error('Game needs an id');
    if (A.getGame(def.id)) return; // ignore double-registration
    A._games.push(def);
  };

  A.getGame = function (id) {
    for (var i = 0; i < A._games.length; i++) {
      if (A._games[i].id === id) return A._games[i];
    }
    return null;
  };

  A.allGames = function () { return A._games.slice(); };

  A.gamesByCategory = function (cat) {
    return A._games.filter(function (g) { return g.category === cat; });
  };
})();
