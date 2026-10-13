'use strict';

const assert = require('node:assert/strict');
const { Readable, Writable } = require('node:stream');
const test = require('node:test');
const { createDesktopUpdateHandler } = require('../api/desktop-updates/[...path]');

class MockResponse extends Writable {
    constructor() {
        super();
        this.chunks = [];
        this.headers = {};
        this.headersSent = false;
    }

    setHeader(name, value) {
        this.headers[name] = value;
    }

    writeHead(statusCode, headers) {
        this.statusCode = statusCode;
        Object.assign(this.headers, headers);
        this.headersSent = true;
    }

    _write(chunk, encoding, callback) {
        this.chunks.push(Buffer.from(chunk));
        callback();
    }
}

test('serves only allowlisted update files from private Blob storage', async () => {
    const calls = [];
    const response = new MockResponse();
    const handler = createDesktopUpdateHandler({
        readWriteToken: () => 'test-read-write-token',
        getBlob: async (pathname, options) => {
            calls.push({ pathname, options });
            return {
                stream: Readable.from(Buffer.from('version: 1.0.1\n')),
                blob: { size: 15 },
            };
        },
    });

    await handler({ method: 'GET', query: { path: ['latest.yml'] } }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['content-type'], 'text/yaml; charset=utf-8');
    assert.equal(response.headers['content-length'], '15');
    assert.equal(Buffer.concat(response.chunks).toString(), 'version: 1.0.1\n');
    assert.deepEqual(calls, [{
        pathname: 'desktop-updates/latest.yml',
        options: {
            access: 'private',
            useCache: false,
            token: 'test-read-write-token',
        },
    }]);
});

test('rejects unsupported update paths and methods', async () => {
    let blobReads = 0;
    const handler = createDesktopUpdateHandler({
        getBlob: async () => {
            blobReads += 1;
            return null;
        },
    });
    const invalidPathResponse = new MockResponse();
    await handler({ method: 'GET', query: { path: '../secret' } }, invalidPathResponse);
    assert.equal(invalidPathResponse.statusCode, 404);
    assert.equal(blobReads, 0);

    const methodResponse = new MockResponse();
    await handler({ method: 'POST', query: { path: 'latest.yml' } }, methodResponse);
    assert.equal(methodResponse.statusCode, 405);
    assert.equal(methodResponse.headers.allow, 'GET, HEAD');
    assert.equal(blobReads, 0);
});
