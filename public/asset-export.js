'use strict';

(function exposeAssetExport(globalScope) {
    function escapeLuaString(value) {
        const escaped = Array.from(String(value), (character) => {
            if (character === '\\') return '\\\\';
            if (character === '"') return '\\"';
            const codePoint = character.codePointAt(0);
            if (codePoint < 32 || codePoint === 127) return `\\${String(codePoint).padStart(3, '0')}`;
            return character;
        }).join('');
        return `"${escaped}"`;
    }

    function formatPlaybackSpeed(value) {
        return Number.isInteger(value) ? value.toFixed(1) : String(value);
    }

    function formatCollectionsPreset(assets) {
        const eligible = assets.filter((asset) => asset.collectionName || asset.playbackSpeed !== undefined);
        if (!eligible.length) throw new Error('Select published assets imported with Collections or PlaybackSpeed metadata.');

        const collections = new Map();
        for (const asset of eligible) {
            const collectionName = asset.collectionName || 'Playlist 1';
            if (!collections.has(collectionName)) {
                collections.set(collectionName, {
                    imageId: asset.collectionTrackImageId || asset.collectionImageId || '',
                    tracks: new Map(),
                });
            }
            const collection = collections.get(collectionName);
            if (!collection.imageId && asset.collectionImageId) collection.imageId = asset.collectionImageId;
            const trackName = asset.collectionTrackName || asset.name;
            const trackKey = asset.collectionTrackKey || `asset:${asset.assetId}`;
            if (!collection.tracks.has(trackKey)) {
                collection.tracks.set(trackKey, {
                    name: trackName,
                    imageId: asset.collectionImageId || '',
                    playbackSpeed: asset.playbackSpeed,
                    partCount: asset.collectionPartCount || 1,
                    parts: [],
                });
            }
            const track = collection.tracks.get(trackKey);
            if (!track.imageId && (asset.collectionTrackImageId || asset.collectionImageId)) {
                track.imageId = asset.collectionTrackImageId || asset.collectionImageId;
            }
            track.parts.push({
                assetId: asset.assetId,
                partIndex: asset.collectionPartIndex || track.parts.length + 1,
            });
        }

        const collectionRows = [...collections].map(([name, collection]) => {
            const image = collection.imageId ? `,\n        image = ${escapeLuaString(`rbxassetid://${collection.imageId}`)}` : '';
            const tracks = [...collection.tracks.values()].map((track) => {
                track.parts.sort((left, right) => left.partIndex - right.partIndex);
                const soundIds = track.parts.map((part) => part.assetId);
                const soundField = track.partCount > 1
                    ? `SoundIds = {\n${soundIds.map((id) => `                    ${escapeLuaString(`rbxassetid://${id}`)},`).join('\n')}\n                }`
                    : `SoundId = ${escapeLuaString(`rbxassetid://${soundIds[0]}`)}`;
                const imageField = track.imageId
                    ? `,\n                ImageId = ${escapeLuaString(`rbxassetid://${track.imageId}`)}`
                    : '';
                const speedField = track.playbackSpeed === undefined
                    ? ''
                    : `,\n                PlaybackSpeed = ${formatPlaybackSpeed(track.playbackSpeed)}`;
                return `            {\n                SongName = ${escapeLuaString(track.name)},\n                ${soundField}${imageField}${speedField},\n            },`;
            }).join('\n');
            return `    {\n        name = ${escapeLuaString(name)}${image},\n        tracks = {\n${tracks}\n        }\n    },`;
        }).join('\n\n');

        return `local M = {}\n\nM.Collections = {\n${collectionRows}\n}\n\nlocal function extractId(str)\n    if str == nil or str == \"\" then return \"\" end\n    local id = tostring(str):match(\"rbxassetid://(%d+)\")\n    if id then return id end\n    id = tostring(str):match(\"^(%d+)$\")\n    if id then return id end\n    return \"\"\nend\n\nlocal function isValidImageId(imageId)\n    if imageId == nil or imageId == \"\" then return false end\n    local id = extractId(imageId)\n    return id ~= \"\" and id ~= \"0\"\nend\n\nfunction M.getSoundIds(track)\n    if track.SoundIds and type(track.SoundIds) == \"table\" then\n        local ids = {}\n        for _, soundId in ipairs(track.SoundIds) do\n            local id = extractId(soundId)\n            if id ~= \"\" then table.insert(ids, id) end\n        end\n        return ids\n    elseif track.SoundId then\n        local id = extractId(track.SoundId)\n        if id ~= \"\" then return { id } end\n    end\n    return {}\nend\n\nfunction M.isMultiPart(track)\n    return track.SoundIds and type(track.SoundIds) == \"table\" and #track.SoundIds > 1\nend\n\nfunction M.getFirstSoundId(track)\n    local ids = M.getSoundIds(track)\n    return ids[1] or \"\"\nend\n\nfunction M.flat(filterCollectionName)\n    local list = {}\n    for _, col in ipairs(M.Collections) do\n        if (not filterCollectionName) or (col.name == filterCollectionName) then\n            for _, track in ipairs(col.tracks or {}) do\n                local soundIds = M.getSoundIds(track)\n                local imageId = extractId(track.ImageId)\n                local firstId = soundIds[1] or \"\"\n                if firstId ~= \"\" then\n                    table.insert(list, {\n                        name = track.SongName or \"Unknown Track\",\n                        id = firstId,\n                        soundIds = soundIds,\n                        isMultiPart = #soundIds > 1,\n                        partCount = #soundIds,\n                        col = col.name,\n                        imageId = isValidImageId(track.ImageId) and imageId or nil,\n                        playbackSpeed = track.PlaybackSpeed or 1.0\n                    })\n                end\n            end\n        end\n    end\n    return list\nend\n\nfunction M.formatTime(secs)\n    secs = math.max(0, math.floor(secs or 0))\n    local m = math.floor(secs/60)\n    local s = secs % 60\n    return string.format(\"%02d:%02d\", m, s)\nend\n\nM.Catalog = M.flat(nil)\n\nreturn M\n`;
    }

    function formatPublishedAssetPreset(assets, presetName) {
        if (!Array.isArray(assets) || assets.some((asset) => !asset
            || typeof asset.name !== 'string'
            || typeof asset.assetId !== 'string'
            || !/^\d{1,20}$/.test(asset.assetId)
            || (asset.playbackSpeed !== undefined
                && (typeof asset.playbackSpeed !== 'number' || !Number.isFinite(asset.playbackSpeed) || asset.playbackSpeed <= 0)))) {
            throw new Error('Published assets contain invalid export data.');
        }
        if (presetName === 'dances') {
            return `return {\n    Dances = {\n${assets.map((asset) => `        { ${escapeLuaString(asset.name)}, ${asset.assetId} },`).join('\n')}\n    },\n}\n`;
        }
        if (presetName === 'sounds') {
            return `return {\n    Sounds = {\n${assets.map((asset) => {
                const speed = asset.playbackSpeed === undefined ? '' : `, PlaybackSpeed = ${asset.playbackSpeed}`;
                return `        { Name = ${escapeLuaString(asset.name)}, SoundId = ${escapeLuaString(`rbxassetid://${asset.assetId}`)}${speed} },`;
            }).join('\n')}\n    },\n}\n`;
        }
        if (presetName === 'keyed') {
            return `return {\n${assets.map((asset) => `    [${escapeLuaString(asset.name)}] = ${asset.assetId},`).join('\n')}\n}\n`;
        }
        if (presetName === 'collections') return formatCollectionsPreset(assets);
        throw new Error('Select a supported Roblox Studio export preset.');
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { formatPublishedAssetPreset, escapeLuaString };
    } else {
        globalScope.zaneAssetExport = Object.freeze({ formatPublishedAssetPreset, escapeLuaString });
    }
}(typeof window === 'undefined' ? globalThis : window));
