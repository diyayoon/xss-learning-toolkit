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

  let currentMode = "secure";
  const harmlessDemo = `<img src=x onerror="alert('XSS demo executed inside the isolated lab')">`;

  const modeCopy = {
    vulnerable: "Intentionally unsafe handling is active inside the isolated frame. Use only harmless training input.",
    secure: "The secure implementation treats the supplied value as data rather than executable markup."
  };

  function setMode(mode) {
    currentMode = mode === "vulnerable" ? "vulnerable" : "secure";
    modeButtons.forEach((button) => {
      const active = button.dataset.modeButton === currentMode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    modeDescription.textContent = modeCopy[currentMode];
    previewMode.textContent = currentMode.toUpperCase() + " MODE";
    previewMode.classList.toggle("preview-tag-danger", currentMode === "vulnerable");
    previewMode.classList.toggle("preview-tag-safe", currentMode === "secure");
  }

  function buildTargetUrl(value) {
    const encoded = encodeURIComponent(value);
    if (labType === "reflected") {
      return `${targetUrl}?mode=${currentMode}&q=${encoded}`;
    }
    return `${targetUrl}?mode=${currentMode}#${encoded}`;
  }

  function runLab() {
    const value = input.value.slice(0, 500);
    frame.src = buildTargetUrl(value);
    resultLabel.textContent = value
      ? `Loaded ${currentMode} mode with ${value.length} character(s)`
      : `Loaded ${currentMode} mode with empty input`;
    previewMode.textContent = currentMode.toUpperCase() + " MODE";
  }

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

  input.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      runLab();
    }
  });

  setMode(currentMode);
  runLab();
})();
