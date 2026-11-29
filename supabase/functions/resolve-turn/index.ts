// Optional Supabase Edge Function wrapper for turn resolution.
// The frontend uses the transactional PostgreSQL RPCs in `supabase/schema.sql`
// (`submit_play_move`, `submit_toss_move`) directly for zero-cold-start atomic locking.
// If you prefer routing turn submissions through an Edge Function endpoint,
// deploy this file with: `supabase functions deploy resolve-turn`

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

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

    const body = await req.json();
    const { action, matchId, number, parity, decision } = body;

    let result;
    if (action === 'toss') {
      result = await supabase.rpc('submit_toss_move', {
        p_match_id: matchId,
        p_number: number,
        p_parity: parity ?? null,
      });
    } else if (action === 'toss_decision') {
      result = await supabase.rpc('choose_toss_decision', {
        p_match_id: matchId,
        p_decision: decision,
      });
    } else if (action === 'play') {
      result = await supabase.rpc('submit_play_move', {
        p_match_id: matchId,
        p_number: number,
      });
    } else {
      return new Response(JSON.stringify({ error: 'Invalid action' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (result.error) {
      return new Response(JSON.stringify({ error: result.error.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ match: result.data }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
