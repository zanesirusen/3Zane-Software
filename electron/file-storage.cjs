'use strict';

const { mkdir, open, readFile, readdir, rename, stat, unlink, writeFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

// Max asset entries per folder in the index — prevents unbounded growth over time.
const MAX_INDEX_ENTRIES_PER_FOLDER = 10_000;

function validateFilename(filename) {
    if (typeof filename !== 'string' || !filename || filename.length > 240
        || filename !== path.win32.basename(filename)
        || filename !== path.posix.basename(filename)
        || /[<>:"/\\|?*\u0000-\u001f]/.test(filename)
        || /[. ]$/.test(filename)
        || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(filename)) {
        throw new Error('The server returned an invalid filename.');
    }
    return filename;
}

function candidateFilename(filename, suffix) {
    if (suffix === 0) return filename;
    const extensionIndex = filename.lastIndexOf('.');
    const base = extensionIndex > 0 ? filename.slice(0, extensionIndex) : filename;
    const extension = extensionIndex > 0 ? filename.slice(extensionIndex) : '';
    return `${base} (${suffix})${extension}`;
}

async function saveFileWithoutOverwrite(folderPath, filename, bytes) {
    validateFilename(filename);
    if (!(bytes instanceof ArrayBuffer)) {
        throw new Error('The downloaded file data is invalid.');
    }

    for (let suffix = 0; suffix < 100; suffix += 1) {
        const candidate = candidateFilename(filename, suffix);
        const filePath = path.join(folderPath, candidate);
        let fileHandle;
        try {
            fileHandle = await open(filePath, 'wx');
        } catch (error) {
            if (error.code === 'EEXIST') continue;
            throw error;
        }

        try {
            await fileHandle.writeFile(Buffer.from(bytes));
            await fileHandle.close();
            return { filename: candidate, path: filePath };
        } catch (error) {
            await fileHandle.close().catch((closeError) => {
                console.error('Could not close an incomplete download file:', closeError);
            });
            await unlink(filePath).catch((cleanupError) => {
                console.error('Could not remove an incomplete download file:', cleanupError);
            });
            throw error;
        }
    }

    throw new Error('Could not find an unused filename in the selected folder.');
}

async function readDownloadedAssetIndex(indexPath) {
    let contents;
    try {
        contents = await readFile(indexPath, 'utf8');
    } catch (error) {
        if (error.code === 'ENOENT') return { version: 1, folders: {} };
        throw error;
    }

    let index;
    try {
        index = JSON.parse(contents);
    } catch {
        throw new Error('The downloaded asset index is invalid; it was not changed.');
    }
    if (index?.version !== 1 || !index.folders || typeof index.folders !== 'object' || Array.isArray(index.folders)) {
        throw new Error('The downloaded asset index has an unsupported format; it was not changed.');
    }
    return index;
}

async function writeDownloadedAssetIndex(indexPath, index) {
    const temporaryPath = `${indexPath}.${randomUUID()}.tmp`;
    try {
        await mkdir(path.dirname(indexPath), { recursive: true });
        await writeFile(temporaryPath, JSON.stringify(index), { flag: 'wx' });
        await rename(temporaryPath, indexPath);
    } catch (error) {
        await unlink(temporaryPath).catch((cleanupError) => {
            if (cleanupError.code !== 'ENOENT') console.error('Could not remove a temporary asset index:', cleanupError);
        });
        throw error;
    }
}

async function recordDownloadedAsset(indexPath, folderPath, assetId, filename) {
    if (typeof assetId !== 'string' || !/^\d{1,20}$/.test(assetId)) {
        throw new Error('The downloaded asset ID is invalid.');
    }
    validateFilename(filename);
    const index = await readDownloadedAssetIndex(indexPath);
    const folderKey = path.resolve(folderPath);
    const folderAssets = index.folders[folderKey] ?? {};
    if (!folderAssets || typeof folderAssets !== 'object' || Array.isArray(folderAssets)) {
        throw new Error('The downloaded asset index has invalid folder data; it was not changed.');
    }
    folderAssets[assetId] = filename;
    // Trim oldest entries if the folder index exceeds the limit.
    const allIds = Object.keys(folderAssets);
    if (allIds.length > MAX_INDEX_ENTRIES_PER_FOLDER) {
        const toRemove = allIds.slice(0, allIds.length - MAX_INDEX_ENTRIES_PER_FOLDER);
        for (const id of toRemove) delete folderAssets[id];
    }
    index.folders[folderKey] = folderAssets;
    await writeDownloadedAssetIndex(indexPath, index);
}

async function getDownloadedAssets(indexPath, folderPath, assetIds) {
    if (!Array.isArray(assetIds) || assetIds.length > 1000
        || assetIds.some((assetId) => typeof assetId !== 'string' || !/^\d{1,20}$/.test(assetId))) {
        throw new Error('The requested downloaded asset IDs are invalid.');
    }
    const index = await readDownloadedAssetIndex(indexPath);
    const folderAssets = index.folders[path.resolve(folderPath)] ?? {};
    if (!folderAssets || typeof folderAssets !== 'object' || Array.isArray(folderAssets)) {
        throw new Error('The downloaded asset index has invalid folder data; it was not changed.');
    }
    const requestedIds = new Set(assetIds);
    const entries = await readdir(folderPath, { withFileTypes: true });
    const legacyFilesById = new Map();
    for (const entry of entries) {
        if (!entry.isFile()) continue;
        const match = /^(\d{1,20})(?: \(\d+\))?\.[^.]+$/.exec(entry.name);
        if (match && requestedIds.has(match[1]) && !legacyFilesById.has(match[1])) {
            legacyFilesById.set(match[1], entry.name);
        }
    }
    const files = [];
    for (const assetId of new Set(assetIds)) {
        const filename = folderAssets[assetId] || legacyFilesById.get(assetId);
        if (typeof filename !== 'string') continue;
        validateFilename(filename);
        try {
            const fileStats = await stat(path.join(folderPath, filename));
            if (fileStats.isFile()) files.push({ assetId, filename, size: fileStats.size });
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }
    }
    return files;
}

module.exports = {
    getDownloadedAssets,
    recordDownloadedAsset,
    saveFileWithoutOverwrite,
    validateFilename,
};
