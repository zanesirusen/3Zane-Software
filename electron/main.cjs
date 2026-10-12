'use strict';

const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme } = require('electron');
const path = require('node:path');
const { saveFileWithoutOverwrite } = require('./file-storage.cjs');

const APP_URL = 'https://3zane.vercel.app/';
const APP_ORIGIN = new URL(APP_URL).origin;
let mainWindow;
let downloadFolderPath;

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
        backgroundColor: '#08090b',
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });
    mainWindow.removeMenu();

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, url) => {
        try {
            if (new URL(url).origin !== APP_ORIGIN) event.preventDefault();
        } catch {
            event.preventDefault();
        }
    });
    mainWindow.on('closed', () => {
        mainWindow = null;
        downloadFolderPath = null;
    });
    mainWindow.loadURL(APP_URL);
}

app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    nativeTheme.themeSource = 'dark';
    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
