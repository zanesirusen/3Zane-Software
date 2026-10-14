'use strict';

const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const test = require('node:test');
const { createStatusHandler } = require('../api/status');
const { createLiveStatusStore } = require('../pipeline/live-status');

function createResponse() {
    const chunks = [];
    const response = new Writable({
        write(chunk, _encoding, callback) {
            chunks.push(Buffer.from(chunk));
            callback();
        },
    });
    response.headers = {};
    response.writeHead = function writeHead(statusCode, headers = {}) {
        this.statusCode = statusCode;
        Object.assign(this.headers, headers);
        return this;
    };
    response.setHeader = function setHeader(name, value) {
        this.headers[String(name).toLowerCase()] = value;
    };
    response.body = () => JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return response;
}

function createMockNeon() {
    const calls = [];
    const totals = { success: 0, failed: 0, updatedAt: null };
    const activity = [];
    let sequence = 0;
    const client = {
        async query(statement, params = []) {
            calls.push({ statement, params });
            if (statement.includes('CREATE TABLE IF NOT EXISTS')) return [];
            if (statement.includes('WITH updated AS')) {
                const [success, failed] = params;
                totals.success += success;
                totals.failed += failed;
                totals.updatedAt = new Date(1_800_000_000_000 + sequence * 1000).toISOString();
                sequence += 1;
                activity.push({ success: String(success), failed: String(failed), at: totals.updatedAt });
                return [];
            }
            if (statement.includes('DELETE FROM live_status_activity')) {
                const [limit] = params;
                activity.splice(0, Math.max(0, activity.length - limit));
                return [];
            }
            if (statement.includes('FROM live_status_totals')) {
                return totals.updatedAt ? [{
                    success_count: String(totals.success),
                    failure_count: String(totals.failed),
                    updated_at: totals.updatedAt,
                }] : [];
            }
            if (statement.includes('FROM live_status_activity')) {
                const [limit] = params;
                return activity.slice(-limit).reverse().map((entry) => ({
                    success_count: entry.success,
                    failure_count: entry.failed,
                    created_at: entry.at,
                }));
            }
            throw new Error(`Unexpected Neon query: ${statement}`);
        },
    };
    return { client, calls };
}

test('stores only aggregate success and failure counts with generic activity', async () => {
    const mock = createMockNeon();
    const store = createLiveStatusStore({
        connectionString: () => 'postgresql://test',
        createClient: () => mock.client,
    });

    await store.recordActivity(3, 1);
    await store.recordActivity(2, 0);

    assert.deepEqual(await store.getSnapshot(), {
        success: '5',
        failed: '1',
        updatedAt: new Date(1_800_000_001_000).toISOString(),
        recentActivity: [
            { success: '2', failed: '0', at: new Date(1_800_000_001_000).toISOString() },
            { success: '3', failed: '1', at: new Date(1_800_000_000_000).toISOString() },
        ],
    });
    assert.ok(mock.calls.every(({ statement }) => !/cookie|asset.?id|ip.?address|user.?id/i.test(statement)));
    await store.recordActivity(0, 0);
    assert.equal(mock.calls.filter(({ statement }) => statement.includes('WITH updated AS')).length, 2);
});

test('keeps only the latest 20 generic activity entries', async () => {
    const mock = createMockNeon();
    const store = createLiveStatusStore({
        connectionString: () => 'postgresql://test',
        createClient: () => mock.client,
    });

    for (let index = 0; index < 25; index += 1) {
        await store.recordActivity(1, index % 2);
    }

    const snapshot = await store.getSnapshot();
    assert.equal(snapshot.success, '25');
    assert.equal(snapshot.failed, '12');
    assert.equal(snapshot.recentActivity.length, 20);
    assert.equal(snapshot.recentActivity[0].success, '1');
    assert.equal(snapshot.recentActivity[0].failed, '0');
});

test('protects live status from unauthorized and cross-origin requests', async () => {
    const handler = createStatusHandler({
        statusStore: { async getSnapshot() { return { success: '0', failed: '0', recentActivity: [] }; } },
        verifyAccess: (req) => req.headers.authorization === 'Bearer valid',
        logger: { error() {} },
    });

    const unauthorized = createResponse();
    await handler({ method: 'GET', headers: { host: 'app.example' } }, unauthorized);
    assert.equal(unauthorized.statusCode, 401);

    const crossOrigin = createResponse();
    await handler({
        method: 'GET',
        headers: {
            host: 'app.example',
            origin: 'https://other.example',
            authorization: 'Bearer valid',
        },
    }, crossOrigin);
    assert.equal(crossOrigin.statusCode, 403);

    const allowed = createResponse();
    await handler({
        method: 'GET',
        headers: { host: 'app.example', authorization: 'Bearer valid' },
    }, allowed);
    assert.equal(allowed.statusCode, 200);
    assert.equal(allowed.headers['cache-control'], 'no-store');
});
