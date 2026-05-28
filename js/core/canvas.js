/* DPR-aware responsive canvas helper.
   Drawing always happens in CSS pixels (logical w/h), while the backing
   store is scaled by devicePixelRatio for crisp rendering. Pointer
   coordinates from input.js therefore line up 1:1 with draw coordinates. */
(function (A) {
  'use strict';

  A.Canvas = {
    // mount: element to fill. Returns a state object with {canvas, ctx, w, h, dpr, resize(), destroy()}.
    create: function (mount) {
      var canvas = document.createElement('canvas');
      canvas.className = 'game-canvas';
      mount.appendChild(canvas);
      var ctx = canvas.getContext('2d');

      var state = { canvas: canvas, ctx: ctx, w: 0, h: 0, dpr: 1, onResize: null };

      function resize() {
        var dpr = window.devicePixelRatio || 1;
        var rect = mount.getBoundingClientRect();
        var w = Math.max(1, Math.round(rect.width));
        var h = Math.max(1, Math.round(rect.height));
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        state.w = w; state.h = h; state.dpr = dpr;
        if (state.onResize) state.onResize(w, h);
      }

      state.resize = resize;

      var ro = null;
      if (window.ResizeObserver) {
        ro = new ResizeObserver(resize);
        ro.observe(mount);
      }
      window.addEventListener('resize', resize);
      // Defer one frame so layout is settled before first measure.
      requestAnimationFrame(resize);
      resize();

      state.destroy = function () {
        if (ro) ro.disconnect();
        window.removeEventListener('resize', resize);
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      };

      return state;
    }
  };
})(window.Arcade);
