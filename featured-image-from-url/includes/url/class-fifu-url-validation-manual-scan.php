<?php

declare(strict_types=1);

defined('ABSPATH') || exit;

/**
 * Runs a resumable manual URL scan through one authenticated AJAX request per URL.
 */
final class Fifu_Url_Validation_Manual_Scan
{
    private const STATE_OPTION = 'fifu_url_validation_manual_scan';
    private const LOCK_OPTION = 'fifu_url_validation_manual_scan_lock';
    private const START_LOCK_OPTION = 'fifu_url_validation_manual_scan_start_lock';
    private const STALE_AFTER_SECONDS = 120;
    private const LOCK_LEASE_SECONDS = 120;
    private const STATE_LOCK_OPTION = self::LOCK_OPTION;

    public static function register_hooks(): void
    {
        add_action('wp_ajax_fifu_manual_scan_start', [self::class, 'handle_start']);
        add_action('wp_ajax_fifu_manual_scan_next', [self::class, 'handle_next']);
        add_action('wp_ajax_fifu_manual_scan_status', [self::class, 'handle_status']);
        add_action('wp_ajax_fifu_manual_scan_resume', [self::class, 'handle_resume']);
        add_action('wp_ajax_fifu_manual_scan_pause', [self::class, 'handle_pause']);
        add_action('wp_ajax_fifu_manual_scan_refresh_nonce', [self::class, 'handle_refresh_nonce']);
        add_filter('heartbeat_received', [self::class, 'refresh_heartbeat_nonce'], 10, 3);
    }

    public static function handle_start(): void
    {
        self::authorize_request();
        $state = self::start_scan();
        if ($state === null) {
            wp_send_json_error(['message' => __('A scan could not be started. Please try again.', FIFU_SLUG)], 500);
        }
        wp_send_json_success(self::public_state($state) + ['already_running' => !empty($state['already_running'])]);
    }

    public static function handle_next(): void
    {
        self::authorize_request();
        $result = self::process_next();
        if (!empty($result['error'])) {
            wp_send_json_error(['message' => $result['error']], 500);
        }
        wp_send_json_success($result);
    }

    public static function handle_status(): void
    {
        self::authorize_request();
        $owner = Fifu_Url_Validation_Worker::acquire_option_lock(self::STATE_LOCK_OPTION, self::LOCK_LEASE_SECONDS);
        $state = self::get_state();
        if ($owner !== false) {
            try {
                if (is_array($state)) {
                    self::ensure_total_urls($state);
                }
                if (is_array($state) && $state['status'] === 'running' && self::is_stale($state)) {
                    $paused = $state;
                    $paused['status'] = 'paused';
                    $paused['last_activity_at'] = gmdate('Y-m-d H:i:s');
                    if (self::save_state($paused)) {
                        $state = $paused;
                    }
                }
            } finally {
                Fifu_Url_Validation_Worker::release_option_lock(self::STATE_LOCK_OPTION, $owner);
            }
        }
        wp_send_json_success(is_array($state) ? self::public_state($state) + ($owner === false ? ['busy' => true] : []) : ['status' => 'idle', 'processed' => 0]);
    }

    public static function handle_resume(): void
    {
        self::authorize_request();
        $owner = Fifu_Url_Validation_Worker::acquire_option_lock(self::STATE_LOCK_OPTION, self::LOCK_LEASE_SECONDS);
        if ($owner === false) {
            wp_send_json_error(['code' => 'scan_busy', 'message' => __('Another scan request is updating progress. Please retry shortly.', FIFU_SLUG)], 409);
        }
        $response = null;
        $error = null;
        $errorStatus = 409;
        try {
            $state = self::get_state();
            if (!is_array($state) || !in_array($state['status'], ['paused', 'failed', 'running'], true)) {
                $error = ['message' => __('There is no scan to resume. Start a new scan instead.', FIFU_SLUG)];
            } elseif (!self::ensure_total_urls($state)) {
                $error = ['message' => __('The scan total could not be loaded. Your progress is saved; please try again.', FIFU_SLUG)];
                $errorStatus = 500;
            } else {
                $resumed = $state;
                $resumed['status'] = 'running';
                $resumed['last_activity_at'] = gmdate('Y-m-d H:i:s');
                if (!self::save_state($resumed)) {
                    $error = ['message' => __('The scan could not be resumed. Please reload and try again.', FIFU_SLUG)];
                    $errorStatus = 500;
                } else {
                    $response = self::public_state($resumed);
                }
            }
        } finally {
            Fifu_Url_Validation_Worker::release_option_lock(self::STATE_LOCK_OPTION, $owner);
        }
        if ($error !== null) {
            wp_send_json_error($error, $errorStatus);
        }
        wp_send_json_success($response);
    }

    public static function handle_pause(): void
    {
        self::authorize_request();
        $owner = Fifu_Url_Validation_Worker::acquire_option_lock(self::STATE_LOCK_OPTION, self::LOCK_LEASE_SECONDS);
        if ($owner === false) {
            wp_send_json_error(['code' => 'scan_busy', 'message' => __('The current image check is still finishing. Please retry shortly.', FIFU_SLUG)], 409);
        }
        $response = null;
        $error = null;
        try {
            $state = self::get_state();
            if (!is_array($state) || in_array($state['status'], ['idle', 'completed'], true)) {
                $response = is_array($state) ? self::public_state($state) : ['status' => 'idle', 'processed' => 0];
            } else {
                if ($state['status'] === 'running') {
                    $state['status'] = 'paused';
                    $state['last_activity_at'] = gmdate('Y-m-d H:i:s');
                    if (!self::save_state($state)) {
                        $error = ['message' => __('The scan could not be paused safely. Please retry.', FIFU_SLUG)];
                    }
                }
                if ($error === null) {
                    $response = self::public_state($state);
                }
            }
        } finally {
            Fifu_Url_Validation_Worker::release_option_lock(self::STATE_LOCK_OPTION, $owner);
        }
        if ($error !== null) {
            wp_send_json_error($error, 500);
        }
        wp_send_json_success($response);
    }

    public static function handle_refresh_nonce(): void
    {
        if (!is_user_logged_in()) {
            wp_send_json_error([
                'code' => 'session_expired',
                'message' => __('Your login session expired. Log in again, then resume the scan. Your progress is saved.', FIFU_SLUG),
            ], 401);
        }
        if (!current_user_can('manage_options')) {
            wp_send_json_error([
                'code' => 'forbidden',
                'message' => __('You are no longer allowed to scan featured image URLs.', FIFU_SLUG),
            ], 403);
        }

        wp_send_json_success([
            'nonce' => wp_create_nonce('fifu_manual_url_scan'),
            'broken_links_nonce' => wp_create_nonce('fifu_broken_links'),
        ]);
    }

    /** Adds a fresh action nonce to authenticated WordPress Heartbeat responses. */
    public static function refresh_heartbeat_nonce(array $response, array $data, string $screenId = ''): array
    {
        if (!empty($data['fifu_manual_scan_nonce_refresh']) && current_user_can('manage_options')) {
            $response['fifu_manual_scan_nonce'] = wp_create_nonce('fifu_manual_url_scan');
            $response['fifu_broken_links_nonce'] = wp_create_nonce('fifu_broken_links');
        }
        return $response;
    }

    /** @return array<string, mixed>|null */
    public static function start_scan(): ?array
    {
        $owner = Fifu_Url_Validation_Worker::acquire_option_lock(self::STATE_LOCK_OPTION, self::LOCK_LEASE_SECONDS);
        if ($owner === false) {
            $state = self::get_state();
            if (is_array($state)) {
                $state['already_running'] = $state['status'] === 'running';
            }
            return $state;
        }

        try {
            $state = self::get_state();
            if (is_array($state) && !self::ensure_total_urls($state)) {
                return null;
            }
            if (is_array($state) && $state['status'] === 'running') {
                if (!self::is_stale($state)) {
                    $state['already_running'] = true;
                    return $state;
                }
                $paused = $state;
                $paused['status'] = 'paused';
                $paused['last_activity_at'] = gmdate('Y-m-d H:i:s');
                return self::save_state($paused) ? $paused : $state;
            }
            if (is_array($state) && in_array($state['status'], ['paused', 'failed'], true)) {
                return $state;
            }

            $repository = new Fifu_Url_Validation_Repository();
            $upperBoundary = $repository->get_manual_scan_upper_boundary();
            if ($upperBoundary === false) {
                return null;
            }
            $totalUrls = $upperBoundary === null
                ? 0
                : $repository->get_manual_scan_total_count($upperBoundary);
            if ($totalUrls === false) {
                return null;
            }
            $now = gmdate('Y-m-d H:i:s');
            $state = [
                'scan_id' => md5(uniqid((string) mt_rand(), true)),
                'cursor' => '',
                'upper_boundary' => $upperBoundary ?? '',
                'processed' => 0,
                'total_urls' => $totalUrls,
                'started_at' => $now,
                'last_activity_at' => $now,
                'status' => 'running',
            ];
            $saved = is_array(self::get_state())
                ? update_option(self::STATE_OPTION, $state)
                : add_option(self::STATE_OPTION, $state, '', 'no');
            return $saved ? $state : null;
        } finally {
            Fifu_Url_Validation_Worker::release_option_lock(self::STATE_LOCK_OPTION, $owner);
        }
    }

    /** @return array<string, mixed> */
    public static function process_next(): array
    {
        $owner = Fifu_Url_Validation_Worker::acquire_option_lock(self::STATE_LOCK_OPTION, self::LOCK_LEASE_SECONDS);
        if ($owner === false) {
            return self::public_state(self::get_state() ?? ['status' => 'idle', 'processed' => 0]) + ['busy' => true];
        }
        $state = self::get_state();
        if (!is_array($state)) {
            Fifu_Url_Validation_Worker::release_option_lock(self::STATE_LOCK_OPTION, $owner);
            return ['error' => __('No manual scan is active. Start a scan first.', FIFU_SLUG)];
        }
        if ($state['status'] !== 'running') {
            Fifu_Url_Validation_Worker::release_option_lock(self::STATE_LOCK_OPTION, $owner);
            return self::public_state($state);
        }

        $sharedOwner = false;
        try {
            $sharedOwner = Fifu_Url_Validation_Worker::acquire_validation_lock();
            if ($sharedOwner === false) {
                return self::public_state($state) + ['busy' => true];
            }

            $state = self::get_state();
            if (!is_array($state) || $state['status'] !== 'running') {
                return is_array($state) ? self::public_state($state) : ['status' => 'idle', 'processed' => 0];
            }

            $repository = new Fifu_Url_Validation_Repository();
            try {
                $row = $repository->get_next_manual_scan_url((string) $state['cursor'], (string) $state['upper_boundary']);
            } catch (RuntimeException $exception) {
                return self::fail_scan($state, __('The next image could not be loaded from the database. Your scan progress is saved; resume to try again.', FIFU_SLUG));
            }
            if ($row === null) {
                $completed = $state;
                $completed['status'] = 'completed';
                $completed['last_activity_at'] = gmdate('Y-m-d H:i:s');
                if (!self::save_state($completed)) {
                    return self::fail_scan($state, __('The scan finished, but its completion could not be saved. Please resume the scan.', FIFU_SLUG));
                }
                return self::public_state($completed);
            }

            // Refresh activity before the bounded HTTP request so stale scans remain resumable.
            $activeState = $state;
            $activeState['last_activity_at'] = gmdate('Y-m-d H:i:s');
            if (!self::save_state($activeState)) {
                return self::fail_scan($state, __('Scan progress could not be saved. Please retry.', FIFU_SLUG));
            }
            $state = $activeState;

            $valid = Fifu_Url_Validation_Checker::is_valid($row['url']);
            if (!$repository->record_attempt($row['hash'], $valid, gmdate('Y-m-d H:i:s'))) {
                return self::fail_scan($state, __('The image check could not be saved. The scan position was not advanced; please retry.', FIFU_SLUG));
            }

            $advanced = $state;
            $advanced['cursor'] = $row['hash'];
            $advanced['processed'] = (int) $state['processed'] + 1;
            $advanced['last_activity_at'] = gmdate('Y-m-d H:i:s');
            if (!self::save_state($advanced)) {
                return self::fail_scan($state, __('The image was checked, but scan progress could not be saved. Please resume the scan.', FIFU_SLUG));
            }
            return self::public_state($advanced) + ['processed_one' => true];
        } finally {
            if ($sharedOwner !== false) {
                Fifu_Url_Validation_Worker::release_validation_lock($sharedOwner);
            }
            Fifu_Url_Validation_Worker::release_option_lock(self::STATE_LOCK_OPTION, $owner);
        }
    }

    /** @return array<string, mixed>|null */
    private static function get_state(): ?array
    {
        $state = get_option(self::STATE_OPTION, false);
        return is_array($state) ? $state : null;
    }

    /** @param array<string, mixed> $state */
    private static function save_state(array $state): bool
    {
        $updated = update_option(self::STATE_OPTION, $state);
        return $updated || get_option(self::STATE_OPTION, false) === $state;
    }

    /**
     * Backfills total progress for scans saved before the total was persisted.
     *
     * The caller holds the scan-state lock before invoking this method.
     *
     * @param array<string, mixed> $state
     */
    private static function ensure_total_urls(array &$state): bool
    {
        if (array_key_exists('total_urls', $state)) {
            $state['total_urls'] = max(0, (int) $state['total_urls']);
            return true;
        }

        $upperBoundary = (string) ($state['upper_boundary'] ?? '');
        if ($upperBoundary === '') {
            $totalUrls = 0;
        } else {
            $repository = new Fifu_Url_Validation_Repository();
            $totalUrls = $repository->get_manual_scan_total_count($upperBoundary);
            if ($totalUrls === false) {
                return false;
            }
        }

        $state['total_urls'] = $totalUrls;
        return self::save_state($state);
    }

    /** @param array<string, mixed> $state
     *  @return array<string, mixed>
     */
    private static function fail_scan(array $state, string $message): array
    {
        $state['status'] = 'failed';
        $state['last_activity_at'] = gmdate('Y-m-d H:i:s');
        self::save_state($state);
        return ['error' => $message, 'status' => 'failed', 'processed' => (int) $state['processed']];
    }

    /** @param array<string, mixed> $state
     *  @return array<string, mixed>
     */
    private static function public_state(array $state): array
    {
        return [
            'scan_id' => (string) ($state['scan_id'] ?? ''),
            'processed' => max(0, (int) ($state['processed'] ?? 0)),
            'total_urls' => max(0, (int) ($state['total_urls'] ?? 0)),
            'status' => (string) ($state['status'] ?? 'idle'),
            'last_activity_at' => (string) ($state['last_activity_at'] ?? ''),
        ];
    }

    /** @param array<string, mixed> $state */
    private static function is_stale(array $state): bool
    {
        $last = strtotime((string) ($state['last_activity_at'] ?? '') . ' UTC');
        return $last === false || (time() - $last) > self::STALE_AFTER_SECONDS;
    }

    private static function authorize_request(): void
    {
        if (!current_user_can('manage_options')) {
            wp_send_json_error([
                'code' => is_user_logged_in() ? 'forbidden' : 'session_expired',
                'message' => is_user_logged_in()
                    ? __('You are no longer allowed to scan featured image URLs.', FIFU_SLUG)
                    : __('Your login session expired. Log in again, then resume the scan. Your progress is saved.', FIFU_SLUG),
            ], is_user_logged_in() ? 403 : 401);
        }
        $nonce = isset($_POST['nonce']) ? sanitize_text_field(wp_unslash($_POST['nonce'])) : '';
        if (!$nonce || !wp_verify_nonce($nonce, 'fifu_manual_url_scan')) {
            wp_send_json_error([
                'code' => 'nonce_expired',
                'message' => __('The scan security token expired. Refreshing authorization…', FIFU_SLUG),
            ], 403);
        }
    }
}
