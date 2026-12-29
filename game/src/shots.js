// Screenshot scenes (?shot=cover|aim|takeout|score).
// Each one arranges a real mid-match position with the game's own stones,
// brush trail and scoreboard, then freezes it so the render can be captured.
// Nothing here is drawn by hand: it is the same scene the player sees.

import { HOUSE, SHEET } from './config.js';
import { makeStone } from './physics.js';

let nextId = 100;
function placed(team, x, y, angle = 0.6) {
  const stone = makeStone(nextId++, team, x, y);
  stone.delivered = true;
  stone.angle = angle;
  return stone;
}

function brushLane(state, fromX, fromY, toX, toY, steps = 26) {
  state.brush.trail = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    state.brush.trail.push({
      x: fromX + (toX - fromX) * t,
      y: fromY + (toY - fromY) * t + Math.sin(t * 9) * 5,
      life: 0.35 + t * 0.65,
    });
  }
  state.polish = [{ x1: fromX, y1: fromY, x2: toX, y2: toY }];
  state.brush.x = toX + 26;
  state.brush.y = toY;
  state.brush.active = true;
}

function spray(state, x, y, count, colour) {
  state.particles = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.13;
    const dist = 18 + ((i * 29) % 46);
    state.particles.push({
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist * 0.7,
      vx: Math.cos(angle) * 60,
      vy: Math.sin(angle) * 40,
      r: 1.6 + (i % 4),
      life: 0.55 + (i % 5) * 0.1,
      colour,
    });
  }
}

function baseMatch(state) {
  state.end = 3;
  state.totalEnds = 4;
  state.scores = { ember: 4, glacier: 3 };
  state.endScores = [
    { ember: 2, glacier: 0 },
    { ember: 0, glacier: 3 },
    { ember: 2, glacier: 0 },
  ];
  state.hammer = 'ember';
  state.help = false;
  state.zoomHouse = false;
  state.shotMode = true;
  state.frozen = true;
}

export function setupShot(state, name) {
  nextId = 100;
  baseMatch(state);

  if (name === 'aim') {
    state.phase = 'charge';
    state.turn = 'ember';
    state.thrown = { ember: 5, glacier: 6 };
    state.stones = [
      placed('glacier', HOUSE.x + 8, HOUSE.y - 14, 0.4),
      placed('ember', HOUSE.x - 44, HOUSE.y + 38, 1.2),
      placed('glacier', HOUSE.x - 96, HOUSE.y - 52, 2.1),
      placed('ember', SHEET.farHogX + 34, HOUSE.y - 6, 0.2),
      placed('glacier', HOUSE.x + 58, HOUSE.y + 44, 2.8),
    ];
    state.aimY = HOUSE.y - 58;
    state.aimTargetX = HOUSE.x - 30;
    state.spin = 1;
    state.charging = true;
    state.power = 0.48;
    state.previewPower = 0.48;
    state.shotType = 'draw';
    state.message = 'Draw around the guard — release at DRAW weight';
    state.commentary = 'Glacier counting 1. Ember has hammer. The dotted line is the curl.';
    state.brush.trail = [];
    state.polish = [];
    state.particles = [];
    return true;
  }

  if (name === 'takeout') {
    state.phase = 'sliding';
    state.turn = 'ember';
    state.thrown = { ember: 7, glacier: 7 };
    const flying = placed('glacier', HOUSE.x + 74, HOUSE.y - 58, 1.9);
    flying.vx = 210;
    flying.vy = -120;
    const striker = placed('ember', HOUSE.x + 22, HOUSE.y - 22, 0.8);
    striker.vx = 96;
    striker.vy = -30;
    state.stones = [
      flying,
      striker,
      placed('ember', HOUSE.x - 20, HOUSE.y + 30, 1.4),
      placed('glacier', HOUSE.x - 70, HOUSE.y + 64, 2.4),
      placed('ember', SHEET.farHogX + 36, HOUSE.y + 10, 0.3),
      placed('glacier', HOUSE.x + 44, HOUSE.y + 58, 2.9),
    ];
    state.deliveredStoneId = striker.id;
    brushLane(state, SHEET.hackX + 120, SHEET.centreY + 26, HOUSE.x - 120, HOUSE.y - 6, 30);
    state.brush.active = false;
    state.brush.x = HOUSE.x - 150;
    state.brush.y = HOUSE.y + 66;
    spray(state, HOUSE.x + 48, HOUSE.y - 42, 42, '#ffffff');
    state.message = 'TAKEOUT! Glacier stone is flying out of the house';
    state.commentary = 'Heavy weight, square contact — that is how you clear the house.';
    return true;
  }

  if (name === 'score') {
    state.phase = 'endScore';
    state.turn = 'glacier';
    state.thrown = { ember: 8, glacier: 8 };
    state.scores = { ember: 6, glacier: 3 };
    state.endScores = [
      { ember: 2, glacier: 0 },
      { ember: 0, glacier: 3 },
      { ember: 2, glacier: 0 },
      { ember: 2, glacier: 0 },
    ];
    state.end = 3;
    state.hammer = 'glacier';
    state.lastEndResult = { team: 'ember', points: 2 };
    state.stones = [
      placed('ember', HOUSE.x - 6, HOUSE.y - 10, 0.5),
      placed('ember', HOUSE.x + 34, HOUSE.y + 26, 1.7),
      placed('glacier', HOUSE.x - 58, HOUSE.y + 40, 2.2),
      placed('glacier', HOUSE.x + 70, HOUSE.y - 38, 0.9),
      placed('ember', SHEET.farHogX + 34, HOUSE.y - 4, 0.1),
      placed('glacier', HOUSE.x - 118, HOUSE.y - 66, 2.6),
    ];
    state.brush.trail = [];
    state.polish = [{ x1: 420, y1: SHEET.centreY + 18, x2: HOUSE.x - 140, y2: HOUSE.y + 4 }];
    state.particles = [];
    state.message = 'End 3 — Ember scores 2 with hammer';
    state.commentary = 'Two counting stones, gold-ringed. Hammer passes to Glacier.';
    return true;
  }

  // Cover: mid-end, Ember stone sliding in under hard sweeping, house busy.
  state.phase = 'sliding';
  state.turn = 'ember';
  state.thrown = { ember: 6, glacier: 6 };
  const sliding = placed('ember', 742, SHEET.centreY - 34, 0.9);
  sliding.vx = 238;
  sliding.vy = 26;
  sliding.spin = 1;
  state.stones = [
    sliding,
    placed('glacier', HOUSE.x + 6, HOUSE.y - 16, 0.4),
    placed('ember', HOUSE.x - 42, HOUSE.y + 40, 1.3),
    placed('glacier', HOUSE.x - 88, HOUSE.y - 54, 2.0),
    placed('ember', SHEET.farHogX + 32, HOUSE.y - 8, 0.2),
    placed('glacier', HOUSE.x + 56, HOUSE.y + 46, 2.7),
    placed('ember', HOUSE.x + 72, HOUSE.y - 62, 1.1),
    placed('glacier', SHEET.farHogX + 118, HOUSE.y + 74, 2.4),
  ];
  state.deliveredStoneId = sliding.id;
  brushLane(state, 300, SHEET.centreY + 34, 742, SHEET.centreY - 34, 34);
  spray(state, 766, SHEET.centreY - 30, 26, '#eaf7ff');
  state.message = 'SWEEP! Ember draw is curling toward the button';
  state.commentary = 'End 3 · Ember 4 — 3 Glacier · Ember hammer · Glacier counting 1';
  return true;
}
