import { useState, useRef, useEffect, useCallback } from 'react'
import { Header } from './components/Header'
import { VoiceAssistant } from './components/VoiceAssistant'
import { ChatWorkspace } from './components/ChatWorkspace'
import { HomePage } from './pages/HomePage'
import { AISuitePage } from './pages/AISuitePage'
import { LiveSuitePage } from './pages/LiveSuitePage'
import { TrustSuitePage } from './pages/TrustSuitePage'
import { IntelligenceSuitePage } from './pages/IntelligenceSuitePage'
import { ConnectSuitePage } from './pages/ConnectSuitePage'
import { CommandCentrePage } from './pages/CommandCentrePage'
import { AuthModal } from './pages/AuthModal'
import { apiRequest, getStoredToken, setStoredToken } from './lib/api'
import {
  API_BASE_URL,
  API_URL,
  TTS_URL,
  HEALTH_URL,
  LANGUAGES,
  BACKEND_LANGUAGE_TO_BCP47,
  VIEWS,
  VALID_VIEWS,
  SILENT_WAV_DATA_URL,
  nowMs,
} from './lib/constants'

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
  const [voiceStatus, setVoiceStatus] = useState('Your AI assistant is ready')

  // Platform state
  const [user, setUser] = useState(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [activeDisruptions, setActiveDisruptions] = useState([])
  const [trustInitialOfficeId, setTrustInitialOfficeId] = useState(null)
  const [highContrast, setHighContrast] = useState(false)
  const [largeText, setLargeText] = useState(false)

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

  // Accessibility classes on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('jd-high-contrast', highContrast)
    document.documentElement.classList.toggle('jd-large-text', largeText)
  }, [highContrast, largeText])

  // History-synced navigation (preserves Chat state & Back/Forward behavior)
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
    window.scrollTo({ top: 0, behavior: 'auto' })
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
      const targetIdx = state && typeof state.idx === 'number' ? state.idx : 0

      historyIndexRef.current = targetIdx
      activeViewRef.current = targetView
      setActiveView(targetView)
      setCanGoBack(targetIdx > 0)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const checkBackendHealth = useCallback(async () => {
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
  }, [])

  // Restore auth session & load lightweight header badges
  useEffect(() => {
    const timer = window.setTimeout(() => {
      checkBackendHealth()
      apiRequest('/api/disruptions?active_only=true')
        .then((res) => setActiveDisruptions(res.disruptions || []))
        .catch(() => {})
      apiRequest('/api/connect/notifications')
        .then((res) => setNotifications(res.notifications || []))
        .catch(() => {})
      if (getStoredToken()) {
        apiRequest('/api/auth/me')
          .then((res) => setUser(res.user))
          .catch(() => setStoredToken(''))
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [checkBackendHealth])

  useEffect(() => {
    if (activeView === VIEWS.CHAT && messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, activeView])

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
      // Fallback button handles manual playback if browser blocks unlock.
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

  const detectReplyLanguage = (text, fallback = 'en-IN') => {
    const teluguCount = (text.match(/[\u0C00-\u0C7F]/g) || []).length
    const hindiCount = (text.match(/[\u0900-\u097F]/g) || []).length
    if (teluguCount > 0 || hindiCount > 0) {
      return teluguCount >= hindiCount ? 'te-IN' : 'hi-IN'
    }
    return fallback
  }

  const getCapturedTranscript = () =>
    [finalTranscriptRef.current, interimTranscriptRef.current]
      .filter(Boolean)
      .join(' ')
      .trim()

  const cleanSpeechText = (text) =>
    text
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

  const loadAvailableVoices = () => {
    const synth = window.speechSynthesis
    const existingVoices = synth.getVoices()
    if (existingVoices.length > 0) return Promise.resolve(existingVoices)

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

  const findMatchingVoice = (voices, language) => {
    const languageCode = language.split('-')[0].toLowerCase()
    const matchingVoices = voices.filter((voice) =>
      voice.lang.toLowerCase().replace('_', '-').startsWith(languageCode)
    )
    if (!matchingVoices.length) return null
    return (
      matchingVoices.find(
        (voice) => voice.lang.toLowerCase().replace('_', '-') === language.toLowerCase()
      ) || matchingVoices[0]
    )
  }

  // Preserved in-process Piper Telugu TTS playback with timing logs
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
        headers: { 'Content-Type': 'application/json' },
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
          // Keep HTTP status fallback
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
        if (!canPlayMs && playInvokedMs) canPlayMs = nowMs() - playInvokedMs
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
        console.info('[JanDrishti Timing] Telugu TTS playback started', {
          textChars: cleanedText.length,
          backendLoadMs: Number(response.headers.get('X-TTS-Load-Ms') || 0),
          backendSynthMs: Number(response.headers.get('X-TTS-Synth-Ms') || 0),
          backendTotalMs: Number(response.headers.get('X-TTS-Total-Ms') || 0),
          audioDurationMs: Number(response.headers.get('X-TTS-Audio-Duration-Ms') || 0),
          ttsFetchHeadersMs: Math.round(headersMs),
          audioDownloadMs: Math.round(downloadMs),
          audioBytes: audioBytes.byteLength,
          decodeToCanPlayMs: Math.round(canPlayMs),
          playInvokeToStartMs: Math.round(playInvokedMs ? nowMs() - playInvokedMs : 0),
          totalClientTtsToPlayMs: Math.round(nowMs() - ttsStartMs),
        })
      }

      audio.onended = () => {
        if (playbackToken === speechTokenRef.current) {
          revokeAudioUrl()
          setPendingAudioReady(false)
          setIsSpeaking(false)
          setSpeakingMessageId(null)
          if (voiceOpenRef.current) setVoiceStatus('Your AI assistant is ready')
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
            setVoiceStatus(`Unable to play తెలుగు speech (audio error ${mediaError?.code ?? 'unknown'}).`)
          }
        }
      }

      playInvokedMs = nowMs()
      await audio.play()
    } catch (error) {
      if (error.name === 'AbortError' || playbackToken !== speechTokenRef.current) return
      console.error('Telugu Piper TTS error:', error)
      setIsSpeaking(false)

      if (error.name === 'NotAllowedError') {
        setPendingAudioReady(true)
        if (voiceOpenRef.current) {
          setVoiceStatus('తెలుగు audio is ready. Click "Play తెలుగు audio" to listen.')
        }
        return
      }

      revokeAudioUrl()
      setPendingAudioReady(false)
      setSpeakingMessageId(null)
      if (voiceOpenRef.current) {
        setVoiceStatus(
          error instanceof TypeError
            ? `Cannot reach Telugu voice service at ${API_BASE_URL}.`
            : `తెలుగు voice unavailable: ${error.message}`
        )
      }
    } finally {
      if (ttsAbortRef.current === controller) ttsAbortRef.current = null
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

  const speakResponse = async (
    text,
    preferredLanguage = 'en-IN',
    { allowWhenClosed = false, messageId = null, skipStop = false } = {}
  ) => {
    const cleanedText = cleanSpeechText(text)
    if (!cleanedText) return

    if (!skipStop) stopPlayback()
    const playbackToken = speechTokenRef.current
    setSpeakingMessageId(messageId)

    const canContinue = () =>
      playbackToken === speechTokenRef.current &&
      (allowWhenClosed || voiceOpenRef.current)

    const speechLanguage = detectReplyLanguage(text, preferredLanguage)
    const languageName = LANGUAGES[speechLanguage] || 'selected language'

    if (speechLanguage === 'te-IN') {
      await speakTeluguWithPiper(cleanedText, playbackToken, { allowWhenClosed })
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
      if (!canContinue()) return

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
          if (voiceOpenRef.current) setVoiceStatus('Your AI assistant is ready')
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
      { id: assistantId, role: 'assistant', text: '', loading: true },
    ])

    try {
      const chatStartMs = nowMs()
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question }),
      })

      let data
      try {
        data = await response.json()
      } catch {
        throw new Error('The backend returned an invalid response.')
      }

      if (!response.ok) {
        throw new Error(data.detail || `Server error: ${response.status}`)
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
          msg.id === assistantId ? { ...msg, text: reply, loading: false } : msg
        )
      )
      return { reply, language }
    } catch (error) {
      console.error('JanDrishti connection error:', error)
      let errorMessage = error.message
      if (error instanceof TypeError) {
        setBackendStatus('offline')
        errorMessage = `Cannot connect to the JanDrishti backend at ${API_BASE_URL}.`
      }
      setMessages((previous) =>
        previous.map((msg) =>
          msg.id === assistantId
            ? { ...msg, text: `Connection issue: ${errorMessage}`, loading: false }
            : msg
        )
      )
      return null
    } finally {
      requestInProgressRef.current = false
      setIsLoading(false)
    }
  }

  const startListening = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setVoiceStatus('Speech recognition is unavailable. Please use Google Chrome.')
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
      if (recognitionErrorRef.current && recognitionErrorRef.current !== 'aborted') return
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

  const submitVoiceQuestion = async () => {
    if (isListeningRef.current || requestInProgressRef.current) return
    const question = getCapturedTranscript()
    if (!question) {
      setVoiceStatus('Please record a question first.')
      return
    }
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
    if (isListeningRef.current) recognitionRef.current?.abort()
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

  const closeVoiceAssistant = () => {
    voiceOpenRef.current = false
    isListeningRef.current = false
    recognitionErrorRef.current = 'aborted'
    recognitionRef.current?.abort()
    recognitionRef.current = null
    stopPlayback({ clearSrc: true })
    setIsListening(false)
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
    if (backendStatus !== 'online') checkBackendHealth()
  }

  const handleLogout = () => {
    setStoredToken('')
    setUser(null)
    if (activeView === VIEWS.COMMAND) navigateTo(VIEWS.HOME)
  }

  const handleReportIssueFromLive = (officeId) => {
    setTrustInitialOfficeId(officeId)
    navigateTo(VIEWS.TRUST)
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#070B18] text-slate-100 selection:bg-cyan-400/30">
      {/* PRESERVED BACKGROUND */}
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

      <Header
        activeView={activeView}
        navigateTo={navigateTo}
        backendStatus={backendStatus}
        hasMessages={messages.length > 0}
        user={user}
        unreadCount={unreadCount}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
      />

      <main className="relative z-10 mx-auto flex min-h-[calc(100vh-72px)] max-w-6xl flex-col px-5 md:px-10">
        {activeView === VIEWS.HOME && (
          <HomePage
            messages={messages}
            message={message}
            setMessage={setMessage}
            isLoading={isLoading}
            sendMessage={sendMessage}
            navigateTo={navigateTo}
            user={user}
            activeDisruptions={activeDisruptions}
          />
        )}

        {activeView === VIEWS.CHAT && (
          <ChatWorkspace
            messages={messages}
            message={message}
            setMessage={setMessage}
            isLoading={isLoading}
            canGoBack={canGoBack}
            goBack={goBack}
            goHome={() => navigateTo(VIEWS.HOME)}
            sendMessage={sendMessage}
            speakingMessageId={speakingMessageId}
            stopPlayback={stopPlayback}
            unlockAudioElement={unlockAudioElement}
            speakResponse={speakResponse}
            selectedLanguage={selectedLanguage}
            bottomRef={bottomRef}
          />
        )}

        {activeView === VIEWS.AI && (
          <AISuitePage
            selectedLanguage={selectedLanguage}
            onBack={goBack}
            onHome={() => navigateTo(VIEWS.HOME)}
            onChat={() => navigateTo(VIEWS.CHAT)}
            hasMessages={messages.length > 0}
            onAskInChat={(prompt) => sendMessage(prompt)}
          />
        )}

        {activeView === VIEWS.LIVE && (
          <LiveSuitePage
            onBack={goBack}
            onHome={() => navigateTo(VIEWS.HOME)}
            onChat={() => navigateTo(VIEWS.CHAT)}
            hasMessages={messages.length > 0}
            onReportIssue={handleReportIssueFromLive}
          />
        )}

        {activeView === VIEWS.TRUST && (
          <TrustSuitePage
            user={user}
            initialOfficeId={trustInitialOfficeId}
            onBack={goBack}
            onHome={() => navigateTo(VIEWS.HOME)}
            onChat={() => navigateTo(VIEWS.CHAT)}
            hasMessages={messages.length > 0}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {activeView === VIEWS.INTELLIGENCE && (
          <IntelligenceSuitePage
            onBack={goBack}
            onHome={() => navigateTo(VIEWS.HOME)}
            onChat={() => navigateTo(VIEWS.CHAT)}
            hasMessages={messages.length > 0}
          />
        )}

        {activeView === VIEWS.CONNECT && (
          <ConnectSuitePage
            user={user}
            onBack={goBack}
            onHome={() => navigateTo(VIEWS.HOME)}
            onChat={() => navigateTo(VIEWS.CHAT)}
            hasMessages={messages.length > 0}
            highContrast={highContrast}
            setHighContrast={setHighContrast}
            largeText={largeText}
            setLargeText={setLargeText}
            onNotificationsUpdated={setNotifications}
          />
        )}

        {activeView === VIEWS.COMMAND && (
          <CommandCentrePage
            user={user}
            onBack={goBack}
            onHome={() => navigateTo(VIEWS.HOME)}
            onChat={() => navigateTo(VIEWS.CHAT)}
            hasMessages={messages.length > 0}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}
      </main>

      <VoiceAssistant
        voiceOpen={voiceOpen}
        isListening={isListening}
        isSpeaking={isSpeaking}
        isLoading={isLoading}
        pendingAudioReady={pendingAudioReady}
        voiceStatus={voiceStatus}
        selectedLanguage={selectedLanguage}
        transcript={transcript}
        openVoiceAssistant={openVoiceAssistant}
        closeVoiceAssistant={closeVoiceAssistant}
        onLanguageChange={(lang) => {
          stopPlayback()
          setSelectedLanguage(lang)
          setVoiceStatus('Your AI assistant is ready')
        }}
        startListening={startListening}
        finishRecording={finishRecording}
        submitVoiceQuestion={submitVoiceQuestion}
        clearRecording={clearRecording}
        stopPlayback={stopPlayback}
        playPendingAudio={playPendingAudio}
        setVoiceStatus={setVoiceStatus}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(u) => setUser(u)}
      />
    </div>
  )
}

export default App
