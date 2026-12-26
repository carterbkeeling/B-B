/* =====================================================================
   B+B's Umerica Adventure 2026 — script.js
   Vanilla JS only, no dependencies. Organized by feature:
     1. Tab / section navigation
     2. Countdown + "Day X" adventure counter (Pacific / Las Vegas time)
     3. Confetti engine
     4. Checklist (localStorage persistence)
     5. Easter eggs (10+, see comments at each one)
   ===================================================================== */
(function () {
  "use strict";

  // Always open fully scrolled to the top of the home page — overrides the
  // browser's own scroll-position restore on reload/back-forward, which
  // would otherwise reopen wherever the hero was last scrolled to.
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }
  window.scrollTo(0, 0);

  // Page loader: hides the initial pop-in/lag from the home page's own
  // images (hero photo + every scattered decoration, ~24 eager-loaded
  // <img> tags) by covering the page until all of them — plus webfonts,
  // since those also reflow text after paint — are actually ready.
  // Scoped to the home page specifically (not window's load event)
  // since that would also wait on every other page's own images, which
  // are just as eager-loaded but irrelevant to what's visible at open.
  (function initPageLoader() {
    var loader = document.getElementById("pageLoader");
    if (!loader) return;
    var hidden = false;
    function hideLoader() {
      if (hidden) return;
      hidden = true;
      loader.classList.add("loader-hidden");
      setTimeout(function () { loader.remove(); }, 500);
    }
    // Safety net: never block the page for more than a few seconds,
    // in case an image 404s or a connection stalls.
    setTimeout(hideLoader, 5000);

    var homePage = document.getElementById("home");
    var images = homePage ? Array.prototype.slice.call(homePage.querySelectorAll("img")) : [];
    var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    var imagesReady = Promise.all(images.map(function (img) {
      if (img.complete) return Promise.resolve();
      return new Promise(function (resolve) {
        img.addEventListener("load", resolve, { once: true });
        img.addEventListener("error", resolve, { once: true });
      });
    }));
    Promise.all([imagesReady, fontsReady]).then(hideLoader);
  })();

  // Christmas Mode: apply the saved (or default-on) state as early as
  // possible so there's no flash of the wrong theme. The rest of the
  // Christmas Mode logic (toggle wiring, decorations, cursors) lives in
  // its own clearly-labeled section below, right after the confetti engine.
  var XMAS_KEY = "bb-umerica-xmas-mode-v1";
  function getXmasMode() {
    try {
      var saved = localStorage.getItem(XMAS_KEY);
      return saved === null ? true : saved === "1";
    } catch (e) {
      return true;
    }
  }
  document.documentElement.classList.toggle("xmas-mode", getXmasMode());

  // Christmas Mode decoration data + builders, declared up here (rather
  // than down in the "CHRISTMAS MODE" section where the rest of the
  // toggle/cursor/light-strand logic lives) so showPage() below can call
  // fillPageDecor() for the very first page shown on load — function
  // declarations are hoisted, but this plain array needs to already be
  // assigned by then, which it is since this line runs before showPage()
  // is ever called.
  var XMAS_ICON_IDS = [
    "xmas-snowflake", "xmas-snowman", "xmas-gift", "xmas-tree", "xmas-lights",
    "xmas-santahat", "xmas-mistletoe", "xmas-stocking", "xmas-reindeer", "xmas-tree"
  ];

  function makeIconSvg(iconId, size, rotationDeg) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    var extra = "";
    if (iconId === "xmas-lights") extra = " xmas-icon-lights";
    if (iconId === "xmas-gift") extra = " xmas-icon-gift";
    if (iconId === "xmas-tree") extra = " xmas-icon-tree";
    svg.setAttribute("class", "xmas-icon" + extra);
    var isLights = iconId === "xmas-lights";
    svg.setAttribute("width", isLights ? size * 1.8 : size);
    svg.setAttribute("height", isLights ? size * 0.56 : size);
    svg.style.setProperty("--xmas-rot", rotationDeg + "deg");
    if (iconId === "xmas-gift" || iconId === "xmas-tree") {
      svg.setAttribute("tabindex", "0");
      svg.setAttribute("role", "button");
      svg.setAttribute("aria-label", iconId === "xmas-gift" ? "Open this gift" : "Shake this tree");
    }
    var use = document.createElementNS(ns, "use");
    use.setAttributeNS("http://www.w3.org/1999/xlink", "href", "#" + iconId);
    use.setAttribute("href", "#" + iconId);
    svg.appendChild(use);
    return svg;
  }

  // Scatters icons down a page's own left/right gutters, spaced by real
  // measured height (not guessed slots), so dense coverage scales with
  // however long that specific page's content turns out to be. Runs once
  // per page, the first time it's actually shown (showPage() calls this),
  // since a display:none page measures scrollHeight as 0. Pass force:true
  // to rebuild from scratch — used by positionXmasHeroPhoto() below, since
  // the home page's first fill happens before the Christmas hero photo has
  // resized the hero to its full (taller) height, which otherwise leaves
  // the bottom of that now-expanded section with no icons at all.
  function fillPageDecor(page, force) {
    if (!page) return;
    if (page.dataset.xmasFilled && !force) return;
    page.dataset.xmasFilled = "true";
    var oldLayer = page.querySelector(".xmas-decor-layer");
    if (oldLayer) oldLayer.remove();
    var layer = document.createElement("div");
    layer.className = "xmas-decor-layer";
    layer.setAttribute("aria-hidden", "true");

    var totalHeight = page.scrollHeight || 1200;
    var narrow = window.innerWidth < 640;
    var interval = narrow ? 320 : 70;
    var topMargin = 70;
    var bottomMargin = 50;
    var columns = narrow ? ["left"] : ["left", "right"];
    var iconIdx = 0;

    columns.forEach(function (side, colIdx) {
      var offset = colIdx === 1 ? interval / 2 : 0;
      for (var y = topMargin + offset; y < totalHeight - bottomMargin; y += interval) {
        var iconId = XMAS_ICON_IDS[iconIdx % XMAS_ICON_IDS.length];
        var size = narrow ? 16 : 26 + (iconIdx % 4) * 5;
        var rot = ((iconIdx * 37) % 46) - 23;
        var icon = makeIconSvg(iconId, size, rot);
        icon.style.top = y + "px";
        icon.style[side] = (narrow ? 1 : 2 + (iconIdx % 4) * 5) + "px";
        if (iconIdx % 5 === 0) {
          icon.classList.add("xmas-twinkle");
          icon.style.setProperty("--xmas-delay", (iconIdx % 11) * 0.27 + "s");
        }
        layer.appendChild(icon);
        iconIdx++;
      }
    });

    page.insertBefore(layer, page.firstChild);
  }

  /* -------------------------------------------------------------------
     TRIP CONFIG — edit here if the date ever changes
     ------------------------------------------------------------------- */
  // Arrival date, expressed as Las Vegas / Pacific *wall clock* time.
  // Handled with real timezone math below (handles PST/PDT automatically).
  var TRIP_YEAR = 2026, TRIP_MONTH = 11, TRIP_DAY = 1; // November 1, 2026
  var TRIP_TZ = "America/Los_Angeles";

  /* Returns the millisecond offset between UTC and America/Los_Angeles
     for the given Date instant. Works correctly across the DST boundary
     because it derives the offset from the actual calendar date, not a
     hardcoded UTC-7/UTC-8 assumption. */
  function tzOffsetMs(date, timeZone) {
    var utcString = date.toLocaleString("en-US", { timeZone: "UTC" });
    var tzString = date.toLocaleString("en-US", { timeZone: timeZone });
    return new Date(utcString).getTime() - new Date(tzString).getTime();
  }

  /* Builds the exact UTC instant corresponding to a Y/M/D 00:00:00
     wall-clock time in the given IANA timezone. */
  function zonedMidnightUTC(year, month, day, timeZone) {
    // First guess: treat the wall-clock numbers as if they were UTC.
    var guess = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
    var offset = tzOffsetMs(guess, timeZone);
    return new Date(guess.getTime() + offset);
  }

  var TRIP_START_UTC = zonedMidnightUTC(TRIP_YEAR, TRIP_MONTH, TRIP_DAY, TRIP_TZ);

  // Christmas Mode only: once the trip's own celebration state kicks in,
  // the "day of the adventure" counter is swapped for a countdown to this
  // date instead (see updateDayOfAdventure() below). Edit here if the
  // reunion date ever changes.
  var XMAS_REUNION_YEAR = 2027, XMAS_REUNION_MONTH = 2, XMAS_REUNION_DAY = 20;
  var XMAS_REUNION_UTC = zonedMidnightUTC(XMAS_REUNION_YEAR, XMAS_REUNION_MONTH, XMAS_REUNION_DAY, TRIP_TZ);

  /* -------------------------------------------------------------------
     1. TAB / SECTION NAVIGATION
     ------------------------------------------------------------------- */
  var tocButtons = document.querySelectorAll(".toc-btn");
  var pages = document.querySelectorAll(".page");

  var jackpotAudio = document.getElementById("jackpotAudio");
  var siteAudio = document.getElementById("siteAudio");
  var dinerAudio = document.getElementById("dinerAudio");
  var chrimbusTreeAudio = document.getElementById("chrimbusTreeAudio");
  var boogiePausedByUser = false;

  // Autoplay-with-sound is blocked by browsers until a user gesture happens,
  // so try immediately, then fall back to starting on the first interaction.
  if (siteAudio) {
    var trySitePlay = function () {
      if (boogiePausedByUser) return;
      siteAudio.play().catch(function () {});
    };
    trySitePlay();
    ["pointerdown", "keydown"].forEach(function (evt) {
      window.addEventListener(evt, function startOnGesture() {
        if (siteAudio.paused) trySitePlay();
        window.removeEventListener(evt, startOnGesture);
      });
    });
  }

  /* Egg 13: "Pause/Resume the Boogie" button toggles the background music. */
  var boogieToggleBtn = document.getElementById("boogieToggleBtn");
  if (boogieToggleBtn && siteAudio) {
    boogieToggleBtn.addEventListener("click", function () {
      if (siteAudio.paused) {
        boogiePausedByUser = false;
        siteAudio.play().catch(function () {});
        boogieToggleBtn.textContent = "Pause the Boogie";
      } else {
        boogiePausedByUser = true;
        siteAudio.pause();
        boogieToggleBtn.textContent = "Resume the Boogie";
      }
    });
  }

  /* Pause the music when the washi tape link opens YouTube in a new tab,
     and resume it when the user comes back to this tab. */
  var washiTapeLink = document.getElementById("washiTapeLink");
  var pausedForWashiTape = false;
  if (washiTapeLink && siteAudio) {
    washiTapeLink.addEventListener("click", function () {
      if (!siteAudio.paused) {
        pausedForWashiTape = true;
        siteAudio.pause();
      }
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "visible" || !pausedForWashiTape) return;
      pausedForWashiTape = false;
      var activePage = document.querySelector(".page.active");
      var onMusicFreePage = activePage && (activePage.id === "secret" || activePage.id === "diner" || activePage.id === "chrimbus-tree");
      if (!boogiePausedByUser && !onMusicFreePage) {
        siteAudio.play().catch(function () {});
      }
    });
  }

  function showPage(id, opts) {
    opts = opts || {};
    var found = false;
    pages.forEach(function (p) {
      var match = p.id === id;
      if (match) found = true;
      p.classList.toggle("active", match);
      if (match) {
        p.hidden = false;
        fillPageDecor(p);
      }
    });
    if (!found) return;
    if (jackpotAudio) {
      if (id === "secret") {
        jackpotAudio.currentTime = 0;
        jackpotAudio.play().catch(function () {});
      } else {
        jackpotAudio.pause();
      }
    }
    if (dinerAudio) {
      if (id === "diner") {
        dinerAudio.currentTime = 0;
        dinerAudio.play().catch(function () {});
      } else {
        dinerAudio.pause();
      }
    }
    if (chrimbusTreeAudio) {
      if (id === "chrimbus-tree") {
        chrimbusTreeAudio.currentTime = 0;
        chrimbusTreeAudio.play().catch(function () {});
      } else {
        chrimbusTreeAudio.pause();
      }
    }
    if (siteAudio) {
      if (id === "secret" || id === "diner" || id === "chrimbus-tree") {
        siteAudio.pause();
      } else if (!boogiePausedByUser) {
        siteAudio.play().catch(function () {});
      }
    }
    tocButtons.forEach(function (b) {
      var isMatch = b.dataset.target === id;
      if (isMatch) {
        b.setAttribute("aria-current", "page");
      } else {
        b.removeAttribute("aria-current");
      }
    });
    if (!opts.skipHash) {
      history.replaceState(null, "", "#" + id);
    }
    if (!opts.skipScroll) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  tocButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      showPage(btn.dataset.target);
    });
  });

  // Deep-link support: open directly to a hash if present & valid.
  (function initialPage() {
    var hash = window.location.hash.replace("#", "");
    var valid = hash && document.getElementById(hash) && document.getElementById(hash).classList.contains("page");
    // skipHash avoids a browser quirk where rewriting the URL fragment to
    // match an element's id (even via replaceState) can trigger an
    // auto-scroll to that element on initial load.
    showPage(valid ? hash : "home", { skipScroll: true, skipHash: true });
  })();

  /* -------------------------------------------------------------------
     2. COUNTDOWN + DAY-OF-ADVENTURE COUNTER
     ------------------------------------------------------------------- */
  var countdownState = document.getElementById("countdownState");
  var celebrationState = document.getElementById("celebrationState");
  var elDays = document.getElementById("cd-days");
  var elHours = document.getElementById("cd-hours");
  var elMins = document.getElementById("cd-mins");
  var elSecs = document.getElementById("cd-secs");
  var dayOfCount = document.getElementById("dayOfCount");
  var dayOfDate = document.getElementById("dayOfDate");

  var celebrationTriggered = false;

  function pad(n) { return String(n).padStart(2, "0"); }

  function tick() {
    var now = new Date();
    var diff = TRIP_START_UTC.getTime() - now.getTime();

    if (diff <= 0) {
      if (!celebrationTriggered) {
        celebrationTriggered = true;
        enterCelebrationMode();
      }
      updateDayOfAdventure(now);
      return;
    }

    var totalSeconds = Math.floor(diff / 1000);
    var days = Math.floor(totalSeconds / 86400);
    var hours = Math.floor((totalSeconds % 86400) / 3600);
    var mins = Math.floor((totalSeconds % 3600) / 60);
    var secs = totalSeconds % 60;

    elDays.textContent = pad(days);
    elHours.textContent = pad(hours);
    elMins.textContent = pad(mins);
    elSecs.textContent = pad(secs);
  }

  function enterCelebrationMode() {
    countdownState.hidden = true;
    celebrationState.hidden = false;
    launchConfetti(9000);
  }

  /* Pressing the hero's own empty background (not any button, link, or
     clickable decoration within it) re-triggers the snow/confetti burst,
     with a longer duration so it has time to fully fall rather than
     getting cut off mid-flight. */
  var heroSection = document.querySelector(".hero");
  if (heroSection) {
    heroSection.addEventListener("click", function (e) {
      if (e.target.closest("button, a, input, label, .xmas-icon-gift, .xmas-icon-tree")) return;
      launchConfetti(9000);
    });
  }

  function updateDayOfAdventure(now) {
    if (document.documentElement.classList.contains("xmas-mode")) {
      var msUntilReunion = XMAS_REUNION_UTC.getTime() - now.getTime();
      var daysUntil = Math.max(0, Math.ceil(msUntilReunion / 86400000));
      dayOfCount.textContent = "~" + daysUntil;
      dayOfDate.textContent = "Based on February 20th Arrival in Shanghai";
      return;
    }
    var msSinceStart = now.getTime() - TRIP_START_UTC.getTime();
    var dayNumber = Math.floor(msSinceStart / 86400000) + 1;
    dayOfCount.textContent = dayNumber;
    dayOfDate.textContent = now.toLocaleDateString("en-US", {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
      timeZone: TRIP_TZ
    }) + " (Vegas time)";
  }

  // If we happen to load the page after the trip has already started
  // (e.g. testing, or just... it's November now), show the right state
  // immediately instead of waiting for the first tick to flip it.
  if (Date.now() >= TRIP_START_UTC.getTime()) {
    celebrationTriggered = true;
    countdownState.hidden = true;
    celebrationState.hidden = false;
    updateDayOfAdventure(new Date());
  }

  tick();
  setInterval(tick, 1000);

  /* Easter egg: double-click the countdown to see a silly "alternate
     stat" — how many days you two have been talking, framed as a joke. */
  var countdownEl = document.getElementById("countdown");
  var altStatShown = false;
  countdownEl.addEventListener("dblclick", function () {
    if (altStatShown) return;
    altStatShown = true;
    var original = countdownEl.innerHTML;
    countdownEl.innerHTML =
      '<p style="font-family:var(--font-hand);font-size:1.1rem;max-width:22em;">' +
      "regardless of how many days this countdown clock reads at time of viewing I can confidently say it's way too long" +
      "</p>";
    setTimeout(function () {
      countdownEl.innerHTML = original;
      // re-grab refs since innerHTML replaced the nodes
      elDays = document.getElementById("cd-days");
      elHours = document.getElementById("cd-hours");
      elMins = document.getElementById("cd-mins");
      elSecs = document.getElementById("cd-secs");
      altStatShown = false;
    }, 3200);
  });

  /* -------------------------------------------------------------------
     3. CONFETTI ENGINE (canvas-based, no dependencies)
     ------------------------------------------------------------------- */
  var canvas = document.getElementById("confettiCanvas");
  var ctx = canvas.getContext("2d");
  var confettiPieces = [];
  var confettiRunning = false;
  var confettiColors = ["#ff2d55", "#ffd23f", "#3ddcff", "#9c5cff", "#d4ff3a", "#ff8c00"];

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  // Pieces fall in DOCUMENT coordinates (not viewport-relative), always
  // starting just above the true top of the page, so a tall page gets a
  // piece that visibly travels the whole way down it as you scroll,
  // rather than one that's really only ever falling across whatever one
  // viewport-height happened to be on screen when it spawned.
  function docHeight() {
    return document.documentElement.scrollHeight;
  }

  function makePiece() {
    return {
      type: "confetti",
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 500,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 10,
      color: confettiColors[Math.floor(Math.random() * confettiColors.length)],
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 10,
      speedY: 2 + Math.random() * 3,
      speedX: (Math.random() - 0.5) * 2
    };
  }

  // Christmas Mode: snowflakes stand in for confetti wherever launchConfetti()
  // is called (see "CHRISTMAS MODE" section below) — same engine/canvas/loop,
  // just a gentler, white, swaying piece instead of a fast colorful rectangle.
  var snowColors = ["#ffffff", "#eaf6ff", "#dcefff"];
  function makeSnowPiece() {
    return {
      type: "snow",
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 500,
      r: 2 + Math.random() * 4,
      color: snowColors[Math.floor(Math.random() * snowColors.length)],
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 2,
      speedY: 0.6 + Math.random() * 1.6,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.01 + Math.random() * 0.02,
      swayAmp: 0.4 + Math.random() * 1.1
    };
  }

  var bananaSources = [
    "images/bananas/banana-1.webp",
    "images/bananas/banana-2.png",
    "images/bananas/banana-3.webp",
    "images/bananas/banana-4.webp",
    "images/bananas/banana-5.webp"
  ];
  var bananaImages = bananaSources.map(function (src) {
    var img = new Image();
    img.src = src;
    return img;
  });

  function makeBananaPiece() {
    var size = 30 + Math.random() * 55;
    return {
      type: "banana",
      img: bananaImages[Math.floor(Math.random() * bananaImages.length)],
      x: Math.random() * canvas.width,
      y: -40 - Math.random() * 500,
      size: size,
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 6,
      speedY: 1.5 + Math.random() * 2.5,
      speedX: (Math.random() - 0.5) * 1.5
    };
  }

  // The duration argument is only a safety clear now that pieces despawn
  // naturally once they pass the bottom of the actual page (see
  // confettiLoop below) — a tall page takes a lot longer to fall the
  // full length of than a short one, so this scales with the page's real
  // height rather than being a fixed guess that could cut pieces off
  // mid-fall on a long page.
  function confettiSafetyMs(durationMs) {
    return Math.max(durationMs || 3000, docHeight() * 20 + 4000);
  }

  var confettiTimer = null;
  function launchConfetti(durationMs) {
    var isXmas = document.documentElement.classList.contains("xmas-mode");
    var count = isXmas ? 110 : 160;
    for (var i = 0; i < count; i++) confettiPieces.push(isXmas ? makeSnowPiece() : makePiece());
    canvas.style.display = "block";
    if (!confettiRunning) {
      confettiRunning = true;
      requestAnimationFrame(confettiLoop);
    }
    if (confettiTimer) clearTimeout(confettiTimer);
    confettiTimer = setTimeout(function () {
      confettiPieces = [];
    }, confettiSafetyMs(durationMs));
  }

  function launchBananaRain(durationMs) {
    var count = 70;
    for (var i = 0; i < count; i++) confettiPieces.push(makeBananaPiece());
    canvas.style.display = "block";
    if (!confettiRunning) {
      confettiRunning = true;
      requestAnimationFrame(confettiLoop);
    }
    if (confettiTimer) clearTimeout(confettiTimer);
    confettiTimer = setTimeout(function () {
      confettiPieces = [];
    }, confettiSafetyMs(durationMs));
  }

  function confettiLoop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (confettiPieces.length === 0) {
      confettiRunning = false;
      canvas.style.display = "none";
      return;
    }
    var scrollY = window.scrollY || window.pageYOffset || 0;
    confettiPieces.forEach(function (p) {
      if (p.type === "snow") {
        p.y += p.speedY;
        p.swayPhase += p.swaySpeed;
        p.x += Math.sin(p.swayPhase) * p.swayAmp;
        p.rotation += p.rotSpeed;
      } else {
        p.y += p.speedY;
        p.x += p.speedX;
        p.rotation += p.rotSpeed;
      }
      // p.y/p.x are document-relative so a piece keeps falling the whole
      // way down a tall page rather than just across one viewport-height;
      // subtract the current scroll to get where that actually is on screen.
      ctx.save();
      ctx.translate(p.x, p.y - scrollY);
      ctx.rotate((p.rotation * Math.PI) / 180);
      if (p.type === "banana") {
        ctx.drawImage(p.img, -p.size / 2, -p.size / 2, p.size, p.size);
      } else if (p.type === "snow") {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.5)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-p.r * 1.8, 0); ctx.lineTo(p.r * 1.8, 0);
        ctx.moveTo(0, -p.r * 1.8); ctx.lineTo(0, p.r * 1.8);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    });
    var bottomY = docHeight();
    confettiPieces = confettiPieces.filter(function (p) { return p.y < bottomY + 30; });
    requestAnimationFrame(confettiLoop);
  }

  /* =====================================================================
     CHRISTMAS MODE — toggle, per-page decorations, holiday cursor labels.
     Everything here is purely additive and reversible: it only ever adds
     a class, injects decorative (pointer-events: none) nodes, or swaps
     button labels/cursor styles while "xmas-mode" is present on <html>.
     Turning the "Christmas Mode" footer widget off restores the original
     site exactly — nothing is deleted or rewritten to make room for it.
     ===================================================================== */
  (function initChristmasMode() {
    var xmasToggleBtn = document.getElementById("xmasToggleBtn");
    var cursorBtns = document.querySelectorAll("#cursorOptions button");
    var NORMAL_CURSOR_LABELS = { heart: "💗 heart", star: "⭐ star", sparkle: "✨ sparkle" };
    var XMAS_CURSOR_LABELS = { heart: "❄️ snowflake", star: "🎅 santa hat", sparkle: "🎀 candy cane" };

    function applyCursorLabels(on) {
      cursorBtns.forEach(function (btn) {
        var key = btn.dataset.cursor;
        var labels = on ? XMAS_CURSOR_LABELS : NORMAL_CURSOR_LABELS;
        if (labels[key]) btn.textContent = labels[key];
      });
    }

    /* --- Home-page hero text swaps -----------------------------------
       Generic: each selector's plain textContent flips to its Christmas
       string and back. The original is captured into a data attribute
       the first time this runs, so it's restored exactly regardless of
       what the real copy says. */
    var XMAS_TEXT_SWAPS = [
      { selector: ".eyebrow-sticker", xmas: "IT'S CHRIMBUS BABY" },
      { selector: ".hero-deco.deco-tr .mini-sticker", xmas: "Why the f*ck is it so cold" },
      { selector: ".celebration-kicker", xmas: "SANTA'S BOUNTY AWAITS" },
      { selector: ".hero-deco.deco-bl .polaroid-caption", xmas: "You are the reason Jesus exists!" },
      { selector: ".dayof-wrap .countdown-kicker", xmas: "DAYS UNTIL I SEE YOU AGAIN:" },
      { selector: ".hero-deco.deco-br .handwritten-note", xmas: "Your toes will be very cold" },
      { selector: ".fake-error-body", xmas: "I don't have anything clever to change out here so this is still a reminder that I love you <3" }
    ];
    function applyXmasTextSwaps(on) {
      XMAS_TEXT_SWAPS.forEach(function (item) {
        var el = document.querySelector(item.selector);
        if (!el) return;
        if (el.dataset.xmasNormal === undefined) el.dataset.xmasNormal = el.textContent;
        el.textContent = on ? item.xmas : el.dataset.xmasNormal;
      });
    }

    // Same idea as XMAS_TEXT_SWAPS, but for elements like the footer
    // blinkie badges whose text is split across several <span> lines
    // (each one its own row in the badge's flex column) rather than a
    // single text node — innerHTML swap needed to keep that structure.
    var XMAS_HTML_SWAPS = [
      { selector: ".blinkie-1", xmas: "<span>CHARRRLRIRIE</span><span>BROWN</span>" },
      { selector: ".blinkie-2", xmas: "<span>I THINK MOOSE &amp;</span><span>JUNE LIKE YOU</span><span>BETTER</span>" },
      { selector: ".blinkie-3", xmas: "<span>MY BALLS ARE</span><span>SOON TO BE</span><span>UN-LEAKED</span>" },
      { selector: ".blinkie-4", xmas: "<span>WHAT DID YOU WRITE</span><span>IN THOSE EASTER</span><span>EGG ENVELOPES</span>" },
      { selector: ".blinkie-5", xmas: "<span>ALREADY THINKING</span><span>OF GIFTS FOR</span><span>FEBRUARY</span>" },
      { selector: ".blinkie-6", xmas: "<span>KEEP THE SHIT</span><span>SHOES WARM</span><span>FOR ME</span>" }
    ];
    function applyXmasHtmlSwaps(on) {
      XMAS_HTML_SWAPS.forEach(function (item) {
        var el = document.querySelector(item.selector);
        if (!el) return;
        if (el.dataset.xmasNormalHtml === undefined) el.dataset.xmasNormalHtml = el.innerHTML;
        el.innerHTML = on ? item.xmas : el.dataset.xmasNormalHtml;
      });
    }

    // Title: needs innerHTML (title-line-2 has a <br>, and the Christmas
    // version doesn't need the styled "+" span), so it's handled on its
    // own rather than through the generic textContent table above.
    var titleLine1 = document.querySelector(".site-title .title-line-1");
    var titleLine2 = document.querySelector(".site-title .title-line-2");
    var NORMAL_TITLE_LINE1 = titleLine1 ? titleLine1.innerHTML : "";
    var NORMAL_TITLE_LINE2 = titleLine2 ? titleLine2.innerHTML : "";
    function applyXmasTitle(on) {
      if (titleLine1) titleLine1.innerHTML = on ? "\uD83C\uDD71\uFE0F-son's" : NORMAL_TITLE_LINE1;
      if (titleLine2) titleLine2.innerHTML = on ? "GREETINGS" : NORMAL_TITLE_LINE2;
    }

    // Hero background photo: swap the <img> src/alt to the one stashed
    // in data-xmas-src/data-xmas-alt, and back to the original.
    var heroBgImg = document.getElementById("heroBgImg");
    var NORMAL_HERO_BG_SRC = heroBgImg ? heroBgImg.src : "";
    var NORMAL_HERO_BG_ALT = heroBgImg ? heroBgImg.alt : "";
    function applyXmasHeroBg(on) {
      if (!heroBgImg) return;
      if (on && heroBgImg.dataset.xmasSrc) {
        heroBgImg.src = heroBgImg.dataset.xmasSrc;
        heroBgImg.alt = heroBgImg.dataset.xmasAlt || NORMAL_HERO_BG_ALT;
      } else {
        heroBgImg.src = NORMAL_HERO_BG_SRC;
        heroBgImg.alt = NORMAL_HERO_BG_ALT;
      }
    }

    // Measures the neon header's real rendered height (it varies with
    // viewport width via a clamp()'d font-size, so no fixed CSS value
    // can track it) and pushes the hero photo down to clear it, with
    // some breathing room. Re-measured on resize and on mode toggle.
    var heroEyebrow = document.querySelector(".eyebrow-sticker");
    function positionXmasHeroPhoto() {
      if (!heroBgImg || !heroEyebrow) return;
      var hero = heroBgImg.closest(".hero");
      if (!hero) return;
      if (!document.documentElement.classList.contains("xmas-mode")) {
        heroBgImg.style.top = "";
        heroBgImg.style.height = "";
        hero.style.minHeight = "";
        return;
      }
      var heroTop = hero.getBoundingClientRect().top;
      var eyebrowBottom = heroEyebrow.getBoundingClientRect().bottom;
      var gap = 40;
      var top = Math.max(0, Math.round(eyebrowBottom - heroTop + gap));
      heroBgImg.style.top = top + "px";
      // object-fit:contain + height:auto on an absolutely-positioned
      // replaced element ignores the bottom:0 constraint and sizes from
      // the intrinsic ratio alone, which can render taller than the
      // hero's fixed min-height and get clipped by its overflow:hidden.
      // Explicitly size the image from its natural ratio, then grow the
      // hero to match so the whole photo is always on screen.
      if (heroBgImg.naturalWidth && heroBgImg.naturalHeight) {
        var imgHeight = Math.round(hero.clientWidth * (heroBgImg.naturalHeight / heroBgImg.naturalWidth));
        // The hero's own min-height is only a floor: once the gift
        // button/countdown content (plus everything scattered down the
        // sides) needs more room than that, the hero grows taller to fit
        // it regardless. A photo sized to imgHeight alone would then end
        // partway down the hero, leaving a bare patch of the hero's own
        // dark pattern below it instead of photo. Re-measure the hero's
        // real rendered height after setting the floor, and stretch the
        // photo (object-fit:cover crops/scales rather than distorting)
        // to reach all the way to the actual bottom, whichever is taller.
        hero.style.minHeight = (top + imgHeight + 40) + "px";
        var realHeroHeight = hero.getBoundingClientRect().height;
        var fillHeight = Math.max(imgHeight, Math.round(realHeroHeight - top));
        heroBgImg.style.height = fillHeight + "px";
        // The home page's icon scatter is measured and built before this
        // resize happens, so it undercounts the page's real (taller)
        // height — rebuild it now that the hero's true height is known.
        var homePage = hero.closest(".page");
        if (homePage) fillPageDecor(homePage, true);
      }
    }
    if (heroBgImg) heroBgImg.addEventListener("load", positionXmasHeroPhoto);
    window.addEventListener("resize", function () {
      clearTimeout(window.__xmasHeroResizeTimer);
      window.__xmasHeroResizeTimer = setTimeout(positionXmasHeroPhoto, 150);
    });

    // Corner-doodle easter egg: swap its thumbnail + link target to the
    // Christmas-only photo pair, and back. The 5-click secret-message
    // counter in the egg-13-ish section below is untouched either way.
    var doodleHeartLink = document.getElementById("doodleHeart");
    var doodleHeartImg = document.getElementById("doodleHeartImg");
    var NORMAL_DOODLE_HREF = doodleHeartLink ? doodleHeartLink.getAttribute("href") : "";
    var NORMAL_DOODLE_SRC = doodleHeartImg ? doodleHeartImg.getAttribute("src") : "";
    function applyXmasCornerDoodle(on) {
      if (!doodleHeartLink || !doodleHeartImg) return;
      if (on && doodleHeartLink.dataset.xmasHref) {
        doodleHeartLink.setAttribute("href", doodleHeartLink.dataset.xmasHref);
        doodleHeartImg.setAttribute("src", doodleHeartImg.dataset.xmasSrc || NORMAL_DOODLE_SRC);
      } else {
        doodleHeartLink.setAttribute("href", NORMAL_DOODLE_HREF);
        doodleHeartImg.setAttribute("src", NORMAL_DOODLE_SRC);
      }
    }

    // Hero ticker: a static swap now (no longer needs the live day count),
    // so it's just applied/restored here like the rest of XMAS_TEXT_SWAPS.
    // Hardcoded rather than read live from the DOM: by the time this runs,
    // updateDayOfAdventure() (see near the top of this file) may already
    // have overwritten the ticker once during early page-load init, since
    // Christmas Mode defaults to on — so the DOM can no longer be trusted
    // to still hold the untouched original text.
    var heroTickerContents = document.querySelectorAll(".hero-ticker .ticker-content");
    var NORMAL_HERO_TICKER = "\u2708 13 TIME ZONES APART, 18 HOUR FLIGHT, A MILLION SMILES TO BE HAD \u2022  " +
      "\uD83E\uDDCB LET ME KNOW YOUR COFFEE ORDER FOR WHEN YOU LAND  \u2022  " +
      "\uD83C\uDFB0 THE HOUSE ALWAYS WINS, EXCEPT WHEN BETTY'S PLAYING  \u2022  " +
      "\uD83D\uDDA4 ELVIS AWAITS  \u2022  " +
      "\uD83D\uDEEB WALKIE TALKIES CHARGED AND READY FOR THE ROAD  \u2022  " +
      "\uD83C\uDF35 SEASONABLY COOL TEMPERATURES BUT STILL KINDA WAY TOO BRIGHT & HOT  \u2022  ";
    var XMAS_HERO_TICKER = "\uD83C\uDF84 MERRY CHRISTMAS FROM UMERICA  \u2022  " +
      "\uD83C\uDF81 THE GREATEST GIFT IS YOU  \u2022  " +
      "\uD83C\uDFB0 LAS VEGAS LOWKEY HIGHKEY BLOWS WITHOUT YOU  \u2022  " +
      "\uD83D\uDCBC NEVER BEEN MORE READY TO QUIT ME JOB  \u2022  " +
      "\uD83E\uDD52 WHERE TF DID YOU HIDE THE PICKLE  \u2022  ";
    function applyXmasHeroTicker(on) {
      var text = on ? XMAS_HERO_TICKER : NORMAL_HERO_TICKER;
      heroTickerContents.forEach(function (el) { el.textContent = text; });
    }

    // Ransom note: "SHE IS COMING" -> "I AM COMING". Needs innerHTML since
    // each letter is its own span (cycling r1-r4 for per-letter color).
    var ransomNoteText = document.getElementById("ransomNoteText");
    var NORMAL_RANSOM_HTML = ransomNoteText ? ransomNoteText.innerHTML : "";
    var XMAS_RANSOM_HTML =
      '<span class="ransom-letter r1">I</span>&rsquo;<span class="ransom-letter r2">M</span> ' +
      '<span class="ransom-letter r3">C</span><span class="ransom-letter r4">O</span>' +
      '<span class="ransom-letter r1">M</span><span class="ransom-letter r2">I</span>' +
      '<span class="ransom-letter r3">N</span><span class="ransom-letter r4">G</span> ' +
      '<span class="ransom-letter r1">T</span><span class="ransom-letter r2">O</span> ' +
      '<span class="ransom-letter r3">Y</span><span class="ransom-letter r4">O</span><span class="ransom-letter r1">U</span> ' +
      '<span class="ransom-letter r2">N</span><span class="ransom-letter r3">E</span>' +
      '<span class="ransom-letter r4">X</span><span class="ransom-letter r1">T</span>';
    function applyXmasRansomNote(on) {
      if (!ransomNoteText) return;
      ransomNoteText.innerHTML = on ? XMAS_RANSOM_HTML : NORMAL_RANSOM_HTML;
    }

    // Zine-strip polaroid photo: swap to the attached star-ornament photo.
    var zinePolaroidImg = document.getElementById("zinePolaroidImg");
    var NORMAL_ZINE_PHOTO_SRC = zinePolaroidImg ? zinePolaroidImg.getAttribute("src") : "";
    function applyXmasZinePhoto(on) {
      if (!zinePolaroidImg) return;
      if (on && zinePolaroidImg.dataset.xmasSrc) {
        zinePolaroidImg.setAttribute("src", zinePolaroidImg.dataset.xmasSrc);
      } else {
        zinePolaroidImg.setAttribute("src", NORMAL_ZINE_PHOTO_SRC);
      }
    }

    // Zine-strip polaroid caption: "shining star" needs its own gold,
    // star-covered styling (nested markup), so it's handled here instead
    // of through the generic textContent table above.
    var zineCaption = document.querySelector(".zine-strip .polaroid-caption");
    var NORMAL_ZINE_CAPTION = zineCaption ? zineCaption.textContent : "";
    var XMAS_ZINE_CAPTION_HTML =
      'You are my <span class="shining-star-text">\u2726 shining star \u2726</span>';
    function applyXmasZineCaption(on) {
      if (!zineCaption) return;
      zineCaption.innerHTML = on ? XMAS_ZINE_CAPTION_HTML : NORMAL_ZINE_CAPTION;
    }

    // Kimchi jar photo: swap to the version with a santa hat on the lid.
    var kimchiJarImg = document.getElementById("kimchiJarImg");
    var NORMAL_KIMCHI_SRC = kimchiJarImg ? kimchiJarImg.getAttribute("src") : "";
    function applyXmasKimchiJar(on) {
      if (!kimchiJarImg) return;
      if (on && kimchiJarImg.dataset.xmasSrc) {
        kimchiJarImg.setAttribute("src", kimchiJarImg.dataset.xmasSrc);
      } else {
        kimchiJarImg.setAttribute("src", NORMAL_KIMCHI_SRC);
      }
    }

    // "ADVISORY" hover joke: the tooltip text lives in data-joke, read
    // live by the hover handler in the easter-egg section further down,
    // so swapping the attribute here is all that's needed.
    var advisoryJokeBtn = document.querySelector("[data-xmas-joke]");
    var NORMAL_JOKE_TEXT = advisoryJokeBtn ? advisoryJokeBtn.getAttribute("data-joke") : "";
    function applyXmasJoke(on) {
      if (!advisoryJokeBtn) return;
      advisoryJokeBtn.setAttribute("data-joke", on ? advisoryJokeBtn.dataset.xmasJoke : NORMAL_JOKE_TEXT);
    }

    function setXmasMode(on) {
      document.documentElement.classList.toggle("xmas-mode", on);
      try { localStorage.setItem(XMAS_KEY, on ? "1" : "0"); } catch (e) { /* ignore */ }
      if (xmasToggleBtn) {
        xmasToggleBtn.textContent = on ? "Turn Christmas Mode OFF" : "Turn Christmas Mode ON";
        xmasToggleBtn.classList.toggle("is-off", !on);
      }
      applyCursorLabels(on);
      applyXmasTextSwaps(on);
      applyXmasHtmlSwaps(on);
      applyXmasTitle(on);
      applyXmasHeroBg(on);
      applyXmasCornerDoodle(on);
      applyXmasHeroTicker(on);
      applyXmasRansomNote(on);
      applyXmasZinePhoto(on);
      applyXmasZineCaption(on);
      applyXmasKimchiJar(on);
      applyXmasJoke(on);
      // Refresh the day counter/date immediately rather than leaving the
      // previous mode's number showing until the next 1-second tick.
      if (typeof updateDayOfAdventure === "function") updateDayOfAdventure(new Date());
      positionXmasHeroPhoto();
    }

    // Reflect the already-applied (early, anti-flash-of-wrong-theme) state.
    setXmasMode(getXmasMode());

    // Re-measure once webfonts finish loading: the neon sign's fallback
    // font renders a different height than Pacifico, which would
    // otherwise leave the photo offset wrong until the next toggle/resize.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(positionXmasHeroPhoto);
    }

    if (xmasToggleBtn) {
      xmasToggleBtn.addEventListener("click", function () {
        setXmasMode(!document.documentElement.classList.contains("xmas-mode"));
      });
    }

    /* --- Per-page decorative icon scatter --------------------------------
       The nine reusable SVG icons (defined once in the sprite sheet near
       the top of index.html) get scattered down every page's own left/
       right gutters by fillPageDecor() (declared near the top of this
       file, called from showPage() as each page is first shown — see
       there for why). */

    /* --- Blinking light strands, top and bottom of every page ------------ */
    function buildLightStrand() {
      var strand = document.createElement("div");
      strand.className = "xmas-light-strand";
      strand.setAttribute("aria-hidden", "true");
      var colors = ["#a51c30", "#e8c34a", "#3c7a4e", "#a9d6e5", "#c9962b"];
      for (var i = 0; i < 48; i++) {
        var bulb = document.createElement("span");
        bulb.className = "xmas-bulb";
        bulb.style.background = colors[i % colors.length];
        bulb.style.animationDelay = (i % 9) * 0.18 + "s";
        strand.appendChild(bulb);
      }
      return strand;
    }
    if (!document.querySelector(".xmas-light-strand")) {
      document.body.insertBefore(buildLightStrand(), document.body.firstChild);
      document.body.appendChild(buildLightStrand());
    }

    /* --- Gifts you can open, a tree you can shake -------------------------
       Event-delegated (one listener covers every gift/tree icon on every
       page, including ones fillPageDecor() hasn't injected yet at the
       time this runs), so it scales to however many end up on the page
       without attaching hundreds of individual listeners. */
    var GIFT_MESSAGES = [
      "A pair of socks. Classic.",
      "Gift card to absolutely nowhere in particular.",
      "It's a lump of coal... that's actually chocolate.",
      "One (1) hug, redeemable anytime.",
      "Batteries not included (nothing in here needs them).",
      "A fruitcake. Someone, somewhere, loves these.",
      "Congratulations, you win: more wrapping paper.",
      "An IOU for a hug from Betty.",
      "A single sock. Its partner is in another gift.",
      "You get nothing! Good day sir! (jk, have a candy cane)",
      "A tiny violin, for the next sad moment.",
      "The gift of this website existing at all."
    ];

    function showGiftMessage(x, y, text) {
      var msg = document.createElement("div");
      msg.className = "xmas-gift-msg";
      msg.textContent = text;
      msg.style.left = x + "px";
      msg.style.top = y + "px";
      document.body.appendChild(msg);
      setTimeout(function () { msg.remove(); }, 1800);
    }

    function openGift(el) {
      el.classList.remove("popped");
      void el.offsetWidth;
      el.classList.add("popped");
      var rect = el.getBoundingClientRect();
      showGiftMessage(rect.left + rect.width / 2, rect.top, GIFT_MESSAGES[Math.floor(Math.random() * GIFT_MESSAGES.length)]);
    }

    function spawnTreeBurst(x, y) {
      var chars = ["⭐", "✨", "🔔", "🎀"];
      for (var i = 0; i < 6; i++) {
        var s = document.createElement("span");
        s.className = "xmas-tree-burst";
        s.textContent = chars[Math.floor(Math.random() * chars.length)];
        s.style.left = x + "px";
        s.style.top = y + "px";
        var angle = Math.random() * Math.PI * 2;
        var dist = 36 + Math.random() * 46;
        s.style.setProperty("--dx", Math.cos(angle) * dist + "px");
        s.style.setProperty("--dy", Math.sin(angle) * dist - 20 + "px");
        document.body.appendChild(s);
        (function (el) { setTimeout(function () { el.remove(); }, 900); })(s);
      }
    }

    function shakeTree(el) {
      el.classList.remove("shaking");
      void el.offsetWidth;
      el.classList.add("shaking");
      var rect = el.getBoundingClientRect();
      spawnTreeBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }

    function handleXmasIconActivate(target) {
      var gift = target.closest(".xmas-icon-gift");
      if (gift) { openGift(gift); return true; }
      var tree = target.closest(".xmas-icon-tree");
      if (tree) { shakeTree(tree); return true; }
      return false;
    }
    document.addEventListener("click", function (e) { handleXmasIconActivate(e.target); });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (handleXmasIconActivate(e.target)) e.preventDefault();
    });

    /* --- Hero gift button: the big "SHE'S HERE" stand-in ------------------ */
    var xmasGiftHeroBtn = document.getElementById("xmasGiftHeroBtn");
    var letterModalBackdrop = document.getElementById("letterModalBackdrop");
    var letterCloseBtn = document.getElementById("letterCloseBtn");
    if (xmasGiftHeroBtn && letterModalBackdrop) {
      xmasGiftHeroBtn.addEventListener("click", function () {
        xmasGiftHeroBtn.classList.remove("popped");
        void xmasGiftHeroBtn.offsetWidth;
        xmasGiftHeroBtn.classList.add("popped");
        launchConfetti(3000);
        letterModalBackdrop.hidden = false;
      });
    }
    if (letterModalBackdrop && letterCloseBtn) {
      function closeLetterModal() { letterModalBackdrop.hidden = true; }
      letterCloseBtn.addEventListener("click", closeLetterModal);
      letterModalBackdrop.addEventListener("click", function (e) {
        if (e.target === letterModalBackdrop) closeLetterModal();
      });
      document.addEventListener("keydown", function (e) {
        if (!letterModalBackdrop.hidden && e.key === "Escape") closeLetterModal();
      });
    }
  })();

  /* Static banana wallpaper for the Jackpot page, filled once on first unlock. */
  var bananaBlanket = document.getElementById("bananaBlanket");
  function fillBananaBlanket() {
    if (!bananaBlanket || bananaBlanket.dataset.filled) return;
    bananaBlanket.dataset.filled = "true";
    var count = 90;
    for (var i = 0; i < count; i++) {
      var img = document.createElement("img");
      img.src = bananaSources[Math.floor(Math.random() * bananaSources.length)];
      img.alt = "";
      img.className = "banana-deco";
      var size = 40 + Math.random() * 150;
      img.style.width = size + "px";
      img.style.top = Math.random() * 100 + "%";
      img.style.left = Math.random() * 100 + "%";
      img.style.setProperty("--start-rot", (Math.random() * 360) + "deg");
      img.style.opacity = 0.85 + Math.random() * 0.15;
      img.style.animationDuration = (14 + Math.random() * 12) + "s";
      img.style.animationDelay = "-" + (Math.random() * 20) + "s";
      bananaBlanket.appendChild(img);
    }
  }

  /* Shared giant scrolling banner for Jackpot mini-game milestones. */
  var jackpotScrollText = document.getElementById("jackpotScrollText");
  function showJackpotScrollText(text, targetEl) {
    if (!jackpotScrollText || !targetEl) return;
    var rect = targetEl.getBoundingClientRect();
    jackpotScrollText.style.top = (rect.top + rect.height / 2) + "px";
    jackpotScrollText.textContent = text;
    jackpotScrollText.classList.remove("scrolling");
    void jackpotScrollText.offsetWidth;
    jackpotScrollText.classList.add("scrolling");
  }

  /* Banana Collector mini-game: hover over a banana to "collect" it; it
     reappears in the same grid cell a moment later so it can be re-collected. */
  var bananaGameGrid = document.getElementById("bananaGameGrid");
  var bananaGameCount = document.getElementById("bananaGameCount");
  var BANANA_MILESTONES = {
    30: "MANY BANANA",
    75: "WHOA MAMA",
    100: "TOO MANY TO CARRY",
    500: "ECOLOGICAL DESTRUCTION"
  };
  function initBananaGame() {
    if (!bananaGameGrid || !bananaGameCount || bananaGameGrid.dataset.filled) return;
    bananaGameGrid.dataset.filled = "true";
    var totalCollected = 0;
    var CELL_COUNT = 30;
    for (var gi = 0; gi < CELL_COUNT; gi++) {
      (function () {
        var cell = document.createElement("div");
        cell.className = "banana-game-cell";
        var img = document.createElement("img");
        img.src = bananaSources[Math.floor(Math.random() * bananaSources.length)];
        img.alt = "";
        cell.appendChild(img);
        bananaGameGrid.appendChild(cell);

        var collecting = false;
        cell.addEventListener("mouseenter", function () {
          if (collecting) return;
          collecting = true;
          cell.classList.add("collected");
          totalCollected++;
          bananaGameCount.textContent = totalCollected;
          if (BANANA_MILESTONES[totalCollected]) {
            showJackpotScrollText(BANANA_MILESTONES[totalCollected], bananaGameGrid.closest(".banana-game"));
          }
          setTimeout(function () {
            cell.classList.remove("collected");
            collecting = false;
          }, 900);
        });
      })();
    }
  }

  /* Banana Toppler mini-game: click a tower to throw a heart and knock the
     top banana loose; each tower quietly refills once fully emptied. */
  var towerGameArea = document.getElementById("towerGameArea");
  var TOWER_COUNT = 4;
  var TOWER_HEIGHT = 12;

  function addTowerBanana(stack, bananas) {
    var img = document.createElement("img");
    img.className = "tower-banana";
    img.src = bananaSources[Math.floor(Math.random() * bananaSources.length)];
    img.alt = "";
    stack.appendChild(img);
    bananas.push(img);
  }

  function spillOneBanana(bananas) {
    if (bananas.length === 0) return;
    var b = bananas.pop();
    var dir = Math.random() > 0.5 ? 1 : -1;
    b.style.setProperty("--spill-x", (dir * (30 + Math.random() * 50)) + "px");
    b.style.setProperty("--spill-rot", (dir * (90 + Math.random() * 220)) + "deg");
    b.classList.add("spilling");
    setTimeout(function () { b.remove(); }, 650);
  }

  function throwHeartAt(stack, bananas) {
    if (stack.dataset.busy === "true" || bananas.length === 0) return;
    stack.dataset.busy = "true";
    var target = bananas[bananas.length - 1];

    var areaRect = towerGameArea.getBoundingClientRect();
    var targetRect = target.getBoundingClientRect();
    var startX = stack.offsetLeft + stack.offsetWidth / 2;
    var startY = areaRect.height;
    var endX = targetRect.left - areaRect.left + targetRect.width / 2;
    var endY = targetRect.top - areaRect.top + targetRect.height / 2;

    var heart = document.createElement("span");
    heart.className = "tower-heart";
    heart.textContent = "💗";
    heart.style.left = startX + "px";
    heart.style.top = startY + "px";
    towerGameArea.appendChild(heart);

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        heart.style.left = endX + "px";
        heart.style.top = endY + "px";
      });
    });

    setTimeout(function () {
      heart.remove();
      stack.classList.remove("wobble");
      void stack.offsetWidth;
      stack.classList.add("wobble");

      var crumbleCount = Math.min(bananas.length, 2 + Math.floor(Math.random() * 3));
      for (var c = 0; c < crumbleCount; c++) {
        setTimeout(function () { spillOneBanana(bananas); }, c * 130);
      }

      var settleDelay = (crumbleCount - 1) * 130 + 650;
      setTimeout(function () {
        stack.dataset.busy = "false";
        if (bananas.length === 0) {
          var toppleMessages = ["BANANA DESTRUCTION", "9/11 NEVER FORGET", "KING KONG"];
          showJackpotScrollText(
            toppleMessages[Math.floor(Math.random() * toppleMessages.length)],
            towerGameArea.closest(".tower-game")
          );
          setTimeout(function () {
            for (var i = 0; i < TOWER_HEIGHT; i++) addTowerBanana(stack, bananas);
          }, 1200);
        }
      }, settleDelay);
    }, 380);
  }

  function initTowerGame() {
    if (!towerGameArea || towerGameArea.dataset.filled) return;
    towerGameArea.dataset.filled = "true";
    for (var t = 0; t < TOWER_COUNT; t++) {
      (function () {
        var stack = document.createElement("div");
        stack.className = "tower-stack";
        towerGameArea.appendChild(stack);
        var bananas = [];
        for (var i = 0; i < TOWER_HEIGHT; i++) addTowerBanana(stack, bananas);
        stack.addEventListener("click", function () {
          throwHeartAt(stack, bananas);
        });
      })();
    }
  }

  /* Grow the Banana mini-game: every click makes it bigger, until it pops
     back down to a fresh, freshly-randomized tiny banana. */
  var growBananaBtn = document.getElementById("growBananaBtn");
  var growBananaImg = document.getElementById("growBananaImg");
  var growGameCount = document.getElementById("growGameCount");
  if (growBananaBtn && growBananaImg && growGameCount) {
    var GROW_MIN = 60;
    var GROW_MAX = 320;
    var GROW_STEP = 14;
    var growClicks = 0;
    var growSize = GROW_MIN;
    growBananaImg.style.width = growSize + "px";
    growBananaBtn.addEventListener("click", function () {
      growClicks++;
      growGameCount.textContent = growClicks;
      growSize += GROW_STEP;
      if (growSize > GROW_MAX) {
        growSize = GROW_MIN;
        growBananaImg.src = bananaSources[Math.floor(Math.random() * bananaSources.length)];
        var growMessages = ["BIG BANANA", "GENETICALLY MODIFIED", "POTASSIUM OVERLOAD"];
        showJackpotScrollText(
          growMessages[Math.floor(Math.random() * growMessages.length)],
          growBananaBtn.closest(".grow-game")
        );
      }
      growBananaImg.style.width = growSize + "px";
      growBananaBtn.classList.remove("pop");
      void growBananaBtn.offsetWidth;
      growBananaBtn.classList.add("pop");
    });
  }

  /* -------------------------------------------------------------------
     4. CHECKLIST (localStorage persistence)
     ------------------------------------------------------------------- */
  var TODO_STORAGE_KEY = "bb-umerica-todo-state-v1";
  var todoInputs = document.querySelectorAll("#todoList input[type=checkbox]");
  var todoProgress = document.getElementById("todoProgress");

  function loadTodoState() {
    try {
      var raw = localStorage.getItem(TODO_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveTodoState(state) {
    try {
      localStorage.setItem(TODO_STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      /* localStorage unavailable (private mode etc.) — fail silently */
    }
  }

  function refreshTodoProgress() {
    var total = todoInputs.length;
    var done = 0;
    todoInputs.forEach(function (i) { if (i.checked) done++; });
    todoProgress.textContent = done + " / " + total + " done - " +
      (done === total ? "EVERYTHING IS DONE?! who even are you." : "no pressure but maybe also a little pressure");
    todoProgress.classList.toggle("all-done", done === total && total > 0);
    if (done === total && total > 0) {
      launchConfetti(2500);
    }
  }

  (function initTodos() {
    var state = loadTodoState();
    todoInputs.forEach(function (input) {
      var id = input.dataset.id;
      if (state[id]) input.checked = true;
      input.addEventListener("change", function () {
        var s = loadTodoState();
        s[id] = input.checked;
        saveTodoState(s);
        refreshTodoProgress();
      });
    });
    refreshTodoProgress();
  })();

  /* =====================================================================
     5. EASTER EGGS
     Each one is intentionally small and self-contained.
     ===================================================================== */

  /* Egg 1: click the big site title -> shake animation + mini confetti. */
  var siteTitle = document.getElementById("siteTitle");
  siteTitle.addEventListener("click", function () {
    siteTitle.classList.remove("title-shake");
    void siteTitle.offsetWidth; // restart animation
    siteTitle.classList.add("title-shake");
    launchConfetti(1500);
  });
  siteTitle.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      siteTitle.click();
    }
  });

  /* Egg 2: click the heart doodle 5 times to reveal a secret message. */
  var doodleHeart = document.getElementById("doodleHeart");
  var doodleHeartMsg = document.getElementById("doodleHeartMsg");
  var heartClicks = 0;
  doodleHeart.addEventListener("click", function () {
    heartClicks++;
    doodleHeart.style.transform = "scale(" + (1 + heartClicks * 0.08) + ")";
    if (heartClicks >= 5) {
      doodleHeartMsg.hidden = false;
      heartClicks = 0;
      setTimeout(function () { doodleHeart.style.transform = ""; }, 400);
    }
  });

  /* Egg 3: hover-triggered joke sticker (see CSS .sticker + data-joke). */
  document.querySelectorAll("[data-joke]").forEach(function (el) {
    var tip = null;
    el.addEventListener("mouseenter", function () {
      tip = document.createElement("span");
      tip.textContent = el.dataset.joke;
      tip.style.cssText =
        "position:absolute;background:#16121f;color:#f6f1e4;padding:6px 10px;" +
        "font-family:var(--font-zine);font-size:.75rem;max-width:220px;z-index:50;" +
        "border:2px solid var(--yellow);margin-top:8px;pointer-events:none;";
      el.style.position = "relative";
      el.appendChild(tip);
    });
    el.addEventListener("mouseleave", function () {
      if (tip && tip.parentNode) tip.parentNode.removeChild(tip);
      tip = null;
    });
  });

  /* Egg 4: fake "system error" that's actually a love note. */
  var doNotClickBtn = document.getElementById("doNotClickBtn");
  var fakeErrorBox = document.getElementById("fakeErrorBox");
  doNotClickBtn.addEventListener("click", function () {
    fakeErrorBox.hidden = false;
    fakeErrorBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  fakeErrorBox.querySelector(".fake-error-close").addEventListener("click", function () {
    fakeErrorBox.hidden = true;
  });

  /* Egg 5: mini quiz in the History of Us section. */
  var quizOptions = document.getElementById("quizOptions");
  var quizResult = document.getElementById("quizResult");
  if (quizOptions) {
    var quizButtons = quizOptions.querySelectorAll("button");
    var quizClicked = new Set();
    quizButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        quizClicked.add(btn);
        quizResult.hidden = false;
        quizResult.textContent = quizClicked.size >= quizButtons.length
          ? "GOTCHA trick question I'm doing all these but trying not to go crazy in anticipation of your arrival"
          : "Wrong - try again";
      });
    });
  }

  /* Egg 6: slot machine wildcard date-idea generator. */
  var slotBtn = document.getElementById("slotMachineBtn");
  var slotResult = document.getElementById("slotResult");
  var slotIdeas = [
    "Go-Kart ride through the desert",
    "Go on an evening walk with the Jewish men",
    "Visit every casino on the strip and leave a Yelp review for each one",
    "Hit the shooting range with Ruben",
    "$2 Shrimp Cocktail Special at Durango Station",
    "Find a solution to water scarcity in the Las Vegas valley",
    "New car shopping with Carter",
    "Get into pickleball or golf together",
    "Clue: cursive icon & invisible text!"
  ];
  if (slotBtn) {
    slotBtn.addEventListener("click", function () {
      slotBtn.classList.add("spinning");
      slotBtn.disabled = true;
      var spins = 0;
      var spinInterval = setInterval(function () {
        slotResult.textContent = slotIdeas[Math.floor(Math.random() * slotIdeas.length)];
        spins++;
        if (spins > 10) {
          clearInterval(spinInterval);
          slotBtn.classList.remove("spinning");
          slotBtn.disabled = false;
        }
      }, 90);
    });
  }

  /* Egg 7: generic click-to-wiggle for any .wiggle-on-click element. */
  document.querySelectorAll(".wiggle-on-click").forEach(function (el) {
    el.addEventListener("click", function () {
      el.classList.remove("wiggling");
      void el.offsetWidth;
      el.classList.add("wiggling");
    });
  });

  /* Egg 7b: zine-strip background cycles through a psychedelic disco swirl,
     speeding up while the cursor moves over it. */
  var zineStrip = document.querySelector(".zine-strip");
  if (zineStrip) {
    var zineHue = 0;
    var zineMoving = false;
    (function zineTick() {
      zineHue = (zineHue + (zineMoving ? 6 : 0.6)) % 360;
      zineStrip.style.setProperty("--zine-hue", zineHue + "deg");
      requestAnimationFrame(zineTick);
    })();
    zineStrip.addEventListener("mousemove", function (e) {
      zineMoving = true;
      var rect = zineStrip.getBoundingClientRect();
      var x = ((e.clientX - rect.left) / rect.width) * 100;
      var y = ((e.clientY - rect.top) / rect.height) * 100;
      zineStrip.style.setProperty("--zine-bg-x", x + "%");
      zineStrip.style.setProperty("--zine-bg-y", y + "%");
    });
    zineStrip.addEventListener("mouseleave", function () {
      zineMoving = false;
    });
  }

  /* Egg 8: footer year click -> joke "established" date, crashing in with
     a quake on the way in. */
  var footerYear = document.getElementById("footerYear");
  var footerSecret = document.getElementById("footerSecret");
  var quakeTimer = null;
  if (footerYear) {
    footerYear.addEventListener("click", function () {
      var wasHidden = footerSecret.hidden;
      footerSecret.hidden = !footerSecret.hidden;
      if (wasHidden) {
        footerSecret.classList.remove("crash-in");
        void footerSecret.offsetWidth;
        footerSecret.classList.add("crash-in");
        document.body.classList.remove("page-quake");
        void document.body.offsetWidth;
        document.body.classList.add("page-quake");
        if (quakeTimer) clearTimeout(quakeTimer);
        quakeTimer = setTimeout(function () {
          document.body.classList.remove("page-quake");
        }, 500);
      }
    });
  }

  /* Egg 14: click the countdown clock -> huge scrolling banner text. */
  var countdownScrollEl = document.getElementById("countdownScrollText");
  var countdownScrollPhrases = [
    "BETTY",
    "NOT SOON ENOUGH",
    "TIME TORMENTS THE SOUL",
    "I AWAIT YOUR ARRIVAL"
  ];
  if (countdownEl && countdownScrollEl) {
    countdownEl.addEventListener("click", function () {
      var phrase = countdownScrollPhrases[Math.floor(Math.random() * countdownScrollPhrases.length)];
      countdownScrollEl.textContent = phrase;
      countdownScrollEl.classList.remove("scrolling");
      void countdownScrollEl.offsetWidth;
      countdownScrollEl.classList.add("scrolling");
    });
  }

  /* Egg 15: Fortune Sticks on Betty's B+B History page -> shake for a random omen. */
  var fortuneSticksBtn = document.getElementById("fortuneSticksBtn");
  var fortuneResult = document.getElementById("fortuneResult");
  var fortunes = [
    "Shh: a gremlin sleeps while the piglet listens.",
    "She who is taller than he is a baller indeed.",
    "S^2-Tier memories will reveal themselves in multiples of 23.",
    "Drunken master says: do not drink and drive, unless you are good at it.",
    "The Love Shack awaits in Heaven.",
    "Someone's calling. It is me on my TurboTax phone. Now we talk for 4+ hours.",
    "Rings from the street promise wealth and happiness for the newly betrothed.",
    "Good things come to those who rank their friends."
  ];
  if (fortuneSticksBtn && fortuneResult) {
    fortuneSticksBtn.addEventListener("click", function () {
      fortuneSticksBtn.classList.remove("shaking");
      void fortuneSticksBtn.offsetWidth;
      fortuneSticksBtn.classList.add("shaking");
      fortuneResult.hidden = false;
      fortuneResult.textContent = fortunes[Math.floor(Math.random() * fortunes.length)];
    });
  }

  /* Rankings page: Food/People tab toggle. */
  var rankingsTabFood = document.getElementById("rankingsTabFood");
  var rankingsTabPeople = document.getElementById("rankingsTabPeople");
  var rankingsFoodPanel = document.getElementById("rankingsFoodPanel");
  var rankingsPeoplePanel = document.getElementById("rankingsPeoplePanel");
  if (rankingsTabFood && rankingsTabPeople) {
    var rankingsTabs = [rankingsTabFood, rankingsTabPeople];
    rankingsTabs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var showFood = btn === rankingsTabFood;
        rankingsTabFood.classList.toggle("active", showFood);
        rankingsTabFood.setAttribute("aria-selected", showFood ? "true" : "false");
        rankingsTabPeople.classList.toggle("active", !showFood);
        rankingsTabPeople.setAttribute("aria-selected", !showFood ? "true" : "false");
        rankingsFoodPanel.hidden = !showFood;
        rankingsPeoplePanel.hidden = showFood;
      });
    });
  }

  /* Egg 17: click the Rankings trophy for a random judge's remark. */
  var trophyClickBtn = document.getElementById("trophyClickBtn");
  var trophyResult = document.getElementById("trophyResult");
  var trophyRemarks = [
    "The judges' decision is final and also made up on the spot.",
    "Honorable mention to everyone who disagrees with this list.",
    "A controversial pick, but Carter's website, Carter's rules.",
    "Rankings subject to change after the next good meal.",
    "This trophy has been awarded with zero conflicts of interest."
  ];
  if (trophyClickBtn && trophyResult) {
    trophyClickBtn.addEventListener("click", function () {
      trophyClickBtn.classList.remove("spin");
      void trophyClickBtn.offsetWidth;
      trophyClickBtn.classList.add("spin");
      trophyResult.hidden = false;
      trophyResult.textContent = trophyRemarks[Math.floor(Math.random() * trophyRemarks.length)];
    });
  }

  /* Easter egg: a 9x9 sliding tile puzzle at the bottom of Rankings.
     Solving it unlocks The Chrimbus Tree bonus room (same reveal
     pattern as the Konami-code banana room / Vegas-quiz diner —
     in-memory only, not persisted, so it re-locks on reload). */
  (function initChrimbusPuzzle() {
    var grid = document.getElementById("chrimbusPuzzleGrid");
    if (!grid) return;

    var SIZE = 3;
    var TOTAL = SIZE * SIZE;
    var BLANK = TOTAL - 1;

    var state = [];
    var cells = [];
    var moveCount = 0;
    var solved = false;

    var movesEl = document.getElementById("chrimbusPuzzleMoves");
    var winEl = document.getElementById("chrimbusPuzzleWin");
    var shuffleBtn = document.getElementById("chrimbusPuzzleShuffle");
    var goBtn = document.getElementById("chrimbusPuzzleGoBtn");

    function buildGrid() {
      for (var pos = 0; pos < TOTAL; pos++) {
        var cell = document.createElement("button");
        cell.type = "button";
        cell.className = "chrimbus-puzzle-tile";
        cell.dataset.pos = pos;
        cell.addEventListener("click", function () {
          tryMove(parseInt(this.dataset.pos, 10));
        });
        grid.appendChild(cell);
        cells.push(cell);
      }
    }

    function render() {
      for (var pos = 0; pos < TOTAL; pos++) {
        var tileId = state[pos];
        var cell = cells[pos];
        if (tileId === BLANK) {
          cell.className = "chrimbus-puzzle-tile chrimbus-puzzle-blank";
          cell.style.backgroundPosition = "";
          cell.removeAttribute("aria-label");
        } else {
          cell.className = "chrimbus-puzzle-tile";
          var row = Math.floor(tileId / SIZE);
          var col = tileId % SIZE;
          cell.style.backgroundPosition = (col * 100 / (SIZE - 1)) + "% " + (row * 100 / (SIZE - 1)) + "%";
          cell.setAttribute("aria-label", "Puzzle tile " + (tileId + 1));
        }
      }
    }

    function tryMove(pos) {
      if (solved) return;
      var blankPos = state.indexOf(BLANK);
      var row = Math.floor(pos / SIZE), col = pos % SIZE;
      var brow = Math.floor(blankPos / SIZE), bcol = blankPos % SIZE;
      if (Math.abs(row - brow) + Math.abs(col - bcol) !== 1) return;
      state[blankPos] = state[pos];
      state[pos] = BLANK;
      moveCount++;
      if (movesEl) movesEl.textContent = moveCount;
      render();
      checkWin();
    }

    function checkWin() {
      for (var i = 0; i < TOTAL; i++) {
        if (state[i] !== i) return;
      }
      solved = true;
      if (winEl) winEl.hidden = false;
      launchConfetti(2500);
      var tocItem = document.getElementById("chrimbusTreeTocItem");
      if (tocItem) tocItem.hidden = false;
    }

    function shuffle() {
      for (var i = 0; i < TOTAL; i++) state[i] = i;
      var blankPos = BLANK;
      var lastMove = -1;
      // Only 5 random (never-immediately-undone) moves away from solved,
      // so reversing them is always a solution in 5 moves or fewer.
      for (var k = 0; k < 5; k++) {
        var row = Math.floor(blankPos / SIZE), col = blankPos % SIZE;
        var candidates = [];
        if (row > 0) candidates.push(blankPos - SIZE);
        if (row < SIZE - 1) candidates.push(blankPos + SIZE);
        if (col > 0) candidates.push(blankPos - 1);
        if (col < SIZE - 1) candidates.push(blankPos + 1);
        candidates = candidates.filter(function (c) { return c !== lastMove; });
        var next = candidates[Math.floor(Math.random() * candidates.length)];
        state[blankPos] = state[next];
        state[next] = BLANK;
        lastMove = blankPos;
        blankPos = next;
      }
      moveCount = 0;
      solved = false;
      if (movesEl) movesEl.textContent = moveCount;
      if (winEl) winEl.hidden = true;
      render();
    }

    buildGrid();
    shuffle();

    if (shuffleBtn) shuffleBtn.addEventListener("click", shuffle);
    if (goBtn) {
      goBtn.addEventListener("click", function () { showPage("chrimbus-tree"); });
    }
  })();

  /* Egg 20: click the heart pin on the Memories page -> heart rain. */
  var memoryPinHeart = document.getElementById("memoryPinHeart");
  if (memoryPinHeart) {
    memoryPinHeart.addEventListener("click", function () {
      rainHearts();
    });
  }

  /* -----------------------------------------------------------------
     Photo Album: one continuous "scrapbook wall" of every photo/video
     from the trip so far, scattered at varied sizes with a slight tilt
     (like a real pasted-together scrapbook page). Click any photo to
     enlarge it in the lightbox (prev/next cycles through photos only);
     videos are embedded right on the wall with native controls, since
     they just need to be watchable in place, not enlarged.
     ----------------------------------------------------------------- */
  var SCRAPBOOK = [
    { type: "photo", src: "images/scrapbook/photo-229.jpg" },
    { type: "photo", src: "images/scrapbook/photo-166.jpg" },
    { type: "photo", src: "images/scrapbook/photo-035.jpg" },
    { type: "photo", src: "images/scrapbook/photo-150.jpg" },
    { type: "photo", src: "images/scrapbook/photo-091.jpg" },
    { type: "photo", src: "images/scrapbook/photo-100.jpg" },
    { type: "photo", src: "images/scrapbook/photo-218.jpg" },
    { type: "photo", src: "images/scrapbook/photo-138.jpg" },
    { type: "photo", src: "images/scrapbook/photo-107.jpg" },
    { type: "photo", src: "images/scrapbook/photo-082.jpg" },
    { type: "photo", src: "images/scrapbook/photo-196.jpg" },
    { type: "photo", src: "images/scrapbook/photo-036.jpg" },
    { type: "photo", src: "images/scrapbook/photo-114.jpg" },
    { type: "photo", src: "images/scrapbook/photo-076.jpg" },
    { type: "photo", src: "images/scrapbook/photo-126.jpg" },
    { type: "photo", src: "images/scrapbook/photo-062.jpg" },
    { type: "photo", src: "images/scrapbook/photo-193.jpg" },
    { type: "photo", src: "images/scrapbook/photo-233.jpg" },
    { type: "photo", src: "images/scrapbook/photo-209.jpg" },
    { type: "photo", src: "images/scrapbook/photo-136.jpg" },
    { type: "photo", src: "images/scrapbook/photo-116.jpg" },
    { type: "photo", src: "images/scrapbook/photo-070.jpg" },
    { type: "photo", src: "images/scrapbook/photo-221.jpg" },
    { type: "photo", src: "images/scrapbook/photo-185.jpg" },
    { type: "photo", src: "images/scrapbook/photo-118.jpg" },
    { type: "photo", src: "images/scrapbook/photo-001.jpg" },
    { type: "photo", src: "images/scrapbook/photo-201.jpg" },
    { type: "video", src: "images/scrapbook/video-01.mp4" },
    { type: "photo", src: "images/scrapbook/photo-230.jpg" },
    { type: "photo", src: "images/scrapbook/photo-195.jpg" },
    { type: "photo", src: "images/scrapbook/photo-132.jpg" },
    { type: "photo", src: "images/scrapbook/photo-204.jpg" },
    { type: "photo", src: "images/scrapbook/photo-225.jpg" },
    { type: "photo", src: "images/scrapbook/photo-205.jpg" },
    { type: "video", src: "images/scrapbook/video-02.mp4" },
    { type: "photo", src: "images/scrapbook/photo-232.jpg" },
    { type: "photo", src: "images/scrapbook/photo-055.jpg" },
    { type: "photo", src: "images/scrapbook/photo-147.jpg" },
    { type: "video", src: "images/scrapbook/video-03.mp4" },
    { type: "photo", src: "images/scrapbook/photo-017.jpg" },
    { type: "photo", src: "images/scrapbook/photo-086.jpg" },
    { type: "photo", src: "images/scrapbook/photo-073.jpg" },
    { type: "photo", src: "images/scrapbook/photo-005.jpg" },
    { type: "photo", src: "images/scrapbook/photo-060.jpg" },
    { type: "photo", src: "images/scrapbook/photo-190.jpg" },
    { type: "photo", src: "images/scrapbook/photo-220.jpg" },
    { type: "photo", src: "images/scrapbook/photo-216.jpg" },
    { type: "photo", src: "images/scrapbook/photo-133.jpg" },
    { type: "photo", src: "images/scrapbook/photo-009.jpg" },
    { type: "photo", src: "images/scrapbook/photo-066.jpg" },
    { type: "photo", src: "images/scrapbook/photo-113.jpg" },
    { type: "photo", src: "images/scrapbook/photo-024.jpg" },
    { type: "photo", src: "images/scrapbook/photo-162.jpg" },
    { type: "photo", src: "images/scrapbook/photo-004.jpg" },
    { type: "photo", src: "images/scrapbook/photo-011.jpg" },
    { type: "photo", src: "images/scrapbook/photo-145.jpg" },
    { type: "photo", src: "images/scrapbook/photo-226.jpg" },
    { type: "photo", src: "images/scrapbook/photo-019.jpg" },
    { type: "photo", src: "images/scrapbook/photo-097.jpg" },
    { type: "video", src: "images/scrapbook/video-04.mp4" },
    { type: "photo", src: "images/scrapbook/photo-142.jpg" },
    { type: "photo", src: "images/scrapbook/photo-059.jpg" },
    { type: "photo", src: "images/scrapbook/photo-165.jpg" },
    { type: "photo", src: "images/scrapbook/photo-075.jpg" },
    { type: "video", src: "images/scrapbook/video-05.mp4" },
    { type: "photo", src: "images/scrapbook/photo-088.jpg" },
    { type: "photo", src: "images/scrapbook/photo-217.jpg" },
    { type: "photo", src: "images/scrapbook/photo-238.jpg" },
    { type: "photo", src: "images/scrapbook/photo-211.jpg" },
    { type: "photo", src: "images/scrapbook/photo-173.jpg" },
    { type: "photo", src: "images/scrapbook/photo-022.jpg" },
    { type: "photo", src: "images/scrapbook/photo-077.jpg" },
    { type: "photo", src: "images/scrapbook/photo-175.jpg" },
    { type: "photo", src: "images/scrapbook/photo-041.jpg" },
    { type: "photo", src: "images/scrapbook/photo-151.jpg" },
    { type: "photo", src: "images/scrapbook/photo-108.jpg" },
    { type: "photo", src: "images/scrapbook/photo-047.jpg" },
    { type: "photo", src: "images/scrapbook/photo-168.jpg" },
    { type: "photo", src: "images/scrapbook/photo-148.jpg" },
    { type: "photo", src: "images/scrapbook/photo-042.jpg" },
    { type: "photo", src: "images/scrapbook/photo-139.jpg" },
    { type: "photo", src: "images/scrapbook/photo-012.jpg" },
    { type: "photo", src: "images/scrapbook/photo-172.jpg" },
    { type: "photo", src: "images/scrapbook/photo-174.jpg" },
    { type: "photo", src: "images/scrapbook/photo-026.jpg" },
    { type: "photo", src: "images/scrapbook/photo-057.jpg" },
    { type: "photo", src: "images/scrapbook/photo-223.jpg" },
    { type: "photo", src: "images/scrapbook/photo-115.jpg" },
    { type: "photo", src: "images/scrapbook/photo-094.jpg" },
    { type: "photo", src: "images/scrapbook/photo-157.jpg" },
    { type: "photo", src: "images/scrapbook/photo-177.jpg" },
    { type: "photo", src: "images/scrapbook/photo-054.jpg" },
    { type: "photo", src: "images/scrapbook/photo-104.jpg" },
    { type: "photo", src: "images/scrapbook/photo-155.jpg" },
    { type: "photo", src: "images/scrapbook/photo-034.jpg" },
    { type: "photo", src: "images/scrapbook/photo-208.jpg" },
    { type: "photo", src: "images/scrapbook/photo-176.jpg" },
    { type: "photo", src: "images/scrapbook/photo-123.jpg" },
    { type: "photo", src: "images/scrapbook/photo-134.jpg" },
    { type: "photo", src: "images/scrapbook/photo-010.jpg" },
    { type: "photo", src: "images/scrapbook/photo-146.jpg" },
    { type: "photo", src: "images/scrapbook/photo-051.jpg" },
    { type: "photo", src: "images/scrapbook/photo-199.jpg" },
    { type: "photo", src: "images/scrapbook/photo-007.jpg" },
    { type: "photo", src: "images/scrapbook/photo-102.jpg" },
    { type: "photo", src: "images/scrapbook/photo-067.jpg" },
    { type: "photo", src: "images/scrapbook/photo-130.jpg" },
    { type: "photo", src: "images/scrapbook/photo-186.jpg" },
    { type: "photo", src: "images/scrapbook/photo-152.jpg" },
    { type: "photo", src: "images/scrapbook/photo-234.jpg" },
    { type: "photo", src: "images/scrapbook/photo-231.jpg" },
    { type: "photo", src: "images/scrapbook/photo-045.jpg" },
    { type: "photo", src: "images/scrapbook/photo-224.jpg" },
    { type: "photo", src: "images/scrapbook/photo-122.jpg" },
    { type: "photo", src: "images/scrapbook/photo-065.jpg" },
    { type: "photo", src: "images/scrapbook/photo-098.jpg" },
    { type: "photo", src: "images/scrapbook/photo-006.jpg" },
    { type: "photo", src: "images/scrapbook/photo-053.jpg" },
    { type: "photo", src: "images/scrapbook/photo-050.jpg" },
    { type: "photo", src: "images/scrapbook/photo-023.jpg" },
    { type: "photo", src: "images/scrapbook/photo-117.jpg" },
    { type: "photo", src: "images/scrapbook/photo-056.jpg" },
    { type: "photo", src: "images/scrapbook/photo-068.jpg" },
    { type: "photo", src: "images/scrapbook/photo-040.jpg" },
    { type: "photo", src: "images/scrapbook/photo-153.jpg" },
    { type: "photo", src: "images/scrapbook/photo-016.jpg" },
    { type: "photo", src: "images/scrapbook/photo-184.jpg" },
    { type: "photo", src: "images/scrapbook/photo-161.jpg" },
    { type: "photo", src: "images/scrapbook/photo-121.jpg" },
    { type: "photo", src: "images/scrapbook/photo-240.jpg" },
    { type: "photo", src: "images/scrapbook/photo-052.jpg" },
    { type: "photo", src: "images/scrapbook/photo-110.jpg" },
    { type: "photo", src: "images/scrapbook/photo-160.jpg" },
    { type: "photo", src: "images/scrapbook/photo-061.jpg" },
    { type: "photo", src: "images/scrapbook/photo-127.jpg" },
    { type: "photo", src: "images/scrapbook/photo-228.jpg" },
    { type: "photo", src: "images/scrapbook/photo-046.jpg" },
    { type: "photo", src: "images/scrapbook/photo-014.jpg" },
    { type: "photo", src: "images/scrapbook/photo-081.jpg" },
    { type: "photo", src: "images/scrapbook/photo-235.jpg" },
    { type: "photo", src: "images/scrapbook/photo-069.jpg" },
    { type: "photo", src: "images/scrapbook/photo-149.jpg" },
    { type: "photo", src: "images/scrapbook/photo-078.jpg" },
    { type: "photo", src: "images/scrapbook/photo-189.jpg" },
    { type: "photo", src: "images/scrapbook/photo-170.jpg" },
    { type: "photo", src: "images/scrapbook/photo-227.jpg" },
    { type: "photo", src: "images/scrapbook/photo-214.jpg" },
    { type: "photo", src: "images/scrapbook/photo-187.jpg" },
    { type: "photo", src: "images/scrapbook/photo-210.jpg" },
    { type: "photo", src: "images/scrapbook/photo-181.jpg" },
    { type: "photo", src: "images/scrapbook/photo-212.jpg" },
    { type: "photo", src: "images/scrapbook/photo-182.jpg" },
    { type: "photo", src: "images/scrapbook/photo-072.jpg" },
    { type: "photo", src: "images/scrapbook/photo-120.jpg" },
    { type: "photo", src: "images/scrapbook/photo-164.jpg" },
    { type: "photo", src: "images/scrapbook/photo-030.jpg" },
    { type: "photo", src: "images/scrapbook/photo-202.jpg" },
    { type: "photo", src: "images/scrapbook/photo-031.jpg" },
    { type: "photo", src: "images/scrapbook/photo-207.jpg" },
    { type: "photo", src: "images/scrapbook/photo-222.jpg" },
    { type: "photo", src: "images/scrapbook/photo-039.jpg" },
    { type: "photo", src: "images/scrapbook/photo-099.jpg" },
    { type: "photo", src: "images/scrapbook/photo-033.jpg" },
    { type: "photo", src: "images/scrapbook/photo-038.jpg" },
    { type: "photo", src: "images/scrapbook/photo-105.jpg" },
    { type: "photo", src: "images/scrapbook/photo-027.jpg" },
    { type: "photo", src: "images/scrapbook/photo-171.jpg" },
    { type: "photo", src: "images/scrapbook/photo-087.jpg" },
    { type: "photo", src: "images/scrapbook/photo-141.jpg" },
    { type: "photo", src: "images/scrapbook/photo-079.jpg" },
    { type: "photo", src: "images/scrapbook/photo-169.jpg" },
    { type: "photo", src: "images/scrapbook/photo-237.jpg" },
    { type: "photo", src: "images/scrapbook/photo-140.jpg" },
    { type: "photo", src: "images/scrapbook/photo-058.jpg" },
    { type: "photo", src: "images/scrapbook/photo-095.jpg" },
    { type: "photo", src: "images/scrapbook/photo-109.jpg" },
    { type: "photo", src: "images/scrapbook/photo-194.jpg" },
    { type: "photo", src: "images/scrapbook/photo-191.jpg" },
    { type: "photo", src: "images/scrapbook/photo-101.jpg" },
    { type: "photo", src: "images/scrapbook/photo-063.jpg" },
    { type: "photo", src: "images/scrapbook/photo-049.jpg" },
    { type: "photo", src: "images/scrapbook/photo-111.jpg" },
    { type: "photo", src: "images/scrapbook/photo-129.jpg" },
    { type: "photo", src: "images/scrapbook/photo-179.jpg" },
    { type: "photo", src: "images/scrapbook/photo-215.jpg" },
    { type: "photo", src: "images/scrapbook/photo-071.jpg" },
    { type: "photo", src: "images/scrapbook/photo-064.jpg" },
    { type: "photo", src: "images/scrapbook/photo-167.jpg" },
    { type: "photo", src: "images/scrapbook/photo-159.jpg" },
    { type: "photo", src: "images/scrapbook/photo-180.jpg" },
    { type: "photo", src: "images/scrapbook/photo-103.jpg" },
    { type: "photo", src: "images/scrapbook/photo-144.jpg" },
    { type: "photo", src: "images/scrapbook/photo-163.jpg" },
    { type: "photo", src: "images/scrapbook/photo-124.jpg" },
    { type: "photo", src: "images/scrapbook/photo-003.jpg" },
    { type: "photo", src: "images/scrapbook/photo-085.jpg" },
    { type: "photo", src: "images/scrapbook/photo-236.jpg" },
    { type: "photo", src: "images/scrapbook/photo-080.jpg" },
    { type: "photo", src: "images/scrapbook/photo-090.jpg" },
    { type: "photo", src: "images/scrapbook/photo-203.jpg" },
    { type: "photo", src: "images/scrapbook/photo-008.jpg" },
    { type: "photo", src: "images/scrapbook/photo-032.jpg" },
    { type: "photo", src: "images/scrapbook/photo-200.jpg" },
    { type: "photo", src: "images/scrapbook/photo-096.jpg" },
    { type: "photo", src: "images/scrapbook/photo-239.jpg" },
    { type: "photo", src: "images/scrapbook/photo-135.jpg" },
    { type: "photo", src: "images/scrapbook/photo-192.jpg" },
    { type: "photo", src: "images/scrapbook/photo-131.jpg" },
    { type: "photo", src: "images/scrapbook/photo-084.jpg" },
    { type: "photo", src: "images/scrapbook/photo-219.jpg" },
    { type: "photo", src: "images/scrapbook/photo-143.jpg" },
    { type: "photo", src: "images/scrapbook/photo-083.jpg" },
    { type: "photo", src: "images/scrapbook/photo-178.jpg" },
    { type: "photo", src: "images/scrapbook/photo-213.jpg" },
    { type: "photo", src: "images/scrapbook/photo-028.jpg" },
    { type: "photo", src: "images/scrapbook/photo-197.jpg" },
    { type: "photo", src: "images/scrapbook/photo-002.jpg" },
    { type: "photo", src: "images/scrapbook/photo-128.jpg" },
    { type: "photo", src: "images/scrapbook/photo-025.jpg" },
    { type: "photo", src: "images/scrapbook/photo-156.jpg" },
    { type: "photo", src: "images/scrapbook/photo-013.jpg" },
    { type: "photo", src: "images/scrapbook/photo-119.jpg" },
    { type: "photo", src: "images/scrapbook/photo-043.jpg" },
    { type: "photo", src: "images/scrapbook/photo-198.jpg" },
    { type: "photo", src: "images/scrapbook/photo-029.jpg" },
    { type: "photo", src: "images/scrapbook/photo-158.jpg" },
    { type: "photo", src: "images/scrapbook/photo-092.jpg" },
    { type: "photo", src: "images/scrapbook/photo-018.jpg" },
    { type: "photo", src: "images/scrapbook/photo-021.jpg" },
    { type: "photo", src: "images/scrapbook/photo-048.jpg" },
    { type: "photo", src: "images/scrapbook/photo-074.jpg" },
    { type: "photo", src: "images/scrapbook/photo-044.jpg" },
    { type: "photo", src: "images/scrapbook/photo-020.jpg" },
    { type: "photo", src: "images/scrapbook/photo-037.jpg" },
    { type: "photo", src: "images/scrapbook/photo-112.jpg" },
    { type: "photo", src: "images/scrapbook/photo-015.jpg" },
    { type: "photo", src: "images/scrapbook/photo-188.jpg" },
    { type: "photo", src: "images/scrapbook/photo-183.jpg" },
    { type: "photo", src: "images/scrapbook/photo-106.jpg" },
    { type: "photo", src: "images/scrapbook/photo-125.jpg" },
    { type: "photo", src: "images/scrapbook/photo-137.jpg" },
    { type: "photo", src: "images/scrapbook/photo-093.jpg" },
    { type: "photo", src: "images/scrapbook/photo-206.jpg" },
    { type: "photo", src: "images/scrapbook/photo-154.jpg" },
    { type: "photo", src: "images/scrapbook/photo-089.jpg" },
    { type: "video", src: "images/scrapbook/video-06.mp4" },
    { type: "video", src: "images/scrapbook/video-07.mp4" },
    { type: "video", src: "images/scrapbook/video-08.mp4" }
  ];

  var scrapbookWall = document.getElementById("scrapbookWall");
  if (scrapbookWall) {
    var scrapbookVideoWall = document.getElementById("scrapbookVideoWall");
    var SCRAPBOOK_ROTATIONS = [-6, -3, -1, 2, 4, 6, -4, 3, -2, 5];
    var SCRAPBOOK_SIZES = ["scrapbook-size-s", "scrapbook-size-m", "scrapbook-size-l", "scrapbook-size-m", "scrapbook-size-s"];
    var photoEntries = SCRAPBOOK.filter(function (e) { return e.type === "photo"; });

    // Photos and videos render into their own tab/wall now (see the
    // PHOTOS/VIDEOS tabs below) — mainly so the photo grid, the one
    // people actually scroll through, isn't also parsing/laying out five
    // <video> elements it never needed to share space with.
    function renderScrapbookWall() {
      var photoIdx = 0, videoIdx = 0;
      SCRAPBOOK.forEach(function (entry) {
        if (entry.type === "video") {
          var rot = SCRAPBOOK_ROTATIONS[videoIdx % SCRAPBOOK_ROTATIONS.length];
          var sizeClass = SCRAPBOOK_SIZES[videoIdx % SCRAPBOOK_SIZES.length];
          videoIdx++;
          var wrap = document.createElement("div");
          wrap.className = "scrapbook-tile scrapbook-video " + sizeClass;
          wrap.style.setProperty("--scrap-rot", rot + "deg");
          var video = document.createElement("video");
          video.src = entry.src;
          video.controls = true;
          video.preload = "metadata";
          video.playsInline = true;
          wrap.appendChild(video);
          var tag = document.createElement("span");
          tag.className = "scrapbook-video-tag";
          tag.textContent = "▶ video";
          wrap.appendChild(tag);
          (scrapbookVideoWall || scrapbookWall).appendChild(wrap);
        } else {
          var rot2 = SCRAPBOOK_ROTATIONS[photoIdx % SCRAPBOOK_ROTATIONS.length];
          var sizeClass2 = SCRAPBOOK_SIZES[photoIdx % SCRAPBOOK_SIZES.length];
          photoIdx++;
          var photoIndex = photoEntries.indexOf(entry);
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "scrapbook-tile scrapbook-photo " + sizeClass2;
          btn.style.setProperty("--scrap-rot", rot2 + "deg");
          btn.setAttribute("aria-label", "Open photo " + (photoIndex + 1) + " of " + photoEntries.length);
          var img = document.createElement("img");
          img.src = entry.src;
          img.alt = "";
          img.loading = "lazy";
          btn.appendChild(img);
          btn.addEventListener("click", function () { openLightbox(photoIndex); });
          scrapbookWall.appendChild(btn);
        }
      });
    }
    renderScrapbookWall();

    var scrapbookTabPhotos = document.getElementById("scrapbookTabPhotos");
    var scrapbookTabVideos = document.getElementById("scrapbookTabVideos");
    if (scrapbookTabPhotos && scrapbookTabVideos) {
      var scrapbookTabs = [scrapbookTabPhotos, scrapbookTabVideos];
      scrapbookTabs.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var showPhotos = btn === scrapbookTabPhotos;
          scrapbookTabPhotos.classList.toggle("active", showPhotos);
          scrapbookTabPhotos.setAttribute("aria-selected", showPhotos ? "true" : "false");
          scrapbookTabVideos.classList.toggle("active", !showPhotos);
          scrapbookTabVideos.setAttribute("aria-selected", !showPhotos ? "true" : "false");
          scrapbookWall.hidden = !showPhotos;
          scrapbookVideoWall.hidden = showPhotos;
        });
      });
    }

    var photoLightboxBackdrop = document.getElementById("photoLightboxBackdrop");
    var photoLightboxImg = document.getElementById("photoLightboxImg");
    var photoLightboxCounter = document.getElementById("photoLightboxCounter");
    var photoLightboxClose = document.getElementById("photoLightboxClose");
    var photoLightboxPrev = document.getElementById("photoLightboxPrev");
    var photoLightboxNext = document.getElementById("photoLightboxNext");
    var currentPhotoIndex = 0;

    function openLightbox(index) {
      currentPhotoIndex = index;
      renderLightbox();
      photoLightboxBackdrop.hidden = false;
    }
    function renderLightbox() {
      var photo = photoEntries[currentPhotoIndex];
      photoLightboxImg.src = photo.src;
      photoLightboxImg.alt = "";
      photoLightboxCounter.textContent = (currentPhotoIndex + 1) + " / " + photoEntries.length;
    }
    function closeLightbox() { photoLightboxBackdrop.hidden = true; }
    function stepLightbox(delta) {
      currentPhotoIndex = (currentPhotoIndex + delta + photoEntries.length) % photoEntries.length;
      renderLightbox();
    }

    photoLightboxClose.addEventListener("click", closeLightbox);
    photoLightboxBackdrop.addEventListener("click", function (e) {
      if (e.target === photoLightboxBackdrop) closeLightbox();
    });
    photoLightboxPrev.addEventListener("click", function () { stepLightbox(-1); });
    photoLightboxNext.addEventListener("click", function () { stepLightbox(1); });
    document.addEventListener("keydown", function (e) {
      if (photoLightboxBackdrop.hidden) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    });

    /* The Chrimbus Tree bonus room reuses every Photo Album photo as a
       clickable ornament, scattered over the tree in a roughly conical
       pattern (narrow near the top, wide near the base) and opened in
       this same lightbox. Positions are seeded (not Math.random()) so
       the scatter looks the same on every visit instead of reshuffling. */
    var chrimbusOrnaments = document.getElementById("chrimbusOrnaments");
    if (chrimbusOrnaments) {
      function seededRand(seed) {
        var x = Math.sin(seed * 12.9898) * 43758.5453;
        return x - Math.floor(x);
      }
      photoEntries.forEach(function (entry, i) {
        var t = photoEntries.length > 1 ? i / (photoEntries.length - 1) : 0;
        var yPct = 15 + t * 80;
        var widthFrac = 0.05 + t * 0.44;
        var jitter = seededRand(i * 7.31 + 1) * 2 - 1;
        var xPct = 50 + jitter * widthFrac * 100;
        var rot = (seededRand(i * 3.17 + 2) * 2 - 1) * 14;
        var size = 22 + seededRand(i * 5.59 + 3) * 12;

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chrimbus-ornament";
        btn.style.left = xPct.toFixed(2) + "%";
        btn.style.top = yPct.toFixed(2) + "%";
        btn.style.setProperty("--orn-rot", rot.toFixed(1) + "deg");
        btn.style.width = size.toFixed(0) + "px";
        btn.style.height = size.toFixed(0) + "px";
        btn.setAttribute("aria-label", "Open ornament photo " + (i + 1) + " of " + photoEntries.length);
        var img = document.createElement("img");
        img.src = entry.src;
        img.alt = "";
        img.loading = "lazy";
        btn.appendChild(img);
        btn.addEventListener("click", function () { openLightbox(i); });
        chrimbusOrnaments.appendChild(btn);
      });
    }
  }

  /* The Chrimbus Tree's three under-the-tree gifts: each opens a link
     once one is set via data-link (empty for now — added later). */
  document.querySelectorAll(".chrimbus-gift-link").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var link = btn.dataset.link;
      if (link) window.open(link, "_blank", "noopener");
    });
  });

  /* -------------------------------------------------------------------
     Shanghai Planning: a categorized to-do checklist (same localStorage
     pattern as the Carter's To-Do page, but grouped into sections with
     their own sub-progress counters).
     ------------------------------------------------------------------- */
  var SHANGHAI_STORAGE_KEY = "bb-umerica-shanghai-state-v1";
  var shanghaiInputs = document.querySelectorAll("#shanghaiCategories input[type=checkbox]");
  var shanghaiOverallProgress = document.getElementById("shanghaiOverallProgress");

  function loadShanghaiState() {
    try {
      var raw = localStorage.getItem(SHANGHAI_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveShanghaiState(state) {
    try {
      localStorage.setItem(SHANGHAI_STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      /* localStorage unavailable (private mode etc.) -- fail silently */
    }
  }

  function refreshShanghaiProgress() {
    if (!shanghaiInputs.length) return;
    var totalAll = shanghaiInputs.length;
    var doneAll = 0;
    var byCategory = {};
    shanghaiInputs.forEach(function (input) {
      var cat = input.dataset.category;
      if (!byCategory[cat]) byCategory[cat] = { done: 0, total: 0 };
      byCategory[cat].total++;
      if (input.checked) {
        byCategory[cat].done++;
        doneAll++;
      }
    });
    Object.keys(byCategory).forEach(function (cat) {
      var el = document.querySelector('[data-progress-for="' + cat + '"]');
      if (el) el.textContent = byCategory[cat].done + " / " + byCategory[cat].total;
    });
    shanghaiOverallProgress.textContent = doneAll + " / " + totalAll + " done" +
      (doneAll === totalAll && totalAll > 0 ? " - READY TO BOARD. probably. maybe pack first." : "");
    shanghaiOverallProgress.classList.toggle("all-done", doneAll === totalAll && totalAll > 0);
    if (doneAll === totalAll && totalAll > 0) {
      launchConfetti(2500);
    }
  }

  (function initShanghaiChecklist() {
    if (!shanghaiInputs.length) return;
    var state = loadShanghaiState();
    shanghaiInputs.forEach(function (input) {
      var id = input.dataset.id;
      if (state[id]) input.checked = true;
      input.addEventListener("change", function () {
        var s = loadShanghaiState();
        s[id] = input.checked;
        saveShanghaiState(s);
        refreshShanghaiProgress();
      });
    });
    refreshShanghaiProgress();
  })();

  /* Egg 12: cursive "Las Vegas" icon on Date Ideas page -> Konami code clue. */
  var dateIdeasClueBtn = document.getElementById("dateIdeasClueBtn");
  var dateIdeasCluePopup = document.getElementById("dateIdeasCluePopup");
  if (dateIdeasClueBtn) {
    dateIdeasClueBtn.addEventListener("click", function () {
      dateIdeasCluePopup.hidden = !dateIdeasCluePopup.hidden;
    });
  }

  /* Fishbowl mini-game: click pulls a random date idea out as a fish-shaped tag. */
  var fishbowlBtn = document.getElementById("fishbowlBtn");
  var fishbowlFish = document.getElementById("fishbowlFish");
  var fishbowlFishText = fishbowlFish ? fishbowlFish.querySelector(".fishbowl-fish-text") : null;
  var FISHBOWL_COLORS = ["var(--hotpink)", "var(--cyan)", "var(--acid)", "var(--yellow)", "var(--orange)"];
  var lastFishText = "";

  // The site editor tool can overlay a reference-number badge as a child of
  // any element (including these headings/list items), which would otherwise
  // pollute a plain .textContent read (e.g. "Out & About#187").
  function getCleanText(el) {
    var clone = el.cloneNode(true);
    var badges = clone.querySelectorAll(".editor-num-badge");
    for (var i = 0; i < badges.length; i++) badges[i].remove();
    return clone.textContent.trim();
  }

  function getFishbowlPool() {
    var headings = ["Out & About", "Events & Live Entertainment", "At Home"];
    var pool = [];
    document.querySelectorAll("#date-ideas .prep-card").forEach(function (card) {
      var h3 = card.querySelector("h3");
      if (!h3 || headings.indexOf(getCleanText(h3)) === -1) return;
      card.querySelectorAll("li").forEach(function (li) {
        pool.push(getCleanText(li));
      });
    });
    return pool;
  }

  if (fishbowlBtn && fishbowlFish && fishbowlFishText) {
    fishbowlBtn.addEventListener("click", function () {
      var pool = getFishbowlPool();
      if (pool.length === 0) return;
      var pick;
      if (pool.length === 1) {
        pick = pool[0];
      } else {
        do {
          pick = pool[Math.floor(Math.random() * pool.length)];
        } while (pick === lastFishText);
      }
      lastFishText = pick;

      var color = FISHBOWL_COLORS[Math.floor(Math.random() * FISHBOWL_COLORS.length)];
      fishbowlFish.style.setProperty("--fish-color", color);
      fishbowlFishText.textContent = pick;

      fishbowlFish.hidden = false;
      fishbowlFish.classList.remove("swim-in");
      void fishbowlFish.offsetWidth;
      fishbowlFish.classList.add("swim-in");
    });
  }

  /* Slot machine mini-game: pull the lever to spin; three of a kind lines up every 4th pull. */
  var SLOT_IMAGES = [
    "images/slots/slot-1.jpg",
    "images/slots/slot-2.webp",
    "images/slots/slot-3.png",
    "images/slots/slot-4.webp",
    "images/slots/slot-5.webp",
    "images/slots/slot-6.webp",
    "images/slots/slot-7.webp",
    "images/slots/slot-8.jpg",
    "images/slots/slot-9.webp"
  ];
  var SLOT_CELL = 76;
  var SLOT_LOOPS = 6;
  var slotLeverBtn = document.getElementById("slotLeverBtn");
  var slotHint = document.getElementById("slotHint");
  var slotReels = [
    document.getElementById("slotReel1"),
    document.getElementById("slotReel2"),
    document.getElementById("slotReel3")
  ];
  var slotPullCount = 0;
  var slotSpinning = false;

  function buildSlotStrip(reelEl) {
    var html = "";
    for (var pass = 0; pass < SLOT_LOOPS + 1; pass++) {
      for (var i = 0; i < SLOT_IMAGES.length; i++) {
        html += '<img src="' + SLOT_IMAGES[i] + '" alt="">';
      }
    }
    reelEl.innerHTML = html;
  }

  function pickSlotResult() {
    slotPullCount++;
    var win = slotPullCount % 4 === 0;
    if (win) {
      var w = Math.floor(Math.random() * SLOT_IMAGES.length);
      return { win: true, idxs: [w, w, w] };
    }
    var a = Math.floor(Math.random() * SLOT_IMAGES.length);
    var b = Math.floor(Math.random() * SLOT_IMAGES.length);
    var c = Math.floor(Math.random() * SLOT_IMAGES.length);
    if (a === b && b === c) c = (c + 1) % SLOT_IMAGES.length;
    return { win: false, idxs: [a, b, c] };
  }

  function spinSlotReel(reelEl, finalIndex, duration, delay) {
    return new Promise(function (resolve) {
      reelEl.style.transition = "none";
      reelEl.style.transform = "translateY(0px)";
      void reelEl.offsetHeight;
      var totalItems = SLOT_LOOPS * SLOT_IMAGES.length + finalIndex;
      var targetY = -(totalItems * SLOT_CELL);
      setTimeout(function () {
        requestAnimationFrame(function () {
          reelEl.style.transition = "transform " + duration + "ms cubic-bezier(.12,.85,.24,1)";
          reelEl.style.transform = "translateY(" + targetY + "px)";
        });
        setTimeout(resolve, duration);
      }, delay);
    });
  }

  // Slot machine jackpot celebration: hearts shower out of the machine and
  // settle into a growing pile at the bottom-right of the screen, plus a
  // giant scrolling banner (shares the same look as the countdown's banner).
  var slotScrollText = document.getElementById("slotScrollText");
  var jackpotHeartPile = document.getElementById("jackpotHeartPile");
  var JACKPOT_HEART_EMOJI = ["💕", "💖", "💗", "💓", "💞"];
  var JACKPOT_HEART_CAP = 60;

  function rainJackpotHearts(sourceEl) {
    if (!jackpotHeartPile || !sourceEl) return;
    var rect = sourceEl.getBoundingClientRect();
    var count = 24;
    for (var i = 0; i < count; i++) {
      setTimeout(function () {
        var h = document.createElement("span");
        h.className = "jackpot-heart";
        h.textContent = JACKPOT_HEART_EMOJI[Math.floor(Math.random() * JACKPOT_HEART_EMOJI.length)];
        h.style.fontSize = (1.1 + Math.random() * 1.3) + "rem";
        h.style.left = (rect.left + Math.random() * rect.width) + "px";
        h.style.top = (rect.top + rect.height * 0.3) + "px";
        jackpotHeartPile.appendChild(h);

        var endX = window.innerWidth - (20 + Math.random() * 130);
        var endY = window.innerHeight - (20 + Math.random() * 110);
        var endRot = Math.round(Math.random() * 70) - 35;

        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            h.style.opacity = "1";
            h.style.left = endX + "px";
            h.style.top = endY + "px";
            h.style.transform = "rotate(" + endRot + "deg) scale(1)";
          });
        });

        while (jackpotHeartPile.children.length > JACKPOT_HEART_CAP) {
          jackpotHeartPile.removeChild(jackpotHeartPile.firstChild);
        }
      }, i * 55);
    }
  }

  function triggerSlotWinBanner() {
    if (!slotScrollText) return;
    slotScrollText.textContent = "Win Money";
    slotScrollText.classList.remove("scrolling");
    void slotScrollText.offsetWidth;
    slotScrollText.classList.add("scrolling");
  }

  if (slotLeverBtn && slotReels[0] && slotReels[1] && slotReels[2] && slotHint) {
    slotReels.forEach(buildSlotStrip);
    var slotScreenEl = slotLeverBtn.closest(".slot-body").querySelector(".slot-screen");
    slotLeverBtn.addEventListener("click", function () {
      if (slotSpinning) return;
      slotSpinning = true;
      slotLeverBtn.disabled = true;
      slotLeverBtn.classList.add("pulled");
      setTimeout(function () { slotLeverBtn.classList.remove("pulled"); }, 300);

      var result = pickSlotResult();
      slotHint.textContent = "spinning...";

      Promise.all([
        spinSlotReel(slotReels[0], result.idxs[0], 1600, 0),
        spinSlotReel(slotReels[1], result.idxs[1], 1900, 150),
        spinSlotReel(slotReels[2], result.idxs[2], 2200, 300)
      ]).then(function () {
        slotSpinning = false;
        slotLeverBtn.disabled = false;
        slotHint.textContent = result.win ? "JACKPOT!" : "pull the lever";
        if (result.win) {
          rainJackpotHearts(slotScreenEl);
          triggerSlotWinBanner();
        }
      });
    });
  }

  /* Tofu duo on Carter's To-Do page -> Konami code clue. */
  var todoClueBtn = document.getElementById("todoClueBtn");
  var todoCluePopup = document.getElementById("todoCluePopup");
  if (todoClueBtn) {
    todoClueBtn.addEventListener("click", function () {
      todoCluePopup.hidden = !todoCluePopup.hidden;
    });
  }

  /* The Diner: unlocked by acing the History of Vegas quiz below. */
  var dinerUnlocked = false;
  var dinerBlanket = document.getElementById("dinerBlanket");
  var dinerDecoSources = ["images/diner-chicken-mascot.webp", "images/diner-waffle-mascot.webp"];
  function fillDinerBlanket() {
    if (!dinerBlanket || dinerBlanket.dataset.filled) return;
    dinerBlanket.dataset.filled = "true";
    var count = 50;
    for (var i = 0; i < count; i++) {
      var img = document.createElement("img");
      img.src = dinerDecoSources[Math.floor(Math.random() * dinerDecoSources.length)];
      img.alt = "";
      img.className = "diner-deco";
      var size = 50 + Math.random() * 130;
      img.style.width = size + "px";
      img.style.top = Math.random() * 100 + "%";
      img.style.left = Math.random() * 100 + "%";
      img.style.setProperty("--start-rot", (Math.random() * 360) + "deg");
      img.style.opacity = 0.8 + Math.random() * 0.2;
      img.style.animationDuration = (5 + Math.random() * 8) + "s";
      img.style.animationDelay = "-" + (Math.random() * 10) + "s";
      dinerBlanket.appendChild(img);
    }
  }

  function unlockDinerSection() {
    if (!dinerUnlocked) {
      dinerUnlocked = true;
      var dinerTocItem = document.getElementById("dinerTocItem");
      if (dinerTocItem) dinerTocItem.hidden = false;
    }
    fillDinerBlanket();
  }
  var vegasQuizRewardBtn = document.getElementById("vegasQuizRewardBtn");
  if (vegasQuizRewardBtn) {
    vegasQuizRewardBtn.addEventListener("click", function () {
      showPage("diner");
    });
  }

  /* Pop quiz at the end of the History of Vegas page. */
  var vegasQuizForm = document.getElementById("vegasQuizForm");
  var vegasQuizResult = document.getElementById("vegasQuizResult");
  var vegasQuizReward = document.getElementById("vegasQuizReward");
  if (vegasQuizForm && vegasQuizResult) {
    vegasQuizForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var questions = vegasQuizForm.querySelectorAll(".quiz-question");
      var correctCount = 0;

      questions.forEach(function (fieldset) {
        var name = fieldset.querySelector("input[type=radio]").name;
        var selected = fieldset.querySelector('input[name="' + name + '"]:checked');
        var correctValue = fieldset.dataset.answer;

        fieldset.classList.remove("quiz-correct", "quiz-incorrect", "quiz-unanswered");
        if (!selected) {
          fieldset.classList.add("quiz-unanswered");
          return;
        }
        if (selected.value === correctValue) {
          correctCount++;
          fieldset.classList.add("quiz-correct");
        } else {
          fieldset.classList.add("quiz-incorrect");
        }
      });

      if (correctCount === questions.length) {
        vegasQuizResult.textContent = "5 for 5 - you were paying attention!";
        unlockDinerSection();
        if (vegasQuizReward) vegasQuizReward.hidden = false;
      } else {
        vegasQuizResult.textContent = "You got " + correctCount + " of " + questions.length + " right. Give it another shot!";
      }
    });
  }

  /* Egg 9: type "BETTY" anywhere on the page -> hearts rain down. */
  var typedBuffer = "";
  var heartsLayer = document.getElementById("heartsLayer");
  window.addEventListener("keydown", function (e) {
    if (e.key.length !== 1) return; // ignore non-character keys (also covers Konami arrows, handled separately)
    typedBuffer = (typedBuffer + e.key).slice(-5).toUpperCase();
    if (typedBuffer === "BETTY") {
      rainHearts();
      typedBuffer = "";
    }
  });

  function rainHearts() {
    for (var i = 0; i < 40; i++) {
      (function (i) {
        setTimeout(function () {
          var h = document.createElement("div");
          h.className = "falling-heart";
          h.textContent = ["💕", "💖", "🖤", "💌", "✨"][Math.floor(Math.random() * 5)];
          h.style.left = Math.random() * 100 + "vw";
          h.style.animationDuration = 2.5 + Math.random() * 2.5 + "s";
          h.style.fontSize = 1 + Math.random() * 1.4 + "rem";
          heartsLayer.appendChild(h);
          setTimeout(function () { h.remove(); }, 5500);
        }, i * 40);
      })(i);
    }
  }

  /* Egg 10: Konami code -> confetti storm + unlock secret "Jackpot" tab. */
  var konamiSequence = ["ArrowUp","ArrowUp","ArrowDown","ArrowDown","ArrowLeft","ArrowRight","ArrowLeft","ArrowRight","b","a"];
  var konamiProgress = 0;
  var secretUnlocked = false;
  window.addEventListener("keydown", function (e) {
    var key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    var expected = konamiSequence[konamiProgress];
    if (key === expected) {
      konamiProgress++;
      if (konamiProgress === konamiSequence.length) {
        konamiProgress = 0;
        unlockSecretSection();
      }
    } else {
      konamiProgress = (key === konamiSequence[0]) ? 1 : 0;
    }
  });

  function unlockSecretSection() {
    launchBananaRain(9000);
    fillBananaBlanket();
    initBananaGame();
    initTowerGame();
    if (!secretUnlocked) {
      secretUnlocked = true;
      document.getElementById("secretTocItem").hidden = false;
    }
    showPage("secret");
  }

  /* Clicking anywhere on the Jackpot page re-triggers the banana rain,
     except inside the mini-games, where a click means "play". */
  var secretPage = document.getElementById("secret");
  if (secretPage) {
    secretPage.addEventListener("click", function (e) {
      if (e.target.closest(".banana-game, .tower-game, .grow-game")) return;
      launchBananaRain(9000);
    });
  }

  /* Egg 11: console message for anyone who opens devtools. */
  console.log(
    "%cHi. Yes, you. If you're reading this in devtools, you're exactly the " +
    "kind of nerd this website was built for. There's a Konami code hidden " +
    "on this site (↑ ↑ ↓ ↓ ← → ← → B A). Go find it.",
    "color:#ff2d55;font-size:14px;font-weight:bold;"
  );

  /* Egg 12: long-press (5 quick clicks) on any .figure-frame reveals a
     small trivia toast — tucked into the History of Vegas page. */
  document.querySelectorAll(".figure-frame").forEach(function (frame) {
    var clicks = 0;
    var resetTimer = null;
    frame.style.cursor = "pointer";
    frame.addEventListener("click", function () {
      clicks++;
      clearTimeout(resetTimer);
      resetTimer = setTimeout(function () { clicks = 0; }, 1500);
      if (clicks >= 5) {
        clicks = 0;
        var toast = document.createElement("p");
        toast.textContent = "trivia unlocked: the Neon Museum's boneyard includes the original Stardust sign. [PLACEHOLDER: verify/replace with your own fun fact]";
        toast.style.cssText = "font-family:var(--font-hand);background:var(--yellow);border:2px solid var(--ink);padding:8px;margin-top:8px;";
        frame.appendChild(toast);
        setTimeout(function () { toast.remove(); }, 4000);
      }
    });
  });

  /* =====================================================================
     6. "HOMEMADE WEB" CHROME — letters, typewriter, hit counter,
        guestbook, webring, cursor customizer + trail, idle mascot.
     ===================================================================== */

  /* --- Hover-reactive per-letter headers -------------------------------- */
  function wrapLetters(el) {
    var text = el.textContent;
    el.textContent = "";
    var i = 0;
    Array.from(text).forEach(function (ch) {
      if (ch === " ") {
        el.appendChild(document.createTextNode(" "));
        return;
      }
      var span = document.createElement("span");
      span.className = "ch";
      span.style.setProperty("--i", i);
      span.textContent = ch;
      el.appendChild(span);
      i++;
    });
  }
  document.querySelectorAll(".letters").forEach(wrapLetters);

  /* --- Odometer-style hit counter, increments once per page load ------- */
  (function initHitCounter() {
    var el = document.getElementById("hitCounter");
    if (!el) return;
    var STORAGE_KEY = "bb-umerica-visitor-count-v1";
    var count = 1;
    try {
      var stored = parseInt(localStorage.getItem(STORAGE_KEY), 10);
      count = (isNaN(stored) ? 0 : stored) + 1;
      localStorage.setItem(STORAGE_KEY, String(count));
    } catch (e) {
      /* localStorage unavailable (private mode etc.) — just show 1 */
    }
    var digits = String(count).padStart(6, "0").split("");
    el.innerHTML = "";
    digits.forEach(function (d) {
      var span = document.createElement("span");
      span.textContent = d;
      el.appendChild(span);
    });
  })();

  /* --- Webring widget: loops through the site's own tabs ----------------- */
  (function initWebring() {
    var prevBtn = document.getElementById("webringPrev");
    var nextBtn = document.getElementById("webringNext");
    if (!prevBtn || !nextBtn) return;
    var order = Array.prototype.map.call(tocButtons, function (b) { return b.dataset.target; })
      .filter(function (id) { return id !== "secret" && id !== "diner"; });
    function currentIndex() {
      var current = document.querySelector(".page.active");
      var idx = current ? order.indexOf(current.id) : 0;
      return idx === -1 ? 0 : idx;
    }
    nextBtn.addEventListener("click", function () {
      var idx = (currentIndex() + 1) % order.length;
      showPage(order[idx]);
    });
    prevBtn.addEventListener("click", function () {
      var idx = (currentIndex() - 1 + order.length) % order.length;
      showPage(order[idx]);
    });
  })();

  /* --- Cursor customizer (2-3 alternate cursors + easy way back) --------- */
  (function initCursorCustomizer() {
    var buttons = document.querySelectorAll("#cursorOptions button");
    if (!buttons.length) return;
    var CURSOR_KEY = "bb-umerica-cursor-v1";
    var cursorClasses = ["cursor-heart", "cursor-star", "cursor-sparkle"];

    function applyCursor(choice) {
      cursorClasses.forEach(function (c) { document.body.classList.remove(c); });
      if (choice && choice !== "default") document.body.classList.add("cursor-" + choice);
      buttons.forEach(function (b) { b.classList.toggle("active", b.dataset.cursor === choice); });
      try { localStorage.setItem(CURSOR_KEY, choice); } catch (e) { /* ignore */ }
    }

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () { applyCursor(btn.dataset.cursor); });
    });

    var saved = "default";
    try { saved = localStorage.getItem(CURSOR_KEY) || "default"; } catch (e) { /* ignore */ }
    applyCursor(saved);
  })();

  /* --- Cursor-trail sparkles (toggleable in case it's distracting) ------- */
  (function initCursorTrail() {
    var toggle = document.getElementById("trailToggle");
    if (!toggle) return;
    var TRAIL_KEY = "bb-umerica-trail-v1";
    var trailChars = ["✨", "💖", "⭐"];
    var xmasTrailImages = ["images/cursor-santa-hat.png", "images/cursor-snowflake.png", "images/cursor-candy-cane.png"];
    var lastSpawn = 0;
    var enabled = false;

    function spawnTrail(x, y) {
      var now = Date.now();
      if (now - lastSpawn < 60) return; // throttle
      lastSpawn = now;
      var el;
      if (document.documentElement.classList.contains("xmas-mode")) {
        el = document.createElement("img");
        el.className = "cursor-sparkle-trail cursor-sparkle-trail-img";
        el.src = xmasTrailImages[Math.floor(Math.random() * xmasTrailImages.length)];
        el.alt = "";
      } else {
        el = document.createElement("span");
        el.className = "cursor-sparkle-trail";
        el.textContent = trailChars[Math.floor(Math.random() * trailChars.length)];
      }
      el.style.left = x + "px";
      el.style.top = y + "px";
      document.body.appendChild(el);
      setTimeout(function () { el.remove(); }, 750);
    }

    function onMove(e) { spawnTrail(e.clientX, e.clientY); }

    function setEnabled(val) {
      enabled = val;
      toggle.checked = val;
      if (val) {
        window.addEventListener("mousemove", onMove);
      } else {
        window.removeEventListener("mousemove", onMove);
      }
      try { localStorage.setItem(TRAIL_KEY, val ? "1" : "0"); } catch (e) { /* ignore */ }
    }

    toggle.addEventListener("change", function () { setEnabled(toggle.checked); });

    var saved = false;
    try { saved = localStorage.getItem(TRAIL_KEY) === "1"; } catch (e) { /* ignore */ }
    setEnabled(saved);
  })();

  /* --- Idle pixel mascot: reacts when clicked ----------------------------- */
  (function initMascot() {
    var mascot = document.getElementById("mascot");
    var bubble = document.getElementById("mascotBubble");
    if (!mascot || !bubble) return;
    var lines = [
      "Is it February yet",
      "MY SPOUSE",
      "KSM misses you"
    ];
    var lineIndex = 0;
    var reactTimer = null;
    mascot.addEventListener("click", function () {
      mascot.classList.add("reacting");
      bubble.textContent = lines[lineIndex];
      lineIndex = (lineIndex + 1) % lines.length;
      bubble.hidden = false;
      clearTimeout(reactTimer);
      reactTimer = setTimeout(function () {
        mascot.classList.remove("reacting");
        bubble.hidden = true;
      }, 1800);
    });
  })();

  // Confetti fires immediately on every page load, as a little welcome.
  launchConfetti(3000);

})();
