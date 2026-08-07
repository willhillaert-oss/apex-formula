'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gameDoctorBridge', Object.freeze({
  saveReport(filename, report) {
    return ipcRenderer.invoke('game-doctor:save-report', { filename, report });
  },
  saveArtifact(filename, content, mimeType) {
    return ipcRenderer.invoke('game-doctor:save-artifact', { filename, content, mimeType });
  },
  saveUnresolvedBug(filename, issue) {
    return ipcRenderer.invoke('game-doctor:save-unresolved', { filename, issue });
  },
  openUnresolvedFolder() {
    return ipcRenderer.invoke('game-doctor:open-unresolved-folder');
  }
}));
