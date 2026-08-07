"use strict";

const { contextBridge, ipcRenderer } = require("electron");

const desktopApi = {
  getInfo: () => ipcRenderer.invoke("apex:app-info"),
  readGameAsset: (assetId) => ipcRenderer.invoke("apex:read-game-asset", assetId),
  preloadTrackAssets: (trackId) => ipcRenderer.invoke("apex:preload-track-assets", trackId),
  checkForUpdate: () => ipcRenderer.invoke("apex:check-update"),
  downloadUpdate: () => ipcRenderer.invoke("apex:download-update"),
  installUpdate: () => ipcRenderer.invoke("apex:install-update"),
  onUpdateStatus: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("apex:update-status", listener);
    return () => ipcRenderer.removeListener("apex:update-status", listener);
  },
};
contextBridge.exposeInMainWorld("apexDesktop", desktopApi);

// Pont minimal et contrôlé pour les rapports locaux de Charlie Game Doctor.
// Aucune API Node n’est exposée au moteur du jeu.
contextBridge.exposeInMainWorld("gameDoctorBridge", Object.freeze({
  saveReport: (filename, report) => ipcRenderer.invoke("game-doctor:save-report", { filename, report }),
  saveArtifact: (filename, content, mimeType) => ipcRenderer.invoke("game-doctor:save-artifact", {
    filename,
    content,
    mimeType,
  }),
  saveUnresolvedBug: (filename, issue) => ipcRenderer.invoke("game-doctor:save-unresolved", { filename, issue }),
  openUnresolvedFolder: () => ipcRenderer.invoke("game-doctor:open-unresolved-folder"),
}));

function injectUpdaterInterface() {
  if (document.getElementById("apex-desktop-update-button")) return;

  const style = document.createElement("style");
  style.textContent = `
    #apex-desktop-update-button{position:fixed;z-index:2147483646;right:18px;top:18px;
      border:1px solid #25d9ff80;background:#06111be8;color:#dff9ff;padding:9px 12px;
      font:900 9px/1 Inter,Arial,sans-serif;letter-spacing:.09em;cursor:pointer;
      box-shadow:0 10px 28px #0009;backdrop-filter:blur(12px)}
    #apex-desktop-update-button:hover,#apex-desktop-update-button:focus-visible{border-color:#25d9ff;color:#25d9ff}
    #apex-desktop-update-button[data-state="available"],
    #apex-desktop-update-button[data-state="downloaded"]{border-color:#37ed9a;color:#9effc9;
      box-shadow:0 0 24px #37ed9a35,0 10px 28px #0009}
    #apex-desktop-update-button[data-state="error"]{border-color:#ff596b;color:#ff9aa5}
    #apex-desktop-update-panel{position:fixed;z-index:2147483647;right:18px;top:58px;width:310px;
      display:none;padding:16px;border:1px solid #25d9ff80;background:#050a10f4;color:#e7f2f7;
      box-shadow:0 20px 50px #000c;backdrop-filter:blur(18px);font-family:Inter,Arial,sans-serif}
    #apex-desktop-update-panel.visible{display:block}
    #apex-desktop-update-panel h2{margin:0 0 5px;font-size:15px;letter-spacing:.08em}
    #apex-desktop-update-panel .version{color:#25d9ff;font-size:9px;font-weight:900;letter-spacing:.11em}
    #apex-desktop-update-status{margin:13px 0;color:#c4d4dc;font-size:11px;line-height:1.45}
    #apex-desktop-update-progress{height:4px;margin:10px 0 14px;background:#1b2934;overflow:hidden}
    #apex-desktop-update-progress i{display:block;width:0;height:100%;background:#25d9ff;transition:width .2s}
    #apex-desktop-update-panel .actions{display:grid;gap:7px}
    #apex-desktop-update-panel button{min-height:38px;border:1px solid #607381;background:#14212b;
      color:#eef7fa;font:900 9px/1 Inter,Arial,sans-serif;letter-spacing:.08em;cursor:pointer}
    #apex-desktop-update-panel button.primary{border-color:#25d9ff;background:#25d9ff;color:#061017}
    #apex-desktop-update-panel button[hidden]{display:none}
    #apex-desktop-update-panel button:disabled{opacity:.45;cursor:wait}
    @media(max-width:600px){
      #apex-desktop-update-button{right:8px;top:8px;padding:8px}
      #apex-desktop-update-panel{right:8px;top:48px;width:min(310px,calc(100vw - 16px))}
    }
  `;
  document.head.append(style);

  const openButton = document.createElement("button");
  openButton.id = "apex-desktop-update-button";
  openButton.type = "button";
  openButton.textContent = "APPLICATION";
  openButton.setAttribute("aria-controls", "apex-desktop-update-panel");
  openButton.setAttribute("aria-expanded", "false");

  const panel = document.createElement("aside");
  panel.id = "apex-desktop-update-panel";
  panel.setAttribute("aria-label", "Mises à jour de l’application");
  panel.innerHTML = `
    <h2>APEX FORMULA</h2>
    <div class="version" id="apex-desktop-version">VERSION…</div>
    <p id="apex-desktop-update-status" role="status" aria-live="polite">Initialisation…</p>
    <div id="apex-desktop-update-progress" aria-hidden="true"><i></i></div>
    <div class="actions">
      <button id="apex-desktop-check" type="button">VÉRIFIER LES MISES À JOUR</button>
      <button id="apex-desktop-download" class="primary" type="button" hidden>TÉLÉCHARGER LA VERSION</button>
      <button id="apex-desktop-install" class="primary" type="button" hidden>REDÉMARRER ET INSTALLER</button>
      <button id="apex-desktop-close" type="button">FERMER</button>
    </div>
  `;

  document.body.append(openButton, panel);

  const status = panel.querySelector("#apex-desktop-update-status");
  const progressBar = panel.querySelector("#apex-desktop-update-progress i");
  const checkButton = panel.querySelector("#apex-desktop-check");
  const downloadButton = panel.querySelector("#apex-desktop-download");
  const installButton = panel.querySelector("#apex-desktop-install");
  let applicationLabel = "APPLICATION";

  function formatApplicationLabel(version) {
    const value = String(version || "").trim();
    const match = /^0\.(\d+)/.exec(value);
    return match ? `APPLICATION V${match[1]}` : value ? `APPLICATION ${value}` : "APPLICATION";
  }

  function setOpen(open) {
    panel.classList.toggle("visible", open);
    openButton.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function render(payload = {}) {
    status.textContent = payload.message || "Mises à jour prêtes.";
    progressBar.style.width = `${Math.max(0, Math.min(100, Number(payload.progress) || 0))}%`;
    openButton.dataset.state = payload.state || "idle";
    openButton.textContent = payload.state === "downloaded"
      ? "MISE À JOUR PRÊTE"
      : payload.state === "available"
        ? "MISE À JOUR"
        : applicationLabel;
    downloadButton.hidden = payload.state !== "available";
    installButton.hidden = payload.state !== "downloaded";
    checkButton.disabled = ["checking", "downloading"].includes(payload.state);
    downloadButton.disabled = payload.state === "downloading";
    if (["available", "downloaded", "error"].includes(payload.state)) setOpen(true);
  }

  openButton.addEventListener("click", () => setOpen(!panel.classList.contains("visible")));
  panel.querySelector("#apex-desktop-close").addEventListener("click", () => setOpen(false));
  async function runAction(action, pendingMessage) {
    status.textContent = pendingMessage;
    checkButton.disabled = true;
    downloadButton.disabled = true;
    try {
      await action();
    } catch (error) {
      render({
        state: "error",
        message: "Action impossible pour le moment. Le jeu reste utilisable hors ligne.",
        error: String(error?.message || error),
      });
    } finally {
      if (openButton.dataset.state !== "downloading") checkButton.disabled = false;
    }
  }
  checkButton.addEventListener("click", () =>
    runAction(desktopApi.checkForUpdate, "Recherche de la dernière version…"));
  downloadButton.addEventListener("click", () =>
    runAction(desktopApi.downloadUpdate, "Préparation du téléchargement…"));
  installButton.addEventListener("click", () =>
    runAction(desktopApi.installUpdate, "Redémarrage et installation…"));
  window.addEventListener("keydown", (event) => {
    if (event.code === "F8") {
      event.preventDefault();
      setOpen(!panel.classList.contains("visible"));
    } else if (event.code === "Escape" && panel.classList.contains("visible")) {
      event.preventDefault();
      setOpen(false);
    }
  });

  desktopApi.onUpdateStatus(render);
  desktopApi.getInfo().then((info) => {
    document.documentElement.classList.add("apex-desktop-application");
    document.documentElement.dataset.apexApplicationVersion = info.appVersion;
    applicationLabel = formatApplicationLabel(info.appVersion);
    panel.querySelector("#apex-desktop-version").textContent = `APPLICATION ${info.appVersion}`;
    render(info.updateState);
  }).catch(() => {
    status.textContent = "Le module de mise à jour n’est pas disponible.";
  });
}

window.addEventListener("DOMContentLoaded", injectUpdaterInterface, { once: true });
