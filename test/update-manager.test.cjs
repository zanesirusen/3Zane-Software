'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');

const { createUpdateManager } = require('../electron/update-manager.cjs');

function createHarness() {
    const app = new EventEmitter();
    app.isPackaged = true;
    const autoUpdater = new EventEmitter();
    autoUpdater.checkForUpdates = async () => {};
    autoUpdater.quitAndInstall = (...args) => {
        autoUpdater.installArgs = args;
    };
    const ipcMain = new EventEmitter();
    const windows = [];
    class MockBrowserWindow extends EventEmitter {
        constructor(options) {
            super();
            this.options = options;
            this.webContents = { id: windows.length + 1, send: (...args) => { this.lastMessage = args; } };
            this.destroyed = false;
            windows.push(this);
        }

        loadFile(file) {
            this.loadedFile = file;
            return Promise.resolve();
        }

        isVisible() { return false; }
        isDestroyed() { return this.destroyed; }
        show() { this.shown = true; }
        close() {
            if (this.destroyed) return;
            this.destroyed = true;
            this.emit('closed');
        }
    }

    const manager = createUpdateManager({
        app,
        autoUpdater,
        BrowserWindow: MockBrowserWindow,
        ipcMain,
        getMainWindow: () => null,
        logger: { warn() {}, error() {} },
        schedule: () => 1,
        cancelSchedule() {},
        directory: 'C:\\app\\electron',
    });

    return { app, autoUpdater, ipcMain, manager, windows };
}

async function waitForWindow(windows) {
    for (let attempt = 0; attempt < 10 && !windows.length; attempt += 1) {
        await new Promise((resolve) => setImmediate(resolve));
    }
    assert.equal(windows.length, 1);
    await new Promise((resolve) => setImmediate(resolve));
    return windows[0];
}

test('shows a packaged update in a custom, localized desktop window', async () => {
    const { autoUpdater, ipcMain, windows } = createHarness();
    autoUpdater.emit('update-downloaded', { version: '1.2.3' });
    const window = await waitForWindow(windows);

    assert.equal(window.options.frame, false);
    assert.equal(window.options.resizable, false);
    assert.equal(window.options.height, 480);
    assert.match(window.loadedFile, /update-notification\.html$/);
    assert.equal(window.lastMessage[0], 'update-notification-version');
    assert.equal(window.lastMessage[1], '1.2.3');
    assert.equal(window.shown, true);

    ipcMain.emit('update-notification-action', { sender: { id: window.webContents.id } }, 'later');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(window.destroyed, true);
    assert.equal(autoUpdater.installArgs, undefined);
});

test('only the update window can request installation', async () => {
    const { autoUpdater, ipcMain, windows } = createHarness();
    autoUpdater.emit('update-downloaded', { version: '1.2.3' });
    const window = await waitForWindow(windows);

    ipcMain.emit('update-notification-action', { sender: { id: 999 } }, 'restart');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(autoUpdater.installArgs, undefined);

    ipcMain.emit('update-notification-action', { sender: { id: window.webContents.id } }, 'restart');
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(autoUpdater.installArgs, [false, true]);
});

test('does not open automatic update UI for portable builds', () => {
    const { autoUpdater, windows, manager } = createHarness();
    manager.dispose();
    assert.equal(autoUpdater.listenerCount('update-downloaded'), 0);

    const portableApp = new EventEmitter();
    portableApp.isPackaged = true;
    const portable = createUpdateManager({
        app: portableApp,
        autoUpdater: new EventEmitter(),
        env: { PORTABLE_EXECUTABLE_DIR: 'C:\\portable' },
    });
    portable.dispose();
    assert.equal(windows.length, 0);
});
