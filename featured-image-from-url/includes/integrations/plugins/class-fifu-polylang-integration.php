<?php

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

final class Fifu_Polylang_Integration
{
    /**
     * Prevent nested Polylang image synchronization.
     */
    private static bool $synchronizing_image = false;

    private static function get_author_id(): int
    {
        if (function_exists('fifu_get_author')) {
            $author = (int) fifu_get_author();
            if ($author > 0) {
                return $author;
            }
        }

        if (
            class_exists('Fifu_Options_Utils', false)
            && method_exists('Fifu_Options_Utils', 'get_author')
        ) {
            $author = (int) Fifu_Options_Utils::get_author();
            if ($author > 0) {
                return $author;
            }
        }

        if (defined('FIFU_AUTHOR')) {
            $author = (int) FIFU_AUTHOR;
            if ($author > 0) {
                return $author;
            }
        }

        return 7777777777;
    }

    public static function register_hooks(): void
    {
        add_filter(
            'pll_copy_post_metas',
            [self::class, 'on_copy_post_metas'],
            10,
            5
        );

        add_action(
            'pll_save_post',
            [self::class, 'on_save_post'],
            20,
            3
        );
    }

    /**
     * Prevent Polylang from copying a FIFU-managed attachment ID.
     *
     * The normal Free image URL metadata remains available for Polylang to
     * copy. Product-gallery and image-list synchronization are Premium-only.
     *
     * @param mixed $metas
     * @param mixed $sync
     * @param mixed $from
     * @param mixed $to
     * @param mixed $lang
     * @return mixed
     */
    public static function on_copy_post_metas(
        $metas,
        $sync,
        $from,
        $to,
        $lang
    ) {
        if (!is_array($metas)) {
            return $metas;
        }

        $sync = is_bool($sync)
            ? $sync
            : in_array($sync, [1, '1'], true);

        if (!$sync) {
            $from = is_numeric($from) ? (int) $from : 0;
            $to = is_numeric($to) ? (int) $to : 0;

            if ($from <= 0 || $to <= 0 || $from === $to) {
                return $metas;
            }

            $sourceUrl =
                Fifu_Post_Image_Url_Read_Service::get_image_url(
                    $from
                );

            if (!is_string($sourceUrl)) {
                return $metas;
            }

            $sourceUrl = trim($sourceUrl);

            if ($sourceUrl === '') {
                return $metas;
            }

            /*
             * Use Free's supported featured-image writer.
             *
             * Only exclude native thumbnail metadata after
             * FIFU has successfully handled the image copy.
             */
            $copied = Fifu_Developer_Media_Service::set_image(
                $to,
                $sourceUrl
            );

            if ($copied) {
                $metas = self::remove_thumbnail_meta($metas);
            }

            return $metas;
        }

        /*
         * Existing translation synchronization.
         *
         * This filter must only select metadata names.
         * DB2 image synchronization occurs in on_save_post().
         */
        $to = is_numeric($to) ? (int) $to : 0;

        if ($to <= 0) {
            return $metas;
        }

        if (!self::meta_list_contains($metas, '_thumbnail_id')) {
            return $metas;
        }

        $thumbnailId = (int) get_post_thumbnail_id($to);

        if (self::is_fifu_managed_attachment($thumbnailId)) {
            $metas = self::remove_thumbnail_meta($metas);
        }

        return $metas;
    }

    private static function is_fifu_managed_attachment(
        int $attachmentId
    ): bool {
        if ($attachmentId <= 0) {
            return false;
        }

        if (
            class_exists('Fifu_Attachment_Update_Service', false)
            && method_exists(
                'Fifu_Attachment_Update_Service',
                'is_fifu_owned'
            )
        ) {
            return Fifu_Attachment_Update_Service::is_fifu_owned(
                $attachmentId
            );
        }

        if (function_exists('fifu_is_fifu_attachment')) {
            return fifu_is_fifu_attachment($attachmentId);
        }

        $author = (int) get_post_field(
            'post_author',
            $attachmentId
        );

        if ($author <= 0) {
            return false;
        }

        $authors = [self::get_author_id()];

        if (defined('FIFU_AUTHOR')) {
            $constantAuthor = (int) FIFU_AUTHOR;
            if ($constantAuthor > 0) {
                $authors[] = $constantAuthor;
            }
        }

        $authors[] = 7777777777;
        $authors[] = 77777;

        $authors = array_values(
            array_unique(
                array_filter(
                    array_map('intval', $authors),
                    static fn(int $candidate): bool => $candidate > 0
                )
            )
        );

        return in_array($author, $authors, true);
    }

    private static function meta_list_contains(
        array $metas,
        string $key
    ): bool {
        foreach ($metas as $metaKey => $value) {
            if ((string) $metaKey === $key) {
                return true;
            }

            if ($value === $key) {
                return true;
            }

            if (
                is_array($value)
                && in_array($key, $value, true)
            ) {
                return true;
            }
        }

        return false;
    }

    /**
     * Remove the native featured-image metadata name.
     *
     * Polylang normally passes numerically indexed metadata
     * names, but FIFU also supports associative representations.
     *
     * Retain the original indexes and relative order of all
     * unrelated metadata entries.
     *
     * @param array<mixed> $metas
     * @return array<mixed>
     */
    private static function remove_thumbnail_meta(
        array $metas
    ): array {
        foreach ($metas as $metaKey => $value) {
            if (
                (string) $metaKey === '_thumbnail_id'
                || $value === '_thumbnail_id'
            ) {
                unset($metas[$metaKey]);
            }
        }

        return $metas;
    }

    /**
     * Determine whether Polylang Custom fields synchronization
     * is enabled.
     *
     * Polylang 3.9.2 exposes its active options through PLL().
     * Its Options object implements ArrayAccess.
     *
     * When Polylang is not bootstrapped, use the stored
     * WordPress option. This also supports isolated tests.
     */
    private static function is_custom_field_sync_enabled(): bool
    {
        if (function_exists('PLL')) {
            $polylang = PLL();

            if (
                !is_object($polylang)
                || !isset($polylang->options)
            ) {
                return false;
            }

            $options = $polylang->options;
        } else {
            $options = get_option('polylang', []);
        }

        if (
            !is_array($options)
            && !($options instanceof \ArrayAccess)
        ) {
            return false;
        }

        $sync = $options['sync'] ?? null;

        return is_array($sync)
            && in_array('post_meta', $sync, true);
    }

    /**
     * Synchronize the featured image with existing translations.
     *
     * Uses Polylang's post-save lifecycle rather than its
     * metadata-selection filter.
     *
     * @param mixed $post_id
     * @param mixed $post
     * @param mixed $translations
     */
    public static function on_save_post(
        $post_id,
        $post,
        $translations
    ): void {
        if (self::$synchronizing_image) {
            return;
        }

        if (!self::is_custom_field_sync_enabled()) {
            return;
        }

        $from = is_numeric($post_id) ? (int) $post_id : 0;

        if ($from <= 0 || !is_array($translations)) {
            return;
        }

        /*
         * Use Free's existing DB2-first featured-image reader.
         */
        $sourceUrl =
            Fifu_Post_Image_Url_Read_Service::get_image_url(
                $from
            );

        if (!is_string($sourceUrl)) {
            return;
        }

        $sourceUrl = trim($sourceUrl);

        /*
         * An absent source image is not an instruction to
         * delete existing translation images.
         *
         * Empty-source deletion semantics are outside the
         * scope of this fix.
         */
        if ($sourceUrl === '') {
            return;
        }

        self::$synchronizing_image = true;

        try {
            foreach ($translations as $translationId) {
                $to = is_numeric($translationId)
                    ? (int) $translationId
                    : 0;

                if ($to <= 0 || $to === $from) {
                    continue;
                }

                /*
                 * Avoid unnecessary writes when the translation
                 * already has the same effective image URL.
                 */
                $destinationUrl =
                    Fifu_Post_Image_Url_Read_Service::get_image_url(
                        $to
                    );

                $destinationUrl = is_string($destinationUrl)
                    ? trim($destinationUrl)
                    : '';

                if ($destinationUrl === $sourceUrl) {
                    continue;
                }

                Fifu_Developer_Media_Service::set_image(
                    $to,
                    $sourceUrl
                );
            }
        } finally {
            self::$synchronizing_image = false;
        }
    }
}
