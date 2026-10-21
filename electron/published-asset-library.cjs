'use strict';

const { mkdir, readFile, rename, unlink, writeFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

const ASSET_TYPES = new Set(['Audio', 'Model', 'Decal', 'Image', 'Mesh', 'Animation', 'Video']);
let mutationQueue = Promise.resolve();

function cleanText(value, label, maxLength, { required = false } = {}) {
    if (typeof value !== 'string' || value.length > maxLength || (required && !value.trim())
        || /[\u0000-\u001f\u007f]/.test(value)) {
        throw new Error(`${label} is invalid.`);
    }
    return value.trim();
}

function validateAsset(asset) {
    if (!asset || typeof asset !== 'object' || !/^\d{1,20}$/.test(asset.assetId || '')) {
        throw new Error('The published asset ID is invalid.');
    }
    if (!ASSET_TYPES.has(asset.assetType)) throw new Error('The published asset type is invalid.');
    if (!['user', 'group'].includes(asset.creatorType) || !/^[1-9]\d{0,19}$/.test(asset.creatorId || '')) {
        throw new Error('The published asset creator is invalid.');
    }
    if (typeof asset.createdAt !== 'string' || !Number.isFinite(Date.parse(asset.createdAt))) {
        throw new Error('The published asset date is invalid.');
    }
    if (asset.playbackSpeed !== undefined
        && (typeof asset.playbackSpeed !== 'number' || !Number.isFinite(asset.playbackSpeed) || asset.playbackSpeed <= 0)) {
        throw new Error('The published asset playback speed is invalid.');
    }
    const folder = cleanText(asset.folder || '', 'Folder', 80);
    const storedTags = asset.tags === undefined ? [] : asset.tags;
    if (!Array.isArray(storedTags) || storedTags.length > 20) throw new Error('The published asset tags are invalid.');
    const seenTags = new Set();
    const tags = storedTags.map((tag) => cleanText(tag, 'Tag', 40, { required: true }))
        .filter((tag) => {
            const normalized = tag.toLocaleLowerCase();
            if (seenTags.has(normalized)) return false;
            seenTags.add(normalized);
            return true;
        });
    const collectionPartIndex = asset.collectionPartIndex;
    const collectionPartCount = asset.collectionPartCount;
    const collectionImageId = asset.collectionImageId || '';
    const collectionTrackImageId = asset.collectionTrackImageId || '';
    if ((collectionPartIndex !== undefined
            && (!Number.isSafeInteger(collectionPartIndex) || collectionPartIndex < 1 || collectionPartIndex > 1000))
        || (collectionPartCount !== undefined
            && (!Number.isSafeInteger(collectionPartCount) || collectionPartCount < 1 || collectionPartCount > 1000))
        || (collectionPartIndex !== undefined && collectionPartCount !== undefined
            && collectionPartIndex > collectionPartCount)) {
        throw new Error('The collection part information is invalid.');
    }
    if (collectionImageId && (typeof collectionImageId !== 'string' || !/^\d{1,20}$/.test(collectionImageId))) {
        throw new Error('The collection image ID is invalid.');
    }
    if (collectionTrackImageId
        && (typeof collectionTrackImageId !== 'string' || !/^\d{1,20}$/.test(collectionTrackImageId))) {
        throw new Error('The collection track image ID is invalid.');
    }
    return {
        assetId: asset.assetId,
        name: cleanText(asset.name, 'Asset name', 100, { required: true }),
        assetType: asset.assetType,
        creatorType: asset.creatorType,
        creatorId: asset.creatorId,
        creatorName: cleanText(asset.creatorName || '', 'Creator name', 100),
        originalAssetId: /^\d{1,20}$/.test(asset.originalAssetId || '') ? asset.originalAssetId : '',
        originalName: cleanText(asset.originalName || '', 'Original asset name', 100),
        playbackSpeed: asset.playbackSpeed,
        collectionName: cleanText(asset.collectionName || '', 'Collection name', 80),
        collectionImageId,
        collectionTrackImageId,
        collectionTrackName: cleanText(asset.collectionTrackName || '', 'Collection track name', 100),
        collectionTrackKey: cleanText(asset.collectionTrackKey || '', 'Collection track key', 120),
        collectionPartIndex,
        collectionPartCount,
        folder,
        tags,
        createdAt: asset.createdAt,
        operationId: cleanText(asset.operationId || '', 'Operation ID', 100),
        moderationState: cleanText(asset.moderationState || '', 'Moderation state', 100),
    };
}

async function readLibrary(filePath) {
    let contents;
    try {
        contents = await readFile(filePath, 'utf8');
    } catch (error) {
        if (error.code === 'ENOENT') return { version: 1, assets: [] };
        throw error;
    }
    let library;
    try {
        library = JSON.parse(contents);
    } catch {
        throw new Error('The published asset library is invalid; it was not changed.');
    }
    if (library?.version !== 1 || !Array.isArray(library.assets)) {
        throw new Error('The published asset library has an unsupported format; it was not changed.');
    }
    const seenAssetIds = new Set();
    library.assets = library.assets.map((storedAsset) => {
        const asset = validateAsset(storedAsset);
        if (seenAssetIds.has(asset.assetId)) throw new Error('The published asset library contains duplicate IDs; it was not changed.');
        seenAssetIds.add(asset.assetId);
        return asset;
    });
    return library;
}

async function writeLibrary(filePath, library) {
    const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
    try {
        await mkdir(path.dirname(filePath), { recursive: true });
        await writeFile(temporaryPath, JSON.stringify(library, null, 2), { flag: 'wx' });
        await rename(temporaryPath, filePath);
    } catch (error) {
        await unlink(temporaryPath).catch((cleanupError) => {
            if (cleanupError.code !== 'ENOENT') console.error('Could not remove a temporary asset library:', cleanupError);
        });
        throw error;
    }
}

function serializeMutation(mutation) {
    const next = mutationQueue.then(mutation, mutation);
    mutationQueue = next.catch(() => {});
    return next;
}

async function listPublishedAssets(filePath) {
    await mutationQueue;
    const library = await readLibrary(filePath);
    return library.assets;
}

async function clearPublishedAssets(filePath) {
    return serializeMutation(async () => {
        const library = await readLibrary(filePath);
        const removedCount = library.assets.length;
        if (removedCount) {
            library.assets = [];
            await writeLibrary(filePath, library);
        }
        return removedCount;
    });
}

async function recordPublishedAssets(filePath, records) {
    if (!Array.isArray(records) || records.length > 1000) throw new Error('The published asset list is invalid.');
    return serializeMutation(async () => {
        const library = await readLibrary(filePath);
        const byId = new Map(library.assets.map((asset) => [asset.assetId, asset]));
        for (const record of records) {
            const asset = validateAsset(record);
            const existing = byId.get(asset.assetId);
            byId.set(asset.assetId, {
                ...existing,
                ...asset,
                playbackSpeed: asset.playbackSpeed ?? existing?.playbackSpeed,
                folder: existing?.folder || asset.folder,
                tags: [...new Set([...(existing?.tags || []), ...asset.tags])].slice(0, 20),
            });
        }
        library.assets = [...byId.values()].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        await writeLibrary(filePath, library);
        return library.assets;
    });
}

async function updatePublishedAsset(filePath, assetId, updates) {
    if (typeof assetId !== 'string' || !/^\d{1,20}$/.test(assetId)
        || !updates || typeof updates !== 'object') {
        throw new Error('The library update request is invalid.');
    }
    const folder = cleanText(updates.folder, 'Folder', 80);
    if (!Array.isArray(updates.tags) || updates.tags.length > 20) throw new Error('Use no more than 20 tags.');
    const seenTags = new Set();
    const tags = updates.tags.map((tag) => cleanText(tag, 'Tag', 40, { required: true }))
        .filter((tag) => {
            const normalized = tag.toLocaleLowerCase();
            if (seenTags.has(normalized)) return false;
            seenTags.add(normalized);
            return true;
        });
    if (tags.length > 20) throw new Error('Use no more than 20 unique tags.');

    return serializeMutation(async () => {
        const library = await readLibrary(filePath);
        const asset = library.assets.find((entry) => entry.assetId === assetId);
        if (!asset) throw new Error('The published asset was not found in the library.');
        asset.folder = folder;
        asset.tags = tags;
        await writeLibrary(filePath, library);
        return asset;
    });
}

function suggestPublishedOrganization(assetType, name, playbackSpeed) {
    if (!ASSET_TYPES.has(assetType)) throw new Error('The published asset type is invalid.');
    const tags = [assetType.toLowerCase()];
    const normalizedName = typeof name === 'string' ? name.toLocaleLowerCase() : '';
    if (/\b(dance|dances|emote|emotes)\b/.test(normalizedName)) tags.push('dance');
    if (/\b(sfx|sound effect|sound effects)\b/.test(normalizedName)) tags.push('sfx');
    if (playbackSpeed !== undefined) {
        if (typeof playbackSpeed !== 'number' || !Number.isFinite(playbackSpeed) || playbackSpeed <= 0) {
            throw new Error('The published asset playback speed is invalid.');
        }
        const speedCode = Math.round(playbackSpeed * 100);
        tags.push(`speed-${String(speedCode).padStart(3, '0')}`);
    }
    return { folder: assetType, tags };
}

function removePublishedAssets(filePath, assetIds) {
    if (!Array.isArray(assetIds) || assetIds.length > 1000
        || assetIds.some((assetId) => typeof assetId !== 'string' || !/^\d{1,20}$/.test(assetId))) {
        throw new Error('The selected published asset IDs are invalid.');
    }
    const selected = new Set(assetIds);
    return serializeMutation(async () => {
        const library = await readLibrary(filePath);
        const originalLength = library.assets.length;
        library.assets = library.assets.filter((asset) => !selected.has(asset.assetId));
        if (library.assets.length !== originalLength) await writeLibrary(filePath, library);
        return library.assets;
    });
}

module.exports = {
    clearPublishedAssets,
    listPublishedAssets,
    recordPublishedAssets,
    removePublishedAssets,
    suggestPublishedOrganization,
    updatePublishedAsset,
};
