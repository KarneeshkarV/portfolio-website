// Live simulations behind the hero. Each factory returns { step(dt), draw(ctx), poke(x, y) }.
// Sizes are CSS pixels; dt is milliseconds since the last frame.

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

function blitter(gw, gh) {
  const off = document.createElement("canvas");
  off.width = gw;
  off.height = gh;
  const octx = off.getContext("2d");
  const img = octx.createImageData(gw, gh);
  return {
    data: img.data,
    draw(ctx, w, h, smooth) {
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = smooth;
      ctx.drawImage(off, 0, 0, w, h);
    },
  };
}

// Slime mould: agents follow and deposit a diffusing trail.
function physarum(w, h, c) {
  const S = w < 700 ? 2 : 3;
  const gw = Math.ceil(w / S);
  const gh = Math.ceil(h / S);
  let trail = new Float32Array(gw * gh);
  let next = new Float32Array(gw * gh);
  const n = Math.min(9000, Math.floor((gw * gh) / 14));
  const ax = new Float32Array(n);
  const ay = new Float32Array(n);
  const aa = new Float32Array(n);
  const cx = gw * 0.68;
  const cy = gh * 0.5;
  const R = Math.min(gw, gh) * 0.32;
  for (let i = 0; i < n; i++) {
    const t = Math.random() * Math.PI * 2;
    const r = R * Math.sqrt(Math.random());
    ax[i] = cx + Math.cos(t) * r;
    ay[i] = cy + Math.sin(t) * r;
    aa[i] = t + Math.PI;
  }
  const SA = 0.5;
  const RA = 0.32;
  const SD = 9;
  const sense = (x, y, a) => {
    let sx = (x + Math.cos(a) * SD) | 0;
    let sy = (y + Math.sin(a) * SD) | 0;
    sx = (sx + gw) % gw;
    sy = (sy + gh) % gh;
    return trail[sy * gw + sx];
  };
  const pal = [];
  for (let i = 0; i < 256; i++) pal.push(mix(c.bg, c.accent, Math.pow(i / 255, 0.9) * 0.9));
  const out = blitter(gw, gh);

  return {
    step() {
      for (let i = 0; i < n; i++) {
        const a = aa[i];
        const f = sense(ax[i], ay[i], a);
        const l = sense(ax[i], ay[i], a + SA);
        const r = sense(ax[i], ay[i], a - SA);
        if (f < l && f < r) aa[i] += (Math.random() < 0.5 ? 1 : -1) * RA;
        else if (l > r && l > f) aa[i] += RA;
        else if (r > l && r > f) aa[i] -= RA;
        ax[i] = (ax[i] + Math.cos(aa[i]) + gw) % gw;
        ay[i] = (ay[i] + Math.sin(aa[i]) + gh) % gh;
        const k = (ay[i] | 0) * gw + (ax[i] | 0);
        trail[k] = Math.min(6, trail[k] + 0.9);
      }
      for (let y = 0; y < gh; y++) {
        const ym = ((y - 1 + gh) % gh) * gw;
        const y0 = y * gw;
        const yp = ((y + 1) % gh) * gw;
        for (let x = 0; x < gw; x++) {
          const xm = (x - 1 + gw) % gw;
          const xp = (x + 1) % gw;
          const s =
            trail[ym + xm] + trail[ym + x] + trail[ym + xp] +
            trail[y0 + xm] + trail[y0 + x] + trail[y0 + xp] +
            trail[yp + xm] + trail[yp + x] + trail[yp + xp];
          next[y0 + x] = (s / 9) * 0.9;
        }
      }
      [trail, next] = [next, trail];
    },
    draw(ctx) {
      const d = out.data;
      for (let i = 0, p = 0; i < trail.length; i++, p += 4) {
        const col = pal[Math.min(255, (trail[i] * 85) | 0)];
        d[p] = col[0];
        d[p + 1] = col[1];
        d[p + 2] = col[2];
        d[p + 3] = 255;
      }
      out.draw(ctx, w, h, true);
    },
    poke(x, y) {
      const gx = (x / S) | 0;
      const gy = (y / S) | 0;
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const px = (gx + dx + gw) % gw;
          const py = (gy + dy + gh) % gh;
          trail[py * gw + px] = 6;
        }
      }
    },
  };
}

// Game of Life with fading ghosts and gliders injected to keep it alive.
function life(w, h, c) {
  const C = w < 700 ? 8 : 10;
  const gw = Math.ceil(w / C);
  const gh = Math.ceil(h / C);
  let grid = new Uint8Array(gw * gh);
  let next = new Uint8Array(gw * gh);
  const glow = new Float32Array(gw * gh);
  for (let i = 0; i < grid.length; i++) grid[i] = Math.random() < 0.2 ? 1 : 0;
  let acc = 0;
  let since = 0;
  const LEVELS = 8;
  const fills = Array.from({ length: LEVELS }, (_, i) => rgba(c.accent, ((i + 1) / LEVELS) * 0.75));
  const glider = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]];
  const spawnGlider = () => {
    const ox = (Math.random() * gw) | 0;
    const oy = (Math.random() * gh) | 0;
    const fx = Math.random() < 0.5 ? 1 : -1;
    const fy = Math.random() < 0.5 ? 1 : -1;
    for (const [x, y] of glider) grid[((oy + y * fy + gh) % gh) * gw + ((ox + x * fx + gw) % gw)] = 1;
  };
  const tick = () => {
    for (let y = 0; y < gh; y++) {
      const ym = ((y - 1 + gh) % gh) * gw;
      const y0 = y * gw;
      const yp = ((y + 1) % gh) * gw;
      for (let x = 0; x < gw; x++) {
        const xm = (x - 1 + gw) % gw;
        const xp = (x + 1) % gw;
        const nb =
          grid[ym + xm] + grid[ym + x] + grid[ym + xp] +
          grid[y0 + xm] + grid[y0 + xp] +
          grid[yp + xm] + grid[yp + x] + grid[yp + xp];
        const alive = grid[y0 + x];
        next[y0 + x] = nb === 3 || (alive && nb === 2) ? 1 : 0;
      }
    }
    [grid, next] = [next, grid];
    for (let i = 0; i < grid.length; i++) glow[i] = grid[i] ? 1 : glow[i] * 0.82;
  };

  return {
    step(dt) {
      acc += dt;
      since += dt;
      while (acc > 110) {
        tick();
        acc -= 110;
      }
      if (since > 1600) {
        spawnGlider();
        since = 0;
      }
    },
    draw(ctx) {
      ctx.fillStyle = rgba(c.bg, 1);
      ctx.fillRect(0, 0, w, h);
      const paths = Array.from({ length: LEVELS }, () => new Path2D());
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          const g = glow[y * gw + x];
          if (g < 0.06) continue;
          paths[Math.min(LEVELS - 1, (g * LEVELS) | 0)].rect(x * C + 1, y * C + 1, C - 2, C - 2);
        }
      }
      paths.forEach((p, i) => {
        ctx.fillStyle = fills[i];
        ctx.fill(p);
      });
    },
    poke(x, y) {
      const gx = (x / C) | 0;
      const gy = (y / C) | 0;
      for (let k = 0; k < 6; k++) {
        const px = (gx + ((Math.random() * 7) | 0) - 3 + gw) % gw;
        const py = (gy + ((Math.random() * 7) | 0) - 3 + gh) % gh;
        grid[py * gw + px] = 1;
        glow[py * gw + px] = 1;
      }
    },
  };
}

// Flocking: separation, alignment and cohesion. The pointer scatters the flock.
function boids(w, h, c) {
  const n = w < 700 ? 90 : 200;
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const vx = new Float32Array(n);
  const vy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = Math.random() * w;
    py[i] = Math.random() * h;
    const a = Math.random() * Math.PI * 2;
    vx[i] = Math.cos(a) * 1.5;
    vy[i] = Math.sin(a) * 1.5;
  }
  const VIEW = 55;
  const SEP = 20;
  const MAX = 2.3;
  let mx = -1e4;
  let my = -1e4;
  let fresh = true;

  return {
    step(dt) {
      const k = dt / 16.7;
      for (let i = 0; i < n; i++) {
        let ax = 0, ay = 0, cxs = 0, cys = 0, sx = 0, sy = 0, cnt = 0;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          let dx = px[j] - px[i];
          let dy = py[j] - py[i];
          if (dx > w / 2) dx -= w; else if (dx < -w / 2) dx += w;
          if (dy > h / 2) dy -= h; else if (dy < -h / 2) dy += h;
          const d2 = dx * dx + dy * dy;
          if (d2 > VIEW * VIEW) continue;
          cnt++;
          ax += vx[j];
          ay += vy[j];
          cxs += dx;
          cys += dy;
          if (d2 < SEP * SEP) {
            sx -= dx / (d2 + 1);
            sy -= dy / (d2 + 1);
          }
        }
        if (cnt) {
          vx[i] += (ax / cnt - vx[i]) * 0.05 + (cxs / cnt) * 0.0015 + sx * 1.2;
          vy[i] += (ay / cnt - vy[i]) * 0.05 + (cys / cnt) * 0.0015 + sy * 1.2;
        }
        const dx = px[i] - mx;
        const dy = py[i] - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < 110 * 110) {
          vx[i] += (dx / Math.sqrt(d2 + 1)) * 0.6;
          vy[i] += (dy / Math.sqrt(d2 + 1)) * 0.6;
        }
        const sp = Math.hypot(vx[i], vy[i]) || 1;
        const lim = sp > MAX ? MAX / sp : sp < 1 ? 1 / sp : 1;
        vx[i] *= lim;
        vy[i] *= lim;
        px[i] = (px[i] + vx[i] * k + w) % w;
        py[i] = (py[i] + vy[i] * k + h) % h;
      }
      mx = my = -1e4;
    },
    draw(ctx) {
      ctx.fillStyle = rgba(c.bg, fresh ? 1 : 0.16);
      fresh = false;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = rgba(c.accent, 0.85);
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        ctx.moveTo(px[i], py[i]);
        ctx.lineTo(px[i] - vx[i] * 3.2, py[i] - vy[i] * 3.2);
      }
      ctx.stroke();
    },
    poke(x, y) {
      mx = x;
      my = y;
    },
  };
}

// Fireflies: pulse-coupled oscillators that slowly fall into sync.
function fireflies(w, h, c) {
  const n = w < 700 ? 70 : 170;
  const f = Array.from({ length: n }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    a: Math.random() * Math.PI * 2,
    phase: Math.random(),
    lit: 0,
  }));
  const PERIOD = 2400;
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const sctx = sprite.getContext("2d");
  const grad = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, rgba(mix(c.accent, c.ink, 0.35), 1));
  grad.addColorStop(0.18, rgba(c.accent, 0.8));
  grad.addColorStop(1, rgba(c.accent, 0));
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);

  const flash = (s) => {
    s.phase = 0;
    s.lit = 1;
    for (const o of f) {
      if (o === s) continue;
      const d = Math.hypot(o.x - s.x, o.y - s.y);
      if (d < 140) o.phase = Math.min(0.999, o.phase + 0.06 * (1 - d / 140));
    }
  };

  return {
    step(dt) {
      for (const s of f) {
        s.a += (Math.random() - 0.5) * 0.15;
        s.x = (s.x + Math.cos(s.a) * 0.25 * (dt / 16.7) + w) % w;
        s.y = (s.y + Math.sin(s.a) * 0.25 * (dt / 16.7) + h) % h;
        s.lit *= Math.pow(0.93, dt / 16.7);
        s.phase += dt / PERIOD;
      }
      for (const s of f) if (s.phase >= 1) flash(s);
    },
    draw(ctx) {
      ctx.fillStyle = rgba(c.bg, 1);
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const s of f) {
        ctx.globalAlpha = 0.12 + s.lit * 0.88;
        const r = 4 + s.lit * 22;
        ctx.drawImage(sprite, s.x - r, s.y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    },
    poke(x, y) {
      for (const s of f) if (Math.hypot(s.x - x, s.y - y) < 60 && s.lit < 0.3) s.phase = 0.995;
    },
  };
}

// Spiral waves: cyclic cellular automaton.
function cyclic(w, h, c) {
  const C = w < 700 ? 5 : 6;
  const K = 14;
  const gw = Math.ceil(w / C);
  const gh = Math.ceil(h / C);
  let grid = new Uint8Array(gw * gh);
  let next = new Uint8Array(gw * gh);
  for (let i = 0; i < grid.length; i++) grid[i] = (Math.random() * K) | 0;
  const pal = Array.from({ length: K }, (_, s) => {
    const t = 0.5 - 0.5 * Math.cos((s / K) * Math.PI * 2);
    return mix(c.bg, c.accent, Math.pow(t, 2.6) * 0.42);
  });
  const tick = () => {
    for (let y = 0; y < gh; y++) {
      const ym = ((y - 1 + gh) % gh) * gw;
      const y0 = y * gw;
      const yp = ((y + 1) % gh) * gw;
      for (let x = 0; x < gw; x++) {
        const s = grid[y0 + x];
        const t = s + 1 === K ? 0 : s + 1;
        next[y0 + x] =
          grid[ym + x] === t ||
          grid[yp + x] === t ||
          grid[y0 + ((x - 1 + gw) % gw)] === t ||
          grid[y0 + ((x + 1) % gw)] === t
            ? t
            : s;
      }
    }
    [grid, next] = [next, grid];
  };
  for (let i = 0; i < 160; i++) tick();
  let acc = 0;
  const out = blitter(gw, gh);

  return {
    step(dt) {
      acc += dt;
      while (acc > 45) {
        tick();
        acc -= 45;
      }
    },
    draw(ctx) {
      const d = out.data;
      for (let i = 0, p = 0; i < grid.length; i++, p += 4) {
        const col = pal[grid[i]];
        d[p] = col[0];
        d[p + 1] = col[1];
        d[p + 2] = col[2];
        d[p + 3] = 255;
      }
      out.draw(ctx, w, h, true);
    },
    poke(x, y) {
      const gx = (x / C) | 0;
      const gy = (y / C) | 0;
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          grid[((gy + dy + gh) % gh) * gw + ((gx + dx + gw) % gw)] = (Math.random() * K) | 0;
        }
      }
    },
  };
}

const SIMS = [
  { name: "Slime mould", make: physarum },
  { name: "Game of Life", make: life },
  { name: "Flocking", make: boids },
  { name: "Fireflies", make: fireflies },
  { name: "Spiral waves", make: cyclic },
];

(function run() {
  const canvas = document.querySelector(".hero-canvas");
  const picker = document.querySelector(".sim-picker");
  if (!canvas || !picker) return;
  const hero = canvas.closest(".hero");
  const nameEl = document.querySelector(".sim-name");
  const ctx = canvas.getContext("2d", { alpha: false });
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const asked = Number(new URLSearchParams(location.search).get("sim"));
  let index = asked >= 1 && asked <= SIMS.length ? asked - 1 : 1;
  let sim = null;
  let raf = 0;
  let last = 0;
  let visible = true;
  let size = { w: 0, h: 0 };
  let switchTimer = 0;

  const buttons = SIMS.map((s, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = String(i + 1).padStart(2, "0");
    b.setAttribute("aria-label", s.name);
    b.title = s.name;
    b.addEventListener("click", () => select(i));
    picker.appendChild(b);
    return b;
  });

  function colors() {
    const cs = getComputedStyle(document.documentElement);
    const read = (v) => cs.getPropertyValue(v).trim().split(/\s+/).map(Number);
    return { bg: read("--bg"), accent: read("--accent"), ink: read("--ink") };
  }

  function build() {
    const r = hero.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = { w: Math.round(r.width), h: Math.round(r.height) };
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sim = SIMS[index].make(size.w, size.h, colors());
    sim.draw(ctx);
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
    nameEl.textContent = SIMS[index].name;
    requestAnimationFrame(() => canvas.classList.add("on"));
  }

  function frame(t) {
    const dt = Math.min(48, t - last || 16.7);
    last = t;
    sim.step(dt);
    sim.draw(ctx);
    raf = requestAnimationFrame(frame);
  }

  function play() {
    cancelAnimationFrame(raf);
    if (reduced || !visible || document.hidden || !sim) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function select(i) {
    if (i === index) return;
    index = i;
    canvas.classList.remove("on");
    clearTimeout(switchTimer);
    switchTimer = setTimeout(() => {
      build();
      play();
    }, reduced ? 0 : 450);
  }

  hero.addEventListener(
    "pointermove",
    (e) => {
      if (!sim) return;
      const r = hero.getBoundingClientRect();
      sim.poke(e.clientX - r.left, e.clientY - r.top);
    },
    { passive: true }
  );

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    play();
  }).observe(hero);

  document.addEventListener("visibilitychange", play);

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    const r = hero.getBoundingClientRect();
    if (Math.abs(r.width - size.w) < 2 && Math.abs(r.height - size.h) < 140) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      build();
      play();
    }, 200);
  });

  // Rebuild with the new palette when the theme changes.
  new MutationObserver(() => {
    build();
    play();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  build();
  play();
})();
