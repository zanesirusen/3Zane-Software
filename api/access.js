'use strict';

const crypto = require('node:crypto');
const { createLocalRateLimiter } = require('./download');
const { getBearerToken, signAccessToken, verifyAccessToken } = require('../pipeline/access-token');

const consumeAccessRateLimit = createLocalRateLimiter({
    windowMs: 15 * 60_000,
    maxRequests: 10,
});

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

function secureEquals(left, right) {
    const leftHash = crypto.createHash('sha256').update(left).digest();
    const rightHash = crypto.createHash('sha256').update(right).digest();
    return crypto.timingSafeEqual(leftHash, rightHash);
}

function createAccessHandler({
    accessKey = () => process.env.DASHBOARD_ACCESS_KEY || '',
    tokenSecret = () => process.env.DASHBOARD_TOKEN_SECRET || '',
    consumeRateLimit = consumeAccessRateLimit,
    now = Date.now,
    logger = console,
} = {}) {
    return async function access(req, res) {
        res.setHeader?.('cache-control', 'no-store');
        res.setHeader?.('x-content-type-options', 'nosniff');
        if (req.method !== 'GET' && req.method !== 'POST') {
            res.setHeader?.('allow', 'GET, POST');
            return sendJson(res, 405, { error: 'Method not allowed.' });
        }
        if (!sameOrigin(req)) return sendJson(res, 403, { error: 'Browser origin is not allowed.' });

        const configuredAccessKey = accessKey();
        const configuredTokenSecret = tokenSecret();
        if (!configuredAccessKey || Buffer.byteLength(configuredTokenSecret) < 32) {
            return sendJson(res, 503, { error: 'Dashboard access is not configured on the server.' });
        }

        if (req.method === 'GET') {
            const token = getBearerToken(req.headers.authorization);
            if (!verifyAccessToken(token, configuredTokenSecret, now())) {
                return sendJson(res, 401, { error: 'Access session is invalid or expired.' }, {
                    'www-authenticate': 'Bearer',
                });
            }
            return sendJson(res, 200, { valid: true });
        }

        let rate;
        try {
            const ip = req.headers['x-real-ip']
                || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
                || req.socket?.remoteAddress
                || 'unknown';
            rate = await consumeRateLimit(ip);
        } catch (error) {
            logger.error('[dashboard-access] Rate limit check failed:', error.message);
            return sendJson(res, 503, { error: 'Access verification is temporarily unavailable.' });
        }
        if (!rate.allowed) {
            return sendJson(res, 429, { error: 'Too many access attempts. Try again later.' }, {
                'retry-after': String(rate.retryAfterSeconds),
            });
        }

        const submittedKey = typeof req.body?.key === 'string' ? req.body.key : '';
        if (!submittedKey || submittedKey.length > 256
            || !secureEquals(submittedKey, configuredAccessKey)) {
            return sendJson(res, 401, { error: 'The access key is incorrect.' });
        }

        return sendJson(res, 200, {
            accessToken: signAccessToken(configuredTokenSecret, now()),
        });
    };
}

module.exports = createAccessHandler();
module.exports.createAccessHandler = createAccessHandler;
module.exports.config = {
    api: {
        bodyParser: { sizeLimit: '4kb' },
    },
};
