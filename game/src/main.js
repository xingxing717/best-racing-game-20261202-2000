// NEON COAST GP — boot, state machine and the fixed-step loop.
// States: title (attract view) -> countdown -> race -> finish, with pause.
// Query hooks used by the maker and the judges' tooling:
//   ?seed=N     pick the track/rival seed (default 7)
//   ?auto=1     autopilot drives; &fast=K runs K simulation steps per frame
//   ?shot=NAME  stage one frozen scene (title / race / overtake / finish),
//               render it once and set window.__shotReady
// window.__debug always exposes the live race state for scripted checks.
import { buildTrack } from './track.js';
import { createRace, stepRace, autopilotInput, racePosition } from './race.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { renderRace, drawHUD, drawTitle, drawCountdown, drawFinish, drawPaused } from './render.js';

const W = 1280;
const H = 800;
const STEP = 1 / 60;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const auto = params.get('auto') === '1';
const fast = Math.max(1, Math.min(40, Number(params.get('fast') ?? 1) || 1));
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

const track = buildTrack(seed);
const input = createInput();
const audio = createAudio(!shot && !auto);

let state = 'title';
let race = createRace(track, seed);
let countdownMs = 0;
let lastCount = 4;
let titleTime = 0;
let bestMs = null;
try {
  const saved = localStorage.getItem('neon-coast-gp-best');
  if (saved) bestMs = Number(saved) || null;
} catch { /* storage may be unavailable */ }

window.__errors = 0;
window.addEventListener('error', () => { window.__errors++; });

function startRace() {
  race = createRace(track, seed);
  state = 'countdown';
  countdownMs = 0;
  lastCount = 4;
}

function driveInput() {
  return auto ? autopilotInput(race) : input;
}

function stepOnce(dt) {
  if (state === 'countdown') {
    countdownMs += dt * 1000;
    const count = 3 - Math.floor(countdownMs / 800);
    if (count !== lastCount && count >= 0) {
      audio.countBeep(count === 0);
      lastCount = count;
    }
    if (countdownMs >= 3200) state = 'race';
    return;
  }
  if (state !== 'race') return;
  const events = stepRace(race, dt, driveInput());
  if (events.bump) audio.bump();
  if (events.lap && !events.finished) audio.lapChime();
  if (events.finished) {
    state = 'finish';
    audio.finishFanfare();
    if (bestMs === null || race.finishMs < bestMs) {
      bestMs = race.finishMs;
      try { localStorage.setItem('neon-coast-gp-best', String(Math.round(bestMs))); } catch { /* ignore */ }
    }
  }
  audio.setEngine(race.player.speed / 12400, state === 'race');
}

function render() {
  const view = { input: auto ? null : input };
  if (state === 'title') {
    // Attract view: the camera glides along the coast road.
    const demo = { ...race, player: { z: (titleTime * 5200) % track.totalLength, x: Math.sin(titleTime * 0.24) * 0.3, speed: 6200 }, timeMs: titleTime * 1000, offroad: false, bumpFlash: 0 };
    renderRace(ctx, demo, W, H, view);
    drawTitle(ctx, W, H, bestMs);
  } else {
    renderRace(ctx, race, W, H, view);
    if (state === 'countdown') {
      drawHUD(ctx, race, W, H);
      drawCountdown(ctx, W, H, Math.max(0, 3 - Math.floor(countdownMs / 800)));
    } else if (state === 'race') {
      drawHUD(ctx, race, W, H);
    } else if (state === 'finish') {
      drawHUD(ctx, race, W, H);
      drawFinish(ctx, race, W, H, bestMs);
    } else if (state === 'paused') {
      drawHUD(ctx, race, W, H);
      drawPaused(ctx, W, H);
    }
  }
  window.__debug = {
    state,
    lap: race.lap,
    pos: racePosition(race),
    speed: Math.round(race.player.speed),
    z: Math.round(race.player.z),
    timeMs: Math.round(race.timeMs),
    finished: race.finished,
    errors: window.__errors,
  };
}

function handleEdges() {
  const edges = input.consumeEdges();
  if (edges.confirm) {
    audio.unlock();
    if (state === 'title' || state === 'finish') startRace();
  }
  if (edges.pause) {
    if (state === 'race' || state === 'countdown') state = 'paused';
    else if (state === 'paused') state = 'race';
  }
}

if (auto && !shot) startRace(); // headless runs begin at the countdown

if (shot) {
  // Stage one frozen scene, render it, and announce readiness.
  if (shot === 'title') {
    state = 'title';
    titleTime = 26;
  } else if (shot === 'race' || shot === 'overtake') {
    state = 'race';
    const wasAuto = auto;
    void wasAuto;
    let guard = 0;
    // Drive with the autopilot until lap 2 is under way (race), or until a
    // rival sits just ahead in the same view (overtake).
    while (guard++ < 60 * 240) {
      stepRace(race, STEP, autopilotInput(race));
      if (shot === 'race' && race.player.z > track.totalLength * 1.12 && race.player.speed > 8000) break;
      if (shot === 'overtake') {
        const near = race.rivals.some((r) => {
          const dz = r.z - race.player.z;
          return dz > 300 && dz < 2600 && Math.abs(r.x - race.player.x) < 0.85;
        });
        if (race.player.z > track.totalLength * 0.35 && near) break;
      }
    }
  } else if (shot === 'finish') {
    let guard = 0;
    while (!race.finished && guard++ < 60 * 600) stepRace(race, STEP, autopilotInput(race));
    state = 'finish';
  }
  render();
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const realDt = Math.min(0.25, (now - last) / 1000);
    last = now;
    handleEdges();
    if (state === 'title') titleTime += realDt;
    if (state !== 'paused') {
      acc += realDt * fast;
      let n = 0;
      while (acc >= STEP && n < 60 * fast) {
        stepOnce(STEP);
        acc -= STEP;
        n++;
      }
      if (n >= 60 * fast) acc = 0;
    }
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
