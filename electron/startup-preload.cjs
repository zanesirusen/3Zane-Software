'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zaneStartup', Object.freeze({
    onStatus(callback) {
        if (typeof callback !== 'function') {
            throw new TypeError('Startup status callback must be a function.');
        }
        const listener = (_event, status) => callback(status);
        ipcRenderer.on('startup-status', listener);
        return () => ipcRenderer.removeListener('startup-status', listener);
    },
}));
