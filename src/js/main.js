(() => {
  const THEME_KEY = "ancymon:theme";
  const STARS_KEY = "ancymon:stars:v1";
  const STARS_TTL = 30 * 60 * 1000;
  const root = document.documentElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const themeToggle = document.getElementById("theme-toggle");
  const systemDark = matchMedia("(prefers-color-scheme: dark)");

  const getCurrentTheme = () => {
    if (root.dataset.theme === "dark" || root.dataset.theme === "light") {
      return root.dataset.theme;
    }
    return systemDark.matches ? "dark" : "light";
  };

  const applyTheme = (theme, persist = false) => {
    root.dataset.theme = theme;
    if (themeMeta) {
      themeMeta.content = theme === "dark" ? "#0e1015" : "#f3f3f7";
    }
    if (themeToggle) {
      themeToggle.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
      );
    }
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {}
    }
  };

  applyTheme(getCurrentTheme(), false);

  themeToggle?.addEventListener("click", () => {
    const next = getCurrentTheme() === "dark" ? "light" : "dark";
    applyTheme(next, true);
  });

  systemDark.addEventListener("change", (event) => {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch {}
    if (saved !== "light" && saved !== "dark") {
      applyTheme(event.matches ? "dark" : "light", false);
    }
  });

  const loader = document.getElementById("loader");
  const setProgress = (value) => {
    if (loader) {
      loader.style.setProperty("--progress", String(value));
    }
  };

  const finishBoot = () => {
    setProgress(1);
    if (!loader || !root.classList.contains("is-booting")) {
      root.classList.remove("is-booting");
      loader?.remove();
      return;
    }

    loader.classList.add("is-leaving");
    root.classList.remove("is-booting");

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      loader.remove();
    };
    loader.addEventListener("transitionend", cleanup, { once: true });
    setTimeout(cleanup, 450);
  };

  if (loader && root.classList.contains("is-booting")) {
    const startedAt = performance.now();
    const minDwellMs = 260;

    setProgress(0.25);

    const fontsReady = Promise.race([
      document.fonts?.ready || Promise.resolve(),
      new Promise((resolve) => setTimeout(resolve, 900)),
    ]).then(() => setProgress(0.65));

    const images = [...document.querySelectorAll("img")].map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.addEventListener("load", resolve, { once: true });
        img.addEventListener("error", resolve, { once: true });
      });
    });

    const imagesReady = Promise.race([
      Promise.all(images),
      new Promise((resolve) => setTimeout(resolve, 1200)),
    ]);

    Promise.all([fontsReady, imagesReady]).then(() => {
      const remaining = Math.max(0, minDwellMs - (performance.now() - startedAt));
      setTimeout(finishBoot, remaining);
    });
  } else {
    finishBoot();
  }

  const applyStars = (starsByRepo) => {
    if (!starsByRepo || typeof starsByRepo !== "object") return;
    document.querySelectorAll(".project-card[data-repo]").forEach((card) => {
      const repo = card.dataset.repo;
      const count = repo ? starsByRepo[repo] : 0;
      const node = card.querySelector(".card-stars");
      if (!node || !Number.isFinite(count) || count <= 0) return;
      node.textContent = " · " + count + (count === 1 ? " star" : " stars");
      node.hidden = false;
    });
  };

  const loadStars = async () => {
    try {
      const cached = localStorage.getItem(STARS_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Number.isFinite(parsed.t) && Date.now() - parsed.t < STARS_TTL) {
          applyStars(parsed.stars);
          return;
        }
      }
    } catch {}

    try {
      const res = await fetch("https://api.github.com/users/ancym0n/repos?per_page=30", {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return;
      const repos = await res.json();
      if (!Array.isArray(repos)) return;

      const wanted = new Set(
        [...document.querySelectorAll(".project-card[data-repo]")]
          .map((card) => card.dataset.repo)
          .filter(Boolean)
      );
      const stars = {};
      for (const repo of repos) {
        if (repo && wanted.has(repo.name) && repo.stargazers_count > 0) {
          stars[repo.name] = repo.stargazers_count;
        }
      }
      applyStars(stars);
      try {
        localStorage.setItem(STARS_KEY, JSON.stringify({ t: Date.now(), stars }));
      } catch {}
    } catch {}
  };

  loadStars();

  const toast = document.getElementById("toast");
  const copyTimers = new WeakMap();
  let toastTimer;

  const showToast = (message) => {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("show");
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  };

  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      const value = button.dataset.copy;
      if (!value) return;

      try {
        await navigator.clipboard.writeText(value);
      } catch {
        showToast("Copy manually: " + value);
        return;
      }

      const labelNode = button.querySelector(".copy-text");
      const defaultText = button.dataset.default || labelNode?.textContent || "";
      if (labelNode) labelNode.textContent = "Copied";
      button.classList.add("copied");
      showToast(button.dataset.label || "Copied");

      clearTimeout(copyTimers.get(button));
      copyTimers.set(
        button,
        setTimeout(() => {
          button.classList.remove("copied");
          if (labelNode) labelNode.textContent = defaultText;
        }, 1800)
      );
    });
  });

  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
