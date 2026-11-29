(() => {
  'use strict';

  const schema = window.EelConfig;
  const care = window.AquariumCareModel;
  const session = window.AquariumSession;
  const preview = document.querySelector('#preview');
  const status = document.querySelector('#config-status');
  const stimulus = document.querySelector('#stimulus');
  const active = document.querySelector('#active-impulse');
  const get = id => document.getElementById(id);
  const available = { trait: get('traits'), effects: get('effects'), weights: get('weights'), recovery: get('recovery') };
  const applied = schema.read(session.storage, schema.appliedKey);
  let careDraft = care.normalize(care.read(session.storage, care.draftKey, care.read(session.storage, care.appliedKey)));
  let draft = schema.read(session.storage, schema.draftKey, applied);
  let syncPending = false;
  let lastAction = '';
  const portableFile = location.protocol === 'file:';

  function send(type, fields = {}) {
    preview.contentWindow?.postMessage({ type, ...fields }, session.targetOrigin);
  }

  function sync() {
    send('aquarium-lab-config', { config: draft, care: careDraft });
  }

  function scheduleSync() {
    if (syncPending) return;
    syncPending = true;
    requestAnimationFrame(() => {
      syncPending = false;
      sync();
    });
  }

  function slider(label, value, range, precision, change) {
    const row = document.createElement('label');
    row.className = 'lab-range';
    const name = document.createElement('span');
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'range';
    [input.min, input.max, input.step] = range;
    input.value = value;
    const display = document.createElement('output');
    display.setAttribute('aria-hidden', 'true');
    display.value = Number(value).toFixed(precision);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      display.value = v.toFixed(precision);
      change(v);
      scheduleSync();
    });
    row.append(name, input, display);
    return row;
  }

  function buildSection(section, target, labels, precision) {
    target.replaceChildren(...Object.entries(labels).map(([key, label]) =>
      slider(label, draft[section][key], schema.ranges[section], precision, value => { draft[section][key] = value; })
    ));
  }

  function buildEffects() {
    const key = stimulus.value;
    const mode = schema.stimuli[key].mode;
    get('effect-units').textContent = mode === 'rate'
      ? 'Change per second while this stimulus is present.'
      : 'Change each time this stimulus occurs.';
    available.effects.replaceChildren(...Object.entries(schema.variables).map(([id, label]) =>
      slider(label, draft.effects[key][id], schema.ranges[mode], 3, value => { draft.effects[key][id] = value; })
    ));
  }

  function buildControls() {
    buildSection('traits', available.trait, schema.traits, 2);
    buildSection('weights', available.weights, schema.actions, 2);
    buildSection('recovery', available.recovery, schema.variables, 3);
    buildEffects();
    get('care-settings').replaceChildren(...Object.entries(care.fields).map(([key, field]) =>
      slider(field.label, careDraft[key], field.range, field.range[2] < 1 ? 2 : 0, value => { careDraft[key] = value; })
    ));
  }

  function readings(target, labels, max) {
    const rows = {};
    for (const [id, label] of Object.entries(labels)) {
      const row = document.createElement('div');
      row.className = 'reading';
      const name = document.createElement('span');
      name.textContent = label;
      const meter = document.createElement('meter');
      meter.min = 0;
      meter.max = max;
      meter.setAttribute('aria-label', label);
      const value = document.createElement('output');
      value.value = '—';
      row.append(name, meter, value);
      target.append(row);
      rows[id] = { row, meter, value };
    }
    return rows;
  }

  const variableRows = readings(get('variable-readings'), schema.variables, 1);
  const impulseRows = readings(get('impulse-readings'), schema.actions, 2.5);

  function update(data) {
    if (data.care) {
      const { hunger, waste, meals, cleaned, nextWaste, nextSweep } = data.care;
      get('care-readings').textContent = `Hunger ${hunger.toFixed(2)} / 3 · Droppings ${waste} / ${care.maxWaste} · Meals ${meals} · Cleaned ${cleaned} · Next dropping in ${Math.ceil(nextWaste)} s · Next sweep in ${Math.ceil(nextSweep)} s`;
    }
    if (data.action !== lastAction) {
      active.textContent = schema.actions[data.action] ?? 'At the rock';
      lastAction = data.action;
    }
    for (const [key, val] of Object.entries(data.values)) {
      const line = variableRows[key];
      if (!line) continue;
      line.value.value = val.toFixed(2);
      line.meter.value = val;
    }
    for (const [key, entry] of Object.entries(data.impulses)) {
      const line = impulseRows[key];
      if (!line) continue;
      const seconds = data.cooldowns[key] ?? 0;
      line.meter.value = entry.score;
      line.value.value = entry.score.toFixed(2);
      line.row.dataset.active = String(key === data.action);
      line.row.dataset.cooling = String(!entry.available);
      line.meter.setAttribute('aria-label', `${schema.actions[key]}${entry.available ? '' : seconds > 0 ? ' (cooldown)' : ' (unavailable)'}`);
    }
  }

  for (const [id, item] of Object.entries(schema.stimuli)) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = item.label;
    stimulus.append(option);
  }
  stimulus.addEventListener('change', buildEffects);
  get('try-stimulus').addEventListener('click', () => {
    sync();
    send('aquarium-lab-probe', { stimulus: stimulus.value });
  });

  get('save-draft').addEventListener('click', () => {
    const saved = schema.write(session.storage, schema.draftKey, draft)
      && care.write(session.storage, care.draftKey, careDraft);
    status.textContent = saved ? 'Draft saved in this browser.' : 'This browser could not save the draft.';
  });
  get('reset-draft').addEventListener('click', () => {
    draft = schema.normalize();
    careDraft = care.normalize();
    buildControls();
    sync();
    status.textContent = 'Preview reset to the original settings.';
  });
  get('apply-config').disabled = portableFile;
  if (portableFile) status.textContent = 'Serve the folder on localhost or open the published site to apply settings across pages.';
  get('apply-config').addEventListener('click', () => {
    if (portableFile) return;
    const saved = schema.write(session.storage, schema.appliedKey, draft)
      && care.write(session.storage, care.appliedKey, careDraft);
    if (saved) {
      schema.write(session.storage, schema.draftKey, draft);
      care.write(session.storage, care.draftKey, careDraft);
    }
    status.textContent = saved ? 'Applied to the aquarium in this browser.' : 'This browser could not apply the settings.';
  });

  get('simulate-absence').addEventListener('click', () => {
    const minutes = get('absence-minutes');
    if (!minutes.reportValidity()) return;
    sync();
    send('aquarium-lab-absence', { seconds: minutes.valueAsNumber * 60 });
  });
  get('reset-care').addEventListener('click', () => send('aquarium-lab-care-reset'));

  window.addEventListener('message', event => {
    if (event.source !== preview.contentWindow || !session.sameOrigin(event) || !event.data) return;
    if (event.data.type === 'aquarium-lab-ready') sync();
    if (event.data.type === 'aquarium-lab-readings') update(event.data.readings);
    if (event.data.type === 'aquarium-lab-height' && Number.isFinite(event.data.height)) {
      preview.style.height = `${Math.max(220, Math.min(900, event.data.height + 3))}px`;
    }
  });
  preview.addEventListener('load', sync);
  buildControls();
  sync();
})();
