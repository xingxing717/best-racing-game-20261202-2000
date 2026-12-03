// Rendering: a pseudo-3D road projected segment by segment, vector-drawn
// roadside sprites and cars, a sunset coastal backdrop, and all HUD/overlay
// drawing. Everything is canvas shapes — no image assets, no network.
import { findSegment, SEG_LEN } from './track.js';
import { MAX_SPEED, ROAD_WIDTH, TOTAL_LAPS, formatMs, racePosition } from './race.js';

const CAMERA_HEIGHT = 1080;
const CAMERA_DEPTH = 0.84;
const DRAW = 170;
const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function project(worldY, worldZ, cameraX, cameraY, cameraZ, w, h) {
  const cz = worldZ - cameraZ;
  const scale = CAMERA_DEPTH / Math.max(cz, 1);
  return {
    scale,
    x: Math.round(w / 2 + (scale * -cameraX * w) / 2),
    y: Math.round(h / 2 - (scale * (worldY - cameraY) * h) / 2),
    w: Math.round((scale * ROAD_WIDTH * w) / 2),
  };
}

function drawBackground(ctx, w, h, horizonY, shift) {
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  sky.addColorStop(0, '#1d1440');
  sky.addColorStop(0.55, '#7b2d8b');
  sky.addColorStop(1, '#ff7e47');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 1);

  // Sun, low over the sea.
  const sunX = w * 0.72 - shift * 30;
  const sunY = horizonY - h * 0.16;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.3);
  glow.addColorStop(0, 'rgba(255,210,63,0.85)');
  glow.addColorStop(1, 'rgba(255,210,63,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, horizonY + 1);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(sunX, sunY, h * 0.055, 0, Math.PI * 2);
  ctx.fill();

  // Distant headland silhouette, drifting gently with the road.
  ctx.fillStyle = '#3a1c5e';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  const off = (shift * 60) % 160;
  for (let x = -160; x <= w + 160; x += 160) {
    ctx.lineTo(x - off, horizonY - 26 - 18 * Math.sin((x - off) * 0.011));
    ctx.lineTo(x + 80 - off, horizonY - 8 - 10 * Math.cos((x - off) * 0.017));
  }
  ctx.lineTo(w, horizonY);
  ctx.closePath();
  ctx.fill();

  // City lights strip at the waterline.
  ctx.fillStyle = '#241040';
  ctx.fillRect(0, horizonY - 3, w, 4);
  ctx.fillStyle = 'rgba(255,210,120,0.9)';
  const lightOff = (shift * 120) % 46;
  for (let x = -lightOff; x < w; x += 46) ctx.fillRect(x, horizonY - 2, 3, 2);
}

function drawSpriteShape(ctx, type, x, y, size, dark) {
  // (x, y) is the ground point; size is the on-screen height in pixels.
  ctx.save();
  ctx.translate(x, y);
  const s = size;
  if (type === 'palm') {
    ctx.strokeStyle = dark ? '#5a4632' : '#6e5638';
    ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(s * 0.12, -s * 0.55, s * 0.3, -s * 0.86);
    ctx.stroke();
    ctx.strokeStyle = dark ? '#1f7a4d' : '#27a35f';
    ctx.lineWidth = Math.max(2, s * 0.06);
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (0.08 + i * 0.17);
      ctx.beginPath();
      ctx.moveTo(s * 0.3, -s * 0.86);
      ctx.quadraticCurveTo(
        s * 0.3 + Math.cos(a) * s * 0.34, -s * 0.86 - Math.sin(a) * s * 0.3 + s * 0.1,
        s * 0.3 + Math.cos(a) * s * 0.55, -s * 0.86 - Math.sin(a) * s * 0.34 + s * 0.26,
      );
      ctx.stroke();
    }
  } else if (type === 'lamp') {
    ctx.strokeStyle = '#2c2c38';
    ctx.lineWidth = Math.max(2, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -s);
    ctx.lineTo(s * 0.22, -s);
    ctx.stroke();
    const glow = ctx.createRadialGradient(s * 0.26, -s, 1, s * 0.26, -s, s * 0.3);
    glow.addColorStop(0, 'rgba(120,240,255,0.95)');
    glow.addColorStop(1, 'rgba(120,240,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(s * 0.26 - s * 0.3, -s - s * 0.3, s * 0.6, s * 0.6);
    ctx.fillStyle = '#bffbff';
    ctx.beginPath();
    ctx.arc(s * 0.26, -s, Math.max(2, s * 0.05), 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'sign') {
    ctx.fillStyle = '#2c2c38';
    ctx.fillRect(-s * 0.03, -s * 0.8, s * 0.06, s * 0.8);
    ctx.fillStyle = dark ? '#c2185b' : '#ff2e88';
    ctx.fillRect(-s * 0.42, -s * 1.06, s * 0.84, s * 0.3);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(6, s * 0.2)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('COAST', 0, -s * 0.83);
  } else { // rock
    ctx.fillStyle = dark ? '#7a6a58' : '#8d7c68';
    ctx.beginPath();
    ctx.moveTo(-s * 0.4, 0);
    ctx.lineTo(-s * 0.18, -s * 0.32);
    ctx.lineTo(s * 0.12, -s * 0.44);
    ctx.lineTo(s * 0.4, -s * 0.1);
    ctx.lineTo(s * 0.42, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCar(ctx, cx, baseY, width, color, opts = {}) {
  const w = width;
  const h = width * 0.42;
  const x = cx - w / 2;
  const y = baseY - h;
  ctx.save();
  if (opts.tilt) {
    ctx.translate(cx, baseY);
    ctx.rotate(opts.tilt);
    ctx.translate(-cx, -baseY);
  }
  // Shadow.
  ctx.fillStyle = 'rgba(10,6,24,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY - h * 0.02, w * 0.52, h * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#12121a';
  ctx.fillRect(x + w * 0.03, y + h * 0.62, w * 0.13, h * 0.36);
  ctx.fillRect(x + w * 0.84, y + h * 0.62, w * 0.13, h * 0.36);
  // Body.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.05, y + h * 0.98);
  ctx.lineTo(x + w * 0.08, y + h * 0.52);
  ctx.lineTo(x + w * 0.2, y + h * 0.34);
  ctx.lineTo(x + w * 0.8, y + h * 0.34);
  ctx.lineTo(x + w * 0.92, y + h * 0.52);
  ctx.lineTo(x + w * 0.95, y + h * 0.98);
  ctx.closePath();
  ctx.fill();
  // Canopy / rear window.
  ctx.fillStyle = '#141824';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.26, y + h * 0.36);
  ctx.lineTo(x + w * 0.33, y + h * 0.08);
  ctx.lineTo(x + w * 0.67, y + h * 0.08);
  ctx.lineTo(x + w * 0.74, y + h * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(140,220,255,0.5)';
  ctx.fillRect(x + w * 0.36, y + h * 0.13, w * 0.28, h * 0.06);
  // Spoiler.
  ctx.fillStyle = '#191922';
  ctx.fillRect(x + w * 0.1, y + h * 0.2, w * 0.8, h * 0.07);
  ctx.fillRect(x + w * 0.16, y + h * 0.27, w * 0.05, h * 0.12);
  ctx.fillRect(x + w * 0.79, y + h * 0.27, w * 0.05, h * 0.12);
  // Taillight strip.
  ctx.fillStyle = opts.brake ? '#ff5040' : '#c81e3a';
  ctx.fillRect(x + w * 0.14, y + h * 0.62, w * 0.72, h * 0.09);
  if (opts.brake) {
    ctx.fillStyle = 'rgba(255,60,40,0.35)';
    ctx.fillRect(x + w * 0.1, y + h * 0.56, w * 0.8, h * 0.2);
  }
  // Exhausts and plate.
  ctx.fillStyle = '#0c0c12';
  ctx.fillRect(x + w * 0.2, y + h * 0.88, w * 0.09, h * 0.08);
  ctx.fillRect(x + w * 0.71, y + h * 0.88, w * 0.09, h * 0.08);
  ctx.fillStyle = '#e8e8f2';
  ctx.fillRect(x + w * 0.42, y + h * 0.78, w * 0.16, h * 0.12);
  ctx.restore();
}

export function renderRace(ctx, race, w, h, view) {
  const { track } = race;
  // The simulation keeps an unbounded z (for lap counting); projection works
  // on the within-lap position.
  const position = race.player.z % track.totalLength;
  const baseSeg = findSegment(track, position);
  const basePct = (position % SEG_LEN) / SEG_LEN;
  const playerSeg = findSegment(track, position + PLAYER_Z);
  const playerPct = ((position + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = playerSeg.y + (findSegment(track, position + PLAYER_Z + SEG_LEN).y - playerSeg.y) * playerPct;
  const cameraY = CAMERA_HEIGHT + playerY;
  const cameraXBase = race.player.x * ROAD_WIDTH;

  // Forward projection pass.
  const proj = [];
  let xAcc = 0;
  let dxAcc = -(baseSeg.curve * basePct);
  let maxY = h;
  for (let n = 0; n < DRAW; n++) {
    const seg = track.segments[(baseSeg.index + n) % track.length];
    const looped = seg.index < baseSeg.index;
    const camZ = position - (looped ? track.totalLength : 0);
    const next = track.segments[(seg.index + 1) % track.length];
    const p1 = project(seg.y, seg.index * SEG_LEN, cameraXBase - xAcc, cameraY, camZ, w, h);
    const p2 = project(next.y, (seg.index + 1) * SEG_LEN, cameraXBase - xAcc - dxAcc, cameraY, camZ, w, h);
    xAcc += dxAcc;
    dxAcc += seg.curve;
    proj.push({ seg, p1, p2, clip: maxY, fog: Math.exp(-Math.pow(n / DRAW, 2) * 4.2) });
    if (p2.y < maxY) maxY = p2.y;
  }

  const horizonY = proj.length ? Math.min(...proj.slice(0, 40).map((p) => p.p1.y)) : h / 2;
  drawBackground(ctx, w, h, Math.max(60, horizonY), race.player.x + race.player.z / 40000);
  ctx.fillStyle = '#caa06a';
  ctx.fillRect(0, Math.max(60, horizonY), w, h);

  // Rivals grouped by the projection slot they fall in.
  const carsAt = new Map();
  for (const r of race.rivals) {
    const rIdx = Math.floor(r.z / SEG_LEN) % track.length;
    let n = (rIdx - baseSeg.index + track.length) % track.length;
    if (n < DRAW - 1) {
      if (!carsAt.has(n)) carsAt.set(n, []);
      carsAt.get(n).push({ rival: r, pct: (r.z % SEG_LEN) / SEG_LEN });
    }
  }

  // Far-to-near draw pass.
  for (let n = DRAW - 1; n >= 0; n--) {
    const { seg, p1, p2, clip } = proj[n];
    if (p1.y >= p2.y || p2.y >= clip) {
      // Still draw sprites/cars for visible slivers below.
      if (p2.y >= clip && n > 30) continue;
    }
    const ground = seg.dark ? '#c79a5e' : '#d3a668';
    ctx.fillStyle = ground;
    ctx.fillRect(0, p2.y, w, p1.y - p2.y + 1);

    const rumbleW1 = p1.w / 5.2;
    const rumbleW2 = p2.w / 5.2;
    const rumble = seg.dark ? '#f5f0e6' : '#ff2e88';
    polygon(ctx, p1.x - p1.w - rumbleW1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - rumbleW2, p2.y, rumble);
    polygon(ctx, p1.x + p1.w + rumbleW1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + rumbleW2, p2.y, rumble);
    if (seg.startLine) {
      // Chequered start/finish band.
      const cols = 8;
      for (let c = 0; c < cols; c++) {
        const xa1 = p1.x - p1.w + (2 * p1.w * c) / cols;
        const xa2 = p1.x - p1.w + (2 * p1.w * (c + 1)) / cols;
        const xb1 = p2.x - p2.w + (2 * p2.w * c) / cols;
        const xb2 = p2.x - p2.w + (2 * p2.w * (c + 1)) / cols;
        polygon(ctx, xa1, p1.y, xa2, p1.y, xb2, p2.y, xb1, p2.y, c % 2 === 0 ? '#f2f2f2' : '#15151d');
      }
    } else {
      polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, seg.dark ? '#5d5d6a' : '#686874');
      if (!seg.dark) {
        const laneW1 = Math.max(1, p1.w * 0.012);
        const laneW2 = Math.max(1, p2.w * 0.012);
        for (const laneX of [-1 / 3, 1 / 3]) {
          polygon(
            ctx,
            p1.x + p1.w * laneX - laneW1, p1.y, p1.x + p1.w * laneX + laneW1, p1.y,
            p2.x + p2.w * laneX + laneW2, p2.y, p2.x + p2.w * laneX - laneW2, p2.y,
            'rgba(232,232,242,0.75)',
          );
        }
      }
    }

    // Roadside sprites.
    for (const spr of seg.sprites) {
      const sx = p1.x + (p1.scale * spr.offset * ROAD_WIDTH * w) / 2;
      const size = p1.scale * 5600 * (h / 800);
      if (size > 4 && p1.y <= clip + size) drawSpriteShape(ctx, spr.type, sx, p1.y, size, seg.dark);
    }

    // Rival cars in this slot.
    const cars = carsAt.get(n);
    if (cars) {
      for (const { rival, pct } of cars) {
        const cx = p1.x + (p2.x - p1.x) * pct + ((p1.w + (p2.w - p1.w) * pct) * rival.x);
        const cy = p1.y + (p2.y - p1.y) * pct;
        const cw = (p1.w + (p2.w - p1.w) * pct) * 0.62;
        if (cw > 6 && cy <= clip + cw * 0.4) drawCar(ctx, cx, cy, cw, rival.color, {});
      }
    }
  }

  // Fog wash toward the horizon.
  const fogGrad = ctx.createLinearGradient(0, horizonY, 0, h * 0.62);
  fogGrad.addColorStop(0, 'rgba(255,126,71,0.20)');
  fogGrad.addColorStop(1, 'rgba(255,126,71,0)');
  ctx.fillStyle = fogGrad;
  ctx.fillRect(0, horizonY, w, h * 0.62 - horizonY);

  // Player car.
  const steerVis = (view.input && view.input.left ? -1 : 0) + (view.input && view.input.right ? 1 : 0);
  const shake = race.offroad && race.player.speed > 10 ? Math.sin(race.timeMs * 0.09) * 3 : 0;
  const carW = w * 0.34;
  drawCar(ctx, w / 2 + shake, h * 0.985 + Math.abs(shake) * 0.4, carW, '#ff3838', {
    tilt: steerVis * 0.018,
    brake: !!(view.input && (view.input.down || view.input.brake)),
  });
  if (race.bumpFlash > 0) {
    ctx.fillStyle = `rgba(255,40,40,${Math.min(0.28, race.bumpFlash / 500)})`;
    ctx.fillRect(0, 0, w, h);
  }
}

function panel(ctx, x, y, w, h, alpha = 0.55) {
  ctx.fillStyle = `rgba(10,6,28,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

export function drawHUD(ctx, race, w, h) {
  const pos = racePosition(race);
  const kmh = Math.round((race.player.speed / MAX_SPEED) * 318);
  ctx.textBaseline = 'alphabetic';

  panel(ctx, 18, 16, 268, 86);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(race.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 34, 54);
  ctx.fillStyle = '#e8e8f2';
  ctx.font = '14px "Courier New", monospace';
  ctx.fillText(`LAST ${formatMs(race.lastLapMs)}`, 34, 80);
  ctx.fillText(`BEST ${formatMs(race.bestLapMs)}`, 152, 80);

  panel(ctx, w - 196, 16, 178, 86);
  ctx.fillStyle = '#e8e8f2';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POSITION', w - 107, 40);
  ctx.fillStyle = pos === 1 ? '#7dff5d' : '#ffd23f';
  ctx.font = 'bold 38px Arial, sans-serif';
  ctx.fillText(`${pos} / ${race.rivals.length + 1}`, w - 107, 88);

  panel(ctx, w - 236, h - 108, 218, 92);
  ctx.fillStyle = '#e8e8f2';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('SPEED', w - 34, h - 82);
  ctx.fillStyle = '#3fd0ff';
  ctx.font = 'bold 52px "Courier New", monospace';
  ctx.fillText(`${kmh}`, w - 92, h - 30);
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillStyle = '#e8e8f2';
  ctx.fillText('km/h', w - 32, h - 30);

  panel(ctx, 18, h - 108, 300, 92);
  ctx.fillStyle = '#e8e8f2';
  ctx.font = '16px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`TIME ${formatMs(race.timeMs)}`, 34, h - 76);
  // Race progress: player + rivals along the whole 3 laps.
  const total = race.track.totalLength * TOTAL_LAPS;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(34, h - 58, 268, 8);
  for (const r of race.rivals) {
    const rx = 34 + 268 * Math.min(1, r.z / total);
    ctx.fillStyle = r.color;
    ctx.fillRect(rx - 2, h - 60, 4, 12);
  }
  const px = 34 + 268 * Math.min(1, race.player.z / total);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px - 2, h - 62, 4, 16);
  ctx.fillStyle = '#9a93b8';
  ctx.font = '12px Arial, sans-serif';
  ctx.fillText('START', 34, h - 28);
  ctx.textAlign = 'right';
  ctx.fillText('FINISH ×3 LAPS', 302, h - 28);

  if (race.message && race.timeMs < race.messageUntilMs) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 54px "Arial Black", Arial, sans-serif';
    ctx.strokeStyle = 'rgba(10,6,28,0.8)';
    ctx.lineWidth = 8;
    ctx.strokeText(race.message, w / 2, h * 0.3);
    ctx.fillText(race.message, w / 2, h * 0.3);
  }
}

export function drawTitle(ctx, w, h, bestMs) {
  ctx.fillStyle = 'rgba(13,7,32,0.45)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff2e88';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText('★  SUNSET GRAND PRIX  ★', w / 2, h * 0.24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px "Arial Black", Arial, sans-serif';
  ctx.strokeStyle = '#1d1440';
  ctx.lineWidth = 10;
  ctx.strokeText('NEON COAST GP', w / 2, h * 0.38);
  ctx.fillText('NEON COAST GP', w / 2, h * 0.38);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('3 laps · 8 cars · one chequered flag', w / 2, h * 0.46);

  panel(ctx, w / 2 - 250, h * 0.54, 500, 128, 0.66);
  ctx.fillStyle = '#e8e8f2';
  ctx.font = '19px Arial, sans-serif';
  ctx.fillText('↑ / W  accelerate      ↓ / S  brake', w / 2, h * 0.54 + 38);
  ctx.fillText('← → / A D  steer      SPACE  hard brake', w / 2, h * 0.54 + 68);
  ctx.fillText('P  pause      stay on the asphalt — the sand is slow', w / 2, h * 0.54 + 98);

  ctx.fillStyle = '#7dff5d';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText('PRESS ENTER OR TAP TO RACE', w / 2, h * 0.78);
  if (bestMs) {
    ctx.fillStyle = '#9a93b8';
    ctx.font = '17px "Courier New", monospace';
    ctx.fillText(`YOUR BEST RACE  ${formatMs(bestMs)}`, w / 2, h * 0.84);
  }
}

export function drawCountdown(ctx, w, h, count) {
  ctx.textAlign = 'center';
  ctx.fillStyle = count === 0 ? '#7dff5d' : '#ffd23f';
  ctx.font = 'bold 130px "Arial Black", Arial, sans-serif';
  ctx.strokeStyle = 'rgba(10,6,28,0.85)';
  ctx.lineWidth = 12;
  const label = count === 0 ? 'GO!' : `${count}`;
  ctx.strokeText(label, w / 2, h * 0.42);
  ctx.fillText(label, w / 2, h * 0.42);
}

export function drawFinish(ctx, race, w, h, bestMs) {
  ctx.fillStyle = 'rgba(13,7,32,0.55)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 300, h * 0.2, 600, 330, 0.78);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 46px "Arial Black", Arial, sans-serif';
  ctx.fillText('🏁 FINISH', w / 2, h * 0.2 + 70);
  const pos = race.finalPosition ?? racePosition(race);
  ctx.fillStyle = pos === 1 ? '#7dff5d' : '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(pos === 1 ? 'YOU WIN THE GRAND PRIX!' : `YOU FINISH ${pos}${['st', 'nd', 'rd'][pos - 1] ?? 'th'} OF ${race.rivals.length + 1}`, w / 2, h * 0.2 + 122);
  ctx.fillStyle = '#e8e8f2';
  ctx.font = '20px "Courier New", monospace';
  ctx.fillText(`TOTAL TIME   ${formatMs(race.finishMs)}`, w / 2, h * 0.2 + 168);
  ctx.fillText(`BEST LAP     ${formatMs(race.bestLapMs)}`, w / 2, h * 0.2 + 200);
  ctx.font = '16px "Courier New", monospace';
  ctx.fillStyle = '#9a93b8';
  race.lapTimes.forEach((t, i) => ctx.fillText(`LAP ${i + 1}  ${formatMs(t)}`, w / 2, h * 0.2 + 234 + i * 24));
  ctx.fillStyle = '#7dff5d';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('PRESS ENTER TO RACE AGAIN', w / 2, h * 0.2 + 234 + race.lapTimes.length * 24 + 28);
  if (bestMs && race.finishMs <= bestMs) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 17px Arial, sans-serif';
    ctx.fillText('★ NEW PERSONAL BEST ★', w / 2, h * 0.2 + 234 + race.lapTimes.length * 24 + 56);
  }
}

export function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(13,7,32,0.5)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px "Arial Black", Arial, sans-serif';
  ctx.fillText('PAUSED', w / 2, h * 0.48);
  ctx.fillStyle = '#9a93b8';
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText('P or Esc to resume', w / 2, h * 0.55);
}
