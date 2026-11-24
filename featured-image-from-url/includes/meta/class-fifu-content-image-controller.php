<?php

defined( 'ABSPATH' ) || exit;

/**
 * Controls how post content interacts with the featured image.
 */
class Fifu_Content_Image_Controller {

    /**
     * Prepends the featured image to the rendered post content.
     *
     * @param mixed $content Original post content.
     */
    public static function append_featured_image( $content ) {
        if ( ! is_string( $content ) ) {
            return $content;
        }

        if ( Fifu_Options_Utils::is_off( 'fifu_pcontent_add' ) ) {
            return $content;
        }

        $post_types_string = (string) get_option( 'fifu_pcontent_types' );
        $post_types_array  = array_filter(
            array_map( 'trim', explode( ',', $post_types_string ) )
        );

        if ( $post_types_string && ! is_singular( $post_types_array ) ) {
            return $content;
        }

        if ( has_post_thumbnail() ) {
            return '<div style="text-align:center">' . get_the_post_thumbnail() . '</div>' . $content;
        }

        return $content;
    }

    /**
     * Removes the first content image that exactly matches the featured image URL.
     *
     * @param mixed $content Original post content.
     */
    public static function remove_duplicate_featured_from_content( $content ) {
        if ( ! is_string( $content ) ) {
            return $content;
        }

        if ( Fifu_Options_Utils::is_off( 'fifu_pcontent_remove' ) ) {
            return $content;
        }

        $post_types_string = (string) get_option( 'fifu_pcontent_types' );
        $post_types_array  = array_filter(
            array_map( 'trim', explode( ',', $post_types_string ) )
        );

        if ( $post_types_string && ! is_singular( $post_types_array ) ) {
            return $content;
        }

        global $post;
        if ( ! isset( $post->ID ) ) {
            return $content;
        }

        $attachment_id  = (int) get_post_thumbnail_id( $post->ID );
        $attachment_url = $attachment_id ? wp_get_attachment_url( $attachment_id ) : '';

        if ( ! $attachment_url ) {
            return $content;
        }

        $target = trim( html_entity_decode( $attachment_url, ENT_QUOTES | ENT_HTML5 ) );
        return Fifu_Media_Tag_Processor::remove_first_image_with_src( $content, $target );
    }
}
