
import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Send,
  Mic,
  ShieldCheck,
  MessageCircle,
  Bot,
  LoaderCircle,
  X,
  Volume2,
  Sparkles,
  AudioLines,
  CircleStop,
  Trash2,
  ArrowLeft,
  Home,
} from 'lucide-react'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/$/, '')
const API_URL = `${API_BASE_URL}/api/chat`
const TTS_URL = `${API_BASE_URL}/api/tts`
const HEALTH_URL = `${API_BASE_URL}/health`

const LANGUAGES = {
  'en-IN': 'English',
  'te-IN': 'తెలుగు',
  'hi-IN': 'हिन्दी',
}

const VIEWS = {
  HOME: 'home',
  CHAT: 'chat',
}

const VALID_VIEWS = new Set(Object.values(VIEWS))

const parseViewFromHash = () => {
  if (typeof window === 'undefined') return VIEWS.HOME
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase()
  return VALID_VIEWS.has(hash) ? hash : VIEWS.HOME
}

const getInitialHistoryState = () => {
  if (typeof window === 'undefined') {
    return { view: VIEWS.HOME, idx: 0 }
  }
  const existingState = window.history.state
  const view =
    existingState && VALID_VIEWS.has(existingState.view)
      ? existingState.view
      : parseViewFromHash()
  const idx =
    existingState && typeof existingState.idx === 'number'
      ? existingState.idx
      : 0
  return { view, idx }
}

const BACKEND_LANGUAGE_TO_BCP47 = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
}

const nowMs = () => performance.now()

// 10ms valid 22050Hz 16-bit mono silent WAV used to unlock HTMLAudioElement
// inside a synchronous user click gesture before async chat + Piper fetches.
const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRtwBAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YbgBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='

function RobotAvatar({ active = false, small = false }) {
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center ${
        small ? 'h-12 w-12' : 'h-28 w-28'
      }`}
    >
      <div
        className={`absolute inset-0 rounded-full bg-cyan-400/20 blur-2xl ${
          active ? 'animate-pulse' : ''
        }`}
      />

      <div
        className={`absolute inset-1 rounded-full border border-cyan-400/30 ${
          active ? 'animate-spin' : ''
        }`}
        style={{ animationDuration: '12s' }}
      />

      <div className="absolute inset-3 rounded-full border border-dashed border-blue-400/30" />

      <div
        className={`relative flex items-center justify-center rounded-full border border-cyan-300/50 bg-gradient-to-br from-[#164B72] via-[#123154] to-[#10182F] text-cyan-300 shadow-[0_0_35px_rgba(34,211,238,0.25)] ${
          small ? 'h-9 w-9' : 'h-20 w-20'
        } ${active ? 'animate-pulse' : ''}`}
      >
        <Bot size={small ? 23 : 43} strokeWidth={1.6} />
      </div>

      <span className="absolute right-2 top-3 h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_12px_#22D3EE]" />
      <span className="absolute bottom-3 left-2 h-1.5 w-1.5 rounded-full bg-blue-400 shadow-[0_0_10px_#60A5FA]" />
    </div>
  )
}

function App() {
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [activeView, setActiveView] = useState(() => getInitialHistoryState().view)
  const [canGoBack, setCanGoBack] = useState(() => getInitialHistoryState().idx > 0)
  const [voiceOpen, setVoiceOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [speakingMessageId, setSpeakingMessageId] = useState(null)
  const [pendingAudioReady, setPendingAudioReady] = useState(false)
  const [backendStatus, setBackendStatus] = useState('checking')
  const [selectedLanguage, setSelectedLanguage] = useState('te-IN')
  const [transcript, setTranscript] = useState('')
  const [voiceStatus, setVoiceStatus] = useState(
    'Your AI assistant is ready'
  )

  const bottomRef = useRef(null)
  const activeViewRef = useRef(activeView)
  const historyIndexRef = useRef(getInitialHistoryState().idx)
  const recognitionRef = useRef(null)
  const recognitionErrorRef = useRef(null)
  const voiceOpenRef = useRef(false)
  const audioRef = useRef(null)
  const audioUrlRef = useRef(null)
  const ttsAbortRef = useRef(null)
  const speechTokenRef = useRef(0)
  const nextMessageIdRef = useRef(1)

  const finalTranscriptRef = useRef('')
  const interimTranscriptRef = useRef('')
  const isListeningRef = useRef(false)
  const requestInProgressRef = useRef(false)

  const checkBackendHealth = async () => {
    try {
      const response = await fetch(HEALTH_URL, { cache: 'no-store' })
      if (!response.ok) {
        setBackendStatus('offline')
        return
      }
      const data = await response.json()
      setBackendStatus(data?.status === 'healthy' ? 'online' : 'offline')
    } catch {
      setBackendStatus('offline')
    }
  }

  const navigateTo = useCallback((nextView, { replace = false } = {}) => {
    if (!VALID_VIEWS.has(nextView)) return
    if (activeViewRef.current === nextView && !replace) return

    const currentIdx = historyIndexRef.current
    const nextIdx = replace ? currentIdx : currentIdx + 1

    if (typeof window !== 'undefined') {
      const state = { view: nextView, idx: nextIdx }
      const targetHash = `#${nextView}`
      if (replace) {
        window.history.replaceState(state, '', targetHash)
      } else {
        window.history.pushState(state, '', targetHash)
      }
    }

    historyIndexRef.current = nextIdx
    activeViewRef.current = nextView
    setActiveView(nextView)
    setCanGoBack(nextIdx > 0)
  }, [])

  const goBack = useCallback(() => {
    if (typeof window !== 'undefined' && historyIndexRef.current > 0) {
      window.history.back()
      return
    }

    if (activeViewRef.current !== VIEWS.HOME) {
      navigateTo(VIEWS.HOME)
    }
  }, [navigateTo])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const existingState = window.history.state
    const { view: initialView, idx: initialIdx } = getInitialHistoryState()

    if (
      !existingState ||
      !VALID_VIEWS.has(existingState.view) ||
      typeof existingState.idx !== 'number'
    ) {
      window.history.replaceState(
        { view: initialView, idx: initialIdx },
        '',
        `#${initialView}`
      )
    }

    historyIndexRef.current = initialIdx
    activeViewRef.current = initialView

    const handlePopState = (event) => {
      const state = event.state
      const targetView =
        state && VALID_VIEWS.has(state.view)
          ? state.view
          : parseViewFromHash()
      const targetIdx =
        state && typeof state.idx === 'number' ? state.idx : 0

      historyIndexRef.current = targetIdx
      activeViewRef.current = targetView
      setActiveView(targetView)
      setCanGoBack(targetIdx > 0)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (activeView === VIEWS.CHAT && messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, activeView])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      checkBackendHealth()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  const revokeAudioUrl = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
  }, [])

  const getOrCreateAudio = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio()
      audio.preload = 'auto'
      audioRef.current = audio
    }
    return audioRef.current
  }, [])

  // Unlock the reusable audio element synchronously within a user click gesture
  // so autoplay still works after multi-second Gemini + Piper requests.
  const unlockAudioElement = useCallback(() => {
    try {
      const audio = getOrCreateAudio()
      audio.onplay = null
      audio.onended = null
      audio.onerror = null
      audio.muted = true
      audio.src = SILENT_WAV_DATA_URL
      const playPromise = audio.play()
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (audio.src === SILENT_WAV_DATA_URL) {
              audio.pause()
              audio.currentTime = 0
              audio.muted = false
            }
          })
          .catch(() => {
            audio.muted = false
          })
      } else {
        audio.muted = false
      }
    } catch {
      // If unlocking fails, fallback button will allow manual playback.
    }
  }, [getOrCreateAudio])

  const stopPlayback = useCallback(
    ({ clearSrc = false } = {}) => {
      speechTokenRef.current += 1

      if (ttsAbortRef.current) {
        ttsAbortRef.current.abort()
        ttsAbortRef.current = null
      }

      if (audioRef.current) {
        audioRef.current.oncanplay = null
        audioRef.current.onplay = null
        audioRef.current.onplaying = null
        audioRef.current.onended = null
        audioRef.current.onerror = null
        audioRef.current.pause()
        audioRef.current.muted = false
        try {
          audioRef.current.currentTime = 0
        } catch {
          // Ignore if media is not seekable yet.
        }
        if (clearSrc) {
          audioRef.current.removeAttribute('src')
          audioRef.current = null
        }
      }

      revokeAudioUrl()
      setPendingAudioReady(false)
      setSpeakingMessageId(null)

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }

      setIsSpeaking(false)
    },
    [revokeAudioUrl]
  )

  useEffect(() => {
    return () => {
      voiceOpenRef.current = false
      recognitionRef.current?.abort()
      recognitionRef.current = null
      stopPlayback({ clearSrc: true })
    }
  }, [stopPlayback])

  // Identify the language of the AI response.
  const detectReplyLanguage = (text, fallback = 'en-IN') => {
    const teluguCount = (text.match(/[\u0C00-\u0C7F]/g) || []).length
    const hindiCount = (text.match(/[\u0900-\u097F]/g) || []).length

    if (teluguCount > 0 || hindiCount > 0) {
      return teluguCount >= hindiCount ? 'te-IN' : 'hi-IN'
    }

    return fallback
  }

  const getCapturedTranscript = () => {
    return [finalTranscriptRef.current, interimTranscriptRef.current]
      .filter(Boolean)
      .join(' ')
      .trim()
  }

  // Remove Markdown formatting before speaking.
  const cleanSpeechText = (text) => {
    return text
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^\s*\d+[.)]\s*/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/^\s*#{1,6}\s*/gm, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/_(.*?)_/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*#_~]/g, '')
      .replace(/\n+/g, '. ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  // Load voices available in the browser.
  const loadAvailableVoices = () => {
    const synth = window.speechSynthesis
    const existingVoices = synth.getVoices()

    if (existingVoices.length > 0) {
      return Promise.resolve(existingVoices)
    }

    return new Promise((resolve) => {
      let finished = false

      const finish = () => {
        if (finished) return

        finished = true
        synth.removeEventListener('voiceschanged', finish)
        window.clearTimeout(timeout)
        resolve(synth.getVoices())
      }

      const timeout = window.setTimeout(finish, 3000)

      synth.addEventListener('voiceschanged', finish)
    })
  }

  // Find a matching installed speech voice.
  const findMatchingVoice = (voices, language) => {
    const languageCode = language.split('-')[0].toLowerCase()

    const matchingVoices = voices.filter((voice) =>
      voice.lang.toLowerCase().replace('_', '-').startsWith(languageCode)
    )

    if (!matchingVoices.length) return null

    return (
      matchingVoices.find(
        (voice) =>
          voice.lang.toLowerCase().replace('_', '-') ===
          language.toLowerCase()
      ) || matchingVoices[0]
    )
  }

  // Play Telugu speech generated by the local Piper TTS backend.
  const speakTeluguWithPiper = async (
    cleanedText,
    playbackToken,
    { allowWhenClosed = false } = {}
  ) => {
    const canContinue = () =>
      playbackToken === speechTokenRef.current &&
      (allowWhenClosed || voiceOpenRef.current)

    const controller = new AbortController()
    ttsAbortRef.current = controller
    const ttsStartMs = nowMs()

    setVoiceStatus('Generating తెలుగు voice...')

    try {
      const response = await fetch(TTS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: cleanedText }),
        signal: controller.signal,
      })

      const headersMs = nowMs() - ttsStartMs
      if (!canContinue()) return

      if (!response.ok) {
        let detail = `Server error: ${response.status}`
        try {
          const errorData = await response.json()
          if (errorData?.detail) detail = errorData.detail
        } catch {
          // Keep default status detail if body is not JSON
        }
        throw new Error(detail)
      }

      const downloadStartMs = nowMs()
      const audioBytes = await response.arrayBuffer()
      const downloadMs = nowMs() - downloadStartMs

      if (!canContinue()) return

      if (!audioBytes || audioBytes.byteLength <= 44) {
        throw new Error('Backend returned empty Telugu audio.')
      }

      const audioBlob = new Blob([audioBytes], { type: 'audio/wav' })
      revokeAudioUrl()
      const audioUrl = URL.createObjectURL(audioBlob)
      audioUrlRef.current = audioUrl

      const audio = getOrCreateAudio()
      audio.muted = false
      audio.src = audioUrl
      let playInvokedMs = 0
      let canPlayMs = 0
      let loggedPlaying = false

      audio.oncanplay = () => {
        if (!canPlayMs && playInvokedMs) {
          canPlayMs = nowMs() - playInvokedMs
        }
      }

      audio.onplay = () => {
        if (canContinue()) {
          setPendingAudioReady(false)
          setIsSpeaking(true)
          setVoiceStatus('JanDrishti is speaking in తెలుగు...')
        }
      }

      audio.onplaying = () => {
        if (loggedPlaying) return
        loggedPlaying = true
        const playStartDelayMs = playInvokedMs ? nowMs() - playInvokedMs : 0
        const totalTtsMs = nowMs() - ttsStartMs
        console.info('[JanDrishti Timing] Telugu TTS playback started', {
          textChars: cleanedText.length,
          backendLoadMs: Number(response.headers.get('X-TTS-Load-Ms') || 0),
          backendSynthMs: Number(response.headers.get('X-TTS-Synth-Ms') || 0),
          backendTotalMs: Number(response.headers.get('X-TTS-Total-Ms') || 0),
          audioDurationMs: Number(
            response.headers.get('X-TTS-Audio-Duration-Ms') || 0
          ),
          ttsFetchHeadersMs: Math.round(headersMs),
          audioDownloadMs: Math.round(downloadMs),
          audioBytes: audioBytes.byteLength,
          decodeToCanPlayMs: Math.round(canPlayMs),
          playInvokeToStartMs: Math.round(playStartDelayMs),
          totalClientTtsToPlayMs: Math.round(totalTtsMs),
        })
      }

      audio.onended = () => {
        if (playbackToken === speechTokenRef.current) {
          revokeAudioUrl()
          setPendingAudioReady(false)
          setIsSpeaking(false)
          setSpeakingMessageId(null)
          if (voiceOpenRef.current) {
            setVoiceStatus('Your AI assistant is ready')
          }
        }
      }

      audio.onerror = () => {
        if (playbackToken === speechTokenRef.current) {
          const mediaError = audio.error
          console.error('Telugu audio element error:', {
            code: mediaError?.code,
            message: mediaError?.message,
          })
          revokeAudioUrl()
          setPendingAudioReady(false)
          setIsSpeaking(false)
          setSpeakingMessageId(null)
          if (voiceOpenRef.current) {
            setVoiceStatus(
              `Unable to play తెలుగు speech (audio error ${mediaError?.code ?? 'unknown'}).`
            )
          }
        }
      }

      // Start playback immediately without a redundant audio.load() reset.
      playInvokedMs = nowMs()
      await audio.play()
    } catch (error) {
      if (error.name === 'AbortError' || playbackToken !== speechTokenRef.current) {
        return
      }

      console.error('Telugu Piper TTS error:', error)
      setIsSpeaking(false)

      if (error.name === 'NotAllowedError') {
        // Keep audioUrlRef alive so the user can play immediately with one click.
        setPendingAudioReady(true)
        if (voiceOpenRef.current) {
          setVoiceStatus(
            'తెలుగు audio is ready. Click "Play తెలుగు audio" to listen.'
          )
        }
        return
      }

      revokeAudioUrl()
      setPendingAudioReady(false)
      setSpeakingMessageId(null)

      if (voiceOpenRef.current) {
        if (error instanceof TypeError) {
          setVoiceStatus(
            `Cannot reach Telugu voice service at ${API_BASE_URL}.`
          )
        } else {
          setVoiceStatus(`తెలుగు voice unavailable: ${error.message}`)
        }
      }
    } finally {
      if (ttsAbortRef.current === controller) {
        ttsAbortRef.current = null
      }
    }
  }

  const playPendingAudio = async () => {
    const audio = audioRef.current
    if (!audio || !audioUrlRef.current) return

    try {
      audio.muted = false
      await audio.play()
      setPendingAudioReady(false)
      setIsSpeaking(true)
      setVoiceStatus('JanDrishti is speaking in తెలుగు...')
    } catch (error) {
      console.error('Pending Telugu audio play error:', error)
      setVoiceStatus('Unable to play తెలుగు audio in this browser.')
    }
  }

  // Speak the AI response.
  const speakResponse = async (
    text,
    preferredLanguage = 'en-IN',
    { allowWhenClosed = false, messageId = null, skipStop = false } = {}
  ) => {
    const cleanedText = cleanSpeechText(text)
    if (!cleanedText) return

    if (!skipStop) {
      stopPlayback()
    }
    const playbackToken = speechTokenRef.current
    setSpeakingMessageId(messageId)

    const canContinue = () =>
      playbackToken === speechTokenRef.current &&
      (allowWhenClosed || voiceOpenRef.current)

    const speechLanguage = detectReplyLanguage(text, preferredLanguage)
    const languageName = LANGUAGES[speechLanguage] || 'selected language'

    // Use local Piper TTS backend for Telugu.
    if (speechLanguage === 'te-IN') {
      await speakTeluguWithPiper(cleanedText, playbackToken, {
        allowWhenClosed,
      })
      return
    }

    if (!('speechSynthesis' in window)) {
      setSpeakingMessageId(null)
      setVoiceStatus('Speech output is not supported by this browser.')
      return
    }

    const synth = window.speechSynthesis
    setVoiceStatus(`Preparing ${languageName} voice...`)

    try {
      const voices = await loadAvailableVoices()

      // Do not start speaking if the panel was closed or another request started.
      if (!canContinue()) {
        return
      }

      const matchingVoice = findMatchingVoice(voices, speechLanguage)

      if (!matchingVoice) {
        setSpeakingMessageId(null)
        setVoiceStatus(
          `No ${languageName} speech voice is available on this device. Your text response is ready.`
        )
        return
      }

      const utterance = new SpeechSynthesisUtterance(cleanedText)

      utterance.voice = matchingVoice
      utterance.lang = matchingVoice.lang
      utterance.rate = 1
      utterance.pitch = 1

      utterance.onstart = () => {
        if (canContinue()) {
          setIsSpeaking(true)
          setVoiceStatus(`JanDrishti is speaking in ${languageName}...`)
        }
      }

      utterance.onend = () => {
        if (playbackToken === speechTokenRef.current) {
          setIsSpeaking(false)
          setSpeakingMessageId(null)
          if (voiceOpenRef.current) {
            setVoiceStatus('Your AI assistant is ready')
          }
        }
      }

      utterance.onerror = (event) => {
        if (playbackToken === speechTokenRef.current) {
          setIsSpeaking(false)
          setSpeakingMessageId(null)
          if (
            voiceOpenRef.current &&
            event.error !== 'canceled' &&
            event.error !== 'interrupted'
          ) {
            setVoiceStatus(`Unable to play ${languageName} speech.`)
          }
        }
      }

      synth.speak(utterance)
    } catch (error) {
      console.error('Speech output error:', error)

      if (canContinue()) {
        setIsSpeaking(false)
        setSpeakingMessageId(null)
        setVoiceStatus('Unable to prepare speech.')
      }
    }
  }

  // Send a message to the JanDrishti backend.
  const sendMessage = async (text = message) => {
    const question = text.trim()

    if (!question || requestInProgressRef.current) return null

    requestInProgressRef.current = true
    setMessage('')
    setIsLoading(true)
    navigateTo(VIEWS.CHAT)

    const userId = nextMessageIdRef.current++
    const assistantId = nextMessageIdRef.current++

    setMessages((previous) => [
      ...previous,
      { id: userId, role: 'user', text: question },
      {
        id: assistantId,
        role: 'assistant',
        text: '',
        loading: true,
      },
    ])

    try {
      const chatStartMs = nowMs()
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: question }),
      })

      let data

      try {
        data = await response.json()
      } catch {
        throw new Error('The backend returned an invalid response.')
      }

      if (!response.ok) {
        throw new Error(
          data.detail || `Server error: ${response.status}`
        )
      }

      setBackendStatus('online')

      const reply =
        typeof data.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : 'I could not generate a response. Please try again.'

      console.info('[JanDrishti Timing] /api/chat completed', {
        source: data.source,
        language: data.language,
        replyChars: reply.length,
        backendGeminiMs: data.timing_ms?.gemini ?? null,
        backendTotalMs: data.timing_ms?.total ?? null,
        clientChatMs: Math.round(nowMs() - chatStartMs),
      })

      const language =
        BACKEND_LANGUAGE_TO_BCP47[data.language] ||
        detectReplyLanguage(reply, selectedLanguage)

      setMessages((previous) =>
        previous.map((msg) =>
          msg.id === assistantId
            ? { ...msg, text: reply, loading: false }
            : msg
        )
      )

      return { reply, language }
    } catch (error) {
      console.error('JanDrishti connection error:', error)

      let errorMessage = error.message

      if (error instanceof TypeError) {
        setBackendStatus('offline')
        errorMessage =
          `Cannot connect to the JanDrishti backend. Please make sure the backend server is running at ${API_BASE_URL}.`
      }

      setMessages((previous) =>
        previous.map((msg) =>
          msg.id === assistantId
            ? {
                ...msg,
                text: `Connection issue: ${errorMessage}`,
                loading: false,
              }
            : msg
        )
      )

      return null
    } finally {
      requestInProgressRef.current = false
      setIsLoading(false)
    }
  }

  // Start microphone recognition.
  const startListening = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition

    if (!SpeechRecognition) {
      setVoiceStatus(
        'Speech recognition is unavailable. Please use Google Chrome.'
      )
      return
    }

    if (requestInProgressRef.current || isListeningRef.current) return

    stopPlayback()

    recognitionErrorRef.current = null
    finalTranscriptRef.current = ''
    interimTranscriptRef.current = ''
    setTranscript('')

    const recognition = new SpeechRecognition()

    recognition.lang = selectedLanguage
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1

    recognition.onstart = () => {
      if (!voiceOpenRef.current) {
        recognition.abort()
        return
      }

      isListeningRef.current = true
      setIsListening(true)
      setVoiceStatus('Listening... Speak your question.')
    }

    recognition.onresult = (event) => {
      if (!voiceOpenRef.current) return

      let interim = ''

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const recognizedText = result[0].transcript.trim()

        if (!recognizedText) continue

        if (result.isFinal) {
          finalTranscriptRef.current +=
            (finalTranscriptRef.current ? ' ' : '') + recognizedText
        } else {
          interim += recognizedText + ' '
        }
      }

      interimTranscriptRef.current = interim.trim()
      setTranscript(getCapturedTranscript())
    }

    recognition.onerror = (event) => {
      if (!voiceOpenRef.current) return

      recognitionErrorRef.current = event.error

      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceStatus('Microphone permission denied. Allow microphone access in Chrome.')
      } else if (event.error === 'audio-capture') {
        setVoiceStatus('No microphone found. Please connect a microphone and try again.')
      } else if (event.error === 'network') {
        setVoiceStatus('Network error during speech recognition. Check your internet connection.')
      } else if (event.error === 'no-speech') {
        setVoiceStatus('No speech detected. Please try again.')
      } else if (event.error !== 'aborted') {
        setVoiceStatus(`Recognition error: ${event.error}`)
      }

      isListeningRef.current = false
      setIsListening(false)
    }

    recognition.onend = () => {
      isListeningRef.current = false
      recognitionRef.current = null

      if (!voiceOpenRef.current) return

      setIsListening(false)

      if (recognitionErrorRef.current && recognitionErrorRef.current !== 'aborted') {
        return
      }

      const completeText = getCapturedTranscript()

      if (completeText) {
        console.info('[JanDrishti Timing] Speech recognition completed', {
          language: selectedLanguage,
          transcriptChars: completeText.length,
          atMs: Math.round(nowMs()),
        })
        setTranscript(completeText)
        setVoiceStatus('Recording complete. Review your question.')
      } else {
        setVoiceStatus('No complete speech captured. Please try again.')
      }
    }

    recognitionRef.current = recognition

    try {
      recognition.start()
    } catch (error) {
      console.error('Microphone start error:', error)

      recognitionRef.current = null
      isListeningRef.current = false
      setIsListening(false)
      setVoiceStatus('Unable to start microphone. Please try again.')
    }
  }

  const finishRecording = () => {
    if (recognitionRef.current && isListeningRef.current) {
      setVoiceStatus('Finishing recording...')
      recognitionRef.current.stop()
    }
  }

  // Submit the recognised voice question.
  const submitVoiceQuestion = async () => {
    if (isListeningRef.current || requestInProgressRef.current) return

    const question = getCapturedTranscript()

    if (!question) {
      setVoiceStatus('Please record a question first.')
      return
    }

    // Cancel any previous audio/TTS request and unlock audio synchronously
    // inside the user click gesture.
    stopPlayback()
    unlockAudioElement()
    const voiceSubmitStartMs = nowMs()
    setVoiceStatus('Processing your question...')

    const result = await sendMessage(question)

    if (result?.reply) {
      finalTranscriptRef.current = ''
      interimTranscriptRef.current = ''
      setTranscript('')

      if (voiceOpenRef.current) {
        await speakResponse(result.reply, result.language || selectedLanguage, {
          skipStop: true,
        })
        console.info('[JanDrishti Timing] Voice submit to playback ready', {
          totalSubmitToTtsMs: Math.round(nowMs() - voiceSubmitStartMs),
          language: result.language || selectedLanguage,
          replyChars: result.reply.length,
        })
      }
    } else if (voiceOpenRef.current) {
      setVoiceStatus('Unable to get a response. Please try again.')
    }
  }

  const clearRecording = () => {
    if (isListeningRef.current) {
      recognitionRef.current?.abort()
    }

    stopPlayback()
    recognitionRef.current = null
    recognitionErrorRef.current = null
    isListeningRef.current = false
    finalTranscriptRef.current = ''
    interimTranscriptRef.current = ''

    setIsListening(false)
    setTranscript('')
    setVoiceStatus('Recording cleared. Ready to listen.')
  }

  // Stop all voice activities.
  const stopVoice = () => {
    isListeningRef.current = false
    recognitionErrorRef.current = 'aborted'

    recognitionRef.current?.abort()
    recognitionRef.current = null

    stopPlayback()

    setIsListening(false)
  }

  const closeVoiceAssistant = () => {
    voiceOpenRef.current = false
    stopVoice()
    stopPlayback({ clearSrc: true })

    finalTranscriptRef.current = ''
    interimTranscriptRef.current = ''

    setTranscript('')
    setVoiceStatus('Your AI assistant is ready')
    setVoiceOpen(false)
  }

  const openVoiceAssistant = () => {
    voiceOpenRef.current = true
    setVoiceOpen(true)
    setVoiceStatus('Your AI assistant is ready')
    if (backendStatus !== 'online') {
      checkBackendHealth()
    }
  }

  const suggestions = [
    {
      icon: '📄',
      title: 'Certificates',
      description: 'Documents and eligibility',
      prompt:
        'What government certificates can I apply for and what documents are required?',
    },
    {
      icon: '🏛️',
      title: 'Government Services',
      description: 'Procedures and applications',
      prompt: 'Explain the government services available to citizens.',
    },
    {
      icon: '👤',
      title: 'Officer Availability',
      description: 'Attendance and accountability',
      prompt:
        'How can citizens check officer availability and report an unavailable officer?',
    },
  ]

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#070B18] text-slate-100 selection:bg-cyan-400/30">

      {/* BACKGROUND */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-blue-600/10 blur-[130px]" />
        <div className="absolute -right-40 top-40 h-[450px] w-[450px] rounded-full bg-cyan-500/10 blur-[130px]" />
        <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-indigo-600/10 blur-[120px]" />

        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(148,163,184,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,.5) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      </div>

      {/* HEADER */}
      <header className="relative z-10 border-b border-white/[0.07] bg-[#0B1120]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-5 md:px-10">

          <button
            type="button"
            onClick={() => navigateTo(VIEWS.HOME)}
            className="flex items-center gap-3 rounded-xl text-left transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50"
            aria-label="Go to JanDrishti Home"
            title="Go to Home"
          >
            <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-cyan-400/20 to-blue-600/20 shadow-lg shadow-cyan-500/10">
              <ShieldCheck size={24} className="text-cyan-300" />
              <div className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#0B1120] bg-emerald-400" />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-wide text-white">
                Jan<span className="text-cyan-400">Drishti</span>
              </h1>
              <p className="text-[10px] tracking-[0.2em] text-slate-500">
                INTELLIGENT GOVERNANCE
              </p>
            </div>
          </button>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] p-1"
          >
            <button
              type="button"
              onClick={() => navigateTo(VIEWS.HOME)}
              aria-current={activeView === VIEWS.HOME ? 'page' : undefined}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                activeView === VIEWS.HOME
                  ? 'border border-cyan-400/30 bg-cyan-400/10 text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                  : 'border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              <Home size={14} />
              <span className="hidden sm:inline">Home</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo(VIEWS.CHAT)}
              aria-current={activeView === VIEWS.CHAT ? 'page' : undefined}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                activeView === VIEWS.CHAT
                  ? 'border border-cyan-400/30 bg-cyan-400/10 text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                  : 'border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              <MessageCircle size={14} />
              <span className="hidden sm:inline">Chat</span>
              {messages.length > 0 && activeView !== VIEWS.CHAT && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-cyan-400"
                  aria-hidden="true"
                />
              )}
            </button>
          </nav>

          <div className="flex items-center gap-3 md:gap-6">
            <div
              className={`hidden items-center gap-2 rounded-full border px-3 py-2 sm:flex ${
                backendStatus === 'online'
                  ? 'border-emerald-400/15 bg-emerald-400/[0.06]'
                  : backendStatus === 'offline'
                    ? 'border-rose-400/20 bg-rose-400/[0.06]'
                    : 'border-amber-400/20 bg-amber-400/[0.06]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  backendStatus === 'online'
                    ? 'animate-pulse bg-emerald-400'
                    : backendStatus === 'offline'
                      ? 'bg-rose-400'
                      : 'animate-pulse bg-amber-400'
                }`}
              />
              <span
                className={`text-xs ${
                  backendStatus === 'online'
                    ? 'text-emerald-300'
                    : backendStatus === 'offline'
                      ? 'text-rose-300'
                      : 'text-amber-300'
                }`}
              >
                {backendStatus === 'online'
                  ? 'System online'
                  : backendStatus === 'offline'
                    ? 'Backend offline'
                    : 'Connecting...'}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="hidden sm:inline">Citizen Portal</span>
              <ShieldCheck size={17} className="text-cyan-400" />
            </div>
          </div>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <main className="relative z-10 mx-auto flex min-h-[calc(100vh-76px)] max-w-5xl flex-col px-5 md:px-10">

        {activeView === VIEWS.HOME ? (
          <div className="flex flex-1 flex-col items-center justify-center pb-28 pt-10 text-center">

            {messages.length > 0 && (
              <div className="mb-8 flex w-full max-w-3xl items-center justify-between rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.05] px-4 py-3 text-left">
                <div className="flex items-center gap-2.5 text-xs text-slate-300">
                  <MessageCircle size={15} className="text-cyan-300" />
                  <span>
                    Active conversation ({messages.length}{' '}
                    {messages.length === 1 ? 'message' : 'messages'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo(VIEWS.CHAT)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-400/20"
                >
                  Return to Chat
                </button>
              </div>
            )}

            <div className="mb-8">
              <RobotAvatar />
            </div>

            <div className="mb-4 flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/[0.06] px-4 py-2">
              <Sparkles size={13} className="text-cyan-300" />
              <span className="text-[10px] font-semibold tracking-[0.22em] text-cyan-300">
                YOUR AI GOVERNANCE ASSISTANT
              </span>
            </div>

            <h2 className="max-w-2xl text-4xl font-bold tracking-tight text-white md:text-6xl">
              Governance,
              <span className="block bg-gradient-to-r from-cyan-300 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
                within reach.
              </span>
            </h2>

            <p className="mt-5 max-w-xl text-sm leading-7 text-slate-400 md:text-base">
              Welcome to JanDrishti. Get guidance on government
              services, certificates, documentation and citizen
              accountability — all in one place.
            </p>

            {/* SERVICE CARDS */}
            <div className="mt-12 w-full max-w-3xl">
              <div className="mb-4 flex items-center justify-between">
                <p className="text-xs font-semibold tracking-[0.18em] text-slate-500">
                  EXPLORE CITIZEN SERVICES
                </p>
                <span className="text-[10px] text-slate-600">
                  QUICK ACCESS
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {suggestions.map((item) => (
                  <button
                    type="button"
                    key={item.title}
                    onClick={() => sendMessage(item.prompt)}
                    disabled={isLoading}
                    className="group rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-cyan-400/30 hover:bg-cyan-400/[0.05] hover:shadow-[0_8px_35px_rgba(34,211,238,0.07)] disabled:opacity-50"
                  >
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-xl transition group-hover:border-cyan-400/30 group-hover:bg-cyan-400/10">
                      {item.icon}
                    </div>

                    <h3 className="text-sm font-semibold text-slate-200 group-hover:text-cyan-300">
                      {item.title}
                    </h3>

                    <p className="mt-2 text-xs text-slate-500">
                      {item.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-9 text-xs text-slate-600">
              Ask naturally in English, తెలుగు or हिन्दी.
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col py-6">
            <div className="mb-6 flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goBack}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-400/30 hover:bg-cyan-400/10 hover:text-cyan-200"
                  aria-label={canGoBack ? 'Go back to previous view' : 'Back to Home'}
                >
                  <ArrowLeft size={14} />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo(VIEWS.HOME)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-transparent px-2.5 py-1.5 text-xs text-slate-500 transition hover:bg-white/[0.04] hover:text-cyan-300"
                >
                  <Home size={13} />
                  <span>Home</span>
                </button>
              </div>

              <span className="text-[11px] font-medium tracking-wide text-slate-500">
                Chat Workspace
              </span>
            </div>

            {messages.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-14 text-center">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.07] text-cyan-300">
                  <MessageCircle size={26} />
                </div>
                <h2 className="text-xl font-semibold text-white">
                  Start a conversation
                </h2>
                <p className="mt-2 max-w-md text-sm text-slate-400">
                  Type a question below in English, తెలుగు or हिन्दी, or return to Home to browse quick-access citizen services.
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo(VIEWS.HOME)}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-400/30 hover:bg-cyan-400/10 hover:text-cyan-200"
                >
                  <Home size={14} />
                  Browse services
                </button>
              </div>
            ) : (
              <div className="flex-1 space-y-7 overflow-y-auto py-4">
            {messages.map((msg, index) => (
              <div
                key={msg.id ?? index}
                className={`flex gap-3 md:gap-4 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/20 bg-cyan-400/[0.07] text-cyan-300">
                    <Bot size={21} />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-5 py-4 text-sm leading-7 md:max-w-[78%] ${
                    msg.role === 'user'
                      ? 'rounded-br-sm border border-blue-400/20 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-950/30'
                      : 'rounded-bl-sm border border-white/[0.08] bg-[#111B2E]/90 text-slate-300 shadow-xl shadow-black/10'
                  }`}
                >
                  {msg.loading ? (
                    <div className="flex items-center gap-3 text-cyan-300">
                      <LoaderCircle size={18} className="animate-spin" />
                      JanDrishti is thinking...
                    </div>
                  ) : (
                    <>
                      <div className="whitespace-pre-wrap break-words">
                        {msg.text}
                      </div>
                      {msg.role === 'assistant' &&
                        !msg.text.startsWith('Connection issue:') && (
                          <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (speakingMessageId === msg.id) {
                                  stopPlayback()
                                } else {
                                  stopPlayback()
                                  unlockAudioElement()
                                  speakResponse(msg.text, selectedLanguage, {
                                    allowWhenClosed: true,
                                    messageId: msg.id,
                                    skipStop: true,
                                  })
                                }
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-cyan-300 transition hover:border-cyan-400/30 hover:bg-cyan-400/10"
                              aria-label={
                                speakingMessageId === msg.id
                                  ? 'Stop audio playback'
                                  : 'Listen to response'
                              }
                            >
                              {speakingMessageId === msg.id ? (
                                <>
                                  <CircleStop size={13} />
                                  Stop
                                </>
                              ) : (
                                <>
                                  <Volume2 size={13} />
                                  Listen
                                </>
                              )}
                            </button>
                          </div>
                        )}
                    </>
                  )}
                </div>
              </div>
            ))}

            <div ref={bottomRef} />
              </div>
            )}
          </div>
        )}

        {/* CHAT COMPOSER */}
        <div className="sticky bottom-0 z-20 mb-7 pt-4">
          <div className="rounded-2xl border border-white/10 bg-[#10192B]/95 p-2 shadow-[0_15px_60px_rgba(0,0,0,0.35)] backdrop-blur-xl transition focus-within:border-cyan-400/30">
            <div className="flex items-center gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-3 px-3">
                <MessageCircle size={19} className="shrink-0 text-cyan-400" />

                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      sendMessage()
                    }
                  }}
                  placeholder="Ask JanDrishti anything..."
                  disabled={isLoading}
                  className="min-w-0 flex-1 bg-transparent py-4 text-sm text-white outline-none placeholder:text-slate-600 disabled:opacity-60"
                />
              </div>

              <button
                type="button"
                onClick={() => sendMessage()}
                disabled={!message.trim() || isLoading}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-lg shadow-cyan-900/30 transition hover:scale-105 hover:shadow-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="Send message"
              >
                {isLoading ? (
                  <LoaderCircle size={20} className="animate-spin" />
                ) : (
                  <Send size={19} />
                )}
              </button>
            </div>
          </div>

          <p className="mt-3 text-center text-[10px] tracking-wide text-slate-600">
            JAN DRISHTI AI · CITIZEN GOVERNANCE ASSISTANCE
          </p>
        </div>
      </main>

      {/* FLOATING AI ROBOT */}
      {!voiceOpen && (
        <button
          type="button"
          onClick={openVoiceAssistant}
          className="group fixed bottom-6 left-5 z-40 flex h-[68px] w-[68px] items-center justify-center rounded-full border border-cyan-300/40 bg-gradient-to-br from-[#123E62] via-[#102A4D] to-[#10172D] shadow-[0_0_30px_rgba(34,211,238,0.25)] transition-all duration-300 hover:scale-110 hover:shadow-[0_0_50px_rgba(34,211,238,0.45)] md:bottom-8 md:left-8"
          title="Talk to JanDrishti"
          aria-label="Open JanDrishti voice assistant"
        >
          <span className="absolute inset-0 rounded-full border border-cyan-300/40 opacity-50 transition group-hover:animate-ping" />
          <RobotAvatar small />
          <span className="absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-[#070B18] bg-emerald-400 shadow-[0_0_12px_#34D399]" />
        </button>
      )}

      {/* VOICE ASSISTANT PANEL */}
      {voiceOpen && (
        <div className="fixed bottom-5 left-4 z-50 flex max-h-[85vh] w-[calc(100vw-32px)] max-w-sm flex-col overflow-hidden rounded-3xl border border-cyan-400/30 bg-[#0B1427] shadow-[0_20px_90px_rgba(0,0,0,0.8)] md:bottom-8 md:left-8">

          {/* PANEL HEADER */}
          <div className="relative shrink-0 overflow-hidden border-b border-white/[0.07] bg-gradient-to-r from-[#102847] to-[#10172D] px-5 py-4">
            <div className="absolute -right-10 -top-20 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl" />

            <div className="relative flex items-center justify-between">
              <div className="flex items-center gap-3">
                <RobotAvatar small active={isListening || isSpeaking} />

                <div>
                  <h3 className="font-semibold text-white">
                    JanDrishti AI
                  </h3>
                  <p className="text-xs text-cyan-300/70">
                    Your multilingual assistant
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeVoiceAssistant}
                className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-slate-300 transition hover:border-rose-400/40 hover:bg-rose-500/20 hover:text-white"
                aria-label="Close voice assistant"
                title="Close voice assistant"
              >
                <X size={21} />
              </button>
            </div>
          </div>

          {/* PANEL CONTENT */}
          <div className="overflow-y-auto p-5">

            {/* ANIMATED ROBOT */}
            <div className="flex justify-center py-4">
              <div className="relative flex h-40 w-40 items-center justify-center">
                <div
                  className={`absolute inset-0 rounded-full bg-cyan-400/10 blur-2xl ${
                    isListening || isSpeaking ? 'animate-pulse' : ''
                  }`}
                />

                <div
                  className={`absolute inset-1 rounded-full border border-cyan-400/20 ${
                    isListening || isSpeaking ? 'animate-ping opacity-30' : ''
                  }`}
                />

                <div
                  className="absolute inset-5 rounded-full border border-dashed border-blue-400/30 animate-spin"
                  style={{ animationDuration: '15s' }}
                />

                <div
                  className={`relative flex h-28 w-28 items-center justify-center rounded-full border border-cyan-300/40 bg-gradient-to-br from-[#16466D] via-[#102A4C] to-[#11182E] shadow-[0_0_40px_rgba(34,211,238,0.18)] transition-all duration-500 ${
                    isListening || isSpeaking
                      ? 'scale-110 shadow-[0_0_60px_rgba(34,211,238,0.4)]'
                      : ''
                  }`}
                >
                  <Bot size={53} strokeWidth={1.5} className="text-cyan-300" />
                </div>

                <span className="absolute right-5 top-6 h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_12px_#22D3EE]" />
                <span className="absolute bottom-7 left-5 h-2 w-2 rounded-full bg-blue-400 shadow-[0_0_12px_#60A5FA]" />
              </div>
            </div>

            {/* STATUS */}
            <div className="mb-5 text-center">
              <div className="mb-2 flex items-center justify-center gap-2">
                {isListening ? (
                  <AudioLines size={17} className="animate-pulse text-rose-400" />
                ) : (
                  <Sparkles size={16} className="text-cyan-400" />
                )}

                <p className="text-sm font-medium text-cyan-200">
                  {voiceStatus}
                </p>
              </div>

              <p className="text-[11px] text-slate-500">
                {isListening
                  ? 'I am listening to your voice'
                  : 'Speak naturally. I am here to help.'}
              </p>
            </div>

            {/* LANGUAGE */}
            <label className="mb-2 block text-xs font-semibold tracking-wide text-slate-400">
              SELECT YOUR LANGUAGE
            </label>

            <select
              value={selectedLanguage}
              onChange={(e) => {
                stopPlayback()
                setSelectedLanguage(e.target.value)
                setVoiceStatus('Your AI assistant is ready')
              }}
              disabled={isListening || isLoading}
              className="w-full rounded-xl border border-white/10 bg-[#111E33] px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400/40 disabled:opacity-60"
            >
              {Object.entries(LANGUAGES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>

            {/* TRANSCRIPT */}
            {transcript && (
              <div className="mt-4 rounded-xl border border-cyan-400/10 bg-cyan-400/[0.04] p-4">
                <p className="mb-2 text-[10px] font-semibold tracking-[0.15em] text-cyan-400">
                  {isListening ? 'LIVE TRANSCRIPTION' : 'YOUR QUESTION'}
                </p>

                <p className="text-sm leading-6 text-slate-300">
                  {transcript}
                </p>
              </div>
            )}

            {/* MICROPHONE CONTROLS */}
            <div className="mt-5">
              {!isListening ? (
                <button
                  type="button"
                  onClick={startListening}
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-cyan-950/30 transition hover:brightness-110 disabled:opacity-50"
                >
                  <Mic size={18} />
                  Start speaking
                </button>
              ) : (
                <button
                  type="button"
                  onClick={finishRecording}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-rose-500"
                >
                  <CircleStop size={18} />
                  Finish recording
                </button>
              )}

              {isSpeaking && !isListening && (
                <button
                  type="button"
                  onClick={() => {
                    stopPlayback()
                    setVoiceStatus('Speech stopped.')
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-200 transition hover:bg-rose-500/20"
                >
                  <CircleStop size={16} />
                  Stop speaking
                </button>
              )}

              {pendingAudioReady && !isSpeaking && !isListening && (
                <button
                  type="button"
                  onClick={playPendingAudio}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2.5 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
                >
                  <Volume2 size={16} />
                  Play తెలుగు audio
                </button>
              )}
            </div>

            {/* SUBMIT AND CLEAR */}
            {!isListening && transcript.trim() && (
              <>
                <button
                  type="button"
                  onClick={submitVoiceQuestion}
                  disabled={isLoading}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  {isLoading ? (
                    <LoaderCircle size={18} className="animate-spin" />
                  ) : (
                    <Send size={18} />
                  )}

                  {isLoading ? 'Processing...' : 'Send to JanDrishti'}
                </button>

                <button
                  type="button"
                  onClick={clearRecording}
                  disabled={isLoading}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-50"
                >
                  <Trash2 size={15} />
                  Clear and record again
                </button>
              </>
            )}

            {/* FOOTER */}
            <div className="mt-5 flex items-center justify-center gap-2 border-t border-white/[0.06] pt-4 text-xs text-slate-500">
              <Volume2 size={15} className="text-cyan-400" />
              <span>Multilingual AI voice assistance</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
