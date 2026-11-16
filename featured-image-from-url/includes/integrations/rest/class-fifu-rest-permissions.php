<?php

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

final class Fifu_Rest_Permissions {

    public static function private_data(\WP_REST_Request $request) {
        if (!current_user_can('manage_options')) {
            return new \WP_Error('rest_forbidden', __('Private'), array('status' => 401));
        }

        $nonce = (string) $request->get_header('X-WP-Nonce');
        if ($nonce !== '' && !wp_verify_nonce($nonce, 'wp_rest')) {
            return new \WP_Error('rest_forbidden', __('Private'), array('status' => 401));
        }

        return true;
    }

    public static function quick_edit_variations_read(\WP_REST_Request $request) {
        $result = self::quick_edit_authorize_target($request, 'parent_id');
        if ($result !== true) {
            return $result;
        }

        $parent_id = self::quick_edit_target_id($request, 'parent_id');
        $product = function_exists('wc_get_product') ? wc_get_product($parent_id) : null;
        if (get_post_type($parent_id) !== 'product' || !is_object($product)) {
            return new \WP_Error('fifu_quick_edit_parent_not_found', __('The variable product could not be found.'), ['status' => 404]);
        }

        $is_variable = (method_exists($product, 'is_type') && $product->is_type('variable'))
            || (method_exists($product, 'get_type') && $product->get_type() === 'variable');
        if (!$is_variable) {
            return new \WP_Error('fifu_quick_edit_parent_not_variable', __('The post is not a variable product.'), ['status' => 400]);
        }

        return true;
    }

    public static function quick_edit_item_read(\WP_REST_Request $request) {
        return self::quick_edit_authorize_target($request, 'post_id');
    }

    private static function quick_edit_authorize_target(\WP_REST_Request $request, string $parameter) {
        if (!current_user_can('publish_posts')) {
            return new \WP_Error('rest_forbidden', __('Private'), ['status' => 401]);
        }

        $nonce = (string) $request->get_header('X-WP-Nonce');
        if ($nonce !== '' && !wp_verify_nonce($nonce, 'wp_rest')) {
            return new \WP_Error('rest_forbidden', __('Private'), ['status' => 401]);
        }

        $post_id = self::quick_edit_target_id($request, $parameter);
        if ($post_id === null) {
            return new \WP_Error('rest_invalid_param', __('A positive target ID is required.'), ['status' => 400]);
        }

        $post = get_post($post_id);
        if (!$post) {
            $code = $parameter === 'parent_id' ? 'fifu_quick_edit_parent_not_found' : 'fifu_quick_edit_item_not_found';
            $message = $parameter === 'parent_id'
                ? __('The variable product could not be found.')
                : __('The Quick Edit item could not be found.');
            return new \WP_Error($code, $message, ['status' => 404]);
        }

        if (!current_user_can('edit_post', $post_id)) {
            return new \WP_Error('rest_forbidden', __('Private'), ['status' => 403]);
        }

        return true;
    }

    private static function quick_edit_target_id(\WP_REST_Request $request, string $parameter): ?int {
        $value = $request->get_param($parameter);
        if (!is_int($value) && !(is_string($value) && preg_match('/^[0-9]+$/D', $value))) {
            return null;
        }

        $post_id = (int) $value;
        return $post_id > 0 ? $post_id : null;
    }

    public static function public_access(\WP_REST_Request $request): bool {
        return true;
    }
}
