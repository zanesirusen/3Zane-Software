'use strict';

(function exposeAssetIdParser(globalScope) {
    const ID_VALUE = /^\s*["']?(?:rbxassetid:\/\/)?(\d{1,20})["']?\s*$/i;
    const ASSET_FIELDS = ['AssetId', 'asset_id', 'AnimationId', 'MeshId', 'TextureId', 'ImageId', 'Id'];

    function valuesForField(source, field) {
        const escapedField = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const expressions = [
            new RegExp(`\\b${escapedField}["']?\\s*[:=]\\s*["']?(?:rbxassetid:\\/\\/)?(\\d{1,20})`, 'gi'),
            new RegExp(`<[^>]*\\bname=["']${escapedField}["'][^>]*>\\s*(?:<[^>]+>\\s*)?(?:rbxassetid:\\/\\/)?(\\d{1,20})`, 'gi'),
            new RegExp(`<${escapedField}\\b[^>]*>\\s*(?:rbxassetid:\\/\\/)?(\\d{1,20})`, 'gi'),
        ];
        return expressions.flatMap((expression) => [...source.matchAll(expression)]
            .filter((match) => {
                if (field.toLowerCase() !== 'id') return true;
                const lineStart = source.lastIndexOf('\n', match.index) + 1;
                return !/\blocal\s+$/i.test(source.slice(lineStart, match.index));
            })
            .map((match) => match[1]));
    }

    function readEntry(entry) {
        if (typeof entry !== 'string') entry = JSON.stringify(entry);
        const tupleValue = String.raw`("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')`;
        const namedTuple = new RegExp(
            String.raw`^\s*${tupleValue}\s*,\s*["']?(?:rbxassetid:\/\/)?(\d{1,20})["']?\s*(?:,\s*${tupleValue})?\s*$`,
            'i',
        ).exec(entry);
        if (namedTuple) return [namedTuple[2]];
        const soundIds = valuesForField(entry, 'SoundId');
        if (soundIds.length) return soundIds;
        for (const field of ASSET_FIELDS) {
            const ids = valuesForField(entry, field);
            if (ids.length) return ids;
        }
        return [];
    }

    function readJsonEntry(entry, allowBareIds = true) {
        if (Array.isArray(entry)) return entry.flatMap((item) => readJsonEntry(item, allowBareIds));
        if (!entry || typeof entry !== 'object') {
            if (!allowBareIds) return [];
            const match = String(entry).match(ID_VALUE);
            return match ? [match[1]] : [];
        }
        const directIds = readEntry(entry);
        return directIds.length ? directIds : Object.entries(entry).flatMap(([key, value]) => {
            if (typeof value === 'object' && value !== null) return readJsonEntry(value, false);
            const isAssetField = ['soundid', ...ASSET_FIELDS.map((field) => field.toLowerCase())]
                .includes(key.toLowerCase());
            if (!isAssetField) return [];
            const match = String(value).match(ID_VALUE);
            return match ? [match[1]] : [];
        });
    }

    function parseJson(source) {
        try {
            const value = JSON.parse(source);
            return readJsonEntry(value);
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

            const idWithDescription = trimmed.match(/^\s*(?:\d+\.\s+)?["'`]?(?:rbxassetid:\/\/)?(\d{1,20})["'`]?\s+-\s+.+$/i);
            if (idWithDescription) {
                ids.push(idWithDescription[1]);
                continue;
            }

            const descriptionWithPipeId = trimmed.match(/^\s*.+?\s+\|\s*["'`]?\s*(?:rbxassetid:\/\/)?(\d{1,20})\s*["'`]?\s*$/i);
            if (descriptionWithPipeId) {
                ids.push(descriptionWithPipeId[1]);
                continue;
            }

            const namedMatch = trimmed.match(/^\s*["']?(.+?)["']?\s*[,:]\s*["']?(?:rbxassetid:\/\/)?(\d{1,20})["']?\s*[,;]?\s*$/i);
            if (namedMatch
                && !/\b(?:local|return|function|game|workspace|print)\b/i.test(namedMatch[1])
                && !/^\s*["']?(?:rbxassetid:\/\/)?\d+["']?\s*$/i.test(namedMatch[1])) {
                ids.push(namedMatch[2]);
                continue;
            }

            const listMatch = trimmed.match(/^[\s[{(]*\d+\s*(?:[,;]\s*\d+\s*)+[\s\]})]*$/);
            if (listMatch) {
                const listIds = trimmed.match(/\d+/g);
                if (listIds.every((id) => id.length <= 20)) ids.push(...listIds);
            }
        }
        return ids;
    }

    function uniqueIds(ids) {
        return [...new Set(ids)];
    }

    function unquoteName(value) {
        const trimmed = value.trim();
        if (trimmed.startsWith('"')) {
            try {
                return JSON.parse(trimmed);
            } catch {
                return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
            }
        }
        if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
            return trimmed.slice(1, -1).replace(/\\(['\\])/g, '$1');
        }
        return trimmed;
    }

    function splitPlaybackSpeedFromName(value) {
        const match = value.match(/\s+Speed\s+(\d{3})\s*$/i);
        if (!match) return { publishName: value.trim(), playbackSpeed: undefined };
        const playbackSpeed = Number(match[1]) / 100;
        const publishName = value.slice(0, match.index).trim();
        if (!publishName || !Number.isFinite(playbackSpeed) || playbackSpeed <= 0) {
            return { publishName: value.trim(), playbackSpeed: undefined };
        }
        return { publishName, playbackSpeed };
    }

    function extractNamedAssetEntries(source) {
        const namesById = new Map();
        const quotedValue = String.raw`("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')`;
        const tableExpression = new RegExp(
            String.raw`\{\s*${quotedValue}\s*,\s*["']?(?:rbxassetid:\/\/)?(\d{1,20})["']?\s*(?:,\s*${quotedValue})?\s*\}`,
            'gi',
        );
        for (const match of source.matchAll(tableExpression)) {
            const name = unquoteName(match[1]);
            if (name) namesById.set(match[2], name);
        }

        const objectExpression = /\{([^{}]*)\}/g;
        for (const match of source.matchAll(objectExpression)) {
            const fields = match[1];
            const nameMatch = fields.match(/\b["']?(?:name|title|songName)["']?\s*[:=]\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/i);
            const idMatch = fields.match(/\b["']?(?:assetId|asset_id|soundId|animationId|id)["']?\s*[:=]\s*["']?(?:rbxassetid:\/\/)?(\d{1,20})["']?/i);
            if (nameMatch && idMatch) {
                const name = unquoteName(nameMatch[1]);
                if (name) namesById.set(idMatch[1], name);
            }
        }
        return namesById;
    }

    function extractRobloxAssetEntries(source) {
        if (typeof source !== 'string' || !source.trim()) return [];
        const namesById = extractNamedAssetEntries(source);
        return extractRobloxAssetIds(source).map((assetId) => {
            const name = namesById.get(assetId);
            const speed = name ? splitPlaybackSpeedFromName(name) : {};
            return {
                assetId,
                name,
                publishName: speed.publishName,
                playbackSpeed: speed.playbackSpeed,
            };
        });
    }

    function extractRobloxAssetIds(source) {
        if (typeof source !== 'string' || !source.trim()) return [];

        const trimmed = source.trim();
        const urlIds = [
            ...source.matchAll(/rbxassetid:\/\/(\d{1,20})/gi),
            ...source.matchAll(/roblox\.com\/(?:library|catalog|asset)\/(\d{1,20})/gi),
            ...source.matchAll(/[?&]id=(\d{1,20})/gi),
        ].map((match) => match[1]);
        if (/^(?:\{|\[)/.test(trimmed)) {
            const jsonIds = parseJson(trimmed);
            if (jsonIds !== null) return uniqueIds(jsonIds);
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
            if (tableIds.length || outsideIds.length) return uniqueIds([...outsideIds, ...tableIds]);
        }

        const assignedIds = readEntry(source);
        if (assignedIds.length) return assignedIds;
        return uniqueIds([...parsePlainText(source), ...urlIds]);
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { extractRobloxAssetEntries, extractRobloxAssetIds };
    } else {
        globalScope.zaneAssetIdImport = Object.freeze({ extractRobloxAssetEntries, extractRobloxAssetIds });
    }
}(typeof window === 'undefined' ? globalThis : window));
