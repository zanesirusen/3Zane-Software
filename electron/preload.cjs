'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zaneDesktop', Object.freeze({
    getDownloadFolder: () => ipcRenderer.invoke('get-download-folder'),
    selectDownloadFolder: () => ipcRenderer.invoke('select-download-folder'),
    saveDownload: (filename, bytes) => ipcRenderer.invoke('save-download', filename, bytes),
}));
