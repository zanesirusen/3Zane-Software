'use strict';

const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, safeStorage, session } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('node:path');
const { open } = require('node:fs/promises');
const { createCredentialStorage } = require('./credential-storage.cjs');
const {
    getDownloadedAssets,
    recordDownloadedAsset,
    saveFileWithoutOverwrite,
    validateFilename,
} = require('./file-storage.cjs');
const {
    MAX_ASSET_BYTES,
    discoverCreators,
    publishAssetBatch,
} = require('./open-cloud-assets.cjs');
const {
    clearPublishedAssets,
    listPublishedAssets,
    recordPublishedAssets,
    removePublishedAssets,
    suggestPublishedOrganization,
    updatePublishedAsset,
} = require('./published-asset-library.cjs');
const { createUpdateManager } = require('./update-manager.cjs');
const { createDownloadAuthorization } = require('./download-authorization.cjs');

const APP_URL = 'https://3zane.vercel.app/app.html';
const APP_ORIGIN = new URL(APP_URL).origin;
const MIN_SPLASH_DURATION_MS = 4500;
let mainWindow;
let splashWindow;
let windowDrag = null;
let dashboardReady;
let downloadFolderPath = null;
let startupTime;
let updateManager;
let credentialStorage;
const downloadAuthorization = createDownloadAuthorization();
let splashStatus = { step: 0, message: 'Menyiapkan aplikasi…' };

function getCredentialStorage() {
    if (!credentialStorage) {
        credentialStorage = createCredentialStorage({
            filePath: path.join(app.getPath('userData'), 'credentials.enc.json'),
            safeStorage,
        });
    }
    return credentialStorage;
}

function getPublishedAssetLibraryPath() {
    return path.join(app.getPath('userData'), 'published-assets.json');
}

function isTrustedSender(event) {
    if (!mainWindow || event.sender.id !== mainWindow.webContents.id || !event.senderFrame) return false;
    try {
        const senderUrl = new URL(event.senderFrame.url);
        return senderUrl.origin === APP_ORIGIN && senderUrl.pathname === '/app.html';
    } catch {
        return false;
    }
}

function requireTrustedSender(event) {
    if (!isTrustedSender(event)) {
        throw new Error('This operation is only available to the 3Zane desktop app.');
    }
}

function updateSplash(step, message) {
    splashStatus = { step, message };
    if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.webContents.send('startup-status', { step, message });
    }
}

function checkForAppUpdates() {
    updateManager = createUpdateManager({
        app,
        autoUpdater,
        BrowserWindow,
        ipcMain,
        dialog,
        getMainWindow: () => mainWindow,
        logger: console,
        directory: __dirname,
    });
}

ipcMain.handle('select-download-folder', async (event) => {
    requireTrustedSender(event);
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory', 'createDirectory'],
        title: 'Choose where to save Roblox assets',
    });
    if (result.canceled) return null;
    downloadFolderPath = result.filePaths[0];
    return { path: downloadFolderPath };
});

ipcMain.handle('get-download-folder', (event) => {
    requireTrustedSender(event);
    return { path: downloadFolderPath };
});

ipcMain.handle('save-download', async (event, filename, bytes, assetId) => {
    requireTrustedSender(event);
    if (!downloadFolderPath) {
        throw new Error('Choose a download folder before saving a file.');
    }
    const savedFile = await saveFileWithoutOverwrite(downloadFolderPath, filename, bytes);
    await recordDownloadedAsset(
        path.join(app.getPath('userData'), 'downloaded-assets.json'),
        downloadFolderPath,
        assetId,
        savedFile.filename,
    );
    return savedFile;
});

ipcMain.handle('get-downloaded-assets', (event, assetIds) => {
    requireTrustedSender(event);
    if (!downloadFolderPath) throw new Error('The downloaded asset folder is unavailable.');
    return getDownloadedAssets(
        path.join(app.getPath('userData'), 'downloaded-assets.json'),
        downloadFolderPath,
        assetIds,
    );
});

ipcMain.handle('window-control', (event, action) => {
    requireTrustedSender(event);
    if (!mainWindow || mainWindow.isDestroyed()) throw new Error('The application window is unavailable.');
    if (action === 'minimize') {
        mainWindow.minimize();
        return false;
    }
    if (action === 'toggle-maximize') {
        if (mainWindow.isMaximized()) mainWindow.unmaximize();
        else mainWindow.maximize();
        return mainWindow.isMaximized();
    }
    if (action === 'close') {
        mainWindow.close();
        return false;
    }
    throw new Error('Unknown window control action.');
});

ipcMain.on('window-drag-start', (event, screenX, screenY) => {
    if (!isTrustedSender(event)) {
        console.warn('[3Zane] Ignored window drag request from an untrusted sender.');
        return;
    }
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMaximized()) return;
    if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) return;
    const [windowX, windowY] = mainWindow.getPosition();
    windowDrag = { senderId: event.sender.id, screenX, screenY, windowX, windowY };
});

ipcMain.on('window-drag-move', (event, screenX, screenY) => {
    if (!isTrustedSender(event)) {
        console.warn('[3Zane] Ignored window drag request from an untrusted sender.');
        return;
    }
    if (!windowDrag || windowDrag.senderId !== event.sender.id) return;
    if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) return;
    mainWindow.setPosition(
        Math.round(windowDrag.windowX + screenX - windowDrag.screenX),
        Math.round(windowDrag.windowY + screenY - windowDrag.screenY),
    );
});

ipcMain.on('window-drag-end', (event) => {
    if (!isTrustedSender(event)) {
        console.warn('[3Zane] Ignored window drag request from an untrusted sender.');
        return;
    }
    if (windowDrag?.senderId === event.sender.id) windowDrag = null;
});

ipcMain.handle('get-credential-status', (event) => {
    requireTrustedSender(event);
    return getCredentialStorage().getStatus();
});

ipcMain.on('authorize-download-cookie', (event) => {
    if (isTrustedSender(event)) downloadAuthorization.authorize(event.sender.id);
});

ipcMain.handle('get-roblox-cookie-for-download', (event) => {
    requireTrustedSender(event);
    if (!downloadAuthorization.consume(event.sender.id)) {
        throw new Error('Submit the download form before accessing the saved Roblox cookie.');
    }
    return getCredentialStorage().getCredential('cookie');
});

ipcMain.handle('discover-roblox-creators', async (event) => {
    requireTrustedSender(event);
    const cookie = await getCredentialStorage().getCredential('cookie');
    return discoverCreators({ cookie });
});

ipcMain.handle('save-credential', (event, field, value) => {
    requireTrustedSender(event);
    return getCredentialStorage().saveCredential(field, value);
});

ipcMain.handle('clear-credential', (event, field) => {
    requireTrustedSender(event);
    return getCredentialStorage().saveCredential(field, '');
});

ipcMain.handle('publish-downloaded-assets', async (event, request) => {
    requireTrustedSender(event);
    if (!request || !Array.isArray(request.assets)
        || request.assets.length < 1 || request.assets.length > 1000) {
        throw new Error('Choose at least one downloaded asset to publish.');
    }
    if (!['user', 'group'].includes(request.creatorType)
        || typeof request.creatorId !== 'string' || !/^[1-9]\d{0,19}$/.test(request.creatorId)) {
        throw new Error('Choose a valid Roblox user or group before publishing.');
    }
    if (!downloadFolderPath) throw new Error('The downloaded asset folder is unavailable.');
    const apiKey = await getCredentialStorage().getCredential('apiKey');
    if (!apiKey) throw new Error('Save an Open Cloud API key in Accounts first.');

    const results = await publishAssetBatch({
        apiKey,
        creatorType: request.creatorType,
        creatorId: request.creatorId,
        assets: request.assets,
        onResult: (result) => {
            try {
                if (!event.sender.isDestroyed()) event.sender.send('publish-asset-progress', result);
            } catch (error) {
                console.error('Could not report live asset publishing progress:', error);
            }
        },
        readAsset: async (filename) => {
            const safeFilename = validateFilename(filename);
            const fileHandle = await open(path.join(downloadFolderPath, safeFilename), 'r');
            try {
                const fileStats = await fileHandle.stat();
                if (!fileStats.isFile() || fileStats.size < 1 || fileStats.size > MAX_ASSET_BYTES) {
                    throw new Error('The downloaded asset must be a non-empty file no larger than 20 MB.');
                }
                const bytes = await fileHandle.readFile();
                return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            } finally {
                await fileHandle.close();
            }
        },
    });
    const published = results.filter((result) => !result.error && !result.skipped && !result.pending && result.assetId);
    if (published.length) {
        try {
            const requestedAssetsById = new Map(request.assets
                .filter((asset) => asset && typeof asset.originalAssetId === 'string')
                .map((asset) => [asset.originalAssetId, asset]));
            await recordPublishedAssets(getPublishedAssetLibraryPath(), published.map((result) => ({
                ...suggestPublishedOrganization(result.assetType, result.publishedName, result.playbackSpeed),
                assetId: result.assetId,
                name: result.publishedName,
                assetType: result.assetType,
                creatorType: request.creatorType,
                creatorId: request.creatorId,
                creatorName: typeof request.creatorName === 'string' ? request.creatorName : '',
                originalAssetId: result.originalAssetId,
                originalName: result.originalName,
                playbackSpeed: result.playbackSpeed,
                collectionName: requestedAssetsById.get(result.originalAssetId)?.collectionName || '',
                collectionImageId: requestedAssetsById.get(result.originalAssetId)?.collectionImageId || '',
                collectionTrackImageId: requestedAssetsById.get(result.originalAssetId)?.collectionTrackImageId || '',
                collectionTrackName: requestedAssetsById.get(result.originalAssetId)?.collectionTrackName
                    || result.publishedName,
                collectionTrackKey: requestedAssetsById.get(result.originalAssetId)?.collectionTrackKey || '',
                collectionPartIndex: requestedAssetsById.get(result.originalAssetId)?.collectionPartIndex,
                collectionPartCount: requestedAssetsById.get(result.originalAssetId)?.collectionPartCount,
                createdAt: new Date().toISOString(),
                operationId: result.operationId,
                moderationState: result.moderationState || '',
            })));
        } catch (error) {
            for (const result of published) {
                result.libraryError = error instanceof Error
                    ? `Published successfully but could not save to the local library: ${error.message}`
                    : 'Published successfully but could not save to the local library.';
            }
        }
    }
    return results;
});

ipcMain.handle('get-published-assets', (event) => {
    requireTrustedSender(event);
    return listPublishedAssets(getPublishedAssetLibraryPath());
});

ipcMain.handle('clear-published-assets', (event) => {
    requireTrustedSender(event);
    return clearPublishedAssets(getPublishedAssetLibraryPath());
});

ipcMain.handle('update-published-asset', (event, assetId, updates) => {
    requireTrustedSender(event);
    return updatePublishedAsset(getPublishedAssetLibraryPath(), assetId, updates);
});

ipcMain.handle('remove-published-assets', (event, assetIds) => {
    requireTrustedSender(event);
    return removePublishedAssets(getPublishedAssetLibraryPath(), assetIds);
});

function createWindow() {
    downloadFolderPath ||= app.getPath('downloads');
    mainWindow = new BrowserWindow({
        width: 1100,
        height: 760,
        minWidth: 840,
        minHeight: 620,
        show: false,
        title: '3Zane Asset Downloader',
        icon: path.join(__dirname, '3Zane.ico'),
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            backgroundThrottling: false,
        },
    });
    dashboardReady = new Promise((resolve, reject) => {
        mainWindow.once('ready-to-show', resolve);
        mainWindow.once('closed', () => reject(new Error('Window closed before it was ready.')));
    });
    mainWindow.removeMenu();
    mainWindow.once('closed', () => {
        mainWindow = null;
        windowDrag = null;
        downloadFolderPath = null;
        if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
        splashWindow = null;
    });

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, url) => {
        try {
            const destination = new URL(url);
            if (destination.origin !== APP_ORIGIN || destination.pathname !== '/app.html') {
                event.preventDefault();
            }
        } catch {
            event.preventDefault();
        }
    });
    mainWindow.webContents.once('dom-ready', () => {
        updateSplash(2, 'Memuat tampilan dan fitur downloader…');
    });
}

async function openDashboard() {
    const LOAD_TIMEOUT_MS = 30_000;
    while (mainWindow && !mainWindow.isDestroyed()) {
        try {
            updateSplash(1, 'Menghubungkan ke website resmi 3Zane…');
            const loadWithTimeout = Promise.race([
                mainWindow.loadURL(APP_URL),
                new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Koneksi ke website 3Zane melebihi batas waktu (30 detik).')), LOAD_TIMEOUT_MS),
                ),
            ]);
            await loadWithTimeout;
            const readyWithTimeout = Promise.race([
                dashboardReady,
                new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Dashboard tidak merespons dalam batas waktu yang ditentukan.')), LOAD_TIMEOUT_MS),
                ),
            ]);
            await readyWithTimeout;
            updateSplash(3, 'Dashboard siap. Membuka aplikasi…');
            await new Promise((resolve) => {
                const remaining = Math.max(0, MIN_SPLASH_DURATION_MS - (Date.now() - startupTime));
                setTimeout(resolve, remaining);
            });
            if (!mainWindow || mainWindow.isDestroyed()) return;
            mainWindow.show();
            await mainWindow.webContents.executeJavaScript(
                'new Promise((resolve) => requestAnimationFrame(() => { document.body.classList.add("startup-complete"); resolve(); }))',
            );
            if (splashWindow && !splashWindow.isDestroyed()) splashWindow.destroy();
            splashWindow = null;
            return;
        } catch (error) {
            if (!mainWindow || mainWindow.isDestroyed()) return;
            console.error('[3Zane] Website startup failed:', error);
            const { response } = await dialog.showMessageBox(splashWindow || undefined, {
                type: 'error',
                title: '3Zane Asset Downloader',
                message: 'Website 3Zane gagal dibuka.',
                detail: `Periksa koneksi internet, lalu coba lagi.\n\n${error.message}`,
                buttons: ['Coba Lagi', 'Keluar'],
                defaultId: 0,
                cancelId: 1,
            });
            if (response !== 0) {
                app.quit();
                return;
            }
        }
    }
}

async function createSplashWindow() {
    splashWindow = new BrowserWindow({
        width: 500,
        height: 560,
        resizable: false,
        maximizable: false,
        minimizable: false,
        show: false,
        frame: false,
        center: true,
        skipTaskbar: true,
        transparent: true,
        hasShadow: false,
        backgroundColor: '#00000000',
        icon: path.join(__dirname, '3Zane.ico'),
        webPreferences: {
            preload: path.join(__dirname, 'startup-preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });
    await splashWindow.loadFile(path.join(__dirname, 'startup.html'));
    splashWindow.webContents.send('startup-status', splashStatus);
    splashWindow.show();
}

app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    nativeTheme.themeSource = 'dark';
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
        callback(permission === 'clipboard-sanitized-write');
    });
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) =>
        permission === 'clipboard-sanitized-write'
    );
    app.setAppUserModelId('com.zane.assetdownloader');
    downloadFolderPath ||= app.getPath('downloads');
    checkForAppUpdates();
    startupTime = Date.now();
    createWindow();
    return Promise.all([createSplashWindow(), openDashboard()]);
}).then(() => {
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length !== 0) return;
        startupTime = Date.now();
        createWindow();
        Promise.all([createSplashWindow(), openDashboard()]).catch((error) => {
            console.error('[3Zane] Could not restart the application window:', error);
            dialog.showErrorBox('3Zane Asset Downloader', `Aplikasi gagal dijalankan.\n\n${error.message}`);
            app.quit();
        });
    });
}).catch((error) => {
    console.error('[3Zane] Could not start the application:', error);
    dialog.showErrorBox('3Zane Asset Downloader', `Aplikasi gagal dijalankan.\n\n${error.message}`);
    app.quit();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
    updateManager?.dispose();
});
