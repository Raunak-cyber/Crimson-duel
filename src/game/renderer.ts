import { ARENA_HEIGHT, ARENA_WIDTH, GROUND_Y } from './engine.ts';
import type { ArenaState, CombatEvent, StickmanFighter, WeaponDef } from './types.ts';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  spark: boolean;
}

interface FloatingTextSlot {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  heavy: boolean;
}

interface EmberMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

const PARTICLE_POOL_SIZE = 260;
const FLOAT_TEXT_POOL_SIZE = 32;

export class ArenaRenderer {
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private floatTexts: FloatingTextSlot[] = [];
  private floatCursor = 0;
  private embers: EmberMote[] = [];
  private trauma = 0;
  private flashOverlayAlpha = 0;
  private bgCacheCanvas: HTMLCanvasElement | null = null;
  private bgCacheW = 0;
  private bgCacheH = 0;
  private bgCacheTitle = false;

  constructor() {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        life: 0,
        maxLife: 1,
        color: '#E11D2E',
        gravity: 500,
        spark: false,
      });
    }
    for (let i = 0; i < FLOAT_TEXT_POOL_SIZE; i++) {
      this.floatTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -55,
        text: '',
        color: '#F5ECEE',
        life: 0,
        maxLife: 0.7,
        heavy: false,
      });
    }
    for (let i = 0; i < 42; i++) {
      this.embers.push({
        x: Math.random() * ARENA_WIDTH,
        y: Math.random() * ARENA_HEIGHT,
        vx: -12 + Math.random() * 24,
        vy: -18 - Math.random() * 34,
        size: 1.2 + Math.random() * 2.4,
        alpha: 0.2 + Math.random() * 0.55,
      });
    }
  }

  private emitParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    life: number,
    color: string,
    gravity = 550,
    spark = false
  ): void {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.size = size;
    slot.life = life;
    slot.maxLife = life;
    slot.color = color;
    slot.gravity = gravity;
    slot.spark = spark;
  }

  private emitFloatText(x: number, y: number, text: string, color: string, heavy: boolean): void {
    const slot = this.floatTexts[this.floatCursor];
    this.floatCursor = (this.floatCursor + 1) % FLOAT_TEXT_POOL_SIZE;
    slot.active = true;
    slot.x = x + (-12 + Math.random() * 24);
    slot.y = y;
    slot.vy = heavy ? -92 : -64;
    slot.text = text;
    slot.color = color;
    slot.life = heavy ? 0.85 : 0.6;
    slot.maxLife = slot.life;
    slot.heavy = heavy;
  }

  public ingestEvents(events: CombatEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'hit') {
        const count = ev.heavy ? 20 : 9;
        this.trauma = Math.min(1, this.trauma + (ev.heavy ? 0.42 : 0.18));
        if (ev.heavy) this.flashOverlayAlpha = Math.max(this.flashOverlayAlpha, 0.16);
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = (ev.heavy ? 180 : 110) + Math.random() * 280;
          this.emitParticle(
            ev.x,
            ev.y,
            Math.cos(angle) * speed + (ev.vx ?? 0),
            Math.sin(angle) * speed + (ev.vy ?? 0) - 60,
            ev.heavy ? 4 : 2.6,
            0.26 + Math.random() * 0.25,
            i % 3 === 0 ? '#F5ECEE' : ev.color ?? '#E11D2E',
            680,
            true
          );
        }
        if (ev.damage !== undefined) {
          this.emitFloatText(
            ev.x,
            ev.y - 16,
            `${Math.round(ev.damage)}`,
            ev.heavy ? '#F59E0B' : '#F5ECEE',
            Boolean(ev.heavy)
          );
        }
      } else if (ev.type === 'kill') {
        this.trauma = Math.min(1, this.trauma + 0.55);
        this.flashOverlayAlpha = 0.24;
        for (let i = 0; i < 28; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 150 + Math.random() * 380;
          this.emitParticle(
            ev.x,
            ev.y,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed - 90,
            3.5 + Math.random() * 3,
            0.4 + Math.random() * 0.35,
            i % 2 === 0 ? '#E11D2E' : '#F5ECEE',
            520,
            true
          );
        }
      } else if (ev.type === 'parry') {
        this.trauma = Math.min(1, this.trauma + 0.36);
        for (let i = 0; i < 18; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 220 + Math.random() * 320;
          this.emitParticle(
            ev.x,
            ev.y,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            3.2,
            0.25 + Math.random() * 0.2,
            '#F59E0B',
            220,
            true
          );
        }
        this.emitFloatText(ev.x, ev.y - 24, 'CLASH!', '#F59E0B', true);
      } else if (ev.type === 'land' || ev.type === 'jump' || ev.type === 'dash') {
        const count = ev.type === 'dash' ? 8 : 5;
        for (let i = 0; i < count; i++) {
          this.emitParticle(
            ev.x + (-10 + Math.random() * 20),
            ev.y,
            -90 + Math.random() * 180,
            -40 - Math.random() * 80,
            2.4,
            0.22 + Math.random() * 0.16,
            ev.type === 'dash' ? ev.color ?? '#E11D2E' : '#7F1D1D',
            200,
            false
          );
        }
      } else if (ev.type === 'special') {
        this.trauma = Math.min(1, this.trauma + 0.28);
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2;
          this.emitParticle(
            ev.x,
            ev.y,
            Math.cos(ang) * 260,
            Math.sin(ang) * 260,
            3.6,
            0.35,
            ev.color ?? '#F43F5E',
            100,
            true
          );
        }
      }
    }
  }

  public updateVfx(dt: number): void {
    const safeDt = Math.min(dt, 0.05);
    this.trauma = Math.max(0, this.trauma - safeDt * 1.9);
    this.flashOverlayAlpha = Math.max(0, this.flashOverlayAlpha - safeDt * 1.5);

    for (const m of this.embers) {
      m.x += m.vx * safeDt;
      m.y += m.vy * safeDt;
      if (m.y < -10) {
        m.y = ARENA_HEIGHT + 10;
        m.x = Math.random() * ARENA_WIDTH;
      }
      if (m.x < -10) m.x = ARENA_WIDTH + 10;
      if (m.x > ARENA_WIDTH + 10) m.x = -10;
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * safeDt;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
    }

    for (const ft of this.floatTexts) {
      if (!ft.active) continue;
      ft.life -= safeDt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * safeDt;
      ft.vy *= 0.94;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    state: ArenaState,
    timeSec: number,
    options: { showOverheadLabels?: boolean; isTitleBackdrop?: boolean } = {}
  ): void {
    ctx.save();

    // Scale virtual 1280x720 arena cleanly into viewport
    const scale = Math.min(canvasW / ARENA_WIDTH, canvasH / ARENA_HEIGHT);
    const offsetX = (canvasW - ARENA_WIDTH * scale) / 2;
    const offsetY = (canvasH - ARENA_HEIGHT * scale) / 2;

    // 1. Full-bleed red & black gradient sky backdrop + eclipse + monoliths (cached offscreen)
    const isTitle = Boolean(options.isTitleBackdrop);
    if (
      typeof document !== 'undefined' &&
      (!this.bgCacheCanvas ||
        this.bgCacheW !== canvasW ||
        this.bgCacheH !== canvasH ||
        this.bgCacheTitle !== isTitle)
    ) {
      if (!this.bgCacheCanvas) {
        this.bgCacheCanvas = document.createElement('canvas');
      }
      this.bgCacheCanvas.width = canvasW;
      this.bgCacheCanvas.height = canvasH;
      this.bgCacheW = canvasW;
      this.bgCacheH = canvasH;
      this.bgCacheTitle = isTitle;

      const bctx = this.bgCacheCanvas.getContext('2d');
      if (bctx) {
        const bgGrad = bctx.createLinearGradient(0, 0, 0, canvasH);
        bgGrad.addColorStop(0, '#050102');
        bgGrad.addColorStop(0.42, '#1E0408');
        bgGrad.addColorStop(0.76, '#570812');
        bgGrad.addColorStop(1, '#090203');
        bctx.fillStyle = bgGrad;
        bctx.fillRect(0, 0, canvasW, canvasH);

        const eclipseX = canvasW * (isTitle ? 0.66 : 0.5);
        const eclipseY = canvasH * 0.36;
        const radial = bctx.createRadialGradient(
          eclipseX,
          eclipseY,
          20,
          eclipseX,
          eclipseY,
          Math.max(canvasW, canvasH) * 0.62
        );
        radial.addColorStop(0, 'rgba(225, 29, 46, 0.38)');
        radial.addColorStop(0.35, 'rgba(136, 10, 22, 0.24)');
        radial.addColorStop(0.75, 'rgba(20, 3, 6, 0.08)');
        radial.addColorStop(1, 'rgba(5, 1, 2, 0)');
        bctx.fillStyle = radial;
        bctx.fillRect(0, 0, canvasW, canvasH);

        bctx.save();
        bctx.translate(offsetX, offsetY);
        bctx.scale(scale, scale);
        this.drawBackdropArchitecture(bctx, 0, isTitle);
        bctx.restore();
      }
    }

    if (this.bgCacheCanvas) {
      ctx.drawImage(this.bgCacheCanvas, 0, 0);
    }

    // Camera shake using trauma^2
    const shakeMag = this.trauma * this.trauma * 18;
    const shakeX = shakeMag > 0.2 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const shakeY = shakeMag > 0.2 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.translate(offsetX + shakeX * scale, offsetY + shakeY * scale);
    ctx.scale(scale, scale);

    // Subtle ground glow reflection line (static alpha, zero per-frame gradient alloc)
    ctx.fillStyle = 'rgba(225, 29, 46, 0.14)';
    ctx.fillRect(70, GROUND_Y - 12, ARENA_WIDTH - 140, 14);

    // 3. Drifting ash & crimson embers behind fighters
    for (const m of this.embers) {
      ctx.fillStyle = `rgba(244, 63, 94, ${m.alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Platforms
    for (const plat of state.platforms) {
      const pGrad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.h);
      pGrad.addColorStop(0, '#1B070B');
      pGrad.addColorStop(1, '#060203');
      ctx.fillStyle = pGrad;
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

      // Sharp crimson rim top edge
      ctx.fillStyle = plat.passThrough ? '#B91C1C' : '#E11D2E';
      ctx.fillRect(plat.x, plat.y, plat.w, plat.passThrough ? 3 : 4);

      // Subtle bevel side borders
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(plat.x + 0.5, plat.y + 0.5, plat.w - 1, plat.h - 1);
    }

    // 5. Projectiles
    for (const proj of state.projectiles) {
      ctx.save();
      ctx.translate(proj.x, proj.y);
      const angle = Math.atan2(proj.vy, proj.vx);
      ctx.rotate(angle);

      if (proj.kind === 'wave') {
        ctx.strokeStyle = proj.color;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(-10, 0, proj.radius + 8, -0.95, 0.95);
        ctx.stroke();

        ctx.strokeStyle = '#F5ECEE';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(-8, 0, proj.radius + 6, -0.75, 0.75);
        ctx.stroke();
      } else if (proj.kind === 'shockwave') {
        ctx.fillStyle = proj.color;
        ctx.beginPath();
        ctx.moveTo(16, 4);
        ctx.lineTo(-14, -26);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
      } else {
        // Bolt / Ember
        ctx.fillStyle = proj.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(3, 0, 8, 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Stickman fighters (enemies first, heroes on top)
    const sorted = [...state.fighters].sort((a, b) => Number(b.isEnemy) - Number(a.isEnemy));
    for (const f of sorted) {
      if (!f.alive && f.state !== 'ko') continue;
      this.drawStickman(ctx, f, timeSec, options.showOverheadLabels ?? !options.isTitleBackdrop);
    }

    // 7. Pooled particles
    for (const p of this.particles) {
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, t);
      ctx.fillStyle = p.color;
      if (p.spark) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(-p.size * 1.8, -p.size * 0.45, p.size * 3.6, p.size * 0.9);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * t, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 8. Pooled floating damage numbers
    for (const ft of this.floatTexts) {
      if (!ft.active) continue;
      const t = ft.life / ft.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.font = ft.heavy
        ? '700 24px "Oswald", sans-serif'
        : '600 18px "Oswald", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#070203';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 9. Brief impact flash & low HP peripheral vignette
    if (this.flashOverlayAlpha > 0.01) {
      ctx.fillStyle = `rgba(225, 29, 46, ${this.flashOverlayAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    }

    ctx.restore();

    // Peripheral low-HP crimson danger pulse (only in active play when a human hero < 35% HP)
    if (!options.isTitleBackdrop) {
      const endangered = state.fighters.some(
        (f) => !f.isEnemy && !f.isBot && f.alive && f.hp / f.maxHp < 0.32
      );
      if (endangered) {
        const pulse = 0.14 + Math.sin(timeSec * 7) * 0.06;
        const vig = ctx.createRadialGradient(
          canvasW / 2,
          canvasH / 2,
          canvasW * 0.28,
          canvasW / 2,
          canvasH / 2,
          canvasW * 0.7
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, `rgba(185, 28, 28, ${pulse.toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, canvasW, canvasH);
      }
    }
  }

  private drawBackdropArchitecture(
    ctx: CanvasRenderingContext2D,
    timeSec: number,
    isTitleBackdrop?: boolean
  ): void {
    // Crimson eclipsed sun/moon disc
    const moonX = isTitleBackdrop ? ARENA_WIDTH * 0.68 : ARENA_WIDTH * 0.5;
    const moonY = 230;
    ctx.save();
    ctx.fillStyle = '#880D1E';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 125, 0, Math.PI * 2);
    ctx.fill();

    // Inner obsidian eclipse core
    ctx.fillStyle = '#0D0305';
    ctx.beginPath();
    ctx.arc(moonX - 10, moonY - 6, 108, 0, Math.PI * 2);
    ctx.fill();

    // Distant jagged obsidian pillars
    const pillars = [
      { x: 95, w: 68, h: 360 },
      { x: 245, w: 46, h: 250 },
      { x: 470, w: 54, h: 310 },
      { x: 760, w: 58, h: 290 },
      { x: 980, w: 48, h: 240 },
      { x: 1120, w: 72, h: 380 },
    ];
    for (const p of pillars) {
      const grad = ctx.createLinearGradient(p.x, GROUND_Y - p.h, p.x, GROUND_Y);
      grad.addColorStop(0, 'rgba(36, 7, 12, 0.85)');
      grad.addColorStop(1, 'rgba(9, 2, 4, 0.95)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(p.x, GROUND_Y);
      ctx.lineTo(p.x + 8, GROUND_Y - p.h);
      ctx.lineTo(p.x + p.w - 10, GROUND_Y - p.h + 22);
      ctx.lineTo(p.x + p.w, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle ground glow reflection line
    const floorGlow = ctx.createLinearGradient(0, GROUND_Y - 24, 0, GROUND_Y + 8);
    floorGlow.addColorStop(0, 'rgba(225, 29, 46, 0)');
    floorGlow.addColorStop(1, `rgba(225, 29, 46, ${(0.18 + Math.sin(timeSec * 2) * 0.03).toFixed(2)})`);
    ctx.fillStyle = floorGlow;
    ctx.fillRect(70, GROUND_Y - 24, ARENA_WIDTH - 140, 32);

    ctx.restore();
  }

  private drawStickman(
    ctx: CanvasRenderingContext2D,
    f: StickmanFighter,
    timeSec: number,
    showLabel: boolean
  ): void {
    // Draw dash afterimages
    for (const tr of f.trailPositions) {
      ctx.save();
      ctx.globalAlpha = tr.alpha * 0.45;
      ctx.strokeStyle = f.weapon.trailColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y - 54, 9, 0, Math.PI * 2);
      ctx.moveTo(tr.x, tr.y - 45);
      ctx.lineTo(tr.x, tr.y - 20);
      ctx.stroke();
      ctx.restore();
    }

    // Enemy attack telegraph laser / danger indicator
    if (f.telegraphTimer > 0) {
      ctx.save();
      const pulse = 0.55 + Math.sin(timeSec * 36) * 0.35;
      ctx.strokeStyle = `rgba(245, 158, 11, ${pulse.toFixed(2)})`;
      ctx.lineWidth = f.enemyKind === 'marksman' ? 2 : 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - 38);
      ctx.lineTo(f.x + f.facing * (f.enemyKind === 'marksman' ? 460 : 280), f.y - 38);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(f.x, f.y);

    // Contact shadow on ground/platform when grounded
    if (f.grounded) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 18 * f.squashX, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (f.state === 'ko') {
      const t = Math.max(0, f.koTimer / 0.42);
      ctx.globalAlpha = t;
      ctx.rotate(-f.facing * (1 - t) * 1.45);
    }

    // Blink lightly when invulnerable after respawn
    if (f.invulnTimer > 0 && f.state !== 'dash' && Math.floor(timeSec * 18) % 2 === 0) {
      ctx.globalAlpha *= 0.58;
    }

    const scale = f.enemyKind === 'boss' ? 1.48 : f.enemyKind === 'charger' ? 1.18 : 1.0;
    ctx.scale(f.facing * f.squashX * scale, f.squashY * scale);

    const isFlash = f.hitFlashTimer > 0;
    const strokeColor = isFlash
      ? '#FFFFFF'
      : f.isEnemy
      ? f.enemyKind === 'boss'
        ? '#FCA5A5'
        : '#DC2626'
      : '#F5ECEE';
    const outlineColor = '#050102';

    // Determine dynamic kinematic limb pose
    const runSwing = f.state === 'run' ? Math.sin(f.gaitPhase) : 0;
    const breath = f.state === 'idle' ? Math.sin(timeSec * 4.5 + f.slotIndex) * 1.8 : 0;
    const lean =
      f.state === 'run'
        ? 0.18
        : f.state === 'dash'
        ? 0.42
        : f.state === 'windup'
        ? -0.22
        : f.state === 'active'
        ? 0.28
        : 0;

    ctx.save();
    ctx.rotate(lean);

    const hipY = -24;
    const shoulderY = -48 + breath;
    const headY = -59 + breath;

    // Legs (2-segment stride)
    const drawLimb = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      x3: number,
      y3: number,
      width: number
    ) => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = width + 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
    };

    const legSpread = f.state === 'jump' || f.state === 'fall' ? 10 : 6;
    const leftKneeX = -legSpread + runSwing * 13;
    const leftFootX = -legSpread - 2 + runSwing * 17;
    const leftFootY = f.grounded ? Math.min(0, -runSwing * 4) : -5;
    const rightKneeX = legSpread - runSwing * 13;
    const rightFootX = legSpread + 2 - runSwing * 17;
    const rightFootY = f.grounded ? Math.min(0, runSwing * 4) : -9;

    drawLimb(0, hipY, leftKneeX, -12, leftFootX, leftFootY, 4.4);
    drawLimb(0, hipY, rightKneeX, -12, rightFootX, rightFootY, 4.4);

    // Torso
    ctx.lineCap = 'round';
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(0, shoulderY);
    ctx.stroke();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(0, shoulderY);
    ctx.stroke();

    // Flowing sash / scarf tails
    const sashWave = Math.sin(timeSec * 9 + f.slotIndex) * 4;
    ctx.strokeStyle = isFlash ? '#FFFFFF' : f.sashColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-2, headY + 2);
    ctx.quadraticCurveTo(-15, headY - 3 + sashWave, -26 - Math.abs(f.vx) * 0.02, headY + 4 - sashWave);
    ctx.stroke();

    // Head
    ctx.fillStyle = outlineColor;
    ctx.beginPath();
    ctx.arc(0, headY, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.arc(0, headY, 8.2, 0, Math.PI * 2);
    ctx.fill();

    // Headband / Visor accent
    ctx.fillStyle = isFlash ? '#FFFFFF' : f.sashColor;
    ctx.fillRect(-7, headY - 4, 15, 3);

    // Enemy horns / crown silhouette differentiation
    if (f.enemyKind === 'charger' || f.enemyKind === 'boss') {
      ctx.fillStyle = f.enemyKind === 'boss' ? '#F59E0B' : '#F5ECEE';
      ctx.beginPath();
      ctx.moveTo(-4, headY - 7);
      ctx.lineTo(-9, headY - 17);
      ctx.lineTo(0, headY - 9);
      ctx.lineTo(6, headY - 18);
      ctx.lineTo(5, headY - 7);
      ctx.fill();
    }

    // Weapon arm angles
    let armAngle = 0.25;
    if (f.state === 'windup') {
      armAngle = -1.95;
    } else if (f.state === 'active') {
      armAngle = f.comboStep === 1 ? -0.35 : 0.48;
    } else if (f.state === 'recovery') {
      armAngle = 0.85;
    } else if (f.state === 'run') {
      armAngle = 0.35 - runSwing * 0.35;
    }

    const handX = Math.cos(armAngle) * 20;
    const handY = shoulderY + Math.sin(armAngle) * 20;
    const elbowX = handX * 0.52 - 3;
    const elbowY = shoulderY + (handY - shoulderY) * 0.52 + 4;

    // Off-hand (shield for warden, twin blade for daggers, counter-balance for others)
    if (f.enemyKind === 'warden') {
      drawLimb(0, shoulderY, 10, shoulderY + 6, 17, shoulderY + 2, 4);
      ctx.fillStyle = '#374151';
      ctx.strokeStyle = '#E11D2E';
      ctx.lineWidth = 2;
      ctx.fillRect(15, shoulderY - 14, 7, 34);
      ctx.strokeRect(15, shoulderY - 14, 7, 34);
    } else {
      const offX = f.weapon.bladeStyle === 'twin' ? 14 : -11;
      const offY = shoulderY + 12 + runSwing * 5;
      drawLimb(0, shoulderY, offX * 0.5, shoulderY + 8, offX, offY, 3.8);
      if (f.weapon.bladeStyle === 'twin') {
        this.drawWeapon(ctx, f.weapon, offX, offY, 0.35, 0.72);
      }
    }

    // Primary weapon arm & weapon
    drawLimb(0, shoulderY, elbowX, elbowY, handX, handY, 4.2);
    this.drawWeapon(ctx, f.weapon, handX, handY, armAngle - 0.35, 1.0);

    // Glowing weapon slash arc during active melee frames
    if (f.state === 'active' && f.weapon.archetype !== 'railbow') {
      ctx.save();
      ctx.strokeStyle = f.weapon.trailColor;
      ctx.lineWidth = f.comboStep === 2 ? 12 : 8;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(6, shoulderY + 8, 44 + f.weapon.reach * 2.5, -1.25, 0.9);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(8, shoulderY + 8, 46 + f.weapon.reach * 2.5, -1.05, 0.65);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();

    // Overhead health bar for enemies or compact player callout tag
    if (showLabel && f.alive) {
      if (f.isEnemy) {
        const barW = f.enemyKind === 'boss' ? 84 : 42;
        const barH = f.enemyKind === 'boss' ? 6 : 4;
        const bx = f.x - barW / 2;
        const by = f.y - (f.enemyKind === 'boss' ? 116 : 82);
        ctx.fillStyle = 'rgba(5, 1, 2, 0.85)';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        ctx.fillStyle = '#E11D2E';
        ctx.fillRect(bx, by, barW * Math.max(0, f.hp / f.maxHp), barH);
      } else {
        ctx.save();
        ctx.font = '700 12px "Oswald", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#070203';
        const tag = f.slotIndex === 0 ? 'P1' : f.slotIndex === 1 ? 'P2' : `P${f.slotIndex + 1}`;
        ctx.strokeText(tag, f.x, f.y - 80);
        ctx.fillStyle = f.sashColor;
        ctx.fillText(tag, f.x, f.y - 80);
        ctx.restore();
      }
    }
  }

  private drawWeapon(
    ctx: CanvasRenderingContext2D,
    w: WeaponDef,
    hx: number,
    hy: number,
    angle: number,
    scale: number
  ): void {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    const len = 24 + w.reach * 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (w.bladeStyle === 'energy' || w.archetype === 'railbow') {
      // Crimson Rail Bow
      ctx.strokeStyle = w.bladeColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(-4, 0, 18, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = w.glowColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(2, -16);
      ctx.lineTo(-4, 0);
      ctx.lineTo(2, 16);
      ctx.stroke();
    } else if (w.bladeStyle === 'crescent' || w.archetype === 'scythe') {
      // War Scythe
      ctx.strokeStyle = '#52525B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, 12);
      ctx.lineTo(len * 0.7, -16);
      ctx.stroke();
      ctx.fillStyle = w.bladeColor;
      ctx.beginPath();
      ctx.moveTo(len * 0.65, -16);
      ctx.quadraticCurveTo(len * 1.1, -18, len * 0.95, 6);
      ctx.quadraticCurveTo(len * 0.75, -8, len * 0.6, -12);
      ctx.closePath();
      ctx.fill();
    } else if (w.bladeStyle === 'colossal' || w.archetype === 'greatsword') {
      // Greatsword
      ctx.fillStyle = w.bladeColor;
      ctx.strokeStyle = '#070203';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(4, -5);
      ctx.lineTo(len * 1.12, -3);
      ctx.lineTo(len * 1.24, 0);
      ctx.lineTo(len * 1.12, 5);
      ctx.lineTo(4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Crossguard
      ctx.fillStyle = w.trailColor;
      ctx.fillRect(1, -8, 4, 16);
    } else if (w.bladeStyle === 'serrated' || w.archetype === 'hammer') {
      // Battle Maul / Serrated Axe
      ctx.strokeStyle = '#52525B';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.lineTo(len * 0.85, -4);
      ctx.stroke();
      ctx.fillStyle = w.bladeColor;
      ctx.strokeStyle = w.trailColor;
      ctx.lineWidth = 2;
      ctx.fillRect(len * 0.68, -13, 14, 20);
      ctx.strokeRect(len * 0.68, -13, 14, 20);
    } else if (w.bladeStyle === 'twin' || w.archetype === 'daggers') {
      ctx.fillStyle = w.bladeColor;
      ctx.beginPath();
      ctx.moveTo(0, -2.5);
      ctx.lineTo(len * 0.68, 0);
      ctx.lineTo(0, 2.5);
      ctx.closePath();
      ctx.fill();
    } else {
      // Curved Katana
      ctx.strokeStyle = w.bladeColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.55, -5, len, -2);
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(-1, -5, 3, 10);
    }

    ctx.restore();
  }
}
