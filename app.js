(function initApp() {
  "use strict";

  const SUPPORTED_EXTENSIONS = [".md", ".markdown"];
  const MARKER_START_PREFIX = "<!-- ⟦ACFILE_START";
  const MARKER_END_PREFIX = "<!-- ⟦ACFILE_END";

  const state = {
    entries: [],
    generatedOutput: "",
    loading: false
  };

  const elements = {
    dropZone: document.getElementById("dropZone"),
    fileInput: document.getElementById("fileInput"),
    pickFilesBtn: document.getElementById("pickFilesBtn"),
    generateBtn: document.getElementById("generateBtn"),
    copyBtn: document.getElementById("copyBtn"),
    downloadBtn: document.getElementById("downloadBtn"),
    resetBtn: document.getElementById("resetBtn"),
    fileTableBody: document.getElementById("fileTableBody"),
    output: document.getElementById("output"),
    statusCounts: document.getElementById("statusCounts"),
    loadingIndicator: document.getElementById("loadingIndicator"),
    alertBand: document.getElementById("alertBand")
  };

  wireEvents();
  updateUI();

  function wireEvents() {
    elements.pickFilesBtn.addEventListener("click", () => elements.fileInput.click());
    elements.fileInput.addEventListener("change", async (event) => {
      await handleIncomingFiles(event.target.files);
      elements.fileInput.value = "";
    });
    elements.dropZone.addEventListener("click", () => elements.fileInput.click());
    elements.dropZone.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        elements.fileInput.click();
      }
    });

    elements.dropZone.addEventListener("dragenter", onDragEnter);
    elements.dropZone.addEventListener("dragover", onDragOver);
    elements.dropZone.addEventListener("dragleave", onDragLeave);
    elements.dropZone.addEventListener("drop", onDrop);

    elements.generateBtn.addEventListener("click", onGenerateClick);
    elements.copyBtn.addEventListener("click", onCopyClick);
    elements.downloadBtn.addEventListener("click", onDownloadClick);
    elements.resetBtn.addEventListener("click", onResetClick);
  }

  function onDragEnter(event) {
    event.preventDefault();
    elements.dropZone.classList.add("dragover");
  }

  function onDragOver(event) {
    event.preventDefault();
    elements.dropZone.classList.add("dragover");
  }

  function onDragLeave(event) {
    event.preventDefault();
    if (!elements.dropZone.contains(event.relatedTarget)) {
      elements.dropZone.classList.remove("dragover");
    }
  }

  async function onDrop(event) {
    event.preventDefault();
    elements.dropZone.classList.remove("dragover");
    const files = event.dataTransfer ? event.dataTransfer.files : null;
    await handleIncomingFiles(files);
  }

  async function handleIncomingFiles(fileList) {
    if (!fileList || fileList.length === 0) {
      showAlert("warn", "Keine Dateien erkannt.");
      return;
    }

    setLoading(true);
    clearAlert();

    try {
      const incoming = Array.from(fileList);
      const existingNames = new Set(state.entries.map((entry) => entry.name.toLowerCase()));
      const nextEntries = await Promise.all(incoming.map(readAndValidateFile));
      let duplicateCount = 0;

      for (const entry of nextEntries) {
        if (!entry) {
          continue;
        }

        if (!entry.supported) {
          state.entries.push(entry);
          continue;
        }

        if (existingNames.has(entry.name.toLowerCase())) {
          duplicateCount += 1;
          state.entries.push({
            ...entry,
            duplicateIgnored: true,
            includeInOutput: false,
            statusLabel: "Duplikat ignoriert",
            warnings: [...entry.warnings, "Duplikat ignoriert (erste Version bleibt erhalten)."]
          });
          continue;
        }

        existingNames.add(entry.name.toLowerCase());
        state.entries.push(entry);
      }

      const supportedCount = nextEntries.filter((entry) => entry && entry.supported).length;
      if (supportedCount === 0) {
        showAlert("warn", "Es wurden keine unterstützten Markdown-Dateien hinzugefügt.");
      } else if (duplicateCount > 0) {
        showAlert("warn", `${supportedCount} Markdown-Datei(en) verarbeitet, ${duplicateCount} Duplikat(e) ignoriert.`);
      } else {
        showAlert("success", `${supportedCount} Markdown-Datei(en) hinzugefügt.`);
      }
    } catch (error) {
      showAlert("error", `Fehler beim Einlesen der Dateien: ${String(error.message || error)}`);
    } finally {
      setLoading(false);
      updateUI();
    }
  }

  async function readAndValidateFile(file) {
    const name = file.name || "";
    const lowerName = name.toLowerCase();
    const isSupported = SUPPORTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const modifiedISO = new Date(file.lastModified || Date.now()).toISOString();

    if (!isSupported) {
      return {
        name,
        size: file.size,
        modifiedISO,
        content: "",
        supported: false,
        includeInOutput: false,
        duplicateIgnored: false,
        warnings: ["Nicht unterstützter Dateityp."],
        statusLabel: "Nicht unterstützt",
        statusClass: "status-error"
      };
    }

    const rawContent = await file.text();
    const normalizedContent = normalizeNewlines(rawContent);
    const warnings = [];

    if (normalizedContent.length === 0) {
      warnings.push("Datei ist leer.");
    }

    if (normalizedContent.includes(MARKER_START_PREFIX) || normalizedContent.includes(MARKER_END_PREFIX)) {
      warnings.push("Inhalt enthält bereits ACFILE-Marker-Strings.");
    }

    return {
      name,
      size: file.size,
      modifiedISO,
      content: normalizedContent,
      supported: true,
      includeInOutput: true,
      duplicateIgnored: false,
      warnings,
      statusLabel: warnings.length > 0 ? "Warnung" : "OK",
      statusClass: warnings.length > 0 ? "status-warn" : "status-ok"
    };
  }

  function normalizeNewlines(input) {
    return input.replace(/\r\n?/g, "\n");
  }

  async function onGenerateClick() {
    if (getValidEntries().length === 0) {
      showAlert("warn", "Keine gültigen Dateien zum Generieren vorhanden.");
      return;
    }

    setLoading(true);
    clearAlert();

    try {
      const output = buildCombinedMarkdown();
      state.generatedOutput = output;
      elements.output.value = output;
      showAlert("success", "Output erfolgreich generiert.");
    } catch (error) {
      showAlert("error", `Generierung fehlgeschlagen: ${String(error.message || error)}`);
    } finally {
      setLoading(false);
      updateUI();
    }
  }

  function buildCombinedMarkdown() {
    const validEntries = getValidEntries()
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "accent" }));

    const generatedAt = new Date().toISOString();
    const tocLines = [
      "# Combined Markdown (Atomic Content)",
      "",
      `- Generated: ${generatedAt}`,
      `- File count: ${validEntries.length}`,
      "",
      "## Files",
      ...validEntries.map((entry) => `- ${entry.name}`),
      ""
    ];

    const parts = [tocLines.join("\n")];

    for (const entry of validEntries) {
      const contentWithFinalNewline = entry.content.endsWith("\n") ? entry.content : `${entry.content}\n`;
      const startMarker = `<!-- ⟦ACFILE_START name="${entry.name}" size="${entry.size}" modified="${entry.modifiedISO}"⟧ -->`;
      const endMarker = `<!-- ⟦ACFILE_END name="${entry.name}"⟧ -->`;

      parts.push(`${startMarker}\n\n${contentWithFinalNewline}\n${endMarker}\n`);
    }

    return parts.join("\n").replace(/\r\n?/g, "\n");
  }

  async function onCopyClick() {
    if (!state.generatedOutput) {
      showAlert("warn", "Kein Output vorhanden. Bitte zuerst generieren.");
      return;
    }

    try {
      await navigator.clipboard.writeText(state.generatedOutput);
      showAlert("success", "Output in die Zwischenablage kopiert.");
    } catch (error) {
      showAlert("error", `Kopieren fehlgeschlagen: ${String(error.message || error)}`);
    }
  }

  function onDownloadClick() {
    if (!state.generatedOutput) {
      showAlert("warn", "Kein Output vorhanden. Bitte zuerst generieren.");
      return;
    }

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `combined_atomic_${dateStamp}.md`;
    const blob = new Blob([state.generatedOutput], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showAlert("success", `Download gestartet: ${filename}`);
  }

  function onResetClick() {
    state.entries = [];
    state.generatedOutput = "";
    elements.output.value = "";
    clearAlert();
    showAlert("success", "State wurde zurückgesetzt.");
    updateUI();
  }

  function getValidEntries() {
    return state.entries.filter((entry) => entry.supported && entry.includeInOutput && !entry.duplicateIgnored);
  }

  function updateUI() {
    renderFileTable();

    const validEntries = getValidEntries();
    const outputChars = state.generatedOutput.length;
    const tokenEstimate = Math.ceil(outputChars / 4);
    elements.statusCounts.innerHTML = `
      <div class="stat">Dateien: <span>${validEntries.length}</span></div>
      <div class="stat">Gesamtzeichen: <span>${outputChars}</span></div>
      <div class="stat">Tokens (ca.): <span>${tokenEstimate}</span></div>
    `;

    const hasValid = validEntries.length > 0;
    const hasOutput = state.generatedOutput.length > 0;

    elements.generateBtn.disabled = !hasValid || state.loading;
    elements.copyBtn.disabled = !hasOutput || state.loading;
    elements.downloadBtn.disabled = !hasOutput || state.loading;
  }

  function renderFileTable() {
    if (state.entries.length === 0) {
      elements.fileTableBody.innerHTML = '<tr><td colspan="4" class="empty-row" style="color: var(--text-muted);">Noch keine Dateien hinzugefügt.</td></tr>';
      return;
    }

    const rows = state.entries.map((entry) => {
      const statusClass = entry.statusClass || (entry.warnings.length > 0 ? "status-warn" : "status-ok");
      const warningText = entry.warnings.length > 0 ? ` (${entry.warnings.join(" | ")})` : "";
      return [
        "<tr>",
        `<td>${escapeHtml(entry.name)}</td>`,
        `<td>${entry.size}</td>`,
        `<td>${escapeHtml(entry.modifiedISO)}</td>`,
        `<td><span class="status-badge ${statusClass}">${escapeHtml(entry.statusLabel || "OK")}${escapeHtml(warningText)}</span></td>`,
        "</tr>"
      ].join("");
    });

    elements.fileTableBody.innerHTML = rows.join("");
  }

  function setLoading(isLoading) {
    state.loading = isLoading;
    elements.loadingIndicator.classList.toggle("hidden", !isLoading);
    elements.pickFilesBtn.disabled = isLoading;
    elements.resetBtn.disabled = isLoading;
    updateUI();
  }

  function showAlert(type, message) {
    elements.alertBand.classList.remove("hidden", "alert-success", "alert-warn", "alert-error");
    elements.alertBand.classList.add(`alert-${type}`);
    elements.alertBand.textContent = message;
  }

  function clearAlert() {
    elements.alertBand.classList.add("hidden");
    elements.alertBand.classList.remove("alert-success", "alert-warn", "alert-error");
    elements.alertBand.textContent = "";
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
})();
