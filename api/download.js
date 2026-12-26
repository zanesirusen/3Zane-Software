'use strict';

const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { createNeonPlaceCache } = require('../pipeline/neon-place-cache');
const { isAccessAuthorized } = require('../pipeline/access-token');
const { getHostname, verifyTurnstileToken } = require('./turnstile');
const { sendJson, sameOrigin, getClientIp } = require('./_helpers');
const MAX_ASSETS = 1000;
const MAX_STREAMED_ASSETS = 50;
const MAX_COOKIE_LENGTH = 4096;
const MAX_CLIENT_PLACE_HINTS = 10;
const MAX_CACHED_PLACE_HINTS_PER_REQUEST = 50;
const ASSET_DOWNLOAD_CONCURRENCY = 6;
const STREAM_ASSET_DOWNLOAD_CONCURRENCY = 3;
const MAX_ASSET_DOWNLOAD_ATTEMPTS = 3;
const MAX_TOTAL_BYTES = 128 * 1024 * 1024;
const MAX_SINGLE_ASSET_BYTES = 64 * 1024 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 200;

class DownloadResponseError extends Error {
    constructor(statusCode, body, headers = {}, jsonPayload = null) {
        super('The download could not be completed.');
        this.statusCode = statusCode;
        this.body = body;
        this.headers = headers;
        this.jsonPayload = jsonPayload;
    }
}

function getRequestBody(req) {
    if (req.body instanceof Buffer) return null;
    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) return req.body;
    return null;
}

function parseIds(value, maxAssets) {
    if (!Array.isArray(value) || value.length < 1 || value.length > maxAssets) return null;
    const ids = [];
    const seen = new Set();
    for (const entry of value) {
        const id = typeof entry === 'number' && Number.isSafeInteger(entry)
            ? String(entry)
            : typeof entry === 'string' ? entry.trim() : '';
        if (!/^\d{1,20}$/.test(id)) return null;
        if (!seen.has(id)) {
            seen.add(id);
            ids.push(id);
        }
    }
    return ids.length && ids.length <= maxAssets ? ids : null;
}

function parseHints(value) {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > MAX_CLIENT_PLACE_HINTS
        || value.some((id) => typeof id !== 'string' || !/^\d{1,20}$/.test(id))) return null;
    return [...new Set(value)];
}

function shouldRetryAssetDownload(error) {
    const statusCode = error?.statusCode;
    return !Number.isInteger(statusCode)
        || statusCode >= 500
        || [408, 425, 429].includes(statusCode);
}

function safeFilename(value, fallback) {
    const clean = String(value || fallback)
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
        .replace(/^\.+/, '')
        .trim()
        .slice(0, 150);
    return clean || fallback;
}

function createLocalRateLimiter({
    windowMs = RATE_LIMIT_WINDOW_MS,
    maxRequests = RATE_LIMIT_MAX_REQUESTS,
} = {}) {
    const localRateLimits = new Map();
    let instanceRequests = [];
    let rateLimitCallCount = 0;

    return function consumeLocalRateLimit(ip, now = Date.now()) {
        rateLimitCallCount += 1;
        instanceRequests = instanceRequests.filter((timestamp) => now - timestamp < windowMs);
        if (rateLimitCallCount % 256 === 0) {
            for (const [key, timestamps] of localRateLimits) {
                if (!timestamps.some((timestamp) => now - timestamp < windowMs)) {
                    localRateLimits.delete(key);
                }
            }
        }

        const fingerprint = crypto.createHash('sha256').update(String(ip || 'unknown')).digest('hex');
        const activeForIp = (localRateLimits.get(fingerprint) || [])
            .filter((timestamp) => now - timestamp < windowMs);
        const limitedByInstance = instanceRequests.length >= maxRequests;
        const limitedByIp = activeForIp.length >= maxRequests;
        if (limitedByInstance || limitedByIp) {
            const retryAt = Math.max(
                limitedByInstance ? instanceRequests[0] + windowMs : 0,
                limitedByIp ? activeForIp[0] + windowMs : 0,
            );
            localRateLimits.set(fingerprint, activeForIp);
            return {
                allowed: false,
                retryAfterSeconds: Math.max(1, Math.ceil((retryAt - now) / 1000)),
            };
        }

        instanceRequests.push(now);
        activeForIp.push(now);
        localRateLimits.set(fingerprint, activeForIp);
        return { allowed: true };
    };
}

const consumeLocalRateLimit = createLocalRateLimiter();

function isDatabaseConfigured(env = process.env) {
    return Boolean(env.DATABASE_URL);
}

async function loadReader() {
    return import('../pipeline/asset-reader/service.mjs');
}

async function mapWithConcurrency(items, concurrency, mapper) {
    const results = new Array(items.length);
    const errors = new Array(items.length);
    let nextIndex = 0;
    let stopped = false;
    const worker = async () => {
        while (!stopped) {
            const index = nextIndex;
            nextIndex += 1;
            if (index >= items.length) return;
            try {
                results[index] = await mapper(items[index], index);
            } catch (error) {
                errors[index] = error instanceof Error ? error : new Error(String(error));
                stopped = true;
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
    const failure = errors.find((error) => error !== undefined);
    if (failure) throw failure;
    return results;
}

async function streamIndividualAssets(res, assetIds, downloadAsset, getCacheStatus, onComplete, logger) {
    async function* frames() {
        yield Buffer.from('3ZANE-ASSETS/2\n');
        let processed = 0;
        let nextIndex = 0;
        const activeDownloads = new Map();
        const startDownload = (index) => {
            const promise = Promise.resolve()
                .then(() => downloadAsset(assetIds[index]))
                .then(
                    (asset) => ({ index, status: 'fulfilled', asset }),
                    (error) => ({ index, status: 'rejected', error }),
                );
            activeDownloads.set(index, promise);
        };

        while (nextIndex < Math.min(STREAM_ASSET_DOWNLOAD_CONCURRENCY, assetIds.length)) {
            startDownload(nextIndex);
            nextIndex += 1;
        }

        while (activeDownloads.size) {
            const completed = await Promise.race(activeDownloads.values());
            activeDownloads.delete(completed.index);
            if (completed.status === 'rejected') {
                const error = completed.error instanceof Error
                    ? completed.error
                    : new Error(String(completed.error));
                logger.error('[vercel-spoofer] Streamed asset download failed:', error.message);
                let responsePayload = error.jsonPayload;
                if (!responsePayload && Buffer.isBuffer(error.body)) {
                    try {
                        responsePayload = JSON.parse(error.body.toString('utf8'));
                    } catch {
                        responsePayload = null;
                    }
                }
                const message = error instanceof DownloadResponseError
                    ? typeof responsePayload?.error === 'string'
                        ? responsePayload.error
                        : `Roblox rejected an asset in this batch (HTTP ${error.statusCode}).`
                    : 'An asset in this batch could not be downloaded.';
                const errorCode = typeof responsePayload?.code === 'string'
                    ? responsePayload.code
                    : null;
                yield Buffer.from(`${JSON.stringify({
                    type: 'error',
                    assetId: assetIds[completed.index],
                    attempts: error.attempts || MAX_ASSET_DOWNLOAD_ATTEMPTS,
                    statusCode: Number.isInteger(error.statusCode) ? error.statusCode : null,
                    error: message,
                    ...(errorCode ? { errorCode } : {}),
                })}\n`);
            } else {
                const asset = completed.asset;
                yield Buffer.from(`${JSON.stringify({
                    type: 'file',
                    assetId: asset.assetId,
                    filename: asset.filename,
                    contentType: asset.headers['content-type'] || 'application/octet-stream',
                    size: asset.body.length,
                })}\n`);
                yield asset.body;
            }
            processed += 1;

            if (nextIndex < assetIds.length) {
                startDownload(nextIndex);
                nextIndex += 1;
            }
        }
        await onComplete();
        yield Buffer.from(`${JSON.stringify({
            type: 'done',
            count: processed,
            cacheStatus: getCacheStatus(),
        })}\n`);
    }

    res.writeHead(200, {
        'content-type': 'application/x-3zane-assets; version=2',
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
        'x-place-cache': 'streaming',
    });
    await pipeline(Readable.from(frames()), res);
}

function createDownloadHandler({
    serverApiKey = process.env.SPOOFER_API_KEY || '',
    turnstileSecret = process.env.TURNSTILE_SECRET_KEY || '',
    verifyAccess = isAccessAuthorized,
    placeCache = null,
    consumeRateLimit = consumeLocalRateLimit,
    verifyTurnstile = verifyTurnstileToken,
    processAsset = null,
    getAssetMetadata = null,
    recordActivity = async () => {},
    maxTotalBytes = MAX_TOTAL_BYTES,
    logger = console,
} = {}) {
    let readerPromise;
    const loadAssetReader = () => {
        readerPromise ||= loadReader();
        return readerPromise;
    };
    const resolveProcessAsset = processAsset || (async (input) => {
        const reader = await loadAssetReader();
        return reader.downloadAssetForServerless(input);
    });
    const resolveAssetMetadata = getAssetMetadata || (processAsset
        ? async () => null
        : async (assetId, options) => {
            const reader = await loadAssetReader();
            return reader.getAssetMetadataForServerless(assetId, options);
        });

    return async function download(req, res) {
        res.setHeader?.('x-content-type-options', 'nosniff');
        if (req.method !== 'POST') {
            res.setHeader?.('allow', 'POST');
            return sendJson(res, 405, { error: 'Method not allowed.' });
        }
        if (!sameOrigin(req)) return sendJson(res, 403, { error: 'Browser origin is not allowed.' });
        if (!verifyAccess(req)) {
            return sendJson(res, 401, { error: 'Enter a valid dashboard access key to continue.' }, {
                'www-authenticate': 'Bearer',
            });
        }
        if (!serverApiKey) return sendJson(res, 503, { error: 'SPOOFER_API_KEY is not configured.' });
        if (!turnstileSecret) return sendJson(res, 503, { error: 'TURNSTILE_SECRET_KEY is not configured.' });
        if (!placeCache) return sendJson(res, 503, { error: 'DATABASE_URL is not configured.' });

        let rate;
        try {
            rate = await consumeRateLimit(getClientIp(req));
        } catch (error) {
            logger.error('[vercel-spoofer] Rate limit check failed:', error.message);
            return sendJson(res, 503, { error: 'Rate limiting is temporarily unavailable.' });
        }
        if (!rate.allowed) {
            return sendJson(res, 429, { error: 'Too many requests. Try again shortly.' }, {
                'retry-after': String(rate.retryAfterSeconds),
            });
        }

        const body = getRequestBody(req);
        if (!body) return sendJson(res, 400, { error: 'Request body must be a JSON object.' });
        if (body.responseFormat !== undefined && body.responseFormat !== 'individual') {
            return sendJson(res, 400, { error: 'Only the individual streamed response format is supported.' });
        }
        const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken.trim() : '';
        if (!turnstileToken || turnstileToken.length > 2048) {
            return sendJson(res, 400, { error: 'Complete the security check before downloading.' });
        }
        const assetIds = parseIds(body.assetIds, MAX_ASSETS);
        if (!assetIds) return sendJson(res, 400, { error: `assetIds must contain 1-${MAX_ASSETS} numeric IDs.` });
        if (assetIds.length > 1 && body.responseFormat !== 'individual') {
            return sendJson(res, 400, { error: 'Multiple assets must use the individual streamed response format.' });
        }
        if (body.responseFormat === 'individual' && assetIds.length > MAX_STREAMED_ASSETS) {
            return sendJson(res, 400, { error: `Streamed requests are limited to ${MAX_STREAMED_ASSETS} assets; split larger jobs into smaller requests.` });
        }
        if (body.maxTotalBytes !== undefined
            && (!Number.isSafeInteger(body.maxTotalBytes)
                || body.maxTotalBytes < 1
                || body.maxTotalBytes > maxTotalBytes)) {
            return sendJson(res, 400, { error: `maxTotalBytes must be an integer between 1 and ${maxTotalBytes}.` });
        }
        const requestMaxTotalBytes = body.maxTotalBytes ?? maxTotalBytes;
        const placeIdHints = parseHints(body.placeIdHints);
        if (!placeIdHints) return sendJson(res, 400, { error: 'placeIdHints must contain at most 10 numeric string IDs.' });
        const placeId = body.placeId === undefined || body.placeId === ''
            ? ''
            : typeof body.placeId === 'string' && /^\d{1,20}$/.test(body.placeId) ? body.placeId : null;
        if (placeId === null) return sendJson(res, 400, { error: 'placeId must be a numeric string.' });
        const cookie = req.headers['x-roblox-cookie'];
        if (typeof cookie !== 'string' || !cookie.trim() || cookie.length > MAX_COOKIE_LENGTH || /[\r\n]/.test(cookie)) {
            return sendJson(res, 400, { error: 'Send your own Roblox .ROBLOSECURITY value in X-Roblox-Cookie.' });
        }
        try {
            const verification = await verifyTurnstile({
                secret: turnstileSecret,
                token: turnstileToken,
                remoteIp: getClientIp(req),
            });
            const expectedHostname = getHostname(req.headers.host);
            if (!verification?.success
                || verification.action !== 'asset_download'
                || !expectedHostname
                || verification.hostname?.toLowerCase() !== expectedHostname) {
                return sendJson(res, 403, { error: 'Security check failed. Please try again.' });
            }
        } catch (error) {
            logger.error('[vercel-spoofer] Turnstile verification failed:', error.message);
            return sendJson(res, 503, { error: 'Security check is temporarily unavailable.' });
        }

        const operationController = new AbortController();
        res.once?.('close', () => {
            if (!res.writableFinished && !operationController.signal.aborted) {
                operationController.abort(new DOMException('Client disconnected during download.', 'AbortError'));
            }
        });
        const operationSignal = operationController.signal;
        let downloaded;
        let totalBytes = 0;
        let streamedBytesReserved = 0;
        let streamedBytesCommitted = 0;
        const byteBudgetWaiters = [];
        const createByteLease = (size) => {
            streamedBytesReserved += size;
            let settled = false;
            return {
                maxBytes: size,
                release() {
                    if (settled) return;
                    settled = true;
                    streamedBytesReserved -= size;
                    drainByteBudgetWaiters();
                },
                commit(actualSize) {
                    if (settled) return;
                    settled = true;
                    streamedBytesReserved -= size;
                    streamedBytesCommitted += actualSize;
                    drainByteBudgetWaiters();
                },
            };
        };
        const drainByteBudgetWaiters = () => {
            while (byteBudgetWaiters.length) {
                const waiter = byteBudgetWaiters[0];
                const available = requestMaxTotalBytes - streamedBytesCommitted - streamedBytesReserved;
                if (available <= 0) {
                    if (streamedBytesCommitted < requestMaxTotalBytes) return;
                    byteBudgetWaiters.shift();
                    waiter.resolve(createByteLease(0));
                    continue;
                }
                byteBudgetWaiters.shift();
                waiter.resolve(createByteLease(Math.min(waiter.maxBytes, available)));
            }
        };
        const acquireStreamAssetBudget = (maxBytes) => {
            if (streamedBytesCommitted >= requestMaxTotalBytes) {
                return Promise.resolve(createByteLease(0));
            }
            const available = requestMaxTotalBytes - streamedBytesCommitted - streamedBytesReserved;
            if (available > 0) return Promise.resolve(createByteLease(Math.min(maxBytes, available)));
            return new Promise((resolve) => byteBudgetWaiters.push({ maxBytes, resolve }));
        };
        let cacheStatus = 'not-applicable';
        let recentHints;
        const learnedPlaceHints = [];
        let successfulAssets = 0;
        let failedAssets = 0;
        let activityRecorded = false;
        const persistActivity = async () => {
            if (activityRecorded || successfulAssets + failedAssets === 0) return;
            activityRecorded = true;
            try {
                await recordActivity(successfulAssets, failedAssets);
            } catch (error) {
                logger.error('[vercel-spoofer] Could not record aggregate activity:', error.message);
            }
        };
        const performDownloadAsset = async (assetId, enforceTotalSize = false) => {
            if (operationSignal.aborted) throw operationSignal.reason;
            const [assetMetadata, sharedHints] = await Promise.all([
                resolveAssetMetadata(assetId, { signal: operationSignal }),
                placeCache.getPlaceHints(assetId),
            ]);
            if (operationSignal.aborted) throw operationSignal.reason;
            const creator = assetMetadata?.creator;
            const creatorType = creator?.type;
            const creatorId = creatorType === 'Group'
                ? creator.targetId || creator.id
                : creatorType === 'User' ? creator.id : null;
            const creatorHints = creatorId && placeCache.getCreatorPlaceHints
                ? await placeCache.getCreatorPlaceHints(creatorType, creatorId)
                : [];
            const combinedHints = [...new Set([
                ...(placeId ? [placeId] : []),
                ...placeIdHints,
                ...sharedHints,
                ...creatorHints,
                ...recentHints,
                ...learnedPlaceHints,
            ])]
                .slice(0, MAX_CACHED_PLACE_HINTS_PER_REQUEST);
            const result = await resolveProcessAsset({
                assetId,
                cookie,
                placeId: assetIds.length === 1 ? placeId : '',
                placeIdHints: combinedHints,
                signal: operationSignal,
                ...(enforceTotalSize ? {
                    acquireAssetBudget: acquireStreamAssetBudget,
                } : {}),
                ...(assetMetadata ? { assetDetails: assetMetadata } : {}),
            });
            if (operationSignal.aborted) throw operationSignal.reason;
            if (result.statusCode < 200 || result.statusCode >= 300) {
                throw new DownloadResponseError(result.statusCode, result.body, result.headers);
            }
            if (result.body.length > MAX_SINGLE_ASSET_BYTES) {
                throw new DownloadResponseError(413, null, {}, {
                    error: 'This asset exceeds the 64 MiB per-file download limit.',
                    code: 'ASSET_TOO_LARGE',
                });
            }
            if (enforceTotalSize && totalBytes + result.body.length > requestMaxTotalBytes) {
                throw new DownloadResponseError(413, null, {}, {
                    error: 'This request reached its 128 MiB transfer limit; the asset will continue in another request.',
                    code: 'REQUEST_BYTE_LIMIT',
                });
            }
            if (enforceTotalSize) totalBytes += result.body.length;
            const resolvedPlace = result.headers['x-place-id'] || '';
            if (resolvedPlace && /^\d{1,20}$/.test(resolvedPlace)) {
                learnedPlaceHints.unshift(resolvedPlace);
                learnedPlaceHints.splice(MAX_CACHED_PLACE_HINTS_PER_REQUEST);
                try {
                    const creators = [
                        { type: creatorType, id: creatorId },
                        {
                            type: result.headers['x-place-source-type'],
                            id: result.headers['x-place-source-id'],
                        },
                    ].filter((entry, index, all) => entry.id
                        && (entry.type === 'User' || entry.type === 'Group')
                        && all.findIndex((candidate) => candidate.type === entry.type
                            && candidate.id === entry.id) === index);
                    await placeCache.rememberPlace(assetId, resolvedPlace, creators);
                    if (cacheStatus !== 'write-failed') cacheStatus = 'saved';
                } catch (error) {
                    if (operationSignal.aborted) throw operationSignal.reason;
                    cacheStatus = 'write-failed';
                    logger.error('[vercel-spoofer] Neon Place ID cache write failed:', error.message);
                }
            }
            return {
                assetId,
                body: result.body,
                filename: safeFilename(result.headers['x-asset-filename'], `${assetId}.bin`),
                headers: result.headers,
            };
        };
        const downloadAsset = async (assetId, enforceTotalSize = false) => {
            for (let attempt = 1; attempt <= MAX_ASSET_DOWNLOAD_ATTEMPTS; attempt += 1) {
                try {
                    const asset = await performDownloadAsset(assetId, enforceTotalSize);
                    successfulAssets += 1;
                    return asset;
                } catch (error) {
                    if (operationSignal.aborted) throw operationSignal.reason;
                    const failure = error instanceof Error ? error : new Error(String(error));
                    if (!shouldRetryAssetDownload(failure) || attempt === MAX_ASSET_DOWNLOAD_ATTEMPTS) {
                        failedAssets += 1;
                        failure.attempts = attempt;
                        throw failure;
                    }
                    logger.warn?.(
                        `[vercel-spoofer] Asset download attempt ${attempt}/${MAX_ASSET_DOWNLOAD_ATTEMPTS} failed; retrying.`,
                    );
                }
            }
        };
        try {
            recentHints = await placeCache.getRecentPlaceHints();
            if (body.responseFormat === 'individual') {
                try {
                    return await streamIndividualAssets(
                        res,
                        assetIds,
                        (assetId) => downloadAsset(assetId, true),
                        () => cacheStatus,
                        persistActivity,
                        logger,
                    );
                } catch (error) {
                    if (operationSignal.aborted) return;
                    if (!res.headersSent) {
                        return sendJson(res, 500, { error: 'Could not stream the individual asset files.' });
                    }
                    logger.error('[vercel-spoofer] Individual asset response stream failed:', error.message);
                    if (!res.writableEnded) res.end();
                    return;
                } finally {
                    await persistActivity();
                }
            }
            downloaded = await mapWithConcurrency(
                assetIds,
                ASSET_DOWNLOAD_CONCURRENCY,
                (assetId) => downloadAsset(assetId, true),
            );
        } catch (error) {
            await persistActivity();
            if (operationSignal.aborted || res.destroyed) {
                logger.info('[vercel-spoofer] Download cancelled after the client disconnected.');
                return;
            }
            if (error instanceof DownloadResponseError) {
                if (error.jsonPayload) return sendJson(res, error.statusCode, error.jsonPayload);
                res.writeHead(error.statusCode, {
                    'content-type': error.headers['content-type'] || 'application/json; charset=utf-8',
                    'cache-control': 'no-store',
                    'x-content-type-options': 'nosniff',
                });
                return res.end(error.body ?? undefined);
            }
            logger.error('[vercel-spoofer] Download request failed:', error.message);
            return sendJson(res, 502, { error: 'The authorized Roblox download could not be completed.' });
        }

        await persistActivity();
        const asset = downloaded[0];
        res.writeHead(200, {
            'content-type': asset.headers['content-type'] || 'application/octet-stream',
            'content-disposition': asset.headers['content-disposition'] || 'attachment; filename="asset.bin"',
            'content-length': asset.body.length,
            'cache-control': 'private, no-store',
            'x-content-type-options': 'nosniff',
            'x-place-cache': cacheStatus,
        });
        return res.end(asset.body);
    };
}

let defaultHandler;
module.exports = async function vercelDownload(req, res) {
    if (!defaultHandler) {
        const databaseConnected = isDatabaseConfigured();
        const placeCache = databaseConnected ? createNeonPlaceCache() : null;
        const { createLiveStatusStore } = require('../pipeline/live-status');
        const statusStore = databaseConnected ? createLiveStatusStore() : null;
        defaultHandler = createDownloadHandler({
            placeCache,
            recordActivity: statusStore
                ? (s, f) => statusStore.recordActivity(s, f)
                : async () => {},
            logger: console,
        });
    }
    return defaultHandler(req, res);
};
module.exports.createDownloadHandler = createDownloadHandler;
module.exports.parseIds = parseIds;
module.exports.parseHints = parseHints;
module.exports.createLocalRateLimiter = createLocalRateLimiter;
module.exports.consumeLocalRateLimit = consumeLocalRateLimit;
module.exports.isDatabaseConfigured = isDatabaseConfigured;
module.exports.MAX_ASSETS = MAX_ASSETS;
module.exports.MAX_STREAMED_ASSETS = MAX_STREAMED_ASSETS;
module.exports.config = {
    api: {
        bodyParser: { sizeLimit: '64kb' },
    },
};
