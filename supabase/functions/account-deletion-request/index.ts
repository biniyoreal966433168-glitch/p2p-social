import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://p2p-social.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
    return json({ success: false, error: "Account deletion service is not configured." }, 500);
  }

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\\s+/i, "").trim();
  if (!token) return json({ success: false, error: "Sign in again and verify your email." }, 401);

  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  const user = authData?.user;
  if (authError || !user?.id || !user.email) {
    return json({ success: false, error: "Your verified sign-in session is invalid. Please open the email link again." }, 401);
  }
  if (!user.email_confirmed_at) {
    return json({ success: false, error: "Verify the Gmail address linked to this account before requesting deletion." }, 403);
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: existing, error: lookupError } = await admin
    .from("account_deletion_requests")
    .select("id,status,requested_at")
    .eq("user_id", user.id)
    .in("status", ["pending", "processing"])
    .maybeSingle();

  if (lookupError) return json({ success: false, error: "Could not check an existing deletion request." }, 500);
  if (existing) {
    return json({ success: true, already_requested: true, request_id: existing.id, status: existing.status });
  }

  const { data: inserted, error: insertError } = await admin
    .from("account_deletion_requests")
    .insert({ user_id: user.id, email: user.email, status: "pending" })
    .select("id,status,requested_at")
    .single();

  if (insertError) {
    const { data: raced } = await admin
      .from("account_deletion_requests")
      .select("id,status")
      .eq("user_id", user.id)
      .in("status", ["pending", "processing"])
      .maybeSingle();
    if (raced) return json({ success: true, already_requested: true, request_id: raced.id, status: raced.status });
    return json({ success: false, error: "The deletion request could not be saved. Please try again or contact support." }, 500);
  }

  return json({
    success: true,
    request_id: inserted.id,
    status: inserted.status,
    message: "Your email is verified and your account deletion request has been submitted.",
  });
});
