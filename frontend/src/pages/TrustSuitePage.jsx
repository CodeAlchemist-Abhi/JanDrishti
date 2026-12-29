import { useEffect, useState } from 'react'
import {
  ShieldAlert,
  MapPin,
  Camera,
  CheckCircle2,
  FileSearch,
  MessageSquarePlus,
  LoaderCircle,
} from 'lucide-react'
import { apiRequest, getStoredToken } from '../lib/api'
import { API_BASE_URL, ATTENDANCE_META, CASE_STATUS_META } from '../lib/constants'
import {
  GlassCard,
  SuiteBackBar,
  DisclaimerBanner,
  StatusPill,
  LoadingState,
  ErrorBanner,
} from '../components/SuitePrimitives'

export function TrustSuitePage({
  user,
  initialOfficeId = null,
  initialOfficerId = null,
  initialTab = null,
  voiceDraft = null,
  onVoiceDraftChange,
  onDraftSubmitted,
  onBack,
  onHome,
  onChat,
  hasMessages,
  onOpenAuth,
}) {
  const [tab, setTab] = useState(initialTab || (initialOfficeId || voiceDraft ? 'report' : 'track'))
  const [offices, setOffices] = useState([])
  const [officers, setOfficers] = useState([])
  const [complaints, setComplaints] = useState([])
  const [selectedCase, setSelectedCase] = useState(null)
  const [lookupId, setLookupId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // GeoProof form (pre-populated from voiceDraft when present; always editable)
  const [officeId, setOfficeId] = useState(
    voiceDraft?.office_id
      ? String(voiceDraft.office_id)
      : initialOfficeId
        ? String(initialOfficeId)
        : ''
  )
  const [officerId, setOfficerId] = useState(
    voiceDraft?.officer_id
      ? String(voiceDraft.officer_id)
      : initialOfficerId
        ? String(initialOfficerId)
        : ''
  )
  const [title, setTitle] = useState(voiceDraft?.title || '')
  const [description, setDescription] = useState(voiceDraft?.description || '')
  const [coords, setCoords] = useState(null)
  const [gpsStatus, setGpsStatus] = useState('')
  const [photoFile, setPhotoFile] = useState(null)
  const [consent, setConsent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitResult, setSubmitResult] = useState(null)

  // Officer response form
  const [reasonCategory, setReasonCategory] = useState('authorized_field_duty')
  const [explanation, setExplanation] = useState('')
  const [respEvidence, setRespEvidence] = useState(null)
  const [respBusy, setRespBusy] = useState(false)

  // Feedback form on resolved case
  const [fbRating, setFbRating] = useState(5)
  const [fbComment, setFbComment] = useState('')
  const [fbConfirmed, setFbConfirmed] = useState(true)
  const [fbMessage, setFbMessage] = useState('')

  // Keep editable form synced when voice assistant collects additional details
  useEffect(() => {
    if (!voiceDraft) return
    const timer = window.setTimeout(() => {
      if (voiceDraft.office_id) setOfficeId(String(voiceDraft.office_id))
      if (voiceDraft.officer_id) setOfficerId(String(voiceDraft.officer_id))
      if (voiceDraft.title) setTitle(voiceDraft.title)
      if (voiceDraft.description) setDescription(voiceDraft.description)
      setTab('report')
    }, 0)
    return () => window.clearTimeout(timer)
  }, [voiceDraft])

  const syncDraft = (patch) => {
    if (onVoiceDraftChange && voiceDraft) {
      onVoiceDraftChange({ ...voiceDraft, ...patch })
    }
  }

  const loadData = () => {
    setLoading(true)
    setError('')
    Promise.all([
      apiRequest('/api/offices'),
      apiRequest('/api/officers'),
      apiRequest('/api/complaints'),
    ])
      .then(([offR, officerR, cmpR]) => {
        const offs = offR.offices || []
        setOffices(offs)
        setOfficers(officerR.records || [])
        setComplaints(cmpR.complaints || [])
        if (!officeId && offs.length) setOfficeId(String(offs[0].id))
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadData()
    }, 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  const openCase = async (caseId) => {
    setLoading(true)
    setError('')
    setFbMessage('')
    try {
      const detail = await apiRequest(`/api/complaints/${encodeURIComponent(caseId)}`)
      setSelectedCase(detail)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const captureGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is unavailable in this browser.')
      return
    }
    setGpsStatus('Requesting location permission...')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          acc: pos.coords.accuracy,
        })
        setGpsStatus(
          `Captured (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}) ±${Math.round(pos.coords.accuracy)}m`
        )
      },
      (err) => {
        setGpsStatus(`Location unavailable: ${err.message}. You may still submit without GPS.`)
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const handleSubmitReport = async (e) => {
    e.preventDefault()
    if (!consent) {
      setError('Please confirm consent before submitting.')
      return
    }
    setSubmitting(true)
    setError('')
    setSubmitResult(null)
    try {
      const form = new FormData()
      form.append('office_id', officeId)
      if (officerId) form.append('officer_id', officerId)
      form.append('title', title)
      form.append('description', description)
      form.append('consent_given', 'true')
      if (coords) {
        form.append('latitude', String(coords.lat))
        form.append('longitude', String(coords.lng))
        form.append('gps_accuracy_m', String(coords.acc))
      }
      if (photoFile) form.append('photo', photoFile)
      const res = await apiRequest('/api/complaints', { method: 'POST', body: form })
      setSubmitResult(res)
      setTitle('')
      setDescription('')
      setPhotoFile(null)
      setConsent(false)
      if (onDraftSubmitted) onDraftSubmitted(res.complaint.case_id)
      loadData()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleOfficerResponse = async (e) => {
    e.preventDefault()
    if (!selectedCase || !explanation.trim()) return
    setRespBusy(true)
    setError('')
    try {
      const form = new FormData()
      form.append('reason_category', reasonCategory)
      form.append('explanation', explanation)
      if (respEvidence) form.append('evidence', respEvidence)
      await apiRequest(`/api/complaints/${selectedCase.complaint.case_id}/officer-response`, {
        method: 'POST',
        body: form,
      })
      setExplanation('')
      setRespEvidence(null)
      await openCase(selectedCase.complaint.case_id)
    } catch (err) {
      setError(err.message)
    } finally {
      setRespBusy(false)
    }
  }

  const handleCaseFeedback = async (e) => {
    e.preventDefault()
    if (!selectedCase) return
    try {
      await apiRequest(`/api/complaints/${selectedCase.complaint.case_id}/feedback`, {
        method: 'POST',
        body: { confirmed_resolved: fbConfirmed, rating: fbRating, comment: fbComment },
      })
      setFbMessage('Feedback recorded. Thank you!')
      setFbComment('')
      await openCase(selectedCase.complaint.case_id)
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

  const officeOfficers = officers.filter((o) => String(o.office_id) === String(officeId))

  if (selectedCase) {
    const c = selectedCase.complaint
    const chain = selectedCase.chain_integrity
    return (
      <div className="flex-1 py-6 pb-24">
        <SuiteBackBar
          title={`Case ${c.case_id}`}
          subtitle={c.office_name}
          backLabel="Back to Cases"
          onBack={() => setSelectedCase(null)}
          onHome={onHome}
          onChat={onChat}
          hasMessages={hasMessages}
          badge={
            <StatusPill className={CASE_STATUS_META[c.status] || 'border-slate-500/30 text-slate-300'}>
              {c.status}
            </StatusPill>
          }
        />

        {error && <ErrorBanner message={error} />}

        <div className="space-y-4">
          <DisclaimerBanner>
            Allegations remain <strong>unverified</strong> until independently reviewed. Unverified reports never lower officer trust scores. GPS and photos are integrity signals, not proof of absence.
          </DisclaimerBanner>

          <GlassCard className="space-y-2 p-5">
            <h3 className="text-base font-semibold text-white">{c.title}</h3>
            <p className="text-sm text-slate-300">{c.description}</p>
            <div className="flex flex-wrap gap-2 pt-2 text-[11px] text-slate-400">
              <span>Officer status at report time: <strong className="text-cyan-300">{(ATTENDANCE_META[c.reported_officer_attendance_status] || ATTENDANCE_META.unknown).label}</strong></span>
              <span>· Outcome: <strong className="text-slate-200">{c.verification_outcome}</strong></span>
              <span>· Geofence: <strong className="text-cyan-300">{c.geofence_status}</strong></span>
              <span>· Affects score: <strong>{c.is_verified_for_score ? 'Yes (verified)' : 'No (excluded)'}</strong></span>
            </div>
            {c.reported_officer_attendance_status === 'present' && (
              <p className="rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-3 py-1.5 text-[11px] text-amber-200">
                Citizen report alleges unavailability despite attendance record showing <strong>Present</strong> — distinct from a confirmed absence record.
              </p>
            )}
            {c.integrity_flags?.length > 0 && (
              <p className="text-[11px] text-amber-300">
                Integrity flags: {c.integrity_flags.join(', ')}
              </p>
            )}
            {c.resolution_explanation && (
              <p className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-3 text-xs text-emerald-200">
                Resolution explanation: {c.resolution_explanation}
              </p>
            )}
            {selectedCase.evidence_metadata?.length > 0 && (
              <div className="mt-3 border-t border-white/[0.07] pt-3">
                <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400">
                  PRIVATE EVIDENCE METADATA (AUTHORIZED ACCESS ONLY)
                </p>
                <div className="space-y-1.5">
                  {selectedCase.evidence_metadata.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0B1427] px-3 py-2 text-[11px]"
                    >
                      <span className="text-slate-300">
                        {ev.original_filename} ({ev.purpose}, {ev.size_bytes} B) · SHA-256: <code className="text-slate-400">{ev.sha256_hash.slice(0, 14)}…</code>
                      </span>
                      <button
                        type="button"
                        onClick={() => downloadEvidence(c.case_id, ev)}
                        className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[10px] text-cyan-200 hover:bg-cyan-400/20"
                      >
                        Download
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </GlassCard>

          <GlassCard className="p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">
                Tamper-Evident Case Timeline
              </h3>
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${chain.intact ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300' : 'border-rose-400/30 bg-rose-400/10 text-rose-300'}`}>
                <CheckCircle2 size={11} />
                {chain.intact ? `Chain intact (${chain.event_count} events)` : 'Chain mismatch detected'}
              </span>
            </div>
            <div className="space-y-2.5">
              {selectedCase.timeline.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-white/[0.07] bg-[#0B1427] p-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-1">
                    <span className="font-semibold text-cyan-300">{ev.action}</span>
                    <span className="text-[10px] text-slate-500">{ev.created_at}</span>
                  </div>
                  <p className="mt-1 text-slate-300">{ev.notes}</p>
                  <p className="mt-1 font-mono text-[10px] text-slate-600">
                    Role: {ev.actor_role} · Hash: {ev.event_hash.slice(0, 16)}…
                  </p>
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="p-5">
            <h3 className="mb-2 text-sm font-semibold text-white">Officer Right to Respond</h3>
            {selectedCase.officer_responses.length === 0 ? (
              <p className="text-xs text-slate-500">No officer explanation submitted yet.</p>
            ) : (
              <div className="space-y-2">
                {selectedCase.officer_responses.map((r) => (
                  <div key={r.id} className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.05] p-3 text-xs">
                    <p className="font-semibold text-cyan-200">{r.reason_category.replaceAll('_', ' ')}</p>
                    <p className="mt-1 text-slate-200">{r.explanation}</p>
                    <p className="mt-1 text-[10px] text-slate-500">{r.created_at}</p>
                  </div>
                ))}
              </div>
            )}

            {(user?.role === 'officer' || user?.role === 'admin') && (
              user.role === 'officer' && Number(user.office_id) !== Number(c.office_id) ? (
                <p className="mt-3 border-t border-white/[0.07] pt-3 text-xs text-amber-300">
                  This case belongs to a different office. Officers may only submit explanations for assigned office cases.
                </p>
              ) : (
                <form onSubmit={handleOfficerResponse} className="mt-4 space-y-2.5 border-t border-white/[0.07] pt-4">
                  <select
                    value={reasonCategory}
                    onChange={(e) => setReasonCategory(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2 text-xs text-white"
                  >
                    <option value="authorized_field_duty">Authorised Field Duty</option>
                    <option value="official_meeting">Official Meeting</option>
                    <option value="emergency">Emergency</option>
                    <option value="approved_leave">Approved Leave</option>
                    <option value="temporary_assignment">Temporary Assignment</option>
                    <option value="other_legitimate">Other Legitimate Reason</option>
                  </select>
                  <textarea
                    rows={2}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Submit factual explanation..."
                    className="w-full rounded-xl border border-white/10 bg-[#0B1427] p-2.5 text-xs text-white"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-slate-300 hover:bg-white/[0.06]">
                      <Camera size={13} />
                      {respEvidence ? respEvidence.name : 'Attach supporting evidence (optional)'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,application/pdf"
                        onChange={(e) => setRespEvidence(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={respBusy || !explanation.trim()}
                      className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
                    >
                      {respBusy ? 'Submitting...' : 'Submit Explanation'}
                    </button>
                  </div>
                </form>
              )
            )}
          </GlassCard>

          <GlassCard className="p-5">
            <h3 className="mb-2 text-sm font-semibold text-white">Citizen Feedback on Case</h3>
            <form onSubmit={handleCaseFeedback} className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={fbConfirmed}
                    onChange={(e) => setFbConfirmed(e.target.checked)}
                  />
                  Confirm issue addressed
                </label>
                <select
                  value={fbRating}
                  onChange={(e) => setFbRating(Number(e.target.value))}
                  className="rounded-lg border border-white/10 bg-[#0B1427] px-2 py-1 text-xs text-white"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} / 5</option>
                  ))}
                </select>
              </div>
              <input
                value={fbComment}
                onChange={(e) => setFbComment(e.target.value)}
                placeholder="Optional feedback comment"
                className="w-full rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-400/20"
              >
                Submit Feedback
              </button>
              {fbMessage && <p className="text-xs text-emerald-300">{fbMessage}</p>}
            </form>
          </GlassCard>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 py-6 pb-24">
      <SuiteBackBar
        title="JanDrishti Trust & GeoProof"
        subtitle="Fair Reporting, Evidence Metadata & Accountability Lifecycle"
        onBack={onBack}
        onHome={onHome}
        onChat={onChat}
        hasMessages={hasMessages}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('track')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              tab === 'track'
                ? 'border-cyan-400/40 bg-cyan-400/15 text-cyan-200'
                : 'border-white/10 bg-white/[0.02] text-slate-400'
            }`}
          >
            <FileSearch size={14} />
            Track Cases
          </button>
          <button
            type="button"
            onClick={() => setTab('report')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              tab === 'report'
                ? 'border-cyan-400/40 bg-cyan-400/15 text-cyan-200'
                : 'border-white/10 bg-white/[0.02] text-slate-400'
            }`}
          >
            <MessageSquarePlus size={14} />
            Submit GeoProof Report
          </button>
        </div>

        {!user && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="text-xs text-cyan-300 underline hover:text-cyan-200"
          >
            Sign in for officer/private evidence access
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {tab === 'track' && (
        <div className="space-y-4">
          <GlassCard className="flex flex-wrap gap-2 p-4">
            <input
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="Lookup by Case ID (e.g., JD-2026-1001)"
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => lookupId.trim() && openCase(lookupId.trim())}
              className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
            >
              Track
            </button>
          </GlassCard>

          {loading ? (
            <LoadingState label="Loading cases..." />
          ) : (
            <div className="space-y-3">
              {complaints.map((c) => (
                <GlassCard key={c.case_id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] text-cyan-300">{c.case_id}</p>
                      <h3 className="text-sm font-semibold text-white">{c.title}</h3>
                      <p className="text-xs text-slate-400">
                        {c.office_name} {c.officer_name ? `· ${c.officer_name}` : ''}
                      </p>
                    </div>
                    <StatusPill className={CASE_STATUS_META[c.status] || 'border-slate-500/30 text-slate-300'}>
                      {c.status}
                    </StatusPill>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      Outcome: {c.verification_outcome} · Geofence: {c.geofence_status} · {c.data_source}
                    </span>
                    <button
                      type="button"
                      onClick={() => openCase(c.case_id)}
                      className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200 hover:bg-cyan-400/20"
                    >
                      View Timeline
                    </button>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'report' && (
        <div className="space-y-4">
          <DisclaimerBanner>
            <strong>Privacy &amp; Fairness Notice:</strong> Reports are treated as allegations awaiting independent verification — never automatic misconduct findings. Avoid photographing bystanders or sensitive identity documents.
          </DisclaimerBanner>

          {voiceDraft && (
            <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/[0.06] px-4 py-2.5 text-xs text-cyan-200">
              Pre-filled by voice assistant for review — edit any field below, optionally attach GPS/photo, check consent, and submit when ready.
            </div>
          )}

          <GlassCard className="p-5">
            <form onSubmit={handleSubmitReport} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  value={officeId}
                  onChange={(e) => {
                    setOfficeId(e.target.value)
                    setOfficerId('')
                    const matchedOff = offices.find((o) => String(o.id) === e.target.value)
                    syncDraft({
                      office_id: matchedOff ? matchedOff.id : null,
                      office_name: matchedOff ? matchedOff.name : '',
                      officer_id: null,
                      officer_name: '',
                    })
                  }}
                  required
                  className="rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
                >
                  {offices.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
                <select
                  value={officerId}
                  onChange={(e) => {
                    setOfficerId(e.target.value)
                    const matched = officeOfficers.find((o) => String(o.officer_id) === e.target.value)
                    syncDraft({
                      officer_id: matched ? matched.officer_id : null,
                      officer_name: matched ? matched.full_name : '',
                      attendance_status: matched ? matched.attendance_status : 'unknown',
                    })
                  }}
                  className="rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
                >
                  <option value="">General counter / Select officer (optional)</option>
                  {officeOfficers.map((o) => {
                    const meta = ATTENDANCE_META[o.attendance_status] || ATTENDANCE_META.unknown
                    return (
                      <option key={o.officer_id} value={o.officer_id}>
                        {o.full_name} — {o.designation} [{meta.label}]
                      </option>
                    )
                  })}
                </select>
              </div>
              <input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  syncDraft({ title: e.target.value })
                }}
                placeholder="Brief factual summary"
                required
                minLength={4}
                className="w-full rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
              />
              <textarea
                rows={3}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value)
                  syncDraft({ description: e.target.value })
                }}
                placeholder="Describe what happened factually (time visited, counter number, posted signage)..."
                required
                minLength={10}
                className="w-full rounded-xl border border-white/10 bg-[#0B1427] p-3 text-sm text-white"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={captureGPS}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs text-cyan-200 hover:bg-cyan-400/20"
                >
                  <MapPin size={14} />
                  Capture GPS (optional)
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-300 hover:bg-white/[0.06]">
                  <Camera size={14} />
                  {photoFile ? photoFile.name : 'Attach photo (optional, private)'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    capture="environment"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
              {gpsStatus && <p className="text-[11px] text-cyan-300">{gpsStatus}</p>}

              <label className="flex items-start gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I consent to storing this report, server timestamp, and any optional GPS/photo evidence privately under a 90-day retention policy for fair verification.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting || !consent}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? <LoaderCircle size={15} className="animate-spin" /> : <ShieldAlert size={15} />}
                Submit Report
              </button>
            </form>
          </GlassCard>

          {submitResult && (
            <GlassCard className="space-y-2 border-emerald-400/30 p-5">
              <p className="text-sm font-semibold text-emerald-300">
                Report Submitted — Case ID: <span className="font-mono">{submitResult.complaint.case_id}</span>
              </p>
              <p className="text-xs text-slate-300">
                Geofence check: {submitResult.geoproof.geofence_status}
                {submitResult.geoproof.distance_from_office_m != null
                  ? ` (${submitResult.geoproof.distance_from_office_m}m from office)`
                  : ''}
              </p>
              {submitResult.evidence_sha256 && (
                <p className="font-mono text-[10px] text-slate-400">
                  Evidence SHA-256: {submitResult.evidence_sha256}
                </p>
              )}
              <button
                type="button"
                onClick={() => openCase(submitResult.complaint.case_id)}
                className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200 hover:bg-cyan-400/20"
              >
                Open Case Timeline
              </button>
            </GlassCard>
          )}
        </div>
      )}
    </div>
  )
}
