// Rendering: a polar-night rink seen from directly above.
// Aurora over pine silhouettes, floodlit boards, pebbled ice, painted rings,
// granite stones with coloured handles, brush trails and ice spray.

import { HOUSE, SHEET, STONE_RADIUS, TEAMS, VIEW, powerToSpeed } from './config.js';
import { predictPath, stoneSpeed } from './physics.js';
import { countingStones } from './rules.js';

function seeded(seed) {
  let value = seed % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

const starField = (() => {
  const rand = seeded(20261228);
  return Array.from({ length: 170 }, () => ({
    x: rand() * VIEW.width,
    y: rand() * VIEW.height,
    r: 0.6 + rand() * 1.5,
    twinkle: rand() * Math.PI * 2,
  }));
})();

const pebbleField = (() => {
  const rand = seeded(77031);
  return Array.from({ length: 900 }, () => ({
    x: SHEET.left + rand() * (SHEET.right - SHEET.left),
    y: SHEET.top + rand() * (SHEET.bottom - SHEET.top),
    r: 0.7 + rand() * 1.6,
    a: 0.05 + rand() * 0.13,
  }));
})();

export function drawScene(ctx, state, time) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawNightSky(ctx, time);
  ctx.save();
  if (state.zoomHouse) {
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(1.55, 1.55);
    ctx.translate(-HOUSE.x + 60, -HOUSE.y);
  }
  drawBoards(ctx);
  drawIceSheet(ctx, state);
  drawPolishLanes(ctx, state);
  drawBrushTrail(ctx, state);
  if (state.phase === 'aim' || state.phase === 'charge') drawAimGuide(ctx, state, time);
  drawStones(ctx, state, time);
  drawParticles(ctx, state);
  if (state.phase === 'sliding' || state.phase === 'aiSliding') drawBroom(ctx, state, time);
  ctx.restore();
  drawPowerMeter(ctx, state);
  if (state.phase === 'menu') drawMenuPanel(ctx, state, time);
  if (state.phase === 'endScore') drawEndScorePanel(ctx, state);
  if (state.phase === 'gameOver') drawGameOverPanel(ctx, state, time);
  if (state.help) drawHelpPanel(ctx);
}

function drawNightSky(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#071426');
  sky.addColorStop(0.55, '#0b2239');
  sky.addColorStop(1, '#081a2c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  for (const star of starField) {
    const alpha = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(time * 1.4 + star.twinkle));
    ctx.fillStyle = `rgba(220,240,255,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Aurora ribbons drifting over the top of the rink.
  const ribbons = [
    { base: 26, amp: 17, colour: 'rgba(64,255,178,', width: 34, speed: 0.22 },
    { base: 44, amp: 22, colour: 'rgba(64,205,255,', width: 26, speed: 0.16 },
    { base: 14, amp: 12, colour: 'rgba(166,110,255,', width: 20, speed: 0.28 },
  ];
  for (const ribbon of ribbons) {
    for (let pass = 0; pass < 3; pass++) {
      ctx.beginPath();
      for (let x = -20; x <= VIEW.width + 20; x += 16) {
        const y =
          ribbon.base +
          Math.sin(x / 190 + time * ribbon.speed + pass) * ribbon.amp +
          Math.sin(x / 67 - time * ribbon.speed * 1.7) * 5;
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `${ribbon.colour}${0.05 + pass * 0.035})`;
      ctx.lineWidth = ribbon.width - pass * 8;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  drawPineLine(ctx, VIEW.height - 4, 1);
  drawPineLine(ctx, 4, -1);
}

function drawPineLine(ctx, baseY, direction) {
  const rand = seeded(direction > 0 ? 4242 : 9911);
  ctx.fillStyle = 'rgba(4,18,28,0.92)';
  for (let x = -10; x < VIEW.width + 20; x += 17) {
    const h = (16 + rand() * 26) * direction;
    const w = 9 + rand() * 8;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x + w / 2, baseY - h);
    ctx.lineTo(x + w, baseY);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBoards(ctx) {
  const pad = 16;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  const wood = ctx.createLinearGradient(0, SHEET.top - pad, 0, SHEET.bottom + pad);
  wood.addColorStop(0, '#5b3a22');
  wood.addColorStop(0.5, '#7a4e2c');
  wood.addColorStop(1, '#4e3018');
  ctx.fillStyle = wood;
  roundRect(ctx, SHEET.left - pad, SHEET.top - pad, SHEET.right - SHEET.left + pad * 2, SHEET.bottom - SHEET.top + pad * 2, 18);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,214,160,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, SHEET.left - pad, SHEET.top - pad, SHEET.right - SHEET.left + pad * 2, SHEET.bottom - SHEET.top + pad * 2, 18);
  ctx.stroke();

  // Floodlight pools in the four corners.
  for (const [x, y] of [
    [SHEET.left, SHEET.top],
    [SHEET.right, SHEET.top],
    [SHEET.left, SHEET.bottom],
    [SHEET.right, SHEET.bottom],
  ]) {
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 190);
    glow.addColorStop(0, 'rgba(255,236,190,0.20)');
    glow.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 190, y - 190, 380, 380);
  }
}

function drawIceSheet(ctx, state) {
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, '#dceef7');
  ice.addColorStop(0.45, '#eef7fb');
  ice.addColorStop(0.78, '#e2f1f8');
  ice.addColorStop(1, '#d3e9f4');
  ctx.fillStyle = ice;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.fill();

  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.clip();
  for (const pebble of pebbleField) {
    ctx.fillStyle = `rgba(120,170,205,${pebble.a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(pebble.x, pebble.y, pebble.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint skate scratches along the sheet.
  const rand = seeded(1357);
  ctx.strokeStyle = 'rgba(150,190,220,0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const y = SHEET.top + rand() * (SHEET.bottom - SHEET.top);
    const x = SHEET.left + rand() * 700;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 90, y + (rand() - 0.5) * 22, x + 180 + rand() * 160, y + (rand() - 0.5) * 12);
    ctx.stroke();
  }
  ctx.restore();

  // Centre line and the lines that give the sheet its tactics.
  line(ctx, SHEET.left + 8, SHEET.centreY, SHEET.right - 8, SHEET.centreY, 'rgba(70,130,175,0.4)', 2);
  line(ctx, SHEET.nearHogX, SHEET.top + 6, SHEET.nearHogX, SHEET.bottom - 6, 'rgba(205,60,60,0.55)', 4);
  line(ctx, SHEET.farHogX, SHEET.top + 6, SHEET.farHogX, SHEET.bottom - 6, 'rgba(205,60,60,0.75)', 5);
  line(ctx, SHEET.backLineX, SHEET.top + 6, SHEET.backLineX, SHEET.bottom - 6, 'rgba(70,130,175,0.55)', 3);
  line(ctx, HOUSE.x, SHEET.top + 6, HOUSE.x, SHEET.bottom - 6, 'rgba(70,130,175,0.35)', 2);

  // Free guard zone shading between far hog line and the house.
  ctx.fillStyle = 'rgba(255,190,70,0.10)';
  ctx.fillRect(SHEET.farHogX, SHEET.top + 6, HOUSE.x - HOUSE.outer - SHEET.farHogX, SHEET.bottom - SHEET.top - 12);

  // Club emblem frozen into the middle of the sheet.
  ctx.save();
  ctx.translate(528, SHEET.centreY);
  ctx.strokeStyle = 'rgba(70,150,205,0.20)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(70,150,205,0.20)';
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FROST', 0, -2);
  ctx.fillText('LINE', 0, 26);
  ctx.restore();

  drawHouse(ctx);
  drawHack(ctx);

  ctx.fillStyle = 'rgba(35,80,115,0.72)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', SHEET.farHogX, SHEET.top + 22);
  ctx.fillText('FREE GUARD ZONE', (SHEET.farHogX + HOUSE.x - HOUSE.outer) / 2, SHEET.bottom - 14);
  ctx.fillText('BACK LINE', SHEET.backLineX, SHEET.top + 22);
  ctx.textAlign = 'left';
  ctx.fillText('FROSTLINE SHEET 1', SHEET.left + 14, SHEET.top + 22);
}

function drawHouse(ctx) {
  const rings = [
    [HOUSE.outer, '#2b7fc4'],
    [HOUSE.middle, '#f4fafe'],
    [HOUSE.inner, '#d8402e'],
    [HOUSE.button, '#f4fafe'],
  ];
  for (const [radius, colour] of rings) {
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,80,120,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#173a52';
  ctx.fill();
}

function drawHack(ctx) {
  ctx.save();
  ctx.translate(SHEET.hackX, SHEET.centreY);
  ctx.fillStyle = '#29465e';
  roundRect(ctx, -26, -34, 10, 68, 4);
  ctx.fill();
  ctx.fillStyle = '#3d6484';
  roundRect(ctx, -16, -30, 20, 12, 3);
  ctx.fill();
  roundRect(ctx, -16, 18, 20, 12, 3);
  ctx.fill();
  ctx.restore();
}

function drawPolishLanes(ctx, state) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const lane of state.polish) {
    ctx.strokeStyle = 'rgba(96,175,225,0.30)';
    ctx.lineWidth = 32;
    ctx.beginPath();
    ctx.moveTo(lane.x1, lane.y1);
    ctx.lineTo(lane.x2, lane.y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(lane.x1, lane.y1);
    ctx.lineTo(lane.x2, lane.y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBrushTrail(ctx, state) {
  const trail = state.brush.trail;
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1];
    const b = trail[i];
    const alpha = Math.max(0, Math.min(1, b.life)) * 0.55;
    ctx.strokeStyle = `rgba(84,168,222,${alpha.toFixed(3)})`;
    ctx.lineWidth = 27 * Math.max(0.25, b.life);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Bristle streaks inside the brushed lane.
  for (let i = 1; i < trail.length; i += 2) {
    const p = trail[i];
    ctx.strokeStyle = `rgba(255,255,255,${(0.75 * Math.max(0, p.life)).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - 9, p.y - 7);
    ctx.lineTo(p.x + 9, p.y + 7);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAimGuide(ctx, state, time) {
  const angle = Math.atan2(state.aimY - SHEET.centreY, HOUSE.x - SHEET.hackX);
  const speed = powerToSpeed(state.charging ? state.power : state.previewPower);
  const predicted = predictPath(SHEET.hackX, SHEET.centreY, angle, speed, state.spin);

  ctx.save();
  ctx.setLineDash([2, 11]);
  ctx.lineDashOffset = -time * 46;
  ctx.strokeStyle = state.turn === 'ember' ? 'rgba(255,122,41,0.85)' : 'rgba(39,182,217,0.85)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  predicted.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.setLineDash([]);

  // Ghost stone where this weight would come to rest.
  ctx.globalAlpha = 0.4 + 0.18 * Math.sin(time * 5);
  drawStoneShape(ctx, predicted.restX, predicted.restY, TEAMS[state.turn], 0, true);
  ctx.globalAlpha = 1;

  // The skip's broom target on the far side.
  ctx.strokeStyle = 'rgba(23,58,82,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(state.aimTargetX, state.aimY, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(state.aimTargetX - 24, state.aimY);
  ctx.lineTo(state.aimTargetX + 24, state.aimY);
  ctx.moveTo(state.aimTargetX, state.aimY - 24);
  ctx.lineTo(state.aimTargetX, state.aimY + 24);
  ctx.stroke();

  // Stone waiting in the hack.
  drawStoneShape(ctx, SHEET.hackX + 26, SHEET.centreY, TEAMS[state.turn], time * 0.4, false);
  ctx.restore();
}

function drawStones(ctx, state, time) {
  const counting = countingStones(state.stones);
  const countingIds = new Set(counting.stones.map((s) => s.id));
  const sorted = [...state.stones].filter((s) => !s.removed).sort((a, b) => a.y - b.y);
  for (const stone of sorted) {
    if (countingIds.has(stone.id)) {
      ctx.save();
      ctx.strokeStyle = `rgba(255,196,40,${0.75 + 0.25 * Math.sin(time * 4)})`;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -time * 22;
      ctx.beginPath();
      ctx.arc(stone.x, stone.y, STONE_RADIUS + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawStoneShape(ctx, stone.x, stone.y, TEAMS[stone.team], stone.angle, false, stone);
  }
}

export function drawStoneShape(ctx, x, y, team, angle, ghost = false, stone = null) {
  ctx.save();
  ctx.translate(x, y);
  // Contact shadow and the polished track a moving stone leaves.
  ctx.fillStyle = 'rgba(25,60,90,0.28)';
  ctx.beginPath();
  ctx.ellipse(3, 5, STONE_RADIUS + 2, STONE_RADIUS - 3, 0, 0, Math.PI * 2);
  ctx.fill();

  const granite = ctx.createRadialGradient(-5, -6, 2, 0, 0, STONE_RADIUS + 2);
  granite.addColorStop(0, '#f2f5f7');
  granite.addColorStop(0.55, '#c3ccd4');
  granite.addColorStop(0.85, '#8d99a6');
  granite.addColorStop(1, '#6d7a88');
  ctx.fillStyle = granite;
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Speckled granite band.
  const rand = seeded(900 + (stone ? stone.id * 37 : 7));
  ctx.fillStyle = 'rgba(70,90,110,0.5)';
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2;
    const r = 8 + rand() * 6;
    ctx.fillRect(Math.cos(a) * r, Math.sin(a) * r, 1.6, 1.6);
  }

  // Coloured running band and handle, turned by the stone's rotation.
  ctx.rotate(angle);
  ctx.strokeStyle = team.colour;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS - 3.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = team.deep;
  roundRect(ctx, -3.2, -3.2, 6.4, 6.4, 2);
  ctx.fill();
  const handle = ctx.createLinearGradient(-11, 0, 11, 0);
  handle.addColorStop(0, team.deep);
  handle.addColorStop(0.5, team.colour);
  handle.addColorStop(1, team.deep);
  ctx.fillStyle = handle;
  roundRect(ctx, -11, -3.4, 22, 6.8, 3.4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  roundRect(ctx, -9, -2.6, 18, 2, 1);
  ctx.fill();
  ctx.restore();
  if (ghost) {
    ctx.save();
    ctx.strokeStyle = team.colour;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, STONE_RADIUS + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBroom(ctx, state, time) {
  const brush = state.brush;
  const delivered = state.stones.find((s) => s.id === state.deliveredStoneId);
  if (!delivered || delivered.removed) return;
  const speed = stoneSpeed(delivered);
  if (speed < 6 && !state.shotMode) return;
  const wiggle = brush.active ? Math.sin(time * 34) * 7 : Math.sin(time * 9) * 3;
  const bx = brush.x;
  const by = brush.y + wiggle * 0.4;

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-0.62 + wiggle * 0.012);
  // Handle reaching back toward the sweeper.
  ctx.strokeStyle = '#8a5a30';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-64, -52);
  ctx.stroke();
  ctx.strokeStyle = '#a8743f';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.lineTo(-64, -53);
  ctx.stroke();
  // Brush head with bristles.
  ctx.fillStyle = state.turn === 'ember' ? '#ff7a29' : '#27b6d9';
  roundRect(ctx, -19, -7, 38, 13, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,248,255,0.9)';
  ctx.lineWidth = 1.6;
  for (let i = -16; i <= 16; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 6);
    ctx.lineTo(i + wiggle * 0.35, 15);
    ctx.stroke();
  }
  ctx.restore();

  if (brush.active) {
    ctx.save();
    ctx.font = '900 25px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(10,40,70,0.85)';
    ctx.lineWidth = 5;
    const label = 'SWEEP!';
    ctx.strokeText(label, delivered.x, delivered.y - 44);
    ctx.fillText(label, delivered.x, delivered.y - 44);
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  ctx.save();
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPowerMeter(ctx, state) {
  if (!['aim', 'charge', 'aiAim'].includes(state.phase)) return;
  const x = 70;
  const y = VIEW.height - 48;
  const w = 430;
  const h = 17;
  ctx.save();
  ctx.fillStyle = 'rgba(6,24,42,0.82)';
  roundRect(ctx, x - 12, y - 27, w + 24, 70, 12);
  ctx.fill();
  ctx.fillStyle = '#cfe9f7';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(state.charging ? 'WEIGHT — RELEASE TO DELIVER' : 'WEIGHT (HOLD MOUSE OR SPACE, RELEASE TO DELIVER)', x, y - 10);

  const track = ctx.createLinearGradient(x, 0, x + w, 0);
  track.addColorStop(0, '#3fa7d6');
  track.addColorStop(0.45, '#57c98a');
  track.addColorStop(0.72, '#ffc440');
  track.addColorStop(1, '#ff5a3c');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  const power = state.charging ? state.power : state.previewPower;
  ctx.fillStyle = track;
  if (power > 0.01) {
    roundRect(ctx, x, y, Math.max(12, w * power), h, 8);
    ctx.fill();
  }
  ctx.fillStyle = '#eaf6fd';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const [label, at, lift] of [['GUARD', 0.41, 13], ['DRAW', 0.47, 25], ['TAKEOUT', 0.86, 13]]) {
    ctx.fillRect(x + w * at - 1, y - 3, 2, h + 6);
    ctx.fillText(label, x + w * at, y + h + lift);
  }
  ctx.restore();
}

function panel(ctx, w, h) {
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(5,20,38,0.88)';
  ctx.strokeStyle = 'rgba(120,220,255,0.45)';
  ctx.lineWidth = 2;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 34;
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.restore();
  return { x, y };
}

function drawMenuPanel(ctx, state, time) {
  const { x, y } = panel(ctx, 620, 392);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fe8ff';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('AURORA CURLING CLUB PRESENTS', VIEW.width / 2, y + 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('FROSTLINE', VIEW.width / 2, y + 112);
  ctx.fillStyle = '#ffd9bd';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Draw it in. Guard it. Take theirs out. Sweep the curl straight.', VIEW.width / 2, y + 146);

  drawStoneShape(ctx, VIEW.width / 2 - 120, y + 196, TEAMS.ember, time * 0.7, false);
  drawStoneShape(ctx, VIEW.width / 2 + 120, y + 196, TEAMS.glacier, -time * 0.7, false);
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.ember.colour;
  ctx.fillText('EMBER — YOU', VIEW.width / 2 - 120, y + 232);
  ctx.fillStyle = TEAMS.glacier.colour;
  ctx.fillText('GLACIER — CPU SKIP', VIEW.width / 2 + 120, y + 232);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText('VS', VIEW.width / 2, y + 204);

  ctx.fillStyle = '#cfe9f7';
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillText(`${state.totalEnds} ends · 8 stones each · hammer to last stone · blank end keeps hammer`, VIEW.width / 2, y + 272);
  ctx.fillText('Mouse aims · hold and release for weight · brush hard while it slides', VIEW.width / 2, y + 298);

  const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
  ctx.fillStyle = `rgba(255,122,41,${0.88 + pulse * 0.12})`;
  roundRect(ctx, VIEW.width / 2 - 130, y + 318, 260, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText('▶  PLAY THE MATCH', VIEW.width / 2, y + 349);
  ctx.restore();
  void x;
}

function drawEndScorePanel(ctx, state) {
  const result = state.lastEndResult || { team: null, points: 0 };
  const { y } = panel(ctx, 520, 252);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fe8ff';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(`END ${state.end} COMPLETE`, VIEW.width / 2, y + 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px system-ui, sans-serif';
  if (result.team) {
    ctx.fillText(`${TEAMS[result.team].name} scores ${result.points}`, VIEW.width / 2, y + 102);
  } else {
    ctx.fillText('Blank end', VIEW.width / 2, y + 102);
  }
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#cfe9f7';
  const hammerNote = result.team
    ? `Hammer passes to ${TEAMS[state.hammer].name} for the next end.`
    : `${TEAMS[state.hammer].name} keeps the hammer.`;
  ctx.fillText(hammerNote, VIEW.width / 2, y + 140);
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.ember.colour;
  ctx.fillText(`Ember ${state.scores.ember}`, VIEW.width / 2 - 130, y + 192);
  ctx.fillStyle = TEAMS.glacier.colour;
  ctx.fillText(`Glacier ${state.scores.glacier}`, VIEW.width / 2 + 130, y + 192);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('Click or press Enter for the next end', VIEW.width / 2, y + 226);
  ctx.restore();
}

function drawGameOverPanel(ctx, state, time) {
  const { y } = panel(ctx, 600, 330);
  const winner = TEAMS[state.winner] || TEAMS.ember;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fe8ff';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('FINAL RESULT', VIEW.width / 2, y + 50);
  ctx.fillStyle = winner.colour;
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(`${winner.name} wins!`, VIEW.width / 2, y + 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(`Ember ${state.scores.ember} — ${state.scores.glacier} Glacier`, VIEW.width / 2, y + 164);
  ctx.fillStyle = '#cfe9f7';
  ctx.font = '500 16px system-ui, sans-serif';
  const line = state.winner === 'ember'
    ? 'The aurora is yours tonight, skip. Beautiful weight all match.'
    : 'Glacier takes the sheet — run it back and steal an end early.';
  ctx.fillText(line, VIEW.width / 2, y + 202);
  drawStoneShape(ctx, VIEW.width / 2, y + 248, winner, time * 1.2, false);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('Press R or click Play Again', VIEW.width / 2, y + 298);
  ctx.restore();
}

function drawHelpPanel(ctx) {
  const { x, y } = panel(ctx, 700, 430);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('How to play FROSTLINE', x + 42, y + 52);
  ctx.font = '500 16.5px system-ui, sans-serif';
  ctx.fillStyle = '#d9eef9';
  const lines = [
    'Aim — move the mouse; the dotted line shows the curl your stone will take.',
    'Weight — hold mouse or Space to charge, release to deliver. The meter is',
    '             marked Guard / Draw / Takeout from the ice physics itself.',
    'Turn — Q / E flips the handle: the stone curls the other way.',
    'Sweep — while it slides, hold mouse or Space and brush just ahead of the',
    '             stone. Hard sweeping makes it run farther and straighter.',
    'Shots — keys 1–4 call Draw, Guard, Takeout or Freeze; then fine-aim.',
    'Rules — closest stone to the button scores; only that team counts.',
    '             Guards in the free guard zone are protected early in the end.',
    '             A stone stopping short of the hog line is removed.',
    'Hammer — last stone of the end. Score and you give it up; blank and keep it.',
    'Keys — Z house zoom · M sound · H help · P pause · R new match.',
  ];
  lines.forEach((text, i) => ctx.fillText(text, x + 42, y + 94 + i * 27));
  ctx.restore();
}

function line(ctx, x1, y1, x2, y2, colour, width) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
