(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.FifuManualScanLoop = factory();
    }
}(this, function () {
    'use strict';

    function createManualScanLoop(options) {
        var active = false;
        var pending = false;
        var pauseRequested = false;
        var timer = null;
        var timerGeneration = 0;
        var retryDelay = 1000;
        var transientRetryAttempts = 0;
        var busyRetryAttempts = 0;
        var uncertainRequestAttempts = 0;
        var pauseRetryAttempts = 0;
        var maxTransientRetries = 6;
        var maxBusyRetries = 18;
        var maxUncertainRequestRetries = 3;
        var maxPauseRetries = 14;
        var lastProgressCount = null;

        function clearScheduledTimer() {
            timerGeneration++;
            if (timer !== null) {
                options.clearTimeout(timer);
                timer = null;
            }
        }

        function schedule(callback, delay, pauseOnly) {
            clearScheduledTimer();
            var scheduledGeneration = timerGeneration;
            var scheduledTimer = options.setTimeout(function () {
                if (timer !== scheduledTimer || scheduledGeneration !== timerGeneration) {
                    return;
                }
                timer = null;
                if ((active && !pauseRequested) || (pauseOnly && pauseRequested)) {
                    callback();
                }
            }, delay);
            if (scheduledTimer === null || typeof scheduledTimer === 'undefined') {
                return false;
            }
            timer = scheduledTimer;
            return true;
        }

        function finishWithError(error) {
            clearScheduledTimer();
            active = false;
            pauseRequested = false;
            transientRetryAttempts = 0;
            busyRetryAttempts = 0;
            uncertainRequestAttempts = 0;
            pauseRetryAttempts = 0;
            if (typeof options.onError === 'function') {
                options.onError(error);
            }
        }

        function finishResponse(response, count) {
            clearScheduledTimer();
            active = false;
            pauseRequested = false;
            transientRetryAttempts = 0;
            busyRetryAttempts = 0;
            uncertainRequestAttempts = 0;
            pauseRetryAttempts = 0;
            if (typeof options.onComplete === 'function') {
                options.onComplete(count, response && response.data);
            }
        }

        function notifyProgress(data) {
            var count = parseInt(data.processed, 10) || 0;
            if (lastProgressCount !== null && count > lastProgressCount) {
                uncertainRequestAttempts = 0;
            }
            if (count !== lastProgressCount && typeof options.onProgress === 'function') {
                options.onProgress(count, data);
            }
            lastProgressCount = count;
            return count;
        }

        function request(action, onSuccess, onFailure, allowPause) {
            if ((!active && !(allowPause && pauseRequested)) || (pauseRequested && !allowPause) || pending) {
                return;
            }
            pending = true;
            Promise.resolve(options.request(action)).then(function (response) {
                pending = false;
                if (!active && !(allowPause && pauseRequested)) {
                    return;
                }
                onSuccess(response);
            }, function (error) {
                pending = false;
                if (!active && !(allowPause && pauseRequested)) {
                    return;
                }
                onFailure(error);
            });
        }

        function scheduleBusyRetry(callback) {
            if (busyRetryAttempts >= maxBusyRetries) {
                finishWithError({code: 'busy_timeout'});
                return false;
            }
            var delay = Math.min(1000 * Math.pow(2, busyRetryAttempts), 8000);
            busyRetryAttempts++;
            if (!schedule(callback, delay)) {
                finishWithError({code: 'busy_timeout'});
                return false;
            }
            return true;
        }

        function scheduleRecoverableRetry(error, callback) {
            if (transientRetryAttempts >= maxTransientRetries) {
                finishWithError({
                    code: 'retry_exhausted',
                    message: error && error.message
                });
                return false;
            }
            var scheduled = schedule(callback, retryDelay);
            if (!scheduled) {
                finishWithError(error);
                return false;
            }
            transientRetryAttempts++;
            if (typeof options.onRetry === 'function') {
                options.onRetry(error, retryDelay);
            }
            retryDelay = Math.min(retryDelay * 2, 15000);
            return true;
        }

        function reconcileTimedOutNext() {
            if (!active || pauseRequested) {
                if (pauseRequested) {
                    requestPause();
                }
                return;
            }
            request('fifu_manual_scan_status', function (response) {
                if (!response || response.success !== true || !response.data) {
                    finishWithError({code: 'timeout_reconcile_failed'});
                    return;
                }
                var data = response.data;
                var count = notifyProgress(data);
                if (pauseRequested) {
                    requestPause();
                    return;
                }
                if (data.busy) {
                    scheduleBusyRetry(reconcileTimedOutNext);
                    return;
                }
                busyRetryAttempts = 0;
                transientRetryAttempts = 0;
                retryDelay = 1000;
                if (data.status === 'completed') {
                    finishResponse(response, count);
                } else if (data.status === 'running') {
                    processNext();
                } else {
                    finishWithError({code: 'timeout_reconcile_stopped'});
                }
            }, function (error) {
                if (pauseRequested) {
                    requestPause();
                } else if (error && error.code === 'scan_busy') {
                    scheduleBusyRetry(reconcileTimedOutNext);
                } else if (active && error && error.recoverable) {
                    scheduleRecoverableRetry(error, reconcileTimedOutNext);
                } else {
                    finishWithError(error);
                }
            });
        }

        function handleNextFailure(error) {
            if (pauseRequested) {
                requestPause();
                return;
            }
            if (error && (error.code === 'request_timeout' || error.code === 'transport_error')) {
                uncertainRequestAttempts++;
                if (uncertainRequestAttempts > maxUncertainRequestRetries) {
                    finishWithError({code: 'timeout_retry_exhausted'});
                    return;
                }
                busyRetryAttempts = 0;
                transientRetryAttempts = 0;
                retryDelay = 1000;
                reconcileTimedOutNext();
                return;
            }
            if (error && error.code === 'scan_busy') {
                scheduleBusyRetry(processNext);
                return;
            }
            if (active && error && error.recoverable) {
                scheduleRecoverableRetry(error, processNext);
                return;
            }
            finishWithError(error);
        }

        function processNext() {
            if (!active || pauseRequested) {
                return;
            }
            request('fifu_manual_scan_next', function (response) {
                if (!response || response.success !== true || !response.data) {
                    finishWithError({});
                    return;
                }
                var data = response.data;
                var count = notifyProgress(data);
                if (data.status === 'completed') {
                    finishResponse(response, count);
                    return;
                }
                if (pauseRequested) {
                    requestPause();
                    return;
                }
                if (data.status !== 'running') {
                    finishWithError({});
                    return;
                }
                if (data.busy) {
                    scheduleBusyRetry(processNext);
                    return;
                }
                busyRetryAttempts = 0;
                transientRetryAttempts = 0;
                retryDelay = 1000;
                processNext();
            }, handleNextFailure);
        }

        function requestPause() {
            if (!pauseRequested || pending) {
                return;
            }
            request('fifu_manual_scan_pause', function (response) {
                if (!response || response.success !== true || !response.data) {
                    finishWithError({});
                    return;
                }
                var data = response.data;
                var count = notifyProgress(data);
                if (data.status === 'completed') {
                    finishResponse(response, count);
                    return;
                }
                if (data.status !== 'paused') {
                    finishWithError({});
                    return;
                }
                active = false;
                pauseRequested = false;
                pauseRetryAttempts = 0;
                if (typeof options.onPause === 'function') {
                    options.onPause(count, data);
                }
            }, function (error) {
                if (error && error.recoverable) {
                    if (pauseRetryAttempts < maxPauseRetries) {
                        var delay = Math.min(250 * Math.pow(2, pauseRetryAttempts), 8000);
                        pauseRetryAttempts++;
                        if (schedule(requestPause, delay, true)) {
                            return;
                        }
                    }
                    finishWithError({
                        code: 'pause_unconfirmed',
                        message: options.pauseFailureMessage
                    });
                    return;
                }
                finishWithError(error);
            }, true);
        }

        function handleStartFailure(error, action, requestedResume) {
            if (pauseRequested) {
                requestPause();
                return;
            }
            if (error && error.code === 'scan_busy') {
                scheduleBusyRetry(function () {
                    dispatchStartAction(action, requestedResume);
                });
                return;
            }
            if (active && error && error.recoverable) {
                scheduleRecoverableRetry(error, function () {
                    dispatchStartAction(action, requestedResume);
                });
                return;
            }
            finishWithError(error);
        }

        function dispatchStartAction(action, requestedResume) {
            request(action, function (response) {
                handleStartResponse(response, requestedResume);
            }, function (error) {
                handleStartFailure(error, action, requestedResume);
            });
        }

        function reconcileAlreadyRunning() {
            request('fifu_manual_scan_status', function (response) {
                if (!response || response.success !== true || !response.data) {
                    finishWithError({code: 'running_state_unavailable'});
                    return;
                }
                var data = response.data;
                var count = notifyProgress(data);
                if (pauseRequested) {
                    requestPause();
                    return;
                }
                if (data.status === 'completed') {
                    finishResponse(response, count);
                    return;
                }
                if (data.busy) {
                    scheduleBusyRetry(reconcileAlreadyRunning);
                    return;
                }
                if (data.status === 'paused' || data.status === 'failed') {
                    dispatchStartAction('fifu_manual_scan_resume', true);
                    return;
                }
                if (data.status === 'running') {
                    processNext();
                    return;
                }
                finishWithError({code: 'running_state_unavailable'});
            }, function (error) {
                if (pauseRequested) {
                    requestPause();
                } else if (error && error.code === 'scan_busy') {
                    scheduleBusyRetry(reconcileAlreadyRunning);
                } else if (active && error && error.recoverable) {
                    scheduleRecoverableRetry(error, reconcileAlreadyRunning);
                } else {
                    finishWithError(error);
                }
            });
        }

        function handleStartResponse(response, requestedResume) {
            if (!response || response.success !== true || !response.data) {
                finishWithError({});
                return;
            }
            var data = response.data;
            transientRetryAttempts = 0;
            busyRetryAttempts = 0;
            retryDelay = 1000;
            var count = notifyProgress(data);
            if (data.status === 'completed') {
                finishResponse(response, count);
                return;
            }
            if (data.already_running) {
                if (pauseRequested) {
                    requestPause();
                    return;
                }
                reconcileAlreadyRunning();
                return;
            }
            if (!requestedResume && (data.status === 'paused' || data.status === 'failed')) {
                dispatchStartAction('fifu_manual_scan_resume', true);
                return;
            }
            if (data.status !== 'running') {
                finishWithError({});
                return;
            }
            if (pauseRequested) {
                requestPause();
                return;
            }
            processNext();
        }

        return {
            start: function (resume) {
                if (active || pending) {
                    return false;
                }
                active = true;
                pauseRequested = false;
                transientRetryAttempts = 0;
                busyRetryAttempts = 0;
                uncertainRequestAttempts = 0;
                pauseRetryAttempts = 0;
                clearScheduledTimer();
                retryDelay = 1000;
                lastProgressCount = null;
                if (typeof options.onStart === 'function') {
                    options.onStart();
                }
                dispatchStartAction(resume ? 'fifu_manual_scan_resume' : 'fifu_manual_scan_start', resume);
                return true;
            },
            pause: function () {
                if (pauseRequested) {
                    return true;
                }
                if (!active && pending) {
                    return;
                }
                pauseRequested = true;
                pauseRetryAttempts = 0;
                clearScheduledTimer();
                if (!pending) {
                    requestPause();
                }
                return true;
            },
            isActive: function () {
                return active;
            },
            hasPendingRequest: function () {
                return pending;
            },
            stop: function () {
                clearScheduledTimer();
                active = false;
                pauseRequested = false;
            }
        };
    }

    createManualScanLoop.createAuthenticatedRequest = function (options) {
        function send(action, nonce, renewalAttempted) {
            return Promise.resolve().then(function () {
                return options.post(action, nonce);
            }).catch(function (error) {
                if (error && error.code === 'nonce_expired' && !renewalAttempted) {
                    return Promise.resolve(options.post('fifu_manual_scan_refresh_nonce', null)).then(function (response) {
                        if (!response || response.success !== true || !response.data || !response.data.nonce) {
                            throw {code: 'session_expired'};
                        }
                        options.setNonce(response.data.nonce);
                        if (response.data.broken_links_nonce && typeof options.setBrokenLinksNonce === 'function') {
                            options.setBrokenLinksNonce(response.data.broken_links_nonce);
                        }
                        return send(action, response.data.nonce, true);
                    }).catch(function (refreshError) {
                        throw options.toUserError ? options.toUserError(refreshError) : refreshError;
                    });
                }
                if (error && error.code === 'session_expired') {
                    throw {
                        recoverable: false,
                        code: 'session_expired',
                        message: options.sessionExpiredMessage
                    };
                }
                throw error;
            });
        }

        return function (action) {
            return send(action, options.getNonce(), false);
        };
    };

    return createManualScanLoop;
}));
