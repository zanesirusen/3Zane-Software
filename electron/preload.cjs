'use strict';

const { contextBridge, ipcRenderer } = require('electron');

document.addEventListener('submit', (event) => {
    if (event.isTrusted && event.target?.id === 'download-form') {
        ipcRenderer.send('authorize-download-cookie');
    }
}, true);

contextBridge.exposeInMainWorld('zaneDesktop', Object.freeze({
    getDownloadFolder: () => ipcRenderer.invoke('get-download-folder'),
    selectDownloadFolder: () => ipcRenderer.invoke('select-download-folder'),
    saveDownload: (filename, bytes, assetId) => ipcRenderer.invoke('save-download', filename, bytes, assetId),
    getDownloadedAssets: (assetIds) => ipcRenderer.invoke('get-downloaded-assets', assetIds),
    windowControl: (action) => ipcRenderer.invoke('window-control', action),
    beginWindowDrag: (screenX, screenY) => ipcRenderer.send('window-drag-start', screenX, screenY),
    moveWindowDrag: (screenX, screenY) => ipcRenderer.send('window-drag-move', screenX, screenY),
    endWindowDrag: () => ipcRenderer.send('window-drag-end'),
    getCredentialStatus: () => ipcRenderer.invoke('get-credential-status'),
    getRobloxCookieForDownload: () => ipcRenderer.invoke('get-roblox-cookie-for-download'),
    discoverRobloxCreators: () => ipcRenderer.invoke('discover-roblox-creators'),
    saveCredential: (field, value) => ipcRenderer.invoke('save-credential', field, value),
    clearCredential: (field) => ipcRenderer.invoke('clear-credential', field),
    publishDownloadedAssets: (request) => ipcRenderer.invoke('publish-downloaded-assets', request),
    onPublishAssetProgress: (callback) => {
        if (typeof callback !== 'function') throw new Error('A publish progress callback is required.');
        const listener = (_event, result) => callback(result);
        ipcRenderer.on('publish-asset-progress', listener);
        return () => ipcRenderer.removeListener('publish-asset-progress', listener);
    },
    clearPublishedAssets: () => ipcRenderer.invoke('clear-published-assets'),
    getPublishedAssets: () => ipcRenderer.invoke('get-published-assets'),
    updatePublishedAsset: (assetId, updates) => ipcRenderer.invoke('update-published-asset', assetId, updates),
    removePublishedAssets: (assetIds) => ipcRenderer.invoke('remove-published-assets', assetIds),
}));
