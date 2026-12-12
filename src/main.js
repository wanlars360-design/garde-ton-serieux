import "./style.css";
import { DARES, shuffle, pickDare } from "./dares.js";
import {
  unlockAudio,
  sfxTick,
  sfxSelect,
  sfxConfirm,
  sfxWhoosh,
  sfxCrack,
  sfxFanfare,
  sfxWarn,
} from "./audio.js";
import {
  videoEl,
  startCamera,
  initLandmarker,
  detectFaces,
  pushSnapshot,
  grabSlowmo,
  clearBuffer,
  lastFrame,
  isVisionReady,
} from "./vision.js";

const SMILE_HOLD_MS = 500;
const CALIBRATION_MS = 3000;
const JURY_MS = 20000;
const SCENE_MS = 30000;
const POINTS_PER_CRACK = 100;
const ALL_CRACK_BONUS = 50;

const app = document.getElementById("app");

const state = {
  screen: "menu",
  toast: "",
  players: [
    { id: "p1", name: "", score: 0, refusalsLeft: 1 },
    { id: "p2", name: "", score: 0, refusalsLeft: 1 },
  ],
  toursEach: 1,
  totalTurns: 2,
  turnIndex: 0,
  stageId: null,
  historyStage: [],
  dareOptions: [],
  votes: {}, // dareKey -> [playerIds]
  customText: "",
  votingId: null,
  selectedKey: "",
  chosenDare: null,
  juryEndsAt: 0,
  sceneEndsAt: 0,
  calEndsAt: 0,
  now: 0,
  faces: [],
  calib: {}, // slot -> { samples, mean, threshold }
  hold: {}, // slot -> { aboveSince, cracked, crackedAt }
  cracks: [], // { slot, name, at, frame }
  slowmo: [],
  freeze: "",
  gauge: 1,
  error: "",
  loadingMsg: "",
  slowmoIndex: 0,
  comedianCracked: false,
};

let raf = 0;
let timerId = 0;
let toastTimer = 0;

function uid() {
  return `p${Math.random().toString(36).slice(2, 8)}`;
}

function showToast(msg) {
  state.toast = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    state.toast = "";
    render();
  }, 2600);
  render();
}

function playersReady() {
  const names = state.players.map((p) => p.name.trim()).filter(Boolean);
  return names.length === state.players.length && names.length >= 2 && names.length <= 4;
}

function playerById(id) {
  return state.players.find((p) => p.id === id);
}

function juryPlayers() {
  return state.players.filter((p) => p.id !== state.stageId);
}

function pickStagePlayer() {
  const counts = Object.fromEntries(state.players.map((p) => [p.id, 0]));
  for (const id of state.historyStage) counts[id] += 1;
  const maxAllowed = state.toursEach;
  const pool = state.players.filter((p) => counts[p.id] < maxAllowed);
  const avoid = state.historyStage[state.historyStage.length - 1];
  const preferred = pool.filter((p) => p.id !== avoid);
  const list = preferred.length ? preferred : pool;
  return list[Math.floor(Math.random() * list.length)];
}

function dareKey(dare) {
  return dare.text;
}

function winningDare() {
  const tally = new Map();
  for (const [key, voters] of Object.entries(state.votes)) {
    tally.set(key, voters.length);
  }
  let best = 0;
  for (const n of tally.values()) if (n > best) best = n;
  if (best === 0) return pickDare();
  const winners = [...tally.entries()].filter(([, n]) => n === best).map(([k]) => k);
  const key = winners[Math.floor(Math.random() * winners.length)];
  const fromBank = DARES.find((d) => d.text === key);
  return fromBank || { tag: "Maison", text: key };
}

function resetMatch() {
  for (const p of state.players) {
    p.score = 0;
    p.refusalsLeft = 1;
  }
  state.turnIndex = 0;
  state.historyStage = [];
  state.totalTurns = state.players.length * state.toursEach;
}

async function bootDevices() {
  state.loadingMsg = "On allume la webcam…";
  render();
  await startCamera();
  state.loadingMsg = "Chargement du détecteur de sourire (100 % local)…";
  render();
  await initLandmarker();
  state.loadingMsg = "";
}

function startCalibration() {
  state.screen = "calibration";
  state.calEndsAt = performance.now() + CALIBRATION_MS;
  state.calib = {};
  state.faces = [];
  clearBuffer();
  sfxWhoosh();
  render();
}

function finalizeCalibration() {
  const n = state.players.length;
  for (let i = 0; i < n; i++) {
    const entry = state.calib[i] || { samples: [] };
    const samples = entry.samples.length ? entry.samples : [0.05];
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    const threshold = Math.min(0.68, Math.max(0.26, mean + 0.2));
    state.calib[i] = { ...entry, mean, threshold };
  }
}

function startTurn() {
  const actor = pickStagePlayer();
  if (!actor) {
    endGame();
    return;
  }
  state.stageId = actor.id;
  state.historyStage.push(actor.id);
  state.turnIndex += 1;
  state.dareOptions = shuffle(DARES).slice(0, 12);
  state.votes = {};
  state.customText = "";
  state.selectedKey = "";
  state.chosenDare = null;
  const jury = juryPlayers();
  state.votingId = jury[0]?.id || null;
  state.juryEndsAt = performance.now() + JURY_MS;
  state.screen = "jury";
  sfxWhoosh();
  render();
}

function lockDare(dare) {
  state.chosenDare = dare;
  state.screen = "ready";
  sfxConfirm();
  render();
}

function startScene() {
  state.screen = "scene";
  state.sceneEndsAt = performance.now() + SCENE_MS;
  state.hold = {};
  state.cracks = [];
  state.slowmo = [];
  state.freeze = "";
  state.gauge = 1;
  state.comedianCracked = false;
  clearBuffer();
  sfxWhoosh();
  render();
}

function refuseDare() {
  const actor = playerById(state.stageId);
  if (!actor || actor.refusalsLeft <= 0) return;
  actor.refusalsLeft -= 1;
  const next = pickDare(state.chosenDare?.text || "");
  state.chosenDare = next;
  sfxWarn();
  showToast(`${actor.name} refuse ! Nouveau gage.`);
  startScene();
}

function assignName(slot) {
  const order = state.players;
  return order[slot]?.name || `Visage ${slot + 1}`;
}

function isStageSlot(slot) {
  const order = state.players;
  return order[slot]?.id === state.stageId;
}

function registerCrack(slot, frame) {
  if (state.hold[slot]?.cracked) return;
  const name = assignName(slot);
  const stage = isStageSlot(slot);
  state.hold[slot] = { ...(state.hold[slot] || {}), cracked: true, crackedAt: performance.now(), aboveSince: 0 };
  if (stage) {
    state.comedianCracked = true;
    render();
    return;
  }
  state.cracks.push({ slot, name, at: performance.now(), frame });
  if (!state.freeze) state.freeze = frame || lastFrame();
  if (!state.slowmo.length) state.slowmo = grabSlowmo();
  const actor = playerById(state.stageId);
  if (actor) actor.score += POINTS_PER_CRACK;
  const juryCount = juryPlayers().length;
  if (state.cracks.length === juryCount && juryCount > 1) {
    if (actor) actor.score += ALL_CRACK_BONUS;
  }
  sfxCrack();
  render();
}

function finishTurn() {
  const juryCount = juryPlayers().length;
  if (state.cracks.length === juryCount && juryCount > 1) {
    // bonus already applied at the last crack
  }
  state.screen = "turnEnd";
  state.slowmoIndex = 0;
  if (!state.freeze) state.freeze = lastFrame();
  if (!state.slowmo.length) state.slowmo = grabSlowmo();
  render();
}

function endGame() {
  state.screen = "podium";
  sfxFanfare();
  render();
}

function nextAfterTurn() {
  if (state.turnIndex >= state.totalTurns) endGame();
  else startTurn();
}

function tickVision() {
  if (!isVisionReady()) return;
  if (!["calibration", "scene", "ready", "turnEnd"].includes(state.screen)) return;
  const faces = detectFaces();
  state.faces = faces;
  pushSnapshot();

  if (state.screen === "calibration") {
    for (const face of faces) {
      const slot = face.slot;
      if (!state.calib[slot]) state.calib[slot] = { samples: [] };
      state.calib[slot].samples.push(face.smile);
    }
  }

  if (state.screen === "scene") {
    const now = performance.now();
    let maxStress = 0;
    for (const face of faces) {
      const slot = face.slot;
      const cal = state.calib[slot] || { mean: 0.05, threshold: 0.32 };
      const threshold = cal.threshold ?? 0.32;
      const span = Math.max(0.08, threshold - (cal.mean ?? 0.05));
      const stress = Math.max(0, Math.min(1, (face.smile - (cal.mean ?? 0.05)) / span));
      if (!isStageSlot(slot)) maxStress = Math.max(maxStress, stress);
      if (!state.hold[slot]) state.hold[slot] = { aboveSince: 0, cracked: false };
      const h = state.hold[slot];
      if (h.cracked) continue;
      if (face.smile >= threshold) {
        if (!h.aboveSince) h.aboveSince = now;
        if (now - h.aboveSince >= SMILE_HOLD_MS) {
          registerCrack(slot, lastFrame());
        }
      } else {
        h.aboveSince = 0;
      }
    }
    state.gauge = 1 - maxStress;
  }
}

function patchLiveUI() {
  const timer = app.querySelector(".timer");
  const ends =
    state.screen === "jury"
      ? state.juryEndsAt
      : state.screen === "scene"
        ? state.sceneEndsAt
        : state.screen === "calibration"
          ? state.calEndsAt
          : 0;
  if (timer && ends) {
    const left = secondsLeft(ends);
    timer.textContent = String(left);
    timer.classList.toggle("warn", left <= (state.screen === "jury" ? 5 : 8) || (state.screen === "calibration" && left <= 1));
  }
  if (state.screen === "calibration") {
    const bar = app.querySelector(".cal-progress > span");
    if (bar) {
      const p = Math.min(100, ((CALIBRATION_MS - (state.calEndsAt - state.now)) / CALIBRATION_MS) * 100);
      bar.style.width = `${p}%`;
    }
    const hint = app.querySelector(".cam-box + .cal-progress + .hint, .cal-progress + .hint");
    if (hint) {
      const n = state.faces.length;
      hint.textContent = `${n} visage${n > 1 ? "s" : ""} détecté${n > 1 ? "s" : ""}.`;
    }
  }
  if (state.screen === "scene" || state.screen === "calibration" || state.screen === "ready") {
    const overlays = app.querySelector(".overlays");
    if (overlays) overlays.innerHTML = renderFacesOverlay();
    const gauge = app.querySelector(".gauge > span");
    if (gauge) gauge.style.transform = `scaleX(${state.gauge})`;
    const gl = app.querySelector(".gauge-label span:last-child");
    if (gl) gl.textContent = `${Math.round(state.gauge * 100)}%`;
    const cam = app.querySelector(".cam-box");
    if (cam && state.screen === "scene") {
      let banner = cam.querySelector(".cracked-banner");
      if (state.cracks.length && !banner) {
        banner = document.createElement("div");
        banner.className = "cracked-banner";
        banner.textContent = "ÇA CRAQUE !";
        cam.appendChild(banner);
      }
    }
  }
}

function loop(now) {
  state.now = now;
  tickVision();

  if (state.screen === "calibration" && now >= state.calEndsAt && state.calEndsAt) {
    finalizeCalibration();
    startTurn();
  } else if (state.screen === "jury" && now >= state.juryEndsAt && state.juryEndsAt) {
    lockDare(winningDare());
  } else if (state.screen === "scene" && now >= state.sceneEndsAt && state.sceneEndsAt) {
    finishTurn();
  } else {
    patchLiveUI();
  }

  raf = requestAnimationFrame(loop);
}

function ensureLoop() {
  if (!raf) raf = requestAnimationFrame(loop);
}

function secondsLeft(endsAt) {
  return Math.max(0, Math.ceil((endsAt - state.now) / 1000));
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function seatStyle(index, total) {
  // Place around the oval: skip bottom-center a bit, distribute on arc.
  const angles = {
    1: [270],
    2: [200, 340],
    3: [200, 270, 340],
    4: [150, 210, 330, 30],
  }[total] || [200, 340];
  const deg = angles[index] ?? 270;
  const rad = (deg * Math.PI) / 180;
  const left = 50 + Math.cos(rad) * 38;
  const top = 52 + Math.sin(rad) * 42;
  return `left:${left}%;top:${top}%`;
}

function bindCam(node) {
  if (!node) return;
  if (node.srcObject !== videoEl.srcObject || node.paused) {
    // keep the same element? we use the shared videoEl appended
  }
  if (node !== videoEl && !node.contains(videoEl)) {
    node.innerHTML = "";
    videoEl.className = "";
    node.appendChild(videoEl);
  }
}

function renderFacesOverlay() {
  return state.faces
    .map((f) => {
      const cracked = Boolean(state.hold[f.slot]?.cracked);
      const stage = isStageSlot(f.slot);
      const name = assignName(f.slot);
      const smile = Math.round(f.smile * 100);
      const th = Math.round((state.calib[f.slot]?.threshold ?? 0.32) * 100);
      // Mirrored video: x is flipped (1 - x)
      const left = (1 - (f.box.x + f.box.w)) * 100;
      const top = f.box.y * 100;
      const width = f.box.w * 100;
      const height = f.box.h * 100;
      const cls = `face-box${cracked ? " cracked" : ""}${stage ? " stage" : ""}`;
      return `<div class="${cls}" style="left:${left}%;top:${top}%;width:${width}%;height:${height}%">
        <div class="face-label">${escapeHtml(name)} · sourire ${smile}% / seuil ${th}%</div>
      </div>`;
    })
    .join("");
}

function renderMenu() {
  return `
    <div class="screen">
      <div class="logo-wrap">
        <div class="logo-kicker">JEU DE SALON · 1 PC · 1 WEBCAM</div>
        <h1 class="logo">Garde ton<br/>sérieux</h1>
        <p class="tagline">Un pote monte sur scène. Les autres jugent. Le premier qui sourit a perdu la face.</p>
      </div>
      <div class="menu-actions">
        <button class="btn soon" data-act="soon-solo">Solo <span class="soon-tag">bientôt</span></button>
        <button class="btn pink" data-act="goto-setup">Entre amis</button>
        <button class="btn soon" data-act="soon-stream">Streameur <span class="soon-tag">bientôt</span></button>
      </div>
      <p class="legal">Prototype — détection des sourires 100 % locale, rien n’est envoyé sur un serveur.</p>
    </div>`;
}

function renderSetup() {
  const rows = state.players
    .map(
      (p, i) => `
      <div class="row">
        <label style="min-width:92px">Pote ${i + 1}</label>
        <input type="text" maxlength="18" data-act="name" data-id="${p.id}" value="${escapeHtml(p.name)}" placeholder="Pseudo ${i + 1}" />
        ${
          state.players.length > 2
            ? `<button class="btn small ghost" data-act="remove" data-id="${p.id}">Retirer</button>`
            : ""
        }
      </div>`
    )
    .join("");
  return `
    <div class="screen">
      <div class="topbar">
        <h2 class="phase-title">L’équipe</h2>
        <button class="btn small ghost" data-act="goto-menu">Retour</button>
      </div>
      <div class="panel">
        <p class="hint">2 à 4 joueurs, autour d’<strong>un seul ordi</strong> et d’<strong>une webcam</strong>. Asseyez-vous de <strong>gauche à droite</strong> dans cet ordre, bien visibles dans le cadre.</p>
        <div class="player-list">${rows}</div>
        <div class="row space">
          <button class="btn small cyan" data-act="add" ${state.players.length >= 4 ? "disabled" : ""}>+ Ajouter un pote</button>
          <label>Tours par personne
            <select data-act="tours">
              <option value="1" ${state.toursEach === 1 ? "selected" : ""}>1 tour chacun</option>
              <option value="2" ${state.toursEach === 2 ? "selected" : ""}>2 tours chacun</option>
              <option value="3" ${state.toursEach === 3 ? "selected" : ""}>3 tours chacun</option>
            </select>
          </label>
        </div>
        ${state.error ? `<p class="hint" style="color:#ff9aa8;margin-top:10px">${escapeHtml(state.error)}</p>` : ""}
        <div class="row" style="margin-top:16px">
          <button class="btn pink" data-act="start-match">C’est parti — calibrer la caméra</button>
        </div>
        ${state.loadingMsg ? `<p class="hint" style="margin-top:10px">${escapeHtml(state.loadingMsg)}</p>` : ""}
      </div>
    </div>`;
}

function renderCalibration() {
  const left = secondsLeft(state.calEndsAt);
  const p = Math.min(100, ((CALIBRATION_MS - (state.calEndsAt - state.now)) / CALIBRATION_MS) * 100);
  const names = state.players.map((x) => x.name).join(" → ");
  return `
    <div class="screen">
      <span class="badge-local">100 % local</span>
      <div class="topbar">
        <h2 class="phase-title">Visage neutre !</h2>
        <div class="timer ${left <= 1 ? "warn" : ""}">${left}</div>
      </div>
      <p class="stage-warning">Ne souriez pas. On règle le seuil de chaque visage (3 secondes).</p>
      <p class="hint">Ordre dans le cadre, de gauche à droite : <strong>${escapeHtml(names)}</strong></p>
      <div class="cam-box" data-cam></div>
      <div class="cal-progress"><span style="width:${p}%"></span></div>
      <p class="hint">${state.faces.length} visage${state.faces.length > 1 ? "s" : ""} détecté${state.faces.length > 1 ? "s" : ""}.</p>
    </div>`;
}

function renderJury() {
  const left = secondsLeft(state.juryEndsAt);
  const actor = playerById(state.stageId);
  const jury = juryPlayers();
  const seats = state.players
    .map((p, i) => {
      const on = p.id === state.stageId;
      return `<div class="seat ${on ? "on-stage" : ""}" style="${seatStyle(i, state.players.length)}">
        <span class="role">${on ? "SUR SCÈNE" : "JURY"}</span>${escapeHtml(p.name)}
      </div>`;
    })
    .join("");
  const voter = playerById(state.votingId);
  const cards = state.dareOptions
    .map((d) => {
      const key = dareKey(d);
      const n = state.votes[key]?.length || 0;
      const sel = state.selectedKey === key ? "selected" : "";
      return `<button class="dare-card ${sel}" data-act="pick-dare" data-key="${escapeHtml(key)}">
        ${n ? `<span class="votes">${n}</span>` : ""}
        <span class="tag">${escapeHtml(d.tag)}</span>
        <div>${escapeHtml(d.text)}</div>
      </button>`;
    })
    .join("");
  return `
    <div class="screen">
      <div class="topbar">
        <h2 class="phase-title">Le jury décide</h2>
        <div class="timer ${left <= 5 ? "warn" : ""}">${left}</div>
      </div>
      <div class="stage-warning">${escapeHtml(actor?.name || "")} sur scène : tu ne regardes pas l’écran. Les autres choisissent le gage.</div>
      <div class="table-wrap">
        <div class="round-table"></div>
        ${seats}
      </div>
      <div class="row space">
        <div class="voter-pill">C’est ${escapeHtml(voter?.name || "le jury")} qui vote</div>
        <div class="row">
          <button class="btn small cyan" data-act="shuffle-dares">Piocher d’autres gages</button>
          <button class="btn small" data-act="random-dare">Gage au hasard</button>
        </div>
      </div>
      <div class="dare-grid">${cards}</div>
      <div class="custom-row">
        <input type="text" maxlength="140" data-act="custom" value="${escapeHtml(state.customText)}" placeholder="Gage maison (champ libre)…" />
        <button class="btn small pink" data-act="vote-custom">Voter ça</button>
        <button class="btn small lime" data-act="lock-now">Valider le gage</button>
      </div>
    </div>`;
}

function renderReady() {
  const actor = playerById(state.stageId);
  const canRefuse = (actor?.refusalsLeft || 0) > 0;
  return `
    <div class="screen">
      <div class="topbar">
        <h2 class="phase-title">Gage pour ${escapeHtml(actor?.name || "")}</h2>
      </div>
      <div class="dare-banner">${escapeHtml(state.chosenDare?.text || "")}</div>
      <p class="hint" style="text-align:center">Tout le monde dans le cadre. ${escapeHtml(actor?.name || "")} joue. Le jury reste de marbre.</p>
      <div class="cam-box" data-cam></div>
      <div class="row" style="justify-content:center;margin-top:10px">
        <button class="btn pink" data-act="go-scene">J’y vais — 30 secondes</button>
        ${canRefuse ? `<button class="btn ghost" data-act="refuse">Je refuse ce gage (1 seul refus)</button>` : ""}
      </div>
    </div>`;
}

function renderScene() {
  const left = secondsLeft(state.sceneEndsAt);
  const actor = playerById(state.stageId);
  const lastCrack = state.cracks[state.cracks.length - 1];
  const scores = state.players
    .map((p) => {
      const hot = p.id === state.stageId ? "hot" : "";
      return `<div class="score-row ${hot}"><span>${escapeHtml(p.name)}${p.id === state.stageId ? " · scène" : ""}</span><span>${p.score}</span></div>`;
    })
    .join("");
  return `
    <div class="screen">
      <span class="badge-local">Détection 100 % locale · jusqu’à 4 visages</span>
      <div class="topbar">
        <h2 class="phase-title">Scène · ${escapeHtml(actor?.name || "")}</h2>
        <div class="timer ${left <= 8 ? "warn" : ""}">${left}</div>
      </div>
      <div class="dare-banner">${escapeHtml(state.chosenDare?.text || "")}</div>
      <div class="stage-layout">
        <div>
          <div class="cam-box" data-cam>
            <div class="overlays">${renderFacesOverlay()}</div>
            ${lastCrack ? `<div class="cracked-banner">ÇA CRAQUE !</div>` : ""}
          </div>
          <div class="gauge-wrap">
            <div class="gauge-label"><span>Jauge de sérieux</span><span>${Math.round(state.gauge * 100)}%</span></div>
            <div class="gauge"><span style="transform:scaleX(${state.gauge})"></span></div>
          </div>
        </div>
        <div class="panel">
          <div class="scoreboard">${scores}</div>
          <p class="hint" style="margin-top:10px">Chaque visage du jury qui craque (sourire tenu 0,5 s) : buzzer et <strong>+${POINTS_PER_CRACK} pts</strong> pour ${escapeHtml(actor?.name || "la scène")}.</p>
          ${state.comedianCracked ? `<p class="hint">Et le comédien a craqué aussi… (pas de points).</p>` : ""}
          ${state.cracks.map((c) => `<p class="hint">💥 ${escapeHtml(c.name)} a craqué.</p>`).join("")}
        </div>
      </div>
    </div>`;
}

function renderTurnEnd() {
  const actor = playerById(state.stageId);
  const gained = state.cracks.length * POINTS_PER_CRACK + (state.cracks.length === juryPlayers().length && juryPlayers().length > 1 ? ALL_CRACK_BONUS : 0);
  const frames = state.slowmo
    .map((src, i) => `<img alt="image ${i + 1}" src="${src}" />`)
    .join("");
  const list = state.cracks.length
    ? state.cracks.map((c) => escapeHtml(c.name)).join(", ")
    : "Personne n’a craqué. Sérieux olympique.";
  return `
    <div class="screen">
      <div class="topbar">
        <h2 class="phase-title">Fin du tour ${state.turnIndex}/${state.totalTurns}</h2>
      </div>
      <div class="dare-banner">${escapeHtml(state.chosenDare?.text || "")}</div>
      <div class="stage-layout">
        <div>
          ${state.freeze ? `<img class="freeze-hero" alt="Instant où ça a craqué" src="${state.freeze}" />` : ""}
          <p class="hint" style="margin-top:8px">Ralenti (dernières images avant le craquage)</p>
          <div class="slowmo">${frames || "<p class='hint'>Pas d’image (webcam indisponible).</p>"}</div>
        </div>
        <div class="panel">
          <p><strong>${escapeHtml(actor?.name || "")}</strong> remporte <strong>+${gained} pts</strong>.</p>
          <p class="hint" style="margin:8px 0">${list}</p>
          <div class="scoreboard">
            ${state.players
              .slice()
              .sort((a, b) => b.score - a.score)
              .map((p) => `<div class="score-row"><span>${escapeHtml(p.name)}</span><span>${p.score}</span></div>`)
              .join("")}
          </div>
          <div class="row" style="margin-top:16px">
            <button class="btn pink" data-act="next-turn">${state.turnIndex >= state.totalTurns ? "Voir le classement" : "Tour suivant"}</button>
          </div>
        </div>
      </div>
    </div>`;
}

function renderPodium() {
  const ranked = state.players.slice().sort((a, b) => b.score - a.score);
  const cls = ["gold", "silver", "bronze", ""];
  const rows = ranked
    .map((p, i) => `<div class="podium-row ${cls[i] || ""}"><div class="rank">${i + 1}</div><div>${escapeHtml(p.name)}</div><div>${p.score} pts</div></div>`)
    .join("");
  return `
    <div class="screen">
      <div class="logo-wrap" style="margin-top:2vh">
        <div class="logo-kicker">FIN DE PARTIE</div>
        <h1 class="logo" style="font-size:clamp(36px,6vw,72px)">Le plus sérieux</h1>
      </div>
      <div class="podium">${rows}</div>
      <div class="menu-actions" style="margin-bottom:4vh">
        <button class="btn pink" data-act="replay">Rejouer avec la même équipe</button>
        <button class="btn cyan" data-act="goto-setup">Changer les pseudos</button>
        <button class="btn ghost" data-act="goto-menu">Menu</button>
      </div>
    </div>`;
}

const renderers = {
  menu: renderMenu,
  setup: renderSetup,
  calibration: renderCalibration,
  jury: renderJury,
  ready: renderReady,
  scene: renderScene,
  turnEnd: renderTurnEnd,
  podium: renderPodium,
};

function render() {
  const html = renderers[state.screen]();
  const toast = state.toast ? `<div class="toast">${escapeHtml(state.toast)}</div>` : "";
  app.innerHTML = html + toast;
  const cam = app.querySelector("[data-cam]");
  if (cam) {
    cam.appendChild(videoEl);
    const overlays = cam.querySelector(".overlays");
    if (overlays) cam.appendChild(overlays);
    const banner = cam.querySelector(".cracked-banner");
    if (banner) cam.appendChild(banner);
  }
}

app.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const act = btn.dataset.act;
  unlockAudio();

  if (act === "soon-solo" || act === "soon-stream") {
    showToast("Bientôt. Pour ce proto, seuls les potes autour du PC jouent.");
    return;
  }
  if (act === "goto-setup") {
    state.screen = "setup";
    state.error = "";
    render();
    return;
  }
  if (act === "goto-menu") {
    state.screen = "menu";
    render();
    return;
  }
  if (act === "add" && state.players.length < 4) {
    state.players.push({ id: uid(), name: "", score: 0, refusalsLeft: 1 });
    sfxSelect();
    render();
    return;
  }
  if (act === "remove") {
    state.players = state.players.filter((p) => p.id !== btn.dataset.id);
    if (state.players.length < 2) {
      state.players.push({ id: uid(), name: "", score: 0, refusalsLeft: 1 });
    }
    render();
    return;
  }
  if (act === "start-match") {
    if (!playersReady()) {
      state.error = "Il faut 2 à 4 pseudos remplis.";
      render();
      return;
    }
    try {
      await bootDevices();
      resetMatch();
      ensureLoop();
      startCalibration();
    } catch (err) {
      state.error =
        "Webcam refusée ou détecteur indisponible. Autorise la caméra et ouvre le jeu en HTTPS (ou en localhost).";
      state.loadingMsg = "";
      console.error(err);
      render();
    }
    return;
  }
  if (act === "shuffle-dares") {
    state.dareOptions = shuffle(DARES).slice(0, 12);
    sfxSelect();
    render();
    return;
  }
  if (act === "pick-dare") {
    const key = btn.dataset.key;
    state.selectedKey = key;
    const voter = state.votingId;
    if (voter) {
      for (const k of Object.keys(state.votes)) {
        state.votes[k] = (state.votes[k] || []).filter((id) => id !== voter);
        if (!state.votes[k].length) delete state.votes[k];
      }
      if (!state.votes[key]) state.votes[key] = [];
      state.votes[key].push(voter);
      const jury = juryPlayers();
      const idx = jury.findIndex((p) => p.id === voter);
      state.votingId = jury[(idx + 1) % jury.length]?.id || voter;
    }
    sfxSelect();
    render();
    return;
  }
  if (act === "vote-custom") {
    const text = state.customText.trim();
    if (!text) return;
    state.dareOptions = [{ tag: "Maison", text }, ...state.dareOptions.filter((d) => d.text !== text)];
    state.selectedKey = text;
    const fakeBtn = { dataset: { act: "pick-dare", key: text } };
    // reuse vote logic
    const voter = state.votingId;
    if (voter) {
      for (const k of Object.keys(state.votes)) {
        state.votes[k] = (state.votes[k] || []).filter((id) => id !== voter);
        if (!state.votes[k].length) delete state.votes[k];
      }
      if (!state.votes[text]) state.votes[text] = [];
      state.votes[text].push(voter);
      const jury = juryPlayers();
      const idx = jury.findIndex((p) => p.id === voter);
      state.votingId = jury[(idx + 1) % jury.length]?.id || voter;
    }
    sfxSelect();
    render();
    return;
  }
  if (act === "random-dare") {
    lockDare(pickDare());
    return;
  }
  if (act === "lock-now") {
    lockDare(winningDare());
    return;
  }
  if (act === "go-scene") {
    startScene();
    return;
  }
  if (act === "refuse") {
    refuseDare();
    return;
  }
  if (act === "next-turn") {
    nextAfterTurn();
    return;
  }
  if (act === "replay") {
    resetMatch();
    startCalibration();
    return;
  }
});

app.addEventListener("input", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLElement)) return;
  const act = el.dataset.act;
  if (act === "name") {
    const p = playerById(el.dataset.id);
    if (p) p.name = el.value;
  }
  if (act === "custom") state.customText = el.value;
  if (act === "tours") state.toursEach = Number(el.value) || 1;
});

app.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement && e.key === "Enter") {
    if (e.target.dataset.act === "custom") {
      e.preventDefault();
      const btn = app.querySelector('[data-act="vote-custom"]');
      btn?.click();
    }
  }
});

// Tick sound on last seconds
let lastShownSecond = null;
const tickWatch = () => {
  const ends =
    state.screen === "jury"
      ? state.juryEndsAt
      : state.screen === "scene"
        ? state.sceneEndsAt
        : state.screen === "calibration"
          ? state.calEndsAt
          : 0;
  if (ends) {
    const s = secondsLeft(ends);
    if (s !== lastShownSecond && s <= 5 && s > 0) sfxTick();
    lastShownSecond = s;
  }
  timerId = requestAnimationFrame(tickWatch);
};
timerId = requestAnimationFrame(tickWatch);

render();
