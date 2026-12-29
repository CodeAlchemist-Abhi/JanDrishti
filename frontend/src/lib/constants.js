export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/$/, '')

export const API_URL = `${API_BASE_URL}/api/chat`
export const TTS_URL = `${API_BASE_URL}/api/tts`
export const STT_URL = `${API_BASE_URL}/api/stt`
export const HEALTH_URL = `${API_BASE_URL}/health`

export const LANGUAGES = {
  'en-IN': 'English',
  'te-IN': 'తెలుగు',
  'hi-IN': 'हिन्दी',
}

export const BCP47_TO_SHORT = {
  'en-IN': 'en',
  'te-IN': 'te',
  'hi-IN': 'hi',
}

export const BACKEND_LANGUAGE_TO_BCP47 = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
}

export const VIEWS = {
  HOME: 'home',
  CHAT: 'chat',
  AI: 'ai',
  LIVE: 'live',
  TRUST: 'trust',
  INTELLIGENCE: 'intelligence',
  CONNECT: 'connect',
  COMMAND: 'command',
}

export const VALID_VIEWS = new Set(Object.values(VIEWS))

export const VIEW_LABELS = {
  [VIEWS.HOME]: 'Home',
  [VIEWS.CHAT]: 'Chat',
  [VIEWS.AI]: 'AI Copilot',
  [VIEWS.LIVE]: 'Live Offices',
  [VIEWS.TRUST]: 'Trust & GeoProof',
  [VIEWS.INTELLIGENCE]: 'Intelligence',
  [VIEWS.CONNECT]: 'Connect',
  [VIEWS.COMMAND]: 'Command Centre',
}

// 10ms valid 22050Hz 16-bit mono silent WAV used to unlock HTMLAudioElement
// inside a synchronous user click gesture before async chat + Piper fetches.
export const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRtwBAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YbgBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='

export const nowMs = () => performance.now()

export const ATTENDANCE_META = {
  present: {
    label: 'Present (Record)',
    cls: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  },
  field_duty: {
    label: 'Field Duty',
    cls: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300',
  },
  in_meeting: {
    label: 'In Meeting',
    cls: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  },
  authorized_leave: {
    label: 'Authorised Leave',
    cls: 'border-blue-400/30 bg-blue-400/10 text-blue-300',
  },
  temporarily_unavailable: {
    label: 'Temp. Unavailable',
    cls: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  },
  absent: {
    label: 'Absent (Record)',
    cls: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  },
  unknown: {
    label: 'Unknown',
    cls: 'border-slate-500/30 bg-slate-500/10 text-slate-300',
  },
}

export const CASE_STATUS_META = {
  Submitted: 'border-blue-400/30 bg-blue-400/10 text-blue-300',
  Acknowledged: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300',
  'Under Review': 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Assigned: 'border-indigo-400/30 bg-indigo-400/10 text-indigo-300',
  'Officer Response Received': 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200',
  'Verification in Progress': 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  Resolved: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Escalated: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  'Rejected with Explanation': 'border-slate-500/30 bg-slate-500/10 text-slate-300',
  Closed: 'border-slate-500/30 bg-slate-500/10 text-slate-300',
}

export const LIFECYCLE_STATUSES = [
  'Submitted',
  'Acknowledged',
  'Under Review',
  'Assigned',
  'Officer Response Received',
  'Verification in Progress',
  'Resolved',
  'Escalated',
  'Rejected with Explanation',
  'Closed',
]
