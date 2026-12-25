import { SHELLS } from "./shells.js";

const TAU = Math.PI * 2, RISE = 1.3, COUNTDOWN = 10;
const random = seed => () => { // mulberry32: одинаковая картинка на всех устройствах
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const dots = (n, seed) => {
  const r = random(seed);
  return Array.from({ length: n }, () => ({ x: r(), y: r(), size: r(), speed: r(), phase: r() * TAU }));
};
const hsl = (hue, light, alpha = 1, sat = 100) => `hsl(${hue * 360} ${sat}% ${light}% / ${alpha})`;
const STARS = dots(170, 1), SNOW = dots(190, 2), TREES = dots(70, 3);
const LIGHT_HUES = [0.12, 0, 0.36, 0.55, 0.85];

const rnd = random(2027);
const shells = SHELLS.map(([burst, x, y, hue, radius, kind]) => {
  const count = kind === "ring" ? 40 : 80, tilt = 0.35 + 0.6 * rnd();
  const sparks = Array.from({ length: count }, (_, i) => {
    if (kind === "ring") { const a = i / count * TAU; return [Math.cos(a), Math.sin(a) * tilt]; }
    const z = 2 * rnd() - 1, a = TAU * rnd(), speed = 0.85 + 0.15 * rnd();
    return [Math.sqrt(1 - z * z) * Math.cos(a) * speed, z * speed];
  });
  return { burst, x, y, hue, radius, kind, sparks, life: kind === "willow" ? 3.8 : 2.6 };
});
const confetti = Array.from({ length: COUNTDOWN * 2 }, () => Array.from({ length: 34 }, () => ({
  color: hsl(rnd(), 60), angle: 0.95 + 0.5 * rnd(), speed: 0.45 + 0.75 * rnd(), spin: 4 + 9 * rnd(), size: 0.6 + 0.8 * rnd(), wobble: rnd() * TAU,
})));

/** Мягкое пятно света, нарисованное один раз. */
function sprite(hue, sat = 100, light = 60) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, hsl(hue, light, 1, sat));
  fill.addColorStop(1, hsl(hue, light, 0, sat));
  g.fillStyle = fill;
  g.fillRect(0, 0, 64, 64);
  return c;
}
const sprites = new Map();
const glowSprite = hue => sprites.get(hue) || sprites.set(hue, sprite(hue)).get(hue);

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d", { alpha: false });
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    this.w = w; this.h = h; this.dpr = dpr; this.unit = Math.min(w, h);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.buildBackdrop();
  }

  layer(paint) {
    const c = document.createElement("canvas");
    c.width = this.canvas.width; c.height = this.canvas.height;
    const g = c.getContext("2d");
    g.scale(this.dpr, this.dpr);
    paint(g);
    return c;
  }

  hill(x, front) {
    const u = x / this.w;
    return front
      ? this.h * (0.91 + 0.018 * Math.sin(u * 5 + 0.6) + 0.01 * Math.sin(u * 11))
      : this.h * (0.85 + 0.022 * Math.sin(u * 4 + 2.4) + 0.01 * Math.sin(u * 9 + 1));
  }

  ridge(front) {
    const p = new Path2D();
    p.moveTo(0, this.h);
    for (let i = 0; i <= 60; i++) p.lineTo(this.w * i / 60, this.hill(this.w * i / 60, front));
    p.lineTo(this.w, this.h);
    return p;
  }

  /** Небо и лес не меняются — рисуем их один раз на размер экрана. */
  buildBackdrop() {
    const { w, h, unit } = this;
    this.sky = this.layer(g => {
      const fill = g.createLinearGradient(0, 0, 0, h);
      fill.addColorStop(0, "#04081a"); fill.addColorStop(0.5, "#0a173d"); fill.addColorStop(1, "#293b6b");
      g.fillStyle = fill;
      g.fillRect(0, 0, w, h);
    });
    this.front = this.ridge(true);
    this.lights = [];
    this.ground = this.layer(g => {
      g.fillStyle = "#21335c";
      g.fill(this.ridge(false));
      TREES.forEach((tree, index) => {
        const x = tree.x * w, th = unit * (0.045 + 0.06 * tree.size), y = this.hill(x, false) + unit * 0.012 * tree.speed;
        const shape = new Path2D();
        for (let tier = 0; tier < 3; tier++) {
          const top = y - th * (1 - tier * 0.24), half = th * (0.13 + 0.075 * tier);
          shape.moveTo(x, top); shape.lineTo(x + half, top + th * 0.5); shape.lineTo(x - half, top + th * 0.5); shape.closePath();
        }
        g.fillStyle = `rgb(10 ${Math.round(20 + 8 * tree.speed)} 43)`;
        g.fill(shape);
        // Ёлка впереди закрывает огоньки тех, что за ней.
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
        this.lights = this.lights.filter(l => !g.isPointInPath(shape, l.x, l.y));
        g.restore();
        if (index % 2) return;
        for (let i = 0; i < 10; i++) {
          const strand = i < 2 ? 0 : i < 5 ? 1 : 2, [first, count] = [[0, 2], [2, 3], [5, 5]][strand];
          const across = 2 * (i - first + 0.5) / count - 1, down = 0.27 + 0.27 * strand + 0.05 * across;
          this.lights.push({
            x: x + across * th * (0.03 + 0.21 * down), y: y - th * (1 - down), r: Math.max(0.8, th * 0.02),
            hue: LIGHT_HUES[(i + Math.floor(tree.phase * 10)) % 5], rate: 1.2 + tree.speed, phase: tree.phase + i * 2.1,
          });
        }
      });
      const snow = g.createLinearGradient(0, h * 0.88, 0, h);
      snow.addColorStop(0, "#8099cc"); snow.addColorStop(1, "#384d80");
      g.fillStyle = snow;
      g.fill(this.front);
    });
  }

  blob(image, x, y, r, alpha) {
    this.g.globalAlpha = Math.max(0, Math.min(1, alpha));
    this.g.drawImage(image, x - r, y - r, 2 * r, 2 * r);
  }

  /** time — секунды для снега и мерцания, elapsed — секунды относительно полуночи. */
  draw(time, elapsed) {
    const { g, w, h, dpr } = this;
    if (!w) return;
    const live = shells.filter(s => elapsed > s.burst - RISE && elapsed < s.burst + s.life);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.drawImage(this.sky, 0, 0, w, h);
    g.fillStyle = "#fff";
    for (const s of STARS) {
      g.globalAlpha = (0.25 + 0.6 * s.size) * (0.55 + 0.45 * Math.sin(time * (0.5 + s.speed) + s.phase));
      const d = 0.8 + 1.8 * s.size * s.size;
      g.fillRect(s.x * w, s.y * h * 0.8, d, d);
    }
    g.globalCompositeOperation = "lighter";
    for (const s of live) this.shell(s, elapsed - s.burst);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.drawImage(this.ground, 0, 0, w, h);
    this.treeLights(time);
    this.snowGlow(live, elapsed);
    this.snow(time);
    if (elapsed > -COUNTDOWN - 1 && elapsed < 86400) this.garland(elapsed);
    if (elapsed > -COUNTDOWN && elapsed < 3) this.confetti(elapsed);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  treeLights(time) {
    const { g } = this;
    for (const l of this.lights) {
      const level = 0.6 + 0.4 * Math.sin(time * l.rate + l.phase);
      this.blob(glowSprite(l.hue), l.x, l.y, l.r * 4, 0.55 * level);
      g.globalAlpha = 0.35 + 0.65 * level;
      g.fillStyle = hsl(l.hue, 75);
      g.beginPath(); g.arc(l.x, l.y, l.r, 0, TAU); g.fill();
    }
  }

  snowGlow(live, elapsed) {
    const { g, w, h, unit } = this, lit = live.filter(s => elapsed > s.burst);
    if (!lit.length) return;
    g.save();
    g.clip(this.front);
    g.globalCompositeOperation = "lighter";
    for (const s of lit) this.blob(glowSprite(s.hue), s.x * w, h * 0.9, unit * 0.7, 0.4 * Math.exp(-(elapsed - s.burst) / 0.6));
    g.restore();
  }

  snow(time) {
    const { g, w, h } = this;
    g.fillStyle = "#fff";
    for (const f of SNOW) {
      const depth = 0.3 + 0.7 * f.size, d = 1.2 + 3.4 * f.size * f.size;
      const y = (f.y + time * (0.018 + 0.03 * depth + 0.01 * f.speed)) % 1.05;
      const x = f.x * w + Math.sin(time * (0.3 + 0.5 * f.speed) + f.phase) * 16 * depth;
      g.globalAlpha = 0.25 + 0.5 * depth * f.size;
      g.beginPath(); g.arc(x, y * h - d / 2, d / 2, 0, TAU); g.fill();
    }
  }

  garland(elapsed) {
    const { g, w, h, unit } = this, tall = h > w;
    const inset = parseFloat(getComputedStyle(document.querySelector("main")).top) || 0;
    const top = Math.max(tall ? h * 0.08 : 0, inset), swags = tall ? 3 : 5, per = 7, count = swags * per;
    const appear = Math.min(1, elapsed + COUNTDOWN + 1);
    const point = u => { const k = u - Math.floor(u); return [u / swags * w, top + unit * 0.28 * k * (1 - k)]; };
    g.globalAlpha = 0.8 * appear;
    g.strokeStyle = "#406659"; g.lineWidth = Math.max(1, unit * 0.003);
    g.beginPath(); g.moveTo(...point(0));
    for (let i = 1; i <= swags * 24; i++) g.lineTo(...point(i / 24));
    g.stroke();
    // С каждой секундой отсчёта загорается ещё часть лампочек, к полуночи — все.
    const lit = Math.min(1, (elapsed + COUNTDOWN) / (COUNTDOWN - 1)), beat = Math.floor(elapsed * 2), r = unit * 0.011;
    for (let i = 0; i < count; i++) {
      const [x, y] = point((i + 0.5) / per), hue = [0, 0.12, 0.36, 0.55, 0.83][i % 5];
      const on = (i * 11 % count) / count < lit, level = on ? ((i + beat) & 1 ? 0.5 : 1) : 0.12;
      if (on) this.blob(glowSprite(hue), x, y + 1.3 * r, r * 5, 0.55 * level);
      g.globalAlpha = appear;
      g.fillStyle = hsl(hue, 22 + 45 * level, 1, 90);
      g.beginPath(); g.ellipse(x, y + 1.3 * r, r, 1.3 * r, 0, 0, TAU); g.fill();
    }
  }

  confetti(elapsed) {
    const { g, w, h, unit } = this, life = 3;
    confetti.forEach((burst, n) => {
      const age = elapsed + COUNTDOWN - (n >> 1);
      if (age <= 0 || age >= life) return;
      const side = n % 2 ? -1 : 1, x0 = side > 0 ? 0 : w;
      g.globalAlpha = Math.min(1, (life - age) * 1.5);
      for (const p of burst) {
        const spread = (1 - Math.exp(-2.2 * age)) * p.speed, size = unit * 0.016 * p.size;
        g.save();
        g.translate(x0 + side * Math.cos(p.angle) * spread * Math.max(unit, w * 0.8) + Math.sin(age * 3 + p.wobble) * unit * 0.02,
          h * 0.88 - Math.sin(p.angle) * spread * h * 0.8 + h * 0.05 * age * age);
        g.rotate(p.spin * age + p.wobble);
        g.scale(1, Math.cos(p.spin * age * 1.3));
        g.fillStyle = p.color;
        g.fillRect(-size / 2, -size * 0.35, size, size * 0.7);
        g.restore();
      }
    });
  }

  shell(s, age) {
    const { g, w, h, unit } = this, cx = s.x * w, cy = s.y * h;
    if (age < 0) { // ракета летит вверх
      const at = a => {
        const k = Math.min(1, Math.max(0, 1 + a / RISE)), ease = 1 - (1 - k) ** 2;
        return [cx + (1 - ease) * unit * 0.04, h * 0.9 + (cy - h * 0.9) * ease];
      };
      g.lineWidth = 2.2; g.lineCap = "round"; g.strokeStyle = hsl(0.11, 75);
      for (let i = 0; i < 6; i++) {
        g.globalAlpha = 0.8 - 0.13 * i;
        g.beginPath(); g.moveTo(...at(age - i * 0.035)); g.lineTo(...at(age - (i + 1) * 0.035)); g.stroke();
      }
      return;
    }
    const reach = unit * s.radius, willow = s.kind === "willow";
    this.blob(glowSprite(s.hue), cx, cy, reach, 0.55 * Math.exp(-age / 0.22) + 0.12 * Math.max(0, 1 - age));
    const drag = willow ? 1.5 : 2.4, gravity = unit * (willow ? 0.045 : 0.035);
    const fade = Math.max(0, 1 - age / s.life) ** 1.3, steps = willow ? 9 : 5, gap = willow ? 0.075 : 0.045;
    for (let step = 0; step < steps; step++) {
      const a = Math.max(0, age - step * gap), b = Math.max(0, a - gap);
      if (a <= b) break;
      const ra = reach * (1 - Math.exp(-drag * a)), rb = reach * (1 - Math.exp(-drag * b));
      const fa = cy + gravity * a * a, fb = cy + gravity * b * b, tail = 1 - step / steps;
      g.globalAlpha = fade * tail;
      g.strokeStyle = hsl(s.hue, step ? 62 : 88);
      g.lineWidth = Math.max(0.8, unit * 0.005 * tail);
      g.lineCap = step ? "butt" : "round";
      g.beginPath();
      for (const [dx, dy] of s.sparks) { g.moveTo(cx + dx * ra, fa + dy * ra); g.lineTo(cx + dx * rb, fb + dy * rb); }
      g.stroke();
    }
    if (age > s.life * 0.4) { // мерцание догорающих искр
      const ra = reach * (1 - Math.exp(-drag * age)), fall = cy + gravity * age * age, d = unit * 0.007;
      g.globalAlpha = Math.min(1, fade * 1.6);
      g.fillStyle = "#fff";
      s.sparks.forEach(([dx, dy], i) => { if ((i + Math.floor(age * 14)) % 4 === 0) g.fillRect(cx + dx * ra - d / 2, fall + dy * ra - d / 2, d, d); });
    }
  }
}
