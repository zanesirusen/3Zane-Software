'use strict';

function formatAttachmentDisposition(filename, fallback) {
    const encoded = encodeURIComponent(filename).replace(/[!'()*]/g, (character) =>
        `%${character.charCodeAt(0).toString(16).toUpperCase()}`
    );
    return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

module.exports = { formatAttachmentDisposition };
