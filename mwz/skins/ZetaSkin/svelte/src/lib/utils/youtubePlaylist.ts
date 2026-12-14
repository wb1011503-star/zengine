import { mdiCheck, mdiContentCopy } from '@mdi/js'

import { buttonVariants } from '#shared/ui/CButton.svelte'
import { showToast } from '#shared/ui/toast/toast.ts'

interface PlaylistItem {
  title: string
  videoId: string
  channelTitle?: string | null
  thumbnailUrl?: string | null
  durationSeconds?: number | null
}

interface PlaylistResponse {
  title: string | null
  owner: string | null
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

const playlists = new Map<string, Promise<PlaylistResponse>>()

function getPlaylist(id: string) {
  const existing = playlists.get(id)
  if (existing) return existing

  const request = fetch(`/w/rest.php/youtube/playlist/${encodeURIComponent(id)}`)
    .then(async (response) => {
      if (!response.ok) throw new Error('YouTube playlist lookup failed')
      return await response.json() as PlaylistResponse
    })
    .catch((error: unknown) => {
      playlists.delete(id)
      throw error
    })
  playlists.set(id, request)
  return request
}

function formatDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor(totalSeconds / 60) % 60
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`
}

function createIcon(iconPath: string) {
  const svgNamespace = 'http://www.w3.org/2000/svg'
  const icon = document.createElementNS(svgNamespace, 'svg')
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(svgNamespace, 'path')
  path.setAttribute('d', iconPath)
  path.setAttribute('fill', 'currentColor')
  icon.append(path)
  return icon
}

async function addPlaylist(figure: HTMLElement) {
  const iframe = figure.querySelector<HTMLIFrameElement>('.embedvideo-player[src]')
  const player = iframe?.closest('.embedvideo-wrapper')
  if (!iframe || !player) return

  const source = new URL(iframe.src)
  const id = source.searchParams.get('list')
  if (!id || source.hostname !== 'www.youtube-nocookie.com') return

  const { title, owner, items } = await getPlaylist(id)
  if (!items.length) return

  const panel = document.createElement('div')
  panel.className = 'embedvideo-playlist-panel'

  const header = document.createElement('div')
  header.className = 'embedvideo-playlist-header'
  const heading = document.createElement('strong')
  const playlistLink = document.createElement('a')
  playlistLink.href = `https://www.youtube.com/playlist?list=${encodeURIComponent(id)}`
  playlistLink.target = '_blank'
  playlistLink.rel = 'noopener noreferrer'
  playlistLink.className = 'external'
  playlistLink.textContent = title || 'YouTube 재생목록'
  playlistLink.title = 'YouTube에서 재생목록 열기 (새 창)'
  heading.append(playlistLink)

  const copyLink = document.createElement('button')
  copyLink.type = 'button'
  copyLink.className = `${buttonVariants({ variant: 'ghost', size: 'icon-xs' })} embedvideo-playlist-copy`
  function showCopyState(copied: boolean) {
    const label = copied ? '재생목록 주소 복사됨' : '재생목록 주소 복사'
    copyLink.setAttribute('aria-label', label)
    copyLink.title = label
    const icon = createIcon(copied ? mdiCheck : mdiContentCopy)
    if (copied) icon.classList.add('text-green-700', 'dark:text-green-400')
    copyLink.replaceChildren(icon)
  }

  let copyTimer: number | undefined
  showCopyState(false)
  copyLink.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(playlistLink.href)
      showCopyState(true)
      window.clearTimeout(copyTimer)
      copyTimer = window.setTimeout(() => showCopyState(false), 1500)
    } catch {
      showToast('재생목록 주소를 복사할 수 없습니다.')
    }
  })
  header.append(heading, copyLink)

  const details = document.createElement('div')
  details.className = 'embedvideo-playlist-details'
  if (owner) details.append(`${owner} - `)
  const position = document.createElement('span')
  position.className = 'embedvideo-playlist-position'
  function updatePosition(index: number) {
    position.textContent = `${index + 1}/${items.length}`
    position.setAttribute('aria-label', `전체 ${items.length}곡 중 ${index + 1}번째 곡`)
  }
  updatePosition(0)
  details.append(position)
  header.append(details)

  const list = document.createElement('ol')
  list.className = 'embedvideo-playlist'
  list.setAttribute('aria-label', heading.textContent)

  let activeRow: Element | undefined
  let selectedRow: Element | undefined
  let youtubePlayer: YouTubePlayer | undefined

  function selectRow(row: Element, index: number) {
    selectedRow?.removeAttribute('data-selected')
    selectedRow?.firstElementChild?.removeAttribute('aria-current')
    selectedRow = row
    row.setAttribute('data-selected', '')
    row.firstElementChild?.setAttribute('aria-current', 'true')
    updatePosition(index)
  }

  items.forEach(({ title, videoId, channelTitle, thumbnailUrl, durationSeconds }, index) => {
    const row = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    if (thumbnailUrl) {
      const preview = document.createElement('span')
      preview.className = 'embedvideo-playlist-preview'
      const thumbnail = document.createElement('img')
      thumbnail.src = thumbnailUrl
      thumbnail.alt = ''
      thumbnail.loading = 'lazy'
      thumbnail.width = 64
      thumbnail.height = 36
      thumbnail.addEventListener('error', () => preview.remove(), { once: true })
      preview.append(thumbnail)
      if (durationSeconds) {
        const duration = document.createElement('span')
        duration.className = 'embedvideo-playlist-duration'
        duration.textContent = formatDuration(durationSeconds)
        preview.append(duration)
      }
      button.append(preview)
    }
    const label = document.createElement('span')
    const trackTitle = document.createElement('span')
    trackTitle.textContent = title
    label.append(trackTitle)
    if (channelTitle) {
      const channel = document.createElement('span')
      channel.className = 'embedvideo-playlist-channel'
      channel.textContent = channelTitle
      label.append(channel)
    }
    button.append(label)
    button.addEventListener('click', () => {
      selectRow(row, index)
      if (activeRow !== row) {
        activeRow?.removeAttribute('data-playing')
        activeRow = undefined
      }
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
  panel.append(header, list)
  if (figure.style.width) {
    figure.style.setProperty('--embedvideo-player-width', figure.style.width)
  }
  player.after(panel)
  const resizeObserver = new ResizeObserver(() => {
    const sameRow = player.getBoundingClientRect().top === panel.getBoundingClientRect().top
    figure.toggleAttribute('data-playlist-side-by-side', sameRow)
  })
  resizeObserver.observe(figure)

  const api = await loadYouTubeAPI()
  const controlledSource = new URL(iframe.src)
  controlledSource.searchParams.set('enablejsapi', '1')
  controlledSource.searchParams.set('origin', window.location.origin)
  iframe.src = controlledSource.href

  function findTrackIndex(target: YouTubePlayer) {
    const index = target.getPlaylistIndex()
    const videoId = target.getPlaylist()?.[index]
    if (!videoId) return -1

    return items[index]?.videoId === videoId ? index : items.findIndex(item => item.videoId === videoId)
  }

  new api.Player(iframe, {
    events: {
      onReady: ({ target }) => {
        youtubePlayer = target
        const index = findTrackIndex(target)
        if (!selectedRow && index >= 0) updatePosition(index)
      },
      onStateChange: ({ target, data }) => {
        if (data === api.PlayerState.BUFFERING) return

        activeRow?.removeAttribute('data-playing')
        activeRow = undefined
        if (data !== api.PlayerState.PLAYING) return

        const rowIndex = findTrackIndex(target)
        const row = list.children[rowIndex]
        if (!row) return

        selectRow(row, rowIndex)
        activeRow = row
        row.setAttribute('data-playing', '')
      },
    },
  })
}

export function mountYouTubeEmbeds() {

  document.querySelectorAll<HTMLIFrameElement>(
    '.mw-parser-output iframe.embedvideo-player[src^="//www.youtube-nocookie.com/embed/"]',
  ).forEach((iframe) => {
    if (new URL(iframe.src).protocol === 'http:') iframe.src = `https:${iframe.getAttribute('src')}`
  })

  document.querySelectorAll<HTMLElement>('.mw-parser-output figure.embedvideo[data-service="youtubeplaylist"]')
    .forEach((figure) => {
      void addPlaylist(figure).catch(() => undefined)
    })
}
