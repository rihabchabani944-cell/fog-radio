// fog-radio audio module
// Exposes window.FogAudio

(function () {
  const state = {
    ctx: null,
    master: null,
    staticSrc: null,
    staticGain: null,
    staticFilter: null,
    drone: null,
    droneGain: null,
    droneFilter: null,
    running: false,
    muted: false,
    power: false,
  };

  function buildNoiseBuffer(ctx, seconds = 2) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function init() {
    if (state.ctx) return;

    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;

    const ctx = new Ctx();
    state.ctx = ctx;

    // master
    const master = ctx.createGain();
    master.gain.value = 0; // start silent
    master.connect(ctx.destination);
    state.master = master;

    // radio static (looped noise, band-passed)
    const src = ctx.createBufferSource();
    src.buffer = buildNoiseBuffer(ctx, 3);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.25;

    src.connect(filter).connect(gain).connect(master);
    src.start();

    state.staticSrc = src;
    state.staticFilter = filter;
    state.staticGain = gain;

    // low drone (sine)
    const drone = ctx.createOscillator();
    drone.type = "sine";
    drone.frequency.value = 55;

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 180;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.0;

    drone.connect(droneFilter).connect(droneGain).connect(master);
    drone.start();

    state.drone = drone;
    state.droneFilter = droneFilter;
    state.droneGain = droneGain;
  }

  async function resume() {
    init();
    if (!state.ctx) return;
    if (state.ctx.state === "suspended") {
      try { await state.ctx.resume(); } catch (_) {}
    }
  }

  function setPower(on) {
    state.power = on;
    if (!state.ctx) return;
    const target = on && !state.muted ? 0.6 : 0;
    const t = state.ctx.currentTime;
    state.master.gain.cancelScheduledValues(t);
    state.master.gain.linearRampToValueAtTime(target, t + 0.4);
    state.running = on;
  }

  function setMuted(muted) {
    state.muted = muted;
    if (!state.ctx) return;
    if (!state.power) return;
    const target = muted ? 0 : 0.6;
    const t = state.ctx.currentTime;
    state.master.gain.cancelScheduledValues(t);
    state.master.gain.linearRampToValueAtTime(target, t + 0.2);
  }

  // tuned: 0 = far from station, 1 = perfectly tuned
  function setTuning(tuned) {
    if (!state.ctx) return;
    const t = state.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, tuned));

    // static drops as we tune in
    const staticLevel = 0.28 * (1 - clamped * 0.92);
    state.staticGain.gain.linearRampToValueAtTime(staticLevel, t + 0.15);

    // drone rises slightly when tuned
    const droneLevel = 0.02 + clamped * 0.22;
    state.droneGain.gain.linearRampToValueAtTime(droneLevel, t + 0.25);

    // shift static filter frequency for "voice band" feel
    const f = 1200 + clamped * 1400;
    state.staticFilter.frequency.linearRampToValueAtTime(f, t + 0.2);

    // drone pitch drifts slightly when tuned
    const pitch = 55 + clamped * 12;
    state.drone.frequency.linearRampToValueAtTime(pitch, t + 0.3);
  }

  window.FogAudio = {
    resume,
    setPower,
    setMuted,
    setTuning,
    get isRunning() { return state.running; },
    get isMuted() { return state.muted; },
  };
})();
