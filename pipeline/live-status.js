'use strict';

const { neon } = require('@neondatabase/serverless');

const QUERY_TIMEOUT_MS = 10_000;
const MAX_RECENT_ACTIVITY = 20;

function createLiveStatusStore({
    connectionString = () => process.env.DATABASE_URL || '',
    createClient = neon,
} = {}) {
    let client;
    let schemaPromise;

    function getClient() {
        if (client) return client;
        const url = connectionString();
        if (!url) throw new Error('DATABASE_URL is not configured.');
        client = createClient(url);
        return client;
    }

    function query(sql, statement, params = []) {
        return sql.query(statement, params, {
            fetchOptions: { signal: AbortSignal.timeout(QUERY_TIMEOUT_MS) },
        });
    }

    async function ensureSchema() {
        const sql = getClient();
        if (!schemaPromise) {
            schemaPromise = (async () => {
                await query(sql, `
                    CREATE TABLE IF NOT EXISTS live_status_totals (
                        id SMALLINT PRIMARY KEY CHECK (id = 1),
                        success_count BIGINT NOT NULL DEFAULT 0,
                        failure_count BIGINT NOT NULL DEFAULT 0,
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                `);
                await query(sql, `
                    CREATE TABLE IF NOT EXISTS live_status_activity (
                        id BIGSERIAL PRIMARY KEY,
                        success_count BIGINT NOT NULL,
                        failure_count BIGINT NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                `);
            })();
        }
        try {
            await schemaPromise;
        } catch (error) {
            schemaPromise = null;
            throw error;
        }
        return sql;
    }

    return {
        async recordActivity(successCount, failureCount) {
            if (!Number.isSafeInteger(successCount) || successCount < 0
                || !Number.isSafeInteger(failureCount) || failureCount < 0) {
                throw new TypeError('Activity counts must be non-negative safe integers.');
            }
            if (successCount + failureCount === 0) return;
            const sql = await ensureSchema();
            await query(sql, `
                WITH updated AS (
                    INSERT INTO live_status_totals (
                        id, success_count, failure_count, updated_at
                    )
                    VALUES (1, $1, $2, NOW())
                    ON CONFLICT (id) DO UPDATE SET
                        success_count = live_status_totals.success_count + EXCLUDED.success_count,
                        failure_count = live_status_totals.failure_count + EXCLUDED.failure_count,
                        updated_at = NOW()
                    RETURNING id
                )
                INSERT INTO live_status_activity (success_count, failure_count)
                SELECT $1, $2 FROM updated
            `, [successCount, failureCount]);
            await query(sql, `
                DELETE FROM live_status_activity
                WHERE id NOT IN (
                    SELECT id FROM live_status_activity
                    ORDER BY id DESC
                    LIMIT $1
                )
            `, [MAX_RECENT_ACTIVITY]);
        },

        async getSnapshot() {
            const sql = await ensureSchema();
            const [totals] = await query(sql, `
                SELECT success_count::text AS success_count,
                       failure_count::text AS failure_count,
                       updated_at
                FROM live_status_totals
                WHERE id = 1
            `);
            const activity = await query(sql, `
                SELECT success_count::text AS success_count,
                       failure_count::text AS failure_count,
                       created_at
                FROM live_status_activity
                ORDER BY id DESC
                LIMIT $1
            `, [MAX_RECENT_ACTIVITY]);
            return {
                success: totals?.success_count || '0',
                failed: totals?.failure_count || '0',
                updatedAt: totals?.updated_at || null,
                recentActivity: activity.map((entry) => ({
                    success: entry.success_count,
                    failed: entry.failure_count,
                    at: entry.created_at,
                })),
            };
        },
    };
}

module.exports = { createLiveStatusStore, MAX_RECENT_ACTIVITY };
