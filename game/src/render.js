// Canvas renderer for Ember Isle: terrain, island, actors, light and HUD.
// Everything is drawn with canvas primitives — no images, no network.
import { BUILD, FONT, PALETTE, VIEW, WOLF, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const darkCanvas = document.createElement('canvas');
  const darkCtx = darkCanvas.getContext('2d');
  // Deterministic grass tufts, so the island looks the same every run.
  const tufts = [];
  let s = 1234567;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = 0; i < 420; i += 1) {
    tufts.push({ x: rnd() * WORLD.width, y: rnd() * WORLD.height, r: 2 + rnd() * 4, c: rnd() });
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    darkCanvas.width = canvas.width;
    darkCanvas.height = canvas.height;
    ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
    darkCtx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function camera(state) {
    const p = state.player;
    // Integer camera: fractional offsets leave seams between terrain tiles.
    return {
      x: Math.round(clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width)),
      y: Math.round(clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height)),
    };
  }

  function drawTerrain(cam) {
    // Grass base with a checker of two greens.
    const tile = 160;
    for (let ty = 0; ty < WORLD.height / tile; ty += 1) {
      for (let tx = 0; tx < WORLD.width / tile; tx += 1) {
        ctx.fillStyle = (tx + ty) % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
        ctx.fillRect(tx * tile - cam.x, ty * tile - cam.y, tile, tile);
      }
    }
    // Sandy shore ring.
    ctx.strokeStyle = PALETTE.sand;
    ctx.lineWidth = 46;
    ctx.strokeRect(23 - cam.x, 23 - cam.y, WORLD.width - 46, WORLD.height - 46);
    // Pond (south-west), with a sandy rim.
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath();
    ctx.ellipse(480 - cam.x, 1180 - cam.y, 250, 185, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.ellipse(480 - cam.x, 1180 - cam.y, 222, 158, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.beginPath();
    ctx.ellipse(470 - cam.x, 1185 - cam.y, 150, 100, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // Grass tufts.
    for (const t of tufts) {
      const sx = t.x - cam.x;
      const sy = t.y - cam.y;
      if (sx < -10 || sx > VIEW.width + 10 || sy < -10 || sy > VIEW.height + 10) continue;
      ctx.strokeStyle = t.c < 0.5 ? PALETTE.grassC : PALETTE.grassB;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 3, sy - t.r * 2);
      ctx.moveTo(sx + 2, sy);
      ctx.lineTo(sx + 3, sy - t.r * 2);
      ctx.stroke();
    }
  }

  function drawResource(r, time, cam) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    const shake = r.shake > 0 ? Math.sin(time * 60) * 3 : 0;
    if (r.kind === 'tree') {
      ctx.fillStyle = PALETTE.treeTrunk;
      ctx.fillRect(x - 5 + shake, y - 6, 10, 22);
      ctx.fillStyle = PALETTE.treeLeaf;
      ctx.beginPath();
      ctx.arc(x + shake, y - 22, r.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.treeLeaf2;
      ctx.beginPath();
      ctx.arc(x - 8 + shake, y - 32, r.radius * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5da244';
      ctx.beginPath();
      ctx.arc(x + 9 + shake, y - 30, r.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (r.kind === 'rock') {
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.arc(x + 3 + shake, y + 4, r.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.arc(x + shake, y, r.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a9a9b2';
      ctx.beginPath();
      ctx.arc(x - 6 + shake, y - 7, r.radius * 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = PALETTE.bush;
      ctx.beginPath();
      ctx.arc(x + shake, y, r.radius, 0, Math.PI * 2);
      ctx.arc(x - 12 + shake, y + 5, r.radius * 0.6, 0, Math.PI * 2);
      ctx.arc(x + 12 + shake, y + 5, r.radius * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < 5; i += 1) {
        const a = r.phase + (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r.radius * 0.55 + shake, y + Math.sin(a) * r.radius * 0.45, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Remaining hits as small pips.
    if (r.hits < r.maxHits) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < r.hits; i += 1) {
        ctx.beginPath();
        ctx.arc(x - 8 + i * 8, y - r.radius - 12, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawBuilding(b, time, cam) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    if (b.kind === 'campfire') {
      ctx.fillStyle = '#5b5b60';
      ctx.beginPath();
      ctx.arc(x - 12, y + 8, 9, 0, Math.PI * 2);
      ctx.arc(x + 12, y + 8, 9, 0, Math.PI * 2);
      ctx.arc(x, y + 12, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 16, y + 10);
      ctx.lineTo(x + 16, y + 2);
      ctx.moveTo(x + 16, y + 10);
      ctx.lineTo(x - 16, y + 2);
      ctx.stroke();
      const flick = Math.sin(time * 9 + b.phase) * 4 + Math.sin(time * 23) * 2;
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(x - 11, y + 4);
      ctx.quadraticCurveTo(x - 6, y - 22 - flick, x, y - 30 - flick);
      ctx.quadraticCurveTo(x + 6, y - 22 - flick, x + 11, y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 4);
      ctx.quadraticCurveTo(x - 3, y - 12, x, y - 18);
      ctx.quadraticCurveTo(x + 3, y - 12, x + 6, y + 4);
      ctx.closePath();
      ctx.fill();
    } else if (b.kind === 'wall') {
      ctx.fillStyle = PALETTE.wall;
      roundRect(ctx, x - 26, y - 14, 52, 28, 6);
      ctx.fill();
      ctx.fillStyle = '#a97e4f';
      for (let i = -1; i <= 1; i += 1) {
        ctx.fillRect(x + i * 17 - 3, y - 20, 6, 40);
      }
      if (b.hp < 60) {
        ctx.fillStyle = '#e5534b';
        ctx.fillRect(x - 20, y - 30, 40 * (b.hp / 60), 4);
      }
    } else {
      ctx.fillStyle = PALETTE.bench;
      roundRect(ctx, x - 26, y - 12, 52, 24, 4);
      ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(x - 22, y + 12, 6, 12);
      ctx.fillRect(x + 16, y + 12, 6, 12);
      ctx.fillStyle = '#c9c9c9';
      ctx.fillRect(x - 12, y - 8, 14, 4);
      ctx.fillRect(x + 2, y - 2, 10, 4);
    }
  }

  function drawWolf(w, time, cam) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    const bob = Math.sin(time * 10 + w.x) * 2;
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = w.flash > 0 ? '#ff8a7a' : PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head toward the player side (left/right by x offset is enough at this scale).
    const hx = x + 18;
    ctx.beginPath();
    ctx.arc(hx, y - 2 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.moveTo(hx - 6, y - 10 + bob);
    ctx.lineTo(hx - 2, y - 18 + bob);
    ctx.lineTo(hx + 2, y - 10 + bob);
    ctx.moveTo(hx + 2, y - 10 + bob);
    ctx.lineTo(hx + 6, y - 18 + bob);
    ctx.lineTo(hx + 10, y - 10 + bob);
    ctx.fill();
    // Glowing eyes — the threat you spot first at night.
    ctx.fillStyle = '#ffdf3c';
    ctx.beginPath();
    ctx.arc(hx + 4, y - 4 + bob, 2.2, 0, Math.PI * 2);
    ctx.arc(hx + 8, y - 4 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - 18, y - 26, 36, 4);
      ctx.fillStyle = PALETTE.danger;
      ctx.fillRect(x - 18, y - 26, 36 * (w.hp / w.maxHp), 4);
    }
  }

  function drawPlayer(p, time, cam) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const blink = p.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
    if (blink) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const bob = p.moving ? Math.sin(time * 14) * 2 : Math.sin(time * 2) * 1;
    // Body.
    ctx.fillStyle = PALETTE.playerShirt;
    roundRect(ctx, x - 11, y - 6 + bob, 22, 20, 7);
    ctx.fill();
    // Head + straw hat.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(x, y - 14 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.ellipse(x, y - 20 + bob, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 7, y - 30 + bob, 14, 9);
    // Eyes look where you face.
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(x + p.faceX * 3 - 3.5, y - 15 + bob + p.faceY * 1.5, 1.8, 0, Math.PI * 2);
    ctx.arc(x + p.faceX * 3 + 3.5, y - 15 + bob + p.faceY * 1.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Axe swing arc.
    if (p.swing > 0) {
      const t = 1 - p.swing / 0.32;
      const a0 = p.swingAngle - 1.2 + t * 2.4;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, 52, a0 - 0.5, a0 + 0.5);
      ctx.stroke();
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a0) * 52, y + Math.sin(a0) * 52, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gather progress ring.
    if (p.gather > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y - 34, 12, -Math.PI / 2, -Math.PI / 2 + (p.gather / 0.45) * Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0) {
      roundRect(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, 4);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  }

  function drawHUD(state, darkness) {
    const p = state.player;
    // Top bar.
    ctx.fillStyle = PALETTE.hud;
    roundRect(ctx, 12, 12, 430, 64, 10);
    ctx.fill();
    bar(24, 22, 200, 18, p.hp / 100, PALETTE.hp, `♥ ${Math.ceil(p.hp)}`);
    bar(24, 46, 200, 18, p.hunger / 100, PALETTE.hunger, `🍖 ${Math.ceil(p.hunger)}`);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 15px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const tod = state.timeOfDay;
    const clock = tod < 0.55 ? '☀ Day' : tod < 0.65 ? '🌇 Dusk' : tod < 0.95 ? '🌙 Night' : '🌅 Dawn';
    ctx.fillText(`Day ${state.day}  ${clock}`, 240, 30);
    ctx.font = '14px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    const totalMin = Math.floor((tod * 24 + 6) % 24);
    ctx.fillText(`${String(totalMin).padStart(2, '0')}:00   Score ${state.score}`, 240, 52);

    // Score / best, top right.
    ctx.fillStyle = PALETTE.hud;
    roundRect(ctx, VIEW.width - 212, 12, 200, 64, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 15px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText(`Score  ${state.score}`, VIEW.width - 28, 30);
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`🐺 ${state.kills} down   🔨 ${state.built} built`, VIEW.width - 28, 52);

    // Toast message.
    if (state.messageTime > 0) {
      ctx.font = '15px ' + FONT;
      const w = ctx.measureText(state.message).width + 28;
      ctx.fillStyle = PALETTE.hud;
      roundRect(ctx, (VIEW.width - w) / 2, 88, w, 32, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'center';
      ctx.fillText(state.message, VIEW.width / 2, 105);
    }

    // Hotbar: inventory + build buttons.
    const slots = [
      { key: '', label: '🪵 Wood', n: state.inv.wood },
      { key: '', label: '🪨 Stone', n: state.inv.stone },
      { key: 'Q', label: '🫐 Berry', n: state.inv.berry },
      { key: '1', label: '🔥 Fire 5🪵3🪨', n: null, build: 'campfire' },
      { key: '2', label: '🧱 Wall 3🪵', n: null, build: 'wall' },
      { key: '3', label: '🛠 Bench 4🪵2🪨', n: null, build: 'workbench' },
    ];
    const sw = 108;
    const gap = 8;
    const totalW = slots.length * sw + (slots.length - 1) * gap;
    let sx = (VIEW.width - totalW) / 2;
    const sy = VIEW.height - 58;
    slots.forEach((s, i) => {
      const selected = s.build && state.selectedBuild === s.build;
      ctx.fillStyle = selected ? 'rgba(242, 201, 76, 0.9)' : PALETTE.hud;
      roundRect(ctx, sx, sy, sw, 46, 9);
      ctx.fill();
      ctx.strokeStyle = selected ? '#fff' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = selected ? 2.5 : 1;
      roundRect(ctx, sx, sy, sw, 46, 9);
      ctx.stroke();
      ctx.fillStyle = selected ? '#1a1a1a' : PALETTE.text;
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(s.label, sx + sw / 2, sy + 17);
      ctx.font = '13px ' + FONT;
      ctx.fillStyle = selected ? '#1a1a1a' : PALETTE.muted;
      ctx.fillText(s.n === null ? (s.key ? `press ${s.key}` : '') : `x ${s.n}${s.key ? `  [${s.key}]` : ''}`, sx + sw / 2, sy + 35);
      sx += sw + gap;
    });

    // Controls hint, left edge above the hotbar row so the two never overlap.
    ctx.fillStyle = 'rgba(16,20,26,0.6)';
    roundRect(ctx, 12, VIEW.height - 102, 330, 28, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12.5px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('WASD move · E gather · Space attack · Q eat · 1/2/3 build · P pause', 22, VIEW.height - 87);

    // Night danger banner.
    if (darkness > 0.6 && state.wolves.length > 0) {
      ctx.fillStyle = 'rgba(180,30,20,0.75)';
      roundRect(ctx, VIEW.width / 2 - 130, 128, 260, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(`⚠ ${state.wolves.length} wolf${state.wolves.length > 1 ? 'ves' : ''} hunting you!`, VIEW.width / 2, 143);
    }
  }

  function overlay(screen, state, best) {
    ctx.fillStyle = 'rgba(10, 14, 22, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = '#ffd23c';
      ctx.font = 'bold 64px ' + FONT;
      ctx.fillText('EMBER ISLE', VIEW.width / 2, 150);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '22px ' + FONT;
      ctx.fillText('余烬岛 · Survive 3 nights on a wild island', VIEW.width / 2, 205);
      ctx.font = '16px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      const lines = [
        'Gather wood, stone and berries by day — chop trees, mine rocks, pick bushes (E or click).',
        'Build a campfire (1), walls (2) and a workbench (3) before dark. Firelight keeps wolves away.',
        'At night the wolves come. Swing your axe (Space / click), eat berries (Q) to stay fed.',
        'Survive until the morning of Day 4 to win. If your health reaches zero, the island wins.',
      ];
      lines.forEach((l, i) => ctx.fillText(l, VIEW.width / 2, 258 + i * 28));
      ctx.fillStyle = '#ffd23c';
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillText('Press Space or click to start', VIEW.width / 2, 420);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '14px ' + FONT;
      ctx.fillText(`Best score: ${best}    ·    WASD / arrows to move · P to pause`, VIEW.width / 2, 458);
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 44px ' + FONT;
      ctx.fillText('Paused', VIEW.width / 2, 300);
      ctx.font = '18px ' + FONT;
      ctx.fillText('Press P or Space to keep surviving', VIEW.width / 2, 352);
    } else if (screen === SCREEN_OVER) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = 'bold 52px ' + FONT;
      ctx.fillText('THE ISLAND WINS', VIEW.width / 2, 250);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '20px ' + FONT;
      ctx.fillText(`You fell on Day ${state.day} — score ${state.score} (best ${best})`, VIEW.width / 2, 310);
      ctx.font = '16px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Gathered ${state.gathered} · built ${state.built} · wolves down ${state.kills}`, VIEW.width / 2, 346);
      ctx.fillStyle = '#ffd23c';
      ctx.font = 'bold 19px ' + FONT;
      ctx.fillText('Press Space or click to try again', VIEW.width / 2, 400);
    } else if (screen === SCREEN_WIN) {
      ctx.fillStyle = '#7ddb6a';
      ctx.font = 'bold 52px ' + FONT;
      ctx.fillText('YOU SURVIVED!', VIEW.width / 2, 250);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '20px ' + FONT;
      ctx.fillText(`Three nights on Ember Isle — score ${state.score} (best ${best})`, VIEW.width / 2, 310);
      ctx.font = '16px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Gathered ${state.gathered} · built ${state.built} · wolves down ${state.kills}`, VIEW.width / 2, 346);
      ctx.fillStyle = '#ffd23c';
      ctx.font = 'bold 19px ' + FONT;
      ctx.fillText('Press Space or click to play again', VIEW.width / 2, 400);
    }
  }

  function draw(state, screen, best, dark) {
    const cam = camera(state);
    const time = state.time;
    drawTerrain(cam);
    // Draw order: resources, buildings, wolves, player (y-sorted feel via fixed order is fine).
    for (const r of state.resources) drawResource(r, time, cam);
    for (const b of state.buildings) drawBuilding(b, time, cam);
    for (const w of state.wolves) drawWolf(w, time, cam);
    drawPlayer(state.player, time, cam);
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life * 2, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x - cam.x, pt.y - cam.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 14px ' + FONT;
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;

    // Day/night: sun & moon arc, dusk tint, night darkness with campfire light holes.
    const tod = state.timeOfDay;
    const sunA = Math.PI * (1 - tod); // rises left, sets right across the day
    const sunX = VIEW.width * 0.5 + Math.cos(sunA) * VIEW.width * 0.42;
    const sunY = 92 - Math.sin(sunA) * 62;
    if (dark < 0.9) {
      ctx.fillStyle = dark > 0 ? '#ff9a3c' : '#ffd23c';
      ctx.globalAlpha = 1 - dark;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = (1 - dark) * 0.35;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (dark > 0.1) {
      // Moon.
      ctx.fillStyle = '#e8e6d8';
      ctx.beginPath();
      ctx.arc(VIEW.width - 150, 80, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(8,12,34,0.55)';
      ctx.beginPath();
      ctx.arc(VIEW.width - 142, 74, 17, 0, Math.PI * 2);
      ctx.fill();
    }
    if (tod >= 0.55 && tod < 0.68) {
      ctx.fillStyle = PALETTE.dusk;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (dark > 0) {
      // Darkness lives on its own canvas so the light holes only cut the dark,
      // never the terrain underneath.
      darkCtx.clearRect(0, 0, VIEW.width, VIEW.height);
      darkCtx.fillStyle = `rgba(8, 12, 34, ${0.62 * dark})`;
      darkCtx.fillRect(0, 0, VIEW.width, VIEW.height);
      darkCtx.save();
      darkCtx.globalCompositeOperation = 'destination-out';
      for (const b of state.buildings) {
        if (b.kind !== 'campfire') continue;
        const g = darkCtx.createRadialGradient(b.x - cam.x, b.y - cam.y, 10, b.x - cam.x, b.y - cam.y, BUILD.campfire.light);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        darkCtx.fillStyle = g;
        darkCtx.beginPath();
        darkCtx.arc(b.x - cam.x, b.y - cam.y, BUILD.campfire.light, 0, Math.PI * 2);
        darkCtx.fill();
      }
      // A small halo around the player so you can always see yourself.
      const px = state.player.x - cam.x;
      const py = state.player.y - cam.y;
      const pg = darkCtx.createRadialGradient(px, py, 8, px, py, 110);
      pg.addColorStop(0, 'rgba(0,0,0,0.85)');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = pg;
      darkCtx.beginPath();
      darkCtx.arc(px, py, 110, 0, Math.PI * 2);
      darkCtx.fill();
      darkCtx.restore();
      ctx.drawImage(darkCanvas, 0, 0, VIEW.width, VIEW.height);
    }

    drawHUD(state, dark);
    if (screen !== SCREEN_PLAY) overlay(screen, state, best);
  }

  return { draw, resize };
}
