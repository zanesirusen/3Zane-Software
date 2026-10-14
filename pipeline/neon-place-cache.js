'use strict';

const { neon } = require('@neondatabase/serverless');

const MAX_CACHED_PLACE_HINTS = 10;
const MAX_SHARED_PLACE_HINTS = 500;
const MAX_CREATOR_PLACE_HINTS = 100;
const QUERY_TIMEOUT_MS = 10_000;

function validateId(value, label) {
    const id = String(value ?? '');
    if (!/^\d{1,30}$/.test(id)) throw new TypeError(`${label} must contain only digits.`);
    return id;
}

function query(sql, statement, params = []) {
    return sql.query(statement, params, {
        fetchOptions: { signal: AbortSignal.timeout(QUERY_TIMEOUT_MS) },
    });
}

function createNeonPlaceCache({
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

    async function ensureSchema() {
        const sql = getClient();
        if (!schemaPromise) {
            schemaPromise = (async () => {
                await query(sql, 'CREATE SEQUENCE IF NOT EXISTS place_id_hints_seen_at_seq');
                await query(sql, `
                    CREATE TABLE IF NOT EXISTS place_id_hints (
                        scope_type TEXT NOT NULL,
                        scope_id TEXT NOT NULL,
                        place_id TEXT NOT NULL CHECK (place_id ~ '^[0-9]{1,30}$'),
                        seen_at BIGINT NOT NULL DEFAULT nextval('place_id_hints_seen_at_seq'),
                        PRIMARY KEY (scope_type, scope_id, place_id)
                    )
                `);
                await query(sql, `
                    CREATE INDEX IF NOT EXISTS place_id_hints_recent_idx
                    ON place_id_hints (scope_type, scope_id, seen_at DESC)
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

    async function readHints(scopeType, scopeId, limit) {
        const sql = await ensureSchema();
        const rows = await query(sql,
            `SELECT place_id FROM place_id_hints
             WHERE scope_type = $1 AND scope_id = $2
             ORDER BY seen_at DESC, place_id DESC
             LIMIT $3`,
            [scopeType, scopeId, limit],
        );
        return rows.map((row) => row.place_id);
    }

    async function rememberHint(sql, scopeType, scopeId, placeId, limit) {
        await query(sql,
            `INSERT INTO place_id_hints (scope_type, scope_id, place_id, seen_at)
             VALUES ($1, $2, $3, nextval('place_id_hints_seen_at_seq'))
             ON CONFLICT (scope_type, scope_id, place_id)
             DO UPDATE SET seen_at = nextval('place_id_hints_seen_at_seq')`,
            [scopeType, scopeId, placeId],
        );
        await query(sql,
            `DELETE FROM place_id_hints
             WHERE scope_type = $1 AND scope_id = $2
             AND place_id NOT IN (
                 SELECT place_id FROM place_id_hints
                 WHERE scope_type = $1 AND scope_id = $2
                 ORDER BY seen_at DESC, place_id DESC
                 LIMIT $3
             )`,
            [scopeType, scopeId, limit],
        );
    }

    function creatorScope(creatorType, creatorId) {
        if (creatorType !== 'User' && creatorType !== 'Group') {
            throw new TypeError('Creator type must be User or Group.');
        }
        return {
            type: `creator-${creatorType.toLowerCase()}`,
            id: validateId(creatorId, 'Creator ID'),
        };
    }

    return {
        async getPlaceHints(assetId) {
            return readHints('asset', validateId(assetId, 'Asset ID'), MAX_CACHED_PLACE_HINTS);
        },

        async getCreatorPlaceHints(creatorType, creatorId) {
            const creator = creatorScope(creatorType, creatorId);
            return readHints(creator.type, creator.id, MAX_CREATOR_PLACE_HINTS);
        },

        async getRecentPlaceHints() {
            return readHints('recent', 'all', MAX_SHARED_PLACE_HINTS);
        },

        async rememberPlace(assetId, placeId, creators = []) {
            const normalizedAssetId = validateId(assetId, 'Asset ID');
            const normalizedPlaceId = validateId(placeId, 'Place ID');
            const sql = await ensureSchema();
            await rememberHint(
                sql,
                'asset',
                normalizedAssetId,
                normalizedPlaceId,
                MAX_CACHED_PLACE_HINTS,
            );
            await rememberHint(sql, 'recent', 'all', normalizedPlaceId, MAX_SHARED_PLACE_HINTS);

            for (const creator of creators) {
                if (!creator || (creator.type !== 'User' && creator.type !== 'Group')) continue;
                const scope = creatorScope(creator.type, creator.id);
                await rememberHint(
                    sql,
                    scope.type,
                    scope.id,
                    normalizedPlaceId,
                    MAX_CREATOR_PLACE_HINTS,
                );
            }
        },
    };
}

module.exports = {
    createNeonPlaceCache,
    MAX_CACHED_PLACE_HINTS,
    MAX_SHARED_PLACE_HINTS,
    MAX_CREATOR_PLACE_HINTS,
};
