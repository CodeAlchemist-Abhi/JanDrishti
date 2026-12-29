import {
  ShieldCheck,
  Home,
  MessageCircle,
  Sparkles,
  Building2,
  ShieldAlert,
  BarChart3,
  MapPin,
  LayoutDashboard,
  Bell,
  UserCircle2,
  LogOut,
} from 'lucide-react'
import { VIEWS } from '../lib/constants'

const NAV_ITEMS = [
  { id: VIEWS.HOME, label: 'Home', icon: Home },
  { id: VIEWS.LIVE, label: 'Live', icon: Building2 },
  { id: VIEWS.TRUST, label: 'Trust', icon: ShieldAlert },
  { id: VIEWS.INTELLIGENCE, label: 'Intel', icon: BarChart3 },
  { id: VIEWS.CONNECT, label: 'Connect', icon: MapPin },
  { id: VIEWS.CHAT, label: 'Chat', icon: MessageCircle },
  { id: VIEWS.AI, label: 'AI', icon: Sparkles },
]

export function Header({
  activeView,
  navigateTo,
  backendStatus,
  hasMessages,
  user,
  unreadCount,
  onOpenAuth,
  onLogout,
}) {
  const items =
    user?.role === 'admin'
      ? [...NAV_ITEMS, { id: VIEWS.COMMAND, label: 'Command', icon: LayoutDashboard }]
      : NAV_ITEMS

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#0B1120]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-3 px-4 md:px-8">
        <button
          type="button"
          onClick={() => navigateTo(VIEWS.HOME)}
          className="flex shrink-0 items-center gap-2.5 rounded-xl text-left transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50"
          aria-label="Go to JanDrishti Home"
          title="Go to Home"
        >
          <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-cyan-400/20 to-blue-600/20 shadow-lg shadow-cyan-500/10">
            <ShieldCheck size={22} className="text-cyan-300" />
            <div className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0B1120] bg-emerald-400" />
          </div>
          <div className="hidden sm:block">
            <h1 className="text-lg font-bold tracking-wide text-white">
              Jan<span className="text-cyan-400">Drishti</span>
            </h1>
            <p className="text-[9px] tracking-[0.2em] text-slate-500">
              INTELLIGENT GOVERNANCE
            </p>
          </div>
        </button>

        <nav
          aria-label="Primary navigation"
          className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/[0.08] bg-white/[0.03] p-1"
        >
          {items.map((item) => {
            const Icon = item.icon
            const active = activeView === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border border-cyan-400/30 bg-cyan-400/10 text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                    : 'border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                }`}
              >
                <Icon size={14} />
                <span className="hidden lg:inline">{item.label}</span>
                {item.id === VIEWS.CHAT && hasMessages && !active && (
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" aria-hidden="true" />
                )}
              </button>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1.5 xl:flex ${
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
              className={`text-[11px] ${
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

          <button
            type="button"
            onClick={() => navigateTo(VIEWS.CONNECT)}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-cyan-400/30 hover:text-cyan-200"
            aria-label="Notifications"
            title="Notifications"
          >
            <Bell size={16} />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-400 px-1 text-[9px] font-bold text-[#070B18]">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  navigateTo(user.role === 'admin' ? VIEWS.COMMAND : VIEWS.CONNECT)
                }
                className="hidden items-center gap-1.5 rounded-full border border-cyan-400/25 bg-cyan-400/[0.07] px-2.5 py-1.5 text-[11px] text-cyan-200 sm:flex"
                title={user.full_name}
              >
                <UserCircle2 size={14} />
                <span className="capitalize">{user.role}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-slate-400 transition hover:border-rose-400/30 hover:text-rose-300"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={15} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-400/20"
            >
              <UserCircle2 size={14} />
              <span className="hidden sm:inline">Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
