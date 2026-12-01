interface YouTubePlayer {
  getIframe(): HTMLIFrameElement
  playVideo(): void
  pauseVideo(): void
  unMute(): void
  mute(): void
  isMuted(): boolean
  getVolume(): number
  setVolume(volume: number): void
  getPlayerState(): number
  getCurrentTime(): number
  getDuration(): number
  seekTo(seconds: number, allowSeekAhead: boolean): void
}

interface YouTubePlayerEvent {
  data: number
}

interface YouTubePlayerOptions {
  width: string
  height: string
  videoId: string
  playerVars: Record<string, number | string>
  events: {
    onReady: () => void
    onStateChange: (event: YouTubePlayerEvent) => void
    onAutoplayBlocked: () => void
    onError: () => void
  }
}

interface YouTubeApi {
  Player: new (elementId: string, options: YouTubePlayerOptions) => YouTubePlayer
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number }
}

declare global {
  interface Window {
    YT?: YouTubeApi
    onYouTubeIframeAPIReady?: () => void
  }
}

const VIDEO_ID = 'E8gmARGvPlI'

const playButton = document.querySelector<HTMLButtonElement>('#play-button')
const playerStatus = document.querySelector<HTMLParagraphElement>('#player-status')
const videoStage = document.querySelector<HTMLDivElement>('.video-stage')
const transportButton = document.querySelector<HTMLButtonElement>('#transport-button')
const transportIcon = document.querySelector<HTMLSpanElement>('#transport-icon')
const timeline = document.querySelector<HTMLInputElement>('#timeline')
const currentTimeLabel = document.querySelector<HTMLSpanElement>('#current-time')
const durationTimeLabel = document.querySelector<HTMLSpanElement>('#duration-time')
const volume = document.querySelector<HTMLInputElement>('#volume')
const playbackControls = document.querySelector<HTMLElement>('.playback-controls')
const loadingCover = document.querySelector<HTMLElement>('#loading-cover')
const memorial = document.querySelector<HTMLElement>('#memorial')

if (
  playButton && playerStatus && videoStage && transportButton && transportIcon && timeline &&
  currentTimeLabel && durationTimeLabel && volume && playbackControls && loadingCover && memorial
) {
  let player: YouTubePlayer | undefined
  let playerReady = false
  let hasStarted = false
  let isSeeking = false
  let controlsRevealed = false
  let pageRevealed = false
  let loadingTimeout: number | undefined

  function revealPage(message?: string) {
    if (message) playerStatus.textContent = message
    if (pageRevealed) return

    pageRevealed = true
    memorial.inert = false
    memorial.removeAttribute('aria-hidden')
    loadingCover.classList.add('is-dismissed')
    if (loadingTimeout !== undefined) window.clearTimeout(loadingTimeout)
  }

  function formatTime(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = Math.floor(seconds % 60)
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  function updateRangeFill(input: HTMLInputElement, value: number, max: number) {
    const percentage = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
    input.style.setProperty('--range-progress', `${percentage}%`)
  }

  function updatePlaybackControls() {
    if (!player) return

    const duration = player.getDuration()
    const currentTime = player.getCurrentTime()
    const durationIsKnown = Number.isFinite(duration) && duration > 0

    timeline.disabled = !durationIsKnown
    if (durationIsKnown) {
      timeline.max = String(duration)
      durationTimeLabel.textContent = formatTime(duration)
      if (!isSeeking) timeline.value = String(currentTime)
      updateRangeFill(timeline, Number(timeline.value), duration)
      if (!isSeeking) currentTimeLabel.textContent = formatTime(currentTime)
    } else {
      durationTimeLabel.textContent = '0:00'
      currentTimeLabel.textContent = '0:00'
    }

    const isPlaying = player.getPlayerState() === window.YT?.PlayerState.PLAYING
    transportButton.setAttribute('aria-label', isPlaying ? 'Metti in pausa la canzone' : 'Riproduci la canzone')
    transportIcon.textContent = isPlaying ? 'Ⅱ' : '▶'
  }

  function showPlayFallback(message: string) {
    if (hasStarted) return
    playerStatus.textContent = message
    playButton.hidden = !playerReady
  }

  function startWithSound() {
    if (!player || !playerReady) return
    player.unMute()
    player.playVideo()
    playerStatus.textContent = 'Avvio della canzone…'
    playButton.hidden = true
  }

  function createPlayer() {
    if (!window.YT || player) return

    player = new window.YT.Player('video-player', {
      width: '100%',
      height: '100%',
      videoId: VIDEO_ID,
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        playsinline: 1,
        rel: 0,
        origin: window.location.origin,
      },
      events: {
        onReady: () => {
          playerReady = true
          const playerIframe = player?.getIframe()
          if (playerIframe && !playerIframe.allow.split(';').some((permission) => permission.trim() === 'autoplay')) {
            playerIframe.allow = [...playerIframe.allow.split(';'), 'autoplay']
              .map((permission) => permission.trim())
              .filter(Boolean)
              .join('; ')
          }

          transportButton.disabled = false
          volume.disabled = false
          volume.value = String(player?.isMuted() ? 0 : player?.getVolume() ?? 100)
          updateRangeFill(volume, Number(volume.value), 100)
          playerStatus.textContent = 'Avvio di una canzone che conosciamo bene…'
          player?.playVideo()
          window.setInterval(updatePlaybackControls, 500)
          updatePlaybackControls()
        },
        onStateChange: (event) => {
          updatePlaybackControls()
          if (event.data === window.YT?.PlayerState.PLAYING && !hasStarted) {
            hasStarted = true
            videoStage.classList.add('is-playing')
            playButton.hidden = true
            playerStatus.textContent = 'In riproduzione: “Last Christmas” dei Wham!'
            revealPage()
          } else if (event.data === window.YT?.PlayerState.PAUSED) {
            playerStatus.textContent = 'La canzone è in pausa.'
          } else if (event.data === window.YT?.PlayerState.ENDED) {
            playerStatus.textContent = 'La canzone è terminata.'
          }
        },
        onAutoplayBlocked: () => {
          showPlayFallback('Per avviare la musica, il browser richiede un tocco.')
          revealPage()
        },
        onError: () => {
          const message = 'Impossibile caricare il video. Puoi comunque guardarlo su YouTube.'
          playButton.hidden = true
          revealPage(message)
        },
      },
    })
  }

  function loadYouTubeApi() {
    if (window.YT) {
      createPlayer()
      return
    }

    window.onYouTubeIframeAPIReady = createPlayer

    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      const message = 'Impossibile raggiungere il video. Puoi aprirlo su YouTube.'
      revealPage(message)
    }
    document.head.append(script)
  }

  playButton.addEventListener('click', startWithSound)

  transportButton.addEventListener('click', () => {
    if (!player || !window.YT) return

    if (player.getPlayerState() === window.YT.PlayerState.PLAYING) {
      player.pauseVideo()
    } else {
      if (Number(volume.value) > 0) player.unMute()
      player.playVideo()
    }
    updatePlaybackControls()
  })

  timeline.addEventListener('input', () => {
    isSeeking = true
    const selectedTime = Number(timeline.value)
    currentTimeLabel.textContent = formatTime(selectedTime)
    updateRangeFill(timeline, selectedTime, Number(timeline.max))
  })

  timeline.addEventListener('change', () => {
    player?.seekTo(Number(timeline.value), true)
    isSeeking = false
    updatePlaybackControls()
  })

  volume.addEventListener('input', () => {
    const selectedVolume = Number(volume.value)
    updateRangeFill(volume, selectedVolume, 100)

    if (selectedVolume === 0) {
      player?.mute()
    } else {
      player?.setVolume(selectedVolume)
      player?.unMute()
    }
  })

  function revealControlsAtPageBottom() {
    if (controlsRevealed) return

    const pageBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
    if (pageBottom) {
      controlsRevealed = true
      playbackControls.classList.add('is-revealed')
      window.removeEventListener('scroll', revealControlsAtPageBottom)
      window.removeEventListener('resize', revealControlsAtPageBottom)
    }
  }

  window.addEventListener('scroll', revealControlsAtPageBottom, { passive: true })
  window.addEventListener('resize', revealControlsAtPageBottom)
  revealControlsAtPageBottom()

  loadingTimeout = window.setTimeout(() => {
    if (pageRevealed) return

    const message = playerReady
      ? 'Il video sta impiegando troppo tempo. Puoi avviare la canzone o aprirla su YouTube.'
      : 'Il video non è disponibile al momento. Puoi comunque aprirlo su YouTube.'
    if (playerReady) showPlayFallback(message)
    revealPage(message)
  }, 15000)

  window.setTimeout(loadYouTubeApi, 2000)
}
