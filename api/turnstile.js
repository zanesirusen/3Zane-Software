'use strict';

const { sameOrigin } = require('./_helpers');

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function getHostname(hostHeader) {
    if (typeof hostHeader !== 'string' || !hostHeader.trim()) return '';
    try {
        return new URL(`https://${hostHeader}`).hostname.toLowerCase();
    } catch {
        return '';
    }
}

async function verifyTurnstileToken({ secret, token, remoteIp, fetchImpl = fetch }) {
    const body = new URLSearchParams({ secret, response: token });
    if (remoteIp) body.set('remoteip', remoteIp);
    const response = await fetchImpl(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Turnstile verification returned HTTP ${response.status}.`);
    return response.json();
}

function createTurnstileConfigHandler({ siteKey = process.env.TURNSTILE_SITE_KEY || '' } = {}) {
    return function turnstileConfig(req, res) {
        res.setHeader?.('cache-control', 'no-store');
        res.setHeader?.('x-content-type-options', 'nosniff');
        if (req.method !== 'GET') {
            res.setHeader?.('allow', 'GET');
            res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' });
            return res.end(JSON.stringify({ error: 'Method not allowed.' }));
        }
        if (!sameOrigin(req)) {
            res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' });
            return res.end(JSON.stringify({ error: 'Browser origin is not allowed.' }));
        }
        if (!siteKey) {
            res.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
            return res.end(JSON.stringify({ error: 'Turnstile is not configured.' }));
        }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ siteKey }));
    };
}

module.exports = {
    createTurnstileConfigHandler,
    getHostname,
    verifyTurnstileToken,
};
