// FROSTLINE — Aurora Curling Club: shared sheet geometry, teams and tuning.
// The whole sheet is drawn from above, hack on the left, house on the right,
// so one glance shows the guard zone, the house and every stone in play.

export const VIEW = { width: 1240, height: 560 };

export const SHEET = {
  left: 56,
  right: 1184,
  top: 74,
  bottom: 486,
  centreY: 280,
  hackX: 148,
  nearHogX: 322,
  farHogX: 846,
  teeX: 1002,
  backLineX: 1100,
};

export const HOUSE = {
  x: SHEET.teeX,
  y: SHEET.centreY,
  outer: 98,
  middle: 66,
  inner: 34,
  button: 13,
};

export const STONE_RADIUS = 15;
export const STONES_PER_END = 8;

export const TEAMS = {
  ember: {
    id: 'ember',
    name: 'Ember',
    club: 'Ember Curling Club',
    colour: '#ff7a29',
    deep: '#c94f0e',
    pale: '#ffd9bd',
    isPlayer: true,
  },
  glacier: {
    id: 'glacier',
    name: 'Glacier',
    club: 'Glacier Curling Club',
    colour: '#27b6d9',
    deep: '#0e7ea6',
    pale: '#c4f0fb',
    isPlayer: false,
  },
};

export const otherTeam = (team) => (team === 'ember' ? 'glacier' : 'ember');

// Ice tuning. Friction is a constant deceleration, so a draw to the tee is
// sqrt(2 * friction * distance); the power meter is marked from the same maths,
// which is why the weight a player picks matches the shot that comes out.
export const ICE = {
  friction: 80, // px/s^2 on unswept ice
  sweptFrictionFactor: 0.62, // hard sweeping cuts the drag by over a third
  sweptCurlFactor: 0.16, // and holds the stone much straighter
  polishedFrictionFactor: 0.9, // a lane brushed earlier stays a touch quicker
  curlStrength: 1650, // lateral pull grows as the stone slows, like real curl
  restitution: 0.92, // granite on granite: lively, but not billiards
  stopSpeed: 4.5,
  minSpeed: 185,
  maxSpeed: 565,
};

export const SHOT_TYPES = [
  { id: 'draw', key: '1', name: 'Draw', blurb: 'Slide into the house and stay there', power: 0.47 },
  { id: 'guard', key: '2', name: 'Guard', blurb: 'Stop in front of the house as a shield', power: 0.41 },
  { id: 'takeout', key: '3', name: 'Takeout', blurb: 'Heavy weight: knock their stone out', power: 0.86 },
  { id: 'freeze', key: '4', name: 'Freeze', blurb: 'Creep up and nestle against their stone', power: 0.44 },
];

export const DIFFICULTIES = {
  friendly: { name: 'Friendly', aimError: 15, weightError: 0.045, aggression: 0.35 },
  club: { name: 'Club', aimError: 9, weightError: 0.028, aggression: 0.6 },
  champion: { name: 'Champion', aimError: 5, weightError: 0.016, aggression: 0.85 },
};

export function speedForDistance(distance, factor = 1) {
  return Math.sqrt(2 * ICE.friction * Math.max(0, distance)) * factor;
}

export function powerToSpeed(power) {
  return ICE.minSpeed + (ICE.maxSpeed - ICE.minSpeed) * power;
}

export function speedToPower(speed) {
  return (speed - ICE.minSpeed) / (ICE.maxSpeed - ICE.minSpeed);
}
