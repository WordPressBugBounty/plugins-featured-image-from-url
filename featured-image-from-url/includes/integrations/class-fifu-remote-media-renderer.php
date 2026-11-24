<?php

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

final class Fifu_Remote_Media_Renderer
{
    /**
     * Starts buffering remote media replacements.
     */
    public static function start_buffer(): void
    {
        ob_start([self::class, 'filter_buffer']);
    }

    /**
     * Filters the output buffer for remote media tags.
     */
    public static function filter_buffer(string $buffer): string
    {
        global $FIFU_SESSION;

        if ($buffer === '' || isset($_REQUEST['ct_builder']) || isset($_REQUEST['bricks']) || isset($_REQUEST['fb-edit'])) {
            return $buffer;
        }

        $buffer = Fifu_Social_Meta_Filter::filter_og_images($buffer);
        if (empty($FIFU_SESSION)) {
            return $buffer;
        }

        $preloads = '';
        $buffer = Fifu_Media_Tag_Processor::filter_images($buffer, static function ($html, $url) use (&$FIFU_SESSION, &$preloads) {
            $previous_url = $FIFU_SESSION['cdn-new-old'][$url] ?? null;
            $data = $FIFU_SESSION[$url] ?? $FIFU_SESSION[$previous_url] ?? null;
            if (empty($data['featured']) || !empty($data['local']) || strpos($html, 'fifu-replaced') !== false) {
                return $html;
            }

            if (is_single()) {
                $preloads .= '<link rel="preload" as="image" href="' . esc_url($url) . '">' . "\n";
            }

            $post_id = (int) $data['post_id'];
            $image = new WP_HTML_Tag_Processor($html);
            $image->next_tag('IMG');
            $image->set_attribute('fifu-featured', (string) $data['featured']);
            if (!empty($data['category'])) {
                $image->set_attribute('fifu-category', '1');
            }
            $image->set_attribute(get_post_type($post_id) === 'product' ? 'product-id' : 'post-id', (string) $post_id);

            $width = $data['theme-width'] ?? null;
            $height = $data['theme-height'] ?? null;
            if ($width && $height) {
                $image->set_attribute('theme-width', (string) $width);
                $image->set_attribute('theme-height', (string) $height);
            }
            if (Fifu_Speedup_Url_Service::is_speedup_url($url)) {
                $image->set_attribute('srcset', Fifu_Speedup_Url_Service::get_srcset($url));
                $image->set_attribute('sizes', "(max-width:{$width}px) 100vw, {$width}px");
            }

            return Fifu_Featured_Image_Filter::filter_post_thumbnail_html($image->get_updated_html(), $post_id, null, null, null);
        });

        if ($preloads !== '') {
            $buffer = Fifu_Media_Tag_Processor::insert_before_head_close($buffer, $preloads);
        }

        return Fifu_Media_Tag_Processor::filter_backgrounds($buffer, static function ($url) use (&$FIFU_SESSION) {
            $data = $FIFU_SESSION[$url] ?? null;
            return $data && empty($data['local']) ? $data['post_id'] : null;
        }, 'fifu-replaced');
    }

}
