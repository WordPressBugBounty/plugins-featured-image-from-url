<?php

defined('ABSPATH') || exit;

final class Fifu_Admin_Drive_Preview {
    public const ACTION = 'fifu_drive_preview';

    public static function enqueue_assets(): void {
        wp_enqueue_script(
            'fifu-shared-js',
            plugins_url('/admin/html/js/fifu-shared.js', FIFU_PLUGIN_FILE),
            [],
            Fifu_Plugin_Info::get_enqueue_version()
        );
        wp_localize_script('fifu-shared-js', 'fifuDrivePreview', [
            'endpoint' => add_query_arg([
                'action' => self::ACTION,
                '_ajax_nonce' => wp_create_nonce(self::ACTION),
            ], admin_url('admin-ajax.php')),
        ]);
    }

    public static function get_url(string $source): string {
        if (!preg_match('~^(?:https?:)?//(drive\.google\.com|drive\.usercontent\.google\.com)/~i', $source, $match)) {
            return $source;
        }

        $host = strtolower($match[1]);
        $url = 'https://' . $host . '/' . substr($source, strlen($match[0]));
        if (str_starts_with($url, 'https://drive.google.com/file/d/') || str_starts_with($url, 'https://drive.google.com/open?')) {
            $url = fifu_convert($url);
        }

        return Fifu_Pubcdn_Url_Service::get_image_url(null, $url, null);
    }

    public static function redirect(): void {
        check_ajax_referer(self::ACTION);
        $source = isset($_GET['source']) && is_string($_GET['source']) ? wp_unslash($_GET['source']) : '';
        $preview = self::get_url($source);
        if ($preview === $source || !str_starts_with($preview, 'https://wp.fifu.app/')) {
            wp_die('', '', ['response' => 400]);
        }

        wp_redirect($preview);
        exit;
    }
}
