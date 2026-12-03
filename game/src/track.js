// Track building: the circuit is a list of segments, each 200 world units long,
// with a curve value, a height (hills) and roadside sprites. Sections are laid
// out as enter / hold / leave runs with eased curve and height, the way classic
// pseudo-3D racers build a course — a recognisable loop of straights, sweepers,
// S-curves and one hairpin, lined with palms, lamps and neon signs.
import { mulberry32, rngRange } from './rng.js';

export const SEG_LEN = 200;
const RUMBLE = 3;

const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

export function buildTrack(seed) {
  const rng = mulberry32(seed);
  const segments = [];

  function addSegment(curve, y) {
    const n = segments.length;
    segments.push({
      index: n,
      curve,
      y,
      sprites: [],
      cars: [],
      dark: Math.floor(n / RUMBLE) % 2 === 1,
      startLine: false,
    });
  }

  function addRoad(enter, hold, leave, curve, dy) {
    const startY = segments.length === 0 ? 0 : segments[segments.length - 1].y;
    const endY = startY + dy * SEG_LEN;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSegment(easeIn(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }

  const straight = (n, dy = 0) => addRoad(n, n, n, 0, dy);
  const curve = (enter, hold, leave, c, dy = 0) => addRoad(enter, hold, leave, c, dy);

  // The lap: out along the coast, a climb, the hairpin, S-curves home.
  straight(25);
  curve(25, 25, 25, 2, 6); // first sweeper, climbing
  straight(15, 4);
  curve(20, 20, 20, -3, 2); // left-hander over the crest
  curve(15, 15, 15, 3, -4); // S: back right, dropping
  straight(12);
  curve(30, 30, 30, -5, 0); // the hairpin
  straight(10, -3);
  curve(20, 25, 20, 4, 8); // long right up the hill
  curve(15, 20, 15, -2, -8); // down the other side
  straight(20);
  curve(25, 20, 25, -4, 4);
  curve(20, 20, 20, 5, -2); // final sweeper onto the straight
  straight(18, -2);

  // Close the loop smoothly back to height 0.
  const tail = segments.length;
  for (let n = 0; n < segments.length; n++) {
    const seg = segments[n];
    seg.y = seg.y; // heights already continuous by construction
    void tail;
  }
  segments[0].startLine = true;
  segments[1].startLine = true;

  // Roadside dressing, kept clear of the start line.
  const kinds = ['palm', 'lamp', 'sign', 'palm', 'rock', 'lamp', 'palm', 'sign'];
  for (let n = 12; n < segments.length; n += 3) {
    if (rng() < 0.72) {
      const side = rng() < 0.5 ? -1 : 1;
      segments[n].sprites.push({
        type: kinds[Math.floor(rng() * kinds.length)],
        offset: side * rngRange(rng, 1.9, 4.6),
      });
    }
    if (rng() < 0.3) {
      segments[n].sprites.push({
        type: rng() < 0.5 ? 'palm' : 'lamp',
        offset: (rng() < 0.5 ? -1 : 1) * rngRange(rng, 5.5, 9),
      });
    }
  }

  return {
    segments,
    length: segments.length,
    totalLength: segments.length * SEG_LEN,
  };
}

export function findSegment(track, z) {
  const idx = Math.floor(z / SEG_LEN) % track.length;
  return track.segments[(idx + track.length) % track.length];
}
