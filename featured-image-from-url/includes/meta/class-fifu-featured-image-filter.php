<?php

defined('ABSPATH') || exit;

/**
 * Replaces featured image HTML with FIFU managed content.
 */
class Fifu_Featured_Image_Filter {

    /**
     * Filters post thumbnail HTML to inject FIFU managed media.
     *
     * @param mixed        $html
     * @param mixed        $post_id
     * @param mixed        $post_thumbnail_id
     * @param array|string|null $size
     * @param array|null   $attr
     * @return mixed
     */
    public static function filter_post_thumbnail_html($html, $post_id, $post_thumbnail_id, $size = null, $attr = null) {
        global $FIFU_SESSION;

        if (!is_string($html) || $html === '') {
            return $html;
        }

        $post_id = is_numeric($post_id) ? (int) $post_id : 0;

        if ($post_id <= 0) {
            return $html;
        }

        $image = new WP_HTML_Tag_Processor($html);
        if (!$image->next_tag('IMG')) {
            return $html;
        }

        $src = $image->get_attribute('src');
        if (is_string($src) && isset($FIFU_SESSION[$src]) && strpos($html, 'fifu-replaced') !== false) {
            return $html;
        }

        $url = self::get_direct_image_url($post_id);
        if ($url !== null && class_exists('Fifu_Url_Validation_Queue')) {
            Fifu_Url_Validation_Queue::enqueue_featured_image_url($url);
        }

        if (!$url && Fifu_Image_Display_Policy::should_hide_featured_media()) {
            return '';
        }

        if (Fifu_Options_Utils::is_on('fifu_redirection') && !is_admin() && !is_front_page() && !is_home()
            && $image->get_attribute('fifu-category') === null && $image->get_attribute('data-fifu-forwarding-url') === null) {
            $forwarding_url = Fifu_Post_Redirection_Read_Service::get_redirection_url($post_id);
            if ($forwarding_url !== null) {
                $image->set_attribute('data-fifu-forwarding-url', $forwarding_url);
            }
        }

        $custom_alt = $url ? Fifu_Post_Image_Alt_Read_Service::get_image_alt($post_id) : null;
        if (!$custom_alt || $image->get_attribute('alt') !== null) {
            // WordPress title filters can return character references intended for display.
            $text = html_entity_decode(strip_tags($custom_alt ?: get_the_title($post_id)), ENT_QUOTES | ENT_HTML5, 'UTF-8');
            if (!$custom_alt || $text !== '') {
                $image->set_attribute('alt', $text);
                $image->set_attribute('title', $text);
            }
        }

        if ($url && preg_match('~^https?://~i', $url) && $image->get_attribute('data-fifu-managed-image') === null) {
            $fallback_url = Fifu_Settings_Manager::sanitize_error_url(get_option('fifu_error_url'));
            if ($fallback_url !== null && $fallback_url !== '') {
                $image->set_attribute('data-fifu-managed-image', '1');
            }
        }

        return $image->get_updated_html();
    }

    private static function get_direct_image_url(int $post_id): ?string {
        if (!class_exists('Fifu_Post_Image_Url_Read_Service')) {
            return null;
        }

        return Fifu_Post_Image_Url_Read_Service::get_image_url($post_id);
    }

}
