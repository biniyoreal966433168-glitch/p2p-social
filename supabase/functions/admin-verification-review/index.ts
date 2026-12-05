import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors = {
  "Access-Control-Allow-Origin": "https://p2p-social.vercel.app",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("Origin");
  if (origin && origin !== "https://p2p-social.vercel.app") return reply({ error: "Origin not allowed" }, 403);
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return reply({ error: "Authentication required" }, 401);
  const userClient = createClient(URL, ANON, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return reply({ error: "Invalid session" }, 401);
  const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: profile, error: profileError } = await admin.from("profiles").select("username,role,is_admin").eq("id", authData.user.id).maybeSingle();
  if (profileError) return reply({ error: "Admin verification failed" }, 500);
  const username = String(profile?.username || "").replace(/^@/, "").toLowerCase();
  if (!(username === "p2p_social_admin" || profile?.is_admin === true || String(profile?.role || "").toLowerCase() === "admin")) return reply({ error: "Admin access required" }, 403);
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  if (action === "list") {
    const status = ["pending", "approved", "rejected", "all"].includes(String(body.status)) ? String(body.status) : "pending";
    let query = admin.from("verification_submissions").select("*").order("created_at", { ascending: false }).limit(100);
    if (status !== "all") query = query.eq("status", status);
    const { data, error } = await query;
    if (error) return reply({ error: "Could not load verification requests: " + error.message }, 500);
    const rows = await Promise.all((data || []).map(async (row: any) => {
      const paths = Array.isArray(row.image_paths) ? row.image_paths : [];
      const signed = await Promise.all(paths.map(async (path: string) => {
        const { data: file } = await admin.storage.from("verification-documents").createSignedUrl(path, 300);
        return file?.signedUrl || null;
      }));
      const { data: p } = await admin.from("profiles").select("username,first_name,last_name,display_name").eq("id", row.user_id).maybeSingle();
      return { ...row, profile: p || {}, image_urls: signed.filter(Boolean) };
    }));
    return reply({ success: true, requests: rows });
  }
  if (action === "review") {
    const id = String(body.id || "");
    const decision = String(body.decision || "");
    const note = String(body.admin_note || "").trim().slice(0, 1000);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["approved", "rejected"].includes(decision)) return reply({ error: "Invalid request or decision" }, 400);
    const { data: request, error: requestError } = await admin.from("verification_submissions").select("id,user_id,verification_type,status").eq("id", id).maybeSingle();
    if (requestError || !request) return reply({ error: "Verification request not found" }, 404);
    if (request.status !== "pending") return reply({ error: "This request has already been reviewed" }, 409);
    const now = new Date().toISOString();
    const { error: updateError } = await admin.from("verification_submissions").update({ status: decision, admin_note: note || null, reviewed_by: authData.user.id, reviewed_at: now, updated_at: now }).eq("id", id).eq("status", "pending");
    if (updateError) return reply({ error: "Could not save review: " + updateError.message }, 500);
    const profileUpdate = request.verification_type === "identity"
      ? { verification_status: decision === "approved" ? "verified" : "rejected", verified: decision === "approved", is_verified: decision === "approved", user_verified: decision === "approved" }
      : { merchant_verification_status: decision === "approved" ? "verified" : "rejected", merchant_verified: decision === "approved" };
    const { error: profileUpdateError } = await admin.from("profiles").update(profileUpdate).eq("id", request.user_id);
    if (profileUpdateError) return reply({ error: "Review saved but profile status update failed: " + profileUpdateError.message }, 500);
    await admin.from("admin_audit_logs").insert({ actor_id: authData.user.id, action: "verification_" + decision, target_type: request.verification_type, target_id: request.user_id, details: { submission_id: id, admin_note: note } });
    return reply({ success: true, status: decision });
  }
  return reply({ error: "Unsupported action" }, 400);
});
