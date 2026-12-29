import {
  ArrowLeft,
  Home,
  MessageCircle,
  Bot,
  LoaderCircle,
  Volume2,
  CircleStop,
  Send,
} from 'lucide-react'

export function ChatWorkspace({
  messages,
  message,
  setMessage,
  isLoading,
  canGoBack,
  goBack,
  goHome,
  sendMessage,
  speakingMessageId,
  stopPlayback,
  unlockAudioElement,
  speakResponse,
  selectedLanguage,
  bottomRef,
}) {
  return (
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
            onClick={goHome}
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
            onClick={goHome}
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
    </div>
  )
}
