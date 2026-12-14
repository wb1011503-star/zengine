# 유튜브 재생목록 임베드

앨범 문서 안에서 유튜브 재생목록을 순서대로 들을 수 있게 하는 기능이다.
링크만 있으면 독자가 외부로 나가야 전체 곡을 들을 수 있다.

예시: [Equipe 84 - Equipe 84 (1965)](https://zetawiki.com/wiki/Equipe_84_-_Equipe_84)
문서의 재생목록 절, 재생목록
`https://youtube.com/playlist?list=PLT9XDo1uCSX8`

## 편집자 사용법

권장 방식은 위키 틀이다. 제목을 주면 틀의 캡션에 표시된다.

```wikitext
{{유튜브 재생목록|PLT9XDo1uCSX8|제목=Equipe 84 - Equipe 84 (1965)}}
```

틀 없이 EmbedVideo 문법을 직접 써도 된다. 두 방식 모두
`youtube-nocookie.com/embed/videoseries?list=...` 플레이어로 렌더링된다.

```wikitext
{{#ev:youtubeplaylist|PLT9XDo1uCSX8}}
<youtubeplaylist>PLT9XDo1uCSX8</youtubeplaylist>
```

너비를 생략하면 플레이어의 기본 너비는 640px이다. 세 번째 인수로
영상 너비를 바꿀 수 있다(예: `{{#ev:youtubeplaylist|PLT9XDo1uCSX8|800}}`).

## 구현

새 확장기능은 필요 없다. EmbedVideo 4.2.0이 이미 설치·활성화돼 있고
`youtubeplaylist` 서비스를 지원한다. 처음 검토한 Widgets 확장기능은
설치돼 있지 않으며, raw HTML 위젯의 보안·유지보수 부담에 비해
EmbedVideo와 기능이 겹쳐 도입하지 않는다.

### 1. 반응형 표시 (`mw-embedvideo.css`)

EmbedVideo는 고정 크기 figure를 렌더링한다.

```html
<figure class="embedvideo" data-service="youtubeplaylist" style="width: 640px;">
  <div class="embedvideo-wrapper" style="width: 640px; height: 360px;">...</div>
</figure>
```

확장기능 자체 CSS가 figure를 `max-width: 100%`로 제한하지만 wrapper의
인라인 높이는 그대로라, 좁은 화면에서는 너비만 줄고 높이는 360px로 남아
플레이어 영역 비율이 깨진다.

`mwz/skins/ZetaSkin/svelte/src/assets/mw-embedvideo.css`는
youtubeplaylist 임베드에 대해 wrapper 높이를 너비에서
유도(`aspect-ratio: 16 / 9`)해 어떤 컨테이너 너비에서도 비율을 유지한다.
편집자가 지정한 너비는 영상 영역에 적용된다. 목록은 영상 옆에서
240–400px 사이로 줄어들고, 영상과 목록이 함께 들어갈 공간이 부족하면
목록이 영상 아래로 이동한다. 나란히 놓이면 영상 높이에 맞춰 목록의
트랙 영역만 스크롤된다.

재생목록은 앨범 문서의 주요 청취 콘텐츠인 경우가 많아, 명시적인
좌/우 정렬이 없을 때 가운데 정렬된 카드(둥근 모서리·그림자)로 표시한다.

### 2. 플레이어 로딩

`$wgEmbedVideoRequireConsent = false`로 설정하면 지원되는 EmbedVideo 플레이어는
문서에 iframe으로 렌더링된다. 플레이어가 화면에 가까워지면 브라우저가
외부 서비스에 접속하며, 영상 재생은 플레이어의 재생 버튼으로 시작한다.

### 3. 재생목록 곡 선택

PHP 웹 프로세스에 `YOUTUBE_API_KEY`를 설정하면 YouTube Data API에서
재생목록 메타데이터와 영상 제목, 소유 채널, ID, 썸네일, 재생 시간을 읽는다.
제목 옆 복사 버튼으로 재생목록 주소를 복사할 수 있다. 목록에서 곡을
선택하면 같은 플레이어에서 재생하고, 실제 재생 중에는 순번 자리에 재생
아이콘이 표시된다. 조회 결과는 재생목록 ID별로 한 시간 캐시한다.
조회에 실패해도 임베드 플레이어로 재생목록을 들을 수 있다.

## 검증

- EmbedVideo 파서 함수와 태그에서 재생목록 iframe 렌더링을 확인했다.
- dev5에서 640px 기본 너비, 800px 지정 너비, 모바일 배치, 영상과 목록의
  높이 정렬을 확인했다.
- dev5의 임시 캐시에 YouTube에서 조회한 실제 목록을 넣고 곡 선택,
  재생 상태 표시, 제목 링크의 새 탭 열기, 주소 복사를 확인했다.
  API 키를 사용한 실시간 동작은 확인하지 않았다.

## 후속 아이디어

- 편집 도움말/툴바에 재생목록 임베드 문법 안내 추가
- 단일 영상(`youtube`)도 재생목록과 같은 카드 형태로 통일할지 검토
