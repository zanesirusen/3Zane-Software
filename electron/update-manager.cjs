'use strict';

const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const MIN_UPDATE_CHECK_INTERVAL_MS = 60 * 1000;

function createUpdateManager({
    app,
    autoUpdater,
    dialog,
    getMainWindow,
    logger = console,
    env = process.env,
    schedule = setInterval,
    cancelSchedule = clearInterval,
    now = Date.now,
}) {
    if (!app.isPackaged || env.PORTABLE_EXECUTABLE_DIR) {
        return { dispose() {} };
    }

    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = logger;

    let checkingForUpdates = false;
    let updateDialogOpen = false;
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
        const version = typeof info?.version === 'string' ? info.version : null;
        const detail = version
            ? `Version ${version} is ready.`
            : 'A new version is ready.';

        void (async () => {
            try {
                const { response } = await dialog.showMessageBox(getMainWindow() || undefined, {
                    type: 'info',
                    title: '3Zane Asset Downloader update ready',
                    message: 'Restart 3Zane Asset Downloader to install the update.',
                    detail: `${detail} Restarting now will stop active processes. Choose Later to keep using the current version; the update will install automatically the next time you close the app.`,
                    buttons: ['Restart now', 'Later'],
                    defaultId: 0,
                    cancelId: 1,
                    noLink: true,
                });
                if (response === 0) autoUpdater.quitAndInstall(false, true);
            } catch (error) {
                logger.error('[3Zane] Could not show the update notification:', error.message);
            } finally {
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
        },
    };
}

module.exports = { createUpdateManager };
