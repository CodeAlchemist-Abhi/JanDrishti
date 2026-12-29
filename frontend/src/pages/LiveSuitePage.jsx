import { useEffect, useState } from 'react'
import {
  Building2,
  ClipboardCheck,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Users,
} from 'lucide-react'
import { apiRequest } from '../lib/api'
import { ATTENDANCE_META } from '../lib/constants'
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
  { id: 'offices', label: 'Offices & Officers', icon: Building2 },
  { id: 'byv', label: 'Before You Visit', icon: ClipboardCheck },
  { id: 'queues', label: 'Smart Queues', icon: Clock },
  { id: 'alerts', label: 'Disruptions', icon: AlertTriangle },
]

export function LiveSuitePage({
  onBack,
  onHome,
  onChat,
  hasMessages,
  onReportIssue,
  initialOfficeId = null,
  selectedOfficerId = null,
  onContextChange,
}) {
  const [tab, setTab] = useState('offices')
  const [offices, setOffices] = useState([])
  const [services, setServices] = useState([])
  const [queues, setQueues] = useState([])
  const [disruptions, setDisruptions] = useState([])
  const [selectedOffice, setSelectedOffice] = useState(null)
  const [focusedOfficerId, setFocusedOfficerId] = useState(selectedOfficerId)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Before You Visit
  const [byvOfficeId, setByvOfficeId] = useState('')
  const [byvServiceId, setByvServiceId] = useState('')
  const [byvResult, setByvResult] = useState(null)
  const [byvLoading, setByvLoading] = useState(false)

  const loadAll = () => {
    setLoading(true)
    setError('')
    Promise.all([
      apiRequest('/api/offices'),
      apiRequest('/api/services'),
      apiRequest('/api/queues'),
      apiRequest('/api/disruptions'),
    ])
      .then(([offR, svcR, qR, dR]) => {
        const offs = offR.offices || []
        const svcs = svcR.services || []
        setOffices(offs)
        setServices(svcs)
        setQueues(qR.queues || [])
        setDisruptions(dR.disruptions || [])
        if (offs.length && !byvOfficeId) setByvOfficeId(String(offs[0].id))
        if (svcs.length && !byvServiceId) setByvServiceId(String(svcs[0].id))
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
  }, [])

  const emitOfficerContext = (detail, officer) => {
    if (!onContextChange) return
    if (!detail) {
      onContextChange(null)
      return
    }
    const off = detail.office
    onContextChange({
      office_id: off.id,
      office_name: off.name,
      officer_id: officer ? officer.id : null,
      officer_name: officer ? officer.full_name : null,
      designation: officer ? officer.designation : null,
      attendance_status: officer ? officer.attendance_status : null,
      data_source: officer ? officer.data_source : off.data_source,
      last_updated: officer ? officer.last_updated : off.last_updated,
    })
  }

  const openOfficeDetail = async (id, preferredOfficerId = null) => {
    setLoading(true)
    setError('')
    try {
      const detail = await apiRequest(`/api/offices/${id}`)
      setSelectedOffice(detail)
      const offList = detail.officers || []
      const chosen =
        (preferredOfficerId && offList.find((o) => Number(o.id) === Number(preferredOfficerId))) ||
        offList[0] ||
        null
      setFocusedOfficerId(chosen ? chosen.id : null)
      emitOfficerContext(detail, chosen)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialOfficeId) {
      const timer = window.setTimeout(() => {
        openOfficeDetail(initialOfficeId, selectedOfficerId)
      }, 0)
      return () => window.clearTimeout(timer)
    }
    return undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOfficeId, selectedOfficerId])

  const runBeforeYouVisit = async (e) => {
    e.preventDefault()
    if (!byvOfficeId || !byvServiceId) return
    setByvLoading(true)
    setError('')
    try {
      const res = await apiRequest(
        `/api/before-you-visit?office_id=${byvOfficeId}&service_id=${byvServiceId}`
      )
      setByvResult(res)
    } catch (err) {
      setError(err.message)
    } finally {
      setByvLoading(false)
    }
  }

  // Nested Office Detail sub-view with Back to Offices parent list
  if (selectedOffice) {
    const off = selectedOffice.office
    return (
      <div className="flex-1 py-6 pb-24">
        <SuiteBackBar
          title={off.name}
          subtitle={off.department_name}
          backLabel="Back to Offices"
          onBack={() => {
            setSelectedOffice(null)
            setFocusedOfficerId(null)
            emitOfficerContext(null, null)
          }}
          onHome={onHome}
          onChat={onChat}
          hasMessages={hasMessages}
          badge={<SimulatedBadge />}
        />

        <DisclaimerBanner>
          SIMULATED DEMO DATA — NOT CONNECTED TO GOVERNMENT BIOMETRIC SYSTEMS. Always confirm official office hours and officer availability locally.
        </DisclaimerBanner>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <GlassCard className="space-y-3 p-5">
            <div>
              <h3 className="text-sm font-semibold text-white">Office Details</h3>
              <p className="mt-1 text-xs text-slate-300">{off.address}</p>
              <p className="mt-1 text-xs text-slate-400">District: {off.district}</p>
              <p className="text-xs text-slate-400">Hours: {off.working_hours}</p>
              <p className="text-xs text-slate-500">Contact: {off.contact_info}</p>
              <p className="mt-1 text-[11px] text-amber-300">
                Coordinates: {off.coordinates_source === 'UNAVAILABLE' ? 'Unavailable (not pinned)' : `${off.latitude}, ${off.longitude} (${off.coordinates_source})`}
              </p>
              <p className="text-[10px] text-slate-500">
                Office record updated: {off.last_updated} · Source: {off.data_source}
              </p>
            </div>

            {(selectedOffice.working_hours || []).length > 0 && (
              <div className="border-t border-white/[0.07] pt-3">
                <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400">
                  SCHEDULED OFFICE HOURS (SIMULATED)
                </p>
                <div className="grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-2">
                  {selectedOffice.working_hours.map((wh) => (
                    <div
                      key={wh.id}
                      className="flex justify-between rounded-lg bg-[#0B1427] px-2.5 py-1"
                    >
                      <span className="text-slate-300">{wh.day_of_week}</span>
                      <span className={wh.is_closed ? 'text-slate-500' : 'text-cyan-300'}>
                        {wh.is_closed ? 'Closed' : `${wh.open_time}–${wh.close_time}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => onReportIssue(off.id, null)}
              className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs text-cyan-200 hover:bg-cyan-400/20"
            >
              Report office unavailability (GeoProof)
            </button>
          </GlassCard>

          <GlassCard className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-white">
              Assigned Officers &amp; Attendance Records
            </h3>
            <div className="space-y-2.5">
              {(selectedOffice.officers || []).map((o) => {
                const meta = ATTENDANCE_META[o.attendance_status] || ATTENDANCE_META.unknown
                const isFocused = Number(focusedOfficerId) === Number(o.id)
                return (
                  <div
                    key={o.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setFocusedOfficerId(o.id)
                      emitOfficerContext(selectedOffice, o)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setFocusedOfficerId(o.id)
                        emitOfficerContext(selectedOffice, o)
                      }
                    }}
                    className={`cursor-pointer rounded-xl border p-3 transition ${
                      isFocused
                        ? 'border-cyan-400/50 bg-cyan-400/[0.06] shadow-[0_0_20px_rgba(34,211,238,0.08)]'
                        : 'border-white/10 bg-[#0B1427] hover:border-cyan-400/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          {o.full_name}
                          {isFocused && (
                            <span className="ml-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-medium text-cyan-300">
                              Voice context
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {o.designation} {o.counter_label ? `· ${o.counter_label}` : ''}
                        </p>
                      </div>
                      <StatusPill className={meta.cls}>{meta.label}</StatusPill>
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-400">{o.availability_note}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[10px] text-slate-500">
                      <span>
                        Source: {o.data_source} · {o.attendance_verified ? 'Verified' : 'Unverified record'} · Updated: {o.last_updated}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setFocusedOfficerId(o.id)
                          emitOfficerContext(selectedOffice, o)
                          onReportIssue(off.id, o.id)
                        }}
                        className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-400/20"
                      >
                        {o.attendance_status === 'present'
                          ? 'Marked Present — Report Unavailable'
                          : 'Report Issue'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </GlassCard>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 py-6 pb-24">
      <SuiteBackBar
        title="JanDrishti Live"
        subtitle="Office Intelligence, Availability & Before You Visit"
        onBack={onBack}
        onHome={onHome}
        onChat={onChat}
        hasMessages={hasMessages}
        badge={<SimulatedBadge />}
      />

      <DisclaimerBanner>
        SIMULATED DEMO DATA — NOT CONNECTED TO GOVERNMENT BIOMETRIC SYSTEMS. Attendance and queue indicators illustrate the interface only.
      </DisclaimerBanner>

      <div className="my-5 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                active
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

      {error && <ErrorBanner message={error} onRetry={loadAll} />}
      {loading && <LoadingState label="Loading office intelligence..." />}

      {!loading && tab === 'offices' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {offices.map((off) => (
            <GlassCard key={off.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{off.name}</h3>
                    <p className="text-[11px] text-cyan-300/80">{off.department_name}</p>
                  </div>
                  {off.active_disruptions > 0 && (
                    <StatusPill className="border-amber-400/30 bg-amber-400/10 text-amber-300">
                      {off.active_disruptions} Alert
                    </StatusPill>
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-400">{off.address}</p>
                <p className="mt-1 text-xs text-slate-500">Hours: {off.working_hours}</p>
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Users size={13} className="text-cyan-400" />
                  {off.officer_count} assigned officer(s) · Coords: {off.coordinates_source}
                </p>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => openOfficeDetail(off.id)}
                  className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-400/20"
                >
                  View Officers &amp; Hours
                </button>
                <button
                  type="button"
                  onClick={() => onReportIssue(off.id, null)}
                  className="rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/[0.05]"
                >
                  GeoProof Report
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {!loading && tab === 'byv' && (
        <div className="space-y-4">
          <GlassCard className="p-5">
            <form onSubmit={runBeforeYouVisit} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                value={byvOfficeId}
                onChange={(e) => setByvOfficeId(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
              >
                {offices.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <select
                value={byvServiceId}
                onChange={(e) => setByvServiceId(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={byvLoading}
                className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
              >
                {byvLoading ? 'Generating...' : 'Generate Readiness Report'}
              </button>
            </form>
          </GlassCard>

          {byvResult && (
            <GlassCard className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-white">
                    {byvResult.service.name} — {byvResult.office.name}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Confidence: {byvResult.confidence} · Hours: {byvResult.office.working_hours}
                  </p>
                </div>
                <SimulatedBadge />
              </div>

              <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] p-3.5 text-sm text-cyan-100">
                <strong>Recommendation:</strong> {byvResult.recommendation}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-300">
                    Required Documents (verify officially)
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {byvResult.service.required_documents.map((doc) => (
                      <li key={doc} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-400" />
                        {doc}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-300">
                    Queue &amp; Officer Snapshot (Simulated)
                  </p>
                  {byvResult.availability ? (
                    <p className="mb-2 text-xs text-slate-400">
                      Status: <strong className="text-slate-200">{byvResult.availability.status}</strong> · Queue: {byvResult.availability.queue_length ?? 'N/A'} · Est. Wait: {byvResult.availability.est_wait_minutes ?? 'N/A'} min
                    </p>
                  ) : (
                    <p className="mb-2 text-xs text-slate-500">Queue data unavailable.</p>
                  )}
                  <div className="space-y-1.5">
                    {byvResult.officers.map((o) => {
                      const meta = ATTENDANCE_META[o.attendance_status] || ATTENDANCE_META.unknown
                      return (
                        <div key={o.id} className="flex items-center justify-between text-xs">
                          <span className="text-slate-300">{o.full_name}</span>
                          <StatusPill className={meta.cls}>{meta.label}</StatusPill>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </GlassCard>
          )}
        </div>
      )}

      {!loading && tab === 'queues' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {queues.map((q) => (
            <GlassCard key={q.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">{q.service_name}</h3>
                  <p className="text-xs text-slate-400">{q.office_name}</p>
                </div>
                <StatusPill
                  className={
                    q.status === 'available'
                      ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                      : q.status === 'delayed'
                        ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                        : 'border-slate-500/30 bg-slate-500/10 text-slate-300'
                  }
                >
                  {q.status}
                </StatusPill>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-[#0B1427] p-2">
                  <p className="text-[10px] text-slate-500">TOKEN</p>
                  <p className="font-semibold text-cyan-300">{q.current_token || 'N/A'}</p>
                </div>
                <div className="rounded-lg bg-[#0B1427] p-2">
                  <p className="text-[10px] text-slate-500">QUEUE</p>
                  <p className="font-semibold text-white">{q.queue_length ?? 'N/A'}</p>
                </div>
                <div className="rounded-lg bg-[#0B1427] p-2">
                  <p className="text-[10px] text-slate-500">EST. WAIT</p>
                  <p className="font-semibold text-white">
                    {q.est_wait_minutes != null ? `${q.est_wait_minutes}m` : 'N/A'}
                  </p>
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {!loading && tab === 'alerts' && (
        <div className="space-y-3">
          {disruptions.map((d) => (
            <GlassCard key={d.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{d.title}</h3>
                <StatusPill
                  className={
                    d.status === 'active'
                      ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                      : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                  }
                >
                  {d.status}
                </StatusPill>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {d.office_name} {d.service_name ? `· ${d.service_name}` : ''} · {d.data_source}
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-300">{d.description}</p>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  )
}
