(() => {
  'use strict';

  const { preview, storage } = window.AquariumSession;
  if (preview) return;

  const key = 'aquarium-stickers-v1';
  const goals = [
    { id: 'summoner', name: 'Eel Summoner', x: 0.19 },
    { id: 'patient', name: 'Most Patient', x: 0.50, wait: 180, clock: 'patient' },
    { id: 'gentle', name: 'Most Gentle', x: 0.81, wait: 120, clock: 'gentle' }
  ];
  const timedGoals = goals.filter(goal => goal.wait);
  const top = document.querySelector('.sticker-top');
  const bottom = document.querySelector('.sticker-bottom');
  const weeds = document.querySelector('.waiting-weeds');
  const buttons = new Map();
  const clamp = value => Math.min(1, Math.max(0, value));
  let records = read();
  const clocks = { gentle: 0, patient: 0 };
  let last = performance.now();
  let timer;
  let growth = -1;

  function read() {
    try {
      const saved = JSON.parse(storage.getItem(key));
      return Object.fromEntries(goals.flatMap(({ id }) => {
        const record = saved?.[id];
        if (!Number.isFinite(record?.x) || !Number.isFinite(record?.y)) return [];
        return [[id, { zone: record.zone === 'top' ? 'top' : 'bottom', x: clamp(record.x), y: clamp(record.y) }]];
      }));
    } catch (_) { return {}; }
  }

  function save(goal, position, earning = false) {
    const latest = read();
    records = { ...records, ...latest };
    const newlyEarned = earning && !records[goal.id];
    if (!earning || newlyEarned) {
      records[goal.id] = position;
      try { storage.setItem(key, JSON.stringify(records)); } catch (_) {}
    }
    render();
    if (newlyEarned) buttons.get(goal.id).classList.add('sticker-new');
  }

  function earn(id) {
    if (records[id]) return;
    const goal = goals.find(goal => goal.id === id);
    save(goal, { zone: 'bottom', x: goal.x, y: 0.42 }, true);
  }

  function fits(zone, button) {
    return zone.clientHeight >= button.offsetHeight && zone.clientWidth >= button.offsetWidth;
  }

  function place(goal, button, x, y) {
    for (const [name, zone] of [['top', top], ['bottom', bottom]]) {
      const rect = zone.getBoundingClientRect();
      if (!fits(zone, button) || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
      const w = button.offsetWidth;
      const h = button.offsetHeight;
      save(goal, {
        zone: name,
        x: clamp((x - rect.left - w / 2) / Math.max(1, rect.width - w)),
        y: clamp((y - rect.top - h / 2) / Math.max(1, rect.height - h))
      });
      document.dispatchEvent(new Event('aquarium:sticker-placed'));
      return;
    }
  }

  function makeButton(goal) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'goal-sticker drag-tool';
    button.dataset.sticker = goal.id;
    button.setAttribute('aria-label', goal.name);
    button.setAttribute('aria-describedby', 'sticker-hint');
    const art = new Image();
    art.src = './assets/stickers/' + goal.id + '.webp?v=foil';
    art.alt = '';
    art.draggable = false;
    button.append(art);
    bottom.append(button);
    window.AquariumDragTool(button, {
      end(event, dropped) {
        if (dropped) place(goal, button, event.clientX, event.clientY);
      }
    });
    button.addEventListener('keydown', event => {
      const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const offset = offsets[event.key];
      if (!offset) return;
      event.preventDefault();
      const box = button.getBoundingClientRect();
      place(goal, button, box.left + box.width / 2 + offset[0] * 12,
        box.top + box.height / 2 + offset[1] * 12);
    });
    return button;
  }

  function render() {
    bottom.hidden = !Object.keys(records).length;
    for (const goal of goals) {
      const record = records[goal.id];
      if (!record) continue;
      if (!buttons.has(goal.id)) buttons.set(goal.id, makeButton(goal));
      const button = buttons.get(goal.id);
      const zone = record.zone === 'top' && fits(top, button) ? top : bottom;
      if (button.parentNode !== zone) zone.append(button);
      button.style.setProperty('--x', record.x);
      button.style.setProperty('--y', record.y);
    }
  }

  function grow() {
    const stage = records.patient ? 3 : Math.floor(clocks.patient / 45);
    if (stage === growth) return;
    growth = stage;
    weeds.hidden = stage === 0;
    weeds.dataset.growth = stage;
  }

  function tick() {
    const now = performance.now();
    const elapsed = Math.min(1, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    clocks.gentle += elapsed;
    clocks.patient += elapsed;
    for (const goal of timedGoals) {
      if (clocks[goal.clock] >= goal.wait) earn(goal.id);
    }
    grow();
  }

  function disturb() {
    clocks.patient = 0;
    grow();
  }

  function syncClock() {
    clearInterval(timer);
    last = performance.now();
    const unfinished = () => timedGoals.some(({ id }) => !records[id]);
    if (!document.hidden && unfinished()) timer = setInterval(() => {
      tick();
      if (!unfinished()) clearInterval(timer);
    }, 250);
  }

  function interaction(event) {
    clocks.gentle = 0;
    if (event.target.closest?.('.tank-desk, #offer-shell')) disturb();
  }

  document.addEventListener('pointerdown', interaction, true);
  document.addEventListener('click', interaction, true);
  document.addEventListener('input', event => {
    if (event.target.closest?.('.glass-gauges')) disturb();
  });
  document.addEventListener('aquarium:disturbed', disturb);
  document.addEventListener('aquarium:stimulus', disturb);
  document.addEventListener('aquarium:emerged', () => earn('summoner'));
  document.addEventListener('visibilitychange', syncClock);
  window.addEventListener('storage', event => {
    if (event.key !== key) return;
    records = { ...records, ...read() };
    render();
    grow();
  });
  new ResizeObserver(render).observe(top);
  render();
  grow();
  syncClock();
})();
