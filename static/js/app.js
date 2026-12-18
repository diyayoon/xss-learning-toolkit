(function () {
  const menuToggle = document.querySelector("[data-menu-toggle]");
  const nav = document.querySelector("[data-nav]");
  const siteHeader = document.querySelector("[data-site-header]");

  if (menuToggle && nav) {
    const setMenuOpen = (open, restoreFocus = false) => {
      menuToggle.setAttribute("aria-expanded", String(open));
      menuToggle.setAttribute("aria-label", open ? "Tutup navigasi" : "Buka navigasi");
      nav.classList.toggle("open", open);
      if (restoreFocus) menuToggle.focus();
    };

    menuToggle.addEventListener("click", () => {
      const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
      setMenuOpen(!isOpen);
    });

    nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setMenuOpen(false)));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
        setMenuOpen(false, true);
      }
    });
    document.addEventListener("click", (event) => {
      if (menuToggle.getAttribute("aria-expanded") === "true" && !siteHeader.contains(event.target)) {
        setMenuOpen(false);
      }
    });
  }

  const tocLinks = Array.from(document.querySelectorAll("[data-toc-link]"));
  function setActiveToc(sectionId) {
    tocLinks.forEach((link) => {
      const active = link.hash === `#${sectionId}`;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }

  tocLinks.forEach((link) => link.addEventListener("click", () => setActiveToc(link.hash.slice(1))));
  if (tocLinks.length && "IntersectionObserver" in window) {
    const tocObserver = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActiveToc(visible.target.id);
    }, { rootMargin: "-20% 0px -62% 0px", threshold: [0, 0.15, 0.4] });
    document.querySelectorAll("[data-toc-section]").forEach((section) => tocObserver.observe(section));
  }

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const revealTargets = Array.from(document.querySelectorAll("[data-reveal]"));
  if (!reduceMotion.matches && revealTargets.length && "IntersectionObserver" in window) {
    try {
      const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            revealObserver.unobserve(entry.target);
          }
        });
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
      revealTargets.forEach((element) => revealObserver.observe(element));
      document.documentElement.classList.add("motion-ready");
    } catch (_error) {
      document.documentElement.classList.remove("motion-ready");
    }
  }

  let scrollFrame = 0;
  function updateScrollDecor() {
    if (siteHeader) siteHeader.classList.toggle("is-compact", window.scrollY > 18);
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? Math.max(0, Math.min(window.scrollY / scrollable, 1)) : 0;
    document.querySelectorAll("[data-reading-progress] span").forEach((fill) => {
      fill.style.transform = `scaleX(${progress})`;
    });
    scrollFrame = 0;
  }

  function scheduleScrollDecor() {
    if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateScrollDecor);
  }

  window.addEventListener("scroll", scheduleScrollDecor, { passive: true });
  window.addEventListener("resize", scheduleScrollDecor, { passive: true });
  scheduleScrollDecor();

  const homePreview = document.querySelector("[data-home-preview]");
  if (homePreview) {
    const previewButtons = Array.from(homePreview.querySelectorAll("[data-home-preview-choice]"));
    const code = homePreview.querySelector("[data-home-preview-code]");
    const status = homePreview.querySelector("[data-home-preview-status]");
    const title = homePreview.querySelector("[data-home-preview-title]");
    const note = homePreview.querySelector("[data-home-preview-note]");
    const pill = homePreview.querySelector("[data-home-preview-pill]");
    const snippets = {
      unsafe: "const input = userInput;\noutput.innerHTML = input;",
      safe: "const input = userInput;\noutput.textContent = input;"
    };

    previewButtons.forEach((button) => button.addEventListener("click", () => {
      const unsafe = button.dataset.homePreviewChoice === "unsafe";
      previewButtons.forEach((choice) => {
        const active = choice === button;
        choice.setAttribute("aria-pressed", String(active));
      });
      code.textContent = snippets[unsafe ? "unsafe" : "safe"];
      title.textContent = unsafe ? "Pola yang perlu ditinjau" : "Pratinjau aman";
      note.textContent = unsafe
        ? "innerHTML mem-parse string sebagai HTML."
        : "textContent memasukkan nilai sebagai teks biasa.";
      pill.textContent = unsafe ? "TINJAU" : "AMAN";
      status.classList.toggle("is-review", unsafe);
    }));
  }

  document.querySelectorAll(".code-block, .comparison-panel pre").forEach((block) => {
    const code = block.querySelector("code");
    if (!code || !navigator.clipboard || typeof navigator.clipboard.writeText !== "function") return;

    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "code-copy-button";
    copyButton.textContent = "Salin kode";
    copyButton.setAttribute("aria-label", "Salin contoh kode");
    copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code.innerText);
        copyButton.textContent = "Tersalin";
        copyButton.dataset.copied = "true";
      } catch (_error) {
        copyButton.textContent = "Salin gagal";
        copyButton.dataset.copied = "false";
      }
      window.setTimeout(() => {
        copyButton.textContent = "Salin kode";
        delete copyButton.dataset.copied;
      }, 1800);
    });
    block.append(copyButton);
  });

  const learningExperience = document.querySelector("[data-learning-experience]");

  if (learningExperience) {
    const readView = learningExperience.querySelector('[data-learning-view="read"]');
    const presentationView = learningExperience.querySelector('[data-learning-view="present"]');
    const modeButtons = Array.from(learningExperience.querySelectorAll("[data-learning-mode]"));
    const readSections = Array.from(learningExperience.querySelectorAll("[data-learning-section]"));
    const slides = Array.from(learningExperience.querySelectorAll("[data-presentation-slide]"));
    const stack = learningExperience.querySelector("[data-presentation-stack]");
    const counter = learningExperience.querySelector("[data-slide-counter]");
    const progress = learningExperience.querySelector("[data-slide-progress]");
    const progressFill = progress && progress.querySelector("span");
    const previousButton = learningExperience.querySelector("[data-slide-previous]");
    const nextButton = learningExperience.querySelector("[data-slide-next]");
    const modeDescription = document.getElementById("learning-mode-description");
    let currentSlide = 0;
    let currentReadSection = "fundamentals";
    let readObserver = null;
    let revealObserver = null;
    let activeSlideObserver = null;
    let presentationScrollRequest = 0;

    function padSlideNumber(number) {
      return String(number).padStart(2, "0");
    }

    function replaySlideEntrance(index) {
      if (reduceMotion.matches) return;
      const slide = slides[index];
      if (!slide) return;
      slide.classList.remove("is-entering");
      void slide.offsetWidth;
      slide.classList.add("is-entering");
    }

    function updateSlideControls(index) {
      const previousSlide = currentSlide;
      currentSlide = Math.max(0, Math.min(index, slides.length - 1));
      const current = currentSlide + 1;
      const total = slides.length;
      counter.textContent = `${padSlideNumber(current)} / ${padSlideNumber(total)}`;
      progress.setAttribute("aria-valuenow", String(current));
      progressFill.style.width = `${(current / total) * 100}%`;
      previousButton.disabled = currentSlide === 0;
      nextButton.disabled = currentSlide === total - 1;
      slides.forEach((slide, slideIndex) => {
        slide.setAttribute("aria-current", slideIndex === currentSlide ? "step" : "false");
      });
      setActiveToc(slides[currentSlide].dataset.readingSection || slides[currentSlide].dataset.sectionId);
      if (!presentationView.hidden && currentSlide !== previousSlide) replaySlideEntrance(currentSlide);
    }

    function sectionAtReadingPosition() {
      const viewportLine = Math.max(105, window.innerHeight * 0.38);
      let nearest = readSections[0];
      let smallestDistance = Infinity;

      readSections.forEach((section) => {
        const rect = section.getBoundingClientRect();
        const distance = rect.top <= viewportLine && rect.bottom >= viewportLine
          ? 0
          : Math.min(Math.abs(rect.top - viewportLine), Math.abs(rect.bottom - viewportLine));
        if (distance < smallestDistance) {
          nearest = section;
          smallestDistance = distance;
        }
      });

      return nearest ? nearest.dataset.learningSection : currentReadSection;
    }

    function matchingSlideIndex(sectionId) {
      const exact = slides.findIndex((slide) => slide.dataset.sectionId === sectionId);
      if (exact >= 0) return exact;
      if (sectionId === "next-step") return slides.findIndex((slide) => slide.dataset.sectionId === "prevention");
      return 0;
    }

    function matchingReadSection(sectionId) {
      const slide = slides.find((item) => item.dataset.sectionId === sectionId);
      const readingSection = slide && slide.dataset.readingSection
        ? slide.dataset.readingSection
        : sectionId;
      return readSections.find((section) => section.dataset.learningSection === readingSection)
        || readSections.find((section) => section.dataset.learningSection === "prevention");
    }

    function scrollToSlide(index) {
      const slide = slides[index];
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const progressBar = presentationView.querySelector(".presentation-progress");
      const progressStyle = progressBar ? window.getComputedStyle(progressBar) : null;
      const stickyTop = progressStyle && progressStyle.position === "sticky"
        ? Number.parseFloat(progressStyle.top) || 0
        : 0;
      const stickyHeight = progressBar ? progressBar.getBoundingClientRect().height : 0;
      const headerBottom = siteHeader ? siteHeader.getBoundingClientRect().bottom : 0;
      const scrollPadding = Number.parseFloat(window.getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const topInset = Math.max(scrollPadding, Math.max(stickyTop, headerBottom) + stickyHeight);
      const targetTop = window.scrollY + slide.getBoundingClientRect().top - topInset;
      window.scrollTo({
        top: Math.max(0, targetTop),
        behavior: reducedMotion ? "auto" : "smooth"
      });
    }

    function navigateToSlide(index) {
      presentationScrollRequest += 1;
      const destination = Math.max(0, Math.min(index, slides.length - 1));
      updateSlideControls(destination);
      scrollToSlide(destination);
    }

    function updateSlideFromViewport() {
      if (presentationView.hidden) return;
      const center = Math.max(120, window.innerHeight * 0.42);
      let bestIndex = currentSlide;
      let bestDistance = Infinity;

      slides.forEach((slide, index) => {
        const rect = slide.getBoundingClientRect();
        const distance = rect.top <= center && rect.bottom >= center
          ? 0
          : Math.min(Math.abs(rect.top - center), Math.abs(rect.bottom - center));
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      });
      updateSlideControls(bestIndex);
    }

    if ("IntersectionObserver" in window) {
      readObserver = new IntersectionObserver((entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) currentReadSection = visible.target.dataset.learningSection;
      }, { rootMargin: "-24% 0px -48% 0px", threshold: [0, 0.2, 0.5] });
      readSections.forEach((section) => readObserver.observe(section));

      revealObserver = new IntersectionObserver((entries) => {
        if (presentationView.hidden) return;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12 });

      activeSlideObserver = new IntersectionObserver(() => {
        updateSlideFromViewport();
      }, { rootMargin: "-18% 0px -42% 0px", threshold: [0, 0.12, 0.35] });
    } else {
      slides.forEach((slide) => slide.classList.add("is-visible"));
    }

    function setLearningMode(mode) {
      const scrollRequest = ++presentationScrollRequest;
      const showPresentation = mode === "present";
      const startSection = learningExperience.dataset.presentationStartSection;
      const startsAtTop = Boolean(startSection) && window.scrollY <= 96;
      const destinationId = showPresentation
        ? (startsAtTop ? startSection : sectionAtReadingPosition())
        : slides[currentSlide].dataset.sectionId;
      setActiveToc(destinationId);

      readView.hidden = showPresentation;
      presentationView.hidden = !showPresentation;
      document.documentElement.classList.toggle("learning-presentation-on", showPresentation);
      learningExperience.classList.add("has-slide-reveal");
      modeButtons.forEach((button) => {
        const active = button.dataset.learningMode === (showPresentation ? "present" : "read");
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      modeDescription.textContent = showPresentation
        ? "Gulir enam slide ringkas; kemajuan mengikuti bagian yang sedang terlihat."
        : "Baca penjelasan lengkap dengan daftar isi dan contoh kode.";

      if (showPresentation) {
        const targetIndex = matchingSlideIndex(destinationId);
        const previousSlide = currentSlide;
        updateSlideControls(targetIndex);
        if (targetIndex === previousSlide) replaySlideEntrance(targetIndex);
        if (revealObserver) slides.forEach((slide) => revealObserver.observe(slide));
        if (activeSlideObserver) slides.forEach((slide) => activeSlideObserver.observe(slide));
        window.requestAnimationFrame(() => {
          if (scrollRequest !== presentationScrollRequest || presentationView.hidden || currentSlide !== targetIndex) return;
          scrollToSlide(targetIndex);
          window.requestAnimationFrame(updateSlideFromViewport);
        });
      } else {
        const target = matchingReadSection(destinationId);
        if (target) window.requestAnimationFrame(() => target.scrollIntoView({ behavior: "auto", block: "start" }));
      }
    }

    modeButtons.forEach((button) => {
      button.addEventListener("click", () => setLearningMode(button.dataset.learningMode));
    });

    previousButton.addEventListener("click", () => {
      if (currentSlide > 0) navigateToSlide(currentSlide - 1);
    });
    nextButton.addEventListener("click", () => {
      if (currentSlide < slides.length - 1) navigateToSlide(currentSlide + 1);
    });

    stack.addEventListener("keydown", (event) => {
      if (presentationView.hidden || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest("a, button, input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;

      let destination = currentSlide;
      if (event.key === "ArrowDown" || event.key === "PageDown") destination += 1;
      else if (event.key === "ArrowUp" || event.key === "PageUp") destination -= 1;
      else if (event.key === "Home") destination = 0;
      else if (event.key === "End") destination = slides.length - 1;
      else return;

      event.preventDefault();
      if (destination !== currentSlide) navigateToSlide(destination);
    });

    window.addEventListener("scroll", () => {
      if (!presentationView.hidden) updateSlideFromViewport();
    }, { passive: true });
    window.addEventListener("resize", () => {
      if (!presentationView.hidden) updateSlideFromViewport();
    }, { passive: true });
    readSections.forEach((section) => {
      section.addEventListener("focusin", () => {
        currentReadSection = section.dataset.learningSection;
      });
    });

    updateSlideControls(0);
  }

  const labRoot = document.querySelector("[data-lab-root]");
  if (!labRoot) return;

  const labType = labRoot.dataset.labType;
  const targetUrl = labRoot.dataset.targetUrl;
  const input = document.getElementById("lab-input");
  const frame = document.querySelector("[data-lab-frame]");
  const runButton = document.querySelector("[data-run-button]");
  const sampleButton = document.querySelector("[data-sample-button]");
  const clearButton = document.querySelector("[data-clear-button]");
  const modeButtons = Array.from(document.querySelectorAll("[data-mode-button]"));
  const modeDescription = document.querySelector("[data-mode-description]");
  const resultLabel = document.querySelector("[data-result-label]");
  const previewMode = document.querySelector("[data-preview-mode]");
  const feedbackMode = document.querySelector("[data-feedback-mode]");
  const inputLength = document.querySelector("[data-input-length]");
  const htmlStatus = document.querySelector("[data-html-status]");
  const jsStatus = document.querySelector("[data-js-status]");
  const feedbackExplanation = document.querySelector("[data-feedback-explanation]");

  let currentMode = "secure";
  let activeRun = null;
  const demoPayload = '<img src=x onerror="window.reportLabExecution(event);alert(\'XSS berhasil dieksekusi\')">';
  const feedbackChannel = "xss-learning-toolkit-lab-feedback";

  const modeCopy = {
    vulnerable: "Payload demo dapat memicu alert lokal saat event image terjadi.",
    secure: "Payload yang sama ditampilkan sebagai teks; event handler tidak dijalankan."
  };

  function modeLabel(mode) {
    return mode === "vulnerable" ? "Vulnerable Mode" : "Secure Mode";
  }

  function setTone(element, tone) {
    element.dataset.tone = tone;
  }

  function createRunId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  function setMode(mode) {
    currentMode = mode === "vulnerable" ? "vulnerable" : "secure";
    modeButtons.forEach((button) => {
      const active = button.dataset.modeButton === currentMode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    modeDescription.textContent = modeCopy[currentMode];
    previewMode.textContent = modeLabel(currentMode);
    feedbackMode.textContent = modeLabel(currentMode);
    previewMode.classList.toggle("preview-tag-danger", currentMode === "vulnerable");
    previewMode.classList.toggle("preview-tag-safe", currentMode === "secure");
  }

  function prepareForExplicitRun(message) {
    activeRun = null;
    frame.src = "about:blank";
    resultLabel.textContent = message;
    htmlStatus.textContent = "Belum diuji.";
    jsStatus.textContent = "Belum diuji.";
    feedbackExplanation.textContent = "Pilih Jalankan untuk menguji input di mode yang dipilih.";
    setTone(htmlStatus, "neutral");
    setTone(jsStatus, "neutral");
  }

  function buildTargetUrl(value, runId) {
    const encoded = encodeURIComponent(value);
    const run = encodeURIComponent(runId);
    if (labType === "reflected") {
      return `${targetUrl}?mode=${currentMode}&run=${run}&q=${encoded}`;
    }
    return `${targetUrl}?mode=${currentMode}&run=${run}#${encoded}`;
  }

  function setNoExecutionResult(run) {
    if (!run.rendered || run.executionObserved) return;

    jsStatus.textContent = run.mode === "secure"
      ? "JavaScript tidak dieksekusi."
      : "Eksekusi JavaScript tidak teramati.";
    setTone(jsStatus, run.mode === "secure" ? "safe" : "neutral");

    if (run.mode === "secure") {
      feedbackExplanation.textContent = "Secure Mode menampilkan input sebagai teks. Markup dan event handler tidak diparse pada pengujian ini.";
    } else if (run.hasInput && run.htmlRendered) {
      feedbackExplanation.textContent = "HTML berhasil dirender, tetapi lab tidak menerima konfirmasi eksekusi JavaScript untuk input ini.";
    } else if (run.hasInput) {
      feedbackExplanation.textContent = "Lab tidak menerima konfirmasi eksekusi JavaScript untuk input ini.";
    } else {
      feedbackExplanation.textContent = "Tidak ada input yang memicu kode JavaScript.";
    }
    resultLabel.textContent = "Pengujian selesai.";
  }

  function handleLabMessage(event) {
    // Sandboxed lab documents have an opaque origin. Source, origin, run ID,
    // and the message schema are checked before updating this UX-only status.
    if (event.source !== frame.contentWindow || event.origin !== "null") return;

    const data = event.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) return;
    if (
      data.channel !== feedbackChannel ||
      data.version !== 1 ||
      !activeRun ||
      data.runId !== activeRun.id ||
      data.labType !== labType ||
      data.mode !== activeRun.mode
    ) return;

    if (data.type === "rendered") {
      if (typeof data.hasInput !== "boolean" || typeof data.htmlRendered !== "boolean") return;

      activeRun.rendered = true;
      activeRun.hasInput = data.hasInput;
      activeRun.htmlRendered = data.htmlRendered;

      if (activeRun.mode === "secure") {
        htmlStatus.textContent = data.hasInput ? "Tidak dirender sebagai HTML." : "Tidak ada input untuk dirender.";
        setTone(htmlStatus, "safe");
      } else if (data.htmlRendered) {
        htmlStatus.textContent = "HTML berhasil dirender.";
        setTone(htmlStatus, "success");
      } else {
        htmlStatus.textContent = data.hasInput ? "Tidak ada elemen HTML yang dirender." : "Tidak ada input untuk dirender.";
        setTone(htmlStatus, "neutral");
      }

      if (activeRun.executionObserved) {
        jsStatus.textContent = "JavaScript berhasil dijalankan.";
        setTone(jsStatus, "success");
      } else if (activeRun.loaded) {
        setNoExecutionResult(activeRun);
      } else {
        jsStatus.textContent = "Menunggu event JavaScript.";
        setTone(jsStatus, "pending");
        feedbackExplanation.textContent = activeRun.mode === "secure"
          ? "Memeriksa hasil render Secure Mode di dalam lab terisolasi."
          : "Markup telah diperiksa. Status eksekusi menunggu event dari lab terisolasi.";
      }
      resultLabel.textContent = "Pratinjau lab diperbarui.";
      return;
    }

    if (data.type === "execution") {
      if (
        activeRun.mode !== "vulnerable" ||
        data.eventType !== "error" ||
        data.eventTarget !== "img"
      ) return;

      activeRun.executionObserved = true;
      jsStatus.textContent = "JavaScript berhasil dijalankan.";
      setTone(jsStatus, "success");
      feedbackExplanation.textContent = "Event error tepercaya pada image teramati; JavaScript di dalam handler mengirim konfirmasi dari lab terisolasi.";
      resultLabel.textContent = "Eksekusi JavaScript teramati.";
      return;
    }

    if (data.type === "loaded") {
      activeRun.loaded = true;
      setNoExecutionResult(activeRun);
    }
  }

  function runLab() {
    const value = input.value.slice(0, 500);
    const runId = createRunId();
    activeRun = {
      id: runId,
      mode: currentMode,
      value,
      rendered: false,
      htmlRendered: false,
      executionObserved: false,
      loaded: false
    };

    inputLength.textContent = `${value.length} karakter`;
    htmlStatus.textContent = "Menunggu hasil render.";
    jsStatus.textContent = "Menunggu hasil pengujian.";
    feedbackExplanation.textContent = "Menunggu hasil dari lab terisolasi.";
    resultLabel.textContent = "Pengujian berjalan…";
    setTone(htmlStatus, "pending");
    setTone(jsStatus, "pending");
    frame.src = buildTargetUrl(value, runId);
  }

  function handleInputChange() {
    const value = input.value.slice(0, 500);
    inputLength.textContent = `${value.length} karakter`;
    if (!activeRun || value === activeRun.value) return;

    prepareForExplicitRun("Input berubah. Jalankan pengujian untuk melihat hasil baru.");
  }

  window.addEventListener("message", handleLabMessage);

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setMode(button.dataset.modeButton);
      prepareForExplicitRun("Mode dipilih. Jalankan pengujian untuk melihat hasil.");
    });
  });

  runButton.addEventListener("click", runLab);
  sampleButton.addEventListener("click", () => {
    input.value = demoPayload;
    input.focus();
    inputLength.textContent = `${input.value.length} karakter`;
    prepareForExplicitRun("Payload demo siap. Jalankan pengujian untuk mencobanya.");
  });
  clearButton.addEventListener("click", () => {
    input.value = "";
    input.focus();
    inputLength.textContent = "0 karakter";
    prepareForExplicitRun("Input dihapus. Masukkan payload lalu jalankan pengujian.");
  });

  input.addEventListener("input", handleInputChange);

  input.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      runLab();
    }
  });

  setMode(currentMode);
  inputLength.textContent = `${input.value.slice(0, 500).length} karakter`;
})();
