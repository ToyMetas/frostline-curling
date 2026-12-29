// FROSTLINE match controller: turns, delivery, sweeping, AI timing and HUD.
// Physics lives in physics.js, rules in rules.js, the Glacier skip in ai.js,
// and every pixel of the rink is drawn by render.js.

import {
  HOUSE,
  SHEET,
  SHOT_TYPES,
  STONES_PER_END,
  TEAMS,
  VIEW,
  otherTeam,
  powerToSpeed,
} from './config.js';
import { anyStoneMoving, makeStone, stepStones, stoneSpeed } from './physics.js';
import {
  countingStones,
  matchWinner,
  nextHammer,
  repairFreeGuardViolation,
  scoreEnd,
  settleStones,
  snapshotStones,
} from './rules.js';
import { chooseAiShot, describePosition, solveDelivery } from './ai.js';
import { SoundBank } from './audio.js';
import { drawScene } from './render.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();

const el = {
  scoreEmber: document.getElementById('score-ember'),
  scoreGlacier: document.getElementById('score-glacier'),
  pipsEmber: document.getElementById('pips-ember'),
  pipsGlacier: document.getElementById('pips-glacier'),
  hammerEmber: document.getElementById('hammer-ember'),
  hammerGlacier: document.getElementById('hammer-glacier'),
  cardEmber: document.getElementById('card-ember'),
  cardGlacier: document.getElementById('card-glacier'),
  endLabel: document.getElementById('end-label'),
  countingLabel: document.getElementById('counting-label'),
  endScores: document.getElementById('end-scores'),
  message: document.getElementById('message'),
  commentary: document.getElementById('commentary'),
  turnBtn: document.getElementById('turn-btn'),
  endsSelect: document.getElementById('ends-select'),
  difficultySelect: document.getElementById('difficulty-select'),
  soundBtn: document.getElementById('sound-btn'),
};

let nextStoneId = 1;

const state = {
  phase: 'menu',
  stones: [],
  end: 1,
  totalEnds: 4,
  scores: { ember: 0, glacier: 0 },
  endScores: [],
  hammer: 'ember',
  turn: 'glacier',
  thrown: { ember: 0, glacier: 0 },
  aimY: SHEET.centreY - 40,
  aimTargetX: HOUSE.x,
  spin: 1,
  power: 0,
  previewPower: 0.47,
  charging: false,
  chargeDirection: 1,
  shotType: 'draw',
  message: 'Welcome to the sheet.',
  commentary: 'Draw it in, guard it, take theirs out.',
  brush: { x: 700, y: SHEET.centreY, active: false, trail: [] },
  polish: [],
  particles: [],
  difficulty: 'club',
  zoomHouse: false,
  help: false,
  paused: false,
  frozen: false,
  shotMode: false,
  winner: null,
  lastEndResult: null,
  deliveredStoneId: null,
  snapshot: [],
  aiTimer: 0,
  aiCall: null,
  sweepSoundTimer: 0,
  lastClackAt: 0,
};

function decorativeStones() {
  const spots = [
    ['glacier', HOUSE.x + 4, HOUSE.y - 18],
    ['ember', HOUSE.x - 46, HOUSE.y + 36],
    ['glacier', HOUSE.x - 92, HOUSE.y - 56],
    ['ember', SHEET.farHogX + 54, HOUSE.y - 6],
    ['ember', HOUSE.x + 62, HOUSE.y + 48],
  ];
  return spots.map(([team, x, y]) => {
    const stone = makeStone(nextStoneId++, team, x, y);
    stone.delivered = true;
    return stone;
  });
}

function newMatch() {
  state.totalEnds = Number(el.endsSelect.value) || 4;
  state.difficulty = el.difficultySelect.value;
  state.scores = { ember: 0, glacier: 0 };
  state.endScores = [];
  state.end = 1;
  state.hammer = 'ember';
  state.winner = null;
  state.help = false;
  state.paused = false;
  startEnd('Ember won the toss and holds hammer. Glacier throws first.');
}

function startEnd(note) {
  state.stones = [];
  state.thrown = { ember: 0, glacier: 0 };
  state.polish = [];
  state.brush.trail = [];
  state.particles = [];
  state.lastEndResult = null;
  state.turn = otherTeam(state.hammer);
  state.message = note || `End ${state.end}. ${TEAMS[state.turn].name} to throw first.`;
  state.commentary = describePosition(state);
  beginTurn();
}

function beginTurn() {
  state.charging = false;
  state.power = 0;
  state.brush.active = false;
  if (state.turn === 'glacier') {
    state.phase = 'aiAim';
    state.aiTimer = 1.15;
    state.aiCall = chooseAiShot(state);
    state.aimY = state.aiCall.aimY;
    state.aimTargetX = HOUSE.x;
    state.spin = state.aiCall.spin;
    state.previewPower = state.aiCall.power;
    state.message = `Glacier skip ${state.aiCall.label}…`;
  } else {
    state.phase = 'aim';
    applyShotCall(state.shotType, false);
    state.message = `Your stone, Ember. ${countingLabelText()}`;
  }
  syncHud();
}

function countingLabelText() {
  const counting = countingStones(state.stones);
  if (!counting.team) return 'House is empty — draw one in.';
  if (counting.team === 'ember') return `You count ${counting.count}. Protect it or add another.`;
  return `Glacier counts ${counting.count}. Take it out or out-draw it.`;
}

function applyShotCall(shotId, announce = true) {
  const shot = SHOT_TYPES.find((s) => s.id === shotId) || SHOT_TYPES[0];
  state.shotType = shot.id;
  state.previewPower = shot.power;
  const opponentBest = state.stones
    .filter((s) => s.team === 'glacier' && !s.removed)
    .sort((a, b) => Math.hypot(a.x - HOUSE.x, a.y - HOUSE.y) - Math.hypot(b.x - HOUSE.x, b.y - HOUSE.y))[0];

  let targetX = HOUSE.x;
  let targetY = HOUSE.y;
  if (shot.id === 'guard') {
    targetX = SHEET.farHogX + 36;
    targetY = HOUSE.y;
  } else if (shot.id === 'takeout' && opponentBest) {
    targetX = opponentBest.x;
    targetY = opponentBest.y;
  } else if (shot.id === 'freeze' && opponentBest) {
    targetX = opponentBest.x - 31;
    targetY = opponentBest.y;
  }
  state.aimTargetX = targetX;
  state.aimY = solveDelivery(targetX, targetY, powerToSpeed(shot.power), state.spin);
  if (announce) {
    state.message = `${shot.name} called — ${shot.blurb}.`;
    sound.click();
  }
  syncHud();
}

function deliver(team, aimY, power, spin) {
  state.snapshot = snapshotStones(state.stones);
  const stone = makeStone(nextStoneId++, team, SHEET.hackX + 26, SHEET.centreY);
  const angle = Math.atan2(aimY - SHEET.centreY, HOUSE.x - SHEET.hackX);
  const speed = powerToSpeed(Math.max(0.04, Math.min(1, power)));
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.delivered = true;
  stone.order = state.thrown.ember + state.thrown.glacier + 1;
  state.stones.push(stone);
  state.thrown[team]++;
  state.deliveredStoneId = stone.id;
  state.phase = team === 'ember' ? 'sliding' : 'aiSliding';
  state.charging = false;
  state.brush.trail = [];
  state.message =
    team === 'ember'
      ? 'Stone away! Brush ahead of it to hold the line.'
      : `Glacier delivers — ${state.aiCall ? state.aiCall.label : 'stone away'}.`;
  sound.release();
  syncHud();
}

function finishShot() {
  sound.setSlide(0);
  const delivered = state.stones.find((s) => s.id === state.deliveredStoneId);
  const beforeRemoved = new Set(state.stones.filter((s) => s.removed).map((s) => s.id));
  const { hogged } = settleStones(state.stones, delivered);
  const deliveredCount = state.thrown.ember + state.thrown.glacier;
  const repaired = delivered
    ? repairFreeGuardViolation(state.stones, state.snapshot, delivered, deliveredCount)
    : false;

  const knockedOut = state.stones.filter(
    (s) => s.removed && !beforeRemoved.has(s.id) && delivered && s.team !== delivered.team,
  );

  if (repaired) {
    state.message = 'Free guard zone! The guard is restored and the stone is removed.';
    sound.blank();
  } else if (hogged) {
    state.message = 'Hogged — the stone never crossed the hog line, so it comes off.';
    sound.blank();
  } else if (knockedOut.length > 0) {
    state.message = `Takeout! ${knockedOut.length} ${TEAMS[knockedOut[0].team].name} stone${knockedOut.length > 1 ? 's' : ''} out of play.`;
    sound.clack(0.9);
  } else {
    const counting = countingStones(state.stones);
    state.message = counting.team
      ? `${TEAMS[counting.team].name} counting ${counting.count}.`
      : 'No stones counting yet.';
  }
  state.commentary = describePosition(state);
  state.brush.active = false;

  if (state.thrown.ember >= STONES_PER_END && state.thrown.glacier >= STONES_PER_END) {
    finishEnd();
    return;
  }
  state.turn = otherTeam(state.turn);
  beginTurn();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.lastEndResult = result;
  const cell = { ember: 0, glacier: 0 };
  if (result.team) {
    state.scores[result.team] += result.points;
    cell[result.team] = result.points;
    sound.score(result.points);
  } else {
    sound.blank();
  }
  state.endScores[state.end - 1] = cell;
  state.hammer = nextHammer(state.hammer, result.team);
  state.phase = 'endScore';
  state.message = result.team
    ? `End ${state.end}: ${TEAMS[result.team].name} scores ${result.points}.`
    : `End ${state.end}: blank. Hammer stays with ${TEAMS[state.hammer].name}.`;
  state.commentary = `Ember ${state.scores.ember} — ${state.scores.glacier} Glacier. Click for the next end.`;
  syncHud();
}

function advanceAfterEnd() {
  const verdict = matchWinner(state.scores, state.end, state.totalEnds);
  if (verdict === 'extra-end') {
    state.totalEnds++;
    state.end++;
    state.message = 'Tied! An extra end decides the match.';
    startEnd(state.message);
    return;
  }
  if (verdict) {
    state.winner = verdict;
    state.phase = 'gameOver';
    state.message = `${TEAMS[verdict].name} wins the match ${state.scores.ember}–${state.scores.glacier}.`;
    state.commentary = 'Press R or New match to play again.';
    sound.fanfare();
    syncHud();
    return;
  }
  state.end++;
  startEnd();
}

function spawnSpray(x, y, count, colour, spread = 130) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 25 + Math.random() * spread;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.72,
      r: 1.2 + Math.random() * 2.6,
      life: 0.45 + Math.random() * 0.55,
      colour,
    });
  }
}

function onCollision(a, b, impact) {
  if (impact < 14) return;
  const now = performance.now();
  if (now - state.lastClackAt > 70) {
    sound.clack(Math.min(1, impact / 320));
    state.lastClackAt = now;
  }
  spawnSpray((a.x + b.x) / 2, (a.y + b.y) / 2, Math.min(26, 6 + impact / 14), '#ffffff', 90 + impact * 0.35);
}

function updateBrushTrail(dt) {
  for (const point of state.brush.trail) point.life -= dt * 0.22;
  state.brush.trail = state.brush.trail.filter((p) => p.life > 0);
  if (!state.brush.active) return;
  const last = state.brush.trail[state.brush.trail.length - 1];
  if (!last || Math.hypot(state.brush.x - last.x, state.brush.y - last.y) > 13) {
    state.brush.trail.push({ x: state.brush.x, y: state.brush.y, life: 1 });
    if (state.brush.trail.length > 90) state.brush.trail.shift();
  }
  const lane = state.polish[state.polish.length - 1];
  if (!lane || Math.hypot(state.brush.x - lane.x2, state.brush.y - lane.y2) > 95) {
    state.polish.push({ x1: state.brush.x, y1: state.brush.y, x2: state.brush.x, y2: state.brush.y });
    if (state.polish.length > 26) state.polish.shift();
  } else {
    lane.x2 = state.brush.x;
    lane.y2 = state.brush.y;
  }
  state.sweepSoundTimer -= dt;
  if (state.sweepSoundTimer <= 0) {
    sound.sweep();
    state.sweepSoundTimer = 0.19;
  }
  const delivered = state.stones.find((s) => s.id === state.deliveredStoneId);
  if (delivered && Math.random() < 0.55) {
    spawnSpray(state.brush.x + 12, state.brush.y, 2, '#eaf7ff', 55);
  }
}

function update(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt * 1.15;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  if (state.phase === 'charge' && state.charging) {
    state.power += state.chargeDirection * dt * 0.62;
    if (state.power >= 1) {
      state.power = 1;
      state.chargeDirection = -1;
    } else if (state.power <= 0.04 && state.chargeDirection < 0) {
      state.power = 0.04;
      state.chargeDirection = 1;
    }
    const tick = Math.floor(state.power * 10);
    if (tick !== update.lastTick) {
      sound.chargeTick(state.power);
      update.lastTick = tick;
    }
  }

  if (state.phase === 'aiAim') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0 && state.aiCall) {
      deliver('glacier', state.aiCall.aimY, state.aiCall.power, state.aiCall.spin);
    }
  }

  if (state.phase === 'sliding' || state.phase === 'aiSliding') {
    const delivered = state.stones.find((s) => s.id === state.deliveredStoneId);
    if (state.phase === 'aiSliding' && delivered && !delivered.removed) {
      // Glacier's sweepers work when the stone looks light, rest when it is heavy.
      const speed = stoneSpeed(delivered);
      // Sweep only when the stone is tracking short of the house: projected
      // stopping point from current speed against plain-ice friction.
      const projectedRestX = delivered.x + (speed * speed) / (2 * 80);
      const sweepTargetX =
        state.aiCall && state.aiCall.kind === 'guard' ? SHEET.farHogX + 30 : HOUSE.x - 26;
      const wantsSweep =
        state.aiCall &&
        state.aiCall.kind !== 'takeout' &&
        delivered.x > SHEET.nearHogX &&
        projectedRestX < sweepTargetX;
      state.brush.x = delivered.x + 34;
      state.brush.y = delivered.y;
      state.brush.active = Boolean(wantsSweep);
    }
    stepStones(state.stones, dt, state.brush, state.polish, onCollision);
    updateBrushTrail(dt);
    if (delivered) sound.setSlide(stoneSpeed(delivered));
    if (!anyStoneMoving(state.stones)) finishShot();
  } else {
    updateBrushTrail(dt);
    sound.setSlide(0);
  }
}

function pipsHtml(thrown) {
  let html = '';
  for (let i = 0; i < STONES_PER_END; i++) {
    html += `<span class="pip${i < thrown ? ' spent' : ''}"></span>`;
  }
  return html;
}

function syncHud() {
  el.scoreEmber.textContent = state.scores.ember;
  el.scoreGlacier.textContent = state.scores.glacier;
  el.pipsEmber.innerHTML = pipsHtml(state.thrown.ember);
  el.pipsGlacier.innerHTML = pipsHtml(state.thrown.glacier);
  el.hammerEmber.classList.toggle('on', state.hammer === 'ember');
  el.hammerGlacier.classList.toggle('on', state.hammer === 'glacier');
  el.cardEmber.classList.toggle('active-turn', state.turn === 'ember' && state.phase !== 'menu');
  el.cardGlacier.classList.toggle('active-turn', state.turn === 'glacier' && state.phase !== 'menu');
  el.endLabel.textContent =
    state.end > state.totalEnds ? 'EXTRA END' : `END ${state.end} OF ${state.totalEnds}`;
  const counting = countingStones(state.stones);
  el.countingLabel.textContent = counting.team
    ? `${TEAMS[counting.team].name} counting ${counting.count}`
    : 'House empty';
  el.endScores.innerHTML = state.endScores
    .map((cell, i) => `<span class="end-cell">${i + 1} <b>${cell.ember}–${cell.glacier}</b></span>`)
    .join('');
  el.message.textContent = state.message;
  el.commentary.textContent = state.commentary;
  el.turnBtn.textContent = state.spin > 0 ? '↻ In-turn' : '↺ Out-turn';
  document.querySelectorAll('.shot-btn').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.shot === state.shotType);
  });
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const sx = ((event.clientX - rect.left) / rect.width) * VIEW.width;
  const sy = ((event.clientY - rect.top) / rect.height) * VIEW.height;
  if (!state.zoomHouse) return { x: sx, y: sy };
  return {
    x: HOUSE.x - 60 + (sx - VIEW.width / 2) / 1.55,
    y: HOUSE.y + (sy - VIEW.height / 2) / 1.55,
  };
}

let pointerDown = false;

canvas.addEventListener('pointermove', (event) => {
  const point = canvasPoint(event);
  state.brush.x = point.x;
  state.brush.y = point.y;
  if (state.phase === 'aim' || state.phase === 'charge') {
    state.aimY = Math.max(SHEET.top + 18, Math.min(SHEET.bottom - 18, point.y));
    state.aimTargetX = Math.max(SHEET.farHogX - 80, Math.min(SHEET.right - 30, point.x));
  }
  if (state.phase === 'sliding') state.brush.active = pointerDown;
});

canvas.addEventListener('pointerdown', (event) => {
  sound.resume();
  pointerDown = true;
  const point = canvasPoint(event);
  state.brush.x = point.x;
  state.brush.y = point.y;
  if (state.phase === 'menu') {
    newMatch();
    return;
  }
  if (state.phase === 'endScore') {
    advanceAfterEnd();
    return;
  }
  if (state.phase === 'gameOver') {
    newMatch();
    return;
  }
  if (state.phase === 'aim' && state.turn === 'ember') {
    state.phase = 'charge';
    state.charging = true;
    state.power = 0.04;
    state.chargeDirection = 1;
    state.message = 'Charging weight… release to deliver.';
    syncHud();
  } else if (state.phase === 'sliding') {
    state.brush.active = true;
  }
});

window.addEventListener('pointerup', () => {
  pointerDown = false;
  if (state.phase === 'charge' && state.charging) {
    deliver('ember', state.aimY, state.power, state.spin);
  }
  if (state.phase === 'sliding') state.brush.active = false;
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') event.preventDefault();
  sound.resume();
  if (key === 'h') {
    state.help = !state.help;
    return;
  }
  if (key === 'm') {
    toggleSound();
    return;
  }
  if (key === 'r') {
    newMatch();
    return;
  }
  if (key === 'p') {
    state.paused = !state.paused;
    state.message = state.paused ? 'Paused. Press P to resume.' : 'Back on the ice.';
    syncHud();
    return;
  }
  if (key === 'z') {
    state.zoomHouse = !state.zoomHouse;
    return;
  }
  if (state.phase === 'menu' && (key === 'enter' || key === ' ')) {
    newMatch();
    return;
  }
  if (state.phase === 'endScore' && (key === 'enter' || key === ' ')) {
    advanceAfterEnd();
    return;
  }
  if (key === 'q' || key === 'e') {
    state.spin = key === 'q' ? -1 : 1;
    if (state.phase === 'aim') applyShotCall(state.shotType, false);
    state.message = state.spin > 0 ? 'In-turn: curls toward the centre.' : 'Out-turn: curls the other way.';
    syncHud();
    return;
  }
  const shot = SHOT_TYPES.find((s) => s.key === key);
  if (shot && state.phase === 'aim') {
    applyShotCall(shot.id);
    return;
  }
  if (key === 'arrowup' || key === 'arrowdown') {
    event.preventDefault();
    state.aimY += key === 'arrowup' ? -4 : 4;
    state.aimY = Math.max(SHEET.top + 18, Math.min(SHEET.bottom - 18, state.aimY));
    return;
  }
  if (key === ' ') {
    if (state.phase === 'aim' && state.turn === 'ember' && !event.repeat) {
      state.phase = 'charge';
      state.charging = true;
      state.power = 0.04;
      state.chargeDirection = 1;
    } else if (state.phase === 'sliding') {
      state.brush.active = true;
    }
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key !== ' ') return;
  if (state.phase === 'charge' && state.charging) {
    deliver('ember', state.aimY, state.power, state.spin);
  }
  if (state.phase === 'sliding') state.brush.active = false;
});

function toggleSound() {
  sound.resume();
  const muted = sound.toggleMute();
  el.soundBtn.textContent = muted ? 'Sound off' : 'Sound on';
}

document.querySelectorAll('.shot-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.resume();
    if (state.phase === 'aim') applyShotCall(btn.dataset.shot);
  });
});
el.turnBtn.addEventListener('click', () => {
  state.spin = -state.spin;
  if (state.phase === 'aim') applyShotCall(state.shotType, false);
  syncHud();
});
document.getElementById('new-match-btn').addEventListener('click', () => {
  sound.resume();
  newMatch();
});
document.getElementById('help-btn').addEventListener('click', () => {
  state.help = !state.help;
});
el.soundBtn.addEventListener('click', toggleSound);
el.endsSelect.addEventListener('change', () => {
  state.totalEnds = Number(el.endsSelect.value) || 4;
  syncHud();
});
el.difficultySelect.addEventListener('change', () => {
  state.difficulty = el.difficultySelect.value;
  state.message = `Glacier skip set to ${state.difficulty}.`;
  syncHud();
});

// Boot: a menu over a dressed sheet, or a frozen screenshot scene.
const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) {
  setupShot(state, shotName);
} else {
  state.stones = decorativeStones();
  state.thrown = { ember: 3, glacier: 3 };
}
syncHud();

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (!state.paused && !state.frozen) update(dt);
  drawScene(ctx, state, state.frozen ? 2.4 : now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
