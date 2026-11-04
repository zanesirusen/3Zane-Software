'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zaneUpdateNotice', Object.freeze({
    choose(action) {
        if (action !== 'restart' && action !== 'later') {
            throw new TypeError('Unknown update notification action.');
        }
        ipcRenderer.send('update-notification-action', action);
    },
    onVersion(callback) {
        if (typeof callback !== 'function') throw new TypeError('A version callback is required.');
        const listener = (_event, version) => callback(version);
        ipcRenderer.on('update-notification-version', listener);
        return () => ipcRenderer.removeListener('update-notification-version', listener);
    },
}));
