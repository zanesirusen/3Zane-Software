'use strict';

const { sendJson, sameOrigin, getClientIp } = require('./_helpers');
const { consumeLocalRateLimit } = require('./download');
const { isAccessAuthorized } = require('../pipeline/access-token');

const MAX_INSPECT_ASSETS = 25;
const METADATA_CONCURRENCY = 12;

function validIds(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > MAX_INSPECT_ASSETS) return null;
    const ids = [];
    const seen = new Set();
    for (const id of value) {
        const normalized = typeof id === 'string' ? id.trim() : '';
        if (!/^\d{1,20}$/.test(normalized)) return null;
        if (!seen.has(normalized)) {
            seen.add(normalized);
            ids.push(normalized);
        }
    }
    return ids.length ? ids : null;
}

async function inspectIds(ids, getAssetMetadata, signal) {
    const assets = new Array(ids.length);
    let nextIndex = 0;
    const worker = async () => {
        while (nextIndex < ids.length) {
            if (signal?.aborted) throw signal.reason;
            const index = nextIndex;
            nextIndex += 1;
            assets[index] = {
                assetId: ids[index],
                metadata: await getAssetMetadata(ids[index], { signal }),
            };
        }
    };
    await Promise.all(Array.from({ length: Math.min(METADATA_CONCURRENCY, ids.length) }, worker));
    return assets;
}

function createInspectHandler({
    getAssetMetadata,
    consumeRateLimit = consumeLocalRateLimit,
    verifyAccess = isAccessAuthorized,
    logger = console,
} = {}) {
    return async function inspect(req, res) {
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
        let rate;
        try {
            rate = await consumeRateLimit(getClientIp(req));
        } catch (error) {
            logger.error('[vercel-spoofer] Metadata rate limit failed:', error.message);
            return sendJson(res, 503, { error: 'Metadata inspection is temporarily unavailable.' });
        }
        if (!rate.allowed) {
            return sendJson(res, 429, { error: 'Too many metadata requests. Try again shortly.' }, {
                'retry-after': String(rate.retryAfterSeconds),
            });
        }

        const ids = validIds(req.body?.assetIds);
        if (!ids) return sendJson(res, 400, { error: `assetIds must contain 1-${MAX_INSPECT_ASSETS} numeric IDs.` });
        if (typeof getAssetMetadata !== 'function') {
            return sendJson(res, 503, { error: 'Metadata inspection is not configured.' });
        }

        const operationController = new AbortController();
        res.once?.('close', () => {
            if (!res.writableFinished && !operationController.signal.aborted) {
                operationController.abort(new DOMException('Client disconnected during metadata inspection.', 'AbortError'));
            }
        });
        try {
            const assets = await inspectIds(ids, getAssetMetadata, operationController.signal);
            return sendJson(res, 200, { assets });
        } catch (error) {
            if (operationController.signal.aborted || res.destroyed) {
                logger.info('[vercel-spoofer] Metadata inspection cancelled after the client disconnected.');
                return;
            }
            logger.error('[vercel-spoofer] Metadata inspection failed:', error.message);
            return sendJson(res, 502, { error: 'Roblox asset metadata could not be read.' });
        }
    };
}

let defaultHandler;
module.exports = async function inspectRobloxAssets(req, res) {
    if (!defaultHandler) {
        defaultHandler = createInspectHandler({
            getAssetMetadata: async (assetId, options) => {
                const reader = await import('../pipeline/asset-reader/service.mjs');
                return reader.getAssetMetadataForServerless(assetId, options);
            },
            logger: console,
        });
    }
    return defaultHandler(req, res);
};
module.exports.createInspectHandler = createInspectHandler;
module.exports.validIds = validIds;
module.exports.inspectIds = inspectIds;
module.exports.MAX_INSPECT_ASSETS = MAX_INSPECT_ASSETS;
module.exports.config = {
    api: {
        bodyParser: { sizeLimit: '64kb' },
    },
};
