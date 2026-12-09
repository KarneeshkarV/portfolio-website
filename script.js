const root = document.documentElement;
const header = document.querySelector(".site-header");
const navList = document.getElementById("nav-links");
const navToggle = document.querySelector(".nav-toggle");
const themeToggle = document.querySelector(".theme-toggle");
const vimHelp = document.querySelector(".vim-help");

function storage(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch (e) {
    return null;
  }
}

// Header background after scroll
function onScroll() {
  header.classList.toggle("scrolled", window.scrollY > 12);
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Mobile menu
function setMenu(open) {
  navList.classList.toggle("open", open);
  navToggle.setAttribute("aria-expanded", String(open));
}
navToggle.addEventListener("click", () => setMenu(!navList.classList.contains("open")));
navList.addEventListener("click", (e) => {
  if (e.target.closest("a")) setMenu(false);
});

// Theme
function syncThemeIcon() {
  const icon = themeToggle.querySelector("i");
  icon.className = root.dataset.theme === "light" ? "fas fa-moon" : "fas fa-sun";
}
// Follow the system theme until the visitor picks one with the toggle.
const themeColor = document.querySelector('meta[name="theme-color"]');
function applyTheme(theme) {
  root.dataset.theme = theme;
  themeColor.content = theme === "light" ? "#f4efe4" : "#0f0e0c";
  syncThemeIcon();
}
const systemLight = window.matchMedia("(prefers-color-scheme: light)");
systemLight.addEventListener("change", (e) => {
  if (!storage("theme")) applyTheme(e.matches ? "light" : "dark");
});
themeToggle.addEventListener("click", () => {
  const next = root.dataset.theme === "light" ? "dark" : "light";
  storage("theme", next);
  applyTheme(next);
});
applyTheme(root.dataset.theme);

// Active nav link
const navLinks = [...navList.querySelectorAll("a")];
const sections = navLinks.map((a) => document.querySelector(a.getAttribute("href")));
const sectionObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      navLinks.forEach((a) =>
        a.setAttribute("aria-current", String(a.getAttribute("href") === "#" + entry.target.id))
      );
    });
  },
  { rootMargin: "-45% 0px -50% 0px" }
);
sections.forEach((s) => s && sectionObserver.observe(s));

// Reveal on scroll
const revealObserver = new IntersectionObserver(
  (entries, obs) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        obs.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
);
document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

// Vim motions
function toggleHelp(force) {
  vimHelp.hidden = force === undefined ? !vimHelp.hidden : !force;
}
document.querySelector(".vim-close").addEventListener("click", () => toggleHelp(false));

const SCROLL_STEP = 0.7;
const GG_TIMEOUT = 500;
let lastG = 0;
let colon = false;

document.addEventListener("keydown", (e) => {
  const t = e.target;
  if (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === ":") {
    colon = true;
    e.preventDefault();
    return;
  }
  if (colon) {
    colon = false;
    if (e.key === "q") {
      e.preventDefault();
      if (confirm("Do you want to exit this website?")) window.location.href = "about:blank";
      return;
    }
  }

  switch (e.key) {
    case "j":
      window.scrollBy({ top: window.innerHeight * SCROLL_STEP });
      break;
    case "k":
      window.scrollBy({ top: -window.innerHeight * SCROLL_STEP });
      break;
    case "g": {
      const now = Date.now();
      if (now - lastG < GG_TIMEOUT) {
        window.scrollTo({ top: 0 });
        lastG = 0;
      } else {
        lastG = now;
      }
      break;
    }
    case "G":
      window.scrollTo({ top: document.body.scrollHeight });
      break;
    case "?":
      toggleHelp();
      break;
    case "Escape":
      toggleHelp(false);
      return;
    default:
      return;
  }
  e.preventDefault();
});

window.addEventListener("blur", () => {
  lastG = 0;
  colon = false;
});
