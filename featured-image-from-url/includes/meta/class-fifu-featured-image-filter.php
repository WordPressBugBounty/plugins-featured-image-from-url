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

        $delimiter = Fifu_Html_Attribute_Utils::get_delimiter('src', $html);
        $src = Fifu_Html_Attribute_Utils::get_attribute('src', $html);

        if (isset($FIFU_SESSION) && isset($FIFU_SESSION[$src])) {
            if (strpos($html, 'fifu-replaced') !== false) {
                return $html;
            }
        }

        $directImageUrl = self::get_direct_image_url((int) $post_id);

        if ($directImageUrl !== null && class_exists('Fifu_Url_Validation_Queue')) {
            Fifu_Url_Validation_Queue::enqueue_featured_image_url($directImageUrl);
        }

        $url = $directImageUrl;

        $title = null;

        $alt = null;
        if ($directImageUrl) {
            $alt = Fifu_Post_Image_Alt_Read_Service::get_image_alt((int) $post_id);
        }
        if (!$alt) {
            $alt = esc_attr(strip_tags(get_the_title($post_id)));
            $title = esc_attr($title ? $title : $alt);

            $custom_alt = 'alt=' . $delimiter . $alt . $delimiter
                . ' title=' . $delimiter . $title . $delimiter;

            $html = self::replace_alt_attribute($html, $custom_alt);

            $html = Fifu_Html_Attribute_Utils::ensure_alt_attribute(
                $html,
                $custom_alt
            );
        } else {
            $alt = esc_attr(strip_tags($alt));
            $title = esc_attr($title ? $title : $alt);

            if ($url && $alt) {
                $replacement = 'alt=' . $delimiter . $alt . $delimiter
                    . ' title=' . $delimiter . $title . $delimiter;

                $html = self::replace_alt_attribute($html, $replacement);
            }
        }

        if ( $url && preg_match( '~^https?://~i', (string) $url ) === 1 ) {
            $fallback_url = Fifu_Settings_Manager::sanitize_error_url( get_option( 'fifu_error_url' ) );
            if (
                $fallback_url !== null
                && $fallback_url !== ''
                && !self::has_managed_image_attribute($html)
            ) {
                $html = preg_replace(
                    '/<img\b/i',
                    '<img data-fifu-managed-image="1"',
                    $html,
                    1
                );
            }
        }

        if ($url) {
            return $html;
        }

        if (Fifu_Image_Display_Policy::should_hide_featured_media()) {
            return '';
        }

        return $html;
    }

    /**
     * Replaces an existing image ALT attribute without interpreting
     * replacement-string backreferences from user-controlled content.
     *
     * @param string $html        Image HTML.
     * @param string $replacement Escaped replacement attributes.
     * @return string
     */
    private static function replace_alt_attribute(
        string $html,
        string $replacement
    ): string {
        return preg_replace_callback(
            '/alt=[\'\"][^\'\"]*[\'\"]/',
            static function (array $matches) use ($replacement): string {
                return $replacement;
            },
            $html
        ) ?? $html;
    }

    /**
     * Checks whether an image has an actual FIFU managed-image attribute.
     *
     * Text containing the attribute name inside ALT, title, or other
     * quoted attribute values must not count as an existing attribute.
     *
     * Supports WordPress versions before WP_HTML_Tag_Processor
     * was introduced in WordPress 6.2.
     */
    private static function has_managed_image_attribute(string $html): bool {
        if (class_exists('WP_HTML_Tag_Processor')) {
            $processor = new WP_HTML_Tag_Processor($html);

            return $processor->next_tag('img')
                && $processor->get_attribute('data-fifu-managed-image') !== null;
        }

        // Compatibility fallback for WordPress < 6.2.
        // Ignore quoted attribute values when detecting the marker.
        return preg_match(
            '~(?:"[^"]*"|\'[^\']*\')(*SKIP)(*F)|\sdata-fifu-managed-image\s*=~i',
            $html
        ) === 1;
    }

    private static function get_direct_image_url(int $post_id): ?string {
        if (!class_exists('Fifu_Post_Image_Url_Read_Service')) {
            return null;
        }

        return Fifu_Post_Image_Url_Read_Service::get_image_url($post_id);
    }

}
