// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. Bold flat shapes and glow: a neon tunnel, a comet runner, magenta
// spikes, gold orbs. Text that holds a number is rebuilt only when the number changes,
// so a frame allocates nothing.
import { FIELD, FONT, LIVES, ORB, PALETTE, RUNNER_X } from './config.js';
import { DEATH_GAP, KIND_GAP, KIND_ORB, KIND_RISK_ORB, KIND_SPIKES } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const LIFE_SIZE = 22;
const LIFE_GAP = 10;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const bestLabel = cachedLabel('BEST ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const multiLabel = cachedLabel('x');
  let lastWave = 1;
  let waveBanner = 0;

  // A fixed starfield for the backdrop, drawn with a parallax offset from the scroll.
  const stars = [];
  {
    let seed = 1234567;
    const next = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let index = 0; index < 90; index += 1) {
      stars.push({ x: next() * FIELD.width, y: next() * FIELD.height, size: 1 + next() * 2, twinkle: next() * Math.PI * 2 });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackdrop(state, now) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars drift slowly against the scroll for depth.
    const offset = (state.scroll * 0.25) % FIELD.width;
    for (const star of stars) {
      const sx = (star.x - offset + FIELD.width) % FIELD.width;
      const alpha = 0.35 + 0.3 * Math.sin(now / 700 + star.twinkle);
      context.globalAlpha = Math.max(0.1, alpha);
      context.fillStyle = '#cdd6ff';
      context.fillRect(sx, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  /** The tunnel walls, drawn as runs between the gaps on each surface. */
  function drawWalls(state) {
    for (const side of [1, -1]) {
      const top = side === 1 ? FIELD.floorY : 0;
      const bottom = side === 1 ? FIELD.height : FIELD.ceilingY;
      const gaps = [];
      for (const feature of state.features) {
        if (feature.active && feature.kind === KIND_GAP && feature.side === side) {
          gaps.push([feature.x - state.scroll, feature.x + feature.width - state.scroll]);
        }
      }
      gaps.sort((a, b) => a[0] - b[0]);
      let cursor = -40;
      for (const [start, end] of gaps) {
        if (start > cursor) {
          context.fillStyle = PALETTE.tunnel;
          context.fillRect(cursor, top, start - cursor, bottom - top);
        }
        cursor = Math.max(cursor, end);
      }
      if (cursor < FIELD.width + 40) {
        context.fillStyle = PALETTE.tunnel;
        context.fillRect(cursor, top, FIELD.width + 40 - cursor, bottom - top);
      }
      // The lit edge line along the surface, broken at the same gaps.
      context.fillStyle = PALETTE.floorLine;
      cursor = -40;
      for (const [start, end] of gaps) {
        if (start > cursor) context.fillRect(cursor, side === 1 ? FIELD.floorY : FIELD.ceilingY - 5, start - cursor, 5);
        cursor = Math.max(cursor, end);
      }
      if (cursor < FIELD.width + 40) {
        context.fillRect(cursor, side === 1 ? FIELD.floorY : FIELD.ceilingY - 5, FIELD.width + 40 - cursor, 5);
      }
      // Warning chevrons at each gap's edge, so a hole is never a surprise.
      context.fillStyle = PALETTE.danger;
      for (const [start, end] of gaps) {
        if (end < -20 || start > FIELD.width + 20) continue;
        context.beginPath();
        context.moveTo(start - 14, side === 1 ? FIELD.floorY - 16 : FIELD.ceilingY + 16);
        context.lineTo(start, side === 1 ? FIELD.floorY : FIELD.ceilingY);
        context.lineTo(start - 14, side === 1 ? FIELD.floorY : FIELD.ceilingY);
        context.closePath();
        context.fill();
        context.beginPath();
        context.moveTo(end + 14, side === 1 ? FIELD.floorY - 16 : FIELD.ceilingY + 16);
        context.lineTo(end, side === 1 ? FIELD.floorY : FIELD.ceilingY);
        context.lineTo(end + 14, side === 1 ? FIELD.floorY : FIELD.ceilingY);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawSpikes(state) {
    for (const feature of state.features) {
      if (!feature.active || feature.kind !== KIND_SPIKES) continue;
      const x0 = feature.x - state.scroll;
      const x1 = x0 + feature.width;
      if (x1 < -20 || x0 > FIELD.width + 20) continue;
      const base = feature.side === 1 ? FIELD.floorY : FIELD.ceilingY;
      const tip = feature.side === 1 ? FIELD.floorY - 34 : FIELD.ceilingY + 34;
      const teeth = Math.max(2, Math.round(feature.width / 26));
      const step = feature.width / teeth;
      context.fillStyle = PALETTE.spike;
      context.beginPath();
      context.moveTo(x0, base);
      for (let tooth = 0; tooth < teeth; tooth += 1) {
        context.lineTo(x0 + step * (tooth + 0.5), tip);
        context.lineTo(x0 + step * (tooth + 1), base);
      }
      context.closePath();
      context.fill();
      context.strokeStyle = PALETTE.spikeEdge;
      context.lineWidth = 2;
      context.stroke();
    }
  }

  function drawOrbs(state, now) {
    for (const feature of state.features) {
      if (!feature.active || (feature.kind !== KIND_ORB && feature.kind !== KIND_RISK_ORB)) continue;
      const x = feature.x - state.scroll;
      if (x < -30 || x > FIELD.width + 30) continue;
      const risk = feature.kind === KIND_RISK_ORB;
      const pulse = 1 + 0.12 * Math.sin(now / 180 + feature.x);
      const radius = ORB.radius * pulse;
      context.fillStyle = risk ? PALETTE.riskOrb : PALETTE.orb;
      context.beginPath();
      context.arc(x, feature.y, radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.85)';
      context.beginPath();
      context.arc(x - radius * 0.3, feature.y - radius * 0.3, radius * 0.35, 0, Math.PI * 2);
      context.fill();
      if (risk) {
        context.strokeStyle = PALETTE.riskOrb;
        context.lineWidth = 2;
        context.globalAlpha = 0.6 + 0.4 * Math.sin(now / 120);
        context.beginPath();
        context.arc(x, feature.y, radius + 8, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 1;
      }
    }
  }

  function drawRunner(state, now) {
    const runner = state.runner;
    // A comet streak behind the runner: longer when it is flipping.
    const stretch = 1 + Math.min(1.6, Math.abs(runner.vy) / 500);
    const gradient = context.createLinearGradient(RUNNER_X - 90, 0, RUNNER_X + 30, 0);
    gradient.addColorStop(0, 'rgba(255,122,26,0)');
    gradient.addColorStop(1, 'rgba(255,122,26,0.55)');
    context.fillStyle = gradient;
    context.beginPath();
    context.ellipse(RUNNER_X - 34, runner.y, 56, 12 * stretch, 0, 0, Math.PI * 2);
    context.fill();
    // Blink while invulnerable after a lost life: hidden on every other tenth of a second.
    if (runner.invulnerable === 0 || Math.floor(now / 100) % 2 === 1) {
      context.fillStyle = PALETTE.runner;
      context.beginPath();
      context.arc(RUNNER_X, runner.y, 20, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.runnerCore;
      context.beginPath();
      context.arc(RUNNER_X, runner.y, 11, 0, Math.PI * 2);
      context.fill();
      // A visor that points along the gravity: the eye knows which way is down.
      context.fillStyle = '#1b1440';
      context.beginPath();
      context.arc(RUNNER_X + 6, runner.y + runner.gravity * 7, 5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      context.fillStyle = particle.color;
      context.fillRect(particle.x - state.scroll, particle.y - particle.size / 2, particle.size, particle.size);
    }
    context.globalAlpha = 1;
  }

  function drawFloaters(state) {
    context.textBaseline = 'alphabetic';
    for (const item of state.floaters) {
      if (!item.active) continue;
      context.globalAlpha = Math.min(1, item.life);
      // Never drift up into the HUD: the score lives above y=100.
      text(item.text, item.x - state.scroll, Math.max(item.y, 130), 24, '#ffffff', 'center');
    }
    context.globalAlpha = 1;
  }

  function drawHud(state, best) {
    context.textBaseline = 'top';
    text(waveLabel(state.wave), 24, 18, 26, PALETTE.text, 'left');
    text(bestLabel(best), 24, 50, 18, PALETTE.muted, 'left');
    text(scoreLabel(Math.floor(state.score)), FIELD.width / 2, 12, 34, PALETTE.text, 'center');
    if (state.multiplier > 1) {
      text(multiLabel(state.multiplier), FIELD.width / 2 + 150, 18, 26, PALETTE.orb, 'left');
    }
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('LIVES', firstLife - 14, 20, 22, PALETTE.muted, 'right');
    for (let life = 0; life < LIVES; life += 1) {
      context.fillStyle = life < state.lives ? PALETTE.runner : 'rgba(255,255,255,0.12)';
      context.beginPath();
      context.arc(
        firstLife + life * (LIFE_SIZE + LIFE_GAP) + LIFE_SIZE / 2,
        24 + LIFE_SIZE / 2, LIFE_SIZE / 2, 0, Math.PI * 2,
      );
      context.fill();
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(4,6,16,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 52, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.orb, 'center');
  }

  const TITLE_LINES = [
    'Ride the floor or the ceiling. Flip gravity to stay alive.',
    'SPACE or CLICK flips. Grab gold orbs, risk the pink ones.',
    'Spikes and gaps end a run. Three lives. How far can you ride?',
    '',
  ];
  const PAUSED_LINES = ['The tunnel waits for you.'];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, now) {
    if (state.wave !== lastWave) {
      lastWave = state.wave;
      waveBanner = 1.6;
    }
    if (waveBanner > 0) waveBanner -= 1 / 60;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop(state, now);
    drawWalls(state);
    drawSpikes(state);
    drawOrbs(state, now);
    drawRunner(state, now);
    drawParticles(state);
    drawFloaters(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = bestLabel(best);
      drawPanel('FLIPLINE', TITLE_LINES, 'Press SPACE or CLICK to ride');
      return;
    }
    drawHud(state, best);
    if (waveBanner > 0 && screen === SCREEN_PLAY) {
      context.globalAlpha = Math.min(1, waveBanner);
      context.textBaseline = 'alphabetic';
      text(waveLabel(state.wave), FIELD.width / 2, 190, 56, PALETTE.good, 'center');
      context.globalAlpha = 1;
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const reason = state.deathReason === DEATH_GAP
        ? 'You fell through a gap in the tunnel.'
        : 'The spikes got you.';
      drawPanel('GAME OVER', [reason, finalLabel(Math.floor(state.score)), bestLabel(best)],
        'Press SPACE or CLICK to ride again', PALETTE.danger);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
