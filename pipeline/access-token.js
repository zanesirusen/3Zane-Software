'use strict';

const crypto = require('node:crypto');

const ACCESS_TOKEN_AUDIENCE = '3zane-dashboard';
const ACCESS_TOKEN_TTL_SECONDS = 100 * 365 * 24 * 60 * 60;

function signAccessToken(tokenSecret, now = Date.now()) {
    const issuedAt = Math.floor(now / 1000);
    const payload = Buffer.from(JSON.stringify({
        aud: ACCESS_TOKEN_AUDIENCE,
        exp: issuedAt + ACCESS_TOKEN_TTL_SECONDS,
        iat: issuedAt,
    })).toString('base64url');
    const signature = crypto.createHmac('sha256', tokenSecret).update(payload).digest('base64url');
    return `${payload}.${signature}`;
}

function verifyAccessToken(token, tokenSecret, now = Date.now()) {
    if (typeof token !== 'string' || token.length > 2048 || !tokenSecret) return false;
    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return false;

    const expectedSignature = crypto.createHmac('sha256', tokenSecret)
        .update(parts[0])
        .digest();
    let receivedSignature;
    try {
        receivedSignature = Buffer.from(parts[1], 'base64url');
    } catch {
        return false;
    }
    if (receivedSignature.length !== expectedSignature.length
        || !crypto.timingSafeEqual(receivedSignature, expectedSignature)) return false;

    try {
        const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
        const nowSeconds = Math.floor(now / 1000);
        return payload?.aud === ACCESS_TOKEN_AUDIENCE
            && Number.isSafeInteger(payload.iat)
            && payload.iat <= nowSeconds
            && Number.isSafeInteger(payload.exp)
            && payload.exp > nowSeconds
            && payload.exp - payload.iat <= ACCESS_TOKEN_TTL_SECONDS;
    } catch {
        return false;
    }
}

function getBearerToken(header) {
    if (typeof header !== 'string') return '';
    const match = /^Bearer ([A-Za-z0-9_.-]{1,2048})$/.exec(header);
    return match?.[1] || '';
}

function isAccessAuthorized(req, tokenSecret = process.env.DASHBOARD_TOKEN_SECRET || '') {
    return verifyAccessToken(getBearerToken(req.headers?.authorization), tokenSecret);
}

module.exports = {
    ACCESS_TOKEN_TTL_SECONDS,
    getBearerToken,
    isAccessAuthorized,
    signAccessToken,
    verifyAccessToken,
};
