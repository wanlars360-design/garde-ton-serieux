import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

const MAX_FACES = 4;
const BUFFER_SIZE = 22;

let landmarker = null;
let stream = null;
let lastVideoTime = -1;
const frameBuffer = [];

export const videoEl = document.createElement("video");
videoEl.setAttribute("playsinline", "");
videoEl.setAttribute("autoplay", "");
videoEl.muted = true;
videoEl.playsInline = true;

const snapCanvas = document.createElement("canvas");
const snapCtx = snapCanvas.getContext("2d", { willReadFrequently: true });

export function isVisionReady() {
  return Boolean(landmarker);
}

export async function startCamera() {
  if (stream) return stream;
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  videoEl.srcObject = stream;
  await videoEl.play();
  return stream;
}

export function stopCamera() {
  if (stream) {
    for (const track of stream.getTracks()) track.stop();
    stream = null;
  }
  videoEl.srcObject = null;
}

export async function initLandmarker() {
  if (landmarker) return landmarker;
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  const options = {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
    outputFaceBlendshapes: true,
    runningMode: "VIDEO",
    numFaces: MAX_FACES,
  };
  try {
    landmarker = await FaceLandmarker.createFromOptions(fileset, options);
  } catch {
    options.baseOptions.delegate = "CPU";
    landmarker = await FaceLandmarker.createFromOptions(fileset, options);
  }
  return landmarker;
}

function smileFromBlendshapes(blendshapes) {
  if (!blendshapes?.categories) return 0;
  let left = 0;
  let right = 0;
  for (const c of blendshapes.categories) {
    if (c.categoryName === "mouthSmileLeft") left = c.score;
    if (c.categoryName === "mouthSmileRight") right = c.score;
  }
  return (left + right) / 2;
}

function boxFromLandmarks(landmarks) {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const p of landmarks) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function detectFaces() {
  if (!landmarker || videoEl.readyState < 2) return [];
  const now = performance.now();
  if (videoEl.currentTime === lastVideoTime) {
    return detectFaces._last || [];
  }
  lastVideoTime = videoEl.currentTime;
  const result = landmarker.detectForVideo(videoEl, now);
  const faces = [];
  const count = result.faceLandmarks?.length || 0;
  for (let i = 0; i < count; i++) {
    const box = boxFromLandmarks(result.faceLandmarks[i]);
    faces.push({
      cx: box.x + box.w / 2,
      cy: box.y + box.h / 2,
      box,
      smile: smileFromBlendshapes(result.faceBlendshapes?.[i]),
    });
  }
  // Sort left→right on the mirrored image (player's left = screen left).
  faces.sort((a, b) => b.cx - a.cx);
  faces.forEach((f, i) => {
    f.slot = i;
  });
  detectFaces._last = faces;
  return faces;
}

export function pushSnapshot() {
  const w = videoEl.videoWidth;
  const h = videoEl.videoHeight;
  if (!w || !h) return;
  const targetW = 640;
  const targetH = Math.round((h / w) * targetW);
  snapCanvas.width = targetW;
  snapCanvas.height = targetH;
  snapCtx.save();
  snapCtx.translate(targetW, 0);
  snapCtx.scale(-1, 1);
  snapCtx.drawImage(videoEl, 0, 0, targetW, targetH);
  snapCtx.restore();
  const url = snapCanvas.toDataURL("image/jpeg", 0.62);
  frameBuffer.push(url);
  if (frameBuffer.length > BUFFER_SIZE) frameBuffer.shift();
  return url;
}

export function grabSlowmo() {
  return [...frameBuffer];
}

export function clearBuffer() {
  frameBuffer.length = 0;
}

export function lastFrame() {
  return frameBuffer[frameBuffer.length - 1] || "";
}
