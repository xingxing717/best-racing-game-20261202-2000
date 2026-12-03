// Race simulation: player physics, rival cars, laps, positions and collisions.
// Everything advances in fixed steps from main.js, and every random choice came
// from the seeded track build, so a race replays identically for a given seed.
import { findSegment, SEG_LEN } from './track.js';
import { mulberry32, rngRange } from './rng.js';

export const ROAD_WIDTH = 2100;
export const MAX_SPEED = SEG_LEN * 62; // world units per second
const ACCEL = MAX_SPEED / 4.2;
const BRAKE_DECEL = -MAX_SPEED * 0.92;
const DECEL = -MAX_SPEED / 6;
const OFFROAD_DECEL = -MAX_SPEED * 0.75;
const OFFROAD_LIMIT = MAX_SPEED / 4;
const CENTRIFUGAL = 0.315;
export const TOTAL_LAPS = 3;
export const RIVAL_COUNT = 7;

const RIVAL_COLORS = ['#ffd23f', '#3fd0ff', '#ff5d8f', '#7dff5d', '#c792ff', '#ff8a3f', '#e8e8f2'];
const RIVAL_NAMES = ['VOLT', 'MIRA', 'KESTREL', 'ONYX', 'PIXA', 'DUKE', 'SABLE'];

export function createRace(track, seed) {
  const rng = mulberry32(seed * 7919 + 13);
  const rivals = [];
  for (let i = 0; i < RIVAL_COUNT; i++) {
    rivals.push({
      name: RIVAL_NAMES[i],
      color: RIVAL_COLORS[i],
      z: (i + 1) * SEG_LEN * 9 + rngRange(rng, 0, SEG_LEN * 4),
      x: rngRange(rng, -0.62, 0.62),
      speedFactor: rngRange(rng, 0.8, 0.925),
      wobblePhase: rngRange(rng, 0, Math.PI * 2),
      wobbleSpeed: rngRange(rng, 0.25, 0.5),
    });
  }
  return {
    track,
    rivals,
    player: { z: 0, x: 0, speed: 0 },
    timeMs: 0,
    lap: 1,
    lapStartMs: 0,
    lastLapMs: null,
    bestLapMs: null,
    lapTimes: [],
    finished: false,
    finishMs: null,
    offroad: false,
    bumpFlash: 0,
    message: null,
    messageUntilMs: 0,
  };
}

export function playerSegment(race) {
  return findSegment(race.track, race.player.z);
}

export function racePosition(race) {
  let pos = 1;
  for (const r of race.rivals) if (r.z > race.player.z) pos++;
  return pos;
}

function updateRivals(race, dt) {
  const { track } = race;
  for (const r of race.rivals) {
    const seg = findSegment(track, r.z);
    const curveSlow = 1 - Math.min(0.22, Math.abs(seg.curve) * 0.045);
    const target = MAX_SPEED * r.speedFactor * curveSlow;
    r.z += target * dt;
    r.x += Math.sin(race.timeMs / 1000 * r.wobbleSpeed + r.wobblePhase) * 0.11 * dt;
    // Rivals politely avoid each other and the player.
    for (const other of race.rivals) {
      if (other === r) continue;
      const dz = other.z - r.z;
      if (dz > 0 && dz < SEG_LEN * 1.6 && Math.abs(other.x - r.x) < 0.42) {
        r.x += (r.x < other.x ? -1 : 1) * 0.5 * dt;
      }
    }
    const dzp = race.player.z - r.z;
    if (dzp > 0 && dzp < SEG_LEN * 1.6 && Math.abs(race.player.x - r.x) < 0.42) {
      r.x += (r.x < race.player.x ? -1 : 1) * 0.45 * dt;
    }
    r.x = Math.max(-0.86, Math.min(0.86, r.x));
    r.speed = target;
  }
}

// Advance the race one fixed step. Returns events for sound/messages:
// { lap: true } when a lap completes, { finished: true }, { bump: true }.
export function stepRace(race, dt, input) {
  const events = {};
  const p = race.player;
  const seg = playerSegment(race);
  const speedPercent = p.speed / MAX_SPEED;
  const dx = dt * 2.1 * speedPercent;

  race.timeMs += dt * 1000;
  updateRivals(race, dt);

  if (input.left) p.x -= dx;
  if (input.right) p.x += dx;
  p.x -= dx * speedPercent * seg.curve * CENTRIFUGAL;

  if (input.up) p.speed += ACCEL * dt;
  else if (input.down || input.brake) p.speed += BRAKE_DECEL * dt;
  else p.speed += DECEL * dt;

  race.offroad = p.x < -1 || p.x > 1;
  if (race.offroad && p.speed > OFFROAD_LIMIT) p.speed += OFFROAD_DECEL * dt;

  // Collisions with rivals in the player's segment neighbourhood.
  const baseIdx = seg.index;
  for (const r of race.rivals) {
    const rIdx = Math.floor(r.z / SEG_LEN) % race.track.length;
    let dIdx = rIdx - baseIdx;
    if (dIdx < -race.track.length / 2) dIdx += race.track.length;
    if (dIdx < 0 || dIdx > 1) continue;
    const dz = (r.z % race.track.totalLength) - (p.z % race.track.totalLength);
    const ahead = (dz + race.track.totalLength) % race.track.totalLength;
    if (ahead < SEG_LEN * 0.92 && Math.abs(r.x - p.x) < 0.52 && p.speed > (r.speed ?? 0)) {
      p.speed = Math.max((r.speed ?? 0) * 0.94, MAX_SPEED * 0.18);
      p.x += (p.x < r.x ? -1 : 1) * 0.06;
      race.bumpFlash = 160;
      events.bump = true;
    }
  }

  p.speed = Math.max(0, Math.min(MAX_SPEED, p.speed));
  p.x = Math.max(-2.4, Math.min(2.4, p.x));
  const prevZ = p.z;
  p.z += p.speed * dt;
  if (race.bumpFlash > 0) race.bumpFlash -= dt * 1000;

  // Lap bookkeeping on the unbounded z.
  const lapNow = Math.floor(p.z / race.track.totalLength) + 1;
  if (lapNow !== race.lap && prevZ < p.z) {
    const lapMs = race.timeMs - race.lapStartMs;
    race.lapTimes.push(lapMs);
    race.lastLapMs = lapMs;
    if (race.bestLapMs === null || lapMs < race.bestLapMs) race.bestLapMs = lapMs;
    race.lapStartMs = race.timeMs;
    race.lap = lapNow;
    events.lap = true;
    if (race.lap > TOTAL_LAPS && !race.finished) {
      race.finished = true;
      race.finishMs = race.timeMs;
      race.finalPosition = racePosition(race);
      events.finished = true;
    } else if (!race.finished) {
      race.message = race.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${race.lap}`;
      race.messageUntilMs = race.timeMs + 1900;
    }
  }
  return events;
}

// A simple deterministic autopilot, used by ?auto playthroughs and the title
// screen's attract view. Steers for the road ahead and around rivals.
export function autopilotInput(race) {
  const p = race.player;
  const seg = playerSegment(race);
  const ahead = findSegment(race.track, p.z + SEG_LEN * 6);
  let targetX = -(seg.curve + ahead.curve) * 0.16;
  let brake = false;
  for (const r of race.rivals) {
    const dz = (r.z - p.z + race.track.totalLength * 4) % race.track.totalLength;
    if (dz > 0 && dz < SEG_LEN * 4.2 && Math.abs(r.x - p.x) < 0.55) {
      targetX = r.x + (p.x <= r.x ? -0.78 : 0.78);
      if (dz < SEG_LEN * 1.4 && p.speed > (r.speed ?? MAX_SPEED)) brake = true;
    }
  }
  targetX = Math.max(-0.82, Math.min(0.82, targetX));
  return {
    left: p.x > targetX + 0.03,
    right: p.x < targetX - 0.03,
    up: !brake,
    down: brake,
    brake: false,
  };
}

export function formatMs(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`;
}
