(() => {
  'use strict';

  const storage = window.AquariumSession.storage;

  const KEY = 'aquarium-lab-v1';
  const sites = [
    { x: 31, y: 86, angle: -11, name: 'the open sand', place: 'on the open sand' },
    { x: 51, y: 91, angle: 10, name: 'the foot of the rock', place: 'at the foot of the rock' },
    { x: 82, y: 90, angle: -5, name: 'the far edge of the rock', place: 'by the far edge of the rock' }
  ];
  const defaults = { dim: false, ph: 7.2, temperature: 24, shell: null, report: null };
  let saved;
  try { saved = JSON.parse(storage.getItem(KEY)); } catch (_) {}
  const state = { ...defaults, ...saved };
  const tank = document.querySelector('.tank');
  const world = tank.querySelector('.world');
  const water = tank.querySelector('.water');
  const lamp = document.querySelector('#lamp');
  const acidity = document.querySelector('#acidity');
  const temperature = document.querySelector('#temperature');
  const shell = document.querySelector('.offered-shell');
  const offer = document.querySelector('#offer-shell');
  let wetDuringDrag = false;

  function save() {
    try { storage.setItem(KEY, JSON.stringify(state)); } catch (_) {}
  }

  function signal(kind) {
    document.dispatchEvent(new CustomEvent('aquarium:stimulus', { detail: kind }));
  }

  function splash() {
    document.dispatchEvent(new CustomEvent('aquarium:splash', { detail: 'shell' }));
  }

  function renderSettings() {
    tank.dataset.dim = String(state.dim);
    lamp.setAttribute('aria-pressed', String(!state.dim));
    lamp.setAttribute('aria-label', state.dim ? 'Switch LED on' : 'Switch LED off');
    acidity.value = state.ph;
    temperature.value = state.temperature;
    document.querySelector('#ph-reading').value = Number(acidity.value).toFixed(1);
    document.querySelector('#temperature-reading').value = `${temperature.value}°`;
    for (const gauge of [acidity, temperature]) {
      const level = (Number(gauge.max) - Number(gauge.value)) / (Number(gauge.max) - Number(gauge.min));
      gauge.parentElement.style.setProperty('--gauge-level', `${level * 100}%`);
    }
  }

  function renderShell() {
    const site = sites[state.shell?.spot];
    shell.hidden = !site;
    offer.dataset.placed = String(Boolean(site));
    offer.setAttribute('aria-label', site ? `Move shell from ${site.name}` : 'Offer shell');
    if (!site) return;
    shell.style.setProperty('--shell-x', `${state.shell.x ?? site.x}%`);
    shell.style.setProperty('--shell-y', `${site.y}%`);
    shell.style.setProperty('--shell-angle', `${site.angle}deg`);
  }

  function renderObservation(isNew) {
    const report = state.report;
    if (!report || !sites[report.from] || !sites[report.to]) return;
    const observed = new Date(report.at);
    const time = observed.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const text = `Shell found ${sites[report.to].place}. Previously ${sites[report.from].place}. Eel declined to comment.`;
    window.AquariumWall.setReport({ time, text }, isNew);
  }

  const movedOnReturn = Boolean(sites[state.shell?.spot] && (state.shell.pending || Date.now() - state.shell.checkedAt >= 900000));
  if (movedOnReturn) {
    const from = state.shell.spot;
    const to = (from + 1 + Math.floor(Math.random() * (sites.length - 1))) % sites.length;
    const at = Date.now();
    state.shell = { spot: to, pending: false, checkedAt: at };
    state.report = { from, to, at };
    save();
  }

  lamp.addEventListener('click', () => {
    state.dim = !state.dim;
    renderSettings();
    save();
    signal('lamp');
  });

  for (const [input, field] of [[acidity, 'ph'], [temperature, 'temperature']]) {
    input.addEventListener('input', () => {
      state[field] = Number(input.value);
      renderSettings();
      save();
    });
    input.addEventListener('change', () => signal('gauge'));
  }

  function place(spot, x) {
    state.shell = { spot, x, pending: true, checkedAt: Date.now() };
    renderShell();
    save();
    signal('shell');
  }

  function isInWater(event) {
    const rect = water.getBoundingClientRect();
    return event.clientX >= rect.left && event.clientX <= rect.right &&
      event.clientY >= rect.top && event.clientY <= rect.bottom;
  }

  window.AquariumDragTool(offer, {
    start() {
      wetDuringDrag = false;
      signal('shell-picked-up');
    },
    move(event) {
      shell.hidden = true;
      if (!wetDuringDrag && isInWater(event)) {
        wetDuringDrag = true;
        splash();
      }
    },
    end(event, dropped) {
      if (!dropped || !isInWater(event)) return renderShell();
      const bounds = world.getBoundingClientRect();
      const x = Math.max(19, Math.min(91, (event.clientX - bounds.left) * 100 / bounds.width));
      const spot = sites.reduce((best, site, index) =>
        Math.abs(site.x - x) < Math.abs(sites[best].x - x) ? index : best, 0);
      if (!wetDuringDrag) splash();
      place(spot, Math.round(x));
    }
  });

  offer.addEventListener('click', () => {
    splash();
    place(sites[state.shell?.spot] ? (state.shell.spot + 1) % sites.length : 0);
  });

  renderSettings();
  renderShell();
  renderObservation(movedOnReturn);

  window.AquariumLab = { conditions: () => state };
})();
