// Supabase Edge Function: ai-assistant
// Securely invokes Google Gemini API server-side using verified PostgreSQL inventory data.
// Deploy with: supabase secrets set GEMINI_API_KEY=your_key

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY');

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { prompt, mode, hospitalId } = await req.json();

    // Fetch verified backend data scoped by caller's RLS permissions
    const { data: forecasts } = await supabase
      .from('stock_forecasts')
      .select('hospital_id, medicine_id, available_stock, avg_daily_consumption, days_of_stock_remaining, risk_level')
      .limit(50);

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({
          reply: 'GEMINI_API_KEY is not configured on the Supabase Edge Function. Please set it via `supabase secrets set GEMINI_API_KEY=...`.',
          verified_data_used: ['stock_forecasts'],
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const systemInstruction = `You are MediNexus AI (${mode} assistant).
STRICT SAFETY RULES:
- Never invent quantities or hospital availability.
- Never approve or execute transfers automatically.
- Use ONLY the verified JSON database context provided below.
- If data is missing, explicitly state that it is unavailable.
Verified Context (hospitalId=${hospitalId ?? 'network'}): ${JSON.stringify(forecasts ?? [])}`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${systemInstruction}\n\nUser Question: ${prompt}` }] }],
          generationConfig: { temperature: 0.2 },
        }),
      }
    );

    const geminiJson = await geminiRes.json();
    const replyText =
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ??
      'Unable to generate AI response from verified context.';

    return new Response(
      JSON.stringify({
        reply: replyText,
        verified_data_used: ['stock_forecasts', 'rls_scoped_postgres'],
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
