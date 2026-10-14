'use strict';

const { isAccessAuthorized } = require('../pipeline/access-token');
const { createLiveStatusStore } = require('../pipeline/live-status');

function sendJson(res, statusCode, body, extraHeaders = {}) {
    const payload = Buffer.from(JSON.stringify(body));
    res.writeHead(statusCode, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': payload.length,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        ...extraHeaders,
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

function createStatusHandler({
    statusStore,
    verifyAccess = isAccessAuthorized,
    logger = console,
} = {}) {
    if (!statusStore || typeof statusStore.getSnapshot !== 'function') {
        throw new TypeError('A live status store is required.');
    }
    return async function status(req, res) {
        res.setHeader?.('cache-control', 'no-store');
        res.setHeader?.('x-content-type-options', 'nosniff');
        if (req.method !== 'GET') {
            res.setHeader?.('allow', 'GET');
            return sendJson(res, 405, { error: 'Method not allowed.' });
        }
        if (!sameOrigin(req)) return sendJson(res, 403, { error: 'Browser origin is not allowed.' });
        if (!verifyAccess(req)) {
            return sendJson(res, 401, { error: 'Enter a valid dashboard access key to continue.' }, {
                'www-authenticate': 'Bearer',
            });
        }
        try {
            return sendJson(res, 200, await statusStore.getSnapshot());
        } catch (error) {
            logger.error('[live-status] Could not read shared activity:', error.message);
            return sendJson(res, 503, { error: 'Live status is temporarily unavailable.' });
        }
    };
}

let defaultHandler;
module.exports = async function getLiveStatus(req, res) {
    if (!defaultHandler) {
        defaultHandler = createStatusHandler({
            statusStore: createLiveStatusStore(),
            logger: console,
        });
    }
    return defaultHandler(req, res);
};
module.exports.createStatusHandler = createStatusHandler;
