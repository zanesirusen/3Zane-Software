'use strict';

/**
 * Shared HTTP helpers used by all API route handlers.
 * Centralizes duplicated sendJson, sameOrigin, and getClientIp logic.
 */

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

function sameOrigin(req) {
    const origin = req.headers?.origin;
    if (!origin) return true;
    try {
        return new URL(origin).host.toLowerCase() === String(req.headers?.host || '').toLowerCase();
    } catch {
        return false;
    }
}

function getClientIp(req) {
    const realIp = req.headers['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0].trim();
    return req.socket?.remoteAddress || 'unknown';
}

module.exports = { sendJson, sameOrigin, getClientIp };
