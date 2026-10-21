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
        const match = value.match(/\s+\[PlaybackSpeed\s+(\d+(?:\.\d+)?)\](?:\s+Part\s+\d+)?\s*$/i)
            || value.match(/\s+Speed\s+(\d{3})(?:\s+Part\s+\d+)?\s*$/i);
        if (!match) return { publishName: value.trim(), playbackSpeed: undefined };
        const playbackSpeed = match[0].toLowerCase().includes('playbackspeed')
            ? Number(match[1])
            : Number(match[1]) / 100;
        const publishName = value.slice(0, match.index).trim();
        if (!publishName || !Number.isFinite(playbackSpeed) || playbackSpeed <= 0) {
            return { publishName: value.trim(), playbackSpeed: undefined };
        }
        return { publishName, playbackSpeed };
    }

    function tokenizeLua(source) {
        const tokens = [];
        for (let index = 0; index < source.length;) {
            const character = source[index];
            if (/\s/.test(character)) {
                index += 1;
                continue;
            }
            if (source.startsWith('--', index)) {
                index = source.indexOf('\n', index + 2);
                if (index < 0) break;
                continue;
            }
            if (character === '"' || character === "'") {
                const start = index++;
                while (index < source.length) {
                    if (source[index] === '\\') {
                        index += 2;
                        continue;
                    }
                    if (source[index++] === character) break;
                }
                tokens.push({ type: 'string', value: source.slice(start, index) });
                continue;
            }
            if (/[A-Za-z_]/.test(character)) {
                const start = index++;
                while (index < source.length && /[A-Za-z0-9_]/.test(source[index])) index += 1;
                tokens.push({ type: 'identifier', value: source.slice(start, index) });
                continue;
            }
            const number = source.slice(index).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
            if (number) {
                tokens.push({ type: 'number', value: number[0] });
                index += number[0].length;
                continue;
            }
            tokens.push({ type: 'symbol', value: character });
            index += 1;
        }
        return tokens;
    }

    function parseLuaValue(tokens, start) {
        const token = tokens[start];
        if (!token) return null;
        if (token.type === 'string') return { value: unquoteName(token.value), next: start + 1 };
        if (token.type === 'number') return { value: token.value, next: start + 1 };
        if (token.type === 'identifier' && token.value === 'true') return { value: true, next: start + 1 };
        if (token.type === 'identifier' && token.value === 'false') return { value: false, next: start + 1 };
        if (token.type === 'identifier' && token.value === 'nil') return { value: null, next: start + 1 };
        if (token.value !== '{') return null;

        const array = [];
        const object = Object.create(null);
        let hasObjectFields = false;
        let index = start + 1;
        while (index < tokens.length && tokens[index].value !== '}') {
            if (tokens[index].value === ',' || tokens[index].value === ';') {
                index += 1;
                continue;
            }
            let key;
            let value;
            if (tokens[index].type === 'identifier' && tokens[index + 1]?.value === '=') {
                key = tokens[index].value;
                const parsed = parseLuaValue(tokens, index + 2);
                if (!parsed) return null;
                value = parsed.value;
                index = parsed.next;
                hasObjectFields = true;
                object[key] = value;
            } else if (tokens[index].value === '[') {
                const keyToken = tokens[index + 1];
                if (!keyToken || !['string', 'number'].includes(keyToken.type) || tokens[index + 2]?.value !== ']'
                    || tokens[index + 3]?.value !== '=') return null;
                key = keyToken.type === 'string' ? unquoteName(keyToken.value) : keyToken.value;
                const parsed = parseLuaValue(tokens, index + 4);
                if (!parsed) return null;
                value = parsed.value;
                index = parsed.next;
                hasObjectFields = true;
                object[key] = value;
            } else {
                const parsed = parseLuaValue(tokens, index);
                if (!parsed) return null;
                array.push(parsed.value);
                index = parsed.next;
            }
            if (tokens[index]?.value !== ',' && tokens[index]?.value !== ';' && tokens[index]?.value !== '}') return null;
        }
        if (tokens[index]?.value !== '}') return null;
        if (!hasObjectFields) return { value: array, next: index + 1 };
        array.forEach((value, arrayIndex) => { object[arrayIndex + 1] = value; });
        return { value: object, next: index + 1 };
    }

    function normalizeAssetId(value) {
        const match = String(value ?? '').match(/(?:rbxassetid:\/\/)?(\d{1,20})$/i);
        return match ? match[1] : '';
    }

    function formatPlaybackSpeed(value) {
        if (!Number.isFinite(value)) return '';
        return Number.isInteger(value) ? value.toFixed(1) : String(value);
    }

    function appendPlaybackSpeedSuffix(filename, playbackSpeed) {
        if (!Number.isFinite(playbackSpeed) || playbackSpeed <= 0) return filename;
        const extensionIndex = filename.lastIndexOf('.');
        const extension = extensionIndex > 0 ? filename.slice(extensionIndex) : '';
        const stem = extensionIndex > 0 ? filename.slice(0, extensionIndex) : filename;
        if (splitPlaybackSpeedFromName(stem).playbackSpeed !== undefined) return filename;
        return `${stem} [PlaybackSpeed ${formatPlaybackSpeed(playbackSpeed)}]${extension}`;
    }

    function extractCollectionAssetEntries(source) {
        const tokens = tokenizeLua(source);
        let collectionIndex = -1;
        for (let index = 0; index < tokens.length - 2; index += 1) {
            if (tokens[index].type === 'identifier' && tokens[index].value === 'Collections'
                && tokens[index + 1].value === '=' && tokens[index + 2].value === '{') {
                collectionIndex = index + 2;
                break;
            }
        }
        if (collectionIndex < 0) return null;
        const parsed = parseLuaValue(tokens, collectionIndex);
        if (!Array.isArray(parsed?.value)) return [];

        const entries = [];
        for (const [playlistIndex, collection] of parsed.value.entries()) {
            if (!collection || typeof collection !== 'object' || !Array.isArray(collection.tracks)) continue;
            const collectionName = typeof collection.name === 'string' ? collection.name.trim() : '';
            const collectionImageId = normalizeAssetId(collection.image);
            for (const [trackIndex, track] of collection.tracks.entries()) {
                if (!track || typeof track !== 'object') continue;
                const rawIds = Array.isArray(track.SoundIds) ? track.SoundIds
                    : track.SoundId === undefined ? [] : [track.SoundId];
                const soundIds = rawIds.map(normalizeAssetId).filter(Boolean);
                const trackImageId = normalizeAssetId(track.ImageId);
                const numericSpeed = Number(track.PlaybackSpeed);
                const speed = (typeof track.PlaybackSpeed === 'number' || typeof track.PlaybackSpeed === 'string')
                    && Number.isFinite(numericSpeed) && numericSpeed > 0
                    ? numericSpeed
                    : undefined;
                const trackName = typeof track.SongName === 'string' ? track.SongName.trim() : '';
                const speedLabel = speed === undefined ? '' : ` [PlaybackSpeed ${formatPlaybackSpeed(speed)}]`;
                for (const [partIndex, assetId] of soundIds.entries()) {
                    const partLabel = soundIds.length > 1 ? ` Part ${partIndex + 1}` : '';
                    const name = trackName ? `${trackName}${speedLabel}${partLabel}` : undefined;
                    const speedFromName = name ? splitPlaybackSpeedFromName(name) : {};
                    entries.push({
                        assetId,
                        name,
                        publishName: trackName || undefined,
                        playbackSpeed: speed,
                        collectionName,
                        collectionImageId,
                        collectionTrackImageId: trackImageId,
                        collectionTrackName: trackName,
                        collectionTrackKey: `${playlistIndex + 1}:${trackIndex + 1}`,
                        collectionPartIndex: partIndex + 1,
                        collectionPartCount: soundIds.length,
                        ...(speedFromName.playbackSpeed !== undefined ? { playbackSpeed: speedFromName.playbackSpeed } : {}),
                    });
                }
            }
        }
        return entries;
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
        const collectionEntries = extractCollectionAssetEntries(source);
        if (collectionEntries !== null) return collectionEntries;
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

        const collectionEntries = extractCollectionAssetEntries(source);
        if (collectionEntries !== null) return uniqueIds(collectionEntries.map((entry) => entry.assetId));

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
        module.exports = {
            appendPlaybackSpeedSuffix,
            extractRobloxAssetEntries,
            extractRobloxAssetIds,
            splitPlaybackSpeedFromName,
        };
    } else {
        globalScope.zaneAssetIdImport = Object.freeze({
            appendPlaybackSpeedSuffix,
            extractRobloxAssetEntries,
            extractRobloxAssetIds,
            splitPlaybackSpeedFromName,
        });
    }
}(typeof window === 'undefined' ? globalThis : window));
