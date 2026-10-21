'use strict';

const ASSET_TYPES = new Set(['Audio', 'Model', 'Decal', 'Image', 'Mesh', 'Animation', 'Video']);
const MAX_ASSET_BYTES = 20_000_000;
const REUPLOAD_DESCRIPTION = 'Reuploadt by 3Zane';
const API_ORIGIN = 'https://apis.roblox.com';
const ROBLOX_COOKIE_PATTERN = /^\.ROBLOSECURITY\s*=/i;
const PUBLISHABLE_ASSET_TYPES = Object.freeze({
    1: 'Image',
    3: 'Audio',
    4: 'Mesh',
    10: 'Model',
    13: 'Decal',
    24: 'Animation',
    40: 'Mesh',
    62: 'Video',
});

function normalizeRobloxCookie(rawCookie) {
    if (typeof rawCookie !== 'string' || !rawCookie.trim() || /[\r\n]/.test(rawCookie)) {
        throw new Error('Save a valid Roblox session cookie in Accounts first.');
    }

    let cookie = rawCookie.trim().replace(/^["']|["']$/g, '').trim();
    if (cookie.includes(';')) {
        const pair = cookie.split(';').map((part) => part.trim()).find((part) => ROBLOX_COOKIE_PATTERN.test(part));
        if (!pair) throw new Error('The saved cookie string does not contain .ROBLOSECURITY.');
        cookie = pair.slice(pair.indexOf('=') + 1).trim();
    } else if (ROBLOX_COOKIE_PATTERN.test(cookie)) {
        cookie = cookie.slice(cookie.indexOf('=') + 1).trim();
    }
    if (!cookie || cookie.length > 8192 || /[\r\n;]/.test(cookie)) {
        throw new Error('The saved Roblox session cookie is invalid.');
    }
    return cookie;
}

async function readRobloxJson(response) {
    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new Error('Roblox account lookup returned an invalid response.');
    }
    if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
            throw new Error('Roblox rejected the saved cookie. Update it in Accounts and try again.');
        }
        throw new Error(`Roblox account lookup failed (HTTP ${response.status}).`);
    }
    return payload;
}

async function getAvatarThumbnail(userId, fetchImpl) {
    try {
        const response = await fetchImpl(
            `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${encodeURIComponent(userId)}&size=150x150&format=Png&isCircular=false`,
            { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) },
        );
        if (!response.ok) return { url: '', error: `Roblox avatar lookup failed (HTTP ${response.status}).` };
        const payload = await response.json();
        const imageUrl = payload?.data?.[0]?.imageUrl;
        if (typeof imageUrl !== 'string') return { url: '', error: 'Roblox did not return an avatar image.' };
        const parsedUrl = new URL(imageUrl);
        if (parsedUrl.protocol !== 'https:' || !parsedUrl.hostname.endsWith('.rbxcdn.com')) {
            return { url: '', error: 'Roblox returned an untrusted avatar image URL.' };
        }
        return { url: parsedUrl.href, error: '' };
    } catch (error) {
        return { url: '', error: `Avatar image unavailable: ${error.message || 'request failed'}.` };
    }
}

async function discoverCreators({ cookie: rawCookie, fetchImpl = globalThis.fetch }) {
    const cookie = normalizeRobloxCookie(rawCookie);
    if (typeof fetchImpl !== 'function') throw new Error('HTTP requests are unavailable in this environment.');
    const headers = {
        Cookie: `.ROBLOSECURITY=${cookie}`,
        Accept: 'application/json',
        'User-Agent': '3Zane Asset Downloader',
    };
    const userResponse = await fetchImpl('https://users.roblox.com/v1/users/authenticated', {
        headers,
        signal: AbortSignal.timeout(15_000),
    });
    const user = await readRobloxJson(userResponse);
    if (!user || !Number.isSafeInteger(user.id) || user.id < 1
        || typeof user.name !== 'string' || !user.name) {
        throw new Error('Roblox did not return a valid user for this session cookie.');
    }

    const groupsResponse = await fetchImpl(
        `https://groups.roblox.com/v2/users/${user.id}/groups/roles`,
        { headers, signal: AbortSignal.timeout(15_000) },
    );
    const memberships = await readRobloxJson(groupsResponse);
    if (!Array.isArray(memberships?.data)) {
        throw new Error('Roblox returned an invalid group membership list.');
    }
    const groups = memberships.data
        .filter((membership) => Number.isSafeInteger(membership?.group?.id)
            && membership.group.id > 0 && typeof membership.group.name === 'string')
        .map((membership) => ({
            id: String(membership.group.id),
            name: membership.group.name,
            role: typeof membership.role?.name === 'string' ? membership.role.name : '',
            rank: Number.isSafeInteger(membership.role?.rank) ? membership.role.rank : null,
        }))
        .sort((left, right) => left.name.localeCompare(right.name));
    const avatar = await getAvatarThumbnail(user.id, fetchImpl);

    return {
        user: {
            id: String(user.id),
            name: user.name,
            displayName: user.displayName || user.name,
            avatarUrl: avatar.url,
            avatarError: avatar.error,
        },
        groups,
    };
}

function validatePublishRequest(request) {
    if (!request || typeof request !== 'object') throw new Error('Publish details are required.');
    if (!ASSET_TYPES.has(request.assetType)) throw new Error('Choose a supported Roblox asset type.');
    if (typeof request.displayName !== 'string' || !request.displayName.trim() || request.displayName.length > 100) {
        throw new Error('Asset name must contain 1–100 characters.');
    }
    if (typeof request.description !== 'string' || request.description.length > 1000) {
        throw new Error('Asset description must be 1,000 characters or fewer.');
    }
    if (!['user', 'group'].includes(request.creatorType)
        || typeof request.creatorId !== 'string'
        || !/^[1-9]\d{0,19}$/.test(request.creatorId)) {
        throw new Error('Enter a valid Roblox user or group ID.');
    }
    if (typeof request.filename !== 'string' || !request.filename.trim()
        || request.filename !== request.filename.split(/[\\/]/).pop()
        || /[\u0000-\u001f]/.test(request.filename)
        || request.filename.length > 240) {
        throw new Error('Choose a valid local filename.');
    }
    if (typeof request.contentType !== 'string' || !/^[\w.+-]+\/[\w.+-]+$/.test(request.contentType)) {
        throw new Error('The selected file type is invalid.');
    }
    if (!(request.bytes instanceof ArrayBuffer) || request.bytes.byteLength === 0
        || request.bytes.byteLength > MAX_ASSET_BYTES) {
        throw new Error('Choose a non-empty asset file no larger than 20 MB.');
    }
}

function responseMessage(payload, status) {
    const message = payload?.error?.message || payload?.message || payload?.error;
    return typeof message === 'string' && message.length
        ? message.slice(0, 500)
        : `Roblox Open Cloud request failed (HTTP ${status}).`;
}

async function readJsonResponse(response) {
    const text = await response.text();
    if (!text) return {};
    try {
        return JSON.parse(text);
    } catch {
        throw new Error('Roblox Open Cloud returned an invalid response.');
    }
}

function extractAssetId(operation) {
    const assetPath = operation?.response?.path || operation?.response?.asset?.path;
    const match = typeof assetPath === 'string' ? /^assets\/(\d+)$/.exec(assetPath) : null;
    return match?.[1] || '';
}

async function publishAsset({ apiKey, request, fetchImpl = globalThis.fetch, pollIntervalMs = 1000, maxPolls = 60 }) {
    if (typeof apiKey !== 'string' || !apiKey.trim()) throw new Error('Save an Open Cloud API key in Accounts first.');
    validatePublishRequest(request);
    if (typeof fetchImpl !== 'function') throw new Error('HTTP requests are unavailable in this environment.');

    const creationContext = {
        creator: request.creatorType === 'user'
            ? { userId: request.creatorId }
            : { groupId: request.creatorId },
    };
    const form = new FormData();
    form.set('request', JSON.stringify({
        assetType: request.assetType,
        displayName: request.displayName.trim(),
        description: request.description,
        creationContext,
    }));
    const fileBytes = new Uint8Array(request.bytes);
    const fileContent = new Blob([fileBytes], { type: request.contentType });
    if (!fileContent.size || fileContent.size !== fileBytes.byteLength) {
        throw new Error('The downloaded file content is empty or incomplete; the asset was not uploaded.');
    }
    form.set('fileContent', fileContent, request.filename);

    const headers = { 'x-api-key': apiKey };
    const publishResponse = await fetchImpl(`${API_ORIGIN}/assets/v1/assets`, {
        method: 'POST',
        headers,
        body: form,
        signal: AbortSignal.timeout(60_000),
    });
    const publishResult = await readJsonResponse(publishResponse);
    if (!publishResponse.ok) throw new Error(responseMessage(publishResult, publishResponse.status));
    const operationId = typeof publishResult.path === 'string'
        ? /^operations\/([A-Za-z0-9_-]+)$/.exec(publishResult.path)?.[1]
        : null;
    if (!operationId) throw new Error('Roblox accepted the request but returned no operation ID.');

    for (let attempt = 0; attempt < maxPolls; attempt += 1) {
        if (attempt) await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
        const operationResponse = await fetchImpl(
            `${API_ORIGIN}/assets/v1/operations/${encodeURIComponent(operationId)}`,
            { headers, signal: AbortSignal.timeout(15_000) },
        );
        const operation = await readJsonResponse(operationResponse);
        if (!operationResponse.ok) throw new Error(responseMessage(operation, operationResponse.status));
        if (operation.error) throw new Error(responseMessage(operation, 400));
        if (operation.done === true) {
            const assetId = extractAssetId(operation);
            if (!assetId) throw new Error('Roblox completed publishing but returned no asset ID.');
            return { assetId, operationId, moderationState: operation.response?.moderationState || '' };
        }
    }

    return { assetId: '', operationId, pending: true };
}

function assetTypeForRobloxId(assetTypeId) {
    if (!Number.isSafeInteger(assetTypeId)) return '';
    return Object.hasOwn(PUBLISHABLE_ASSET_TYPES, assetTypeId)
        ? PUBLISHABLE_ASSET_TYPES[assetTypeId]
        : '';
}

function assetTypeForDownloadedFile(filename, assetTypeId) {
    const extension = filename.toLowerCase().split('.').pop();
    if (['ogg', 'mp3', 'wav', 'm4a', 'flac', 'aac'].includes(extension)) return 'Audio';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'avif', 'heic'].includes(extension)) {
        return assetTypeId === 13 ? 'Decal' : 'Image';
    }
    if (['rbxm', 'rbxmx'].includes(extension)) return assetTypeForRobloxId(assetTypeId);
    if (extension === 'fbx') {
        if (assetTypeId === 24) return 'Animation';
        if (assetTypeId === 4 || assetTypeId === 40) return 'Mesh';
        return 'Model';
    }
    if (extension === 'mesh') return 'Mesh';
    if (['mp4', 'webm', 'mov'].includes(extension)) return 'Video';
    return assetTypeForRobloxId(assetTypeId);
}

function displayNameForDownloadedAsset(filename, originalAssetId) {
    const extensionIndex = filename.lastIndexOf('.');
    const filenameStem = (extensionIndex > 0 ? filename.slice(0, extensionIndex) : filename).trim();
    const name = (filenameStem || originalAssetId)
        .replace(/\s+\[PlaybackSpeed\s+\d+(?:\.\d+)?\](?:\s+Part\s+\d+)?\s*$/i, '')
        .replace(/\s+Speed\s+\d{3}(?:\s+Part\s+\d+)?\s*$/i, '')
        .trim() || originalAssetId;
    const characters = Array.from(name);
    if (characters.length <= 50) return name;

    const prefix = characters.slice(0, 49).join('');
    const wordBoundary = prefix.lastIndexOf(' ');
    const truncated = wordBoundary >= 30 ? prefix.slice(0, wordBoundary).trimEnd() : prefix.trimEnd();
    return `${truncated}…`;
}

function inferContentType(filename, contentType) {
    if (contentType && contentType !== 'application/octet-stream') return contentType;
    const extension = filename.toLowerCase().split('.').pop();
    const knownTypes = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        webp: 'image/webp',
        bmp: 'image/bmp',
        ogg: 'audio/ogg',
        mp3: 'audio/mpeg',
        wav: 'audio/wav',
        m4a: 'audio/mp4',
        flac: 'audio/flac',
        aac: 'audio/aac',
        fbx: 'model/fbx',
        rbxm: 'application/x-roblox-model',
        rbxmx: 'application/x-roblox-model',
        mp4: 'video/mp4',
        webm: 'video/webm',
        mov: 'video/quicktime',
    };
    return knownTypes[extension] || contentType || 'application/octet-stream';
}

async function publishAssetBatch({
    apiKey,
    creatorType,
    creatorId,
    assets,
    readAsset,
    onResult,
    fetchImpl = globalThis.fetch,
    pollIntervalMs = 1000,
    maxPolls = 60,
}) {
    if (typeof apiKey !== 'string' || !apiKey.trim()) throw new Error('Save an Open Cloud API key in Accounts first.');
    if (!['user', 'group'].includes(creatorType)
        || typeof creatorId !== 'string' || !/^[1-9]\d{0,19}$/.test(creatorId)) {
        throw new Error('Choose a valid Roblox user or group before publishing.');
    }
    if (!Array.isArray(assets) || assets.length < 1 || assets.length > 1000) {
        throw new Error('The auto-publish request must contain 1–1,000 downloaded assets.');
    }
    if (typeof readAsset !== 'function') throw new Error('Downloaded asset files are unavailable for publishing.');

    const results = [];
    for (const asset of assets) {
        const result = {
            originalAssetId: typeof asset?.originalAssetId === 'string' ? asset.originalAssetId : '',
            originalName: typeof asset?.originalName === 'string' ? asset.originalName : '',
            description: REUPLOAD_DESCRIPTION,
            assetId: '',
            pending: false,
            operationId: '',
            error: '',
        };
        try {
            if (!/^\d{1,20}$/.test(result.originalAssetId)) throw new Error('Original Roblox asset ID is invalid.');
            if (typeof asset.filename !== 'string' || !asset.filename.trim()) {
                throw new Error('The downloaded filename is missing.');
            }
            const assetType = assetTypeForDownloadedFile(asset.filename, asset.assetTypeId);
            if (!assetType) throw new Error(`Roblox asset type ${asset.assetTypeId ?? 'unknown'} is not supported for automatic publishing.`);
            const extension = asset.filename.toLowerCase().split('.').pop();
            const contentType = assetType === 'Animation' && ['rbxm', 'rbxmx'].includes(extension)
                ? 'model/x-rbxm'
                : inferContentType(asset.filename, asset.contentType);
            const bytes = await readAsset(asset.filename);
            const request = {
                assetType,
                creatorType,
                creatorId,
                displayName: assetType === 'Audio' && typeof asset.publishName === 'string' && asset.publishName.trim()
                    ? asset.publishName.trim()
                    : displayNameForDownloadedAsset(asset.filename, result.originalAssetId),
                description: REUPLOAD_DESCRIPTION,
                filename: asset.filename,
                contentType,
                bytes,
            };
            const playbackSpeed = assetType === 'Audio' && Number.isFinite(asset.playbackSpeed) && asset.playbackSpeed > 0
                ? asset.playbackSpeed
                : undefined;
            result.publishedName = request.displayName;
            result.assetType = assetType;
            if (playbackSpeed !== undefined) result.playbackSpeed = playbackSpeed;
            const published = await publishAsset({
                apiKey,
                request,
                fetchImpl,
                pollIntervalMs,
                maxPolls,
            });
            Object.assign(result, published);
        } catch (error) {
            result.error = error instanceof Error ? error.message : 'Asset publishing failed.';
        }
        results.push(result);
        if (typeof onResult === 'function') onResult(result);
    }
    return results;
}

module.exports = {
    MAX_ASSET_BYTES,
    assetTypeForDownloadedFile,
    assetTypeForRobloxId,
    displayNameForDownloadedAsset,
    discoverCreators,
    inferContentType,
    normalizeRobloxCookie,
    publishAsset,
    publishAssetBatch,
    validatePublishRequest,
};
