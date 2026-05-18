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

/* ── Speech Synthesis (realistic human sounds) ──────────── */

let preferredVoice = null;

function loadVoice() {
  const pick = () => {
    const voices = speechSynthesis.getVoices();
    // Prefer a natural-sounding English voice
    preferredVoice =
      voices.find(v => /Google|Neural|Natural|Premium|Samantha|Karen|Daniel/i.test(v.name) && /en/i.test(v.lang)) ||
      voices.find(v => /en/i.test(v.lang)) ||
      voices[0] ||
      null;
  };
  pick();
  speechSynthesis.addEventListener("voiceschanged", pick);
}

function speak(text, { rate = 1, pitch = 1, volume = 1 } = {}) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  if (preferredVoice) utter.voice = preferredVoice;
  utter.rate   = rate;
  utter.pitch  = pitch;
  utter.volume = volume;
  speechSynthesis.speak(utter);
}

/* ── Synth audio fallback for subtle emotions ───────────── */
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playTone(frequency, type, duration, gainValue = 0.35, startTime = 0) {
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

/* ── Emotion sound map ──────────────────────────────────── */
const EMOTION_SOUNDS = {
  happy() {
    // Real laugh: "ha ha ha ha!" spoken fast + high pitch
    speak("ha ha ha ha ha!", { rate: 1.5, pitch: 1.8, volume: 1 });
  },
  sad() {
    // Human sigh: slow exhale-like "ohhhh" at low pitch
    speak("oh... hmm...", { rate: 0.55, pitch: 0.55, volume: 0.9 });
  },
  surprised() {
    // Sharp gasp: clipped "oh!" very fast, high pitch
    speak("oh!", { rate: 1.8, pitch: 2.0, volume: 1 });
  },
  angry() {
    // Frustrated growl/huff: "grr" low and slow
    speak("grr! ugh!", { rate: 0.75, pitch: 0.4, volume: 1 });
  },
  fearful() {
    // Scared murmur — trembling "oh no oh no"
    speak("oh no... oh no...", { rate: 1.1, pitch: 1.5, volume: 0.85 });
  },
  disgusted() {
    // Repulsed "ugh" — low, drawn-out
    speak("ugh...", { rate: 0.7, pitch: 0.5, volume: 0.9 });
  },
  neutral() {
    // Subtle soft "mm" acknowledgement tone
    playTone(440, "sine", 0.35, 0.18);
  },
};

/* ── Theme ─────────────────────────────────────────────── */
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
(async () => {
  loadVoice();
  await loadModels();
  await startCamera();
  runDetection();
})();
