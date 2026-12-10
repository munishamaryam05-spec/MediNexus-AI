// Supabase Edge Function: ai-assistant
// Securely invokes Google Gemini API server-side using verified, role-scoped PostgreSQL inventory data.
// Deploy with: supabase secrets set GEMINI_API_KEY=your_key

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({
          error: 'Missing Authorization header',
          status_mode: 'unavailable',
        }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY');

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized', status_mode: 'unavailable' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Verify caller role & hospital assignment from profiles table (never trust client-supplied role)
    const { data: callerProfile } = await supabase
      .from('profiles')
      .select('id, full_name, role, hospital_id')
      .eq('id', userData.user.id)
      .maybeSingle();

    const callerRole = callerProfile?.role ?? 'pharmacist';
    const callerHospitalId = callerProfile?.hospital_id ?? null;

    const body = await req.json();
    const prompt = String(body?.prompt ?? '').trim();
    const requestedMode = body?.mode === 'admin' ? 'admin' : 'hospital';
    const conversationHistory: HistoryTurn[] = Array.isArray(body?.conversationHistory)
      ? body.conversationHistory.slice(-6)
      : [];
    const conversationContext = body?.conversationContext ?? {};

    if (!prompt) {
      return new Response(
        JSON.stringify({
          reply: 'Please enter a supply-chain or inventory question.',
          status_mode: 'unavailable',
          verified_data_used: [],
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Enforce Part A & Part C RBAC: only central_admin may access Central Network AI mode
    if (requestedMode === 'admin' && callerRole !== 'central_admin') {
      return new Response(
        JSON.stringify({
          reply:
            'Access denied: Central Network AI Assistant is restricted to Central Network Administrators. Hospital users may only query their own hospital inventory and authorized shared network availability.',
          status_mode: 'unavailable',
          verified_data_used: ['rbac_role_guard'],
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const effectiveHospitalId = requestedMode === 'hospital' ? callerHospitalId : null;

    // Fetch verified, RLS-scoped records
    const [
      hospitalsRes,
      medicinesRes,
      batchesRes,
      forecastsRes,
      transfersRes,
      poRes,
      suppliersRes,
    ] = await Promise.all([
      supabase.from('hospitals').select('id, name, city, status').limit(30),
      supabase
        .from('medicines')
        .select('id, sku, generic_name, brand_name, strength, dosage_form, category, unit, clinical_criticality')
        .limit(80),
      effectiveHospitalId
        ? supabase
            .from('medicine_batches')
            .select(
              'id, hospital_id, medicine_id, batch_number, expiry_date, quantity_on_hand, quantity_reserved, quantity_damaged, quantity_quarantined, recall_status, safety_stock, min_stock_level'
            )
            .eq('hospital_id', effectiveHospitalId)
            .limit(120)
        : supabase
            .from('medicine_batches')
            .select(
              'id, hospital_id, medicine_id, batch_number, expiry_date, quantity_on_hand, quantity_reserved, quantity_damaged, quantity_quarantined, recall_status, safety_stock'
            )
            .limit(200),
      effectiveHospitalId
        ? supabase
            .from('stock_forecasts')
            .select('hospital_id, medicine_id, available_stock, avg_daily_consumption, days_of_stock_remaining, risk_level')
            .eq('hospital_id', effectiveHospitalId)
            .limit(60)
        : supabase
            .from('stock_forecasts')
            .select('hospital_id, medicine_id, available_stock, avg_daily_consumption, days_of_stock_remaining, risk_level')
            .limit(120),
      effectiveHospitalId
        ? supabase
            .from('transfer_requests')
            .select('id, request_code, requesting_hospital_id, source_hospital_id, medicine_id, requested_quantity, status, priority, created_at')
            .or(`requesting_hospital_id.eq.${effectiveHospitalId},source_hospital_id.eq.${effectiveHospitalId}`)
            .limit(40)
        : supabase
            .from('transfer_requests')
            .select('id, request_code, requesting_hospital_id, source_hospital_id, medicine_id, requested_quantity, status, priority, created_at')
            .limit(80),
      effectiveHospitalId
        ? supabase
            .from('purchase_orders')
            .select('id, po_number, hospital_id, medicine_id, supplier_id, quantity, status, expected_delivery_date')
            .eq('hospital_id', effectiveHospitalId)
            .limit(40)
        : supabase
            .from('purchase_orders')
            .select('id, po_number, hospital_id, medicine_id, supplier_id, quantity, status, expected_delivery_date')
            .limit(80),
      supabase.from('suppliers').select('id, name, on_time_rate_pct, avg_lead_time_days').limit(30),
    ]);

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({
          reply:
            'Live Gemini AI is not configured (`GEMINI_API_KEY` secret is missing on the Supabase Edge Function).',
          status_mode: 'unavailable',
          verified_data_used: ['stock_forecasts', 'medicine_batches'],
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const medLookup = new Map(
      (medicinesRes.data ?? []).map((m: Record<string, unknown>) => [
        String(m.id),
        {
          generic_name: String(m.generic_name ?? ''),
          brand_name: String(m.brand_name ?? ''),
          strength: String(m.strength ?? ''),
          unit: String(m.unit ?? ''),
        },
      ])
    );

    const enrichedBatches = (batchesRes.data ?? []).map((b: Record<string, unknown>) => {
      const med = medLookup.get(String(b.medicine_id));
      return {
        ...b,
        medicine_name: med ? `${med.generic_name} (${med.strength})` : String(b.medicine_id),
        unit: med?.unit ?? '',
      };
    });

    const targetHospitals = effectiveHospitalId
      ? (hospitalsRes.data ?? []).filter((h: Record<string, unknown>) => String(h.id) === effectiveHospitalId)
      : (hospitalsRes.data ?? []).filter((h: Record<string, unknown>) => String(h.status) === 'active');

    const zeroStockMedicines = targetHospitals.flatMap((h: Record<string, unknown>) => {
      const hId = String(h.id);
      const hBatches = enrichedBatches.filter((b) => String((b as Record<string, unknown>).hospital_id) === hId);
      return (medicinesRes.data ?? [])
        .filter((m: Record<string, unknown>) => {
          const mId = String(m.id);
          const avail = hBatches
            .filter((b) => String((b as Record<string, unknown>).medicine_id) === mId)
            .reduce(
              (sum, b) =>
                sum +
                Math.max(
                  0,
                  Number((b as Record<string, unknown>).quantity_on_hand ?? 0) -
                    Number((b as Record<string, unknown>).quantity_reserved ?? 0) -
                    Number((b as Record<string, unknown>).quantity_damaged ?? 0) -
                    Number((b as Record<string, unknown>).quantity_quarantined ?? 0)
                ),
              0
            );
          return avail <= 0;
        })
        .map((m: Record<string, unknown>) => ({
          hospital_id: hId,
          hospital_name: String(h.name ?? hId),
          medicine_id: String(m.id),
          medicine_name: `${String(m.generic_name ?? '')} (${String(m.strength ?? '')})`,
          available_quantity: 0,
        }));
    });

    const verifiedPayload = {
      scope: requestedMode === 'admin' ? 'central_network_admin' : `hospital:${effectiveHospitalId}`,
      callerRole,
      dataTimestamp: new Date().toISOString(),
      conversationContext,
      hospitals: hospitalsRes.data ?? [],
      medicines: medicinesRes.data ?? [],
      batches: enrichedBatches,
      zero_stock_medicines: zeroStockMedicines,
      forecasts: forecastsRes.data ?? [],
      transfers: transfersRes.data ?? [],
      purchaseOrders: poRes.data ?? [],
      suppliers: suppliersRes.data ?? [],
    };

    const systemInstruction = `You are MediNexus AI (${requestedMode === 'admin' ? 'Central Network AI Assistant' : 'Hospital AI Medicine Assistant'}).
STRICT SAFETY & GOVERNANCE RULES:
1. Never invent quantities, batch numbers, expiry dates, hospital names, or supplier metrics.
2. Never approve, reserve, dispatch, or modify inventory, transfers, purchase orders, or roles automatically.
3. MediNexus AI is a supply-chain and inventory operations assistant ONLY — never give clinical diagnosis, prescribing, or patient dosing advice.
4. Respect role boundaries (${callerRole}): hospital users must NEVER be given confidential staff rosters or private inventory of other hospitals.
5. Use ONLY the verified JSON database context below. If required data is missing or insufficient, state that explicitly.
6. Include medicine names, quantities, batch/expiry details when relevant, status, and note the data source & timestamp.

VERIFIED DATABASE CONTEXT:
${JSON.stringify(verifiedPayload)}`;

    const historyText = conversationHistory
      .map((t) => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.content}`)
      .join('\n');

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${systemInstruction}\n\nRecent Conversation:\n${historyText || '(new conversation)'}\n\nCurrent User Question: ${prompt}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.2 },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errBody = await geminiRes.text();
      return new Response(
        JSON.stringify({
          reply: `Live Gemini AI returned an error (HTTP ${geminiRes.status}). Please retry or use verified deterministic mode.`,
          status_mode: 'unavailable',
          error: errBody.slice(0, 300),
          verified_data_used: ['rls_scoped_postgres'],
        }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const geminiJson = await geminiRes.json();
    const replyText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!replyText) {
      return new Response(
        JSON.stringify({
          reply: 'Live Gemini AI returned an empty response. No fabricated data was generated.',
          status_mode: 'unavailable',
          verified_data_used: ['rls_scoped_postgres'],
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        reply: replyText,
        status_mode: 'live_ai',
        data_timestamp: verifiedPayload.dataTimestamp,
        verified_data_used: [
          'hospitals',
          'medicines',
          'medicine_batches',
          'stock_forecasts',
          'transfer_requests',
          'purchase_orders',
          'suppliers',
          'rls_scoped_postgres',
        ],
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: String(err), status_mode: 'unavailable' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
