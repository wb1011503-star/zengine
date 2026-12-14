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
        $items = $cache->getWithSetCallback(
            $cache->makeKey('zeta-youtube-playlist', $id),
            3600,
            function () use ($id) {
                $apiKey = getenv('YOUTUBE_API_KEY');
                if (!$apiKey) {
                    throw new HttpException('YouTube playlist lookup is unavailable', 503);
                }
                return $this->fetchItems($id, $apiKey);
            }
        );

        return ['items' => $items];
    }

    private function fetchItems(string $id, string $apiKey): array
    {
        $http = MediaWikiServices::getInstance()->getHttpRequestFactory();
        $query = [
            'playlistId' => $id,
            'part' => 'snippet',
            'maxResults' => 50,
            'fields' => 'nextPageToken,items(snippet(title,resourceId/videoId,thumbnails/medium/url))',
        ];
        $items = [];

        do {
            $request = $http->create(
                'https://www.googleapis.com/youtube/v3/playlistItems?' . http_build_query($query),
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

            foreach ($page['items'] as $item) {
                $title = $item['snippet']['title'] ?? null;
                $videoId = $item['snippet']['resourceId']['videoId'] ?? null;
                if (is_string($title) && is_string($videoId) && preg_match('/\A[A-Za-z0-9_-]{11}\z/', $videoId)) {
                    $thumbnailUrl = $item['snippet']['thumbnails']['medium']['url'] ?? null;
                    $items[] = [
                        'title' => $title,
                        'videoId' => $videoId,
                        'thumbnailUrl' => is_string($thumbnailUrl) ? $thumbnailUrl : null,
                    ];
                }
            }
            $query['pageToken'] = $page['nextPageToken'] ?? null;
        } while ($query['pageToken']);

        return $items;
    }
}
