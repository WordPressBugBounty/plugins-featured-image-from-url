<?php

defined('ABSPATH') || exit;

/**
 * Optimizes post content images via FIFO CDN and lazy-load replacements.
 */
class Fifu_Content_Image_Cdn_Optimizer {

    /**
     * Rewrites content images to use the public FIFU CDN plus lazy-load assets.
     *
     * @param mixed $content
     */
    public static function optimize($content) {
        if (!is_string($content)) {
            return $content;
        }

        if (!Fifu_Options_Utils::is_on('fifu_cdn_content') || empty($content)) {
            return $content;
        }

        wp_register_style('fifu-lazyload-style', plugins_url('/includes/html/css/lazyload.css', FIFU_PLUGIN_FILE), array(), Fifu_Plugin_Info::get_enqueue_version());
        wp_enqueue_style('fifu-lazyload-style');
        wp_enqueue_script('fifu-lazyload-js', plugins_url('/includes/html/js/lazyload.js', FIFU_PLUGIN_FILE), array('jquery'), Fifu_Plugin_Info::get_enqueue_version());

        global $post;
        if (!isset($post) || !isset($post->ID)) {
            return $content;
        }

        $post_id = $post->ID ?? 0;

        $content = Fifu_Media_Tag_Processor::filter_images($content, static function ($image, $url) use ($post_id) {
            if (Fifu_Jetpack_Cdn_Service::is_blocked_source($url) || stripos($url, 'data:image') === 0) {
                return $image;
            }

            $new_url = Fifu_Jetpack_Cdn_Service::build_photon_url($url, null, get_post_thumbnail_id($post_id));
            $tag = new WP_HTML_Tag_Processor($image);
            $tag->next_tag('IMG');
            $tag->set_attribute('fifu-data-src', $new_url);
            $tag->set_attribute('fifu-data-srcset', Fifu_Jetpack_Cdn_Service::build_srcset($new_url));
            $tag->set_attribute('fifu-data-sizes', 'auto');
            $tag->set_attribute('fifu-lazy', '1');
            $tag->remove_attribute('src');

            // Core URL escaping can reject data URIs. Insert only this fixed placeholder after the parsed IMG name.
            return substr_replace($tag->get_updated_html(), ' src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="', 4, 0);
        });

        return Fifu_Media_Tag_Processor::remove_picture_sources($content);
    }
}
