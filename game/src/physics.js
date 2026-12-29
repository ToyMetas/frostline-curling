// Stone physics: friction, curl, sweeping and granite-on-granite collisions.
// A stone is a plain object {x, y, vx, vy, spin, angle, team, removed}.
// spin is -1 or +1 and decides which way the stone curls as it slows.

import { ICE, SHEET, STONE_RADIUS } from './config.js';

export function makeStone(id, team, x, y) {
  return {
    id,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 1,
    angle: Math.random() * Math.PI * 2,
    removed: false,
    delivered: false,
    touchedStone: false,
    order: 0,
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyStoneMoving(stones) {
  return stones.some((s) => !s.removed && stoneSpeed(s) > ICE.stopSpeed);
}

// One physics step. `sweep` is {active, x, y}: hard brushing just ahead of a
// moving stone melts a film of water under it, so it drags less and curls
// less. `polish` is a list of brushed lanes {x1,y1,x2,y2} left on the ice.
export function stepStones(stones, dt, sweep, polish, onCollision) {
  const subSteps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / subSteps;
  for (let i = 0; i < subSteps; i++) {
    for (const stone of stones) {
      if (stone.removed) continue;
      const speed = stoneSpeed(stone);
      if (speed <= 0) continue;

      const swept = sweep.active && isBrushOnStone(sweep, stone);
      let friction = ICE.friction;
      if (swept) friction *= ICE.sweptFrictionFactor;
      else if (onPolishedLane(stone, polish)) friction *= ICE.polishedFrictionFactor;

      // Curl: the turning stone grips and bends sideways, harder as it slows.
      const curlFactor = swept ? ICE.sweptCurlFactor : 1;
      const lateral = (stone.spin * ICE.curlStrength * curlFactor) / (speed + 72);
      const ux = stone.vx / speed;
      const uy = stone.vy / speed;
      stone.vx += -uy * lateral * h;
      stone.vy += ux * lateral * h;

      const newSpeed = Math.max(0, speed - friction * h);
      if (newSpeed <= ICE.stopSpeed && speed <= ICE.stopSpeed + friction * h) {
        stone.vx = 0;
        stone.vy = 0;
      } else {
        const scale = newSpeed / speed;
        stone.vx *= scale;
        stone.vy *= scale;
      }

      stone.x += stone.vx * h;
      stone.y += stone.vy * h;
      stone.angle += stone.spin * h * (0.6 + speed / 260);
    }
    resolveCollisions(stones, onCollision);
  }
}

export function isBrushOnStone(sweep, stone) {
  // Brushing counts when the brush head is just in front of the stone,
  // within a broom's reach of its line of travel.
  const dx = sweep.x - stone.x;
  const dy = sweep.y - stone.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 92) return false;
  const speed = stoneSpeed(stone);
  if (speed < 8) return false;
  const ahead = (dx * stone.vx + dy * stone.vy) / speed;
  return ahead > -STONE_RADIUS && ahead < 92;
}

function onPolishedLane(stone, polish) {
  for (const lane of polish) {
    if (distanceToSegment(stone.x, stone.y, lane) < 26) return true;
  }
  return false;
}

export function distanceToSegment(px, py, seg) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - seg.x1) * dx + (py - seg.y1) * dy) / len2));
  return Math.hypot(px - (seg.x1 + t * dx), py - (seg.y1 + t * dy));
}

// Equal-mass elastic collisions with a little energy lost to the clack.
// The struck stone takes the component along the line of centres, which is
// what makes thin takeouts and runbacks behave the way curlers expect.
export function resolveCollisions(stones, onCollision) {
  const minDist = STONE_RADIUS * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.removed) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.removed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      const relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relNormal >= 0) continue;
      const impulse = (-(1 + ICE.restitution) * relNormal) / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      // A struck stone picks up a whisper of the striker's rotation.
      b.spin = a.spin;
      a.touchedStone = true;
      b.touchedStone = true;
      if (onCollision) onCollision(a, b, Math.abs(relNormal));
    }
  }
}

// Simulate a delivery with no other stones: the dotted line the player aims
// with, and the same maths the AI uses to pick a weight. Returns the path
// points and where the stone would come to rest.
export function predictPath(startX, startY, angle, speed, spin) {
  const ghost = makeStone(-1, 'ember', startX, startY);
  ghost.vx = Math.cos(angle) * speed;
  ghost.vy = Math.sin(angle) * speed;
  ghost.spin = spin;
  const points = [{ x: startX, y: startY }];
  const noSweep = { active: false, x: 0, y: 0 };
  let guard = 0;
  while (stoneSpeed(ghost) > ICE.stopSpeed && guard < 2400) {
    stepStones([ghost], 1 / 120, noSweep, [], null);
    guard++;
    if (guard % 6 === 0) points.push({ x: ghost.x, y: ghost.y });
    if (ghost.x > SHEET.right + 40 || ghost.y < SHEET.top - 40 || ghost.y > SHEET.bottom + 40) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return { points, restX: ghost.x, restY: ghost.y };
}
