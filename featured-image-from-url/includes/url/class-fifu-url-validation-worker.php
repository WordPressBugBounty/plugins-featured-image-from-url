<?php

declare(strict_types=1);

defined('ABSPATH') || exit;

/**
 * Runs one queued URL check per detached admin-ajax request.
 */
final class Fifu_Url_Validation_Worker
{
    public const LOCK_OPTION = 'fifu_url_validation_worker_lock';
    private const LOCK_LEASE_SECONDS = 120;

    public static function register_hooks(): void
    {
        add_action('wp_ajax_fifu_process_url_validation', [self::class, 'handle_request']);
        add_action('wp_ajax_nopriv_fifu_process_url_validation', [self::class, 'handle_request']);
    }

    public static function handle_request(): void
    {
        $token = $_POST['token'] ?? '';
        if (function_exists('wp_unslash')) {
            $token = wp_unslash($token);
        }
        $dispatchOwner = $_POST['dispatch_owner'] ?? '';
        if (function_exists('wp_unslash')) {
            $dispatchOwner = wp_unslash($dispatchOwner);
        }

        self::process_once($token, is_string($dispatchOwner) ? $dispatchOwner : null);
        wp_die('');
    }

    /**
     * Processes at most one URL. Exposed separately so the queue behavior remains testable.
     *
     * @param mixed $token
     */
    public static function process_once($token, ?string $dispatchOwner = null): bool
    {
        if (!Fifu_Url_Validation_Queue::is_valid_worker_token($token)) {
            return false;
        }

        $lockOwner = self::acquire_validation_lock();
        if ($lockOwner === false) {
            if ($dispatchOwner !== null && $dispatchOwner !== '') {
                Fifu_Url_Validation_Queue::release_dispatch_lease($dispatchOwner);
            }
            return false;
        }

        $repository = new Fifu_Url_Validation_Repository();
        $processed = false;

        try {
            if (get_option('fifu_validate_featured_image_urls') !== 'toggleon') {
                return false;
            }

            $row = $repository->get_next_queued_url();
            if ($row === null) {
                return false;
            }

            $valid = Fifu_Url_Validation_Checker::is_valid($row['url']);
            if (!$repository->record_attempt($row['hash'], $valid, gmdate('Y-m-d H:i:s'))) {
                return false;
            }

            $processed = true;
        } finally {
            self::release_validation_lock($lockOwner);
            if ($dispatchOwner !== null && $dispatchOwner !== '') {
                Fifu_Url_Validation_Queue::release_dispatch_lease($dispatchOwner);
            }
        }

        if ($processed && $repository->get_next_queued_url() !== null) {
            Fifu_Url_Validation_Queue::dispatch_worker();
        }

        return $processed;
    }

    /** Shared by automatic and manual processing to prevent concurrent checks. */
    /** @return string|false An owner token, or false when another request owns the lock. */
    public static function acquire_validation_lock()
    {
        return self::acquire_option_lock(self::LOCK_OPTION, self::LOCK_LEASE_SECONDS);
    }

    /**
     * Acquires a non-autoloaded option lock, replacing expired owners atomically.
     *
     * @return string|false
     */
    public static function acquire_option_lock(string $option, int $leaseSeconds)
    {
        self::clear_option_cache($option);
        $current = get_option($option, false);
        $owner = time() . '-' . bin2hex(random_bytes(16));
        if ($current === false) {
            return add_option($option, $owner, '', 'no') ? $owner : false;
        }

        $timestamp = is_numeric($current) ? (int) $current : 0;
        if (is_string($current) && preg_match('/^(\d+)-/', $current, $matches)) {
            $timestamp = (int) $matches[1];
        }
        if ($timestamp <= 0 || (time() - $timestamp) <= $leaseSeconds) {
            return false;
        }

        global $wpdb;
        $table = isset($wpdb->options) ? $wpdb->options : $wpdb->prefix . 'options';
        $query = $wpdb->prepare(
            "UPDATE {$table} SET option_value = %s WHERE option_name = %s AND option_value = %s",
            $owner,
            $option,
            (string) $current
        );
        $updated = $wpdb->query($query);
        if ((int) $updated !== 1) {
            return false;
        }
        self::clear_option_cache($option);
        return $owner;
    }

    /** Deletes a lock only if this request still owns its exact token. */
    public static function release_validation_lock(string $owner): bool
    {
        return self::release_option_lock(self::LOCK_OPTION, $owner);
    }

    public static function release_option_lock(string $option, string $owner): bool
    {
        global $wpdb;
        $table = isset($wpdb->options) ? $wpdb->options : $wpdb->prefix . 'options';
        $query = $wpdb->prepare(
            "DELETE FROM {$table} WHERE option_name = %s AND option_value = %s",
            $option,
            $owner
        );
        $deleted = $wpdb->query($query);
        if ((int) $deleted > 0) {
            self::clear_option_cache($option);
            return true;
        }
        return false;
    }

    private static function clear_option_cache(string $option): void
    {
        if (function_exists('wp_cache_delete')) {
            wp_cache_delete($option, 'options');
            wp_cache_delete('alloptions', 'options');
        }
    }
}
