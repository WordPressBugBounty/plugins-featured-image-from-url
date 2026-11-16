var metaIntervalId = null;
var fifuMetainLoopRunning = false;
var fifuMetainStopRequested = false;
var fifuMetaoutLoopRunning = false;
var FIFU_FREE_PRO_ONLY_TOGGLE_IDS = [
    'auto_share',
    'auto_share_facebook',
    'auto_share_instagram',
    'auto_share_x',
    'gallery',
    'adaptive_height',
    'videos_before',
    'variations_merge',
    'screenshot',
    'auto_set',
    'finder',
    'video_finder',
    'amazon_finder',
    'cron_metadata',
    'video',
    'video_later',
    'video_later_left',
    'video_background',
    'video_background_single',
    'video_privacy',
    'slider',
    'slider_stop',
    'slider_ctrl',
    'slider_auto',
    'slider_gallery',
    'slider_thumb',
    'slider_counter',
    'slider_crop',
    'slider_single',
    'slider_vertical'
];

var FIFU_FREE_PRO_ONLY_FORM_IDS = [
    'fifu_form_auto_share',
    'fifu_form_auto_share_facebook',
    'fifu_form_auto_share_instagram',
    'fifu_form_auto_share_x',
    'fifu_form_auto_share_test',
    'fifu_form_screenshot',
    'fifu_form_screenshot_size',
    'fifu_form_screenshot_custom_field',
    'fifu_form_auto_set',
    'fifu_form_auto_set_dimensions',
    'fifu_form_auto_set_blocklist',
    'fifu_form_auto_set_source',
    'fifu_form_auto_set_layout',
    'fifu_form_auto_set_cpt',
    'fifu_form_finder',
    'fifu_form_video_finder',
    'fifu_form_finder_custom_field',
    'fifu_form_amazon_finder',
    'fifu_form_video',
    'fifu_form_spinner',
    'fifu_form_vimeo_access_token',
    'fifu_form_vimeo_mp4_rendition',
    'fifu_form_slider',
    'fifu_form_slider_stop',
    'fifu_form_slider_ctrl',
    'fifu_form_slider_auto',
    'fifu_form_slider_gallery',
    'fifu_form_slider_thumb',
    'fifu_form_slider_counter',
    'fifu_form_slider_crop',
    'fifu_form_slider_single',
    'fifu_form_slider_vertical'
];

jQuery(document).ready(function () {
    var $startAccordion = jQuery('#fifu-start-accordion');
    if ($startAccordion.length) {
        $startAccordion.accordion({
            active: 0,
            collapsible: true,
            heightStyle: 'content',
            icons: false
        });
    }

    jQuery('link[href*="jquery-ui.css"]').attr("disabled", "true");
    jQuery('div.wrap div.header-box div.notice').hide();
    jQuery('div.wrap div.header-box div#message').hide();
    jQuery('div.wrap div.header-box div.updated').remove();
});

var restUrl = fifuScriptVars.restUrl;

function fifu_is_free_pro_only_toggle_id(id) {
    return FIFU_FREE_PRO_ONLY_TOGGLE_IDS.indexOf(id) !== -1;
}

function fifu_is_free_pro_only_form_id(formId) {
    if (!formId) {
        return false;
    }

    if (FIFU_FREE_PRO_ONLY_FORM_IDS.indexOf(formId) !== -1) {
        return true;
    }

    return FIFU_FREE_PRO_ONLY_TOGGLE_IDS.some(function (id) {
        return formId === 'fifu_form_' + id;
    });
}

function fifu_force_free_pro_only_toggle_off(id) {
    jQuery('#fifu_toggle_' + id)
        .removeClass('toggleon')
        .addClass('toggleoff')
        .attr('aria-disabled', 'true')
        .attr('tabindex', '-1');

    jQuery('#fifu_input_' + id)
        .val('off')
        .prop('disabled', true)
        .attr('aria-disabled', 'true');
}

function invert(id) {
    if (fifu_is_free_pro_only_toggle_id(id)) {
        fifu_force_free_pro_only_toggle_off(id);
        return false;
    }

    if (jQuery("#fifu_toggle_" + id).attr("class") == "toggleon") {
        jQuery("#fifu_toggle_" + id).attr("class", "toggleoff");
        jQuery("#fifu_input_" + id).val('off');
    } else {
        jQuery("#fifu_toggle_" + id).attr("class", "toggleon");
        jQuery("#fifu_input_" + id).val('on');
    }
}

function fifu_force_free_pro_only_screenshot_inputs_readonly() {
    jQuery('#fifu_input_screenshot_size, #fifu_input_screenshot_custom_field')
        .prop('readonly', true)
        .attr('aria-disabled', 'true')
        .attr('tabindex', '-1');
}

function fifu_force_free_pro_only_auto_set_inputs_readonly() {
    jQuery(
        '#fifu_input_auto_set_width, ' +
        '#fifu_input_auto_set_height, ' +
        '#fifu_input_auto_set_blocklist, ' +
        '#fifu_input_auto_set_source, ' +
        '#fifu_input_auto_set_cpt'
    )
        .prop('readonly', true)
        .attr('aria-disabled', 'true')
        .attr('tabindex', '-1');

    jQuery('#select_auto_set_layout, #fifu_input_auto_set_layout')
        .prop('disabled', true)
        .attr('aria-disabled', 'true')
        .attr('tabindex', '-1');
}

function fifu_force_free_pro_only_auto_share_inputs_readonly() {
    jQuery('#fifu_input_auto_share_x_clientid, #fifu_input_auto_share_postid')
        .prop('readonly', true)
        .attr('aria-disabled', 'true')
        .attr('tabindex', '-1');

    jQuery('#fifu_form_auto_share_test input[type=submit], #fifu_form_auto_share_test button[type=submit], #fifu_form_auto_share_test input[type=button]')
        .attr('aria-disabled', 'true')
        .attr('tabindex', '-1')
        .off('.fifuProOnly')
        .on('click.fifuProOnly mousedown.fifuProOnly mouseup.fifuProOnly keydown.fifuProOnly keyup.fifuProOnly change.fifuProOnly', function (event) {
            event.preventDefault();
            event.stopImmediatePropagation();
            event.stopPropagation();
            return false;
        });
}

function fifu_force_free_pro_only_finder_inputs_readonly() {
    jQuery('#fifu_input_finder_custom_field')
        .val('')
        .prop('readonly', true)
        .attr('aria-disabled', 'true')
        .attr('tabindex', '-1');
}

function fifu_force_free_pro_only_featured_video_inputs_readonly() {
    jQuery('#fifu_input_video')
        .val('off')
        .prop('disabled', true)
        .attr('aria-disabled', 'true');

    jQuery('#fifu_toggle_video')
        .removeClass('toggleon')
        .addClass('toggleoff')
        .attr('aria-disabled', 'true')
        .attr('tabindex', '-1');
}

function fifu_force_free_pro_only_slider_inputs_readonly() {
    jQuery(
        '#fifu_input_slider_pause, ' +
        '#fifu_input_slider_speed, ' +
        '#fifu_input_slider_left, ' +
        '#fifu_input_slider_right'
    )
        .prop('readonly', true)
        .attr('aria-disabled', 'true')
        .attr('tabindex', '-1');
}

function fifu_keep_pro_toggle_off(id, event) {
    if (event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        event.stopPropagation();
    }

    fifu_force_free_pro_only_toggle_off(id);
    return false;
}

jQuery(function () {
    var url = window.location.href;

    jQuery("#tabs-top").tabs();
    jQuery("#fifu_input_auto_set_width").spinner({min: 0});
    jQuery("#fifu_input_auto_set_height").spinner({min: 0});
    jQuery("#tabsApi").addClass("ui-tabs-vertical ui-helper-clearfix");
    jQuery("#tabsApi li").removeClass("ui-corner-top").addClass("ui-corner-left");
    jQuery("#tabsApi").tabs();
    jQuery("#tabsMedia").tabs();
    jQuery("#tabsPremium").tabs();
    jQuery("#tabsWooImport").tabs();
    jQuery("#tabsWpAllImport").tabs();
    jQuery("#tabsDefault").tabs();
    jQuery("#tabsHide").tabs();
    jQuery("#tabsPcontent").tabs();
    jQuery("#tabsJetpack").tabs();
    jQuery("#tabsJetpackSizes").tabs();
    jQuery("#tabsShortcode").tabs();
    jQuery("#tabsFifuShortcode").tabs();
    jQuery("#tabsAutoSet").tabs();
    jQuery("#tabsAutoSetSub").tabs();
    jQuery("#tabsAutoShare").tabs();
    jQuery("#tabsAutoShareSub").tabs();
    jQuery("#tabsTags").tabs();
    jQuery("#tabsScreenshot").tabs();
    jQuery("#tabsAsin").tabs();
    jQuery("#tabsCustomfield").tabs();
    jQuery("#tabsFinder").tabs();
    jQuery("#tabsVideo").tabs();
    jQuery("#tabsVimeoOptions").tabs();
    jQuery("#tabsVimeoMp4Options").tabs();
    jQuery("#tabsContent").tabs();
    jQuery("#tabsCli").tabs();
    jQuery("#tabsGallery").tabs();
    var brokenLinksTableLoading = false;
    var brokenLinksTable = null;
    var brokenLinksInterfaceReady = false;
    var brokenLinksInitialRequestFailed = false;
    var brokenLinksPollTimer = null;
    var brokenLinksPollMode = '';
    var brokenLinksScanActive = false;
    var brokenLinksRemoteRunning = false;
    var brokenLinksScanCanResume = false;
    var manualScanTransitionPending = false;
    var manualScanLoop = null;
    var statusRequestGeneration = 0;
    var scanUiGeneration = 0;
    var scanDisplayCount = 0;
    var scanTotalCount = 0;

    function formatManualScanCount(template, checked, total) {
        return template
            .replace('%1$d', Math.max(0, parseInt(checked, 10) || 0))
            .replace('%2$d', Math.max(0, parseInt(total, 10) || 0));
    }

    function updateManualScanCounts(data, count) {
        var serverCount = Math.max(0, parseInt(count, 10) || 0);
        var serverTotal = Math.max(0, parseInt(data && data.total_urls, 10) || 0);
        if (data && data.scan_id && data.scan_id !== currentScanId) {
            currentScanId = data.scan_id;
            scanDisplayCount = serverCount;
            scanTotalCount = serverTotal;
            return;
        }
        scanDisplayCount = Math.max(scanDisplayCount, serverCount);
        if (data && data.total_urls !== undefined) {
            scanTotalCount = serverTotal;
        }
    }

    function brokenLinksPanelIsVisible() {
        return jQuery('#tabsLinkChecker-broken-links').is(':visible');
    }

    function refreshBrokenLinksTable() {
        if (!brokenLinksPanelIsVisible() || !brokenLinksTable) {
            return;
        }

        var settings = brokenLinksTable.settings()[0];
        if (settings && settings.jqXHR && settings.jqXHR.readyState !== 4) {
            return;
        }
        brokenLinksTable.ajax.reload(null, false);
    }

    function setBrokenLinksInitialLoading() {
        if (brokenLinksInterfaceReady) {
            return;
        }
        jQuery('#tabsLinkChecker-broken-links').attr('aria-busy', 'true');
        jQuery('#fifu_broken_links_loading').prop('hidden', false);
        jQuery('#fifu_broken_links_error').prop('hidden', true);
        jQuery('#fifu_broken_links_interface').prop('hidden', true);
    }

    function showBrokenLinksInitializationError(xhr) {
        if (brokenLinksInterfaceReady) {
            return;
        }

        var message = fifuScriptVars.brokenLinksLoadError;
        var responseText = xhr && typeof xhr.responseText === 'string' ? xhr.responseText.trim() : '';
        if ((xhr && xhr.status === 401) || responseText === '0') {
            message = fifuScriptVars.scanSessionExpired;
        } else if (xhr && xhr.status === 403) {
            message = fifuScriptVars.scanForbidden;
        }

        jQuery('#tabsLinkChecker-broken-links').attr('aria-busy', 'false');
        jQuery('#fifu_broken_links_loading').prop('hidden', true);
        jQuery('#fifu_broken_links_error_message').text(message);
        jQuery('#fifu_broken_links_error').prop('hidden', false);
    }

    function finishBrokenLinksInitialization(table) {
        if (brokenLinksInterfaceReady) {
            return true;
        }
        brokenLinksInterfaceReady = true;
        jQuery('#tabsLinkChecker-broken-links').attr('aria-busy', 'false');
        jQuery('#fifu_broken_links_loading').prop('hidden', true);
        jQuery('#fifu_broken_links_error').prop('hidden', true);
        jQuery('#fifu_broken_links_interface').prop('hidden', false);
        table.columns.adjust();
        setBrokenLinksPolling(manualScanIsRunning() ? 'scan' : 'idle');
        refreshManualScanStatus();
        return true;
    }

    function manualScanIsRunning() {
        return brokenLinksScanActive || brokenLinksRemoteRunning;
    }

    function setManualScanToggleState(isOn, disabled) {
        var toggle = jQuery('#fifu_manual_scan_toggle');
        toggle.toggleClass('toggleon', isOn).toggleClass('toggleoff', !isOn);
        toggle.attr('aria-checked', isOn ? 'true' : 'false');
        toggle.prop('disabled', !!disabled);
    }

    function setBrokenLinksPolling(mode) {
        if (mode && !brokenLinksPanelIsVisible()) {
            mode = '';
        }
        if (brokenLinksPollTimer && brokenLinksPollMode === mode) {
            return;
        }
        if (brokenLinksPollTimer) {
            window.clearInterval(brokenLinksPollTimer);
            brokenLinksPollTimer = null;
        }
        brokenLinksPollMode = mode;
        if (!mode) {
            return;
        }
        brokenLinksPollTimer = window.setInterval(function () {
            if (!brokenLinksPanelIsVisible()) {
                setBrokenLinksPolling('');
                return;
            }
            refreshBrokenLinksTable();
        }, mode === 'scan' ? 5000 : 15000);
    }

    function postManualScanAction(action, nonce) {
        return new Promise(function (resolve, reject) {
            var data = {action: action};
            if (nonce) {
                data.nonce = nonce;
            }
            jQuery.ajax({
                url: fifuScriptVars.adminAjaxUrl,
                type: 'POST',
                dataType: 'json',
                timeout: action === 'fifu_manual_scan_next' ? 90000 : 15000,
                data: data
            }).done(function (response) {
                if (response && response.success === true) {
                    resolve(response);
                    return;
                }
                reject({
                    code: response && response.data && response.data.code,
                    recoverable: !!(response && response.data && response.data.code === 'scan_busy'),
                    message: response && response.data && response.data.message
                });
            }).fail(function (xhr) {
                var responseError = xhr && xhr.responseJSON && xhr.responseJSON.success === false;
                var errorData = responseError ? xhr.responseJSON.data : null;
                var responseCode = errorData && errorData.code;
                var responseText = xhr && typeof xhr.responseText === 'string' ? xhr.responseText.trim() : '';
                if (responseText === '0' || (xhr && xhr.status === 401)) {
                    responseCode = 'session_expired';
                } else if (xhr && xhr.statusText === 'timeout') {
                    responseCode = 'request_timeout';
                } else if (!responseError && xhr && xhr.status !== 403) {
                    responseCode = 'transport_error';
                }
                var responseMessage = responseError && xhr.responseJSON.data && xhr.responseJSON.data.message;
                reject({
                    code: responseCode,
                    recoverable: responseCode === 'scan_busy'
                        || responseCode === 'request_timeout'
                        || responseCode === 'transport_error'
                        || (!responseError && responseCode !== 'session_expired' && responseCode !== 'forbidden'),
                    message: responseMessage || fifuScriptVars.scanError
                });
            });
        });
    }

    var authenticatedManualScanRequest = window.FifuManualScanLoop.createAuthenticatedRequest({
        post: postManualScanAction,
        getNonce: function () { return fifuScriptVars.manualScanNonce; },
        setNonce: function (nonce) { fifuScriptVars.manualScanNonce = nonce; },
        setBrokenLinksNonce: function (nonce) { fifuScriptVars.brokenLinksNonce = nonce; },
        sessionExpiredMessage: fifuScriptVars.scanSessionExpired,
        toUserError: function (error) {
            if (error && error.code === 'forbidden') {
                return {recoverable: false, message: fifuScriptVars.scanForbidden};
            }
            if (error && (error.code === 'session_expired' || error.code === 'nonce_expired')) {
                return {recoverable: false, message: fifuScriptVars.scanSessionExpired};
            }
            return error;
        }
    });

    function manualScanRequest(action) {
        return authenticatedManualScanRequest(action);
    }

    jQuery(document).on('heartbeat-send.fifuManualScan', function (event, data) {
        if (manualScanIsRunning()) {
            data.fifu_manual_scan_nonce_refresh = true;
        }
    });
    jQuery(document).on('heartbeat-tick.fifuManualScan', function (event, data) {
        if (data && data.fifu_manual_scan_nonce) {
            fifuScriptVars.manualScanNonce = data.fifu_manual_scan_nonce;
        }
        if (data && data.fifu_broken_links_nonce) {
            fifuScriptVars.brokenLinksNonce = data.fifu_broken_links_nonce;
        }
    });

    function refreshManualScanStatus() {
        var requestGeneration = ++statusRequestGeneration;
        var scanGeneration = scanUiGeneration;
        manualScanRequest('fifu_manual_scan_status').then(function (response) {
            if (requestGeneration !== statusRequestGeneration
                || scanGeneration !== scanUiGeneration
            || manualScanTransitionPending
                || manualScanLoop.isActive()) {
                return;
            }
            if (!response || !response.data) {
                return;
            }
            updateManualScanCounts(response.data, response.data.processed);
            if (response.data.status === 'running') {
                brokenLinksRemoteRunning = true;
                brokenLinksScanCanResume = true;
                setManualScanToggleState(false, false);
                jQuery('#fifu_manual_scan_spinner').removeClass('is-active');
                jQuery('#fifu_manual_scan_status').text(formatManualScanCount(fifuScriptVars.scanProgress, scanDisplayCount, scanTotalCount));
                setBrokenLinksPolling('scan');
                return;
            }
            brokenLinksRemoteRunning = false;
            if (response.data.status === 'idle' || response.data.status === 'completed') {
                brokenLinksScanCanResume = false;
                setManualScanToggleState(false, false);
                jQuery('#fifu_manual_scan_spinner').removeClass('is-active');
                jQuery('#fifu_manual_scan_status').text(response.data.status === 'completed'
                    ? formatManualScanCount(fifuScriptVars.scanComplete, scanDisplayCount, scanTotalCount)
                    : fifuScriptVars.scanReady);
                setBrokenLinksPolling('idle');
                return;
            }
            brokenLinksScanCanResume = true;
            setManualScanToggleState(false, false);
            jQuery('#fifu_manual_scan_spinner').removeClass('is-active');
            jQuery('#fifu_manual_scan_status').text(formatManualScanCount(
                response.data.status === 'paused' ? fifuScriptVars.scanPausedStatus : fifuScriptVars.scanStopped,
                scanDisplayCount,
                scanTotalCount
            ));
            setBrokenLinksPolling('idle');
        }, function () {
            // Status is advisory; an unavailable status request does not alter saved scan state.
        });
    }

    var currentScanId = '';

    manualScanLoop = window.FifuManualScanLoop({
        request: manualScanRequest,
        pauseFailureMessage: fifuScriptVars.scanError,
        setTimeout: window.setTimeout.bind(window),
        clearTimeout: window.clearTimeout.bind(window),
        onStart: function () {
            statusRequestGeneration++;
            brokenLinksScanActive = true;
            brokenLinksRemoteRunning = false;
            brokenLinksScanCanResume = false;
            manualScanTransitionPending = false;
            setManualScanToggleState(true, false);
            jQuery('#fifu_manual_scan_spinner').addClass('is-active');
            jQuery('#fifu_manual_scan_status').text(scanTotalCount
                ? formatManualScanCount(fifuScriptVars.scanProgress, scanDisplayCount, scanTotalCount)
                : fifuScriptVars.scanReady);
            setBrokenLinksPolling('scan');
        },
        onProgress: function (count, data) {
            updateManualScanCounts(data, count);
            jQuery('#fifu_manual_scan_status').text(formatManualScanCount(fifuScriptVars.scanProgress, scanDisplayCount, scanTotalCount));
        },
        onComplete: function (count, data) {
            statusRequestGeneration++;
            brokenLinksScanActive = false;
            brokenLinksRemoteRunning = false;
            brokenLinksScanCanResume = false;
            updateManualScanCounts(data, count);
            jQuery('#fifu_manual_scan_spinner').removeClass('is-active');
            manualScanTransitionPending = false;
            setManualScanToggleState(false, false);
            jQuery('#fifu_manual_scan_status').text(formatManualScanCount(fifuScriptVars.scanComplete, scanDisplayCount, scanTotalCount));
            setBrokenLinksPolling('idle');
            refreshBrokenLinksTable();
        },
        onError: function (error) {
            statusRequestGeneration++;
            brokenLinksScanActive = false;
            brokenLinksRemoteRunning = false;
            brokenLinksScanCanResume = true;
            jQuery('#fifu_manual_scan_spinner').removeClass('is-active');
            manualScanTransitionPending = false;
            setManualScanToggleState(false, false);
            jQuery('#fifu_manual_scan_status').text(error && (error.code === 'session_expired' || error.code === 'forbidden')
                ? error.message
                : formatManualScanCount(fifuScriptVars.scanStopped, scanDisplayCount, scanTotalCount));
            setBrokenLinksPolling('idle');
        },
        onPause: function (count, data) {
            statusRequestGeneration++;
            brokenLinksScanActive = false;
            brokenLinksRemoteRunning = false;
            brokenLinksScanCanResume = true;
            updateManualScanCounts(data, count);
            manualScanTransitionPending = false;
            jQuery('#fifu_manual_scan_spinner').removeClass('is-active');
            setManualScanToggleState(false, false);
            jQuery('#fifu_manual_scan_status').text(formatManualScanCount(fifuScriptVars.scanPausedStatus, scanDisplayCount, scanTotalCount));
            setBrokenLinksPolling('idle');
        }
    });

    function beginManualScan(resume) {
        scanUiGeneration++;
        statusRequestGeneration++;
        if (!resume) {
            scanDisplayCount = 0;
            scanTotalCount = 0;
            currentScanId = '';
        }
        manualScanLoop.start(resume);
    }

    window.addEventListener('pagehide', function () {
        if (manualScanLoop) {
            manualScanLoop.stop();
        }
        brokenLinksScanActive = false;
        brokenLinksRemoteRunning = false;
        setBrokenLinksPolling('');
    });

    jQuery('#fifu_manual_scan_toggle').on('click', function () {
        if (manualScanTransitionPending) {
            return;
        }
        var isOn = jQuery(this).attr('aria-checked') === 'true';
        if (isOn) {
            statusRequestGeneration++;
            manualScanTransitionPending = true;
            setManualScanToggleState(false, true);
            manualScanLoop.pause();
            return;
        }
        brokenLinksRemoteRunning = false;
        beginManualScan(brokenLinksScanCanResume);
    });

    jQuery('#fifu_broken_links_retry_button').on('click', function () {
        if (brokenLinksInterfaceReady) {
            return;
        }
        setBrokenLinksInitialLoading();
        if (brokenLinksTable) {
            brokenLinksInitialRequestFailed = false;
            brokenLinksTable.ajax.reload(null, false);
        } else {
            initializeBrokenLinksTable();
        }
    });

    jQuery(document).on('visibilitychange', function () {
        if (document.hidden) {
            setBrokenLinksPolling('');
            return;
        }
        if (brokenLinksPanelIsVisible()) {
            refreshBrokenLinksTable();
            setBrokenLinksPolling(manualScanIsRunning() ? 'scan' : 'idle');
            refreshManualScanStatus();
        }
    });

    jQuery('#tabs-top').on('tabsactivate.fifuLinkChecker', function (event, ui) {
        if (!ui.newPanel || ui.newPanel.attr('id') !== 'tabs-g') {
            setBrokenLinksPolling('');
            return;
        }
        if (brokenLinksPanelIsVisible()) {
            refreshBrokenLinksTable();
            setBrokenLinksPolling(manualScanIsRunning() ? 'scan' : 'idle');
            refreshManualScanStatus();
        }
    });

    function initializeBrokenLinksTable() {
        if (brokenLinksInterfaceReady || brokenLinksTableLoading) {
            return;
        }

        setBrokenLinksInitialLoading();
        var table = jQuery('#fifu_broken_links_table');
        if (jQuery.fn.DataTable && jQuery.fn.DataTable.isDataTable(table[0])) {
            brokenLinksTable = table.DataTable();
            var settings = brokenLinksTable.settings()[0];
            if (settings && settings.jqXHR && settings.jqXHR.readyState !== 4) {
                return;
            }
            brokenLinksInitialRequestFailed = false;
            brokenLinksTable.ajax.reload(null, false);
            return;
        }

        brokenLinksTableLoading = true;
        if (!jQuery('#fifu-datatable-css').length) {
            jQuery('<link>', {
                id: 'fifu-datatable-css',
                rel: 'stylesheet',
                href: 'https://cdn.datatables.net/1.11.3/css/jquery.dataTables.min.css'
            }).appendTo('head');
        }

        jQuery.getScript('https://cdn.datatables.net/1.11.3/js/jquery.dataTables.min.js')
            .done(function () {
                table.off('.fifuBrokenLinksInit')
                    .on('xhr.dt.fifuBrokenLinksInit', function (event, settings, json, xhr) {
                        if (!brokenLinksInterfaceReady && !json) {
                            brokenLinksInitialRequestFailed = true;
                            showBrokenLinksInitializationError(xhr);
                            return true;
                        }
                        brokenLinksInitialRequestFailed = false;
                    })
                    .on('draw.dt.fifuBrokenLinksInit', function () {
                        if (!brokenLinksInterfaceReady && !brokenLinksInitialRequestFailed && brokenLinksTable) {
                            finishBrokenLinksInitialization(brokenLinksTable);
                        }
                    });

                table.DataTable({
                    dom: "<'fifu-link-checker-toolbar'<'dataTables_length'l><'dataTables_filter'f>>rtip",
                    language: {emptyTable: fifuScriptVars.noBrokenImageUrls},
                    autoWidth: false,
                    serverSide: true,
                    processing: false,
                    ajax: {
                        url: fifuScriptVars.adminAjaxUrl,
                        type: 'POST',
                        data: function (request) {
                            request.action = 'fifu_broken_links';
                            request.nonce = fifuScriptVars.brokenLinksNonce;
                        },
                        dataSrc: 'data'
                    },
                    columns: [
                        {data: 0},
                        {data: 1},
                        {
                            data: 2,
                            width: '15%',
                            render: function (data, type) {
                                if (!data) {
                                    return type === 'sort' || type === 'type' ? 0 : '';
                                }
                                return type === 'sort' || type === 'type' ? data.sort : data.display;
                            }
                        }
                    ],
                    order: [[2, 'desc']],
                    initComplete: function () {
                        if (!brokenLinksInitialRequestFailed) {
                            finishBrokenLinksInitialization(this.api());
                        }
                    }
                });
                brokenLinksTable = table.DataTable();
            })
            .fail(function (xhr) {
                showBrokenLinksInitializationError(xhr);
            })
            .always(function () {
                brokenLinksTableLoading = false;
            });
    }

    jQuery("#tabsLinkChecker").tabs({
        activate: function (event, ui) {
            if (ui.newPanel.attr('id') !== 'tabsLinkChecker-broken-links') {
                setBrokenLinksPolling('');
                return;
            }

            if (!brokenLinksInterfaceReady) {
                initializeBrokenLinksTable();
                return;
            }

            var table = jQuery('#fifu_broken_links_table');
            if (jQuery.fn.DataTable && jQuery.fn.DataTable.isDataTable(table[0])) {
                brokenLinksTable = table.DataTable();
                brokenLinksTable.columns.adjust();
                refreshBrokenLinksTable();
                setBrokenLinksPolling(manualScanIsRunning() ? 'scan' : 'idle');
                refreshManualScanStatus();
            }
        }
    });

    FIFU_FREE_PRO_ONLY_TOGGLE_IDS.forEach(function (id) {
        fifu_force_free_pro_only_toggle_off(id);

        var $toggle = jQuery('#fifu_toggle_' + id);
        var $form = jQuery('#fifu_form_' + id);

        $toggle
            .removeAttr('onclick')
            .off('.fifuProOnly')
            .on('click.fifuProOnly mousedown.fifuProOnly mouseup.fifuProOnly keydown.fifuProOnly keyup.fifuProOnly change.fifuProOnly', function (event) {
                return fifu_keep_pro_toggle_off(id, event);
            });

        $form
            .off('.fifuProOnly')
            .on('click.fifuProOnly change.fifuProOnly submit.fifuProOnly', function (event) {
                event.preventDefault();
                event.stopImmediatePropagation();
                event.stopPropagation();
                fifu_force_free_pro_only_toggle_off(id);
                return false;
            });
    });

    fifu_force_free_pro_only_screenshot_inputs_readonly();
    fifu_force_free_pro_only_auto_set_inputs_readonly();
    fifu_force_free_pro_only_auto_share_inputs_readonly();
    fifu_force_free_pro_only_finder_inputs_readonly();
    fifu_force_free_pro_only_featured_video_inputs_readonly();
    fifu_force_free_pro_only_slider_inputs_readonly();

    //forms with id started by...
    jQuery("form[id^=fifu_form]").each(function (i, el) {
        if (el && fifu_is_free_pro_only_form_id(el.id)) {
            return true;
        }
        jQuery(this).find("input[type=text]").on("change", function () {
            save(this);
        });

        //onchange
        jQuery(this).change(function () {
            save(this);
        });
        if (isClickable(el.id)) {
            let timer;
            //onclick
            jQuery(this).click(function () {
                clearTimeout(timer);
                timer = setTimeout(() => {
                    save(this);
                }, 500);
            });
        } else {
            //onsubmit
            jQuery(this).submit(function () {
                save(this);
            });
        }
    });

    fifu_resume_manual_metadata_operations().catch(function () {
        return null;
    });

    // show settings
    window.scrollTo(0, 0);
    jQuery('.wrap').css('opacity', 1);
});

function isClickable(id) {
    return id.match("fifu_form_spinner");
}

function save(formName, url) {
    var frm = jQuery(formName);
    if (fifu_is_free_pro_only_form_id(frm.attr('id'))) {
        return false;
    }
    showMessage('Processing...', fifuScriptVars.saving + '...', 'processing');
    jQuery.ajax({
        type: frm.attr('method'),
        url: url,
        data: frm.serialize(),
        success: function (data) {
            updateMessage('Success', fifuScriptVars.saved, 'success');
        },
        error: function (jqXHR, textStatus, errorThrown) {
            updateMessage('Error', fifuScriptVars.error + ' ' + errorThrown, 'error');
        }
    });
}

function showMessage(title, message, state) {
    var dialog = jQuery("#dialog-message");
    jQuery("#dialog-message-content").text(message);

    // Add class based on state
    if (state === 'success') {
        dialog.removeClass('custom-dialog-error custom-dialog-processing').addClass('custom-dialog-success');
    } else if (state === 'error') {
        dialog.removeClass('custom-dialog-success custom-dialog-processing').addClass('custom-dialog-error');
    } else {
        dialog.removeClass('custom-dialog-success custom-dialog-error').addClass('custom-dialog-processing');
    }

    dialog.css({
        display: 'block'
    }).fadeIn(300);
}

function updateMessage(title, message, state) {
    var dialog = jQuery("#dialog-message");
    jQuery("#dialog-message-content").text(message);

    // Add class based on state
    if (state === 'success') {
        dialog.removeClass('custom-dialog-error custom-dialog-processing').addClass('custom-dialog-success');
    } else if (state === 'error') {
        dialog.removeClass('custom-dialog-success custom-dialog-processing').addClass('custom-dialog-error');
    }

    dialog.delay(2000).fadeOut(300);
}

function fifu_default_js() {
    const toggle = jQuery('#fifu_toggle_enable_default_url').attr('class');

    if (toggle !== 'toggleoff') {
        return;
    }

    jQuery('#tabs-top').block({
        message: fifuScriptVars.wait,
        css: {
            backgroundColor: 'none',
            border: 'none',
            color: 'white'
        }
    });

    jQuery.ajax({
        method: 'POST',
        url: restUrl + fifuScriptVars.restNamespaceV2 + '/disable_default_api/',
        async: true,
        beforeSend: function (xhr) {
            xhr.setRequestHeader('X-WP-Nonce', fifuScriptVars.nonce);
        },
        error: function (jqXHR, textStatus, errorThrown) {
            console.log(jqXHR);
            console.log(textStatus);
            console.log(errorThrown);
        },
        complete: function () {
            setTimeout(function () {
                jQuery('#tabs-top').unblock();
            }, 1000);
        },
        timeout: 0
    });
}

function fifu_sizes_js() {
    jQuery('#tabs-top').block({message: fifuScriptVars.wait, css: {backgroundColor: 'none', border: 'none', color: 'white'}});

    jQuery.ajax({
        method: "POST",
        url: restUrl + fifuScriptVars.restNamespaceV2 + '/load-sizes-api/',
        async: true,
        beforeSend: function (xhr) {
            xhr.setRequestHeader('X-WP-Nonce', fifuScriptVars.nonce);
        },
        success: function (data) {
            const table = jQuery('#fifu-sizes-table');

            // Clear existing rows and footer
            table.find('tr:not(:first)').remove();
            jQuery('.fifu-sizes-footer').remove();

            // Build new rows
            jQuery.each(data, function (sizeName, sizeData) {
                const row = jQuery('<tr class="color">');

                // Format size name for display
                let displayName = sizeName;
                if (sizeName === 'empty') {
                    displayName = '(empty)';
                } else if (sizeName.match(/^\d+x\d+x\d+$/)) {
                    displayName = sizeName.replace(/^(\d+x\d+)x\d+$/, '($1)');
                }

                // Size Name
                row.append(jQuery('<td>').text(displayName));

                // Width Input
                row.append(jQuery('<td>').append(
                        jQuery('<input>')
                        .attr('type', 'number')
                        .attr('min', '0')
                        .attr('pattern', '[0-9]*')
                        .attr('onkeypress', 'return event.charCode >= 48 && event.charCode <= 57')
                        .attr('name', `fifu_size_${sizeName}_width`)
                        .attr('id', `fifu_size_${sizeName}_width`)
                        .attr('data-size', sizeName)
                        .attr('data-dimension', 'width')
                        .addClass('fifu-size-input')
                        .val(sizeData.w > 0 ? sizeData.w : '')
                        ));

                // Height Input
                row.append(jQuery('<td>').append(
                        jQuery('<input>')
                        .attr('type', 'number')
                        .attr('min', '0')
                        .attr('pattern', '[0-9]*')
                        .attr('onkeypress', 'return event.charCode >= 48 && event.charCode <= 57')
                        .attr('name', `fifu_size_${sizeName}_height`)
                        .attr('id', `fifu_size_${sizeName}_height`)
                        .attr('data-size', sizeName)
                        .attr('data-dimension', 'height')
                        .addClass('fifu-size-input')
                        .val(sizeData.h > 0 ? sizeData.h : '')
                        ));

                // Cropped Checkbox
                row.append(jQuery('<td>').append(
                        jQuery('<input>')
                        .attr('type', 'checkbox')
                        .attr('name', `fifu_size_${sizeName}_crop`)
                        .attr('id', `fifu_size_${sizeName}_crop`)
                        .attr('data-size', sizeName)
                        .attr('data-dimension', 'crop')
                        .addClass('fifu-crop-checkbox')
                        .prop('checked', sizeData.c)
                        ));

                // Pages
                row.append(jQuery('<td>').text(
                        sizeData.pages.join(', ')
                        ));

                table.append(row);
            });

            // Add footer with buttons
            const footer = jQuery('<div class="fifu-sizes-footer"></div>');

            // Style for the footer - align to right side
            footer.css({
                'padding-top': '5px',
                'display': 'flex',
                'justify-content': 'flex-end', // Right alignment
                'gap': '5px'
            });

            // Create buttons with appropriate names and icons
            const resetButton = jQuery('<button id="fifu-sizes-reset" class="button fifu-action-button">' +
                    '<i class="fa-solid fa-arrows-rotate"></i> ' + fifuScriptVars.reset + '</button>');
            const saveButton = jQuery('<button id="fifu-sizes-save" class="button fifu-action-button">' +
                    '<i class="fa-solid fa-floppy-disk"></i> ' + fifuScriptVars.save + '</button>');

            // Apply shared styles to buttons
            [resetButton, saveButton].forEach(button => {
                button.css({
                    'width': '10%',
                    'height': '28px',
                    'display': 'flex',
                    'align-items': 'center',
                    'justify-content': 'center',
                    'gap': '5px',
                    'color': '#333333',
                    'border-color': '#333333',
                });
            });

            // Enable/disable based on table content
            const hasRows = table.find('tr').length > 1;
            resetButton.prop('disabled', !hasRows);
            saveButton.prop('disabled', !hasRows);

            // Add click handlers with appropriate functions
            resetButton.on('click', fifu_reset_sizes);
            saveButton.on('click', fifu_save_sizes);

            footer.append(resetButton);
            footer.append(saveButton);
            table.after(footer);

            // Add shared button styles (only if not already added)
            if (!jQuery('#fifu-buttons-style').length) {
                jQuery('<style id="fifu-buttons-style">')
                        .text(`
                        .fifu-action-button {
                            background-color: #f0f0f1;
                            border: 1px solid #2271b1;
                            border-radius: 3px;
                            color: #2271b1;
                            cursor: pointer;
                            transition: all 0.3s ease;
                        }
                        .fifu-action-button:hover {
                            background-color: #2271b1;
                            color: #fff;
                        }
                        .fifu-action-button:disabled {
                            opacity: 0.6;
                            cursor: not-allowed;
                        }
                        .fifu-action-button svg {
                            width: 14px;
                            height: 14px;
                            margin-right: 5px;
                        }`)
                        .appendTo('head');
            }
        },
        error: function (jqXHR, textStatus, errorThrown) {
            console.log(jqXHR);
            console.log(textStatus);
            console.log(errorThrown);
        },
        complete: function () {
            setTimeout(function () {
                jQuery('#tabs-top').unblock();
            }, 1000);
        },
        timeout: 0
    });
}

function fifu_reset_sizes() {
    jQuery('#tabs-top').block({message: fifuScriptVars.wait, css: {backgroundColor: 'none', border: 'none', color: 'white'}});

    jQuery.ajax({
        method: "POST",
        url: restUrl + fifuScriptVars.restNamespaceV2 + '/reset-sizes-api/',
        async: true,
        beforeSend: function (xhr) {
            xhr.setRequestHeader('X-WP-Nonce', fifuScriptVars.nonce);
        },
        success: function (data) {
            fifu_sizes_js();
            save(null, null)
        },
        complete: function () {
            setTimeout(function () {
                jQuery('#tabs-top').unblock();
            }, 1000);
        },
        timeout: 0
    });
}

function fifu_save_sizes() {
    jQuery('#tabs-top').block({message: fifuScriptVars.wait, css: {backgroundColor: 'none', border: 'none', color: 'white'}});

    const sizeData = {};
    jQuery('#fifu-sizes-table tr:not(:first)').each(function () {
        const row = jQuery(this);
        const sizeName = row.find('.fifu-size-input').first().data('size');
        sizeData[sizeName] = {
            width: parseInt(row.find('[data-dimension="width"]').val()) || 0,
            height: parseInt(row.find('[data-dimension="height"]').val()) || 0,
            crop: row.find('[data-dimension="crop"]').prop('checked')
        };
    });

    jQuery.ajax({
        method: "POST",
        url: restUrl + fifuScriptVars.restNamespaceV2 + '/save-sizes-api/',
        data: JSON.stringify(sizeData),
        contentType: 'application/json',
        beforeSend: function (xhr) {
            xhr.setRequestHeader('X-WP-Nonce', fifuScriptVars.nonce);
        },
        success: function (response) {
            save(null, null);
        },
        complete: function () {
            setTimeout(function () {
                jQuery('#tabs-top').unblock();
            }, 1000);
        },
    });
}

function fifu_refresh_rest_nonce() {
    return new Promise(function (resolve, reject) {
        if (typeof ajaxurl === 'undefined' || !ajaxurl) {
            var unavailable = new Error('WordPress session expired; login required');
            unavailable.code = 'session_expired'; reject(unavailable); return;
        }
        jQuery.ajax({method: 'POST', url: ajaxurl, data: {action: 'rest-nonce'}, success: function (response) {
            var nonce = String(response == null ? '' : response).trim();
            if (!nonce || nonce === '0' || nonce === '-1') { var expired = new Error('WordPress session expired; login required'); expired.code = 'session_expired'; reject(expired); return; }
            fifuScriptVars.nonce = nonce; resolve(nonce);
        }, error: function () { var expired = new Error('WordPress session expired; login required'); expired.code = 'session_expired'; reject(expired); }});
    });
}

function fifu_metain_request(endpoint, allowNonceRefresh = true) {
    return new Promise(function (resolve, reject) {
        jQuery.ajax({method: 'POST', url: restUrl + fifuScriptVars.restNamespaceV2 + '/' + endpoint + '/', async: true, timeout: 0,
            beforeSend: function (xhr) { xhr.setRequestHeader('X-WP-Nonce', fifuScriptVars.nonce); }, success: resolve,
            error: function (jqXHR) { var httpStatus = jqXHR && jqXHR.status;
                if (allowNonceRefresh && (httpStatus === 401 || httpStatus === 403)) { fifu_refresh_rest_nonce().then(function () { return fifu_metain_request(endpoint, false); }).then(resolve).catch(reject); return; }
                var error = new Error(httpStatus ? 'Manual metadata request failed: ' + httpStatus : 'Manual metadata request interrupted'); error.status = httpStatus || 0;
                if (jqXHR && jqXHR.responseJSON && jqXHR.responseJSON.code) { error.code = jqXHR.responseJSON.code; } reject(error);
            }});
    });
}

function fifu_render_metain_progress(status) {
    status = status || {}; var state = status.state || 'idle'; var percent = Math.max(0, Math.min(100, parseInt(status.percent, 10) || 0));
    jQuery('#fifu_image_metadata_progress').val(percent); jQuery('#fifu_image_metadata_progress_percent').text(percent + '%');
    if (state === 'idle' || state === 'complete') { jQuery('#fifu_image_metadata_progress_wrap').hide(); } else { jQuery('#fifu_image_metadata_progress_wrap').show(); }
}

function fifu_is_transient_metain_error(error) {
    if (error && error.code === 'session_expired') { return false; }
    var status = Number(error && error.status) || 0;
    return status === 0 || status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function fifu_run_manual_metain_loop() {
    if (fifuMetainLoopRunning) { return; }
    fifuMetainLoopRunning = true;
    try { var transientRetries = 0; var maxTransientRetries = 3;
        while (!fifuMetainStopRequested) { var status;
            try { status = await fifu_metain_request('metain_batch_api'); transientRetries = 0; }
            catch (error) { if (!fifu_is_transient_metain_error(error) || transientRetries >= maxTransientRetries) { throw error; } transientRetries++; await new Promise(function (resolve) { setTimeout(resolve, transientRetries * 1000); }); continue; }
            if (fifuMetainStopRequested) { break; } fifu_render_metain_progress(status);
            if (!status || status.done || status.state !== 'running' || !status.running) { break; }
        }
    } catch (error) {} finally { fifuMetainLoopRunning = false; jQuery('#tabs-top').unblock(); }
}

async function fifu_resume_manual_metain() {
    try { var status = await fifu_metain_request('metain_status_api'); fifu_render_metain_progress(status);
        if (status && status.state === 'running' && status.running && !status.done) { fifuMetainStopRequested = false; await fifu_run_manual_metain_loop(); }
    } catch (error) {}
}

async function fifu_fake_js() {
    var toggle = jQuery('#fifu_toggle_fake').attr('class');
    if (toggle !== 'toggleon' && toggle !== 'toggleoff') { jQuery('#tabs-top').unblock(); return; }
    jQuery('#tabs-top').block({message: fifuScriptVars.wait, css: {backgroundColor: 'none', border: 'none', color: 'white'}});
    try { fifuMetainStopRequested = toggle === 'toggleoff'; var status = await fifu_metain_request(toggle === 'toggleon' ? 'enable_fake_api' : 'disable_fake_api'); fifu_render_metain_progress(status);
        if (toggle === 'toggleon' && status && status.state === 'running' && status.running && !status.done) { await fifu_run_manual_metain_loop(); } else { jQuery('#tabs-top').unblock(); }
    } catch (error) { jQuery('#tabs-top').unblock(); }
}

async function fifu_clean_js() {
    const toggle =
        jQuery(
            '#fifu_toggle_data_clean'
        ).attr(
            'class'
        );

    if (
        toggle !== 'toggleon'
    ) {
        return null;
    }

    try {
        return await fifu_run_clean_js();
    } catch (error) {
        console.log(error);

        return null;
    }
}

async function fifu_run_clean_js() {
    jQuery(
        '#tabs-top'
    ).block({
        message:
            fifuScriptVars.wait,
        css: {
            backgroundColor:
                'none',
            border:
                'none',
            color:
                'white',
        },
    });

    try {
        let current =
            await fifu_metaout_request(
                'data_clean_api'
            );

        fifu_metaout_render(
            current
        );

        if (
            current
            && current.state
                === 'running'
        ) {
            current =
                await fifu_run_manual_metaout_loop(
                    current
                );
        }

        if (
            current
            && current.state
                === 'complete'
            && current.done
        ) {
            jQuery(
                '#fifu_toggle_data_clean'
            ).attr(
                'class',
                'toggleoff'
            );

            jQuery(
                '#fifu_toggle_fake'
            ).attr(
                'class',
                'toggleoff'
            );
        }

        return current;
    } finally {
        jQuery(
            '#tabs-top'
        ).unblock();
    }
}

async function fifu_run_delete_all_js() {
    jQuery(
        '#tabs-top'
    ).block({
        message:
            fifuScriptVars.wait,
        css: {
            backgroundColor:
                'none',
            border:
                'none',
            color:
                'white',
        },
    });

    try {
        const cleanup =
            await fifu_run_clean_js();

        if (
            !cleanup
            || cleanup.state
                !== 'complete'
            || !cleanup.done
        ) {
            return cleanup;
        }

        return await fifu_metaout_request(
            'run_delete_all_api'
        );
    } finally {
        jQuery(
            '#tabs-top'
        ).unblock();
    }
}

function fifu_metaout_request(
    operation,
    nonceRetried = false
) {
    return new Promise(
        function (
            resolve,
            reject
        ) {
            jQuery.ajax({
                method:
                    'POST',

                url:
                    restUrl
                    + fifuScriptVars
                        .restNamespaceV2
                    + '/'
                    + operation
                    + '/',

                async:
                    true,

                beforeSend:
                    function (
                        xhr
                    ) {
                        xhr.setRequestHeader(
                            'X-WP-Nonce',
                            fifuScriptVars
                                .nonce
                        );
                    },

                success:
                    function (
                        data
                    ) {
                        resolve(
                            data
                        );
                    },

                error:
                    function (
                        jqXHR,
                        textStatus,
                        errorThrown
                    ) {
                        const status =
                            Number(
                                jqXHR
                                && jqXHR
                                    .status
                            )
                            || 0;

                        if (
                            (
                                status === 401
                                || status === 403
                            )
                            && !nonceRetried
                        ) {
                            fifu_refresh_rest_nonce()
                                .then(
                                    function () {
                                        return fifu_metaout_request(
                                            operation,
                                            true
                                        );
                                    }
                                )
                                .then(
                                    resolve
                                )
                                .catch(
                                    reject
                                );

                            return;
                        }

                        const response =
                            jqXHR
                            && jqXHR
                                .responseJSON
                                ? jqXHR
                                    .responseJSON
                                : {};

                        reject({
                            status:
                                status,

                            code:
                                response.code
                                || null,

                            message:
                                response.message
                                || errorThrown
                                || textStatus
                                || 'Request failed',
                        });
                    },

                timeout:
                    0,
            });
        }
    );
}

function fifu_metaout_render(
    data
) {
    const percent =
        Math.max(
            0,
            Math.min(
                100,
                Number(
                    data
                    && data.percent
                )
                || 0
            )
        );

    const wrapper =
        jQuery(
            '#fifu_clear_metadata_progress_wrap'
        );

    const progress =
        jQuery(
            '#fifu_clear_metadata_progress'
        );

    const percentText =
        jQuery(
            '#fifu_clear_metadata_progress_percent'
        );

    progress.prop(
        'max',
        100
    );

    progress.val(
        percent
    );

    percentText.text(
        percent + '%'
    );

    if (
        data
        && data.state
            === 'running'
    ) {
        wrapper.show();
    } else {
        wrapper.hide();
    }
}

async function fifu_run_manual_metaout_loop(
    initialStatus
) {
    fifu_metaout_render(
        initialStatus
    );

    if (
        !initialStatus
        || initialStatus.state
            !== 'running'
    ) {
        return initialStatus;
    }

    if (
        fifuMetaoutLoopRunning
    ) {
        return initialStatus;
    }

    fifuMetaoutLoopRunning =
        true;

    try {
        let current =
            initialStatus;

        while (
            current
            && current.state
                === 'running'
        ) {
            current =
                await fifu_metaout_request(
                    'metaout_batch_api'
                );

            fifu_metaout_render(
                current
            );
        }

        return current;
    } finally {
        fifuMetaoutLoopRunning =
            false;
    }
}

async function fifu_resume_manual_metaout() {
    let current =
        await fifu_metaout_request(
            'metaout_status_api'
        );

    fifu_metaout_render(
        current
    );

    if (
        current
        && current.state
            === 'running'
    ) {
        current =
            await fifu_run_manual_metaout_loop(
                current
            );
    }

    return current;
}

async function fifu_resume_manual_metadata_operations() {
    const metaoutStatus =
        await fifu_resume_manual_metaout();

    if (
        metaoutStatus
        && metaoutStatus.state
            === 'running'
        && metaoutStatus.done
            !== true
    ) {
        return metaoutStatus;
    }

    return await fifu_resume_manual_metain();
}

function updateMetadataCounter(transient) {
    jQuery.ajax({
        url: `${restUrl}${fifuScriptVars.restNamespaceV2}/metadata_counter_api/`,
        data: {
            "transient": transient,
        },
        method: 'POST',
        async: false,
        beforeSend: function (xhr) {
            xhr.setRequestHeader('X-WP-Nonce', fifuScriptVars.nonce);
        },
        success: function (response) {
            jQuery('#image_metadata_counter').text(response);

            let metadataCounterValue = parseInt(jQuery('#image_metadata_counter').text().trim());
            if ((metadataCounterValue === 0 && jQuery('#fifu_toggle_data_clean').hasClass('toggleoff'))) {
                if (typeof metaIntervalId !== 'undefined')
                    clearInterval(metaIntervalId);
                jQuery('#tabs-top').unblock();
            }
        },
        error: function (xhr, status, error) {
            console.error('Error updating metadata counter:', error);
        },
        timeout: 60000
    });
}

jQuery(document).ready(function ($) {
    // Function to load JSON data into a container
    function loadJsonContent(containerId, jsonUrl, height) {
        const $container = $('#' + containerId);

        if ($container.data('loaded'))
            return;

        $container.html('<p>Loading JSON content...</p>');

        $.ajax({
            url: jsonUrl,
            dataType: 'json',
            success(data) {
                // Escapa HTML
                let jsonString = JSON.stringify(data, null, 2)
                        .replace(/&/g, '&amp;')
                        .replace(/</g, '&lt;')
                        .replace(/>/g, '&gt;');

                // Blue
                jsonString = jsonString.replace(
                        /"([^"]+)"(\s*:\s*)/g,
                        '"<span style="color:#0066B3">$1</span>"$2'
                        );

                // Green
                jsonString = jsonString.replace(
                        /(:\s*|\[\s*|,\s*)"(?!(?:&lt;|<))([^"]*)"/g,
                        '$1"<span style="color:#008000">$2</span>"'
                        );

                // Red for pipe |
                jsonString = jsonString.replace(
                        /\|/g,
                        '<span style="color:#d60000">|</span>'
                        );

                $container.html('<pre style="margin:0">' + jsonString + '</pre>');
                $container.data('loaded', true);
            },
            error(_, __, err) {
                $container.html('<p style="color:red">Error loading JSON content: ' + err + '</p>');
                console.error('Error loading JSON:', err);
            }
        });
    }

    // Add click handler to the developer tab
    $('a[href="#tabs-q"]').on('click', function () {
        // Load all JSON files in the developer tab when clicked
        loadJsonContent('product-json', fifuScriptVars.pluginUrl + '/admin/html/txt/product.json', 275);
        loadJsonContent('product-variation-json', fifuScriptVars.pluginUrl + '/admin/html/txt/product-variation.json', 450);
        loadJsonContent('post-json', fifuScriptVars.pluginUrl + '/admin/html/txt/post.json', 175);
        loadJsonContent('product-category-json', fifuScriptVars.pluginUrl + '/admin/html/txt/product-category.json', 250);
        loadJsonContent('product-variable-json', fifuScriptVars.pluginUrl + '/admin/html/txt/product-variable.json', 590);
        loadJsonContent('batch-product-json', fifuScriptVars.pluginUrl + '/admin/html/txt/batch-product.json', 535);
        loadJsonContent('batch-category-json', fifuScriptVars.pluginUrl + '/admin/html/txt/batch-category.json', 535);
    });
});
