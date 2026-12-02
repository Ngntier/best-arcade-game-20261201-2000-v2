// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (flip when the surface ahead ends or turns to spikes, chase an orb on the other
// surface when the way is clear), so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { FIELD, RUNNER_X, SPEED, STEP } from './config.js';
import { EVENT_OVER, KIND_GAP, KIND_ORB, KIND_RISK_ORB, KIND_SPIKES } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 600;

/**
 * How far ahead, in pixels, the autopilot reacts: the play scene's pilot flips early
 * and keeps all its lives; the end scene's pilot plays the same good game but panics
 * — it throws in a random extra flip now and then, and a flip at the wrong moment is
 * what lands the runner on a gap or a spike, as a hurried player is caught out.
 */
const REACT_GOOD = 0.42;
const REACT_BAD = 0.42;
const PANIC_CHANCE = 0.06;

function speedOf(state) {
  return Math.min(SPEED.max, SPEED.base + SPEED.perWave * (state.wave - 1));
}

function hazardAhead(state, side, fromX, limit) {
  let nearest = null;
  for (const feature of state.features) {
    if (!feature.active) continue;
    if (feature.kind !== KIND_GAP && feature.kind !== KIND_SPIKES) continue;
    if (feature.side !== side) continue;
    const start = feature.x - fromX;
    const end = start + feature.width;
    if (end < 0 || start > limit) continue;
    if (nearest === null || start < nearest.start) nearest = { start, end };
  }
  return nearest;
}

/** True when a gap or spikes on `side` overlaps the world-x span [fromX, toX]. */
function hazardInRange(state, side, fromX, toX) {
  for (const feature of state.features) {
    if (!feature.active) continue;
    if (feature.kind !== KIND_GAP && feature.kind !== KIND_SPIKES) continue;
    if (feature.side !== side) continue;
    if (feature.x + feature.width > fromX && feature.x < toX) return true;
  }
  return false;
}

function orbAhead(state, fromX, limit) {
  let nearest = null;
  for (const feature of state.features) {
    if (!feature.active) continue;
    if (feature.kind !== KIND_ORB && feature.kind !== KIND_RISK_ORB) continue;
    const ahead = feature.x - fromX;
    if (ahead < 0 || ahead > limit) continue;
    if (nearest === null || ahead < nearest.ahead) nearest = { ahead, y: feature.y };
  }
  return nearest;
}

/** True when the runner should flip this step. */
export function autopilot(state, react) {
  const runner = state.runner;
  if (runner.grounded === 0) return false;
  const x = state.scroll + RUNNER_X;
  const side = runner.grounded;
  const other = -side;
  const reach = speedOf(state) * react + 60;
  // The flip's travel: the runner lands on the other surface this far ahead.
  const landingX = x + speedOf(state) * 0.36;
  const hazard = hazardAhead(state, side, x, reach);
  if (hazard !== null) {
    // Flip only if the other surface is solid from where the runner lands until
    // past the hazard; a gap already behind the runner does not block the flip.
    // Point-blank, flip anyway: riding into the hazard is certain death, a flip
    // at least has a landing.
    if (hazard.start < 40) return true;
    const clear = !hazardInRange(state, other, landingX, x + hazard.end + 80);
    return clear;
  }
  // No danger ahead: chase an orb riding the other surface, but only a near one,
  // so the runner does not flip for every glint down the tunnel.
  const orb = orbAhead(state, x, 180);
  if (orb !== null) {
    const onOther = (other === 1 && orb.y > (FIELD.floorY + FIELD.ceilingY) / 2)
      || (other === -1 && orb.y < (FIELD.floorY + FIELD.ceilingY) / 2);
    if (onOther && !hazardInRange(state, other, landingX, x + orb.ahead + 60)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, autopilot(world.state, REACT_GOOD), true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const react = name === 'end' ? REACT_BAD : REACT_GOOD;
  // The end scene's pilot needs its own dice: the world's random is spent on the
  // tunnel, so a second stream keeps the panic flips repeatable for the seed.
  const panic = createPanicDice(name === 'end');
  for (let index = 0; index < limit / STEP; index += 1) {
    const flip = autopilot(world.state, react)
      || (panic !== null && world.state.runner.grounded !== 0 && panic());
    if (world.step(STEP, flip, false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  // The score is a float (distance trickles in fractions); the HUD shows whole points.
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.floor(world.state.score) };
}

/** A tiny second dice stream for the end scene's panic flips (xorshift32). */
function createPanicDice(enabled) {
  if (!enabled) return null;
  let a = 0x51ab3f19;
  return function panic() {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return (a >>> 0) / 4294967296 < PANIC_CHANCE;
  };
}
