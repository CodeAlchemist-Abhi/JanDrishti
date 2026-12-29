import {
  Sparkles,
  MessageCircle,
  Send,
  LoaderCircle,
  Building2,
  ShieldAlert,
  BarChart3,
  MapPin,
  LayoutDashboard,
  AlertTriangle,
  Users,
  FileSearch,
} from 'lucide-react'
import { RobotAvatar } from '../components/RobotAvatar'
import { SimulatedBadge } from '../components/SuitePrimitives'
import { VIEWS } from '../lib/constants'

export function HomePage({
  messages,
  message,
  setMessage,
  isLoading,
  sendMessage,
  navigateTo,
  user,
  activeDisruptions,
  attendanceRecords,
  onOpenReport,
}) {
  const presentCount = (attendanceRecords || []).filter(
    (r) => r.attendance_status === 'present'
  ).length
  const dutyOrMeetingCount = (attendanceRecords || []).filter((r) =>
    ['field_duty', 'in_meeting'].includes(r.attendance_status)
  ).length
  const leaveOrUnknownCount = (attendanceRecords || []).filter((r) =>
    ['authorized_leave', 'unknown', 'temporarily_unavailable', 'absent'].includes(
      r.attendance_status
    )
  ).length

  const suggestions = [
    {
      icon: '👤',
      title: 'Officer Availability',
      description: 'How presence & reporting work',
      prompt:
        'How can citizens check officer availability and report an unavailable officer?',
    },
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
  ]

  const suites = [
    {
      view: VIEWS.LIVE,
      icon: Building2,
      title: 'JanDrishti Live',
      desc: 'Primary: Office Directory, Officer Presence, Attendance Records & Before You Visit',
      primary: true,
    },
    {
      view: VIEWS.TRUST,
      icon: ShieldAlert,
      title: 'JanDrishti Trust',
      desc: 'Primary: Report Unavailable Officer (GeoProof), Right to Respond & Case Tracking',
      primary: true,
    },
    {
      view: VIEWS.INTELLIGENCE,
      icon: BarChart3,
      title: 'Intelligence',
      desc: 'Verified Trust Scorecards, Predictive Warnings, Digital Twin & Reports',
    },
    {
      view: VIEWS.CONNECT,
      icon: MapPin,
      title: 'Connect',
      desc: 'Civic Map, Citizen Voice, Notifications, Offline Lite & Privacy',
    },
    {
      view: VIEWS.AI,
      icon: Sparkles,
      title: 'AI Service Assistant',
      desc: 'Supporting: Multilingual Service Copilot, Document Guide & Drafts',
    },
    ...(user?.role === 'admin'
      ? [
          {
            view: VIEWS.COMMAND,
            icon: LayoutDashboard,
            title: 'Command Centre',
            desc: 'Admin verification queue, evidence review, disruptions & audit logs',
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-1 flex-col items-center justify-center pb-28 pt-8 text-center">
      {messages.length > 0 && (
        <div className="mb-5 flex w-full max-w-4xl items-center justify-between rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.05] px-4 py-3 text-left">
          <div className="flex items-center gap-2.5 text-xs text-slate-300">
            <MessageCircle size={15} className="text-cyan-300" />
            <span>
              Active AI conversation ({messages.length}{' '}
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

      {activeDisruptions?.length > 0 && (
        <button
          type="button"
          onClick={() => navigateTo(VIEWS.LIVE)}
          className="mb-5 flex w-full max-w-4xl items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-2.5 text-left text-xs text-amber-200 transition hover:bg-amber-400/10"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0" />
            <span>
              <strong>{activeDisruptions[0].title}</strong> — {activeDisruptions[0].office_name}
            </span>
          </span>
          <span className="shrink-0 text-[10px] font-semibold tracking-wider text-amber-300">
            VIEW LIVE →
          </span>
        </button>
      )}

      <div className="mb-5">
        <RobotAvatar />
      </div>

      <div className="mb-4 flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/[0.06] px-4 py-2">
        <Building2 size={13} className="text-cyan-300" />
        <span className="text-[10px] font-semibold tracking-[0.2em] text-cyan-300">
          OFFICER PRESENCE &amp; ACCOUNTABILITY PLATFORM
        </span>
      </div>

      <h2 className="max-w-3xl text-4xl font-bold tracking-tight text-white md:text-6xl">
        Accountable offices,
        <span className="block bg-gradient-to-r from-cyan-300 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
          before you visit.
        </span>
      </h2>

      <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-400 md:text-base">
        Check whether government officers are present at their designated offices, report apparent unavailability fairly with optional GeoProof, and track verified administrative resolution.
      </p>

      {/* PRIMARY MISSION CTAS */}
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => navigateTo(VIEWS.LIVE)}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-cyan-900/40 transition hover:scale-[1.02] hover:brightness-110"
        >
          <Users size={18} />
          Check Officer Availability
        </button>

        <button
          type="button"
          onClick={() => onOpenReport()}
          className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-400/10 px-5 py-3.5 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
        >
          <ShieldAlert size={18} />
          Report Unavailable Officer
        </button>

        <button
          type="button"
          onClick={() => navigateTo(VIEWS.TRUST)}
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-sm font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
        >
          <FileSearch size={17} />
          Track Case
        </button>
      </div>

      {/* COMPACT LIVE PRESENCE SNAPSHOT */}
      <div className="mt-7 w-full max-w-4xl rounded-2xl border border-white/[0.08] bg-[#10192B]/75 p-4 backdrop-blur-xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400">
            CURRENT OFFICER ATTENDANCE SNAPSHOT
          </p>
          <SimulatedBadge label="SIMULATED DEMO DATA — NOT BIOMETRIC" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => navigateTo(VIEWS.LIVE)}
            className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] px-4 py-3 text-left transition hover:border-emerald-400/40"
          >
            <p className="text-[11px] text-emerald-300">Present (Record)</p>
            <p className="mt-0.5 text-2xl font-bold text-white">{presentCount}</p>
            <p className="text-[10px] text-slate-500">Awaiting citizen confirmation</p>
          </button>
          <button
            type="button"
            onClick={() => navigateTo(VIEWS.LIVE)}
            className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.05] px-4 py-3 text-left transition hover:border-cyan-400/40"
          >
            <p className="text-[11px] text-cyan-300">Field Duty / In Meeting</p>
            <p className="mt-0.5 text-2xl font-bold text-white">{dutyOrMeetingCount}</p>
            <p className="text-[10px] text-slate-500">Authorised off-counter notes</p>
          </button>
          <button
            type="button"
            onClick={() => navigateTo(VIEWS.LIVE)}
            className="rounded-xl border border-slate-500/25 bg-white/[0.025] px-4 py-3 text-left transition hover:border-slate-400/40"
          >
            <p className="text-[11px] text-slate-300">Leave / Unavailable / Unknown</p>
            <p className="mt-0.5 text-2xl font-bold text-white">{leaveOrUnknownCount}</p>
            <p className="text-[10px] text-slate-500">Unknown ≠ confirmed absent</p>
          </button>
        </div>
      </div>

      {/* PLATFORM SUITES (MISSION-FIRST ORDER) */}
      <div className="mt-10 w-full max-w-4xl">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-semibold tracking-[0.18em] text-slate-500">
            ACCOUNTABILITY &amp; GOVERNANCE SUITES
          </p>
          <span className="text-[10px] text-slate-600">AGENTRON 2K26</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {suites.map((suite) => {
            const Icon = suite.icon
            return (
              <button
                key={suite.view}
                type="button"
                onClick={() => navigateTo(suite.view)}
                className={`group rounded-2xl border p-4 text-left backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-cyan-400/35 hover:bg-cyan-400/[0.05] ${
                  suite.primary
                    ? 'border-cyan-400/25 bg-[#10192B]/85 shadow-[0_0_25px_rgba(34,211,238,0.06)]'
                    : 'border-white/[0.08] bg-[#10192B]/70'
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/20 bg-cyan-400/10 text-cyan-300">
                      <Icon size={16} />
                    </div>
                    <h3 className="text-sm font-semibold text-white group-hover:text-cyan-300">
                      {suite.title}
                    </h3>
                  </div>
                  {suite.primary && (
                    <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-cyan-300">
                      Core
                    </span>
                  )}
                </div>
                <p className="text-xs leading-5 text-slate-400">{suite.desc}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* SUPPORTING AI SERVICE ASSISTANT */}
      <div className="mt-10 w-full max-w-4xl">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-semibold tracking-[0.18em] text-slate-500">
            SUPPORTING AI SERVICE ASSISTANT
          </p>
          <span className="text-[10px] text-slate-600">EN · తెలుగు · हिन्दी</span>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#10192B]/90 p-2 shadow-[0_15px_50px_rgba(0,0,0,0.3)] backdrop-blur-xl transition focus-within:border-cyan-400/30">
          <div className="flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-3 px-3">
              <MessageCircle size={18} className="shrink-0 text-cyan-400" />
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    sendMessage()
                  }
                }}
                placeholder="Need help with certificates, documents, or reporting steps?"
                disabled={isLoading}
                className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-slate-600 disabled:opacity-60"
              />
            </div>
            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={!message.trim() || isLoading}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-lg shadow-cyan-900/30 transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="Send message"
            >
              {isLoading ? (
                <LoaderCircle size={18} className="animate-spin" />
              ) : (
                <Send size={17} />
              )}
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {suggestions.map((item) => (
            <button
              type="button"
              key={item.title}
              onClick={() => sendMessage(item.prompt)}
              disabled={isLoading}
              className="group rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 text-left transition hover:border-cyan-400/30 hover:bg-cyan-400/[0.05] disabled:opacity-50"
            >
              <div className="flex items-center gap-2.5">
                <span className="text-base">{item.icon}</span>
                <div>
                  <h3 className="text-xs font-semibold text-slate-200 group-hover:text-cyan-300">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-slate-500">{item.description}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
