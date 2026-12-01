// The island simulation: fixed 1/60 s steps, no rendering here.
// State is plain data so the screenshot stager can drive it with scripted input.
//
// Rules in one place:
//  - Day/night: timeOfDay 0..1 over DAY_SECONDS. Wolves spawn at nightfall.
//  - Gather: stand by a tree / rock / berry bush and hold the gather key (or click
//    it). Trees give wood, rocks stone, bushes berries. A node has 3 hits.
//  - Hunger drains constantly; at 0, health drains. Eat a berry (Q) to recover.
//  - Build with 1/2/3: campfire (light + heals nearby + keeps wolves off),
//    wooden wall (blocks wolves), workbench (+25 score, a shelter milestone).
//  - Wolves chase the player at night and bite. Swing the axe (Space / click)
//    to fight back. Survive 3 nights: wake on day 4 and you win.
import { BERRY_FOOD, BERRY_HEAL, BUILD, COSTS, DAY_SECONDS, PLAYER, SCORE, WIN_DAY, WOLF, WORLD } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_OVER = 1;
export const EVENT_WIN = 2;
export const EVENT_HIT = 4;

const TAU = Math.PI * 2;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const state = {
    seed: 0,
    day: 1,
    timeOfDay: 0.08, // morning
    time: 0,
    score: 0,
    kills: 0,
    gathered: 0,
    built: 0,
    over: false,
    won: false,
    // Last thing that happened, for the toast line.
    message: '',
    messageTime: 0,
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2,
      hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
      faceX: 0, faceY: 1, moving: false,
      swing: 0, swingAngle: 0, gather: 0, invulnerable: 0,
    },
    inv: { wood: 0, stone: 0, berry: 2 },
    selectedBuild: 'campfire',
    resources: [],
    buildings: [],
    wolves: [],
    particles: [],
    floaters: [],
  };

  function scatter(count, kind, minR, maxR) {
    for (let i = 0; i < count; i += 1) {
      let x = 0;
      let y = 0;
      let ok = false;
      for (let tries = 0; tries < 24 && !ok; tries += 1) {
        x = 120 + random() * (WORLD.width - 240);
        y = 120 + random() * (WORLD.height - 240);
        ok = dist2(x, y, WORLD.width / 2, WORLD.height / 2) > 220 * 220;
        if (ok) {
          for (const r of state.resources) {
            if (dist2(x, y, r.x, r.y) < 90 * 90) { ok = false; break; }
          }
        }
        // Keep the pond (south-west) clear of nodes.
        if (ok && dist2(x, y, 480, 1180) < 300 * 300) ok = false;
      }
      if (!ok) continue;
      state.resources.push({
        kind, x, y,
        radius: minR + random() * (maxR - minR),
        hits: 3, maxHits: 3, shake: 0, phase: random() * TAU,
      });
    }
  }

  function reset() {
    state.day = 1;
    state.timeOfDay = 0.08;
    state.time = 0;
    state.score = 0;
    state.kills = 0;
    state.gathered = 0;
    state.built = 0;
    state.over = false;
    state.won = false;
    state.message = 'Day 1 — gather wood, stone and berries before dark.';
    state.messageTime = 6;
    state.player.x = WORLD.width / 2;
    state.player.y = WORLD.height / 2;
    state.player.hp = PLAYER.maxHp;
    state.player.hunger = PLAYER.maxHunger;
    state.player.faceX = 0;
    state.player.faceY = 1;
    state.player.swing = 0;
    state.player.gather = 0;
    state.player.invulnerable = 0;
    state.inv = { wood: 0, stone: 0, berry: 2 };
    state.selectedBuild = 'campfire';
    state.resources = [];
    state.buildings = [];
    state.wolves = [];
    state.particles = [];
    state.floaters = [];
    scatter(26, 'tree', 20, 26);
    scatter(14, 'rock', 18, 24);
    scatter(12, 'bush', 16, 20);
  }

  function say(text, seconds = 4) {
    state.message = text;
    state.messageTime = seconds;
  }

  function floater(x, y, text, color) {
    state.floaters.push({ x, y, text, color, life: 1.2 });
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = random() * TAU;
      const s = 40 + random() * 120;
      state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + random() * 0.3, color });
    }
  }

  /** 0 = full day, 1 = full night, for light and overlays. */
  function darkness() {
    const t = state.timeOfDay;
    if (t < 0.55) return 0;
    if (t < 0.65) return (t - 0.55) / 0.1; // dusk
    if (t < 0.95) return 1; // night
    return 1 - (t - 0.95) / 0.05; // dawn
  }

  function isNight() {
    return darkness() > 0.6;
  }

  // In range when the player's edge is within maxDist of the node's edge:
  // a big tree can be gathered from farther away than a small bush.
  function nearestResource(x, y, maxDist) {
    let best = null;
    let bestD = Infinity;
    for (const r of state.resources) {
      const d = Math.sqrt(dist2(x, y, r.x, r.y)) - r.radius;
      if (d < maxDist && d < bestD) { best = r; bestD = d; }
    }
    return best;
  }

  function canAfford(kind) {
    const c = COSTS[kind];
    return state.inv.wood >= c.wood && state.inv.stone >= c.stone;
  }

  function tryBuild(kind) {
    const c = COSTS[kind];
    if (!canAfford(kind)) {
      say(`Need ${c.wood} wood${c.stone ? ` and ${c.stone} stone` : ''} for a ${kind}. Gather more!`, 3);
      return false;
    }
    const p = state.player;
    // Try the facing spot first, then around the player: after a campfire goes
    // up in front of you, the next build should land beside it, not fail.
    const angles = [Math.atan2(p.faceY, p.faceX)];
    for (let i = 1; i < 8; i += 1) angles.push(angles[0] + (i * Math.PI) / 4);
    let spot = null;
    for (const a of angles) {
      const bx = p.x + Math.cos(a) * 64;
      const by = p.y + Math.sin(a) * 64;
      if (bx < 60 || bx > WORLD.width - 60 || by < 60 || by > WORLD.height - 60) continue;
      if (state.buildings.some((b) => dist2(bx, by, b.x, b.y) < 70 * 70)) continue;
      spot = { x: bx, y: by };
      break;
    }
    if (!spot) {
      say('No room to build here — step away from your buildings.', 3);
      return false;
    }
    const { x: bx, y: by } = spot;
    state.inv.wood -= c.wood;
    state.inv.stone -= c.stone;
    state.buildings.push({ kind, x: bx, y: by, hp: kind === 'wall' ? 60 : 999, lit: kind === 'campfire', phase: random() * TAU });
    state.built += 1;
    state.score += SCORE.perBuild;
    burst(bx, by, '#ffd23c', 10);
    say(kind === 'campfire' ? 'Campfire built! Its light keeps wolves back and heals you nearby.'
      : kind === 'wall' ? 'Wooden wall raised — wolves cannot pass it.'
      : 'Workbench built! A real camp takes shape. (+25)', 4);
    return true;
  }

  function eatBerry() {
    if (state.inv.berry <= 0) { say('No berries left — pick some from the bushes.', 3); return; }
    if (state.player.hunger >= PLAYER.maxHunger && state.player.hp >= PLAYER.maxHp) {
      say('Already full and healthy.', 2);
      return;
    }
    state.inv.berry -= 1;
    state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + BERRY_FOOD);
    state.player.hp = Math.min(PLAYER.maxHp, state.player.hp + BERRY_HEAL);
    floater(state.player.x, state.player.y - 26, `+${BERRY_FOOD} food`, '#7ddb6a');
    burst(state.player.x, state.player.y, '#c94f6d', 6);
  }

  function swingAxe() {
    const p = state.player;
    if (p.swing > 0) return;
    p.swing = PLAYER.swingSeconds;
    p.swingAngle = Math.atan2(p.faceY, p.faceX);
    // Hit every wolf in the swing arc.
    for (const w of state.wolves) {
      const d = Math.sqrt(dist2(p.x, p.y, w.x, w.y));
      if (d > PLAYER.swingRange + w.radius) continue;
      const ang = Math.atan2(w.y - p.y, w.x - p.x);
      let diff = Math.abs(ang - p.swingAngle);
      if (diff > Math.PI) diff = TAU - diff;
      if (diff > 1.1) continue;
      w.hp -= PLAYER.swingDamage;
      burst(w.x, w.y, '#ff5a4e', 8);
      floater(w.x, w.y - 20, `-${PLAYER.swingDamage}`, '#ff8a7a');
      if (w.hp <= 0) {
        w.dead = true;
        state.kills += 1;
        state.score += SCORE.perKill;
        state.inv.berry += 1; // wolves drop a snack: the island provides.
        floater(w.x, w.y - 34, 'Wolf down! +25  +1 berry', '#ffd23c');
      }
    }
  }

  function spawnWolf() {
    const p = state.player;
    const angle = random() * TAU;
    const r = 520 + random() * 160;
    const x = Math.min(WORLD.width - 40, Math.max(40, p.x + Math.cos(angle) * r));
    const y = Math.min(WORLD.height - 40, Math.max(40, p.y + Math.sin(angle) * r));
    const hpScale = 1 + (state.day - 1) * 0.25;
    state.wolves.push({
      x, y, hp: WOLF.hp * hpScale, maxHp: WOLF.hp * hpScale,
      radius: WOLF.radius, cooldown: 0, howl: 0.4 + random() * 0.4, flash: 0,
    });
  }

  function step(dt, input) {
    if (state.over || state.won) return EVENT_NONE;
    const p = state.player;
    const prevDay = state.day;
    const prevNight = isNight();

    // --- clock ---
    state.time += dt;
    state.timeOfDay += dt / DAY_SECONDS;
    if (state.timeOfDay >= 1) {
      state.timeOfDay -= 1;
      state.day += 1;
      state.score += SCORE.perDay;
      if (state.day >= WIN_DAY) {
        state.won = true;
        state.score += 200;
        return EVENT_WIN;
      }
      say(`Day ${state.day} — you survived the night! (+100)`, 5);
    }
    const night = isNight();
    if (night && !prevNight) {
      const count = 2 + state.day;
      for (let i = 0; i < count; i += 1) spawnWolf();
      say(`Night ${state.day} falls… ${count} wolves are hunting! Stay near the fire!`, 5);
    }
    if (state.messageTime > 0) state.messageTime -= dt;

    // --- movement ---
    let mx = input.mx || 0;
    let my = input.my || 0;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    p.moving = len > 0.05;
    if (p.moving) {
      p.faceX = mx / (len || 1);
      p.faceY = my / (len || 1);
      p.x += mx * PLAYER.speed * dt;
      p.y += my * PLAYER.speed * dt;
    }
    p.x = Math.min(WORLD.width - 30, Math.max(30, p.x));
    p.y = Math.min(WORLD.height - 30, Math.max(30, p.y));
    // Solid obstacles: resources and buildings push the player out.
    const solids = [];
    for (const r of state.resources) solids.push({ x: r.x, y: r.y, radius: r.radius * 0.55 });
    for (const b of state.buildings) solids.push({ x: b.x, y: b.y, radius: BUILD[b.kind].radius * 0.8 });
    for (const s of solids) {
      const d = Math.sqrt(dist2(p.x, p.y, s.x, s.y));
      const min = s.radius + PLAYER.radius * 0.7;
      if (d > 0 && d < min) {
        p.x = s.x + ((p.x - s.x) / d) * min;
        p.y = s.y + ((p.y - s.y) / d) * min;
      }
    }

    // --- gather ---
    const target = nearestResource(p.x, p.y, 78);
    if (input.gather && target) {
      p.gather += dt;
      target.shake = 0.12;
      if (p.gather >= PLAYER.gatherSeconds) {
        p.gather = 0;
        target.hits -= 1;
        const gain = target.kind === 'tree' ? 'wood' : target.kind === 'rock' ? 'stone' : 'berry';
        const amount = gain === 'berry' ? 2 : 1;
        state.inv[gain] += amount;
        state.gathered += 1;
        state.score += SCORE.perGather;
        burst(target.x, target.y, gain === 'wood' ? '#8a6a42' : gain === 'stone' ? '#b9b9c0' : '#c94f6d', 8);
        floater(target.x, target.y - 30, `+${amount} ${gain}`, '#ffffff');
        if (target.hits <= 0) {
          const idx = state.resources.indexOf(target);
          if (idx >= 0) state.resources.splice(idx, 1);
          burst(target.x, target.y, '#ffffff', 12);
        }
      }
    } else {
      p.gather = 0;
    }
    for (const r of state.resources) if (r.shake > 0) r.shake -= dt;

    // --- actions ---
    if (input.attack) swingAxe();
    if (input.eat) eatBerry();
    if (input.build) tryBuild(input.build);
    if (input.selectBuild) state.selectedBuild = input.selectBuild;
    if (p.swing > 0) p.swing -= dt;
    if (p.invulnerable > 0) p.invulnerable -= dt;

    // --- hunger / health ---
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerPerSecond * dt);
    let nearFire = false;
    for (const b of state.buildings) {
      if (b.kind === 'campfire' && dist2(p.x, p.y, b.x, b.y) < BUILD.campfire.healRadius * BUILD.campfire.healRadius) nearFire = true;
    }
    if (p.hunger <= 0) {
      p.hp -= PLAYER.starveHpPerSecond * dt;
      if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) floater(p.x, p.y - 30, 'Starving!', '#ff8a7a');
    } else if (nearFire && p.hp < PLAYER.maxHp) {
      p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.campfireHealPerSecond * dt);
    }

    // --- wolves ---
    let events = EVENT_NONE;
    for (const w of state.wolves) {
      if (w.dead) continue;
      if (w.howl > 0) w.howl -= dt;
      if (w.flash > 0) w.flash -= dt;
      if (w.cooldown > 0) w.cooldown -= dt;
      const d = Math.sqrt(dist2(p.x, p.y, w.x, w.y));
      // Keep out of campfire light.
      let tx = p.x;
      let ty = p.y;
      for (const b of state.buildings) {
        if (b.kind !== 'campfire') continue;
        const bd = Math.sqrt(dist2(w.x, w.y, b.x, b.y));
        if (bd < WOLF.campfireKeepOut) {
          const push = (WOLF.campfireKeepOut - bd) / WOLF.campfireKeepOut;
          tx = w.x + ((w.x - b.x) / (bd || 1)) * push * 200;
          ty = w.y + ((w.y - b.y) / (bd || 1)) * push * 200;
        }
      }
      const dx = tx - w.x;
      const dy = ty - w.y;
      const dl = Math.hypot(dx, dy) || 1;
      const speed = WOLF.speed * (0.9 + state.day * 0.06);
      w.x += (dx / dl) * speed * dt;
      w.y += (dy / dl) * speed * dt;
      // Walls block wolves.
      for (const b of state.buildings) {
        if (b.kind !== 'wall') continue;
        const wd = Math.sqrt(dist2(w.x, w.y, b.x, b.y));
        const min = BUILD.wall.radius + w.radius;
        if (wd > 0 && wd < min) {
          w.x = b.x + ((w.x - b.x) / wd) * min;
          w.y = b.y + ((w.y - b.y) / wd) * min;
          if (w.cooldown <= 0) {
            b.hp -= 12 * dt * 60 * 0.016;
            if (b.hp <= 0) {
              b.broken = true;
              burst(b.x, b.y, '#8a6a42', 14);
              say('A wolf smashed through your wall!', 4);
            }
          }
        }
      }
      // Bite.
      if (d < WOLF.attackRange + w.radius && w.cooldown <= 0 && p.invulnerable <= 0) {
        p.hp -= WOLF.damage;
        p.invulnerable = PLAYER.invulnerableSeconds;
        w.cooldown = WOLF.attackCooldown;
        burst(p.x, p.y, '#ff5a4e', 10);
        floater(p.x, p.y - 30, `-${WOLF.damage} HP`, '#ff8a7a');
        events |= EVENT_HIT;
      }
    }
    state.wolves = state.wolves.filter((w) => !w.dead);
    state.buildings = state.buildings.filter((b) => !b.broken);

    // Night spawns keep pressure: one more wolf halfway through the night.
    if (night && state.wolves.length < 1 + state.day && Math.random() < 0) { /* reserved */ }

    // --- particles / floaters ---
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const f of state.floaters) {
      f.y -= 26 * dt;
      f.life -= dt;
    }
    state.floaters = state.floaters.filter((f) => f.life > 0);

    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step, darkness, isNight, canAfford, nearestResource };
}
