'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const { createUpdateManager } = require('../electron/update-manager.cjs');

function createHarness({ isPackaged = true, env = {} } = {}) {
    const autoUpdater = new EventEmitter();
    const app = new EventEmitter();
    const ipcMain = new EventEmitter();
    let currentTime = 0;
    autoUpdater.checkForUpdates = async () => {};
    autoUpdater.quitAndInstall = (...args) => {
        autoUpdater.installArguments = args;
    };
    const calls = { checks: 0, scheduled: null, cancelled: null, prompt: null };
    autoUpdater.checkForUpdates = async () => {
        calls.checks += 1;
    };
    const logger = { warn() {}, error() {} };
    const mainWindow = { id: 'main-window', isVisible: () => true };
    class MockBrowserWindow extends EventEmitter {
        constructor(options) {
            super();
            this.options = options;
            this.webContents = { id: 'update-window', send: (...args) => { this.lastMessage = args; } };
            this.destroyed = false;
            calls.prompt = { window: this, options };
        }

        loadFile(file) {
            this.loadedFile = file;
            return Promise.resolve();
        }

        isDestroyed() { return this.destroyed; }
        show() { this.shown = true; }
        close() {
            if (this.destroyed) return;
            this.destroyed = true;
            this.emit('closed');
        }
    }
    const updateManager = createUpdateManager({
        app: Object.assign(app, { isPackaged }),
        autoUpdater,
        BrowserWindow: MockBrowserWindow,
        ipcMain,
        getMainWindow: () => mainWindow,
        logger,
        env,
        directory: 'C:\\app\\electron',
        now: () => currentTime,
        schedule(callback, interval) {
            calls.scheduled = { callback, interval };
            return 'timer';
        },
        cancelSchedule(timer) {
            calls.cancelled = timer;
        },
    });
    return {
        app,
        autoUpdater,
        calls,
        ipcMain,
        mainWindow,
        setCurrentTime(value) {
            currentTime = value;
        },
        updateManager,
    };
}

test('checks on launch, on focus, and periodically, then prompts to restart', async () => {
    const { app, autoUpdater, calls, mainWindow, ipcMain, setCurrentTime, updateManager } = createHarness();
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(autoUpdater.autoDownload, true);
    assert.equal(autoUpdater.autoInstallOnAppQuit, true);
    assert.equal(calls.checks, 1);
    assert.equal(calls.scheduled.interval, 2 * 60 * 1000);

    app.emit('browser-window-focus');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.checks, 1, 'focus checks are throttled for one minute');

    setCurrentTime(60 * 1000);
    app.emit('browser-window-focus');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.checks, 2);

    calls.scheduled.callback();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.checks, 2, 'the periodic check respects the minimum check interval');

    setCurrentTime(2 * 60 * 1000);
    calls.scheduled.callback();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.checks, 3);

    autoUpdater.emit('update-downloaded', { version: '0.1.7' });
    await new Promise((resolve) => setImmediate(resolve));
    const window = calls.prompt.window;
    assert.equal(calls.prompt.options.parent, mainWindow);
    assert.equal(calls.prompt.options.modal, true);
    assert.match(window.loadedFile, /update-notification\.html$/);
    assert.deepEqual(window.lastMessage, ['update-notification-version', '0.1.7']);
    ipcMain.emit('update-notification-action', { sender: { id: window.webContents.id } }, 'restart');
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(autoUpdater.installArguments, [false, true]);

    updateManager.dispose();
    assert.equal(calls.cancelled, 'timer');
    assert.equal(app.listenerCount('browser-window-focus'), 0);
    assert.equal(autoUpdater.listenerCount('update-downloaded'), 0);
});

test('choosing Later leaves automatic installation enabled for the next app exit', async () => {
    const { autoUpdater, calls, ipcMain, updateManager } = createHarness();
    await new Promise((resolve) => setImmediate(resolve));
    autoUpdater.emit('update-downloaded', {});
    await new Promise((resolve) => setImmediate(resolve));
    const window = calls.prompt.window;
    ipcMain.emit('update-notification-action', { sender: { id: window.webContents.id } }, 'later');
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(autoUpdater.autoInstallOnAppQuit, true);
    assert.equal(autoUpdater.installArguments, undefined);
    updateManager.dispose();
});

test('checking for updates on focus never overlaps an active check', async () => {
    const { app, autoUpdater, calls, setCurrentTime, updateManager } = createHarness();
    await new Promise((resolve) => setImmediate(resolve));
    let finishCheck;
    autoUpdater.checkForUpdates = () => new Promise((resolve) => {
        calls.checks += 1;
        finishCheck = resolve;
    });

    setCurrentTime(60 * 1000);
    app.emit('browser-window-focus');
    assert.equal(calls.checks, 2);
    app.emit('browser-window-focus');
    assert.equal(calls.checks, 2);

    finishCheck();
    await new Promise((resolve) => setImmediate(resolve));
    updateManager.dispose();
});

test('does not start automatic updates for unpackaged or portable builds', async () => {
    for (const options of [{ isPackaged: false }, { env: { PORTABLE_EXECUTABLE_DIR: 'C:\\Apps' } }]) {
        const { autoUpdater, calls, updateManager } = createHarness(options);
        await new Promise((resolve) => setImmediate(resolve));
        assert.equal(calls.checks, 0);
        assert.equal(calls.scheduled, null);
        assert.equal(autoUpdater.listenerCount('update-downloaded'), 0);
        updateManager.dispose();
    }
});
