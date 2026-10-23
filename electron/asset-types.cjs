'use strict';

/**
 * Shared set of supported Roblox asset types for the Electron process.
 * Used by both open-cloud-assets.cjs and published-asset-library.cjs.
 */
const ASSET_TYPES = new Set(['Audio', 'Model', 'Decal', 'Image', 'Mesh', 'Animation', 'Video']);

module.exports = { ASSET_TYPES };
