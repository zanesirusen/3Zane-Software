'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const { createUpdateManager } = require('../electron/update-manager.cjs');

function createHarness({ isPackaged = true, env = {} } = {}) {
    const autoUpdater = new EventEmitter();
    autoUpdater.checkForUpdates = async () => {};
    autoUpdater.quitAndInstall = (...args) => {
        autoUpdater.installArguments = args;
    };
    const calls = { checks: 0, scheduled: null, cancelled: null, prompt: null };
    autoUpdater.checkForUpdates = async () => {
        calls.checks += 1;
    };
    const dialog = {
        showMessageBox: (window, options) => {
            calls.prompt = { window, options };
            return new Promise((resolve) => {
                calls.resolvePrompt = resolve;
            });
        },
    };
    const logger = { warn() {}, error() {} };
    const mainWindow = { id: 'main-window' };
    const updateManager = createUpdateManager({
        app: { isPackaged },
        autoUpdater,
        dialog,
        getMainWindow: () => mainWindow,
        logger,
        env,
        schedule(callback, interval) {
            calls.scheduled = { callback, interval };
            return 'timer';
        },
        cancelSchedule(timer) {
            calls.cancelled = timer;
        },
    });
    return { autoUpdater, calls, updateManager };
}

test('checks installed builds on launch and periodically, then prompts to restart', async () => {
    const { autoUpdater, calls, updateManager } = createHarness();
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(autoUpdater.autoDownload, true);
    assert.equal(autoUpdater.autoInstallOnAppQuit, true);
    assert.equal(calls.checks, 1);
    assert.equal(calls.scheduled.interval, 30 * 60 * 1000);

    calls.scheduled.callback();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.checks, 2);

    autoUpdater.emit('update-downloaded', { version: '0.1.7' });
    assert.equal(calls.prompt.window.id, 'main-window');
    assert.deepEqual(calls.prompt.options.buttons, ['Restart now', 'Later']);
    assert.match(calls.prompt.options.detail, /Version 0\.1\.7 is ready/);
    assert.match(calls.prompt.options.detail, /will stop active processes/);
    calls.resolvePrompt({ response: 0 });
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(autoUpdater.installArguments, [false, true]);

    updateManager.dispose();
    assert.equal(calls.cancelled, 'timer');
    assert.equal(autoUpdater.listenerCount('update-downloaded'), 0);
});

test('choosing Later leaves automatic installation enabled for the next app exit', async () => {
    const { autoUpdater, calls, updateManager } = createHarness();
    await new Promise((resolve) => setImmediate(resolve));
    autoUpdater.emit('update-downloaded', {});
    calls.resolvePrompt({ response: 1 });
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(autoUpdater.autoInstallOnAppQuit, true);
    assert.equal(autoUpdater.installArguments, undefined);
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
