import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors = {
  "Access-Control-Allow-Origin": "https://p2p-social.vercel.app",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const isUuid = (v: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v || ""));
const validAddress = (v: unknown) => {
  const a = String(v || "").trim();
  return /^(-1|0):[0-9a-f]{64}$/i.test(a) || /^[A-Za-z0-9_-]{48}$/.test(a);
};
const safeText = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST"].includes(req.method)) return json({ error: "Method not allowed" }, 405);
  if (req.headers.get("Origin") && req.headers.get("Origin") !== "https://p2p-social.vercel.app") {
    return json({ error: "Origin not allowed" }, 403);
  }
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Sign in to continue" }, 401);

  try {
    const userClient = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: auth, error: authError } = await userClient.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "Invalid or expired session" }, 401);
    const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("username,role,is_admin").eq("id", auth.user.id).maybeSingle();
    if (profileError) throw profileError;
    const isAdmin = profile?.is_admin === true ||
      String(profile?.role || "").toLowerCase() === "admin" ||
      String(profile?.username || "").replace(/^@/, "").toLowerCase() === "p2p_social_admin";

    if (req.method === "GET") {
      const url = new URL(req.url);
      const campaignId = url.searchParams.get("campaign_id");
      let campaignQuery = admin.from("donation_campaigns").select("*").order("created_at", { ascending: false }).limit(100);
      if (!isAdmin) campaignQuery = campaignQuery.eq("status", "active");
      if (campaignId && isUuid(campaignId)) campaignQuery = campaignQuery.eq("id", campaignId);
      const { data: campaigns, error } = await campaignQuery;
      if (error) throw error;
      const ids = (campaigns || []).map((x: any) => x.id);
      if (!ids.length) return json({ campaigns: [], submissions: [], is_admin: isAdmin });
      const { data: submissions, error: subError } = await admin.from("donation_submissions")
        .select("id,campaign_id,donor_id,amount,currency,transaction_hash,status,created_at,reviewed_at")
        .in("campaign_id", ids).order("created_at", { ascending: false }).limit(isAdmin ? 500 : 1000);
      if (subError) throw subError;
      const visibleSubmissions = isAdmin ? (submissions || []) : (submissions || []).filter((x: any) => x.status === "confirmed").map((x: any) => ({ id: x.id, campaign_id: x.campaign_id, amount: x.amount, currency: x.currency, status: x.status, created_at: x.created_at }));
      return json({ campaigns, submissions: visibleSubmissions, is_admin: isAdmin });
    }

    const body = await req.json();
    const action = safeText(body?.action, 40);
    if (action === "create_campaign") {
      if (!isAdmin) return json({ error: "Admin access required" }, 403);
      const title = safeText(body.title, 120);
      const description = safeText(body.description, 5000);
      const beneficiaryId = safeText(body.beneficiary_id, 64);
      const beneficiaryName = safeText(body.beneficiary_name, 120);
      const currency = safeText(body.currency, 8).toUpperCase();
      const recipientAddress = safeText(body.recipient_address, 120);
      const imageUrl = safeText(body.image_url, 1000);
      if (title.length < 3 || description.length < 10 || !isUuid(beneficiaryId) ||
          !beneficiaryName || !["TON", "USDT"].includes(currency) || !validAddress(recipientAddress)) {
        return json({ error: "Complete the title, details, beneficiary user ID/name, TON or USDT asset, and valid TON wallet address." }, 400);
      }
      if (imageUrl && !/^https:\/\//i.test(imageUrl)) return json({ error: "Photo URL must use HTTPS." }, 400);
      const { data: beneficiary, error: beneficiaryError } = await admin.from("profiles")
        .select("id").eq("id", beneficiaryId).maybeSingle();
      if (beneficiaryError) throw beneficiaryError;
      if (!beneficiary) return json({ error: "Beneficiary user was not found." }, 404);
      const { data, error } = await admin.from("donation_campaigns").insert({
        title, description, image_url: imageUrl || null, beneficiary_id: beneficiaryId,
        beneficiary_name: beneficiaryName, currency, recipient_address: recipientAddress,
        created_by: auth.user.id,
      }).select("*").single();
      if (error) throw error;
      return json({ success: true, campaign: data });
    }
    if (action === "close_campaign") {
      if (!isAdmin) return json({ error: "Admin access required" }, 403);
      if (!isUuid(body.campaign_id)) return json({ error: "Invalid campaign ID" }, 400);
      const { data, error } = await admin.from("donation_campaigns").update({ status: "closed", updated_at: new Date().toISOString() })
        .eq("id", body.campaign_id).select("*").single();
      if (error) throw error;
      return json({ success: true, campaign: data });
    }
    if (action === "submit_donation") {
      if (!isUuid(body.campaign_id)) return json({ error: "Invalid campaign" }, 400);
      const amount = Number(body.amount);
      const currency = safeText(body.currency, 8).toUpperCase();
      const hash = safeText(body.transaction_hash, 128).replace(/^0x/i, "");
      if (!Number.isFinite(amount) || amount <= 0 || !["TON", "USDT"].includes(currency) || !/^[a-f0-9]{64}$/i.test(hash)) {
        return json({ error: "Enter a positive amount, supported asset, and 64-character transaction hash." }, 400);
      }
      const { data: campaign, error: campaignError } = await admin.from("donation_campaigns")
        .select("id,currency,status").eq("id", body.campaign_id).maybeSingle();
      if (campaignError) throw campaignError;
      if (!campaign || campaign.status !== "active") return json({ error: "This donation campaign is not active." }, 409);
      if (campaign.currency !== currency) return json({ error: "Asset does not match this campaign." }, 400);
      const { data, error } = await admin.from("donation_submissions").insert({
        campaign_id: campaign.id, donor_id: auth.user.id, amount, currency, transaction_hash: hash,
      }).select("id,campaign_id,amount,currency,transaction_hash,status,created_at").single();
      if (error?.code === "23505") return json({ error: "This transaction hash has already been submitted." }, 409);
      if (error) throw error;
      return json({ success: true, submission: data, message: "Submitted for admin blockchain verification. It is not confirmed yet." });
    }
    if (action === "review_donation") {
      if (!isAdmin) return json({ error: "Admin access required" }, 403);
      if (!isUuid(body.submission_id) || !["confirmed", "rejected"].includes(body.status)) {
        return json({ error: "Invalid review request" }, 400);
      }
      const { data, error } = await admin.from("donation_submissions").update({
        status: body.status, reviewed_by: auth.user.id, reviewed_at: new Date().toISOString(),
      }).eq("id", body.submission_id).eq("status", "pending")
        .select("id,campaign_id,amount,currency,transaction_hash,status,reviewed_at").single();
      if (error) throw error;
      return json({ success: true, submission: data });
    }
    return json({ error: "Unsupported action" }, 400);
  } catch (error) {
    console.error("[donation-api]", error);
    return json({ error: error instanceof Error ? error.message : "Donation request failed" }, 500);
  }
});