'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zaneDesktop', Object.freeze({
    getDownloadFolder: () => ipcRenderer.invoke('get-download-folder'),
    selectDownloadFolder: () => ipcRenderer.invoke('select-download-folder'),
    saveDownload: (filename, bytes) => ipcRenderer.invoke('save-download', filename, bytes),
    windowControl: (action) => ipcRenderer.invoke('window-control', action),
    getCredentialStatus: () => ipcRenderer.invoke('get-credential-status'),
    getRobloxCookie: () => ipcRenderer.invoke('get-roblox-cookie'),
    discoverRobloxCreators: () => ipcRenderer.invoke('discover-roblox-creators'),
    saveCredential: (field, value) => ipcRenderer.invoke('save-credential', field, value),
    clearCredential: (field) => ipcRenderer.invoke('clear-credential', field),
    publishAsset: (request) => ipcRenderer.invoke('publish-asset', request),
    publishDownloadedAssets: (request) => ipcRenderer.invoke('publish-downloaded-assets', request),
}));
