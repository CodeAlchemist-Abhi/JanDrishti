import {
  Bot,
  X,
  AudioLines,
  Sparkles,
  Mic,
  CircleStop,
  Volume2,
  LoaderCircle,
  Send,
  Trash2,
  ShieldAlert,
  CheckCircle2,
  FileEdit,
} from 'lucide-react'
import { RobotAvatar } from './RobotAvatar'
import { LANGUAGES, VIEW_LABELS } from '../lib/constants'
import { VOICE_STATES, VOICE_STATE_LABELS, isEligibleByWait } from '../lib/voiceIntent'

export function VoiceAssistant({
  voiceOpen,
  activeView,
  isListening,
  isSpeaking,
  isLoading,
  pendingAudioReady,
  voiceStatus,
  voiceState = VOICE_STATES.IDLE,
  selectedLanguage,
  sarvamConfigured = false,
  transcript,
  officerContext,
  reportDraft,
  draftSubmitting,
  submittedCaseId,
  openVoiceAssistant,
  closeVoiceAssistant,
  onLanguageChange,
  startListening,
  finishRecording,
  submitVoiceQuestion,
  clearRecording,
  stopPlayback,
  playPendingAudio,
  setVoiceStatus,
  onQuickReport,
  onReviewDraftInForm,
  onConfirmDraft,
  onCancelDraft,
}) {
  const stateLabel = VOICE_STATE_LABELS[voiceState] || 'Ready'
  const stateBadgeCls =
    voiceState === VOICE_STATES.LISTENING
      ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
      : voiceState === VOICE_STATES.ERROR
        ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
        : voiceState === VOICE_STATES.SUBMITTED
          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
          : voiceState === VOICE_STATES.AWAITING_CONFIRMATION
            ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
            : voiceState === VOICE_STATES.COLLECTING || voiceState === VOICE_STATES.PREPARING || voiceState === VOICE_STATES.UNDERSTANDING
              ? 'border-cyan-400/40 bg-cyan-400/15 text-cyan-200'
              : 'border-white/10 bg-white/[0.04] text-slate-300'

  const waitCheck = isEligibleByWait(reportDraft?.wait_minutes ?? null)

  return (
    <>
      {!voiceOpen && (
        <div className="jd-no-print fixed bottom-6 left-5 z-40 flex items-center gap-2.5 md:bottom-8 md:left-8">
          <button
            type="button"
            onClick={openVoiceAssistant}
            className="group relative flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full border border-cyan-300/40 bg-gradient-to-br from-[#123E62] via-[#102A4D] to-[#10172D] shadow-[0_0_30px_rgba(34,211,238,0.25)] transition-all duration-300 hover:scale-110 hover:shadow-[0_0_50px_rgba(34,211,238,0.45)]"
            title={
              officerContext?.officer_name
                ? `Voice assistant ready to help report ${officerContext.officer_name}`
                : 'Talk to JanDrishti'
            }
            aria-label="Open JanDrishti voice assistant"
          >
            <span className="absolute inset-0 rounded-full border border-cyan-300/40 opacity-50 transition group-hover:animate-ping" />
            <RobotAvatar small />
            <span className="absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-[#070B18] bg-emerald-400 shadow-[0_0_12px_#34D399]" />
          </button>

          {officerContext?.officer_name && (
            <button
              type="button"
              onClick={openVoiceAssistant}
              className="hidden max-w-[230px] rounded-2xl border border-cyan-400/30 bg-[#0B1427]/95 px-3 py-2 text-left text-[11px] leading-4 text-cyan-200 shadow-lg backdrop-blur-xl transition hover:border-cyan-300/50 sm:block"
            >
              Voice assistant ready to help report{' '}
              <strong className="text-white">{officerContext.officer_name}</strong>.
            </button>
          )}
        </div>
      )}

      {voiceOpen && (
        <div className="jd-no-print fixed bottom-5 left-4 z-50 flex max-h-[85vh] w-[calc(100vw-32px)] max-w-sm flex-col overflow-hidden rounded-3xl border border-cyan-400/30 bg-[#0B1427] shadow-[0_20px_90px_rgba(0,0,0,0.8)] md:bottom-8 md:left-8">
          <div className="relative shrink-0 overflow-hidden border-b border-white/[0.07] bg-gradient-to-r from-[#102847] to-[#10172D] px-5 py-4">
            <div className="absolute -right-10 -top-20 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl" />

            <div className="relative flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <RobotAvatar small active={isListening || isSpeaking} />
                <div>
                  <h3 className="font-semibold text-white">JanDrishti AI</h3>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className={`inline-block rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${stateBadgeCls}`}>
                      {stateLabel}
                    </span>
                  </div>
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

          <div className="overflow-y-auto p-5">
            {/* CONTEXT CHIP */}
            {officerContext?.officer_name ? (
              <div className="mb-3 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] px-3 py-2 text-[11px] text-cyan-100">
                <p className="font-semibold text-cyan-300">
                  Context: {officerContext.officer_name}
                </p>
                <p className="text-slate-300">
                  {officerContext.office_name} · Status: {officerContext.attendance_status || 'unknown'} ({officerContext.data_source || 'SIMULATED'})
                </p>
                {!reportDraft && (
                  <button
                    type="button"
                    onClick={onQuickReport}
                    className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-400/20"
                  >
                    <ShieldAlert size={12} />
                    Start voice-assisted report
                  </button>
                )}
              </div>
            ) : officerContext?.office_name ? (
              <div className="mb-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-300">
                Viewing office: <strong className="text-white">{officerContext.office_name}</strong>
              </div>
            ) : activeView ? (
              <div className="mb-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-1.5 text-[11px] text-slate-400">
                Page context: <strong className="text-slate-200">{VIEW_LABELS[activeView] || activeView}</strong>
              </div>
            ) : null}

            <div className="flex justify-center py-2">
              <div className="relative flex h-28 w-28 items-center justify-center">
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
                  className="absolute inset-4 rounded-full border border-dashed border-blue-400/30 animate-spin"
                  style={{ animationDuration: '15s' }}
                />
                <div
                  className={`relative flex h-20 w-20 items-center justify-center rounded-full border border-cyan-300/40 bg-gradient-to-br from-[#16466D] via-[#102A4C] to-[#11182E] shadow-[0_0_40px_rgba(34,211,238,0.18)] transition-all duration-500 ${
                    isListening || isSpeaking
                      ? 'scale-110 shadow-[0_0_60px_rgba(34,211,238,0.4)]'
                      : ''
                  }`}
                >
                  <Bot size={40} strokeWidth={1.5} className="text-cyan-300" />
                </div>
              </div>
            </div>

            <div className="mb-4 text-center">
              <div className="mb-1 flex items-center justify-center gap-2">
                {isListening ? (
                  <AudioLines size={16} className="animate-pulse text-rose-400" />
                ) : (
                  <Sparkles size={15} className="text-cyan-400" />
                )}
                <p className="text-xs font-medium text-cyan-200">{voiceStatus}</p>
              </div>
              <p className="text-[11px] text-slate-500">
                {isListening
                  ? 'I am listening to your voice'
                  : 'Ask a question or say "Report this officer".'}
              </p>
            </div>

            {/* VOICE REPORT DRAFT SUMMARY / CONFIRMATION */}
            {reportDraft && (
              <div className="mb-4 space-y-2 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-3 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-amber-200">
                    Voice Report Draft (Not submitted)
                  </span>
                  <button
                    type="button"
                    onClick={onCancelDraft}
                    className="text-[10px] text-slate-400 hover:text-rose-300"
                  >
                    Cancel
                  </button>
                </div>
                <p className="text-slate-200">
                  <strong>Officer:</strong> {reportDraft.officer_name || 'Not selected yet'}
                </p>
                <p className="text-slate-300">
                  <strong>Office:</strong> {reportDraft.office_name || 'Not selected yet'}
                </p>
                <p className="text-slate-300">
                  <strong>Status at report:</strong> {reportDraft.attendance_status || 'unknown'}
                </p>
                <p className="text-slate-300">
                  <strong>Wait time:</strong>{' '}
                  {reportDraft.wait_minutes != null
                    ? `${reportDraft.wait_minutes} min`
                    : 'Not provided'}
                  {waitCheck.checked && !waitCheck.meetsGuidance && (
                    <span className="ml-1 text-amber-300">(10-min guidance recommended)</span>
                  )}
                </p>
                <p className="text-slate-300">
                  <strong>Description:</strong> {reportDraft.description || 'Waiting for details...'}
                </p>
                <p className="text-[10px] text-slate-400">
                  Evidence/GPS optional — edit or attach in the Trust form. Explicit consent required before submission.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onReviewDraftInForm}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-[10px] font-medium text-slate-200 hover:bg-white/10"
                  >
                    <FileEdit size={12} />
                    Edit in Form
                  </button>
                  {voiceState === VOICE_STATES.AWAITING_CONFIRMATION && (
                    <button
                      type="button"
                      onClick={onConfirmDraft}
                      disabled={draftSubmitting}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {draftSubmitting ? (
                        <LoaderCircle size={12} className="animate-spin" />
                      ) : (
                        <CheckCircle2 size={12} />
                      )}
                      Confirm &amp; Submit
                    </button>
                  )}
                </div>
              </div>
            )}

            {submittedCaseId && (
              <div className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3 text-xs text-emerald-200">
                Report submitted! Case ID:{' '}
                <strong className="font-mono text-white">{submittedCaseId}</strong>
              </div>
            )}

            <label className="mb-1.5 block text-[11px] font-semibold tracking-wide text-slate-400">
              SELECT YOUR LANGUAGE
            </label>
            <select
              value={selectedLanguage}
              onChange={(e) => onLanguageChange(e.target.value)}
              disabled={isListening || isLoading}
              className="w-full rounded-xl border border-white/10 bg-[#111E33] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-cyan-400/40 disabled:opacity-60"
            >
              {Object.entries(LANGUAGES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>

            {transcript && (
              <div className="mt-3 rounded-xl border border-cyan-400/10 bg-cyan-400/[0.04] p-3">
                <p className="mb-1 text-[10px] font-semibold tracking-[0.15em] text-cyan-400">
                  {isListening ? 'LIVE TRANSCRIPTION' : 'CAPTURED SPEECH'}
                </p>
                <p className="text-xs leading-5 text-slate-300">{transcript}</p>
              </div>
            )}

            <div className="mt-4">
              {!isListening ? (
                <button
                  type="button"
                  onClick={startListening}
                  disabled={isLoading || draftSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-950/30 transition hover:brightness-110 disabled:opacity-50"
                >
                  <Mic size={18} />
                  Start speaking
                </button>
              ) : (
                <button
                  type="button"
                  onClick={finishRecording}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-rose-500"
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
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20"
                >
                  <CircleStop size={15} />
                  Stop speaking
                </button>
              )}

              {pendingAudioReady && !isSpeaking && !isListening && (
                <button
                  type="button"
                  onClick={playPendingAudio}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
                >
                  <Volume2 size={15} />
                  Play తెలుగు audio
                </button>
              )}
            </div>

            {!isListening && transcript.trim() && (
              <>
                <button
                  type="button"
                  onClick={submitVoiceQuestion}
                  disabled={isLoading || draftSubmitting}
                  className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  {isLoading ? (
                    <LoaderCircle size={17} className="animate-spin" />
                  ) : (
                    <Send size={17} />
                  )}
                  {isLoading
                    ? 'Processing...'
                    : reportDraft
                      ? 'Continue voice report'
                      : 'Send to JanDrishti'}
                </button>

                <button
                  type="button"
                  onClick={clearRecording}
                  disabled={isLoading}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-50"
                >
                  <Trash2 size={14} />
                  Clear and record again
                </button>
              </>
            )}

            <div className="mt-4 flex items-center justify-center gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-slate-500">
              <Volume2 size={14} className="text-cyan-400" />
              <span>
                {sarvamConfigured
                  ? 'Sarvam Telugu STT/TTS · Piper Fallback'
                  : 'Piper Telugu TTS · Context-Aware Voice'}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
