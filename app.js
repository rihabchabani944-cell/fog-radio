// fog-radio main logic

(function () {
  const STATIONS = [
    { freq: 923,  text: "Observation: return occurred." },
    { freq: 957,  text: "Interpretation: timing, not intent." },
    { freq: 981,  text: "Variables: schedule, commitments, unforeseen changes." },
    { freq: 1015, text: "Conclusion: flexibility is the best approach." },
    { freq: 1049, text: "Static is not silence." },
    { freq: 1073, text: "A good observer changes the observed." },
    { freq: 1080, text: "Intent is constant. Outcomes are not." },
  ];

  const TUNE_WINDOW = 18; // in 0.1 MHz units

  const dial = document.getElementById("dial");
  const freqEl = document.getElementById("frequency");
  const msgEl = document.getElementById("message");
  const hintEl = document.getElementById("hint");
  const muteBtn = document.getElementById("mute");
  const powerBtn = document.getElementById("power");
  const fogCanvas = document.getElementById("fog");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- Tuning math ----------
  function computeTuning(value) {
    let best = null;
    let bestDist = Infinity;
    for (const s of STATIONS) {
      const d = Math.abs(value - s.freq);
      if (d < bestDist) { bestDist = d; best = s; }
    }
    if (!best) return { station: null, tuned: 0 };
    const tuned = Math.max(0, 1 - bestDist / TUNE_WINDOW);
    return { station: best, tuned };
  }

  function formatFreq(value) {
    const mhz = (value / 10).toFixed(1);
    return ${mhz} MHz;
  }

  // ---------- UI update ----------
  let lastMessage = "";

  function update() {
    const value = Number(dial.value);
    freqEl.textContent = formatFreq(value);

    const { station, tuned } = computeTuning(value);

    // message reveal
    if (station && tuned > 0.55) {
      if (lastMessage !== station.text) {
        msgEl.textContent = station.text;
        lastMessage = station.text;
      }
    } else if (tuned < 0.25) {
      if (lastMessage !== "") {
        msgEl.textContent = "";
        lastMessage = "";
      }
    }

    // audio
    if (window.FogAudio) {
      window.FogAudio.setTuning(tuned);
    }

    // fog color shift
    updateFogWarmth(tuned);

    // hide hint on first interaction
    if (!hintEl.classList.contains("hide")) {
      hintEl.classList.add("hide");
    }
  }

  dial.addEventListener("input", update);

  // ---------- Power & Mute ----------
  async function ensureAudio() {
    if (!window.FogAudio) return;
    await window.FogAudio.resume();
  }

  powerBtn.addEventListener("click", async () => {
    await ensureAudio();
    const on = powerBtn.getAttribute("aria-pressed") !== "true";
    powerBtn.setAttribute("aria-pressed", String(on));
    window.FogAudio.setPower(on);
  });

  muteBtn.addEventListener("click", async () => {
    await ensureAudio();
    const muted = muteBtn.getAttribute("aria-pressed") !== "true";
    muteBtn.setAttribute("aria-pressed", String(muted));
    window.FogAudio.setMuted(muted);
  });

  // ---------- Fog canvas ----------
  const ctx = fogCanvas.getContext("2d");
  let W = 0, H = 0;
  let blobs = [];
  let warmth = 0; // 0..1, shifts color toward sodium

  function resize() {
    W = fogCanvas.width = window.innerWidth * devicePixelRatio;
    H = fogCanvas.height = window.innerHeight * devicePixelRatio;
    fogCanvas.style.width = window.innerWidth + "px";
    fogCanvas.style.height = window.innerHeight + "px";
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    initBlobs();
  }

  function initBlobs() {
    const count = 9;
    blobs = [];
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < count; i++) {
      blobs.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 120 + Math.random() * 260,
        vx: (Math.random() - 0.5) * 0.12,
        vy: (Math.random() - 0.5) * 0.08,
        a: 0.05 + Math.random() * 0.09,
      });
    }
  }

  function updateFogWarmth(tuned) {
    warmth += (tuned - warmth) * 0.05;
  }
  
  function drawFog() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    // base
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#0b0a09";
    ctx.fillRect(0, 0, w, h);

    // blobs
    ctx.globalCompositeOperation = "lighter";
    for (const b of blobs) {
      b.x += b.vx;
      b.y += b.vy;
      if (b.x < -b.r) b.x = w + b.r;
      if (b.x > w + b.r) b.x = -b.r;
      if (b.y < -b.r) b.y = h + b.r;
      if (b.y > h + b.r) b.y = -b.r;

      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      // cool grey → warm sodium based on warmth
      const cool = [160, 150, 140];
      const warm = [201, 168, 122];
      const r = Math.round(cool[0] * (1 - warmth) + warm[0] * warmth);
      const g2 = Math.round(cool[1] * (1 - warmth) + warm[1] * warmth);
      const bl = Math.round(cool[2] * (1 - warmth) + warm[2] * warmth);

      g.addColorStop(0, rgba(${r},${g2},${bl},${b.a}));
      g.addColorStop(1, rgba(${r},${g2},${bl},0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // darken edges a bit
    ctx.globalCompositeOperation = "source-over";
  }

  let rafId = null;

  function loop() {
    drawFog();
    if (!reducedMotion) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function start() {
    resize();
    window.addEventListener("resize", resize);
    update();
    if (reducedMotion) {
      // draw once
      drawFog();
    } else {
      loop();
    }
  }

  start();
})();
