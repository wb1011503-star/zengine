interface PlaylistItem {
  title: string
  videoId: string
  thumbnailUrl?: string | null
}

interface PlaylistResponse {
  items: PlaylistItem[]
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
      const selected = new URL(source)
      selected.pathname = `/embed/${videoId}`
      selected.searchParams.set('index', String(index + 1))
      selected.searchParams.set('autoplay', '1')
      iframe.src = selected.href
    })
    row.append(button)
    list.append(row)
  })
  player.after(list)
}

export function mountYouTubePlaylists() {
  document.querySelectorAll<HTMLElement>('.mw-parser-output figure.embedvideo[data-service="youtubeplaylist"]')
    .forEach((figure) => {
      void addPlaylist(figure).catch(() => {
        // The embedded player still works when playlist metadata is unavailable.
      })
    })
}
