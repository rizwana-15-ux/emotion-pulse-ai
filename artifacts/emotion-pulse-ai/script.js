const video = document.getElementById("video");
const emotionText = document.getElementById("emotionText");

const MODEL_URL = "/models";

const EMOTION_LABELS = {
  happy: "😊 Happy",
  sad: "😢 Sad",
  angry: "😠 Angry",
  fearful: "😨 Fearful",
  disgusted: "🤢 Disgusted",
  surprised: "😮 Surprised",
  neutral: "😐 Neutral",
};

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
    await new Promise((resolve) => (video.onloadedmetadata = resolve));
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
      return;
    }

    const [emotion] = getTopEmotion(detections[0].expressions);
    emotionText.innerText = EMOTION_LABELS[emotion] || emotion;
  }, 200);
}

(async () => {
  await loadModels();
  await startCamera();
  runDetection();
})();
