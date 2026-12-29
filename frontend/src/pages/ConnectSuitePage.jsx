import { useEffect, useState } from 'react'
import {
  MapPin,
  MessageSquareHeart,
  Bell,
  WifiOff,
  Accessibility,
  Shield,
  CheckCircle2,
} from 'lucide-react'
import { apiRequest } from '../lib/api'
import {
  saveOfflineBundle,
  loadOfflineBundle,
  clearOfflineBundle,
} from '../lib/offline'
import {
  GlassCard,
  SuiteBackBar,
  SimulatedBadge,
  DisclaimerBanner,
  StatusPill,
  LoadingState,
  ErrorBanner,
} from '../components/SuitePrimitives'

const TABS = [
  { id: 'map', label: 'Civic Map', icon: MapPin },
  { id: 'voice', label: 'Citizen Voice', icon: MessageSquareHeart },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'offline', label: 'Offline Lite', icon: WifiOff },
  { id: 'privacy', label: 'Accessibility & Privacy', icon: Accessibility },
]

export function ConnectSuitePage({
  user,
  onBack,
  onHome,
  onChat,
  hasMessages,
  highContrast,
  setHighContrast,
  largeText,
  setLargeText,
  onNotificationsUpdated,
}) {
  const [tab, setTab] = useState('map')
  const [mapData, setMapData] = useState(null)
  const [feedback, setFeedback] = useState([])
  const [surveys, setSurveys] = useState([])
  const [notifications, setNotifications] = useState([])
  const [channels, setChannels] = useState([])
  const [privacyData, setPrivacyData] = useState(null)
  const [offlineBundle, setOfflineBundle] = useState(() => loadOfflineBundle())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusMsg, setStatusMsg] = useState('')

  // Feedback form
  const [fbRating, setFbRating] = useState(5)
  const [fbComment, setFbComment] = useState('')

  const loadAll = () => {
    setLoading(true)
    setError('')
    Promise.all([
      apiRequest('/api/connect/map'),
      apiRequest('/api/connect/feedback'),
      apiRequest('/api/connect/surveys'),
      apiRequest('/api/connect/notifications'),
    ])
      .then(([m, f, s, n]) => {
        setMapData(m)
        setFeedback(f.feedback || [])
        setSurveys(s.surveys || [])
        setNotifications(n.notifications || [])
        setChannels(n.channels || [])
        onNotificationsUpdated?.(n.notifications || [])
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadAll()
    }, 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  useEffect(() => {
    if (tab === 'privacy' && user) {
      apiRequest('/api/connect/privacy/me')
        .then((res) => setPrivacyData(res))
        .catch(() => {})
    }
  }, [tab, user])

  const submitFeedback = async (e) => {
    e.preventDefault()
    if (fbComment.trim().length < 5) return
    try {
      await apiRequest('/api/connect/feedback', {
        method: 'POST',
        body: { rating: fbRating, comment: fbComment },
      })
      setFbComment('')
      setStatusMsg('Thank you — feedback recorded.')
      loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  const voteSurvey = async (surveyId, option) => {
    try {
      await apiRequest(`/api/connect/surveys/${surveyId}/respond`, {
        method: 'POST',
        body: { selected_option: option },
      })
      setStatusMsg('Survey response recorded.')
      loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  const markRead = async (id) => {
    try {
      await apiRequest(`/api/connect/notifications/${id}/read`, { method: 'POST' })
      loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  const cacheOffline = async () => {
    try {
      const bundle = await apiRequest('/api/connect/offline-bundle')
      if (saveOfflineBundle(bundle)) {
        setOfflineBundle(loadOfflineBundle())
        setStatusMsg('Public service guides cached for Offline Lite.')
      }
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="flex-1 py-6 pb-24">
      <SuiteBackBar
        title="JanDrishti Connect"
        subtitle="Civic Map, Citizen Voice, Notifications, Offline & Privacy"
        onBack={onBack}
        onHome={onHome}
        onChat={onChat}
        hasMessages={hasMessages}
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id)
                setStatusMsg('')
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                tab === t.id
                  ? 'border-cyan-400/40 bg-cyan-400/15 text-cyan-200'
                  : 'border-white/10 bg-white/[0.02] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon size={14} />
              {t.label}
            </button>
          )
        })}
      </div>

      {statusMsg && (
        <div className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}
      {error && <ErrorBanner message={error} onRetry={loadAll} />}
      {loading && <LoadingState label="Loading JanDrishti Connect..." />}

      {!loading && tab === 'map' && mapData && (
        <div className="space-y-4">
          <DisclaimerBanner>{mapData.disclaimer}</DisclaimerBanner>
          <GlassCard className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Civic Intelligence Coordinate View
              </h3>
              <SimulatedBadge label="SIMULATED PINS" />
            </div>

            {/* Clean interactive coordinate canvas matching dark navy/cyan theme */}
            <div className="relative h-64 overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#070B18]">
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(rgba(34,211,238,.25) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,.25) 1px, transparent 1px)',
                  backgroundSize: '36px 36px',
                }}
              />
              {mapData.pinned_offices.map((off, idx) => {
                const lats = mapData.pinned_offices.map((o) => o.latitude)
                const lngs = mapData.pinned_offices.map((o) => o.longitude)
                const minLat = Math.min(...lats) - 0.015
                const maxLat = Math.max(...lats) + 0.015
                const minLng = Math.min(...lngs) - 0.015
                const maxLng = Math.max(...lngs) + 0.015
                const xPct = ((off.longitude - minLng) / Math.max(0.001, maxLng - minLng)) * 100
                const yPct = 100 - ((off.latitude - minLat) / Math.max(0.001, maxLat - minLat)) * 100
                return (
                  <div
                    key={off.id}
                    className="group absolute -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${xPct}%`, top: `${yPct}%` }}
                  >
                    <div
                      className={`flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-bold shadow-lg ${
                        off.active_disruptions > 0
                          ? 'border-amber-300 bg-amber-500/30 text-amber-200'
                          : 'border-cyan-300 bg-cyan-500/30 text-cyan-200'
                      }`}
                    >
                      {idx + 1}
                    </div>
                    <div className="pointer-events-none absolute left-1/2 top-8 z-10 w-44 -translate-x-1/2 rounded-lg border border-white/15 bg-[#0B1427]/95 px-2 py-1 text-[10px] text-slate-200 opacity-0 transition group-hover:opacity-100">
                      {off.name}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {mapData.pinned_offices.map((off, idx) => (
                <div key={off.id} className="rounded-xl border border-white/10 bg-[#0B1427] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      {idx + 1}. {off.name}
                    </span>
                    <SimulatedBadge label="SIMULATED COORD" />
                  </div>
                  <p className="mt-1 text-slate-400">
                    {off.latitude}, {off.longitude} · Alerts: {off.active_disruptions} · Verified issues: {off.verified_issues} · Unverified: {off.unverified_reports}
                  </p>
                </div>
              ))}
            </div>

            {mapData.unpinned_offices.length > 0 && (
              <div className="mt-4 border-t border-white/[0.07] pt-3">
                <p className="mb-2 text-[11px] font-semibold text-slate-400">
                  UNPINNED OFFICES (LOCATION UNAVAILABLE — NOT FABRICATED)
                </p>
                {mapData.unpinned_offices.map((off) => (
                  <p key={off.id} className="text-xs text-slate-400">
                    • {off.name} — {off.address}
                  </p>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {!loading && tab === 'voice' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <GlassCard className="space-y-4 p-5">
            <h3 className="text-sm font-semibold text-white">Share Citizen Feedback</h3>
            <form onSubmit={submitFeedback} className="space-y-3">
              <select
                value={fbRating}
                onChange={(e) => setFbRating(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2 text-xs text-white"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} Stars</option>
                ))}
              </select>
              <textarea
                rows={3}
                value={fbComment}
                onChange={(e) => setFbComment(e.target.value)}
                placeholder="Share a service experience or suggestion (avoid personal ID numbers)..."
                className="w-full rounded-xl border border-white/10 bg-[#0B1427] p-3 text-xs text-white"
              />
              <button
                type="submit"
                className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
              >
                Submit Feedback
              </button>
            </form>

            <div className="space-y-2 border-t border-white/[0.07] pt-3">
              {feedback.slice(0, 6).map((f) => (
                <div key={f.id} className="rounded-lg bg-[#0B1427] p-3 text-xs">
                  <p className="font-medium text-cyan-300">{'★'.repeat(f.rating)}{'☆'.repeat(5 - f.rating)}</p>
                  <p className="mt-1 text-slate-300">{f.comment}</p>
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="space-y-4 p-5">
            <h3 className="text-sm font-semibold text-white">Citizen Priority Surveys</h3>
            {surveys.map((s) => (
              <div key={s.id} className="space-y-2">
                <p className="text-xs font-medium text-slate-200">{s.title}</p>
                <p className="text-[11px] text-slate-500">{s.description}</p>
                <div className="space-y-2">
                  {s.options.map((opt) => {
                    const count = s.tally[opt] || 0
                    const pct = s.total_responses ? Math.round((count / s.total_responses) * 100) : 0
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => voteSurvey(s.id, opt)}
                        className="w-full rounded-xl border border-white/10 bg-[#0B1427] p-2.5 text-left text-xs text-slate-200 transition hover:border-cyan-400/40"
                      >
                        <div className="flex justify-between">
                          <span>{opt}</span>
                          <span className="text-cyan-300">{count} ({pct}%)</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                          <div className="h-full bg-cyan-400" style={{ width: `${pct}%` }} />
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </GlassCard>
        </div>
      )}

      {!loading && tab === 'notifications' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {channels.map((ch) => (
              <StatusPill
                key={ch.channel}
                className={
                  ch.connected
                    ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                    : 'border-slate-500/30 bg-slate-500/10 text-slate-400'
                }
              >
                {ch.channel}: {ch.connected ? 'connected' : 'not connected'}
              </StatusPill>
            ))}
          </div>
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <GlassCard key={n.id} className="flex flex-wrap items-start justify-between gap-2 p-4">
                <div>
                  <p className="text-xs font-semibold text-white">{n.title}</p>
                  <p className="mt-1 text-xs text-slate-400">{n.message}</p>
                  <p className="mt-1 text-[10px] text-slate-500">{n.created_at}</p>
                </div>
                {!n.is_read && user && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="rounded-lg border border-cyan-400/30 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-400/10"
                  >
                    Mark read
                  </button>
                )}
              </GlassCard>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'offline' && (
        <div className="space-y-4">
          <DisclaimerBanner tone="cyan">
            Offline Lite caches general service guides and office directory only. Live attendance and queue statuses are intentionally excluded so stale data is never shown as live.
          </DisclaimerBanner>
          <GlassCard className="space-y-3 p-5">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={cacheOffline}
                className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Cache Service Guides for Offline Use
              </button>
              {offlineBundle && (
                <button
                  type="button"
                  onClick={() => {
                    clearOfflineBundle()
                    setOfflineBundle(null)
                  }}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300 hover:bg-white/[0.05]"
                >
                  Clear Local Cache
                </button>
              )}
            </div>
            {offlineBundle ? (
              <div className="space-y-2 pt-2 text-xs text-slate-300">
                <p className="text-emerald-300">
                  Cached locally at: {offlineBundle.saved_locally_at} ({offlineBundle.services?.length || 0} services)
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(offlineBundle.services || []).map((s) => (
                    <div key={s.id} className="rounded-xl bg-[#0B1427] p-3">
                      <p className="font-semibold text-white">{s.name}</p>
                      <p className="mt-1 text-[11px] text-slate-400">{s.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No offline bundle cached yet.</p>
            )}
          </GlassCard>
        </div>
      )}

      {!loading && tab === 'privacy' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <GlassCard className="space-y-3 p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Accessibility size={16} className="text-cyan-300" />
              Accessibility Controls
            </h3>
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1427] p-3 text-xs text-slate-200">
              <span>High-Contrast Mode</span>
              <input
                type="checkbox"
                checked={highContrast}
                onChange={(e) => setHighContrast(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1427] p-3 text-xs text-slate-200">
              <span>Larger Readable Text</span>
              <input
                type="checkbox"
                checked={largeText}
                onChange={(e) => setLargeText(e.target.checked)}
              />
            </label>
          </GlassCard>

          <GlassCard className="space-y-3 p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Shield size={16} className="text-cyan-300" />
              Citizen Privacy Centre
            </h3>
            {privacyData ? (
              <div className="space-y-2 text-xs text-slate-300">
                <p>
                  Stored cases: <strong>{privacyData.data_held.submitted_cases}</strong> · Private uploaded files: <strong>{privacyData.data_held.private_uploaded_files}</strong>
                </p>
                <p>Evidence retention window: <strong>{privacyData.retention_policy_days} days</strong></p>
                <ul className="space-y-1 text-slate-400">
                  {privacyData.principles.map((p) => (
                    <li key={p} className="flex items-start gap-1.5">
                      <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-400" />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Sign in to inspect your personal privacy summary and stored metadata counts.
              </p>
            )}
          </GlassCard>
        </div>
      )}
    </div>
  )
}
