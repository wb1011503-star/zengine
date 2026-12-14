<?php

namespace ZetaExtension\YouTube;

use MediaWiki\MediaWikiServices;
use MediaWiki\Rest\HttpException;
use MediaWiki\Rest\SimpleHandler;
use Wikimedia\ParamValidator\ParamValidator;

class RestPlaylist extends SimpleHandler
{
    public function getParamSettings()
    {
        return [
            'id' => [
                self::PARAM_SOURCE => 'path',
                ParamValidator::PARAM_TYPE => 'string',
                ParamValidator::PARAM_REQUIRED => true,
            ],
        ];
    }

    public function run($id)
    {
        if (!preg_match('/\A[A-Za-z0-9_-]{1,128}\z/', $id)) {
            throw new HttpException('Invalid YouTube playlist ID', 400);
        }

        $cache = MediaWikiServices::getInstance()->getMainWANObjectCache();
        return $cache->getWithSetCallback(
            $cache->makeKey('zeta-youtube-playlist', 'v2', $id),
            3600,
            function () use ($id) {
                $apiKey = getenv('YOUTUBE_API_KEY');
                if (!$apiKey) {
                    throw new HttpException('YouTube playlist lookup is unavailable', 503);
                }
                $metadata = $this->fetchPage('playlists', [
                    'id' => $id,
                    'part' => 'snippet',
                    'fields' => 'items(snippet(title,channelTitle))',
                ], $apiKey)['items'][0]['snippet'] ?? [];

                return [
                    'title' => $metadata['title'] ?? null,
                    'owner' => $metadata['channelTitle'] ?? null,
                    'items' => $this->withDurations($this->fetchItems($id, $apiKey), $apiKey),
                ];
            }
        );
    }

    private function fetchItems(string $id, string $apiKey): array
    {
        $query = [
            'playlistId' => $id,
            'part' => 'snippet',
            'maxResults' => 50,
            'fields' => 'nextPageToken,items(snippet(title,videoOwnerChannelTitle,resourceId/videoId,thumbnails/medium/url))',
        ];
        $items = [];

        do {
            $page = $this->fetchPage('playlistItems', $query, $apiKey);

            foreach ($page['items'] as $item) {
                $title = $item['snippet']['title'] ?? null;
                $videoId = $item['snippet']['resourceId']['videoId'] ?? null;
                if (is_string($title) && is_string($videoId) && preg_match('/\A[A-Za-z0-9_-]{11}\z/', $videoId)) {
                    $thumbnailUrl = $item['snippet']['thumbnails']['medium']['url'] ?? null;
                    $channelTitle = $item['snippet']['videoOwnerChannelTitle'] ?? null;
                    $items[] = [
                        'title' => $title,
                        'channelTitle' => is_string($channelTitle) ? $channelTitle : null,
                        'videoId' => $videoId,
                        'thumbnailUrl' => is_string($thumbnailUrl) ? $thumbnailUrl : null,
                    ];
                }
            }
            $query['pageToken'] = $page['nextPageToken'] ?? null;
        } while ($query['pageToken']);

        return $items;
    }

    private function withDurations(array $items, string $apiKey): array
    {
        $durations = [];
        foreach (array_chunk(array_unique(array_column($items, 'videoId')), 50) as $ids) {
            try {
                $page = $this->fetchPage('videos', [
                    'id' => implode(',', $ids),
                    'part' => 'contentDetails',
                    'fields' => 'items(id,contentDetails/duration)',
                ], $apiKey);
            } catch (HttpException $e) {
                break;
            }

            foreach ($page['items'] as $video) {
                $duration = $video['contentDetails']['duration'] ?? '';
                if (!is_string($duration) || !preg_match('/\AP(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?\z/', $duration, $parts)) {
                    continue;
                }

                $seconds = ((int) ($parts[1] ?? 0) * 24 + (int) ($parts[2] ?? 0)) * 3600
                    + (int) ($parts[3] ?? 0) * 60 + (int) ($parts[4] ?? 0);
                if ($seconds > 0) {
                    $durations[$video['id']] = $seconds;
                }
            }
        }

        foreach ($items as &$item) {
            $item['durationSeconds'] = $durations[$item['videoId']] ?? null;
        }

        return $items;
    }

    private function fetchPage(string $resource, array $query, string $apiKey): array
    {
        $http = MediaWikiServices::getInstance()->getHttpRequestFactory();
        $request = $http->create(
            'https://www.googleapis.com/youtube/v3/' . $resource . '?' . http_build_query($query),
            ['timeout' => 5],
            __METHOD__
        );
        $request->setHeader('X-Goog-Api-Key', $apiKey);
        if (!$request->execute()->isOK()) {
            throw new HttpException('Could not load the YouTube playlist', 502);
        }

        $page = json_decode($request->getContent(), true);
        if (!isset($page['items']) || !is_array($page['items'])) {
            throw new HttpException('Invalid YouTube playlist response', 502);
        }

        return $page;
    }
}
