// Curling rules: what counts, what is removed, who scores, who holds hammer.
// Kept apart from the physics so the scoreboard logic can be read on its own.

import { HOUSE, SHEET, STONE_RADIUS, otherTeam } from './config.js';

export function distanceToTee(stone) {
  return Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);
}

export function isInHouse(stone) {
  return !stone.removed && distanceToTee(stone) - STONE_RADIUS <= HOUSE.outer;
}

// The free guard zone: between the far hog line and the house, not in it.
// Early in an end, guards there cannot be knocked out of play.
export function isInFreeGuardZone(stone) {
  return (
    !stone.removed &&
    stone.x > SHEET.farHogX &&
    stone.x < HOUSE.x - HOUSE.outer &&
    Math.abs(stone.y - SHEET.centreY) < (SHEET.bottom - SHEET.top) / 2 &&
    !isInHouse(stone)
  );
}

export function isOutOfPlay(stone) {
  if (stone.x - STONE_RADIUS > SHEET.backLineX) return true; // through the house
  if (stone.y - STONE_RADIUS < SHEET.top) return true; // over the side line
  if (stone.y + STONE_RADIUS > SHEET.bottom) return true;
  if (stone.x + STONE_RADIUS < SHEET.left) return true;
  return false;
}

// After every stone stops: clear anything out of play, and remove a delivered
// stone that never crossed the far hog line without touching another stone.
export function settleStones(stones, deliveredStone) {
  const removed = [];
  for (const stone of stones) {
    if (stone.removed) continue;
    if (isOutOfPlay(stone)) {
      stone.removed = true;
      stone.vx = 0;
      stone.vy = 0;
      removed.push(stone);
    }
  }
  if (
    deliveredStone &&
    !deliveredStone.removed &&
    !deliveredStone.touchedStone &&
    deliveredStone.x + STONE_RADIUS < SHEET.farHogX
  ) {
    deliveredStone.removed = true;
    removed.push(deliveredStone);
    return { removed, hogged: true };
  }
  return { removed, hogged: false };
}

// Which team is counting right now, and by how many. Only stones in the house
// count, and only those closer than the opponent's best.
export function countingStones(stones) {
  const inHouse = stones.filter(isInHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b));
  if (inHouse.length === 0) return { team: null, count: 0, stones: [] };
  const best = inHouse[0];
  const opponentBest = inHouse.find((s) => s.team !== best.team);
  const limit = opponentBest ? distanceToTee(opponentBest) : Infinity;
  const counting = inHouse.filter((s) => s.team === best.team && distanceToTee(s) < limit);
  return { team: best.team, count: counting.length, stones: counting };
}

export function scoreEnd(stones) {
  const result = countingStones(stones);
  return { team: result.team, points: result.count, stones: result.stones };
}

// The team that scores gives up the hammer; a blank end keeps it where it is,
// which is why blanking on purpose is a real tactic with last stone.
export function nextHammer(currentHammer, scoringTeam) {
  if (!scoringTeam) return currentHammer;
  return otherTeam(scoringTeam);
}

export function snapshotStones(stones) {
  return stones.map((s) => ({ id: s.id, x: s.x, y: s.y, removed: s.removed }));
}

// Free-guard-zone protection: if a guard was removed before the fifth stone
// of the end, the end is rewound to before the shot and the delivered stone
// is taken away. Returns true when a violation was repaired.
export function repairFreeGuardViolation(stones, snapshot, deliveredStone, stonesDeliveredThisEnd) {
  if (stonesDeliveredThisEnd >= 5) return false;
  const violated = snapshot.some((before) => {
    const now = stones.find((s) => s.id === before.id);
    if (!now || now.team === deliveredStone.team || before.removed) return false;
    const wasGuard = isInFreeGuardZone({ ...now, x: before.x, y: before.y, removed: false });
    return wasGuard && (now.removed || !isInFreeGuardZone(now));
  });
  if (!violated) return false;
  for (const before of snapshot) {
    const stone = stones.find((s) => s.id === before.id);
    if (stone) {
      stone.x = before.x;
      stone.y = before.y;
      stone.vx = 0;
      stone.vy = 0;
      stone.removed = before.removed;
    }
  }
  deliveredStone.removed = true;
  deliveredStone.vx = 0;
  deliveredStone.vy = 0;
  return true;
}

export function matchWinner(scores, endsPlayed, totalEnds) {
  if (endsPlayed < totalEnds) return null;
  if (scores.ember === scores.glacier) return 'extra-end';
  return scores.ember > scores.glacier ? 'ember' : 'glacier';
}
