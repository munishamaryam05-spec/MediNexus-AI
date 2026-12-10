import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  RotateCcw,
  Send,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { DATA_MODE } from '@/integrations/supabase/client';
import { queryMediNexusAi } from '@/services/aiAssistantService';
import { AiConversationContext, AiServiceStatusMode, ChatMessage } from '@/types';
import { formatDateTime } from '@/utils/formatters';
import { canAccessHospitalRoute } from '@/utils/permissions';

function buildWelcomeMessage(mode: 'hospital' | 'admin', fullName?: string): ChatMessage {
  return {
    id: 'welcome-1',
    role: 'assistant',
    timestamp: new Date().toISOString(),
    status_mode: DATA_MODE === 'supabase' ? 'live_ai' : 'demo_ai',
    data_timestamp: new Date().toISOString(),
    content:
      mode === 'hospital'
        ? `Hello **${fullName ?? 'User'}**. I am your grounded **Hospital AI Medicine Assistant**. I answer natural-language questions and follow-ups using verified inventory, FEFO expiry, consumption, procurement, and transfer records.\n\nI never invent quantities or execute transfers/orders automatically.`
        : `Hello **${fullName ?? 'Administrator'}**. I am the **Central Network AI Assistant**. Ask naturally about network-wide shortages, donor hospital surplus, near-expiry redistribution, procurement risks, or daily network reports.`,
    verified_data_used: ['verified_database_context'],
  };
}

export const AiAssistantPage: React.FC<{ mode: 'hospital' | 'admin' }> = ({ mode }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    hospitals,
    medicines,
    batches,
    movements,
    consumptionRecords,
    suppliers,
    supplierMedicines,
    purchaseOrders,
    transfers,
    notifications,
    auditLogs,
    profiles,
    predictions,
    expiryRisks,
    createTransferRequest,
  } = useData();

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const actor = {
    id: user?.id ?? 'usr',
    name: user?.full_name ?? 'User',
    role: user?.role ?? 'pharmacist',
    hospitalId: user?.hospital_id ?? null,
  };

  const storageKey = `medinexus_ai_chat_${mode}_${user?.id ?? 'anon'}`;

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submittedMsgIds, setSubmittedMsgIds] = useState<Record<string, string>>({});
  const [conversationContext, setConversationContext] = useState<AiConversationContext>({});
  const [aiStatus, setAiStatus] = useState<AiServiceStatusMode>(
    DATA_MODE === 'supabase' ? 'live_ai' : 'demo_ai'
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [buildWelcomeMessage(mode, user?.full_name)];
  });

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-20)));
    } catch {
      // Ignore storage quota errors
    }
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, storageKey]);

  const quickPrompts =
    mode === 'hospital'
      ? [
          'Show medicines below safety stock',
          'Which medicines expire within 30 days?',
          'Which medicines are likely to run out this week?',
          'Which medicines need procurement?',
        ]
      : [
          'Generate a daily network shortage summary',
          'Which hospitals have medicines nearing expiry?',
          'Find hospitals with transferable surplus',
          'Which medicines need emergency procurement?',
        ];

  const handleClearChat = () => {
    setConversationContext({});
    setErrorMsg(null);
    setAiStatus(DATA_MODE === 'supabase' ? 'live_ai' : 'demo_ai');
    const fresh = [buildWelcomeMessage(mode, user?.full_name)];
    setMessages(fresh);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(fresh));
    } catch {
      // Ignore
    }
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSend = async (text?: string) => {
    const prompt = (text ?? input).trim();
    if (!prompt || loading) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!text) setInput('');
    setLoading(true);

    try {
      const reply = await queryMediNexusAi(prompt, {
        mode,
        userRole: user?.role,
        hospitalId: mode === 'hospital' ? hospitalId : null,
        hospitals,
        medicines,
        batches,
        movements,
        consumptionRecords,
        suppliers,
        supplierMedicines,
        purchaseOrders,
        transfers,
        notifications,
        auditLogs,
        profiles,
        predictions,
        expiryRisks,
        conversationHistory: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        conversationContext,
      });

      if (reply.status_mode) {
        setAiStatus(reply.status_mode);
      }
      if (reply.updated_context) {
        setConversationContext(reply.updated_context);
      }
      setMessages((prev) => [...prev, reply]);
    } catch (err) {
      setAiStatus('unavailable');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to query MediNexus AI.');
    } finally {
      setLoading(false);
    }
  };

  const canCreateTransfer =
    mode === 'hospital' && canAccessHospitalRoute(user?.role, '/hospital/requests');

  const handleConfirmSuggestedTransfer = (msg: ChatMessage) => {
    if (!msg.suggested_transfer || !canCreateTransfer) return;
    const st = msg.suggested_transfer;
    const res = createTransferRequest(
      {
        requestingHospitalId: hospitalId,
        sourceHospitalId: st.source_hospital_id,
        medicineId: st.medicine_id,
        quantity: st.recommended_qty,
        priority: 'emergency',
        reason: st.reason,
      },
      actor
    );
    if (res.ok && res.transfer) {
      setSubmittedMsgIds((prev) => ({ ...prev, [msg.id]: res.transfer!.request_code }));
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const renderInlineMarkdown = (text: string): React.ReactNode[] => {
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={idx} className="font-semibold text-[#142C49]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code key={idx} className="px-1 py-0.5 rounded bg-slate-200/70 font-mono text-[11px] text-[#142C49]">
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const renderFormattedMarkdown = (content: string) => {
    const lines = content.split(/\r?\n/);
    return (
      <div className="space-y-1.5 font-sans leading-relaxed">
        {lines.map((line, i) => {
          const trimmed = line.trim();
          if (!trimmed) return <div key={i} className="h-1" />;
          if (/^---+$/.test(trimmed)) return <hr key={i} className="border-slate-200 my-1.5" />;
          if (trimmed.startsWith('### ')) {
            return (
              <h4 key={i} className="text-xs font-bold text-[#142C49] pt-1">
                {renderInlineMarkdown(trimmed.slice(4))}
              </h4>
            );
          }
          if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
            const titleText = trimmed.replace(/^#{1,3}\s+/, '');
            return (
              <h3 key={i} className="text-[13px] font-bold text-[#142C49] pt-1">
                {renderInlineMarkdown(titleText)}
              </h3>
            );
          }
          if (/^[-*•]\s+/.test(trimmed)) {
            return (
              <div key={i} className="flex items-start gap-2 pl-1">
                <span className="text-[#087F75] font-bold">•</span>
                <span>{renderInlineMarkdown(trimmed.replace(/^[-*•]\s+/, ''))}</span>
              </div>
            );
          }
          if (/^\d+\.\s+/.test(trimmed)) {
            const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
            return (
              <div key={i} className="flex items-start gap-2 pl-1">
                <span className="font-semibold text-[#142C49]">{match?.[1]}</span>
                <span>{renderInlineMarkdown(match?.[2] ?? trimmed)}</span>
              </div>
            );
          }
          return <p key={i}>{renderInlineMarkdown(trimmed)}</p>;
        })}
      </div>
    );
  };

  const statusBadge =
    aiStatus === 'live_ai'
      ? { label: 'Live AI (Gemini)', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40' }
      : aiStatus === 'demo_ai'
      ? { label: 'Demo AI (Verified Deterministic)', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' }
      : { label: 'AI Unavailable', cls: 'bg-red-500/20 text-red-200 border-red-400/40' };

  return (
    <div className="flex flex-col min-h-[520px] h-[calc(100vh-9.5rem)] bg-white border border-slate-200 rounded-md shadow-card overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-5 py-3.5 bg-[#142C49] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-[#087F75] flex items-center justify-center">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold">
                {mode === 'hospital' ? 'Hospital AI Medicine Assistant' : 'Central Network AI Assistant'}
              </h2>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadge.cls}`}>
                {statusBadge.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3 h-3 text-emerald-300" />
              Role-scoped verified data • Conversational follow-ups • Human confirmation required
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClearChat}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          New Conversation
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2">
        {quickPrompts.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => handleSend(qp)}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-300 hover:border-[#087F75] text-xs font-medium text-[#142C49] transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-3 h-3 text-[#087F75]" />
            {qp}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="px-5 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4 scrollbar-thin">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-3xl rounded-md p-4 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#142C49] text-white'
                  : 'bg-[#F4F6F9] border border-slate-200 text-[#142C49]'
              }`}
            >
              {m.role === 'assistant' ? (
                renderFormattedMarkdown(m.content)
              ) : (
                <div className="whitespace-pre-wrap font-sans">{m.content}</div>
              )}

              {/* Structured Table */}
              {m.table && m.table.rows.length > 0 && (
                <div className="mt-3 overflow-x-auto rounded border border-slate-200 bg-white">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-100 text-[#142C49]">
                      <tr>
                        {m.table.columns.map((col) => (
                          <th key={col} className="px-2.5 py-1.5 font-semibold border-b border-slate-200">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {m.table.rows.map((row, idx) => (
                        <tr key={idx} className="border-b border-slate-100 last:border-b-0">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-2.5 py-1.5 text-slate-700">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Human-Confirmed Transfer Proposal */}
              {m.suggested_transfer && mode === 'hospital' && (
                <div className="mt-3 p-3.5 rounded bg-white border border-[#087F75]/40 space-y-2">
                  <div className="text-xs font-bold text-[#087F75] uppercase">
                    Verified Transfer Proposal (Requires Your Confirmation)
                  </div>
                  <div className="text-xs text-[#142C49]">
                    Source: <strong>{m.suggested_transfer.source_hospital_name}</strong> → Quantity:{' '}
                    <strong className="font-mono">{m.suggested_transfer.recommended_qty}</strong> (Max safe:{' '}
                    {m.suggested_transfer.max_safe_qty})
                  </div>
                  {submittedMsgIds[m.id] ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087F75]">
                      <CheckCircle2 className="w-4 h-4" />
                      Transfer Request {submittedMsgIds[m.id]} Created &amp; Sent to Source Hospital
                    </div>
                  ) : canCreateTransfer ? (
                    <button
                      type="button"
                      onClick={() => handleConfirmSuggestedTransfer(m)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
                    >
                      Confirm &amp; Submit Transfer Request
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <div className="text-[11px] text-slate-500">
                      Your role cannot submit transfer requests directly.
                    </div>
                  )}
                </div>
              )}

              {/* Human-Confirmed Procurement Action Link */}
              {m.suggested_procurement && mode === 'hospital' && canAccessHospitalRoute(user?.role, '/hospital/procurement') && (
                <div className="mt-3 p-3.5 rounded bg-white border border-slate-300 space-y-2">
                  <div className="text-xs font-bold text-[#142C49] uppercase flex items-center gap-1.5">
                    <ShoppingCart className="w-3.5 h-3.5 text-[#087F75]" />
                    Suggested Purchase Order Preparation
                  </div>
                  <div className="text-xs text-slate-700">
                    Medicine: <strong>{m.suggested_procurement.medicine_name}</strong> • Suggested Qty:{' '}
                    <strong className="font-mono">{m.suggested_procurement.suggested_qty}</strong>
                    {m.suggested_procurement.supplier_name ? ` • Supplier: ${m.suggested_procurement.supplier_name}` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/hospital/procurement')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#142C49] hover:bg-[#0f2238] text-white text-xs font-semibold"
                  >
                    Review &amp; Create PO in Procurement
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Navigation Links */}
              {m.navigation_links && m.navigation_links.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {m.navigation_links.map((nl) => (
                    <button
                      key={nl.to}
                      type="button"
                      onClick={() => navigate(nl.to)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-300 hover:border-[#087F75] text-[11px] font-medium text-[#142C49]"
                    >
                      <ExternalLink className="w-3 h-3 text-[#087F75]" />
                      {nl.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Follow-up Prompts */}
              {m.follow_up_prompts && m.follow_up_prompts.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {m.follow_up_prompts.map((fp) => (
                    <button
                      key={fp}
                      type="button"
                      onClick={() => handleSend(fp)}
                      disabled={loading}
                      className="px-2 py-0.5 rounded-full bg-[#EAF4F2] hover:bg-[#d7ece8] text-[11px] font-medium text-[#087F75] transition-colors"
                    >
                      ↳ {fp}
                    </button>
                  ))}
                </div>
              )}

              {/* Footer Metadata & Copy */}
              <div className="mt-2.5 pt-1.5 border-t border-black/10 flex flex-wrap items-center justify-between gap-2 text-[10px] opacity-75">
                <span>
                  {formatDateTime(m.data_timestamp ?? m.timestamp)}
                  {m.status_mode ? ` • ${m.status_mode === 'live_ai' ? 'Live AI' : m.status_mode === 'demo_ai' ? 'Demo AI' : 'Unavailable'}` : ''}
                </span>
                <div className="flex items-center gap-2">
                  {m.verified_data_used && m.verified_data_used.length > 0 && (
                    <span className="font-mono">Sources: {m.verified_data_used.join(', ')}</span>
                  )}
                  {m.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => handleCopy(m)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-black/5 text-[10px] font-medium"
                      title="Copy response"
                    >
                      {copiedId === m.id ? <Check className="w-3 h-3 text-[#087F75]" /> : <Copy className="w-3 h-3" />}
                      {copiedId === m.id ? 'Copied' : 'Copy'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
        {loading && (
          <div className="text-xs text-slate-500 italic">
            {DATA_MODE === 'supabase' ? 'Contacting Live AI with verified inventory...' : 'Querying verified inventory records...'}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask naturally about stock, expiry, consumption, forecasts, procurement, or follow up..."
          className="flex-1 px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:border-[#087F75]"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-sm font-semibold disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          Send
        </button>
      </form>
    </div>
  );
};
