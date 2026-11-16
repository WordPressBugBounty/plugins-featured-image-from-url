<?php

declare(strict_types=1);

defined('ABSPATH') || exit;

/**
 * Persists URL validation queue state in the existing FIFU URL table.
 */
final class Fifu_Url_Validation_Repository
{
    private wpdb $wpdb;
    private string $tableUrl;
    private string $tableMap;
    private string $tableKey;

    public function __construct(?wpdb $wpdbInstance = null)
    {
        if ($wpdbInstance === null) {
            global $wpdb;
            $wpdbInstance = $wpdb;
        }

        $this->wpdb = $wpdbInstance;
        $this->tableUrl = $wpdbInstance->prefix . 'fifu_url';
        $this->tableMap = $wpdbInstance->prefix . 'fifu_map';
        $this->tableKey = $wpdbInstance->prefix . 'fifu_key';
    }

    public function enqueue_url(string $hash, string $url, string $queuedAt): bool
    {
        $hash = trim($hash);
        $url = trim($url);

        if ($hash === '' || !self::is_http_url($url)) {
            return false;
        }

        $retryAfterHours = Fifu_Url_Validation_Policy::RETRY_AFTER_HOURS;
        $query = $this->wpdb->prepare(
            "INSERT INTO {$this->tableUrl} (hash, url, validation_queued_at) VALUES (%s, %s, %s)
            ON DUPLICATE KEY UPDATE validation_queued_at = IF(
                validation_queued_at IS NULL
                AND (validation_checked_at IS NULL OR validation_checked_at <= DATE_SUB(%s, INTERVAL {$retryAfterHours} HOUR)),
                VALUES(validation_queued_at),
                validation_queued_at
            )",
            $hash,
            $url,
            $queuedAt,
            $queuedAt
        );

        return $this->wpdb->query($query) !== false;
    }

    /**
     * Returns the oldest queued URL.
     *
     * @return array{hash:string,url:string,validation_failures:int,validation_checked_at:string|null,validation_queued_at:string}|null
     */
    public function get_next_queued_url(): ?array
    {
        $row = $this->wpdb->get_row(
            "SELECT hash, url, validation_failures, validation_checked_at, validation_queued_at
            FROM {$this->tableUrl}
            WHERE validation_queued_at IS NOT NULL
            ORDER BY validation_queued_at ASC, hash ASC
            LIMIT 1",
            ARRAY_A
        );

        if (!is_array($row)) {
            return null;
        }

        return [
            'hash' => (string) ($row['hash'] ?? ''),
            'url' => (string) ($row['url'] ?? ''),
            'validation_failures' => max(0, (int) ($row['validation_failures'] ?? 0)),
            'validation_checked_at' => self::nullable_string($row['validation_checked_at'] ?? null),
            'validation_queued_at' => (string) ($row['validation_queued_at'] ?? ''),
        ];
    }

    public function record_attempt(string $hash, bool $succeeded, string $attemptedAt): bool
    {
        $failureSql = $succeeded
            ? '0'
            : 'GREATEST(COALESCE(validation_failures, 0), ' . Fifu_Url_Validation_Policy::BROKEN_AFTER_FAILURES . ')';
        $failureWindowSql = $succeeded ? 'NULL' : '%s';
        $prepareArgs = $succeeded
            ? [$attemptedAt, $hash]
            : [$attemptedAt, $attemptedAt, $hash];
        $query = $this->wpdb->prepare(
            "UPDATE {$this->tableUrl}
            SET validation_failures = {$failureSql},
                validation_last_counted_failure_at = {$failureWindowSql},
                validation_checked_at = %s,
                validation_queued_at = NULL
            WHERE hash = %s",
            ...$prepareArgs
        );

        return $this->wpdb->query($query) !== false;
    }

    /**
     * Returns posts whose featured image URL has failed at least once.
     *
     * @return array<int, array{post_id:int,post_title:string,url:string,validation_checked_at:string|null}>
     */
    public function get_broken_featured_posts(): array
    {
        $postsTable = $this->wpdb->posts;
        $query = "SELECT DISTINCT p.ID AS post_id, p.post_title, u.url, u.validation_checked_at
            FROM {$postsTable} p
            INNER JOIN {$this->tableMap} m ON m.post_id = p.ID AND m.key_index = 0
            INNER JOIN {$this->tableKey} k ON k.key_id = m.key_id AND k.key_type = 'image'
            INNER JOIN {$this->tableUrl} u ON u.hash = m.hash
            WHERE u.validation_failures >= " . Fifu_Url_Validation_Policy::BROKEN_AFTER_FAILURES . "
            AND p.post_status NOT IN ('trash', 'auto-draft', 'inherit')
            ORDER BY p.post_title ASC, p.ID ASC";

        $rows = $this->wpdb->get_results($query, ARRAY_A);
        if (!is_array($rows)) {
            return [];
        }

        $result = [];
        foreach ($rows as $row) {
            if (!is_array($row)) {
                continue;
            }

            $postId = (int) ($row['post_id'] ?? 0);
            if ($postId <= 0) {
                continue;
            }

            $result[] = [
                'post_id' => $postId,
                'post_title' => (string) ($row['post_title'] ?? ''),
                'url' => (string) ($row['url'] ?? ''),
                'validation_checked_at' => self::nullable_string($row['validation_checked_at'] ?? null),
            ];
        }

        return $result;
    }

    /**
     * Returns a bounded page of broken featured-image posts for DataTables.
     *
     * @return array{records_total:int,records_filtered:int,rows:array<int,array<string,mixed>>}
     */
    public function get_broken_featured_posts_page(int $start, int $length, string $search, int $orderColumn, string $orderDirection): array
    {
        $postsTable = $this->wpdb->posts;
        $base = "FROM {$postsTable} p
            INNER JOIN {$this->tableMap} m ON m.post_id = p.ID AND m.key_index = 0
            INNER JOIN {$this->tableKey} k ON k.key_id = m.key_id AND k.key_type = 'image'
            INNER JOIN {$this->tableUrl} u ON u.hash = m.hash
            WHERE p.post_status NOT IN ('trash', 'auto-draft', 'inherit')
              AND u.validation_failures >= " . Fifu_Url_Validation_Policy::BROKEN_AFTER_FAILURES;

        $recordsTotal = (int) $this->wpdb->get_var("SELECT COUNT(DISTINCT p.ID, u.hash) {$base}");
        $whereSearch = '';
        $searchArgs = [];
        if ($search !== '') {
            $escaped = method_exists($this->wpdb, 'esc_like')
                ? $this->wpdb->esc_like($search)
                : addcslashes($search, '_%\\');
            $whereSearch = ' AND (p.post_title LIKE %s OR u.url LIKE %s)';
            $like = '%' . $escaped . '%';
            $searchArgs = [$like, $like];
        }
        $recordsFiltered = $recordsTotal;
        if ($whereSearch !== '') {
            $countSql = $this->wpdb->prepare("SELECT COUNT(DISTINCT p.ID, u.hash) {$base}{$whereSearch}", ...$searchArgs);
            $recordsFiltered = (int) $this->wpdb->get_var($countSql);
        }

        $sortColumns = [0 => 'p.post_title', 1 => 'u.url', 2 => 'u.validation_checked_at'];
        $sortColumn = $sortColumns[$orderColumn] ?? 'u.validation_checked_at';
        $direction = strtoupper($orderDirection) === 'ASC' ? 'ASC' : 'DESC';
        $length = max(1, min(100, $length));
        $lastPageStart = $recordsFiltered > 0
            ? (int) (floor(($recordsFiltered - 1) / $length) * $length)
            : 0;
        $start = max(0, min($start, $lastPageStart));
        $pageSql = "SELECT DISTINCT p.ID AS post_id, p.post_title, u.url, u.validation_checked_at
            {$base}{$whereSearch}
            ORDER BY {$sortColumn} {$direction}, p.ID ASC, u.hash ASC
            LIMIT %d OFFSET %d";
        $pageArgs = array_merge($searchArgs, [$length, $start]);
        $rows = $this->wpdb->get_results($this->wpdb->prepare($pageSql, ...$pageArgs), ARRAY_A);
        if (!is_array($rows)) {
            $rows = [];
        }

        return [
            'records_total' => $recordsTotal,
            'records_filtered' => $recordsFiltered,
            'rows' => $rows,
        ];
    }

    /**
     * Returns the upper hash boundary for the eligible featured image set.
     *
     * @return string|false|null False indicates a database error; null means no eligible URLs.
     */
    public function get_manual_scan_upper_boundary()
    {
        $postsTable = $this->wpdb->posts;
        $query = "SELECT MAX(u.hash)
            FROM {$this->tableUrl} u
            WHERE EXISTS (
                SELECT 1
                FROM {$this->tableMap} m
                INNER JOIN {$this->tableKey} k ON k.key_id = m.key_id AND k.key_type = 'image'
                INNER JOIN {$postsTable} p ON p.ID = m.post_id
                WHERE m.hash = u.hash
                  AND m.key_index = 0
                  AND p.post_status NOT IN ('trash', 'auto-draft', 'inherit')
            )";
        $hash = $this->wpdb->get_var($query);
        if ($this->wpdb->last_error !== '') {
            return false;
        }

        return is_string($hash) && $hash !== '' ? $hash : null;
    }

    /**
     * Counts eligible unique URL records within the scan's saved upper boundary.
     *
     * @return int|false False indicates a database error.
     */
    public function get_manual_scan_total_count(string $upperBoundary)
    {
        if ($upperBoundary === '') {
            return 0;
        }

        $postsTable = $this->wpdb->posts;
        $query = $this->wpdb->prepare(
            "SELECT COUNT(*)
            FROM {$this->tableUrl} u
            WHERE u.hash <= %s
              AND EXISTS (
                SELECT 1
                FROM {$this->tableMap} m
                INNER JOIN {$this->tableKey} k ON k.key_id = m.key_id
                INNER JOIN {$postsTable} p ON p.ID = m.post_id
                WHERE m.hash = u.hash
                  AND m.key_index = 0
                  AND k.key_type = 'image'
                  AND p.post_status NOT IN ('trash', 'auto-draft', 'inherit')
              )",
            $upperBoundary
        );
        $count = $this->wpdb->get_var($query);
        if ($this->wpdb->last_error !== '' || $count === null || $count === false) {
            return false;
        }

        return max(0, (int) $count);
    }

    /**
     * Fetches one unique eligible URL after the cursor and at or below the scan boundary.
     *
     * @return array{hash:string,url:string,validation_failures:int,validation_checked_at:string|null}|null
     */
    public function get_next_manual_scan_url(string $cursor, string $upperBoundary): ?array
    {
        if ($upperBoundary === '' || $cursor >= $upperBoundary) {
            return null;
        }

        $postsTable = $this->wpdb->posts;
        $query = $this->wpdb->prepare(
            "SELECT u.hash, u.url, u.validation_failures, u.validation_checked_at
            FROM {$this->tableUrl} u
            WHERE u.hash > %s AND u.hash <= %s
              AND EXISTS (
                SELECT 1
                FROM {$this->tableMap} m
                INNER JOIN {$this->tableKey} k ON k.key_id = m.key_id
                INNER JOIN {$postsTable} p ON p.ID = m.post_id
                WHERE m.hash = u.hash
                  AND m.key_index = 0
                  AND k.key_type = 'image'
                  AND p.post_status NOT IN ('trash', 'auto-draft', 'inherit')
              )
            ORDER BY u.hash ASC
            LIMIT 1",
            $cursor,
            $upperBoundary
        );
        $row = $this->wpdb->get_row($query, ARRAY_A);
        if ($this->wpdb->last_error !== '') {
            throw new RuntimeException('Could not read the next manual scan URL.');
        }
        if (!is_array($row)) {
            return null;
        }

        return [
            'hash' => (string) ($row['hash'] ?? ''),
            'url' => (string) ($row['url'] ?? ''),
            'validation_failures' => max(0, (int) ($row['validation_failures'] ?? 0)),
            'validation_checked_at' => self::nullable_string($row['validation_checked_at'] ?? null),
        ];
    }

    private static function is_http_url(string $url): bool
    {
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        return in_array($scheme, ['http', 'https'], true) && filter_var($url, FILTER_VALIDATE_URL) !== false;
    }

    private static function nullable_string($value): ?string
    {
        return $value === null || $value === '' ? null : (string) $value;
    }
}
