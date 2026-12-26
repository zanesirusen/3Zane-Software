'use strict';

(function exposeAssetModeration(globalScope) {
    const MODERATION_REMOVAL_NOTICE = 'Removed for violations of Roblox Terms of Use';

    function hasRobloxModerationRemovalNotice(description) {
        return typeof description === 'string'
            && description.toLowerCase().includes(MODERATION_REMOVAL_NOTICE.toLowerCase());
    }

    function filterEligibleAssetIds(assetIds, selectedAssetIds, inspectedAssets) {
        const moderationExcludedIds = new Set(inspectedAssets
            .filter((asset) => hasRobloxModerationRemovalNotice(asset.metadata?.description))
            .map((asset) => asset.assetId));
        return assetIds.filter((assetId) => (
            selectedAssetIds.has(assetId) && !moderationExcludedIds.has(assetId)
        ));
    }

    const moderation = Object.freeze({
        filterEligibleAssetIds,
        hasRobloxModerationRemovalNotice,
    });
    globalScope.zaneAssetModeration = moderation;

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = moderation;
    }
}(typeof window !== 'undefined' ? window : globalThis));