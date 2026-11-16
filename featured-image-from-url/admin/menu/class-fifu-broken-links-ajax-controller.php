<?php

declare(strict_types=1);

defined('ABSPATH') || exit;

/**
 * Supplies broken featured-image URLs to the Link Checker table.
 */
final class Fifu_Broken_Links_Ajax_Controller
{
    public static function register_hooks(): void
    {
        add_action('wp_ajax_fifu_broken_links', [self::class, 'handle_request']);
    }

    public static function handle_request(): void
    {
        check_ajax_referer('fifu_broken_links', 'nonce');
        if (!current_user_can('manage_options')) {
            wp_send_json_error(['message' => __('You are not allowed to view broken links.', FIFU_SLUG)], 403);
        }

        $repository = new Fifu_Url_Validation_Repository();
        $drawInput = $_POST['draw'] ?? 0;
        $draw = is_scalar($drawInput) ? absint(wp_unslash((string) $drawInput)) : 0;
        $startInput = $_POST['start'] ?? 0;
        $start = is_scalar($startInput) ? absint(wp_unslash((string) $startInput)) : 0;
        $lengthInput = $_POST['length'] ?? 10;
        $length = is_scalar($lengthInput) ? (int) wp_unslash((string) $lengthInput) : 10;
        if ($length <= 0) {
            $length = 10;
        }
        $searchValue = $_POST['search']['value'] ?? '';
        $search = is_scalar($searchValue) ? sanitize_text_field(wp_unslash((string) $searchValue)) : '';
        $order = $_POST['order'][0] ?? [];
        $orderColumnInput = is_array($order) ? ($order['column'] ?? 2) : 2;
        $orderColumn = is_scalar($orderColumnInput) ? absint(wp_unslash((string) $orderColumnInput)) : 2;
        $orderDirectionInput = is_array($order) ? ($order['dir'] ?? 'desc') : 'desc';
        $orderDirection = is_scalar($orderDirectionInput)
            ? sanitize_key(wp_unslash((string) $orderDirectionInput))
            : 'desc';
        $page = $repository->get_broken_featured_posts_page($start, $length, $search, $orderColumn, $orderDirection);
        $rows = [];
        foreach ($page['rows'] as $post) {
            $postId = (int) ($post['post_id'] ?? 0);
            if ($postId <= 0) {
                continue;
            }

            $editUrl = get_edit_post_link($postId);
            if (!is_string($editUrl) || $editUrl === '') {
                $editUrl = admin_url('post.php?post=' . $postId . '&action=edit');
            }

            $rows[] = [
                sprintf('<a href="%s" target="_blank" rel="noopener noreferrer">%s</a>', esc_url($editUrl), esc_html((string) ($post['post_title'] ?? ''))),
                sprintf('<a href="%s" target="_blank" rel="noopener noreferrer">%s</a>', esc_url((string) ($post['url'] ?? '')), esc_html((string) ($post['url'] ?? ''))),
                self::format_checked_at($post['validation_checked_at'] ?? null),
            ];
        }

        wp_send_json([
            'draw' => $draw,
            'recordsTotal' => (int) $page['records_total'],
            'recordsFiltered' => (int) $page['records_filtered'],
            'data' => $rows,
        ]);
    }

    /** @return array{display:string,sort:int} */
    private static function format_checked_at($utcTimestamp): array
    {
        if (!is_string($utcTimestamp) || trim($utcTimestamp) === '') {
            return ['display' => '—', 'sort' => 0];
        }

        $epoch = strtotime($utcTimestamp . ' UTC');
        if ($epoch === false) {
            return ['display' => '—', 'sort' => 0];
        }

        $format = 'Y-m-d H:i:s';
        $display = function_exists('wp_date')
            ? wp_date($format, $epoch)
            : date_i18n($format, $epoch, false);
        return [
            'display' => esc_html($display),
            'sort' => (int) $epoch,
        ];
    }
}
