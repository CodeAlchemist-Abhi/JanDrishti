import { useEffect, useState } from 'react'
import {
  LayoutDashboard,
  ShieldCheck,
  AlertTriangle,
  History,
  Lock,
  CheckCircle2,
  Eye,
  X,
} from 'lucide-react'
import { apiRequest, getStoredToken } from '../lib/api'
import { API_BASE_URL, ATTENDANCE_META, CASE_STATUS_META } from '../lib/constants'
import {
  GlassCard,
  SuiteBackBar,
  SimulatedBadge,
  DisclaimerBanner,
  StatusPill,
  LoadingState,
  ErrorBanner,
} from '../components/SuitePrimitives'

export function CommandCentrePage({
  user,
  onBack,
  onHome,
  onChat,
  hasMessages,
  onOpenAuth,
}) {
  const [overview, setOverview] = useState(null)
  const [complaints, setComplaints] = useState([])
  const [offices, setOffices] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [selectedDetail, setSelectedDetail] = useState(null)
  const [decisionReason, setDecisionReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusMsg, setStatusMsg] = useState('')

  // New disruption form
  const [disOfficeId, setDisOfficeId] = useState('')
  const [disTitle, setDisTitle] = useState('')
  const [disDesc, setDisDesc] = useState('')

  const loadAll = () => {
    if (user?.role !== 'admin') {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    Promise.all([
      apiRequest('/api/command/overview'),
      apiRequest('/api/complaints'),
      apiRequest('/api/offices'),
      apiRequest('/api/command/audit-logs?limit=30'),
    ])
      .then(([ov, cmp, off, logs]) => {
        setOverview(ov)
        setComplaints(cmp.complaints || [])
        const olist = off.offices || []
        setOffices(olist)
        if (!disOfficeId && olist.length) setDisOfficeId(String(olist[0].id))
        setAuditLogs(logs.logs || [])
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

  if (user?.role !== 'admin') {
    return (
      <div className="flex-1 py-6 pb-24">
        <SuiteBackBar
          title="Command Centre"
          subtitle="Restricted Administrative Workspace"
          onBack={onBack}
          onHome={onHome}
          onChat={onChat}
          hasMessages={hasMessages}
        />
        <GlassCard className="mx-auto max-w-md p-8 text-center">
          <Lock size={30} className="mx-auto text-cyan-300" />
          <h3 className="mt-3 text-base font-semibold text-white">
            Administrator Access Required
          </h3>
          <p className="mt-2 text-xs text-slate-400">
            Backend RBAC strictly enforces admin permissions on all Command Centre endpoints.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2 text-xs font-semibold text-white"
          >
            Sign In as Demo Admin
          </button>
        </GlassCard>
      </div>
    )
  }

  const inspectCase = async (caseId) => {
    setError('')
    try {
      const detail = await apiRequest(`/api/complaints/${encodeURIComponent(caseId)}`)
      setSelectedDetail(detail)
      setDecisionReason(detail.complaint.resolution_explanation || '')
    } catch (err) {
      setError(err.message)
    }
  }

  const updateCase = async (caseId, status, outcome, customReason) => {
    const reason = (customReason || '').trim()
    if (!reason || reason.length < 6) {
      setError('Please enter a brief decision reason (6+ characters) for audit history.')
      return
    }
    setError('')
    try {
      await apiRequest(`/api/complaints/${caseId}/review`, {
        method: 'PATCH',
        body: {
          status,
          verification_outcome: outcome,
          resolution_explanation: reason,
          notes: reason,
        },
      })
      setStatusMsg(`Case ${caseId} updated to ${status} (${outcome}).`)
      setSelectedDetail(null)
      setDecisionReason('')
      loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  const downloadEvidence = async (caseId, file) => {
    try {
      const token = getStoredToken()
      const resp = await fetch(`${API_BASE_URL}/api/complaints/${caseId}/evidence/${file.id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!resp.ok) throw new Error(`Unable to fetch evidence (${resp.status})`)
      const blob = await resp.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = file.original_filename
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setError(err.message)
    }
  }

  const createAlert = async (e) => {
    e.preventDefault()
    if (!disTitle.trim() || !disDesc.trim()) return
    try {
      await apiRequest('/api/disruptions', {
        method: 'POST',
        body: {
          office_id: Number(disOfficeId),
          title: disTitle,
          description: disDesc,
          severity: 'warning',
        },
      })
      setDisTitle('')
      setDisDesc('')
      setStatusMsg('Service disruption alert published.')
      loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="flex-1 py-6 pb-24">
      <SuiteBackBar
        title="JanDrishti Command Centre"
        subtitle={`Signed in as ${user.full_name}`}
        onBack={onBack}
        onHome={onHome}
        onChat={onChat}
        hasMessages={hasMessages}
        badge={<SimulatedBadge label="DEMO ADMIN" />}
      />

      {statusMsg && (
        <div className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}
      {error && <ErrorBanner message={error} onRetry={loadAll} />}
      {loading && <LoadingState label="Loading Command Centre..." />}

      {!loading && overview && (
        <div className="space-y-5">
          <DisclaimerBanner>{overview.disclaimer}</DisclaimerBanner>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              ['Offices', overview.counts.offices],
              ['Total Cases', overview.counts.total_cases],
              ['Awaiting Verify', overview.counts.awaiting_verification],
              ['Verified Issues', overview.counts.verified_issues],
              ['Active Alerts', overview.counts.active_disruptions],
            ].map(([label, val]) => (
              <GlassCard key={label} className="p-4 text-center">
                <p className="text-[10px] tracking-wider text-slate-500 uppercase">{label}</p>
                <p className="mt-1 text-2xl font-bold text-cyan-300">{val}</p>
              </GlassCard>
            ))}
          </div>

          {selectedDetail && (
            <GlassCard className="space-y-4 border-cyan-400/35 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-cyan-300">
                    Reviewing {selectedDetail.complaint.case_id}
                  </p>
                  <h3 className="text-base font-semibold text-white">
                    {selectedDetail.complaint.title}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {selectedDetail.complaint.office_name} · Officer status at report time:{' '}
                    <strong className="text-cyan-300">
                      {(ATTENDANCE_META[selectedDetail.complaint.reported_officer_attendance_status] || ATTENDANCE_META.unknown).label}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white"
                  aria-label="Close review panel"
                >
                  <X size={16} />
                </button>
              </div>

              <p className="text-xs leading-6 text-slate-200">
                {selectedDetail.complaint.description}
              </p>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-[#0B1427] p-3 text-xs">
                  <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400">
                    OFFICER EXPLANATIONS
                  </p>
                  {selectedDetail.officer_responses.length === 0 ? (
                    <p className="text-slate-500">No officer explanation submitted yet.</p>
                  ) : (
                    selectedDetail.officer_responses.map((r) => (
                      <div key={r.id} className="mb-2 last:mb-0">
                        <p className="font-semibold text-cyan-200">
                          {r.reason_category.replaceAll('_', ' ')}
                        </p>
                        <p className="text-slate-300">{r.explanation}</p>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1427] p-3 text-xs">
                  <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400">
                    EVIDENCE &amp; INTEGRITY
                  </p>
                  <p className="text-slate-300">
                    Geofence: {selectedDetail.complaint.geofence_status} · Chain:{' '}
                    <span className={selectedDetail.chain_integrity.intact ? 'text-emerald-300' : 'text-rose-300'}>
                      {selectedDetail.chain_integrity.intact ? 'Intact' : 'Mismatch'} ({selectedDetail.chain_integrity.event_count} events)
                    </span>
                  </p>
                  {selectedDetail.complaint.integrity_flags?.length > 0 && (
                    <p className="mt-1 text-[11px] text-amber-300">
                      Flags: {selectedDetail.complaint.integrity_flags.join(', ')}
                    </p>
                  )}
                  {selectedDetail.evidence_metadata?.length > 0 ? (
                    <div className="mt-2 space-y-1">
                      {selectedDetail.evidence_metadata.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => downloadEvidence(selectedDetail.complaint.case_id, ev)}
                          className="block w-full rounded-lg border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-1 text-left text-[10px] text-cyan-200 hover:bg-cyan-400/20"
                        >
                          Download {ev.original_filename} ({ev.purpose})
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-slate-500">No private files attached.</p>
                  )}
                </div>
              </div>

              <div className="space-y-2 border-t border-white/[0.07] pt-3">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Administrator Decision Reason (required for audit trail)
                </label>
                <textarea
                  rows={2}
                  value={decisionReason}
                  onChange={(e) => setDecisionReason(e.target.value)}
                  placeholder="Record factual basis for verifying, accepting explanation, rejecting, or escalating..."
                  className="w-full rounded-xl border border-white/10 bg-[#0B1427] p-2.5 text-xs text-white"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateCase(
                        selectedDetail.complaint.case_id,
                        'Resolved',
                        'explained_authorized',
                        decisionReason
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-400/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-400/25"
                  >
                    <CheckCircle2 size={13} />
                    Accept Explanation (Excluded)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCase(
                        selectedDetail.complaint.case_id,
                        'Resolved',
                        'verified_issue',
                        decisionReason
                      )
                    }
                    className="rounded-lg border border-amber-400/30 bg-amber-400/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-400/25"
                  >
                    Verify Issue (Affects Score)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCase(
                        selectedDetail.complaint.case_id,
                        'Rejected with Explanation',
                        'dismissed',
                        decisionReason
                      )
                    }
                    className="rounded-lg border border-slate-500/40 bg-slate-500/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-500/25"
                  >
                    Reject with Reason (Excluded)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCase(
                        selectedDetail.complaint.case_id,
                        'Escalated',
                        selectedDetail.complaint.verification_outcome,
                        decisionReason
                      )
                    }
                    className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25"
                  >
                    Escalate
                  </button>
                </div>
              </div>
            </GlassCard>
          )}

          <GlassCard className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck size={16} className="text-cyan-300" />
              Fair Verification Queue
            </h3>
            <div className="space-y-2.5">
              {complaints.map((c) => (
                <div
                  key={c.case_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B1427] p-3 text-xs"
                >
                  <div>
                    <p className="font-mono text-[11px] text-cyan-300">{c.case_id}</p>
                    <p className="font-medium text-white">{c.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {c.office_name} · Officer status at report: {c.reported_officer_attendance_status} · Outcome: {c.verification_outcome}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill className={CASE_STATUS_META[c.status] || 'border-slate-500/30 text-slate-300'}>
                      {c.status}
                    </StatusPill>
                    <button
                      type="button"
                      onClick={() => inspectCase(c.case_id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-400/20"
                    >
                      <Eye size={13} />
                      Inspect &amp; Decide
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <GlassCard className="p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                <AlertTriangle size={16} className="text-amber-300" />
                Publish Service Disruption Alert
              </h3>
              <form onSubmit={createAlert} className="space-y-2.5">
                <select
                  value={disOfficeId}
                  onChange={(e) => setDisOfficeId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2 text-xs text-white"
                >
                  {offices.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
                <input
                  value={disTitle}
                  onChange={(e) => setDisTitle(e.target.value)}
                  placeholder="Alert title"
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2 text-xs text-white"
                />
                <textarea
                  rows={2}
                  value={disDesc}
                  onChange={(e) => setDisDesc(e.target.value)}
                  placeholder="Operational notice description..."
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#0B1427] p-2.5 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500/80 px-4 py-2 text-xs font-semibold text-[#070B18] hover:bg-amber-400"
                >
                  Publish Alert
                </button>
              </form>
            </GlassCard>

            <GlassCard className="p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                <LayoutDashboard size={16} className="text-cyan-300" />
                Open Workload Distribution
              </h3>
              <div className="space-y-2 text-xs">
                {overview.workload_distribution.map((w) => (
                  <div key={w.office_id} className="flex justify-between rounded-lg bg-[#0B1427] px-3 py-2">
                    <span className="text-slate-300">{w.office_name}</span>
                    <span className="font-semibold text-cyan-300">{w.open_cases} open</span>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>

          <GlassCard className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <History size={16} className="text-cyan-300" />
              Recent Audit Log
            </h3>
            <div className="max-h-56 space-y-1.5 overflow-y-auto text-[11px]">
              {auditLogs.map((log) => (
                <div key={log.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-[#0B1427] px-3 py-1.5">
                  <span>
                    <strong className="text-cyan-300">{log.action}</strong>{' '}
                    <span className="text-slate-400">({log.actor_role} → {log.resource_type}:{log.resource_id})</span>
                  </span>
                  <span className="text-slate-500">{log.created_at}</span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  )
}
