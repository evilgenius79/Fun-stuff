/* Minimal hash router.
   Routes:
     #/            -> { name: 'home' }
     #/c/<Cat>     -> { name: 'category', param: '<Cat>' }
     #/g/<id>      -> { name: 'game', param: '<id>' }
   main.js subscribes via onRoute and is responsible for tearing down the
   previous view (e.g. destroying a running game). */
(function (A) {
  'use strict';

  var Router = {
    onRoute: null,

    parse: function () {
      var hash = location.hash.replace(/^#/, '');
      if (!hash || hash === '/') return { name: 'home' };
      var parts = hash.replace(/^\//, '').split('/');
      if (parts[0] === 'g' && parts[1]) return { name: 'game', param: decodeURIComponent(parts[1]) };
      if (parts[0] === 'c' && parts[1]) return { name: 'category', param: decodeURIComponent(parts[1]) };
      return { name: 'home' };
    },

    go: function (path) {
      if (location.hash === '#' + path) this._fire();
      else location.hash = path;
    },

    home: function () { this.go('/'); },

    _fire: function () { if (this.onRoute) this.onRoute(this.parse()); },

    start: function () {
      var self = this;
      window.addEventListener('hashchange', function () { self._fire(); });
      this._fire();
    }
  };

  A.Router = Router;
})(window.Arcade);
