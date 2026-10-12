'use strict';

const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme } = require('electron');
const path = require('node:path');
const { saveFileWithoutOverwrite } = require('./file-storage.cjs');

const APP_URL = 'https://3zane.vercel.app/';
const APP_ORIGIN = new URL(APP_URL).origin;
const MIN_SPLASH_DURATION_MS = 3000;
let mainWindow;
let splashWindow;
let downloadFolderPath;
let startupTime;

function isTrustedSender(event) {
    if (!mainWindow || event.sender.id !== mainWindow.webContents.id || !event.senderFrame) return false;
    try {
        return new URL(event.senderFrame.url).origin === APP_ORIGIN;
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
    if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.webContents.send('startup-status', { step, message });
    }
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

ipcMain.handle('save-download', async (event, filename, bytes) => {
    requireTrustedSender(event);
    if (!downloadFolderPath) {
        throw new Error('Choose a download folder before saving a file.');
    }
    return saveFileWithoutOverwrite(downloadFolderPath, filename, bytes);
});

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1100,
        height: 760,
        minWidth: 840,
        minHeight: 620,
        title: '3Zane Asset Downloader',
        icon: path.join(__dirname, '3Zane.ico'),
        titleBarStyle: 'hidden',
        titleBarOverlay: {
            color: '#07090e',
            symbolColor: '#f4f7fc',
            height: 36,
        },
        backgroundColor: '#08090b',
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });
    mainWindow.removeMenu();
    mainWindow.once('closed', () => {
        mainWindow = null;
        downloadFolderPath = null;
        if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
        splashWindow = null;
    });

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, url) => {
        try {
            if (new URL(url).origin !== APP_ORIGIN) event.preventDefault();
        } catch {
            event.preventDefault();
        }
    });
    mainWindow.webContents.once('dom-ready', () => {
        updateSplash(2, 'Memuat tampilan dan fitur downloader…');
    });
}

async function openDashboard() {
    while (mainWindow && !mainWindow.isDestroyed()) {
        try {
            updateSplash(1, 'Menghubungkan ke website resmi 3Zane…');
            await mainWindow.loadURL(APP_URL);
            updateSplash(3, 'Dashboard siap. Membuka aplikasi…');
            await new Promise((resolve) => {
                const remaining = Math.max(0, MIN_SPLASH_DURATION_MS - (Date.now() - startupTime));
                setTimeout(resolve, remaining);
            });
            if (!mainWindow || mainWindow.isDestroyed()) return;
            mainWindow.show();
            if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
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
        backgroundColor: '#07090e',
        icon: path.join(__dirname, '3Zane.ico'),
        webPreferences: {
            preload: path.join(__dirname, 'startup-preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });
    await splashWindow.loadFile(path.join(__dirname, 'startup.html'));
    splashWindow.show();
    updateSplash(0, 'Menyiapkan aplikasi…');
}

app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    nativeTheme.themeSource = 'dark';
    app.setAppUserModelId('com.zane.assetdownloader');
    startupTime = Date.now();
    createWindow();
    return createSplashWindow().then(() => openDashboard());
}).catch((error) => {
    console.error('[3Zane] Could not start the application:', error);
    dialog.showErrorBox('3Zane Asset Downloader', `Aplikasi gagal dijalankan.\n\n${error.message}`);
    app.quit();
}).then(() => {
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length !== 0) return;
        startupTime = Date.now();
        createWindow();
        createSplashWindow().then(openDashboard).catch((error) => {
            console.error('[3Zane] Could not restart the application window:', error);
            dialog.showErrorBox('3Zane Asset Downloader', `Aplikasi gagal dijalankan.\n\n${error.message}`);
            app.quit();
        });
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
