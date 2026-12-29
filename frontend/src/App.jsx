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
  STT_URL,
  HEALTH_URL,
  LANGUAGES,
  BACKEND_LANGUAGE_TO_BCP47,
  VIEWS,
  VALID_VIEWS,
  SILENT_WAV_DATA_URL,
  nowMs,
} from './lib/constants'
import {
  VOICE_STATES,
  detectReportIntent,
  detectConfirmIntent,
  detectCancelIntent,
  extractWaitMinutes,
  detectMarkedPresentMention,
  findOfficerMention,
  getNextMissingPrompt,
  buildReportSummary,
  buildCleanTitle,
} from './lib/voiceIntent'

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
  const [sarvamConfigured, setSarvamConfigured] = useState(false)
  const [selectedLanguage, setSelectedLanguage] = useState('te-IN')
  const [transcript, setTranscript] = useState('')
  const [voiceStatus, setVoiceStatus] = useState('Your AI assistant is ready')
  const [voiceState, setVoiceState] = useState(VOICE_STATES.IDLE)
  const [officerContext, setOfficerContext] = useState(null)
  const [liveInitialOfficeId, setLiveInitialOfficeId] = useState(() => {
    if (typeof window === 'undefined') return null
    return window.history.state?.liveOfficeId ?? null
  })
  const [liveSelectedOfficerId, setLiveSelectedOfficerId] = useState(() => {
    if (typeof window === 'undefined') return null
    return window.history.state?.liveOfficerId ?? null
  })
  const [voiceReportDraft, setVoiceReportDraft] = useState(null)
  const [draftSubmitting, setDraftSubmitting] = useState(false)
  const [submittedCaseId, setSubmittedCaseId] = useState('')

  // Platform state
  const [user, setUser] = useState(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [activeDisruptions, setActiveDisruptions] = useState([])
  const [attendanceRecords, setAttendanceRecords] = useState([])
  const [trustInitialOfficeId, setTrustInitialOfficeId] = useState(() => {
    if (typeof window === 'undefined') return null
    return window.history.state?.trustOfficeId ?? null
  })
  const [trustInitialOfficerId, setTrustInitialOfficerId] = useState(() => {
    if (typeof window === 'undefined') return null
    return window.history.state?.trustOfficerId ?? null
  })
  const [trustInitialTab, setTrustInitialTab] = useState(() => {
    if (typeof window === 'undefined') return null
    return window.history.state?.trustTab ?? null
  })
  const [highContrast, setHighContrast] = useState(false)
  const [largeText, setLargeText] = useState(false)

  const bottomRef = useRef(null)
  const activeViewRef = useRef(activeView)
  const historyIndexRef = useRef(getInitialHistoryState().idx)
  const recognitionRef = useRef(null)
  const recognitionErrorRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioChunksRef = useRef([])
  const sttAbortRef = useRef(null)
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

  // History-synced navigation (preserves Chat state, officer context & Back/Forward behavior)
  const navigateTo = useCallback((nextView, { replace = false, meta = {} } = {}) => {
    if (!VALID_VIEWS.has(nextView)) return
    if (activeViewRef.current === nextView && !replace && Object.keys(meta).length === 0) return

    const currentIdx = historyIndexRef.current
    const nextIdx = replace ? currentIdx : currentIdx + 1

    if (typeof window !== 'undefined') {
      const state = {
        ...(replace ? window.history.state || {} : {}),
        view: nextView,
        idx: nextIdx,
        ...meta,
      }
      const targetHash = `#${nextView}`
      if (replace) {
        window.history.replaceState(state, '', targetHash)
      } else {
        window.history.pushState(state, '', targetHash)
      }
    }

    if (nextView !== VIEWS.LIVE && nextView !== VIEWS.TRUST) {
      setOfficerContext(null)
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

      if (targetView === VIEWS.LIVE) {
        setLiveInitialOfficeId(state?.liveOfficeId ?? null)
        setLiveSelectedOfficerId(state?.liveOfficerId ?? null)
        if (!state?.liveOfficeId) setOfficerContext(null)
      } else if (targetView === VIEWS.TRUST) {
        setTrustInitialOfficeId(state?.trustOfficeId ?? null)
        setTrustInitialOfficerId(state?.trustOfficerId ?? null)
        setTrustInitialTab(state?.trustTab ?? null)
      } else {
        setOfficerContext(null)
      }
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
      setSarvamConfigured(Boolean(data?.sarvam_configured))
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
      apiRequest('/api/attendance')
        .then((res) => setAttendanceRecords(res.records || []))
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

  const stopMediaRecorder = useCallback(({ discard = false } = {}) => {
    if (sttAbortRef.current) {
      sttAbortRef.current.abort()
      sttAbortRef.current = null
    }
    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      if (discard) {
        recorder.ondataavailable = null
        recorder.onstop = null
      }
      try {
        recorder.stop()
      } catch {
        // Already stopped
      }
    }
    if (discard) {
      mediaRecorderRef.current = null
      audioChunksRef.current = []
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop())
        mediaStreamRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      voiceOpenRef.current = false
      recognitionRef.current?.abort()
      recognitionRef.current = null
      stopMediaRecorder({ discard: true })
      stopPlayback({ clearSrc: true })
    }
  }, [stopPlayback, stopMediaRecorder])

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
        body: JSON.stringify({
          text: cleanedText,
          language_code: 'te-IN',
        }),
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

      const ttsProvider = response.headers.get('X-TTS-Provider') || 'piper'
      const ttsModel = response.headers.get('X-TTS-Model') || ''
      const fallbackUsed = response.headers.get('X-TTS-Fallback-Used') === 'true'
      const providerLabel =
        ttsProvider === 'sarvam'
          ? 'Sarvam'
          : fallbackUsed
            ? 'Piper fallback'
            : 'Piper'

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
          setVoiceStatus(`JanDrishti is speaking in తెలుగు (${providerLabel})...`)
        }
      }

      audio.onplaying = () => {
        if (loggedPlaying) return
        loggedPlaying = true
        console.info('[JanDrishti Timing] Telugu TTS playback started', {
          provider: ttsProvider,
          model: ttsModel,
          fallbackUsed,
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

  const startSarvamTeluguRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      return false
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!voiceOpenRef.current) {
        stream.getTracks().forEach((t) => t.stop())
        return true
      }
      mediaStreamRef.current = stream
      audioChunksRef.current = []

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : ''
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current
        audioChunksRef.current = []
        mediaRecorderRef.current = null
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop())
          mediaStreamRef.current = null
        }
        isListeningRef.current = false
        setIsListening(false)

        if (!voiceOpenRef.current || chunks.length === 0) return

        const blobType = recorder.mimeType || 'audio/webm'
        const ext = blobType.includes('ogg') ? 'ogg' : blobType.includes('mp4') ? 'm4a' : 'webm'
        const blob = new Blob(chunks, { type: blobType })
        const form = new FormData()
        form.append('file', blob, `telugu-voice.${ext}`)
        form.append('language_code', 'te-IN')

        const controller = new AbortController()
        sttAbortRef.current = controller
        setVoiceState(VOICE_STATES.UNDERSTANDING)
        setVoiceStatus('Transcribing తెలుగు speech via Sarvam AI...')

        try {
          const t0 = nowMs()
          const resp = await fetch(STT_URL, {
            method: 'POST',
            body: form,
            signal: controller.signal,
          })
          if (!voiceOpenRef.current) return
          if (!resp.ok) {
            let detail = `STT error (${resp.status})`
            try {
              const errJson = await resp.json()
              if (errJson?.detail) detail = errJson.detail
            } catch {
              // Keep status fallback
            }
            throw new Error(detail)
          }
          const data = await resp.json()
          const text = (data?.transcript || '').trim()
          console.info('[JanDrishti Timing] Sarvam STT completed', {
            model: data?.model,
            serverMs: data?.timing_ms,
            clientMs: Math.round(nowMs() - t0),
            chars: text.length,
          })
          if (text) {
            finalTranscriptRef.current = text
            interimTranscriptRef.current = ''
            setTranscript(text)
            setVoiceState(VOICE_STATES.IDLE)
            setVoiceStatus('Recording complete (Sarvam STT). Review your question.')
          } else {
            setVoiceState(VOICE_STATES.ERROR)
            setVoiceStatus('No clear Telugu speech detected. Please try again.')
          }
        } catch (err) {
          if (err.name === 'AbortError' || !voiceOpenRef.current) return
          console.error('Sarvam STT error:', err)
          setVoiceState(VOICE_STATES.ERROR)
          setVoiceStatus(`Telugu transcription error: ${err.message}`)
        } finally {
          if (sttAbortRef.current === controller) sttAbortRef.current = null
        }
      }

      isListeningRef.current = true
      setIsListening(true)
      setVoiceState(VOICE_STATES.LISTENING)
      setVoiceStatus('Listening in తెలుగు (Sarvam STT)...')
      recorder.start()
      return true
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        setVoiceState(VOICE_STATES.ERROR)
        setVoiceStatus('Microphone permission denied. Allow microphone access in Chrome.')
        return true
      }
      console.warn('MediaRecorder unavailable; falling back to browser SpeechRecognition:', err)
      return false
    }
  }

  const startListening = async () => {
    if (requestInProgressRef.current || isListeningRef.current) return

    stopPlayback()
    stopMediaRecorder({ discard: true })
    recognitionErrorRef.current = null
    finalTranscriptRef.current = ''
    interimTranscriptRef.current = ''
    setTranscript('')

    // Use Sarvam STT for Telugu when configured; preserve browser SpeechRecognition for EN/HI & fallback.
    if (selectedLanguage === 'te-IN' && sarvamConfigured) {
      const started = await startSarvamTeluguRecording()
      if (started) return
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setVoiceStatus('Speech recognition is unavailable. Please use Google Chrome.')
      return
    }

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
      setVoiceState(VOICE_STATES.LISTENING)
      setVoiceStatus('Listening... Speak your question or say "Report this officer".')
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
      setVoiceState(VOICE_STATES.ERROR)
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
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      setVoiceStatus('Finishing తెలుగు recording...')
      mediaRecorderRef.current.stop()
      return
    }
    if (recognitionRef.current && isListeningRef.current) {
      setVoiceStatus('Finishing recording...')
      recognitionRef.current.stop()
    }
  }

  const confirmAndSubmitVoiceReport = async (draftOverride = null) => {
    const draft = draftOverride || voiceReportDraft
    if (!draft || draftSubmitting) return
    if (!draft.office_id || !draft.description || draft.description.trim().length < 10) {
      setVoiceState(VOICE_STATES.ERROR)
      setVoiceStatus('Please complete office and incident description before submitting.')
      return
    }
    if (
      user?.role === 'officer' &&
      draft.officer_id &&
      Number(user.office_id) === Number(draft.office_id) &&
      attendanceRecords.some(
        (r) => Number(r.officer_id) === Number(draft.officer_id) && r.full_name === user.full_name.replace(/\s*\(.*\)$/, '')
      )
    ) {
      setVoiceState(VOICE_STATES.ERROR)
      setVoiceStatus('Officers cannot submit citizen allegations against themselves.')
      return
    }

    setDraftSubmitting(true)
    setVoiceState(VOICE_STATES.PREPARING)
    setVoiceStatus('Submitting confirmed report...')

    try {
      const form = new FormData()
      form.append('office_id', String(draft.office_id))
      if (draft.officer_id) form.append('officer_id', String(draft.officer_id))
      form.append('title', buildCleanTitle(draft))
      const waitSuffix =
        draft.wait_minutes != null
          ? ` (Reported wait: ${draft.wait_minutes} min)`
          : ''
      form.append('description', `${draft.description.trim()}${waitSuffix}`)
      form.append('consent_given', 'true')

      const res = await apiRequest('/api/complaints', {
        method: 'POST',
        body: form,
      })

      const newCaseId = res?.complaint?.case_id || ''
      setSubmittedCaseId(newCaseId)
      setVoiceReportDraft(null)
      setVoiceState(VOICE_STATES.SUBMITTED)
      const doneMsg =
        selectedLanguage === 'te-IN'
          ? `మీ ఫిర్యాదు నమోదైంది. కేసు ఐడి: ${newCaseId}.`
          : `Your report has been submitted. Case ID is ${newCaseId}.`
      setVoiceStatus(doneMsg)
      if (voiceOpenRef.current) {
        await speakResponse(doneMsg, selectedLanguage, { skipStop: true })
      }
      navigateTo(VIEWS.TRUST, {
        replace: true,
        meta: { trustOfficeId: draft.office_id, trustOfficerId: draft.officer_id, trustTab: 'track' },
      })
    } catch (error) {
      setVoiceState(VOICE_STATES.ERROR)
      setVoiceStatus(`Unable to submit report: ${error.message}`)
    } finally {
      setDraftSubmitting(false)
    }
  }

  const startVoiceReportFromContext = async (seedText = '') => {
    setSubmittedCaseId('')
    const mentioned = findOfficerMention(seedText, attendanceRecords)
    const chosen = officerContext?.officer_id
      ? officerContext
      : mentioned
        ? {
            office_id: mentioned.office_id,
            office_name: mentioned.office_name,
            officer_id: mentioned.officer_id,
            officer_name: mentioned.full_name,
            designation: mentioned.designation,
            attendance_status: mentioned.attendance_status,
            data_source: mentioned.data_source,
            last_updated: mentioned.last_updated,
          }
        : officerContext?.office_id
          ? officerContext
          : null

    if (
      user?.role === 'officer' &&
      chosen?.officer_name &&
      user.full_name.startsWith(chosen.officer_name)
    ) {
      setVoiceState(VOICE_STATES.ERROR)
      const msg = 'Officers cannot submit citizen allegations against themselves.'
      setVoiceStatus(msg)
      return
    }

    const waitMinutes = extractWaitMinutes(seedText)
    const markedPresent = detectMarkedPresentMention(seedText)
    const nextDraft = {
      office_id: chosen?.office_id ?? null,
      office_name: chosen?.office_name ?? '',
      officer_id: chosen?.officer_id ?? null,
      officer_name: chosen?.officer_name ?? '',
      designation: chosen?.designation ?? '',
      attendance_status: chosen?.attendance_status ?? 'unknown',
      data_source: chosen?.data_source ?? 'SIMULATED',
      last_updated: chosen?.last_updated ?? '',
      wait_minutes: waitMinutes,
      marked_present_mentioned: markedPresent,
      title: '',
      description: seedText && seedText.length >= 10 && !/^(i\s+want\s+to\s+report|report\s+this\s+officer)$/i.test(seedText.trim())
        ? seedText.trim()
        : '',
    }
    nextDraft.title = buildCleanTitle(nextDraft)

    setVoiceReportDraft(nextDraft)

    if (nextDraft.office_id) {
      setTrustInitialOfficeId(nextDraft.office_id)
      setTrustInitialOfficerId(nextDraft.officer_id)
      setTrustInitialTab('report')
      navigateTo(VIEWS.TRUST, {
        meta: {
          trustOfficeId: nextDraft.office_id,
          trustOfficerId: nextDraft.officer_id,
          trustTab: 'report',
        },
      })
    }

    const missingPrompt = getNextMissingPrompt(nextDraft, selectedLanguage)
    if (missingPrompt) {
      setVoiceState(VOICE_STATES.COLLECTING)
      setVoiceStatus(missingPrompt)
      if (voiceOpenRef.current) {
        await speakResponse(missingPrompt, selectedLanguage, { skipStop: true })
      }
    } else {
      setVoiceState(VOICE_STATES.AWAITING_CONFIRMATION)
      const summary = buildReportSummary(nextDraft, selectedLanguage)
      setVoiceStatus(summary)
      if (voiceOpenRef.current) {
        await speakResponse(summary, selectedLanguage, { skipStop: true })
      }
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
    finalTranscriptRef.current = ''
    interimTranscriptRef.current = ''
    setTranscript('')
    setVoiceState(VOICE_STATES.UNDERSTANDING)

    // 1. Cancel active voice report draft
    if (voiceReportDraft && detectCancelIntent(question)) {
      setVoiceReportDraft(null)
      setVoiceState(VOICE_STATES.IDLE)
      setVoiceStatus('Report draft cancelled.')
      return
    }

    // 2. Explicit confirmation for a ready voice report draft
    if (
      voiceReportDraft &&
      voiceState === VOICE_STATES.AWAITING_CONFIRMATION &&
      detectConfirmIntent(question)
    ) {
      await confirmAndSubmitVoiceReport(voiceReportDraft)
      return
    }

    // 3. Continue collecting missing details for an active voice report draft
    if (voiceReportDraft) {
      const updated = { ...voiceReportDraft }
      const mentioned = findOfficerMention(question, attendanceRecords)
      if (!updated.officer_id && mentioned) {
        updated.officer_id = mentioned.officer_id
        updated.officer_name = mentioned.full_name
        updated.office_id = mentioned.office_id
        updated.office_name = mentioned.office_name
        updated.designation = mentioned.designation
        updated.attendance_status = mentioned.attendance_status
        updated.data_source = mentioned.data_source
        updated.last_updated = mentioned.last_updated
      }
      const wait = extractWaitMinutes(question)
      if (wait != null) updated.wait_minutes = wait
      if (detectMarkedPresentMention(question)) updated.marked_present_mentioned = true
      if (!updated.description || updated.description.length < 10) {
        updated.description = question
      } else if (!/^\d+\s*(min|minute|minutes|నిమిష)/i.test(question.trim())) {
        updated.description = `${updated.description} ${question}`.trim()
      }
      updated.title = buildCleanTitle(updated)
      setVoiceReportDraft(updated)

      if (updated.office_id) {
        setTrustInitialOfficeId(updated.office_id)
        setTrustInitialOfficerId(updated.officer_id)
        setTrustInitialTab('report')
        if (activeViewRef.current !== VIEWS.TRUST) {
          navigateTo(VIEWS.TRUST, {
            meta: {
              trustOfficeId: updated.office_id,
              trustOfficerId: updated.officer_id,
              trustTab: 'report',
            },
          })
        }
      }

      const missingPrompt = getNextMissingPrompt(updated, selectedLanguage)
      if (missingPrompt) {
        setVoiceState(VOICE_STATES.COLLECTING)
        setVoiceStatus(missingPrompt)
        if (voiceOpenRef.current) {
          await speakResponse(missingPrompt, selectedLanguage, { skipStop: true })
        }
      } else {
        setVoiceState(VOICE_STATES.AWAITING_CONFIRMATION)
        const summary = buildReportSummary(updated, selectedLanguage)
        setVoiceStatus(summary)
        if (voiceOpenRef.current) {
          await speakResponse(summary, selectedLanguage, { skipStop: true })
        }
      }
      return
    }

    // 4. Trigger context-aware officer unavailability report flow
    if (detectReportIntent(question)) {
      await startVoiceReportFromContext(question)
      return
    }

    // 5. Default preserved Chat voice Q&A flow
    const voiceSubmitStartMs = nowMs()
    setVoiceStatus('Processing your question...')

    const result = await sendMessage(question)
    if (result?.reply) {
      setVoiceState(VOICE_STATES.IDLE)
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
      setVoiceState(VOICE_STATES.ERROR)
      setVoiceStatus('Unable to get a response. Please try again.')
    }
  }

  const clearRecording = () => {
    if (isListeningRef.current) recognitionRef.current?.abort()
    stopMediaRecorder({ discard: true })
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
    stopMediaRecorder({ discard: true })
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

  const handleReportIssueFromLive = (officeId = null, officerId = null) => {
    setTrustInitialOfficeId(officeId)
    setTrustInitialOfficerId(officerId)
    setTrustInitialTab('report')
    navigateTo(VIEWS.TRUST, {
      meta: {
        trustOfficeId: officeId,
        trustOfficerId: officerId,
        trustTab: 'report',
      },
    })
  }

  const handleLiveContextChange = useCallback((ctx) => {
    setOfficerContext(ctx)
    if (typeof window !== 'undefined' && activeViewRef.current === VIEWS.LIVE) {
      const nextState = {
        ...(window.history.state || {}),
        view: VIEWS.LIVE,
        idx: historyIndexRef.current,
        liveOfficeId: ctx?.office_id ?? null,
        liveOfficerId: ctx?.officer_id ?? null,
      }
      window.history.replaceState(nextState, '', `#${VIEWS.LIVE}`)
    }
  }, [])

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
            attendanceRecords={attendanceRecords}
            onOpenReport={() => handleReportIssueFromLive(null, null)}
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
            initialOfficeId={liveInitialOfficeId}
            selectedOfficerId={liveSelectedOfficerId}
            onContextChange={handleLiveContextChange}
          />
        )}

        {activeView === VIEWS.TRUST && (
          <TrustSuitePage
            key={`${trustInitialOfficeId ?? 'any'}-${trustInitialOfficerId ?? 'any'}-${trustInitialTab ?? 'default'}`}
            user={user}
            initialOfficeId={trustInitialOfficeId}
            initialOfficerId={trustInitialOfficerId}
            initialTab={trustInitialTab}
            voiceDraft={voiceReportDraft}
            onVoiceDraftChange={(updated) => setVoiceReportDraft(updated)}
            onDraftSubmitted={(caseId) => {
              setVoiceReportDraft(null)
              setSubmittedCaseId(caseId)
              setVoiceState(VOICE_STATES.SUBMITTED)
            }}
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
        activeView={activeView}
        isListening={isListening}
        isSpeaking={isSpeaking}
        isLoading={isLoading}
        pendingAudioReady={pendingAudioReady}
        voiceStatus={voiceStatus}
        voiceState={voiceState}
        selectedLanguage={selectedLanguage}
        sarvamConfigured={sarvamConfigured}
        transcript={transcript}
        officerContext={officerContext}
        reportDraft={voiceReportDraft}
        draftSubmitting={draftSubmitting}
        submittedCaseId={submittedCaseId}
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
        onQuickReport={() => {
          stopPlayback()
          unlockAudioElement()
          startVoiceReportFromContext('')
        }}
        onReviewDraftInForm={() => {
          const alreadyOnTrust = activeViewRef.current === VIEWS.TRUST
          if (voiceReportDraft?.office_id) {
            setTrustInitialOfficeId(voiceReportDraft.office_id)
            setTrustInitialOfficerId(voiceReportDraft.officer_id)
            setTrustInitialTab('report')
            navigateTo(VIEWS.TRUST, {
              replace: alreadyOnTrust,
              meta: {
                trustOfficeId: voiceReportDraft.office_id,
                trustOfficerId: voiceReportDraft.officer_id,
                trustTab: 'report',
              },
            })
          } else {
            navigateTo(VIEWS.TRUST, {
              replace: alreadyOnTrust,
              meta: { trustTab: 'report' },
            })
          }
          closeVoiceAssistant()
        }}
        onConfirmDraft={() => {
          stopPlayback()
          unlockAudioElement()
          confirmAndSubmitVoiceReport()
        }}
        onCancelDraft={() => {
          setVoiceReportDraft(null)
          setVoiceState(VOICE_STATES.IDLE)
          setVoiceStatus('Report draft cancelled.')
        }}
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
