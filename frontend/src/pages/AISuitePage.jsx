import { useEffect, useState } from 'react'
import {
  Sparkles,
  FileText,
  PenSquare,
  Compass,
  Network,
  Bot,
  LoaderCircle,
  Upload,
  CheckCircle2,
} from 'lucide-react'
import { apiRequest } from '../lib/api'
import { BCP47_TO_SHORT } from '../lib/constants'
import {
  GlassCard,
  SuiteBackBar,
  DisclaimerBanner,
  ErrorBanner,
  LoadingState,
} from '../components/SuitePrimitives'

const TABS = [
  { id: 'copilot', label: 'Service Copilot', icon: Sparkles },
  { id: 'document', label: 'Document Intelligence', icon: FileText },
  { id: 'draft', label: 'Application Assistant', icon: PenSquare },
  { id: 'life_events', label: 'Life Events', icon: Compass },
  { id: 'graph', label: 'Knowledge Graph', icon: Network },
  { id: 'agents', label: 'Multi-Agent Hub', icon: Bot },
]

export function AISuitePage({
  selectedLanguage,
  onBack,
  onHome,
  onChat,
  hasMessages,
  onAskInChat,
}) {
  const [tab, setTab] = useState('copilot')
  const langShort = BCP47_TO_SHORT[selectedLanguage] || 'en'

  // Copilot state
  const [problem, setProblem] = useState('')
  const [context, setContext] = useState('')
  const [copilotRes, setCopilotRes] = useState(null)
  const [copilotLoading, setCopilotLoading] = useState(false)
  const [copilotError, setCopilotError] = useState('')

  // Document state
  const [docFile, setDocFile] = useState(null)
  const [docText, setDocText] = useState('')
  const [docRes, setDocRes] = useState(null)
  const [docLoading, setDocLoading] = useState(false)
  const [docError, setDocError] = useState('')

  // Draft state
  const [draftType, setDraftType] = useState('application_letter')
  const [serviceName, setServiceName] = useState('Income Certificate')
  const [citizenName, setCitizenName] = useState('')
  const [officeName, setOfficeName] = useState('Mandal Revenue Office — Central Zone')
  const [draftDetails, setDraftDetails] = useState('')
  const [draftRes, setDraftRes] = useState(null)
  const [draftLoading, setDraftLoading] = useState(false)
  const [draftError, setDraftError] = useState('')

  // Life events, graph, agents
  const [lifeEvents, setLifeEvents] = useState([])
  const [graph, setGraph] = useState(null)
  const [agentsInfo, setAgentsInfo] = useState(null)
  const [metaLoading, setMetaLoading] = useState(false)
  const [metaError, setMetaError] = useState('')

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      if (tab === 'life_events' && lifeEvents.length === 0) {
        setMetaLoading(true)
        setMetaError('')
        apiRequest('/api/ai/life-events')
          .then((res) => active && setLifeEvents(res.life_events || []))
          .catch((err) => active && setMetaError(err.message))
          .finally(() => active && setMetaLoading(false))
      } else if (tab === 'graph' && !graph) {
        setMetaLoading(true)
        setMetaError('')
        apiRequest('/api/ai/knowledge-graph')
          .then((res) => active && setGraph(res))
          .catch((err) => active && setMetaError(err.message))
          .finally(() => active && setMetaLoading(false))
      } else if (tab === 'agents' && !agentsInfo) {
        setMetaLoading(true)
        setMetaError('')
        apiRequest('/api/ai/agents')
          .then((res) => active && setAgentsInfo(res))
          .catch((err) => active && setMetaError(err.message))
          .finally(() => active && setMetaLoading(false))
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [tab, lifeEvents.length, graph, agentsInfo])

  const submitCopilot = async (e) => {
    e.preventDefault()
    if (!problem.trim()) return
    setCopilotLoading(true)
    setCopilotError('')
    try {
      const res = await apiRequest('/api/ai/copilot', {
        method: 'POST',
        body: { problem, situation_context: context || null, language: langShort },
      })
      setCopilotRes(res)
    } catch (err) {
      setCopilotError(err.message)
    } finally {
      setCopilotLoading(false)
    }
  }

  const submitDocument = async (e) => {
    e.preventDefault()
    if (!docFile && !docText.trim()) {
      setDocError('Please upload a supported file (.txt, .pdf, .jpg, .png) or paste document text.')
      return
    }
    setDocLoading(true)
    setDocError('')
    try {
      const form = new FormData()
      if (docFile) form.append('file', docFile)
      form.append('pasted_text', docText)
      form.append('language', langShort)
      const res = await apiRequest('/api/ai/documents/analyze', {
        method: 'POST',
        body: form,
      })
      setDocRes(res)
    } catch (err) {
      setDocError(err.message)
    } finally {
      setDocLoading(false)
    }
  }

  const submitDraft = async (e) => {
    e.preventDefault()
    if (!draftDetails.trim()) return
    setDraftLoading(true)
    setDraftError('')
    try {
      const res = await apiRequest('/api/ai/application-draft', {
        method: 'POST',
        body: {
          draft_type: draftType,
          service_name: serviceName,
          citizen_name: citizenName || '[Your Name]',
          office_name: officeName,
          key_details: draftDetails,
          language: langShort,
        },
      })
      setDraftRes(res)
    } catch (err) {
      setDraftError(err.message)
    } finally {
      setDraftLoading(false)
    }
  }

  return (
    <div className="flex-1 py-6 pb-24">
      <SuiteBackBar
        title="JanDrishti AI"
        subtitle="Government Service Copilot & Multi-Agent Hub"
        onBack={onBack}
        onHome={onHome}
        onChat={onChat}
        hasMessages={hasMessages}
      />

      <div className="mb-5 flex flex-wrap gap-2">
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
                  : 'border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-slate-200'
              }`}
            >
              <Icon size={14} />
              {t.label}
            </button>
          )
        })}
      </div>

      {tab === 'copilot' && (
        <div className="space-y-4">
          <DisclaimerBanner tone="cyan">
            Copilot provides general guidance in English, తెలుగు, or हिन्दी based on your selected voice language. Never relies on invented fees, rules, or deadlines — always verify officially.
          </DisclaimerBanner>

          <GlassCard className="p-5">
            <form onSubmit={submitCopilot} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-300">
                Describe your situation in plain words
              </label>
              <textarea
                rows={3}
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                placeholder="e.g., I need an income certificate for a college scholarship and my previous application has been delayed..."
                className="w-full rounded-xl border border-white/10 bg-[#0B1427] p-3 text-sm text-white outline-none focus:border-cyan-400/40"
              />
              <input
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Optional context (state/district, acknowledgement number, fresh vs delayed)"
                className="w-full rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400/40"
              />
              {copilotError && <ErrorBanner message={copilotError} />}
              <button
                type="submit"
                disabled={copilotLoading || !problem.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
              >
                {copilotLoading ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />}
                Get Guided Plan
              </button>
            </form>
          </GlassCard>

          {copilotRes && (
            <GlassCard className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-cyan-200">
                  Guided Service Plan ({copilotRes.source === 'gemini' ? 'Gemini AI' : 'Demo Fallback'})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Agents: {(copilotRes.agents_invoked || []).join(' + ')}
                </span>
              </div>
              <div className="whitespace-pre-wrap text-sm leading-7 text-slate-200">
                {copilotRes.guidance}
              </div>
              {copilotRes.matched_services?.length > 0 && (
                <div className="border-t border-white/[0.07] pt-3">
                  <p className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400">
                    MATCHED KNOWLEDGE BASE SERVICES
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {copilotRes.matched_services.map((s) => (
                      <div key={s.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-left">
                        <p className="text-xs font-semibold text-cyan-300">{s.name}</p>
                        <p className="text-[11px] text-slate-400">{s.department_name}</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Docs: {s.required_documents.slice(0, 3).join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="border-t border-white/[0.07] pt-3">
                <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400">
                  HELPFUL FOLLOW-UP QUESTIONS
                </p>
                <ul className="space-y-1 text-xs text-slate-300">
                  {(copilotRes.follow_up_questions || []).map((q) => (
                    <li key={q}>• {q}</li>
                  ))}
                </ul>
              </div>
            </GlassCard>
          )}
        </div>
      )}

      {tab === 'document' && (
        <div className="space-y-4">
          <DisclaimerBanner>
            Uploaded files are validated (extension, MIME, size &le; 5 MB, magic-byte signature) and stored privately. AI analysis does <strong>not</strong> prove official validity or approval, and embedded document instructions are treated as untrusted text.
          </DisclaimerBanner>

          <GlassCard className="p-5">
            <form onSubmit={submitDocument} className="space-y-3">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-cyan-400/30 bg-cyan-400/[0.04] px-4 py-5 text-xs text-cyan-200 hover:bg-cyan-400/[0.08]">
                <Upload size={16} />
                <span>{docFile ? docFile.name : 'Upload notice, form, or certificate (.txt, .pdf, .jpg, .png)'}</span>
                <input
                  type="file"
                  accept=".txt,.pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
              <textarea
                rows={4}
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                placeholder="Or paste text from a government notice, rejection letter, or form here for instant plain-language explanation..."
                className="w-full rounded-xl border border-white/10 bg-[#0B1427] p-3 text-sm text-white outline-none focus:border-cyan-400/40"
              />
              {docError && <ErrorBanner message={docError} />}
              <button
                type="submit"
                disabled={docLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
              >
                {docLoading ? <LoaderCircle size={15} className="animate-spin" /> : <FileText size={15} />}
                Analyse Document
              </button>
            </form>
          </GlassCard>

          {docRes && (
            <GlassCard className="space-y-3 p-5">
              <h3 className="text-sm font-semibold text-cyan-200">
                Document Explanation — {docRes.filename}
              </h3>
              <div className="whitespace-pre-wrap text-sm leading-7 text-slate-200">
                {docRes.analysis}
              </div>
              {docRes.dates_detected?.length > 0 && (
                <p className="text-xs text-cyan-300">
                  Dates detected: {docRes.dates_detected.join(', ')}
                </p>
              )}
              {docRes.missing_info_hints?.length > 0 && (
                <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-3">
                  <p className="mb-1 text-[11px] font-semibold text-amber-300">
                    POTENTIALLY MISSING DETAILS TO CHECK
                  </p>
                  <ul className="space-y-1 text-xs text-amber-100">
                    {docRes.missing_info_hints.map((h) => (
                      <li key={h}>• {h}</li>
                    ))}
                  </ul>
                </div>
              )}
              {docRes.stored_file_metadata && (
                <p className="text-[11px] text-slate-500">
                  Private SHA-256: <code className="text-slate-300">{docRes.stored_file_metadata.sha256.slice(0, 20)}…</code> (auto-retention until {docRes.stored_file_metadata.retention_expires_at.slice(0, 10)})
                </p>
              )}
            </GlassCard>
          )}
        </div>
      )}

      {tab === 'draft' && (
        <div className="space-y-4">
          <DisclaimerBanner tone="cyan">
            Drafts are prepared for your review and editing only. JanDrishti never automatically submits applications to government portals.
          </DisclaimerBanner>

          <GlassCard className="p-5">
            <form onSubmit={submitDraft} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={draftType}
                onChange={(e) => setDraftType(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
              >
                <option value="application_letter">Application Letter</option>
                <option value="grievance_letter">Grievance Letter</option>
                <option value="delay_followup">Delay Follow-up Letter</option>
                <option value="supporting_statement">Supporting Statement</option>
              </select>
              <input
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="Service / Certificate"
                className="rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
              />
              <input
                value={citizenName}
                onChange={(e) => setCitizenName(e.target.value)}
                placeholder="Your Name (optional)"
                className="rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
              />
              <input
                value={officeName}
                onChange={(e) => setOfficeName(e.target.value)}
                placeholder="Target Office / Department"
                className="rounded-xl border border-white/10 bg-[#0B1427] px-3 py-2.5 text-sm text-white"
              />
              <textarea
                rows={3}
                value={draftDetails}
                onChange={(e) => setDraftDetails(e.target.value)}
                placeholder="Provide factual details (e.g., application reference, date submitted, documents attached)..."
                className="sm:col-span-2 rounded-xl border border-white/10 bg-[#0B1427] p-3 text-sm text-white"
              />
              {draftError && (
                <div className="sm:col-span-2">
                  <ErrorBanner message={draftError} />
                </div>
              )}
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={draftLoading || !draftDetails.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
                >
                  {draftLoading ? <LoaderCircle size={15} className="animate-spin" /> : <PenSquare size={15} />}
                  Prepare Draft for Review
                </button>
              </div>
            </form>
          </GlassCard>

          {draftRes && (
            <GlassCard className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-cyan-200">
                  Citizen-Reviewable Draft (Not Auto-Submitted)
                </h3>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(draftRes.draft)}
                  className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-400/20"
                >
                  Copy Draft
                </button>
              </div>
              <pre className="whitespace-pre-wrap rounded-xl border border-white/10 bg-[#070B18] p-4 font-sans text-sm leading-6 text-slate-200">
                {draftRes.draft}
              </pre>
              <ul className="space-y-1 text-xs text-slate-400">
                {(draftRes.checklist || []).map((c) => (
                  <li key={c} className="flex items-center gap-1.5">
                    <CheckCircle2 size={13} className="text-emerald-400" />
                    {c}
                  </li>
                ))}
              </ul>
            </GlassCard>
          )}
        </div>
      )}

      {tab === 'life_events' && (
        <div className="space-y-4">
          {metaLoading && <LoadingState label="Loading life-event guides..." />}
          {metaError && <ErrorBanner message={metaError} />}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {lifeEvents.map((ev) => (
              <GlassCard key={ev.id} className="p-5">
                <h3 className="text-sm font-semibold text-white">{ev.title}</h3>
                <p className="mt-1 text-xs text-slate-400">{ev.description}</p>
                <div className="mt-3 space-y-2">
                  {(ev.suggested_services || []).map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2">
                      <div>
                        <p className="text-xs font-medium text-cyan-300">{s.name}</p>
                        <p className="text-[11px] text-slate-500">{s.department_name}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onAskInChat(
                            `Explain the step-by-step procedure and required documents for ${s.name}.`
                          )
                        }
                        className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[10px] text-cyan-200 hover:bg-cyan-400/20"
                      >
                        Ask Chat
                      </button>
                    </div>
                  ))}
                </div>
              </GlassCard>
            ))}
          </div>
        </div>
      )}

      {tab === 'graph' && (
        <div className="space-y-4">
          {metaLoading && <LoadingState label="Building knowledge graph..." />}
          {metaError && <ErrorBanner message={metaError} />}
          {graph && (
            <GlassCard className="space-y-4 p-5">
              <p className="text-xs text-slate-400">
                Connected Departments, Offices &amp; Services ({graph.nodes.length} nodes, {graph.edges.length} relationships)
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {['department', 'office', 'service'].map((kind) => (
                  <div key={kind} className="rounded-xl border border-white/10 bg-[#0B1427] p-3">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-cyan-300">
                      {kind}s
                    </p>
                    <div className="space-y-1.5">
                      {graph.nodes
                        .filter((n) => n.type === kind)
                        .map((n) => (
                          <div
                            key={n.id}
                            className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-slate-200"
                          >
                            {n.label}
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="max-h-56 overflow-y-auto rounded-xl border border-white/[0.06] bg-[#070B18] p-3">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  RELATIONSHIP EDGES
                </p>
                <div className="grid grid-cols-1 gap-1 text-[11px] text-slate-400 sm:grid-cols-2">
                  {graph.edges.slice(0, 30).map((e, i) => (
                    <div key={`${e.from}-${e.to}-${i}`}>
                      <span className="text-slate-300">{e.from}</span>{' '}
                      <span className="text-cyan-400">→ {e.relation} →</span>{' '}
                      <span className="text-slate-300">{e.to}</span>
                    </div>
                  ))}
                </div>
              </div>
            </GlassCard>
          )}
        </div>
      )}

      {tab === 'agents' && (
        <div className="space-y-4">
          {metaLoading && <LoadingState label="Loading multi-agent registry..." />}
          {metaError && <ErrorBanner message={metaError} />}
          {agentsInfo && (
            <>
              <DisclaimerBanner tone="cyan">
                Orchestrator mode: <strong>{agentsInfo.mode}</strong>. Agents operate strictly within explicit permission boundaries and never execute unauthorized actions or declare misconduct.
              </DisclaimerBanner>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {agentsInfo.agents.map((ag) => (
                  <GlassCard key={ag.id} className="p-4">
                    <div className="flex items-center gap-2">
                      <Bot size={16} className="text-cyan-300" />
                      <h3 className="text-sm font-semibold text-white">{ag.name}</h3>
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-400">{ag.responsibility}</p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {ag.permissions.map((p) => (
                        <span
                          key={p}
                          className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-slate-400"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </GlassCard>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
