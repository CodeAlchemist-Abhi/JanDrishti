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
} from 'lucide-react'
import { RobotAvatar } from './RobotAvatar'
import { LANGUAGES } from '../lib/constants'

export function VoiceAssistant({
  voiceOpen,
  isListening,
  isSpeaking,
  isLoading,
  pendingAudioReady,
  voiceStatus,
  selectedLanguage,
  transcript,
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
}) {
  return (
    <>
      {!voiceOpen && (
        <button
          type="button"
          onClick={openVoiceAssistant}
          className="jd-no-print group fixed bottom-6 left-5 z-40 flex h-[68px] w-[68px] items-center justify-center rounded-full border border-cyan-300/40 bg-gradient-to-br from-[#123E62] via-[#102A4D] to-[#10172D] shadow-[0_0_30px_rgba(34,211,238,0.25)] transition-all duration-300 hover:scale-110 hover:shadow-[0_0_50px_rgba(34,211,238,0.45)] md:bottom-8 md:left-8"
          title="Talk to JanDrishti"
          aria-label="Open JanDrishti voice assistant"
        >
          <span className="absolute inset-0 rounded-full border border-cyan-300/40 opacity-50 transition group-hover:animate-ping" />
          <RobotAvatar small />
          <span className="absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-[#070B18] bg-emerald-400 shadow-[0_0_12px_#34D399]" />
        </button>
      )}

      {voiceOpen && (
        <div className="jd-no-print fixed bottom-5 left-4 z-50 flex max-h-[85vh] w-[calc(100vw-32px)] max-w-sm flex-col overflow-hidden rounded-3xl border border-cyan-400/30 bg-[#0B1427] shadow-[0_20px_90px_rgba(0,0,0,0.8)] md:bottom-8 md:left-8">
          <div className="relative shrink-0 overflow-hidden border-b border-white/[0.07] bg-gradient-to-r from-[#102847] to-[#10172D] px-5 py-4">
            <div className="absolute -right-10 -top-20 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl" />

            <div className="relative flex items-center justify-between">
              <div className="flex items-center gap-3">
                <RobotAvatar small active={isListening || isSpeaking} />
                <div>
                  <h3 className="font-semibold text-white">JanDrishti AI</h3>
                  <p className="text-xs text-cyan-300/70">Your multilingual assistant</p>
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

            <div className="mb-5 text-center">
              <div className="mb-2 flex items-center justify-center gap-2">
                {isListening ? (
                  <AudioLines size={17} className="animate-pulse text-rose-400" />
                ) : (
                  <Sparkles size={16} className="text-cyan-400" />
                )}
                <p className="text-sm font-medium text-cyan-200">{voiceStatus}</p>
              </div>
              <p className="text-[11px] text-slate-500">
                {isListening
                  ? 'I am listening to your voice'
                  : 'Speak naturally. I am here to help.'}
              </p>
            </div>

            <label className="mb-2 block text-xs font-semibold tracking-wide text-slate-400">
              SELECT YOUR LANGUAGE
            </label>
            <select
              value={selectedLanguage}
              onChange={(e) => onLanguageChange(e.target.value)}
              disabled={isListening || isLoading}
              className="w-full rounded-xl border border-white/10 bg-[#111E33] px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400/40 disabled:opacity-60"
            >
              {Object.entries(LANGUAGES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>

            {transcript && (
              <div className="mt-4 rounded-xl border border-cyan-400/10 bg-cyan-400/[0.04] p-4">
                <p className="mb-2 text-[10px] font-semibold tracking-[0.15em] text-cyan-400">
                  {isListening ? 'LIVE TRANSCRIPTION' : 'YOUR QUESTION'}
                </p>
                <p className="text-sm leading-6 text-slate-300">{transcript}</p>
              </div>
            )}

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

            <div className="mt-5 flex items-center justify-center gap-2 border-t border-white/[0.06] pt-4 text-xs text-slate-500">
              <Volume2 size={15} className="text-cyan-400" />
              <span>Piper Telugu TTS · Multilingual Voice</span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
