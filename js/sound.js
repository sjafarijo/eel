(() => {
  'use strict';

  const storage = window.AquariumSession.storage;

  const speak = document.querySelector('#speak');
  const feedback = document.querySelector('#sound-feedback');
  const tank = document.querySelector('.tank');
  const Speech = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  const language = 'en-US';
  let effectContext;
  let pendingSplash;
  let mic;
  let asked = false;
  let listeningAllowed = false;
  let voice;
  let muteUntil = 0;
  const listeningKey = 'aquarium-listening-v1';
  try { listeningAllowed = storage.getItem(listeningKey) === 'allowed'; } catch (_) {}

  function signal(kind) {
    document.dispatchEvent(new CustomEvent('aquarium:stimulus', { detail: kind }));
  }

  function playSplash(kind) {
    const context = effectContext;
    if (!context || context.state !== 'running' || document.hidden) return;
    if (mic) muteUntil = performance.now() + 330;
    const time = context.currentTime;
    const level = kind === 'shell' ? 0.074 : 0.039;
    const duration = kind === 'shell' ? 0.22 : 0.16;
    const noise = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
    const spray = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    spray.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(kind === 'shell' ? 1520 : 1120, time);
    filter.frequency.exponentialRampToValueAtTime(380, time + duration);
    filter.Q.value = 0.85;
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(level, time + 0.014);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    spray.connect(filter).connect(envelope).connect(context.destination);
    spray.start(time);

    const drop = context.createOscillator();
    const bubble = context.createGain();
    drop.frequency.setValueAtTime(kind === 'shell' ? 490 : 390, time);
    drop.frequency.exponentialRampToValueAtTime(170, time + 0.105);
    bubble.gain.setValueAtTime(level * 0.16, time);
    bubble.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    drop.connect(bubble).connect(context.destination);
    drop.start(time);
    drop.stop(time + 0.13);
  }

  function unlockEffects() {
    if (!Audio) return;
    try {
      effectContext ??= new Audio();
      if (effectContext.state === 'running') return;
      effectContext.resume().then(() => {
        if (pendingSplash && performance.now() - pendingSplash.at < 2000) playSplash(pendingSplash.kind);
        pendingSplash = null;
      }).catch(() => {});
    } catch (_) {}
  }

  for (const name of ['pointerdown', 'pointerup', 'keydown']) {
    document.addEventListener(name, unlockEffects, { capture: true, passive: true });
  }
  document.addEventListener('aquarium:splash', event => {
    if (effectContext?.state === 'running') playSplash(event.detail);
    else if (effectContext) pendingSplash = { kind: event.detail, at: performance.now() };
  });

  document.addEventListener('aquarium:sticker-placed', async () => {
    const context = effectContext;
    if (!context || document.hidden) return;
    try {
      if (context.state !== 'running') await context.resume();
    } catch (_) { return; }
    if (document.hidden) return;
    const time = context.currentTime;
    const duration = 0.105;
    const noise = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2100, time);
    filter.frequency.exponentialRampToValueAtTime(540, time + duration);
    envelope.gain.setValueAtTime(0.001, time);
    envelope.gain.linearRampToValueAtTime(0.036, time + 0.009);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + duration);
    source.connect(filter).connect(envelope).connect(context.destination);
    source.start();
    if (mic) muteUntil = performance.now() + 180;
  });

  // Estimate a periodic pitch using a small sample window kept in memory.
  function tone(samples, sampleRate) {
    const stride = 4;
    let energy = 0;
    for (let i = 0; i < samples.length; i += stride) energy += samples[i] ** 2;
    if (Math.sqrt(energy / (samples.length / stride)) < 0.012) return 0;

    const rate = sampleRate / stride;
    const first = Math.floor(rate / 480);
    const last = Math.ceil(rate / 72);
    let previous = 0;
    let before = 0;
    for (let lag = first; lag <= last; lag++) {
      let cross = 0;
      let aEnergy = 0;
      let bEnergy = 0;
      for (let i = 0, j = lag * stride; j < samples.length; i += stride, j += stride) {
        const a = samples[i];
        const b = samples[j];
        cross += a * b;
        aEnergy += a * a;
        bEnergy += b * b;
      }
      const correlation = cross / Math.sqrt(aEnergy * bEnergy);
      if (previous > 0.79 && previous > before && previous >= correlation) return rate / (lag - 1);
      before = previous;
      previous = correlation;
    }
    return 0;
  }

  function stopMic() {
    if (!mic) return;
    const current = mic;
    mic = null;
    clearInterval(current.clock);
    current.stream?.getTracks().forEach(track => track.stop());
    if (current.context.state !== 'closed') current.context.close().catch(() => {});
  }

  function observeHum(session) {
    const { context, stream } = session;
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let noteStart = null;
    let lastTone = 0;
    let firstPitch = 0;
    let lastPitch = 0;
    let shortAt = -Infinity;
    let lastSignal = -Infinity;
    let waitForSilence = false;

    function heard(kind, now) {
      signal(kind);
      feedback.textContent = 'The eel heard a sound.';
      noteStart = null;
      shortAt = -Infinity;
      lastSignal = now;
      waitForSilence = true;
    }

    session.clock = setInterval(() => {
      const now = performance.now();
      if (now < muteUntil) {
        noteStart = null;
        return;
      }
      analyser.getFloatTimeDomainData(samples);
      const pitch = tone(samples, context.sampleRate);
      if (waitForSilence) {
        if (!pitch) waitForSilence = false;
        return;
      }
      if (now - lastSignal < 3700) return;
      if (pitch) {
        if (noteStart === null) {
          noteStart = now;
          firstPitch = pitch;
        }
        lastTone = now;
        lastPitch = pitch;
        if (now - noteStart >= 940) heard(lastPitch > firstPitch * 1.22 ? 'rising-hum' : 'long-hum', now);
      } else if (noteStart !== null && now - lastTone >= 140) {
        if (lastTone - noteStart >= 110) {
          if (now - shortAt < 1250) heard('two-hums', now);
          else shortAt = now;
        }
        noteStart = null;
      }
    }, 55);
  }

  async function startMic() {
    if (window.AquariumSession.preview || mic || voice || document.hidden || !Audio || !navigator.mediaDevices?.getUserMedia) return;
    let session;
    try {
      const context = new Audio();
      session = { context };
      mic = session;
      const resume = context.resume().catch(() => {});
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { autoGainControl: false, echoCancellation: false, noiseSuppression: false }
      });
      if (mic !== session) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      session.stream = stream;
      listeningAllowed = true;
      try { storage.setItem(listeningKey, 'allowed'); } catch (_) {}
      for (const track of stream.getAudioTracks()) {
        track.addEventListener('ended', () => { if (mic === session) stopMic(); });
      }
      await resume;
      if (mic === session) observeHum(session);
    } catch (_) {
      if (mic === session) stopMic();
    }
  }

  function afterTankGesture() {
    if (!asked) {
      asked = true;
      startMic();
    } else if (mic?.context.state === 'suspended') {
      mic.context.resume().catch(() => {});
    }
  }

  tank.addEventListener('pointerdown', afterTankGesture);
  tank.addEventListener('keydown', event => {
    if (event.key === ' ' || event.key === 'Enter') afterTankGesture();
  });
  tank.addEventListener('click', event => { if (event.detail === 0) afterTankGesture(); });

  async function resumeIfPermitted() {
    if (!listeningAllowed || document.hidden || !navigator.permissions?.query) return;
    try {
      const result = await navigator.permissions.query({ name: 'microphone' });
      if (result.state === 'granted') {
        asked = true;
        startMic();
      }
    } catch (_) {}
  }

  if (!window.AquariumSession.preview && typeof Speech?.available === 'function' && 'processLocally' in Speech.prototype) {
    Promise.resolve().then(() => Speech.available({ langs: [language], processLocally: true }))
      .then(available => { speak.hidden = available !== 'available'; })
      .catch(() => {});
  }

  function stopVoice(kind, restart = true) {
    if (!voice) return;
    const current = voice;
    voice = null;
    speak.setAttribute('aria-pressed', 'false');
    clearTimeout(current.clock);
    try { current.recognizer.abort(); } catch (_) {}
    if (kind) signal(kind);
    if (restart) resumeIfPermitted();
  }

  speak.addEventListener('click', () => {
    if (voice) return stopVoice();
    try {
      const recognizer = new Speech();
      recognizer.lang = language;
      recognizer.processLocally = true;
      recognizer.continuous = false;
      stopMic();
      voice = { recognizer, clock: setTimeout(stopVoice, 6500) };
      speak.setAttribute('aria-pressed', 'true');
      recognizer.onresult = event => {
        const words = event.results[0][0].transcript.toLowerCase();
        const kind = /\bcome out\b/.test(words) ? 'invitation' : /\bhello eel\b/.test(words) ? 'greeting' : null;
        stopVoice(kind);
      };
      recognizer.onerror = recognizer.onend = () => stopVoice();
      recognizer.start();
    } catch (_) {
      stopVoice();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopMic();
      stopVoice();
      asked = false;
    } else resumeIfPermitted();
  });
  window.addEventListener('pagehide', () => { stopMic(); stopVoice(null, false); });
  resumeIfPermitted();
})();
