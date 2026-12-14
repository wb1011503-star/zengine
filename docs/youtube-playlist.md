# [아이디어] 유튜브 재생목록을 문서 안에서 잘 보기

머지 자체가 목적이 아니라, 개선 아이디어 공유용으로 올립니다.

## 배경

앨범 문서 등에서 유튜브 재생목록 링크만 있으면, 독자가 외부로 나가야 전체 곡을 순서대로 들을 수 있습니다.
예시: Equipe 84 - Equipe 84 (1965) 재생목록
https://youtube.com/playlist?list=PLT9XDo1uCSX8

처음에는 MediaWiki Widgets 확장기능으로 `Widget:YouTubePlaylist`를 만들고
`https://www.youtube.com/embed/videoseries?list=PLT9XDo1uCSX8` iframe을 넣는 방식을 생각했습니다.

## 확인한 것

- 제타위키에는 Widgets 확장기능과 `Widget:` 이름공간이 없습니다.
- 대신 EmbedVideo 4.2.0이 이미 설치·활성화돼 있고, `youtubeplaylist` 서비스를 지원합니다.
- 아래 두 방식 모두 실제로 `//www.youtube-nocookie.com/embed/videoseries?list=PLT9XDo1uCSX8&autoplay=1` 플레이어로 렌더링되는 것을 API parse로 확인했습니다.

```wikitext
{{#ev:youtubeplaylist|PLT9XDo1uCSX8}}
<youtubeplaylist>PLT9XDo1uCSX8</youtubeplaylist>
```

- 다만 기본값은 너비 640px 고정이고, 불러오기(동의) 화면에 제목이 없으며,
  편집자가 이 문법을 알기 어렵습니다. 모바일에서는 고정 너비가 부담될 수 있습니다.

## 위키 쪽에서 먼저 한 것

`틀:유튜브 재생목록`을 만들었습니다.

```wikitext
{{유튜브 재생목록|PLT9XDo1uCSX8|제목=Equipe 84 - Equipe 84 (1965)}}
```

- EmbedVideo `youtubeplaylist` + `autoresize=true` 사용
- 최대 너비 기본 720px, 좁은 화면에서는 자동 축소, 16:9 유지
- 둥근 모서리(8px)·옅은 그림자 카드 형태
- 불러오기 화면에 제목 표시, 아래에 유튜브 재생목록 원본 링크
- 예시를 Equipe 84 앨범 문서에 적용

## zengine 쪽 아이디어 (선택)

위키 틀만으로도 동작하므로 코드 변경은 필수가 아닙니다. 엔진 차원에서 다듬는다면:

1. 스킨 CSS에서 `figure.embedvideo`에 반응형 기본값 적용
   - `max-width: 100%`, 여백 정리, 필요하면 `border-radius: 8px; overflow: hidden`
   - 틀을 쓰지 않은 기존 `<youtube>` / `{{#ev:...}}` 임베드도 모바일에서 깨지지 않게
2. EmbedVideo 동의 기억 설정 검토
   - `mwz/settings/BaseExtensionSettings.php`에 `$wgEmbedVideoRequireConsent = 'remember';`
   - 서비스별로 한 번 동의하면 이후 임베드를 바로 불러와, 앨범 문서에서 재생목록을 연속으로 듣기 편해짐
   - 개인정보 측면의 트레이드오프는 운영자 판단 필요
3. 편집 도움말/툴바에 재생목록 임베드 문법 안내 추가
   - `{{유튜브 재생목록|ID|제목=...}}` 또는 `<youtubeplaylist>ID</youtubeplaylist>`

Widgets 확장기능을 새로 설치하는 방식은, raw HTML 위젯의 보안·유지보수 부담에 비해
이미 있는 EmbedVideo와 기능이 겹쳐 추천하지 않습니다.
