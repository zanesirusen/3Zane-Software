'use strict';

(function exposeAssetIdParser(globalScope) {
    const ID_VALUE = /^\s*["']?(?:rbxassetid:\/\/)?(\d{1,30})["']?\s*$/i;
    const ASSET_FIELDS = ['AssetId', 'asset_id', 'AnimationId', 'MeshId', 'TextureId', 'ImageId', 'Id'];

    function valuesForField(source, field) {
        const escapedField = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const expression = new RegExp(`\\b${escapedField}["']?\\s*[:=]\\s*["']?(?:rbxassetid:\\/\\/)?(\\d{1,30})`, 'gi');
        return [...source.matchAll(expression)].map((match) => match[1]);
    }

    function readEntry(entry) {
        if (typeof entry !== 'string') entry = JSON.stringify(entry);
        const soundIds = valuesForField(entry, 'SoundId');
        if (soundIds.length) return soundIds;
        for (const field of ASSET_FIELDS) {
            const ids = valuesForField(entry, field);
            if (ids.length) return ids;
        }
        return [];
    }

    function parseJson(source) {
        try {
            const value = JSON.parse(source);
            const entries = Array.isArray(value) ? value : [value];
            const ids = [];
            for (const entry of entries) {
                if (typeof entry === 'string' || typeof entry === 'number') {
                    const match = String(entry).match(ID_VALUE);
                    if (match) ids.push(match[1]);
                } else if (entry && typeof entry === 'object') {
                    ids.push(...readEntry(entry));
                }
            }
            return ids;
        } catch {
            return null;
        }
    }

    function parsePlainText(source) {
        const ids = [];
        for (const line of source.split(/\r?\n/)) {
            const trimmed = line.trim();
            const directMatch = trimmed.match(ID_VALUE);
            if (directMatch) {
                ids.push(directMatch[1]);
                continue;
            }

            const namedMatch = trimmed.match(/^\s*["']?(.+?)["']?\s*[,=:]\s*["']?(?:rbxassetid:\/\/)?(\d{1,30})["']?\s*[,;]?\s*$/i);
            if (namedMatch && !/^\s*["']?(?:rbxassetid:\/\/)?\d+["']?\s*$/i.test(namedMatch[1])) {
                ids.push(namedMatch[2]);
                continue;
            }

            for (const token of trimmed.split(/[\s,;]+/)) {
                const tokenMatch = token.replace(/^[{("'`]+|[})"'`;]+$/g, '').match(ID_VALUE);
                if (tokenMatch) ids.push(tokenMatch[1]);
            }
        }
        return ids;
    }

    function extractRobloxAssetIds(source) {
        if (typeof source !== 'string' || !source.trim()) return [];

        const trimmed = source.trim();
        if (/^(?:\{|\[)/.test(trimmed)) {
            const jsonIds = parseJson(trimmed);
            if (jsonIds !== null) return jsonIds;
        }

        const tables = [...source.matchAll(/\{([^{}]*)\}/g)];
        if (tables.length) {
            const tableIds = tables.flatMap((match) => {
                const entryIds = readEntry(match[1]);
                if (entryIds.length) return entryIds;
                if (!match[1].includes('=')) return parsePlainText(match[1]);
                return [];
            });
            const outsideIds = parsePlainText(source.replace(/\{([^{}]*)\}/g, ''));
            if (tableIds.length || outsideIds.length) return [...outsideIds, ...tableIds];
        }

        const assignedIds = readEntry(source);
        if (assignedIds.length) return assignedIds;
        if (/\b(?:local|return|function|game|workspace|require)\b/i.test(source)) {
            return [...source.matchAll(/rbxassetid:\/\/(\d{1,30})/gi)].map((match) => match[1]);
        }
        return parsePlainText(source);
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { extractRobloxAssetIds };
    } else {
        globalScope.zaneAssetIdImport = Object.freeze({ extractRobloxAssetIds });
    }
}(typeof window === 'undefined' ? globalThis : window));
