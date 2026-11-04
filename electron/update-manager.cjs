'use strict';

const path = require('node:path');

const UPDATE_CHECK_INTERVAL_MS = 2 * 60 * 1000;
const MIN_UPDATE_CHECK_INTERVAL_MS = 60 * 1000;

function createUpdateManager({
    app,
    autoUpdater,
    BrowserWindow,
    ipcMain,
    getMainWindow,
    logger = console,
    env = process.env,
    schedule = setInterval,
    cancelSchedule = clearInterval,
    now = Date.now,
    directory = __dirname,
}) {
    if (!app.isPackaged || env.PORTABLE_EXECUTABLE_DIR) {
        return { dispose() {} };
    }

    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = logger;

    let checkingForUpdates = false;
    let updateDialogOpen = false;
    let updateWindow = null;
    let disposed = false;
    let lastCheckAt = Number.NEGATIVE_INFINITY;

    const checkForUpdates = async () => {
        if (checkingForUpdates || disposed || now() - lastCheckAt < MIN_UPDATE_CHECK_INTERVAL_MS) return;
        checkingForUpdates = true;
        lastCheckAt = now();
        try {
            await autoUpdater.checkForUpdates();
        } catch (error) {
            logger.warn('[3Zane] Automatic update check failed:', error.message);
        } finally {
            checkingForUpdates = false;
        }
    };

    const handleUpdateDownloaded = (info) => {
        if (updateDialogOpen || disposed) return;
        updateDialogOpen = true;
        const version = typeof info?.version === 'string' ? info.version : '';
        const parent = getMainWindow();
        const visibleParent = parent && typeof parent.isVisible === 'function' && parent.isVisible()
            ? parent
            : null;
        const notification = new BrowserWindow({
            width: 468,
            height: 480,
            minWidth: 468,
            minHeight: 480,
            maxWidth: 468,
            maxHeight: 480,
            resizable: false,
            maximizable: false,
            minimizable: false,
            show: false,
            frame: false,
            modal: Boolean(visibleParent),
            parent: visibleParent || undefined,
            center: true,
            backgroundColor: '#080e18',
            title: 'Pembaruan 3Zane siap dipasang',
            webPreferences: {
                preload: path.join(directory, 'update-notification-preload.cjs'),
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
            },
        });
        updateWindow = notification;

        let settled = false;
        let resolveChoice;
        const choice = new Promise((resolve) => {
            resolveChoice = resolve;
        });
        const finish = (action) => {
            if (settled) return;
            settled = true;
            resolveChoice(action);
        };
        const handleAction = (event, action) => {
            if (event.sender.id !== notification.webContents.id) return;
            if (action !== 'restart' && action !== 'later') return;
            finish(action);
        };
        ipcMain.on('update-notification-action', handleAction);
        notification.once('closed', () => finish('later'));

        void (async () => {
            try {
                await notification.loadFile(path.join(directory, 'update-notification.html'));
                if (notification.isDestroyed()) return;
                notification.webContents.send('update-notification-version', version);
                notification.show();
                const action = await choice;
                if (!notification.isDestroyed()) notification.close();
                if (action === 'restart') autoUpdater.quitAndInstall(false, true);
            } catch (error) {
                logger.error('[3Zane] Could not show the update notification:', error.message);
                finish('later');
                if (!notification.isDestroyed()) notification.close();
            } finally {
                ipcMain.removeListener('update-notification-action', handleAction);
                if (updateWindow === notification) updateWindow = null;
                updateDialogOpen = false;
            }
        })();
    };

    autoUpdater.on('update-downloaded', handleUpdateDownloaded);
    app.on('browser-window-focus', checkForUpdates);
    const updateCheckTimer = schedule(() => void checkForUpdates(), UPDATE_CHECK_INTERVAL_MS);
    void checkForUpdates();

    return {
        dispose() {
            if (disposed) return;
            disposed = true;
            cancelSchedule(updateCheckTimer);
            app.removeListener('browser-window-focus', checkForUpdates);
            autoUpdater.removeListener('update-downloaded', handleUpdateDownloaded);
            if (updateWindow && !updateWindow.isDestroyed()) updateWindow.close();
        },
    };
}

module.exports = { createUpdateManager };
