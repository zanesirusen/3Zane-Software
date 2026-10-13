'use strict';

const { pipeline } = require('node:stream/promises');
const { get } = require('@vercel/blob');

const UPDATE_FILES = new Map([
    ['latest.yml', 'text/yaml; charset=utf-8'],
    ['3Zane-Asset-Downloader-Setup.exe', 'application/octet-stream'],
]);

function sendJson(res, statusCode, body) {
    const payload = Buffer.from(JSON.stringify(body));
    res.writeHead(statusCode, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': payload.length,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
    });
    res.end(payload);
}

function createDesktopUpdateHandler({
    getBlob = get,
    readWriteToken = () => process.env.BLOB_READ_WRITE_TOKEN || '',
    logger = console,
} = {}) {
    return async function desktopUpdates(req, res) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.setHeader?.('allow', 'GET, HEAD');
            return sendJson(res, 405, { error: 'Method not allowed.' });
        }

        const path = Array.isArray(req.query?.path) ? req.query.path.join('/') : req.query?.path;
        const contentType = UPDATE_FILES.get(path);
        if (!contentType) return sendJson(res, 404, { error: 'Update file not found.' });

        try {
            const options = { access: 'private', useCache: false };
            const token = readWriteToken();
            if (token) options.token = token;
            const blob = await getBlob(`desktop-updates/${path}`, {
                ...options,
            });
            if (!blob) return sendJson(res, 404, { error: 'Update file not found.' });

            res.writeHead(200, {
                'content-type': contentType,
                'cache-control': 'public, max-age=60, must-revalidate',
                'x-content-type-options': 'nosniff',
                ...(Number.isSafeInteger(blob.blob?.size) && blob.blob.size >= 0
                    ? { 'content-length': String(blob.blob.size) }
                    : {}),
            });
            if (req.method === 'HEAD') return res.end();
            await pipeline(blob.stream, res);
        } catch (error) {
            logger.error('[desktop-updates] Private Blob request failed:', error.message);
            if (!res.headersSent) return sendJson(res, 502, { error: 'Update service is temporarily unavailable.' });
            if (!res.destroyed) res.destroy(error);
        }
    };
}

module.exports = createDesktopUpdateHandler();
module.exports.createDesktopUpdateHandler = createDesktopUpdateHandler;
