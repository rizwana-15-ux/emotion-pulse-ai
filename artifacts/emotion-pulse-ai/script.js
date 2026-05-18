const startBtn    = document.getElementById("startBtn");
const video       = document.getElementById("video");
const emotionText = document.getElementById("emotionText");

const MODEL_URL = "./models";

const EMOTION_LABELS = {
  happy:     "😊 Happy",
  sad:       "😢 Sad",
  angry:     "😠 Angry",
  fearful:   "😨 Fearful",
  disgusted: "🤢 Disgusted",
  surprised: "😮 Surprised",
  neutral:   "😐 Neutral",
};

const STATS_EMOTIONS = ["happy", "sad", "angry", "surprised", "neutral", "fearful", "disgusted"];

/* ── Web Audio ──────────────────────────────────────────── */
let audioCtx = null;
let audioUnlocked = false;

function getCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

// Unlock AudioContext on first user interaction (required by browsers)
function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  const ctx = getCtx();
  if (ctx.state === "suspended") ctx.resume();
}
document.addEventListener("click",     unlockAudio, { once: true });
document.addEventListener("touchstart", unlockAudio, { once: true });
document.addEventListener("keydown",   unlockAudio, { once: true });

function beep({ freq = 440, type = "sine", duration = 0.15, gain = 0.4, start = 0 } = {}) {
  if (!audioUnlocked) return;
  const ctx = getCtx();
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.connect(env);
  env.connect(ctx.destination);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
  env.gain.setValueAtTime(gain, ctx.currentTime + start);
  env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration + 0.01);
}

function sweep({ startFreq, endFreq, type = "sine", duration = 0.3, gain = 0.4 } = {}) {
  if (!audioUnlocked) return;
  const ctx = getCtx();
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.connect(env);
  env.connect(ctx.destination);
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + duration);
  env.gain.setValueAtTime(gain, ctx.currentTime);
  env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + duration + 0.01);
}

/* ── Emotion sounds (arcade-style synth) ────────────────── */
const EMOTION_SOUNDS = {
  happy() {
    // Cheerful double-beep — two quick high notes
    beep({ freq: 880, type: "sine", duration: 0.12, gain: 0.4, start: 0 });
    beep({ freq: 1100, type: "sine", duration: 0.12, gain: 0.4, start: 0.15 });
  },
  sad() {
    // Single descending low tone
    sweep({ startFreq: 400, endFreq: 180, type: "sine", duration: 0.55, gain: 0.35 });
  },
  surprised() {
    // Quick upward laser/zap sweep
    sweep({ startFreq: 200, endFreq: 1400, type: "sine", duration: 0.22, gain: 0.45 });
  },
  angry() {
    // Low buzzing sawtooth burst
    beep({ freq: 120, type: "sawtooth", duration: 0.3, gain: 0.45 });
  },
  fearful() {
    // Rapid low tremolo pulses
    [0, 0.09, 0.18, 0.27].forEach(t =>
      beep({ freq: 200, type: "sine", duration: 0.07, gain: 0.3, start: t })
    );
  },
  disgusted() {
    // Descending dissonant blip pair
    beep({ freq: 330, type: "triangle", duration: 0.18, gain: 0.35, start: 0 });
    beep({ freq: 180, type: "triangle", duration: 0.22, gain: 0.3,  start: 0.2 });
  },
  neutral() {
    // Very soft single blip
    beep({ freq: 520, type: "sine", duration: 0.1, gain: 0.15 });
  },
};

/* ── Theme ──────────────────────────────────────────────── */
const THEME_CLASSES = Object.keys(EMOTION_LABELS).map(e => `theme-${e}`);

function applyTheme(emotion) {
  document.body.classList.remove(...THEME_CLASSES);
  document.body.classList.add(`theme-${emotion}`);
}

/* ── Stats bars ─────────────────────────────────────────── */
function updateStats(expressions) {
  STATS_EMOTIONS.forEach(emotion => {
    const pct   = Math.round((expressions[emotion] || 0) * 100);
    const bar   = document.getElementById(`bar-${emotion}`);
    const label = document.getElementById(`pct-${emotion}`);
    if (bar)   bar.style.width   = `${pct}%`;
    if (label) label.textContent = `${pct}%`;
  });
}

function clearStats() {
  STATS_EMOTIONS.forEach(emotion => {
    const bar   = document.getElementById(`bar-${emotion}`);
    const label = document.getElementById(`pct-${emotion}`);
    if (bar)   bar.style.width   = "0%";
    if (label) label.textContent = "0%";
  });
}

/* ── Emotion state ──────────────────────────────────────── */
let lastEmotion = null;

function onEmotionChange(emotion, expressions) {
  emotionText.innerText = EMOTION_LABELS[emotion] || emotion;
  updateStats(expressions);

  if (emotion === lastEmotion) return;
  lastEmotion = emotion;
  applyTheme(emotion);

  const fn = EMOTION_SOUNDS[emotion];
  if (fn) { try { fn(); } catch (e) { console.error("Audio error:", e); } }
}

/* ── Face API ───────────────────────────────────────────── */
async function loadModels() {
  emotionText.innerText = "Loading models...";
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
    faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
  ]);
}

async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    video.srcObject = stream;
    await new Promise(resolve => (video.onloadedmetadata = resolve));
    emotionText.innerText = "Detecting Emotion...";
    unlockAudio(); // camera click counts as user interaction
  } catch (error) {
    console.error(error);
    emotionText.innerText = "Camera access denied!";
    alert("Camera permission denied!");
  }
}

function getTopEmotion(expressions) {
  return Object.entries(expressions).reduce((a, b) => (a[1] > b[1] ? a : b));
}

function runDetection() {
  setInterval(async () => {
    if (video.readyState < 2) return;

    const detections = await faceapi
      .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
      .withFaceExpressions();

    if (detections.length === 0) {
      emotionText.innerText = "No face detected";
      clearStats();
      document.body.classList.remove(...THEME_CLASSES);
      lastEmotion = null;
      return;
    }

    const expressions = detections[0].expressions;
    const [emotion]   = getTopEmotion(expressions);
    onEmotionChange(emotion, expressions);
  }, 200);
}

/* ── Boot ───────────────────────────────────────────────── */
async function startApp() {
  try {
    startBtn.style.display = "none";
    video.style.display    = "block";
    emotionText.innerText  = "Initializing AI Models...";
    await loadModels();
    emotionText.innerText  = "Models loaded! Starting webcam...";
    await startCamera();
    runDetection();
  } catch (error) {
    console.error("Initialization failed:", error);
    emotionText.innerText = "Error loading models.";
  }
}

if (startBtn) {
  startBtn.addEventListener("click", () => {
    unlockAudio();
    startApp();
  });
}
