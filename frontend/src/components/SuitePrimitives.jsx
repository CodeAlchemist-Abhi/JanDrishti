import {
  ArrowLeft,
  Home,
  MessageCircle,
  LoaderCircle,
  AlertTriangle,
  Info,
} from 'lucide-react'

export function GlassCard({ children, className = '' }) {
  return (
    <div
      className={`jd-glass rounded-2xl border border-white/[0.08] bg-[#10192B]/80 backdrop-blur-xl shadow-[0_10px_40px_rgba(0,0,0,0.28)] ${className}`}
    >
      {children}
    </div>
  )
}

export function SimulatedBadge({ label = 'SIMULATED DEMO DATA' }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-amber-300">
      <AlertTriangle size={11} />
      {label}
    </span>
  )
}

export function StatusPill({ children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${className}`}
    >
      {children}
    </span>
  )
}

export function SuiteBackBar({
  title,
  subtitle,
  onBack,
  onHome,
  onChat,
  backLabel = 'Back',
  hasMessages = false,
  badge = null,
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-400/30 hover:bg-cyan-400/10 hover:text-cyan-200"
        >
          <ArrowLeft size={14} />
          {backLabel}
        </button>

        <button
          type="button"
          onClick={onHome}
          className="inline-flex items-center gap-1 rounded-xl border border-transparent px-2.5 py-1.5 text-xs text-slate-400 transition hover:bg-white/[0.04] hover:text-cyan-300"
        >
          <Home size={13} />
          Home
        </button>

        {onChat && (
          <button
            type="button"
            onClick={onChat}
            className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.06] px-2.5 py-1.5 text-xs text-cyan-200 transition hover:bg-cyan-400/15"
          >
            <MessageCircle size={13} />
            {hasMessages ? 'Return to Chat' : 'Chat'}
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 text-right">
        {badge}
        <div>
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
        </div>
      </div>
    </div>
  )
}

export function DisclaimerBanner({ children, tone = 'amber' }) {
  const styles =
    tone === 'cyan'
      ? 'border-cyan-400/20 bg-cyan-400/[0.05] text-cyan-200'
      : 'border-amber-400/25 bg-amber-400/[0.06] text-amber-200'
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-5 ${styles}`}>
      <Info size={15} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  )
}

export function LoadingState({ label = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-12 text-sm text-cyan-300">
      <LoaderCircle size={18} className="animate-spin" />
      <span>{label}</span>
    </div>
  )
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
      <span>{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-rose-400/30 bg-rose-500/20 px-3 py-1 font-medium text-rose-100 hover:bg-rose-500/30"
        >
          Retry
        </button>
      )}
    </div>
  )
}

export function EmptyState({ title, description, action = null }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-10 text-center">
      <p className="text-sm font-medium text-slate-200">{title}</p>
      {description && <p className="mt-1.5 text-xs text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
