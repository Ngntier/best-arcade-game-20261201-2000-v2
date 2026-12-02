// FLIPLINE's rules and state, with no drawing and no browser in it: the runner, the
// scrolling tunnel, its gaps, spikes and orbs, scoring, lives and waves. step()
// advances one fixed step and returns what happened as bit flags, so the caller can
// react without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns.

import {
  CHUNK, DISTANCE_POINTS_PER_PX, FIELD, LIVES, NEAR_MISS, ORB, POOL_FEATURES,
  POOL_PARTICLES, RUNNER, RUNNER_X, SAFE_LEAD, SPEED, WAVE,
} from './config.js';

export const KIND_GAP = 0;
export const KIND_SPIKES = 1;
export const KIND_ORB = 2;
export const KIND_RISK_ORB = 3;

export const EVENT_ORB = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_NEAR_MISS = 8;
export const EVENT_WAVE = 16;

export const DEATH_GAP = 'gap';
export const DEATH_SPIKES = 'spikes';

/** How far past a surface the runner may fall before the void takes it. */
const VOID_MARGIN = 200;

function floorSurfaceY() { return FIELD.floorY - RUNNER.radius; }
function ceilingSurfaceY() { return FIELD.ceilingY + RUNNER.radius; }

export function createWorld(random) {
  const runner = {
    y: floorSurfaceY(), vy: 0, gravity: 1, grounded: 1, invulnerable: 0,
  };
  const features = [];
  for (let index = 0; index < POOL_FEATURES; index += 1) {
    features.push({ active: false, kind: KIND_GAP, side: 1, x: 0, width: 0, y: 0, nearMissed: false });
  }
  const particles = [];
  for (let index = 0; index < POOL_PARTICLES; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff' });
  }
  const floaters = [];
  for (let index = 0; index < 12; index += 1) {
    floaters.push({ active: false, x: 0, y: 0, text: '', life: 0 });
  }
  const state = {
    runner, features, particles, floaters,
    scroll: 0, score: 0, lives: LIVES, wave: 1, elapsed: 0,
    combo: 0, multiplier: 1, comboTimer: 0, deathReason: null, nextChunkX: SAFE_LEAD,
  };

  // Where the last hazard on each side ends: a hazard on one side forces the runner
  // to the other, so the next hazard on the other side must start far enough after
  // it for a flip to land and ride clear. The flip's travel is at most ~245 px at
  // top speed, so 300 px of runway is always enough.
  const lastEnd = { '1': -Infinity, '-1': -Infinity };
  const RUNWAY = 300;

  function reset() {
    runner.y = floorSurfaceY();
    runner.vy = 0;
    runner.gravity = 1;
    runner.grounded = 1;
    runner.invulnerable = 0;
    for (const feature of features) feature.active = false;
    for (const particle of particles) particle.active = false;
    for (const floater of floaters) floater.active = false;
    state.scroll = 0;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.elapsed = 0;
    state.combo = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    state.deathReason = null;
    state.nextChunkX = SAFE_LEAD;
    lastEnd['1'] = -Infinity;
    lastEnd['-1'] = -Infinity;
  }

  function freeFeature() {
    for (let index = 0; index < features.length; index += 1) {
      if (!features[index].active) return features[index];
    }
    return null;
  }

  function addGap(side, x, width) {
    const feature = freeFeature();
    if (feature === null) return;
    feature.active = true;
    feature.kind = KIND_GAP;
    feature.side = side;
    feature.x = x;
    feature.width = width;
    feature.y = 0;
    feature.nearMissed = false;
    lastEnd[String(side)] = Math.max(lastEnd[String(side)], x + width);
  }

  function addSpikes(side, x, width) {
    const feature = freeFeature();
    if (feature === null) return;
    feature.active = true;
    feature.kind = KIND_SPIKES;
    feature.side = side;
    feature.x = x;
    feature.width = width;
    feature.y = 0;
    feature.nearMissed = false;
    lastEnd[String(side)] = Math.max(lastEnd[String(side)], x + width);
  }

  /**
   * Place a hazard, pushed right when the last hazard on the opposite side ended
   * too recently: the runner must have its runway. Skipped when it would start
   * past the chunk's end. Returns the start it was placed at, or null.
   */
  function placeHazard(kind, side, start, width, chunkEnd) {
    const earliest = lastEnd[String(-side)] + RUNWAY;
    const placed = Math.max(start, earliest);
    if (placed > chunkEnd) return null;
    if (kind === KIND_GAP) addGap(side, placed, width);
    else addSpikes(side, placed, width);
    return placed;
  }

  function addOrb(kind, x, y) {
    const feature = freeFeature();
    if (feature === null) return;
    feature.active = true;
    feature.kind = kind;
    feature.side = 0;
    feature.x = x;
    feature.width = 0;
    feature.y = y;
    feature.nearMissed = false;
  }

  /** An orb line of three riding one surface, for the plain stretches. */
  function orbLine(x, side) {
    const y = side === 1 ? floorSurfaceY() - 8 : ceilingSurfaceY() + 8;
    for (let index = 0; index < 3; index += 1) addOrb(KIND_ORB, x + index * 52, y);
  }

  function gapWidth() {
    return Math.min(220, 120 + random() * 60 + state.wave * 6);
  }

  function spikeWidth() {
    return Math.min(160, 60 + random() * 60 + state.wave * 4);
  }

  /**
   * One chunk of tunnel, laid end to end. Every pattern leaves the opposite surface
   * solid where it puts a hazard, so there is always a safe side to be on, and
   * placeHazard keeps the runway between hazards on opposite sides, so the runner
   * can always flip away in time.
   */
  function generateChunk(x0) {
    const wave = state.wave;
    const chunkEnd = x0 + CHUNK;
    const roll = random();
    if (roll < 0.34) {
      // Plain run, sometimes with an orb line on one surface.
      if (random() < 0.7) orbLine(x0 + 120 + random() * 220, random() < 0.5 ? 1 : -1);
      return;
    }
    if (roll < 0.52) {
      // A gap in one surface, with tempting orbs arcing over it.
      const side = random() < 0.5 ? 1 : -1;
      const width = gapWidth();
      const placed = placeHazard(KIND_GAP, side, x0 + 120 + random() * 160, width, chunkEnd);
      if (placed === null) return;
      const midY = (FIELD.floorY + FIELD.ceilingY) / 2;
      addOrb(KIND_RISK_ORB, placed + width / 2 - 46, midY - 30);
      addOrb(KIND_ORB, placed + width / 2 + 46, midY - 30);
      return;
    }
    if (roll < 0.68 || wave < 2) {
      // Spikes on one surface, orbs safe on the other.
      const side = random() < 0.5 ? 1 : -1;
      const width = spikeWidth();
      const placed = placeHazard(KIND_SPIKES, side, x0 + 130 + random() * 180, width, chunkEnd);
      if (placed === null) return;
      orbLine(x0 + 70, -side);
      return;
    }
    if (roll < 0.82) {
      // Two staggered gaps: cross the first on the ceiling, the second on the floor.
      const w1 = Math.min(gapWidth(), 170);
      const first = placeHazard(KIND_GAP, 1, x0 + 50, w1, chunkEnd);
      if (first === null) return;
      placeHazard(KIND_GAP, -1, x0 + 360, gapWidth(), chunkEnd);
      addOrb(KIND_ORB, first + w1 + 80, (FIELD.floorY + FIELD.ceilingY) / 2);
      return;
    }
    if (roll < 0.92) {
      // Spikes, then a gap on the other surface: flip over the spikes, flip back.
      const side = random() < 0.5 ? 1 : -1;
      const width = spikeWidth();
      const placed = placeHazard(KIND_SPIKES, side, x0 + 60, width, chunkEnd);
      if (placed === null) return;
      placeHazard(KIND_GAP, -side, x0 + 380, gapWidth(), chunkEnd);
      return;
    }
    // A risk orb parked right beside a spike cluster: the greedy line.
    const side = random() < 0.5 ? 1 : -1;
    const width = spikeWidth();
    const placed = placeHazard(KIND_SPIKES, side, x0 + 150, width, chunkEnd);
    if (placed === null) return;
    const y = side === 1 ? floorSurfaceY() - 46 : ceilingSurfaceY() + 46;
    addOrb(KIND_RISK_ORB, placed - 50, y);
    addOrb(KIND_RISK_ORB, placed + width + 24, y);
  }

  function ensureChunks() {
    const horizon = state.scroll + FIELD.width + CHUNK;
    while (state.nextChunkX < horizon) {
      generateChunk(state.nextChunkX);
      state.nextChunkX += CHUNK;
    }
    // Retire features far behind the runner.
    for (const feature of features) {
      if (feature.active && feature.x + Math.max(feature.width, 40) < state.scroll - 120) {
        feature.active = false;
      }
    }
  }

  /** True when `side` (1 floor, -1 ceiling) is solid under world x. */
  function surfaceSolid(side, x) {
    for (const feature of features) {
      if (feature.active && feature.kind === KIND_GAP && feature.side === side
        && x >= feature.x && x <= feature.x + feature.width) return false;
    }
    return true;
  }

  /** True when spikes on `side` cover world x (hitbox slightly narrower than drawn). */
  function spikesAt(side, x) {
    for (const feature of features) {
      if (feature.active && feature.kind === KIND_SPIKES && feature.side === side
        && x >= feature.x + 6 && x <= feature.x + feature.width - 6) return true;
    }
    return false;
  }

  function burst(x, y, color, count, speed) {
    let made = 0;
    for (const particle of particles) {
      if (made >= count) break;
      if (particle.active) continue;
      particle.active = true;
      particle.x = x;
      particle.y = y;
      const angle = random() * Math.PI * 2;
      const velocity = speed * (0.4 + random() * 0.6);
      particle.vx = Math.cos(angle) * velocity;
      particle.vy = Math.sin(angle) * velocity - 60;
      particle.maxLife = 0.45 + random() * 0.4;
      particle.life = particle.maxLife;
      particle.size = 3 + random() * 5;
      particle.color = color;
      made += 1;
    }
  }

  function floater(x, y, text) {
    for (const item of floaters) {
      if (item.active) continue;
      item.active = true;
      item.x = x;
      item.y = y;
      item.text = text;
      item.life = 1.1;
      return;
    }
  }

  function speed() {
    return Math.min(SPEED.max, SPEED.base + SPEED.perWave * (state.wave - 1));
  }

  function runnerWorldX() {
    return state.scroll + RUNNER_X;
  }

  function die(reason, events) {
    state.lives -= 1;
    state.combo = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    state.deathReason = reason;
    burst(runnerWorldX(), runner.y, '#ffb02e', 26, 340);
    burst(runnerWorldX(), runner.y, '#ff2e63', 14, 220);
    if (state.lives === 0) return events | EVENT_HIT | EVENT_OVER;
    // Respawns in place with mercy time and the hazards just ahead cleared.
    runner.y = floorSurfaceY();
    runner.vy = 0;
    runner.gravity = 1;
    runner.grounded = 1;
    runner.invulnerable = RUNNER.invulnerable;
    const x = runnerWorldX();
    for (const feature of features) {
      if (feature.active && feature.x > x - 80 && feature.x < x + 420) feature.active = false;
    }
    return events | EVENT_HIT;
  }

  function flip() {
    runner.gravity = -runner.gravity;
    runner.grounded = 0;
    runner.vy = runner.gravity * RUNNER.flipKick;
    // A flip started just before a spike pays for nerve: the near-miss bonus.
    if (runner.invulnerable === 0) {
      const x = runnerWorldX();
      for (const feature of features) {
        if (!feature.active || feature.kind !== KIND_SPIKES || feature.nearMissed) continue;
        if (feature.x >= x && feature.x - x <= NEAR_MISS.pixels) {
          feature.nearMissed = true;
          state.score += NEAR_MISS.points;
          floater(x + 40, runner.y - 44, `CLOSE! +${NEAR_MISS.points}`);
          burst(x + 30, runner.y, '#4dff88', 8, 160);
          return EVENT_NEAR_MISS;
        }
      }
    }
    return 0;
  }

  /**
   * One fixed step. `flipRequested` flips gravity this step. With `harmless` set (the
   * title screen's backdrop) the runner cannot die and nothing scores.
   */
  function step(dt, flipRequested, harmless) {
    let events = 0;
    state.elapsed += dt;
    const wave = Math.min(WAVE.max, 1 + Math.floor(state.elapsed / WAVE.seconds));
    if (wave !== state.wave) {
      state.wave = wave;
      if (!harmless) events |= EVENT_WAVE;
    }

    const move = speed() * dt;
    state.scroll += move;
    if (!harmless) state.score += move * DISTANCE_POINTS_PER_PX;
    // A streak only lives while the runner keeps collecting: 4 seconds without an
    // orb and the multiplier falls back to x1.
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }
    ensureChunks();

    if (flipRequested) events |= flip();
    if (runner.invulnerable > 0) runner.invulnerable = Math.max(0, runner.invulnerable - dt);

    const x = runnerWorldX();
    if (runner.grounded !== 0) {
      // Riding a surface: it may end under the runner (a gap), and then it falls.
      const side = runner.grounded;
      if (!surfaceSolid(side, x)) {
        runner.grounded = 0;
        runner.vy = 0;
      }
    }
    if (runner.grounded === 0) {
      runner.vy += runner.gravity * RUNNER.gravity * dt;
      runner.y += runner.vy * dt;
      if (runner.gravity === 1 && runner.y >= floorSurfaceY()) {
        if (surfaceSolid(1, x)) {
          if (spikesAt(1, x) && !harmless && runner.invulnerable === 0) {
            return die(DEATH_SPIKES, events);
          }
          runner.y = floorSurfaceY();
          runner.vy = 0;
          runner.grounded = 1;
        }
      } else if (runner.gravity === -1 && runner.y <= ceilingSurfaceY()) {
        if (surfaceSolid(-1, x)) {
          if (spikesAt(-1, x) && !harmless && runner.invulnerable === 0) {
            return die(DEATH_SPIKES, events);
          }
          runner.y = ceilingSurfaceY();
          runner.vy = 0;
          runner.grounded = -1;
        }
      }
      // Fell out of the tunnel through a gap.
      if (!harmless && runner.invulnerable === 0
        && (runner.y - RUNNER.radius > FIELD.floorY + VOID_MARGIN
          || runner.y + RUNNER.radius < FIELD.ceilingY - VOID_MARGIN)) {
        return die(DEATH_GAP, events);
      }
      if (harmless
        && (runner.y - RUNNER.radius > FIELD.floorY + VOID_MARGIN
          || runner.y + RUNNER.radius < FIELD.ceilingY - VOID_MARGIN)) {
        // The title screen's backdrop never ends: put the runner back on the floor.
        runner.y = floorSurfaceY();
        runner.vy = 0;
        runner.gravity = 1;
        runner.grounded = 1;
      }
    } else if (!harmless && runner.invulnerable === 0 && spikesAt(runner.grounded, x)) {
      return die(DEATH_SPIKES, events);
    }

    // Orbs: the runner's circle against each orb's circle.
    for (const feature of features) {
      if (!feature.active || (feature.kind !== KIND_ORB && feature.kind !== KIND_RISK_ORB)) continue;
      const dx = feature.x - x;
      const dy = feature.y - runner.y;
      const reach = RUNNER.radius + ORB.radius + 4;
      if (dx * dx + dy * dy > reach * reach) continue;
      feature.active = false;
      if (harmless) continue;
      const risk = feature.kind === KIND_RISK_ORB;
      const points = (risk ? ORB.riskPoints : ORB.points) * state.multiplier;
      state.score += points;
      state.combo += 1;
      state.multiplier = 1 + Math.min(state.combo, 4);
      state.comboTimer = 4;
      burst(feature.x, feature.y, risk ? '#ff4dd2' : '#ffd94d', risk ? 16 : 10, 200);
      floater(feature.x, feature.y - 30, `+${points}`);
      events |= EVENT_ORB;
    }

    for (const particle of particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 300 * dt;
    }
    for (const item of floaters) {
      if (!item.active) continue;
      item.life -= dt;
      item.y -= 34 * dt;
      if (item.life <= 0) item.active = false;
    }
    return events;
  }

  reset();
  return { state, reset, step, flip };
}

export { floorSurfaceY, ceilingSurfaceY };
