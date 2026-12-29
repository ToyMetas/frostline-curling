// The Glacier skip: reads the house the way a curler does and calls a shot.
// Early stones build a guard or draw in; once the opponent counts, the call
// becomes a takeout, a freeze, or a draw behind cover — never a random throw.

import { DIFFICULTIES, HOUSE, SHEET, speedForDistance, speedToPower } from './config.js';
import { countingStones, distanceToTee, isInFreeGuardZone, isInHouse } from './rules.js';
import { predictPath } from './physics.js';

function gauss() {
  // Cheap bell curve from three uniforms, roughly -1..1.
  return (Math.random() + Math.random() + Math.random()) / 1.5 - 1;
}

// Work backwards from a target: try a delivery, see where the curl leaves it,
// and shift the aim line until the predicted rest point sits on the target.
export function solveDelivery(targetX, targetY, speed, spin) {
  let aimY = targetY;
  for (let i = 0; i < 5; i++) {
    const angle = Math.atan2(aimY - SHEET.centreY, HOUSE.x - SHEET.hackX);
    const predicted = predictPath(SHEET.hackX + 26, SHEET.centreY, angle, speed, spin);
    const error = targetY - predicted.restY;
    if (Math.abs(error) < 1.5) break;
    aimY += error;
  }
  return aimY;
}

function drawCall(targetX, targetY, spin, label) {
  const speed = speedForDistance(targetX - SHEET.hackX - 26);
  return { kind: 'draw', label, aimY: solveDelivery(targetX, targetY, speed, spin), power: speedToPower(speed), spin };
}

function takeoutCall(target, spin, label) {
  // Aim at the stone's centre with heavy weight; the curl is solved for the
  // contact point, so a well-called hit arrives square.
  const speed = speedForDistance(target.x - SHEET.hackX - 26, 1.62);
  return { kind: 'takeout', label, aimY: solveDelivery(target.x, target.y, speed, spin), power: speedToPower(speed), spin };
}

// Decide Glacier's next shot from the live position.
// state: {stones, thrown, hammer, end, totalEnds, scores, difficulty}
export function chooseAiShot(state) {
  const level = DIFFICULTIES[state.difficulty] || DIFFICULTIES.club;
  const mine = state.stones.filter((s) => s.team === 'glacier' && !s.removed);
  const theirs = state.stones.filter((s) => s.team === 'ember' && !s.removed);
  const counting = countingStones(state.stones);
  const stonesLeft = 8 - state.thrown.glacier;
  const lastStone = stonesLeft === 1;
  const spin = Math.random() < 0.5 ? 1 : -1;
  const jitter = (amount) => gauss() * amount;

  let call;
  const theirBest = theirs.filter(isInHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  const myBest = mine.filter(isInHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  const myGuard = mine.find(isInFreeGuardZone);
  const theirGuard = theirs.find(isInFreeGuardZone);

  if (counting.team === 'ember' && theirBest && (stonesLeft <= 3 || Math.random() < level.aggression)) {
    // They count: hit it, unless it is buried behind their own guard.
    const buried = theirGuard && Math.abs(theirGuard.y - theirBest.y) < 34 && theirGuard.x < theirBest.x;
    if (buried && !lastStone) {
      call = drawCall(HOUSE.x - 6, HOUSE.y + (theirBest.y > HOUSE.y ? -52 : 52), spin, 'draws around the guard');
    } else if (buried && lastStone) {
      call = drawCall(HOUSE.x + 4, HOUSE.y + jitter(10), spin, 'draws for the point');
    } else {
      call = takeoutCall(theirBest, spin, 'calls the takeout');
    }
  } else if (counting.team === 'glacier' && myBest && !myGuard && stonesLeft > 1) {
    // We count: put a guard in front of our stone and make them come to us.
    call = drawCall(SHEET.farHogX + 36, myBest.y + jitter(6), spin, 'guards the counting stone');
    call.kind = 'guard';
  } else if (state.thrown.glacier === 0 && state.hammer !== 'glacier') {
    // Without hammer, the classic opener is a centre guard.
    call = drawCall(SHEET.farHogX + 34, HOUSE.y + jitter(8), spin, 'opens with a centre guard');
    call.kind = 'guard';
  } else if (lastStone && counting.team === 'glacier') {
    // Last stone and already counting: add one more in the house.
    call = drawCall(HOUSE.x + 18, HOUSE.y + (myBest && myBest.y > HOUSE.y ? -44 : 44), spin, 'draws to add a point');
  } else if (theirBest && Math.random() < level.aggression * 0.7) {
    call = takeoutCall(theirBest, spin, 'clears the house');
  } else {
    // Default: draw to a scoring spot, favouring the side away from traffic.
    const side = theirs.length && theirs[0].y > HOUSE.y ? -1 : 1;
    call = drawCall(HOUSE.x + jitter(16), HOUSE.y + side * (18 + Math.random() * 26), spin, 'draws into the house');
  }

  // Human error: the line wanders a little and the weight is never perfect.
  call.aimY += jitter(level.aimError);
  call.power = Math.max(0.05, Math.min(1, call.power * (1 + jitter(level.weightError))));
  return call;
}

// A one-line read of the position for the commentary bar, in skip's language.
export function describePosition(state) {
  const counting = countingStones(state.stones);
  const hammerName = state.hammer === 'ember' ? 'Ember' : 'Glacier';
  if (!counting.team) return `House is empty. ${hammerName} holds the hammer — last stone this end.`;
  const name = counting.team === 'ember' ? 'Ember' : 'Glacier';
  const noun = counting.count === 1 ? 'stone' : 'stones';
  return `${name} counting ${counting.count} ${noun}. ${hammerName} has hammer.`;
}
