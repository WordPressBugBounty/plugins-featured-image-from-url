<?php
declare(strict_types=1);

defined('ABSPATH') || exit;

final class Fifu_Post_Redirection_Read_Service
{
    public static function get_redirection_url(int $postId): ?string
    {
        $manager = function_exists('fifu_db2_manager') ? fifu_db2_manager() : null;
        $mapping = $manager instanceof Fifu_Db2_Manager ? $manager->getPostMapping($postId, 'redirect', 0) : null;
        $url = $mapping['url'] ?? get_post_meta($postId, 'fifu_redirection_url', true);
        return is_string($url) && $url !== '' ? (esc_url_raw($url, ['http', 'https']) ?: null) : null;
    }
}
