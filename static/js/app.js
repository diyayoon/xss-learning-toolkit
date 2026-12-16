(function () {
  const menuToggle = document.querySelector("[data-menu-toggle]");
  const nav = document.querySelector("[data-nav]");

  if (menuToggle && nav) {
    menuToggle.addEventListener("click", () => {
      const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!isOpen));
      nav.classList.toggle("open", !isOpen);
    });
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
  const harmlessDemo = '<img src=x onerror="window.reportLabExecution(event)">';
  const feedbackChannel = "xss-learning-toolkit-lab-feedback";

  const modeCopy = {
    vulnerable: "Vulnerable Mode menjalankan pola yang sengaja dibuat tidak aman di dalam frame terisolasi. Gunakan hanya input latihan yang tidak berbahaya.",
    secure: "Secure Mode memperlakukan nilai yang diberikan sebagai data, bukan markup yang dapat dieksekusi."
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

    activeRun = null;
    resultLabel.textContent = "Input berubah. Jalankan ulang untuk menguji.";
    htmlStatus.textContent = "Belum diuji untuk input ini.";
    jsStatus.textContent = "Pengujian belum dijalankan.";
    feedbackExplanation.textContent = "Hasil sebelumnya tidak lagi mewakili input saat ini.";
    setTone(htmlStatus, "neutral");
    setTone(jsStatus, "pending");
  }

  window.addEventListener("message", handleLabMessage);

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setMode(button.dataset.modeButton);
      runLab();
    });
  });

  runButton.addEventListener("click", runLab);
  sampleButton.addEventListener("click", () => {
    input.value = harmlessDemo;
    input.focus();
    setMode("vulnerable");
    runLab();
  });
  clearButton.addEventListener("click", () => {
    input.value = "";
    input.focus();
    runLab();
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
