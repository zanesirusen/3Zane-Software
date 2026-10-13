'use strict';

const crypto = require('node:crypto');
const archiver = require('archiver');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { createVercelBlobPlaceCache } = require('../pipeline/vercel-blob-cache');
const { getHostname, verifyTurnstileToken } = require('./turnstile');

const MAX_ASSETS = 1000;
const MAX_COOKIE_LENGTH = 4096;
const MAX_CLIENT_PLACE_HINTS = 10;
const MAX_CACHED_PLACE_HINTS_PER_REQUEST = 50;
const ASSET_DOWNLOAD_CONCURRENCY = 4;
const MAX_TOTAL_BYTES = 128 * 1024 * 1024;
const MAX_SINGLE_ASSET_BYTES = 64 * 1024 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const localRateLimits = new Map();
let rateLimitCallCount = 0;

class DownloadResponseError extends Error {
    constructor(statusCode, body, headers = {}, jsonPayload = null) {
        super('The download could not be completed.');
        this.statusCode = statusCode;
        this.body = body;
        this.headers = headers;
        this.jsonPayload = jsonPayload;
    }
}

function sendJson(res, status, body, extraHeaders = {}) {
    if (res.headersSent) return;
    const payload = Buffer.from(JSON.stringify(body));
    res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': payload.length,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        ...extraHeaders,
    });
    res.end(payload);
}

function getRequestBody(req) {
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
        if (!/^\d{1,30}$/.test(id)) return null;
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
        || value.some((id) => typeof id !== 'string' || !/^\d{1,30}$/.test(id))) return null;
    return [...new Set(value)];
}

function safeFilename(value, fallback) {
    const clean = String(value || fallback)
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
        .replace(/^\.+/, '')
        .trim()
        .slice(0, 150);
    return clean || fallback;
}

function getClientIp(req) {
    const realIp = req.headers['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0].trim();
    return req.socket?.remoteAddress || 'unknown';
}

function sameOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return true;
    try {
        return new URL(origin).host.toLowerCase() === String(req.headers.host || '').toLowerCase();
    } catch {
        return false;
    }
}

function consumeLocalRateLimit(ip, now = Date.now()) {
    rateLimitCallCount += 1;
    if (rateLimitCallCount % 256 === 0) {
        for (const [key, timestamps] of localRateLimits) {
            if (!timestamps.some((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS)) {
                localRateLimits.delete(key);
            }
        }
    }
    const fingerprint = crypto.createHash('sha256').update(String(ip || 'unknown')).digest('hex');
    const active = (localRateLimits.get(fingerprint) || []).filter((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS);
    if (active.length >= RATE_LIMIT_MAX_REQUESTS) {
        localRateLimits.set(fingerprint, active);
        return {
            allowed: false,
            retryAfterSeconds: Math.max(1, Math.ceil((active[0] + RATE_LIMIT_WINDOW_MS - now) / 1000)),
        };
    }
    active.push(now);
    localRateLimits.set(fingerprint, active);
    return { allowed: true };
}

function isBlobConfigured(env = process.env) {
    return Boolean(
        (env.BLOB_STORE_ID && env.VERCEL_OIDC_TOKEN)
        || env.BLOB_READ_WRITE_TOKEN,
    );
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

function streamArchive(res, assets, cacheStatus, archiveFactory = archiver) {
    return new Promise((resolve, reject) => {
        const archive = archiveFactory('zip', { zlib: { level: 0 } });
        let settled = false;
        const finish = (error) => {
            if (settled) return;
            settled = true;
            if (error) reject(error);
            else resolve();
        };
        archive.once('error', finish);
        res.once('finish', () => finish());
        res.once('close', () => {
            if (!res.writableFinished) {
                archive.abort();
                finish(new Error('Client disconnected during archive streaming.'));
            }
        });
        res.writeHead(200, {
            'content-type': 'application/zip',
            'content-disposition': 'attachment; filename="roblox-assets.zip"',
            'cache-control': 'private, no-store',
            'x-content-type-options': 'nosniff',
            'x-place-cache': cacheStatus,
        });
        archive.pipe(res);
        for (const asset of assets) archive.append(asset.body, { name: asset.filename });
        void archive.finalize().catch(finish);
    });
}

async function streamIndividualAssets(res, assets, cacheStatus) {
    const frames = [Buffer.from('3ZANE-ASSETS/1\n')];
    for (const asset of assets) {
        frames.push(Buffer.from(`${JSON.stringify({
            assetId: asset.assetId,
            filename: asset.filename,
            contentType: asset.headers['content-type'] || 'application/octet-stream',
            size: asset.body.length,
        })}\n`));
        frames.push(asset.body);
    }

    res.writeHead(200, {
        'content-type': 'application/x-3zane-assets',
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
        'x-place-cache': cacheStatus,
    });
    await pipeline(Readable.from(frames), res);
}

function createDownloadHandler({
    serverApiKey = process.env.SPOOFER_API_KEY || '',
    turnstileSecret = process.env.TURNSTILE_SECRET_KEY || '',
    placeCache = null,
    consumeRateLimit = consumeLocalRateLimit,
    verifyTurnstile = verifyTurnstileToken,
    processAsset = null,
    getAssetMetadata = null,
    logger = console,
    archiveFactory = archiver,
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
        : async (assetId) => {
            const reader = await loadAssetReader();
            return reader.getAssetMetadataForServerless(assetId);
        });

    return async function download(req, res) {
        res.setHeader?.('x-content-type-options', 'nosniff');
        if (req.method !== 'POST') {
            res.setHeader?.('allow', 'POST');
            return sendJson(res, 405, { error: 'Method not allowed.' });
        }
        if (!sameOrigin(req)) return sendJson(res, 403, { error: 'Browser origin is not allowed.' });
        if (!serverApiKey) return sendJson(res, 503, { error: 'SPOOFER_API_KEY is not configured.' });
        if (!turnstileSecret) return sendJson(res, 503, { error: 'TURNSTILE_SECRET_KEY is not configured.' });
        if (!placeCache) return sendJson(res, 503, { error: 'A connected private Vercel Blob store is required.' });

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
            return sendJson(res, 400, { error: 'responseFormat must be "individual" when provided.' });
        }
        const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken.trim() : '';
        if (!turnstileToken || turnstileToken.length > 2048) {
            return sendJson(res, 400, { error: 'Complete the security check before downloading.' });
        }
        const assetIds = parseIds(body.assetIds, MAX_ASSETS);
        if (!assetIds) return sendJson(res, 400, { error: `assetIds must contain 1-${MAX_ASSETS} numeric IDs.` });
        const placeIdHints = parseHints(body.placeIdHints);
        if (!placeIdHints) return sendJson(res, 400, { error: 'placeIdHints must contain at most 10 numeric string IDs.' });
        const placeId = body.placeId === undefined || body.placeId === ''
            ? ''
            : typeof body.placeId === 'string' && /^\d{1,30}$/.test(body.placeId) ? body.placeId : null;
        if (placeId === null) return sendJson(res, 400, { error: 'placeId must be a numeric string.' });
        const cookie = req.headers['x-roblox-cookie'];
        if (typeof cookie !== 'string' || !cookie.trim() || cookie.length > MAX_COOKIE_LENGTH || /[\r\n]/.test(cookie)) {
            return sendJson(res, 400, { error: 'Send your own Roblox .ROBLOSECURITY value in X-Roblox-Cookie.' });
        }
        if (placeId && assetIds.length > 1) {
            return sendJson(res, 400, { error: 'A single Place ID cannot be applied to a multi-asset download.' });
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

        let downloaded;
        let totalBytes = 0;
        let cacheStatus = 'not-applicable';
        try {
            const recentHints = placeCache ? await placeCache.getRecentPlaceHints() : [];
            const learnedPlaceHints = [];
            downloaded = await mapWithConcurrency(assetIds, ASSET_DOWNLOAD_CONCURRENCY, async (assetId) => {
                const [assetMetadata, sharedHints] = await Promise.all([
                    resolveAssetMetadata(assetId),
                    placeCache ? placeCache.getPlaceHints(assetId) : Promise.resolve([]),
                ]);
                const creator = assetMetadata?.creator;
                const creatorType = creator?.type;
                const creatorId = creatorType === 'Group'
                    ? creator.targetId || creator.id
                    : creatorType === 'User' ? creator.id : null;
                const creatorHints = creatorId && placeCache?.getCreatorPlaceHints
                    ? await placeCache.getCreatorPlaceHints(creatorType, creatorId)
                    : [];
                const combinedHints = [...new Set([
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
                    ...(assetMetadata ? { assetDetails: assetMetadata } : {}),
                });
                if (result.statusCode < 200 || result.statusCode >= 300) {
                    throw new DownloadResponseError(result.statusCode, result.body, result.headers);
                }
                if (result.body.length > MAX_SINGLE_ASSET_BYTES
                    || totalBytes + result.body.length > MAX_TOTAL_BYTES) {
                    throw new DownloadResponseError(413, null, {}, {
                        error: 'The download exceeds the serverless size limit.',
                    });
                }
                totalBytes += result.body.length;
                const resolvedPlace = result.headers['x-place-id'] || '';
                if (placeCache && resolvedPlace && /^\d{1,30}$/.test(resolvedPlace)) {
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
                        cacheStatus = 'write-failed';
                        logger.error('[vercel-spoofer] Vercel Blob Place ID cache write failed:', error.message);
                    }
                }
                return {
                    assetId,
                    body: result.body,
                    filename: safeFilename(result.headers['x-asset-filename'], `${assetId}.bin`),
                    headers: result.headers,
                };
            });
        } catch (error) {
            if (error instanceof DownloadResponseError) {
                if (error.jsonPayload) return sendJson(res, error.statusCode, error.jsonPayload);
                res.writeHead(error.statusCode, {
                    'content-type': error.headers['content-type'] || 'application/json; charset=utf-8',
                    'cache-control': 'no-store',
                    'x-content-type-options': 'nosniff',
                });
                return res.end(error.body);
            }
            logger.error('[vercel-spoofer] Download request failed:', error.message);
            return sendJson(res, 502, { error: 'The authorized Roblox download could not be completed.' });
        }

        if (downloaded.length === 1) {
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
        }
        if (body.responseFormat === 'individual') {
            try {
                return await streamIndividualAssets(res, downloaded, cacheStatus);
            } catch (error) {
                if (!res.headersSent) return sendJson(res, 500, { error: 'Could not stream the individual asset files.' });
                logger.error('[vercel-spoofer] Individual asset response stream failed:', error.message);
                if (!res.writableEnded) res.end();
                return;
            }
        }
        try {
            return await streamArchive(res, downloaded, cacheStatus, archiveFactory);
        } catch (error) {
            if (!res.headersSent) return sendJson(res, 500, { error: 'Could not create the in-memory download archive.' });
            logger.error('[vercel-spoofer] Archive stream failed:', error.message);
            if (!res.destroyed) res.destroy(error);
        }
    };
}

let defaultHandler;
module.exports = async function vercelDownload(req, res) {
    if (!defaultHandler) {
        const blobConnected = isBlobConfigured();
        const placeCache = blobConnected ? createVercelBlobPlaceCache() : null;
        defaultHandler = createDownloadHandler({ placeCache, logger: console });
    }
    return defaultHandler(req, res);
};
module.exports.createDownloadHandler = createDownloadHandler;
module.exports.parseIds = parseIds;
module.exports.parseHints = parseHints;
module.exports.consumeLocalRateLimit = consumeLocalRateLimit;
module.exports.isBlobConfigured = isBlobConfigured;
module.exports.config = {
    api: {
        bodyParser: { sizeLimit: '64kb' },
    },
};
