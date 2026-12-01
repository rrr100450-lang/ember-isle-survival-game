// The screenshot scenes behind ?shot=day|night|build|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot, so the frame is what real play looks like and the same
// seed always gives the same frame.
//
// day:   morning, the autopilot chops the nearest tree and mines a rock.
// night: nightfall, three wolves closing in on a player by a lit campfire.
// build: late afternoon camp — campfire, walls and workbench already raised.
// end:   a lone player with low health is caught by wolves at night: game over.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const SAMPLE = STEP;

function autopilotGather(world) {
  const s = world.state;
  const p = s.player;
  let target = null;
  let best = Infinity;
  for (const r of s.resources) {
    const d = (r.x - p.x) ** 2 + (r.y - p.y) ** 2;
    if (d < best) { best = d; target = r; }
  }
  if (!target) return { mx: 0, my: 0, gather: false, attack: false, eat: false, build: null, selectBuild: null };
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy);
  const reach = target.radius + 62;
  if (d > reach) {
    return { mx: dx / d, my: dy / d, gather: false, attack: false, eat: false, build: null, selectBuild: null };
  }
  return { mx: 0, my: 0, gather: true, attack: false, eat: false, build: null, selectBuild: null };
}

function autopilotNight(world) {
  const s = world.state;
  const p = s.player;
  // Run to the campfire and hold there: the wolves close in and pace around
  // the firelight, which is exactly the shot we want — no fighting, so the
  // threat is still on screen at capture time.
  let fire = null;
  for (const b of s.buildings) if (b.kind === 'campfire') fire = b;
  if (fire) {
    const dx = fire.x - p.x;
    const dy = fire.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 70) return { mx: dx / d, my: dy / d, gather: false, attack: false, eat: false, build: null, selectBuild: null };
  }
  return { mx: 0, my: 0, gather: false, attack: false, eat: false, build: null, selectBuild: null };
}

function autopilotStill() {
  return { mx: 0, my: 0, gather: false, attack: false, eat: false, build: null, selectBuild: null };
}

/** Set `world` to the named scene and return the screen to draw and the best score. */
export function stageShot(name, world) {
  const s = world.state;
  const p = s.player;
  if (name === 'night') {
    world.reset();
    s.timeOfDay = 0.58; // late dusk: night (and the wolves) arrive a few steps in
    s.inv = { wood: 8, stone: 5, berry: 4 };
    p.x = 1280;
    p.y = 800;
    // A campfire already burning, the player sheltering beside it.
    s.buildings.push({ kind: 'campfire', x: p.x + 70, y: p.y - 30, hp: 999, lit: true, phase: 0.5 });
    s.buildings.push({ kind: 'wall', x: p.x - 90, y: p.y - 70, hp: 60, lit: false, phase: 0 });
    // 12 s: wolves spawn as night falls (~3 s in), close in and reach the fire.
    for (let i = 0; i < 720; i += 1) world.step(SAMPLE, autopilotNight(world));
    return { screen: SCREEN_PLAY, best: 145 };
  }
  if (name === 'build') {
    world.reset();
    s.timeOfDay = 0.42; // golden late afternoon
    s.day = 2;
    s.score = 320;
    s.gathered = 14;
    s.built = 3;
    s.inv = { wood: 12, stone: 9, berry: 6 };
    p.x = 1280;
    p.y = 800;
    s.buildings.push({ kind: 'campfire', x: p.x, y: p.y - 60, hp: 999, lit: true, phase: 0.2 });
    s.buildings.push({ kind: 'workbench', x: p.x - 90, y: p.y + 30, hp: 999, lit: false, phase: 0 });
    s.buildings.push({ kind: 'wall', x: p.x + 90, y: p.y + 20, hp: 60, lit: false, phase: 0 });
    s.buildings.push({ kind: 'wall', x: p.x + 90, y: p.y - 80, hp: 60, lit: false, phase: 0 });
    s.buildings.push({ kind: 'wall', x: p.x - 90, y: p.y - 70, hp: 60, lit: false, phase: 0 });
    s.message = 'Day 2 — campfire, walls and workbench: your camp is taking shape.';
    s.messageTime = 6;
    for (let i = 0; i < 120; i += 1) world.step(SAMPLE, autopilotStill());
    return { screen: SCREEN_PLAY, best: 320 };
  }
  if (name === 'end') {
    world.reset();
    s.timeOfDay = 0.58; // late dusk: the wolves spawn as night falls
    s.day = 2;
    s.score = 210;
    s.gathered = 9;
    s.kills = 1;
    p.hp = 24;
    p.hunger = 12;
    p.x = 1280;
    p.y = 800;
    // No fire, no walls: the pilot stands still and the wolves close in.
    for (let i = 0; i < 60 * 40; i += 1) {
      world.step(SAMPLE, autopilotStill());
      if (s.over) break;
    }
    return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY, best: 210 };
  }
  // Default: 'day' (and any unknown name) — morning play: the autopilot has
  // already chopped a tree and mined a rock, HUD and island in full daylight.
  world.reset();
  s.timeOfDay = 0.18;
  for (let i = 0; i < 60 * 24; i += 1) world.step(SAMPLE, autopilotGather(world));
  return { screen: SCREEN_PLAY, best: 0 };
}
