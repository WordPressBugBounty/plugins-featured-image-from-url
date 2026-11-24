<?php

defined( 'ABSPATH' ) || exit;

/**
 * Applies thumbnail callbacks (which can remove the entire image) to actual IMG tags.
 */
final class Fifu_Media_Tag_Processor extends WP_HTML_Tag_Processor {

    public static function filter_images( string $html, callable $filter ): string {
        $tags = new self( $html );
        $copied = 0;
        $output = '';

        while ( $tags->next_tag( 'IMG' ) ) {
            $src = $tags->get_attribute( 'src' );
            if ( ! is_string( $src ) || $src === '' ) {
                continue;
            }

            list( $start, $length ) = $tags->current_tag_range();
            $image = substr( $html, $start, $length );
            $updated = $filter( $image, $src );
            if ( $updated === $image ) {
                continue;
            }

            $output .= substr( $html, $copied, $start - $copied ) . $updated;
            $copied = $start + $length;
        }

        return $copied ? $output . substr( $html, $copied ) : $html;
    }

    private function current_tag_range(): array {
        $this->set_bookmark( 'current' );
        $span = $this->bookmarks['current'];
        // WordPress 6.2–6.4 stored the inclusive end offset instead of the length.
        return array( $span->start, $span->length ?? ( $span->end - $span->start + 1 ) );
    }

    public static function remove_first_image_with_src( string $html, string $target ): string {
        $tags = new self( $html );
        while ( $tags->next_tag( 'IMG' ) ) {
            $src = $tags->get_attribute( 'src' );
            if ( is_string( $src ) && trim( $src ) === $target ) {
                list( $start, $length ) = $tags->current_tag_range();
                return substr_replace( $html, '', $start, $length );
            }
        }
        return $html;
    }

    public static function remove_picture_sources( string $html ): string {
        if ( false === stripos( $html, '<source' ) ) {
            return $html;
        }

        $tags = new self( $html );
        $in_picture = false;
        $copied = 0;
        $output = '';
        while ( $tags->next_tag( array( 'tag_closers' => 'visit' ) ) ) {
            $name = $tags->get_tag();
            if ( 'PICTURE' === $name ) {
                $in_picture = ! $tags->is_tag_closer();
            } elseif ( $in_picture && 'SOURCE' === $name ) {
                list( $start, $length ) = $tags->current_tag_range();
                $output .= substr( $html, $copied, $start - $copied );
                $copied = $start + $length;
            }
        }
        return $copied ? $output . substr( $html, $copied ) : $html;
    }

    public static function insert_before_head_close( string $html, string $links ): string {
        $tags = new self( $html );
        while ( $tags->next_tag( array( 'tag_name' => 'HEAD', 'tag_closers' => 'visit' ) ) ) {
            if ( $tags->is_tag_closer() ) {
                $tags->set_bookmark( 'head' );
                return substr_replace( $html, $links, $tags->bookmarks['head']->start, 0 );
            }
        }
        return $html;
    }

    public static function filter_backgrounds( string $html, callable $post_id_for_url, string $replaced_marker ): string {
        if ( stripos( $html, 'background-image' ) === false ) {
            return $html;
        }

        $tags = new WP_HTML_Tag_Processor( $html );
        while ( $tags->next_tag() ) {
            $style = $tags->get_attribute( 'style' );
            if ( ! is_string( $style ) || ! preg_match( '~(?:^|;)\s*background-image\s*:\s*url\(\s*(["\']?)(.*?)\1\s*\)~is', $style, $matches ) ) {
                continue;
            }

            if ( strpos( (string) $tags->get_attribute( 'class' ), $replaced_marker ) !== false || $tags->get_attribute( $replaced_marker ) !== null ) {
                continue;
            }

            $post_id = $post_id_for_url( trim( $matches[2] ) );
            if ( $post_id ) {
                $tags->set_attribute( 'post-id', (string) $post_id );
            }
        }

        return $tags->get_updated_html();
    }
}
