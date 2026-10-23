'use strict';

const { sendJson, sameOrigin } = require('./_helpers');
const { isAccessAuthorized } = require('../pipeline/access-token');
const { createLiveStatusStore } = require('../pipeline/live-status');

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
