interface PlaylistItem {
  title: string
  videoId: string
  thumbnailUrl?: string | null
}

interface PlaylistResponse {
  items: PlaylistItem[]
}

interface YouTubePlayer {
  getPlaylist: () => string[] | undefined
  getPlaylistIndex: () => number
  playVideoAt: (index: number) => void
}

interface YouTubeAPI {
  PlayerState: { PLAYING: number, BUFFERING: number }
  Player: new (iframe: HTMLIFrameElement, options: {
    events: {
      onReady: (event: { target: YouTubePlayer }) => void
      onStateChange: (event: { target: YouTubePlayer, data: number }) => void
    }
  }) => YouTubePlayer
}

const youtubeWindow = window as Window & {
  YT?: YouTubeAPI
  onYouTubeIframeAPIReady?: () => void
}
let youtubeAPI: Promise<YouTubeAPI> | undefined

function loadYouTubeAPI() {
  const { YT } = youtubeWindow
  if (YT?.Player) return Promise.resolve(YT)

  youtubeAPI ??= new Promise<YouTubeAPI>((resolve, reject) => {
    const previousReady = youtubeWindow.onYouTubeIframeAPIReady
    youtubeWindow.onYouTubeIframeAPIReady = () => {
      if (youtubeWindow.YT?.Player) resolve(youtubeWindow.YT)
      else reject(new Error('YouTube IFrame API did not initialize'))
      previousReady?.()
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.addEventListener('error', () => reject(new Error('Could not load the YouTube IFrame API')), { once: true })
    document.head.append(script)
  })
  return youtubeAPI
}

const playlists = new Map<string, Promise<PlaylistItem[]>>()

function getItems(id: string) {
  const existing = playlists.get(id)
  if (existing) return existing

  const request = fetch(`/w/rest.php/youtube/playlist/${encodeURIComponent(id)}`)
    .then(async (response) => {
      if (!response.ok) throw new Error('YouTube playlist lookup failed')
      const data: PlaylistResponse = await response.json()
      return data.items
    })
    .catch((error: unknown) => {
      playlists.delete(id)
      throw error
    })
  playlists.set(id, request)
  return request
}

async function addPlaylist(figure: HTMLElement) {
  const iframe = figure.querySelector<HTMLIFrameElement>('.embedvideo-player[src]')
  const player = iframe?.closest('.embedvideo-wrapper')
  if (!iframe || !player) return

  const source = new URL(iframe.src)
  const id = source.searchParams.get('list')
  if (!id || source.hostname !== 'www.youtube-nocookie.com') return

  const items = await getItems(id)
  if (!items.length) return

  const list = document.createElement('ol')
  list.className = 'embedvideo-playlist'
  list.setAttribute('aria-label', 'YouTube 재생목록')

  let activeRow: Element | undefined
  let youtubePlayer: YouTubePlayer | undefined

  items.forEach(({ title, videoId, thumbnailUrl }, index) => {
    const row = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    if (thumbnailUrl) {
      const thumbnail = document.createElement('img')
      thumbnail.src = thumbnailUrl
      thumbnail.alt = ''
      thumbnail.loading = 'lazy'
      thumbnail.width = 64
      thumbnail.height = 36
      thumbnail.addEventListener('error', () => thumbnail.remove(), { once: true })
      button.append(thumbnail)
    }
    const label = document.createElement('span')
    label.textContent = title
    button.append(label)
    button.addEventListener('click', () => {
      const playingOrder = youtubePlayer?.getPlaylist()
      const playingIndex = playingOrder?.[index] === videoId ? index : playingOrder?.indexOf(videoId)
      if (youtubePlayer && playingIndex !== undefined && playingIndex >= 0) {
        youtubePlayer.playVideoAt(playingIndex)
        return
      }
      const selected = new URL(iframe.src)
      selected.pathname = `/embed/${videoId}`
      selected.searchParams.set('index', String(index + 1))
      selected.searchParams.set('autoplay', '1')
      iframe.src = selected.href
    })
    row.append(button)
    list.append(row)
  })
  player.after(list)

  const api = await loadYouTubeAPI()
  const controlledSource = new URL(iframe.src)
  controlledSource.searchParams.set('enablejsapi', '1')
  controlledSource.searchParams.set('origin', window.location.origin)
  iframe.src = controlledSource.href

  new api.Player(iframe, {
    events: {
      onReady: ({ target }) => { youtubePlayer = target },
      onStateChange: ({ target, data }) => {
        if (data === api.PlayerState.BUFFERING) return

        activeRow?.removeAttribute('data-playing')
        activeRow?.firstElementChild?.removeAttribute('aria-current')
        activeRow = undefined
        if (data !== api.PlayerState.PLAYING) return

        const index = target.getPlaylistIndex()
        const videoId = target.getPlaylist()?.[index]
        if (!videoId) return

        const rowIndex = items[index]?.videoId === videoId ? index : items.findIndex(item => item.videoId === videoId)
        activeRow = list.children[rowIndex]
        activeRow?.setAttribute('data-playing', '')
        activeRow?.firstElementChild?.setAttribute('aria-current', 'true')
      },
    },
  })
}

export function mountYouTubeEmbeds() {
  // On HTTP wikis the protocol-relative embed URL redirects to HTTPS.
  // Use the final origin as src so iframe permissions also apply there.
  document.querySelectorAll<HTMLIFrameElement>(
    '.mw-parser-output iframe.embedvideo-player[src^="//www.youtube-nocookie.com/embed/"]',
  ).forEach((iframe) => {
    if (new URL(iframe.src).protocol === 'http:') iframe.src = `https:${iframe.getAttribute('src')}`
  })

  document.querySelectorAll<HTMLElement>('.mw-parser-output figure.embedvideo[data-service="youtubeplaylist"]')
    .forEach((figure) => {
      void addPlaylist(figure).catch(() => {
        // The embedded player still works when playlist metadata is unavailable.
      })
    })
}
