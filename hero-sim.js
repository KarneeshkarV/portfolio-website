// Game of Life behind the hero. Sizes are CSS pixels; dt is milliseconds since the last frame.

const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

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

(function run() {
  const canvas = document.querySelector(".hero-canvas");
  if (!canvas) return;
  const hero = canvas.closest(".hero");
  const ctx = canvas.getContext("2d", { alpha: false });
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let sim = null;
  let raf = 0;
  let last = 0;
  let visible = true;
  let size = { w: 0, h: 0 };

  function colors() {
    const cs = getComputedStyle(document.documentElement);
    const read = (v) => cs.getPropertyValue(v).trim().split(/\s+/).map(Number);
    return { bg: read("--bg"), accent: read("--accent") };
  }

  function build() {
    const r = hero.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = { w: Math.round(r.width), h: Math.round(r.height) };
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sim = life(size.w, size.h, colors());
    sim.draw(ctx);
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
