/**
 * Pure intent & slot extraction helpers for context-aware JanDrishti voice reporting.
 * Supports English and Telugu without duplicating speech or reporting pipelines.
 */

export const VOICE_STATES = {
  IDLE: 'idle',
  LISTENING: 'listening',
  UNDERSTANDING: 'understanding',
  COLLECTING: 'collecting',
  PREPARING: 'preparing',
  AWAITING_CONFIRMATION: 'awaiting_confirmation',
  SUBMITTED: 'submitted',
  ERROR: 'error',
}

export const VOICE_STATE_LABELS = {
  [VOICE_STATES.IDLE]: 'Ready',
  [VOICE_STATES.LISTENING]: 'Listening',
  [VOICE_STATES.UNDERSTANDING]: 'Understanding',
  [VOICE_STATES.COLLECTING]: 'Collecting details',
  [VOICE_STATES.PREPARING]: 'Preparing report',
  [VOICE_STATES.AWAITING_CONFIRMATION]: 'Awaiting confirmation',
  [VOICE_STATES.SUBMITTED]: 'Submitted',
  [VOICE_STATES.ERROR]: 'Error',
}

const REPORT_TRIGGERS = [
  // English
  /\breport\s+(this\s+)?officer\b/i,
  /\breport\s+unavailab/i,
  /\breport\s+(absence|absent|issue)\b/i,
  /\b(want|need|like)\s+to\s+report\b/i,
  /\bfile\s+(a\s+)?(report|complaint)\b/i,
  /\bcomplain\s+about\b/i,
  /\b(officer|they|he|she)\s+is\s+(not\s+available|unavailable|absent|missing)\b/i,
  /\bmarked\s+present\b.{0,40}\b(not\s+available|unavailable|absent|missing)\b/i,
  /\bwaiting\s+for\s+\d+\s*(min|minute|minutes|hr|hour)/i,
  /\bexplain\s+what\s+happened\b/i,
  /\bcounter\s+is\s+(empty|unattended|closed)\b/i,
  // Telugu
  /ఫిర్యాదు/,
  /రిపోర్ట్/,
  /అందుబాటులో\s*లే(రు|దు)/,
  /కనిపించడం\s*లేదు/,
  /ఉన్నారని\s*చూపి/,
  /వేచి\s*ఉన్నా/,
  /\d+\s*నిమిష/,
  /ఏమి\s*జరిగిందో/,
]

const CONFIRM_TRIGGERS = [
  /\b(yes[, ]+)?confirm(\s+(and\s+)?submit|\s+the\s+report|\s+report)?\b/i,
  /\bsubmit\s+(the\s+)?report\b/i,
  /నిర్ధారించండి/,
  /సమర్పించండి/,
  /అవును\s*(సమర్పించు|నమోదు)/,
]

const CANCEL_TRIGGERS = [
  /\bcancel\s+(the\s+)?report\b/i,
  /\bdiscard\s+(the\s+)?(report|draft)\b/i,
  /\bstop\s+reporting\b/i,
  /రద్దు\s*చేయండి/,
  /ఆపండి/,
]

const MARKED_PRESENT_TRIGGERS = [
  /\bmarked\s+present\b/i,
  /\bshows?\s+present\b/i,
  /\bpresent\s+on\s+(the\s+)?(record|screen|portal|app)\b/i,
  /ఉన్నారని\s*చూపి/,
  /ప్రెజెంట్/,
]

export function detectReportIntent(text) {
  if (!text) return false
  return REPORT_TRIGGERS.some((re) => re.test(text))
}

export function detectConfirmIntent(text) {
  if (!text) return false
  return CONFIRM_TRIGGERS.some((re) => re.test(text))
}

export function detectCancelIntent(text) {
  if (!text) return false
  return CANCEL_TRIGGERS.some((re) => re.test(text))
}

export function extractWaitMinutes(text) {
  if (!text) return null
  const enMatch = text.match(/(\d+)\s*(?:min|mins|minute|minutes)/i)
  if (enMatch) return Number(enMatch[1])
  const teMatch = text.match(/(\d+)\s*నిమిష/)
  if (teMatch) return Number(teMatch[1])
  return null
}

export function detectMarkedPresentMention(text) {
  if (!text) return null
  return MARKED_PRESENT_TRIGGERS.some((re) => re.test(text)) ? true : null
}

export function findOfficerMention(text, attendanceRecords = []) {
  if (!text || !attendanceRecords.length) return null
  const lower = text.toLowerCase()
  return (
    attendanceRecords.find((o) => {
      const full = (o.full_name || '').toLowerCase()
      if (!full) return false
      if (lower.includes(full)) return true
      const last = full.split(/\s+/).pop()
      return last && last.length >= 4 && lower.includes(last)
    }) || null
  )
}

export function getNextMissingPrompt(draft, lang = 'en-IN') {
  const isTe = lang === 'te-IN'
  if (!draft.officer_id) {
    return isTe
      ? 'మీరు ఏ అధికారి గురించి ఫిర్యాదు చేయాలనుకుంటున్నారో చెప్పండి లేదా లైవ్ పేజీలో ఆ అధికారిని ఎంచుకోండి.'
      : 'Which officer would you like to report? Please say the officer name or open their profile in Live Offices.'
  }
  if (!draft.description || draft.description.trim().length < 10) {
    return isTe
      ? `${draft.officer_name} గురించి ఏమి జరిగిందో, ఎంతసేపు వేచి ఉన్నారో చెప్పండి.`
      : `Please describe what happened with ${draft.officer_name} and approximately how long you waited.`
  }
  if (draft.wait_minutes == null) {
    return isTe
      ? 'మీరు సుమారుగా ఎన్ని నిమిషాలు వేచి ఉన్నారు?'
      : 'Approximately how many minutes have you been waiting at the counter?'
  }
  return null
}

export function buildReportSummary(draft, lang = 'en-IN') {
  const isTe = lang === 'te-IN'
  const waitText =
    draft.wait_minutes != null ? `${draft.wait_minutes} min` : 'Not specified'
  if (isTe) {
    return (
      `దయచేసి వివరాలను నిర్ధారించండి: ${draft.office_name} వద్ద ${draft.officer_name} ` +
      `(ప్రస్తుత స్థితి: ${draft.attendance_status || 'unknown'}). ` +
      `వేచి ఉన్న సమయం: ${waitText}. వివరాలు: ${draft.description}. ` +
      `సమర్పించడానికి "Confirm report" బటన్ నొక్కండి లేదా నిర్ధారించండి అని చెప్పండి.`
    )
  }
  return (
    `Please confirm your report for ${draft.officer_name} at ${draft.office_name} ` +
    `(record status: ${draft.attendance_status || 'unknown'}). ` +
    `Waiting time: ${waitText}. Incident: ${draft.description}. ` +
    `Say "confirm report" or click Confirm & Submit after checking the form.`
  )
}

export function buildCleanTitle(draft) {
  if (draft.title && draft.title.trim().length >= 4) return draft.title.trim()
  if (draft.officer_name) {
    const statusNote =
      draft.attendance_status === 'present'
        ? 'marked present but apparently unavailable'
        : 'reported unavailable'
    return `${draft.officer_name} — ${statusNote}`
  }
  return 'Officer unavailability report'
}

export function isEligibleByWait(waitMinutes) {
  // Recommended waiting-time eligibility check (10-minute guidance).
  // Never fabricated: null means not yet provided.
  if (waitMinutes == null) return { checked: false, meetsGuidance: false }
  return { checked: true, meetsGuidance: waitMinutes >= 10 }
}
