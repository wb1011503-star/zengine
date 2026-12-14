# 유튜브 재생목록 임베드

앨범 문서 안에서 유튜브 재생목록을 순서대로 들을 수 있게 하는 기능이다.
링크만 있으면 독자가 외부로 나가야 전체 곡을 들을 수 있다.

예시: [Equipe 84 - Equipe 84 (1965)](https://zetawiki.com/wiki/Equipe_84_-_Equipe_84)
문서의 재생목록 절, 재생목록
`https://youtube.com/playlist?list=PLT9XDo1uCSX8`

## 편집자 사용법

권장 방식은 위키 틀이다. 제목을 주면 불러오기 화면과 캡션에 표시되고,
최대 너비 720px에서 좁은 화면에 맞춰 줄어든다.

```wikitext
{{유튜브 재생목록|PLT9XDo1uCSX8|제목=Equipe 84 - Equipe 84 (1965)}}
```

틀 없이 EmbedVideo 문법을 직접 써도 된다. 두 방식 모두
`youtube-nocookie.com/embed/videoseries?list=...` 플레이어로 렌더링된다.

```wikitext
{{#ev:youtubeplaylist|PLT9XDo1uCSX8}}
<youtubeplaylist>PLT9XDo1uCSX8</youtubeplaylist>
```

## 구현

새 확장기능은 필요 없다. EmbedVideo 4.2.0이 이미 설치·활성화돼 있고
`youtubeplaylist` 서비스를 지원한다. 처음 검토한 Widgets 확장기능은
설치돼 있지 않으며, raw HTML 위젯의 보안·유지보수 부담에 비해
EmbedVideo와 기능이 겹쳐 도입하지 않는다.

이 저장소에서 담당하는 부분은 두 가지다.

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
youtube·youtubeplaylist·vimeo 임베드에 대해 wrapper 높이를 너비에서
유도(`aspect-ratio: 16 / 9`)해 어떤 컨테이너 너비에서도 비율을 유지한다.
편집자가 지정한 너비는 넓은 화면에서 그대로 존중된다.

재생목록은 앨범 문서의 주요 청취 콘텐츠인 경우가 많아, 명시적인
좌/우 정렬이 없을 때 가운데 정렬된 카드(둥근 모서리·그림자)로 표시한다.

### 2. 동의 기억 (`$wgEmbedVideoRequireConsent = 'remember'`)

기본값에서는 페이지마다 불러오기(동의) 화면을 눌러야 플레이어가 뜬다.
`remember`로 두면 서비스별로 한 번 동의한 뒤에는 이후 임베드를 바로
불러와, 앨범 문서를 오가며 연속으로 듣기 편해진다.

트레이드오프: 동의한 서비스의 임베드가 이후 페이지에서 자동으로
로드되므로, 해당 서비스(예: 유튜브)에 대한 네트워크 요청이 클릭 없이
발생한다. 개인정보 측면에서 운영자 판단이 필요한 설정이며, 원치 않으면
이 설정만 제거하면 나머지 기능은 그대로 동작한다.

## 검증

- `{{#ev:youtubeplaylist|PLT9XDo1uCSX8}}`와
  `<youtubeplaylist>PLT9XDo1uCSX8</youtubeplaylist>` 모두 제타위키
  API parse로 `embed/videoseries?list=PLT9XDo1uCSX8` 플레이어 렌더링 확인
- `틀:유튜브 재생목록`을 만들어 Equipe 84 앨범 문서에 적용, 렌더링 확인
- 스킨 CSS는 배포 후 모바일 너비에서 재생목록 플레이어 비율 확인 필요

## 후속 아이디어

- 편집 도움말/툴바에 재생목록 임베드 문법 안내 추가
- 단일 영상(`youtube`)도 재생목록과 같은 카드 형태로 통일할지 검토
