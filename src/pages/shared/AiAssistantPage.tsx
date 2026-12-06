import React, { useState } from 'react';
import { ArrowRight, Bot, CheckCircle2, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { queryMediNexusAi } from '@/services/aiAssistantService';
import { ChatMessage } from '@/types';
import { formatDateTime } from '@/utils/formatters';

export const AiAssistantPage: React.FC<{ mode: 'hospital' | 'admin' }> = ({ mode }) => {
  const { user } = useAuth();
  const {
    hospitals,
    medicines,
    batches,
    consumptionRecords,
    purchaseOrders,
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

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [submittedMsgIds, setSubmittedMsgIds] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      timestamp: new Date().toISOString(),
      content:
        mode === 'hospital'
          ? `Hello **${user?.full_name}**. I am your grounded Hospital AI Medicine Assistant. I read verified inventory, safety stock, and consumption records. I never invent quantities or approve transfers automatically.\n\nTry asking: *"Find network availability for Meropenem"* or *"Which medicines are at risk of stockout?"*`
          : `Hello **${user?.full_name}**. I am the Central Network AI Assistant. I analyze network-wide shortages, surplus, expiry risks, and unusual consumption using verified backend records.`,
      verified_data_used: ['verified_database_context'],
    },
  ]);

  const quickPrompts =
    mode === 'hospital'
      ? [
          'Which medicines are at risk of stockout?',
          'Search network availability for Meropenem 1 g',
          'Explain our expiry risks',
        ]
      : [
          'Analyze network-wide critical shortages and surplus',
          'Identify near-expiry redistribution opportunities',
          'Summarize unusual consumption anomalies',
        ];

  const handleSend = async (text?: string) => {
    const prompt = (text ?? input).trim();
    if (!prompt || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!text) setInput('');
    setLoading(true);

    const reply = await queryMediNexusAi(prompt, {
      mode,
      hospitalId: mode === 'hospital' ? hospitalId : null,
      hospitals,
      medicines,
      batches,
      consumptionRecords,
      purchaseOrders,
      predictions,
      expiryRisks,
    });
    setMessages((prev) => [...prev, reply]);
    setLoading(false);
  };

  const handleConfirmSuggestedTransfer = (msg: ChatMessage) => {
    if (!msg.suggested_transfer || mode !== 'hospital') return;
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
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8.5rem)] bg-white border border-slate-200 rounded-md shadow-card overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 bg-[#142C49] text-white flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-[#087F75] flex items-center justify-center">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold">
              {mode === 'hospital' ? 'Hospital AI Medicine Assistant' : 'Central Network AI Assistant'}
            </h2>
            <p className="text-[11px] text-slate-300 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-300" />
              Grounded on verified inventory • Human confirmation required for all transfers
            </p>
          </div>
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2">
        {quickPrompts.map((qp) => (
          <button
            key={qp}
            onClick={() => handleSend(qp)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-300 hover:border-[#087F75] text-xs font-medium text-[#142C49] transition-colors"
          >
            <Sparkles className="w-3 h-3 text-[#087F75]" />
            {qp}
          </button>
        ))}
      </div>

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
              <div className="whitespace-pre-wrap font-sans">{m.content}</div>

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
                  ) : (
                    <button
                      onClick={() => handleConfirmSuggestedTransfer(m)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
                    >
                      Confirm &amp; Submit Transfer Request
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <div className="mt-2 pt-1.5 border-t border-black/10 flex items-center justify-between text-[10px] opacity-70">
                <span>{formatDateTime(m.timestamp)}</span>
                {m.verified_data_used && (
                  <span className="font-mono">Sources: {m.verified_data_used.join(', ')}</span>
                )}
              </div>
            </div>
          </div>
        ))}
        {loading && (
          <div className="text-xs text-slate-500 italic">Querying verified network inventory...</div>
        )}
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
          placeholder="Ask about shortages, network availability, FEFO expiry, or transfer options..."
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
