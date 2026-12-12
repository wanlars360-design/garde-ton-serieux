let ctx;

function ac() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

export function unlockAudio() {
  try { ac(); } catch { /* ignore */ }
}

function tone({ freq = 440, dur = 0.15, type = "square", gain = 0.08, slide = 0, delay = 0 }) {
  const c = ac();
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) {
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

function noise({ dur = 0.2, gain = 0.05, delay = 0 }) {
  const c = ac();
  const t = c.currentTime + delay;
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 900;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(c.destination);
  src.start(t);
  src.stop(t + dur + 0.02);
}

export function sfxTick() {
  tone({ freq: 980, dur: 0.05, type: "square", gain: 0.04 });
}

export function sfxSelect() {
  tone({ freq: 700, dur: 0.07, type: "square", gain: 0.05 });
}

export function sfxConfirm() {
  tone({ freq: 520, dur: 0.09, type: "square", gain: 0.06 });
  tone({ freq: 780, dur: 0.12, type: "square", gain: 0.05, delay: 0.08 });
}

export function sfxWhoosh() {
  tone({ freq: 420, dur: 0.28, type: "sawtooth", gain: 0.05, slide: 500 });
  noise({ dur: 0.18, gain: 0.03 });
}

export function sfxBuzzer() {
  tone({ freq: 190, dur: 0.55, type: "sawtooth", gain: 0.13, slide: -90 });
  tone({ freq: 140, dur: 0.55, type: "square", gain: 0.07, slide: -50 });
  noise({ dur: 0.25, gain: 0.06 });
}

export function sfxCrack() {
  sfxBuzzer();
  tone({ freq: 880, dur: 0.08, type: "square", gain: 0.05, delay: 0.08 });
}

export function sfxFanfare() {
  const notes = [392, 494, 587, 784];
  notes.forEach((freq, i) => {
    tone({ freq, dur: 0.18, type: "triangle", gain: 0.07, delay: i * 0.11 });
  });
}

export function sfxWarn() {
  tone({ freq: 620, dur: 0.1, type: "square", gain: 0.06 });
  tone({ freq: 620, dur: 0.1, type: "square", gain: 0.06, delay: 0.14 });
}
