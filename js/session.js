(() => {
  'use strict';

  const preview = new URLSearchParams(location.search).get('preview') === 'lab' && window.parent !== window;
  const memory = new Map();
  const origin = location.origin;
  const sameOrigin = event => event.origin === origin;
  const targetOrigin = origin === 'null' ? '*' : origin;

  function storage() {
    if (!preview) {
      try { return window.localStorage; } catch (_) {}
    }
    return {
      getItem: key => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, String(value))
    };
  }

  window.AquariumSession = { preview, storage: storage(), sameOrigin, targetOrigin };
})();
