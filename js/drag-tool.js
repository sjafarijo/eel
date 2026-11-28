(() => {
  'use strict';

  function dragTool(button, { start, move, end }) {
    const source = button.querySelector('img');
    let active;
    let suppressClick = false;

    function position(event) {
      active.ghost.style.setProperty('--ghost-x', `${event.clientX}px`);
      active.ghost.style.setProperty('--ghost-y', `${event.clientY}px`);
    }

    button.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || active) return;
      suppressClick = false;
      active = { id: event.pointerId, x: event.clientX, y: event.clientY, ghost: null };
      button.setPointerCapture(event.pointerId);
      start?.(event);
    });

    button.addEventListener('pointermove', event => {
      if (active?.id !== event.pointerId) return;
      if (!active.ghost) {
        if (Math.hypot(event.clientX - active.x, event.clientY - active.y) < 5) return;
        active.ghost = source.cloneNode();
        active.ghost.className = 'drag-ghost';
        active.ghost.style.setProperty('--ghost-size', `${Math.max(37, source.clientWidth * 1.18)}px`);
        document.body.append(active.ghost);
        button.dataset.dragging = 'true';
      }
      position(event);
      move?.(event);
    });

    function finish(event) {
      if (active?.id !== event.pointerId) return;
      suppressClick = Boolean(active.ghost);
      active.ghost?.remove();
      active = null;
      button.dataset.dragging = 'false';
      end?.(event, suppressClick && event.type === 'pointerup');
    }

    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, finish);
    button.addEventListener('click', event => {
      if (!suppressClick || !event.detail) return;
      suppressClick = false;
      event.stopImmediatePropagation();
    }, true);
  }

  window.AquariumDragTool = dragTool;
})();
