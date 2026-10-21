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
        throw new Error('Select a supported Roblox Studio export preset.');
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { formatPublishedAssetPreset };
    } else {
        globalScope.zaneAssetExport = Object.freeze({ formatPublishedAssetPreset });
    }
}(typeof window === 'undefined' ? globalThis : window));
