// Shared helpers consumed by multiple FIFU admin scripts.
(function (window) {
    'use strict';

    /**
     * Normalize Google Drive URLs through the public CDN that the admin UI uses.
     *
     * @param {string} url
     * @returns {string}
     */
    function fifuCdnAdjust(url) {
        if (!/^(?:https?:)?\/\/drive(?:\.usercontent)?\.google\.com\//i.test(url)) return url;

        const preview = new URL(window.fifuDrivePreview.endpoint);
        preview.searchParams.set('source', url);
        return preview.href;
    }

    window.fifu_cdn_adjust = fifuCdnAdjust;
}(window));
