import { afterEach, describe, expect, it, vi } from 'vitest'

import { mountYouTubeEmbeds } from './youtubePlaylist'

vi.mock('#shared/ui/CButton.svelte', () => ({ buttonVariants: () => '' }))
vi.mock('#shared/ui/toast/toast.ts', () => ({ showToast: vi.fn() }))

interface MockEvents {
  onReady: (event: { target: MockPlayer }) => void
  onStateChange: (event: { target: MockPlayer, data: number }) => void
}

class MockPlayer {
  static instance: MockPlayer
  getPlaylist = vi.fn(() => ['t3CFKjPTC5U'])
  getPlaylistIndex = vi.fn(() => 0)
  getVideoUrl = vi.fn(() => 'https://www.youtube.com/watch?v=t3CFKjPTC5U')
  playVideoAt = vi.fn()
  loadPlaylist = vi.fn()

  constructor(_: HTMLIFrameElement, public options: { events: MockEvents }) {
    MockPlayer.instance = this
  }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.unstubAllGlobals()
})

describe('YouTube playlist embed', () => {
  it('keeps the iframe attached when an early selection needs a fresh playlist queue', async () => {
    document.body.innerHTML = `
      <div class="mw-parser-output">
        <figure class="embedvideo" data-service="youtubeplaylist">
          <div class="embedvideo-wrapper">
            <iframe class="embedvideo-player" src="https://www.youtube-nocookie.com/embed/videoseries?list=PLReviewTest"></iframe>
          </div>
        </figure>
      </div>
    `
    vi.stubGlobal('ResizeObserver', class { observe() {} })
    vi.stubGlobal('YT', { Player: MockPlayer, PlayerState: { PLAYING: 1, BUFFERING: 3 } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
      title: 'Test playlist',
      owner: 'Test channel',
      items: [
        { title: 'First', videoId: 't3CFKjPTC5U', thumbnailUrl: 'https://i.ytimg.com/first.jpg', durationSeconds: 161 },
        { title: 'Second', videoId: 'agxXqNRWiUo', thumbnailUrl: 'https://i.ytimg.com/second.jpg', durationSeconds: 3723 },
      ],
    })))

    mountYouTubeEmbeds()
    const iframe = document.querySelector('iframe')!
    const src = iframe.src
    expect(new URL(src).searchParams.get('enablejsapi')).toBe('1')
    await vi.waitFor(() => expect(MockPlayer.instance).toBeDefined())

    const player = MockPlayer.instance
    const buttons = document.querySelectorAll<HTMLButtonElement>('.embedvideo-playlist button')
    buttons[1].click()
    expect(player.loadPlaylist).not.toHaveBeenCalled()
    expect(iframe.src).toBe(src)

    player.options.events.onReady({ target: player })
    expect(player.loadPlaylist).toHaveBeenCalledWith(['t3CFKjPTC5U', 'agxXqNRWiUo'], 1)
    expect(iframe.src).toBe(src)
    expect([...document.querySelectorAll('.embedvideo-playlist-duration')].map(el => el.textContent))
      .toEqual(['2:41', '1:02:03'])

    player.getVideoUrl.mockReturnValue('https://www.youtube.com/watch?v=agxXqNRWiUo')
    player.options.events.onStateChange({ target: player, data: 1 })
    expect(buttons[1].parentElement?.hasAttribute('data-playing')).toBe(true)
  })
})
