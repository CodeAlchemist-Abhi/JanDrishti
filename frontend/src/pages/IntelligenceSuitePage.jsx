import { useEffect, useState } from 'react'
import {
  BarChart3,
  TrendingUp,
  Radar,
  Cpu,
  Download,
  Printer,
  Clock,
} from 'lucide-react'
import { apiRequest } from '../lib/api'
import { API_BASE_URL, ATTENDANCE_META } from '../lib/constants'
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
  { id: 'scorecards', label: 'Trust Scorecards', icon: BarChart3 },
  { id: 'predictive', label: 'Predictive Intel', icon: TrendingUp },
  { id: 'radar', label: 'Civic Issue Radar', icon: Radar },
  { id: 'twin', label: 'Digital Twin', icon: Cpu },
  { id: 'delay', label: 'Delay Predictor', icon: Clock },
]

export function IntelligenceSuitePage({ onBack, onHome, onChat, hasMessages }) {
  const [tab, setTab] = useState('scorecards')
  const [scoreData, setScoreData] = useState(null)
  const [predData, setPredData] = useState(null)
  const [radarData, setRadarData] = useState(null)
  const [twinData, setTwinData] = useState(null)
  const [delayService, setDelayService] = useState('INCOME_CERT')
  const [delayData, setDelayData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAll = () => {
    setLoading(true)
    setError('')
    Promise.all([
      apiRequest('/api/intelligence/scorecards'),
      apiRequest('/api/intelligence/predictive'),
      apiRequest('/api/intelligence/radar'),
      apiRequest('/api/intelligence/digital-twin'),
    ])
      .then(([sc, pr, rd, tw]) => {
        setScoreData(sc)
        setPredData(pr)
        setRadarData(rd)
        setTwinData(tw)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadAll()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    let active = true
    apiRequest(`/api/intelligence/delay-prediction?service_code=${delayService}`)
      .then((res) => active && setDelayData(res))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [delayService])

  return (
    <div className="flex-1 py-6 pb-24">
      <SuiteBackBar
        title="JanDrishti Intelligence"
        subtitle="Transparent Scorecards, Predictive Warnings & Digital Twin"
        onBack={onBack}
        onHome={onHome}
        onChat={onChat}
        hasMessages={hasMessages}
        badge={<SimulatedBadge label="DEMO ANALYTICS" />}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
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

        <div className="jd-no-print flex gap-2">
          <a
            href={`${API_BASE_URL}/api/intelligence/reports/export.csv`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs text-cyan-200 hover:bg-cyan-400/20"
          >
            <Download size={13} />
            CSV Report
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/[0.05]"
          >
            <Printer size={13} />
            Print / PDF
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadAll} />}
      {loading && <LoadingState label="Computing verified governance analytics..." />}

      {!loading && tab === 'scorecards' && scoreData && (
        <div className="space-y-4">
          <DisclaimerBanner>
            <strong>Methodology:</strong> {scoreData.methodology} {scoreData.limitations}
          </DisclaimerBanner>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {scoreData.scorecards.map((s) => (
              <GlassCard key={s.office_id} className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{s.office_name}</h3>
                    <p className="text-[11px] text-slate-400">{s.department_name}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-500">RELIABILITY</p>
                    <p className="text-lg font-bold text-cyan-300">
                      {s.service_reliability_index != null
                        ? `${s.service_reliability_index}`
                        : 'N/A'}
                    </p>
                  </div>
                </div>

                {s.insufficient_data_for_ranking && (
                  <p className="text-[11px] text-amber-300">
                    Insufficient verified data for numeric scoring — shown without ranking.
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-[#0B1427] p-2">
                    <p className="text-[10px] text-slate-500">VERIFIED</p>
                    <p className="font-semibold text-rose-300">{s.verified_issues_count}</p>
                  </div>
                  <div className="rounded-lg bg-[#0B1427] p-2">
                    <p className="text-[10px] text-slate-500">EXCLUDED</p>
                    <p className="font-semibold text-emerald-300">
                      {s.unverified_allegations_excluded}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0B1427] p-2">
                    <p className="text-[10px] text-slate-500">PENDING</p>
                    <p className="font-semibold text-amber-300">{s.pending_cases_count}</p>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500">
                  Avg Ack: {s.avg_acknowledgement_hours != null ? `${s.avg_acknowledgement_hours}h` : 'N/A'} · Avg Resolution: {s.avg_resolution_hours != null ? `${s.avg_resolution_hours}h` : 'N/A'} · Rating: {s.avg_citizen_rating != null ? `${s.avg_citizen_rating}/5` : 'N/A'} · Dismissed: {s.dismissed_count ?? 0}
                </p>

                <p className="text-[10px] text-slate-500">
                  Period: {s.reporting_period} · Source: {s.data_source}
                </p>

                {s.attendance_breakdown_simulated && (
                  <p className="text-[10px] text-cyan-300/80">
                    Attendance (Simulated, {s.officers_total} officers):{' '}
                    {Object.entries(s.attendance_breakdown_simulated)
                      .map(([k, v]) => `${k.replaceAll('_', ' ')}=${v}`)
                      .join(', ')}
                  </p>
                )}
              </GlassCard>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'predictive' && predData && (
        <div className="space-y-4">
          <DisclaimerBanner>{predData.safeguard}</DisclaimerBanner>
          <div className="space-y-3">
            {predData.insights.map((ins) => (
              <GlassCard key={ins.office_id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">{ins.office_name}</h3>
                  <StatusPill
                    className={
                      ins.severity === 'high'
                        ? 'border-rose-400/30 bg-rose-400/10 text-rose-300'
                        : 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                    }
                  >
                    {ins.severity} advisory
                  </StatusPill>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Confidence: {ins.confidence}</p>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  {ins.supporting_facts.map((f) => (
                    <li key={f}>• {f}</li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-cyan-200">{ins.recommendation}</p>
              </GlassCard>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'radar' && radarData && (
        <div className="space-y-4">
          <DisclaimerBanner tone="cyan">{radarData.privacy_note}</DisclaimerBanner>
          <GlassCard className="p-5">
            <div className="space-y-3">
              {radarData.clusters.map((c) => {
                const max = Math.max(1, ...radarData.clusters.map((x) => x.total_reports))
                const pct = Math.round((c.total_reports / max) * 100)
                return (
                  <div key={c.office_id}>
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-white">
                        {c.office_name}{' '}
                        <span className="text-slate-500">({c.district})</span>
                      </span>
                      <span className="text-slate-400">
                        {c.total_reports} total ({c.verified_issues || 0} verified, {c.awaiting_verification || 0} awaiting)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </GlassCard>
        </div>
      )}

      {!loading && tab === 'twin' && twinData && (
        <div className="space-y-4">
          <DisclaimerBanner>{twinData.disclaimer}</DisclaimerBanner>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {twinData.offices.map((off) => (
              <GlassCard key={off.office_id} className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{off.office_name}</h3>
                    <p className="text-[11px] text-slate-400">{off.working_hours}</p>
                  </div>
                  <StatusPill
                    className={
                      off.load_state === 'high'
                        ? 'border-rose-400/30 bg-rose-400/10 text-rose-300'
                        : off.load_state === 'moderate'
                          ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                          : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                    }
                  >
                    {off.load_state} load
                  </StatusPill>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-[#0B1427] p-2">
                    <p className="text-[10px] text-slate-500">QUEUE</p>
                    <p className="font-semibold text-cyan-300">{off.total_queue_length}</p>
                  </div>
                  <div className="rounded-lg bg-[#0B1427] p-2">
                    <p className="text-[10px] text-slate-500">OPEN CASES</p>
                    <p className="font-semibold text-white">{off.pending_cases}</p>
                  </div>
                  <div className="rounded-lg bg-[#0B1427] p-2">
                    <p className="text-[10px] text-slate-500">ALERTS</p>
                    <p className="font-semibold text-amber-300">{off.active_disruptions}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {off.officers.map((o) => {
                    const meta = ATTENDANCE_META[o.attendance_status] || ATTENDANCE_META.unknown
                    return (
                      <div key={o.id} className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">
                          {o.counter_label ? `${o.counter_label}: ` : ''}
                          {o.full_name}
                        </span>
                        <StatusPill className={meta.cls}>{meta.label}</StatusPill>
                      </div>
                    )
                  })}
                </div>
              </GlassCard>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'delay' && (
        <div className="space-y-4">
          <GlassCard className="p-5">
            <label className="mb-2 block text-xs font-semibold text-slate-300">
              Select Service
            </label>
            <select
              value={delayService}
              onChange={(e) => setDelayService(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
            >
              <option value="INCOME_CERT">Income Certificate</option>
              <option value="CASTE_CERT">Caste Certificate</option>
              <option value="RESIDENCE_CERT">Residence Certificate</option>
              <option value="BIRTH_CERT">Birth Certificate</option>
              <option value="RATION_CARD">Ration Card</option>
              <option value="TRADE_LICENSE">Trade License</option>
            </select>
            {delayData && (
              <div className="mt-4 space-y-2 text-xs text-slate-300">
                <p>
                  Delay Risk:{' '}
                  <strong className="uppercase text-cyan-300">{delayData.risk_level}</strong>{' '}
                  (Confidence: {delayData.confidence})
                </p>
                <p>
                  Simulated Counter Wait:{' '}
                  <strong>
                    {delayData.simulated_wait_minutes != null
                      ? `${delayData.simulated_wait_minutes} min`
                      : 'Unavailable'}
                  </strong>
                </p>
                <p>{delayData.common_causes}</p>
                <p className="text-[11px] text-slate-500">{delayData.disclaimer}</p>
              </div>
            )}
          </GlassCard>
        </div>
      )}
    </div>
  )
}
