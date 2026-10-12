'use strict';

const { consumeLocalRateLimit } = require('./download');

const MAX_ASSETS = 5;

function sendJson(res, status, body) {
    const payload = Buffer.from(JSON.stringify(body));
    res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': payload.length,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
    });
    res.end(payload);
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

function validIds(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > MAX_ASSETS) return null;
    const ids = [];
    for (const id of value) {
        const normalized = typeof id === 'string' ? id.trim() : '';
        if (!/^\d{1,30}$/.test(normalized)) return null;
        if (!ids.includes(normalized)) ids.push(normalized);
    }
    return ids.length ? ids : null;
}

function createInspectHandler({
    getAssetMetadata,
    consumeRateLimit = consumeLocalRateLimit,
    logger = console,
} = {}) {
    return async function inspect(req, res) {
        res.setHeader?.('x-content-type-options', 'nosniff');
        if (req.method !== 'POST') {
            res.setHeader?.('allow', 'POST');
            return sendJson(res, 405, { error: 'Method not allowed.' });
        }
        if (!sameOrigin(req)) return sendJson(res, 403, { error: 'Browser origin is not allowed.' });
        const ip = req.headers['x-real-ip']
            || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
            || req.socket?.remoteAddress
            || 'unknown';
        let rate;
        try {
            rate = await consumeRateLimit(ip);
        } catch (error) {
            logger.error('[vercel-spoofer] Metadata rate limit failed:', error.message);
            return sendJson(res, 503, { error: 'Metadata inspection is temporarily unavailable.' });
        }
        if (!rate.allowed) {
            return sendJson(res, 429, { error: 'Too many metadata requests. Try again shortly.' });
        }

        const ids = validIds(req.body?.assetIds);
        if (!ids) return sendJson(res, 400, { error: `assetIds must contain 1-${MAX_ASSETS} numeric IDs.` });
        if (typeof getAssetMetadata !== 'function') {
            return sendJson(res, 503, { error: 'Metadata inspection is not configured.' });
        }

        try {
            const assets = await Promise.all(ids.map(async (assetId) => ({
                assetId,
                metadata: await getAssetMetadata(assetId),
            })));
            return sendJson(res, 200, { assets });
        } catch (error) {
            logger.error('[vercel-spoofer] Metadata inspection failed:', error.message);
            return sendJson(res, 502, { error: 'Roblox asset metadata could not be read.' });
        }
    };
}

let defaultHandler;
module.exports = async function inspectRobloxAssets(req, res) {
    if (!defaultHandler) {
        defaultHandler = createInspectHandler({
            getAssetMetadata: async (assetId) => {
                const reader = await import('../pipeline/asset-reader/service.mjs');
                return reader.getAssetMetadataForServerless(assetId);
            },
            logger: console,
        });
    }
    return defaultHandler(req, res);
};
module.exports.createInspectHandler = createInspectHandler;
module.exports.validIds = validIds;
module.exports.config = {
    api: {
        bodyParser: { sizeLimit: '32kb' },
    },
};
