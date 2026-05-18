const video       = document.getElementById("video");
const emotionText = document.getElementById("emotionText");

const MODEL_URL = "/models";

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

/* ── Audio ─────────────────────────────────────────────── */
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playTone(frequency, type, duration, gainValue = 0.4, startTime = 0) {
  const ctx  = getAudioContext();
  const osc  = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + startTime);
  gain.gain.setValueAtTime(gainValue, ctx.currentTime + startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startTime + duration);
  osc.start(ctx.currentTime + startTime);
  osc.stop(ctx.currentTime + startTime + duration);
}

function playGlide(startFreq, endFreq, type, duration, gainValue = 0.35) {
  const ctx  = getAudioContext();
  const osc  = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, ctx.currentTime);
  osc.frequency.linearRampToValueAtTime(endFreq, ctx.currentTime + duration);
  gain.gain.setValueAtTime(gainValue, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + duration);
}

const EMOTION_SOUNDS = {
  happy()     { [[523,0],[659,0.12],[784,0.24],[1047,0.36]].forEach(([f,t]) => playTone(f,"sine",0.35,0.4,t)); },
  sad()       { [[440,0],[349,0.3],[262,0.65]].forEach(([f,t]) => playTone(f,"sine",0.55,0.3,t)); },
  surprised() { playGlide(200,1200,"sine",0.25,0.45); setTimeout(()=>playTone(1200,"sine",0.18,0.25),260); },
  angry()     { playTone(110,"sawtooth",0.15,0.5); setTimeout(()=>playTone(165,"sawtooth",0.15,0.15),160); setTimeout(()=>playTone(110,"sawtooth",0.15,0.15),300); },
  fearful()   { [0,0.08,0.16,0.24,0.32].forEach(t=>playTone(180,"sine",0.07,0.28,t)); },
  disgusted() { playTone(320,"triangle",0.35,0.35); setTimeout(()=>playTone(210,"triangle",0.35,0.35),200); setTimeout(()=>playTone(150,"sawtooth",0.2,0.3),400); },
  neutral()   { playTone(440,"sine",0.4,0.25); },
};

/* ── Theme ─────────────────────────────────────────────── */
const THEME_CLASSES = Object.keys(EMOTION_LABELS).map(e => `theme-${e}`);

function applyTheme(emotion) {
  document.body.classList.remove(...THEME_CLASSES);
  document.body.classList.add(`theme-${emotion}`);
}

/* ── Stats bars ────────────────────────────────────────── */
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

/* ── Emotion state ─────────────────────────────────────── */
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

/* ── Face API ──────────────────────────────────────────── */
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

/* ── Boot ──────────────────────────────────────────────── */
(async () => {
  await loadModels();
  await startCamera();
  runDetection();
})();
