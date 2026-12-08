import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://p2p-social.vercel.app",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};
const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BICYCLE_API_URL = Deno.env.get("BICYCLE_API_URL") || "";
const BICYCLE_API_TOKEN = Deno.env.get("BICYCLE_API_TOKEN") || "";
const USDT_MASTER = "0:B113A994B5024A16719F69139328EB759596C38A25F59028B146FECDC3621DFE";
class BicycleHttpError extends Error {
  status: number;
  endpoint: string;
  bicycleResponse: Record<string, unknown>;
  constructor(status: number, endpoint: string, message: string, bicycleResponse: Record<string, unknown> = {}) {
    super(message);
    this.name = "BicycleHttpError";
    this.status = status;
    this.endpoint = endpoint;
    this.bicycleResponse = bicycleResponse;
  }
}
function bicycleEndpoint(path: string): string {
  let base = BICYCLE_API_URL.trim();
  while (base.endsWith("/")) base = base.slice(0, -1);
  if (base.toLowerCase().endsWith("/v1")) base = base.slice(0, -3);
  const normalizedPath = path.startsWith("/") ? path : "/" + path;
  return base + normalizedPath;
}
async function bicycleFetch(path: string, body: unknown, timeoutMs = 20000) {
  if (!BICYCLE_API_URL || !BICYCLE_API_TOKEN) throw new Error("Bicycle API is not configured");
  const endpoint = bicycleEndpoint(path), requestEvidence = { method: "POST", endpoint, request_body: body };
  let response: Response;
  try {
    response = await fetch(endpoint, { method: "POST", headers: { Authorization: "Bearer " + BICYCLE_API_TOKEN, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body), ...(timeoutMs > 0 ? { signal: AbortSignal.timeout(timeoutMs) } : {}) });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    const error = new Error("Bicycle transport failure at " + endpoint + ": " + reason);
    (error as any).endpoint = endpoint;
    (error as any).timeout = (cause as any)?.name === "TimeoutError" || (cause as any)?.name === "AbortError";
    (error as any).bicycleResponse = { ...requestEvidence, http_status: null, response_body: null, transport_error: reason, outcome: "unknown" };
    throw error;
  }
  const raw = await response.text(); let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { raw_response: raw }; }
  const evidence = { ...requestEvidence, http_status: response.status, response_body: data, raw_response: raw.slice(0, 12000), response_headers: Object.fromEntries(response.headers.entries()) };
  if (!response.ok) throw new BicycleHttpError(response.status, endpoint, String(data?.error || data?.message || data?.detail || "Bicycle HTTP " + response.status).trim(), evidence);
  return data;
}

async function bicycleReadiness() {
  if (!BICYCLE_API_URL || !BICYCLE_API_TOKEN) throw new Error("Bicycle API is not configured");
  const checks = await Promise.all(["/v1/system/sync", "/v1/metrics"].map(async (path) => {
    const endpoint = bicycleEndpoint(path);
    const response = await fetch(endpoint, {
      method: "GET",
      headers: { Authorization: "Bearer " + BICYCLE_API_TOKEN, Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new BicycleHttpError(response.status, endpoint, "Bicycle readiness check failed: " + path + " returned HTTP " + response.status);
    return { path, reachable: true };
  }));
  return { ready: true, checks };
}
function isTonMessageHash(value:unknown):boolean{
 const hash=String(value??"").replace(/^0x/i,"").trim();
 if(/^[0-9a-f]{64}$/i.test(hash))return true;
 if(!/^[A-Za-z0-9+/_-]{43,44}={0,2}$/.test(hash))return false;
 try{const base64=hash.replace(/-/g,"+").replace(/_/g,"/").replace(/=+$/,"");return atob(base64+"=".repeat((4-base64.length%4)%4)).length===32;}catch{return false;}
}
function normalizeTonAddress(input: string): string | null {
  const value = input.trim();
  const raw = value.match(/^(-1|0):([0-9a-fA-F]{64})$/);
  if (raw) return raw[1] + ":" + raw[2].toLowerCase();
  if (!/^[A-Za-z0-9_-]{48}$/.test(value)) return null;
  try {
    let encoded = value.replace(/-/g, "+").replace(/_/g, "/");
    encoded += "=".repeat((4 - encoded.length % 4) % 4);
    const binary = atob(encoded);
    if (binary.length !== 36) return null;
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    // TON friendly addresses use 0x11 (bounceable) or 0x51 (non-bounceable).
    // Normalize both to the same account hash while rejecting test-only addresses.
    if ((bytes[0] & 0x80) !== 0) return null;
    const tag = bytes[0] & 0x3f;
    if (tag !== 0x11) return null;
    const workchain = bytes[1] > 127 ? bytes[1] - 256 : bytes[1];
    if (workchain !== -1 && workchain !== 0) return null;
    let crc = 0;
    for (let i = 0; i < 34; i++) {
      crc ^= bytes[i] << 8;
      for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    if (bytes[34] !== ((crc >> 8) & 255) || bytes[35] !== (crc & 255)) return null;
    const hash = Array.from(bytes.slice(2, 34), b => b.toString(16).padStart(2, "0")).join("");
    return workchain + ":" + hash;
  } catch { return null; }
}
function toFriendlyTonAddress(input: string): string | null {
  const normalized = normalizeTonAddress(input);
  if (!normalized) return null;
  const [workchainText, hashText] = normalized.split(":");
  const workchain = Number(workchainText);
  const bytes = new Uint8Array(36);
  bytes[0] = 0x11; // bounceable mainnet address
  bytes[1] = workchain & 0xff;
  for (let i = 0; i < 32; i++) bytes[i + 2] = parseInt(hashText.slice(i * 2, i * 2 + 2), 16);
  let crc = 0;
  for (let i = 0; i < 34; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  bytes[34] = (crc >> 8) & 255;
  bytes[35] = crc & 255;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
async function liveWalletBalance(currency: string, sourceAddress: string, expectedJettonAddress?: string) {
  if (currency === "TON") {
    const response = await fetch("https://toncenter.com/api/v2/getAddressBalance?address=" + encodeURIComponent(sourceAddress), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
    const raw = await response.text(); let data: any = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error("Invalid TON Center balance response"); }
    if (!response.ok || data?.ok !== true) throw new Error(data?.error || data?.description || "Could not read live TON balance");
    const nano = Number(data?.result);
    if (!Number.isFinite(nano) || nano < 0) throw new Error("Invalid TON balance returned by TON Center");
    return nano / 1_000_000_000;
  }
  const response = await fetch("https://toncenter.com/api/v3/jetton/wallets?owner_address=" + encodeURIComponent(sourceAddress) + "&jetton_address=" + encodeURIComponent(USDT_MASTER) + "&limit=100", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
  const raw = await response.text(); let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error("Invalid TON Center balance response"); }
  if (!response.ok) throw new Error(data?.error || data?.message || "Could not read live USDT balance");
  const wallet = Array.isArray(data?.jetton_wallets) ? data.jetton_wallets[0] : null;
  if (expectedJettonAddress) {
    const actualJetton = normalizeTonAddress(String(wallet?.address || ""));
    const expectedJetton = normalizeTonAddress(expectedJettonAddress);
    if (!actualJetton || !expectedJetton || actualJetton !== expectedJetton) {
      throw new Error("Registered USDT Jetton wallet does not match the live on-chain Jetton wallet for this owner.");
    }
  }
  const rawBalance = Number(wallet?.balance ?? 0);
  if (!Number.isFinite(rawBalance) || rawBalance < 0) throw new Error("Invalid USDT balance returned by TON Center");
  return rawBalance / 1_000_000;
}

function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function claimsFrom(token: string) {
  try {
    const part = token.split(".")[1];
    let encoded = part.replace(/-/g, "+").replace(/_/g, "/");
    encoded += "=".repeat((4 - encoded.length % 4) % 4);
    return JSON.parse(atob(encoded));
  } catch { return {}; }
}
async function logAction(admin: ReturnType<typeof createClient>, actorId: string, action: string, targetType: string | null, targetId: string | null, details: Record<string, unknown> = {}) {
  const { error } = await admin.from("admin_audit_logs").insert({
    actor_id: actorId, action, target_type: targetType, target_id: targetId, details,
  });
  if (error) throw error;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST"].includes(req.method)) return reply({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("Origin");
  if (origin && origin !== "https://p2p-social.vercel.app") return reply({ error: "Origin not allowed" }, 403);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return reply({ error: "Unauthorized" }, 401);

  try {
    const userClient = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Invalid session" }, 401);

    const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("username,role,is_admin").eq("id", authData.user.id).maybeSingle();
    if (profileError) return reply({ error: "Admin verification failed" }, 500);
    const username = String(profile?.username || "").replace(/^@/, "").toLowerCase();
    const allowed = username === "p2p_social_admin" || profile?.is_admin === true ||
      String(profile?.role || "").toLowerCase() === "admin";
    if (!allowed) return reply({ error: "Admin access required" }, 403);

    const claims = claimsFrom(token);
    const aal = String(claims.aal || "aal1");
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const action = String(body.action || "");

    if (action === "get_usdt_main_wallet") {
      const { data, error } = await admin.from("admin_runtime_settings")
        .select("setting_value,updated_at").eq("setting_key", "usdt_main_jetton_wallet_address").maybeSingle();
      if (error) return reply({ error: "Could not load USDT main Jetton wallet setting" }, 500);
      return reply({ success: true, address: String(data?.setting_value || ""), updated_at: data?.updated_at || null });
    }

    if (action === "set_usdt_main_wallet") {
      if (aal !== "aal2") return reply({ error: "MFA verification (AAL2) is required to change the USDT main wallet." }, 403);
      const address = String(body.address || "").trim();
      if (!normalizeTonAddress(address)) return reply({ error: "Enter a valid main USDT Jetton wallet address." }, 400);
      const { data: previous } = await admin.from("admin_runtime_settings")
        .select("setting_value").eq("setting_key", "usdt_main_jetton_wallet_address").maybeSingle();
      const { data, error } = await admin.from("admin_runtime_settings").upsert({
        setting_key: "usdt_main_jetton_wallet_address", setting_value: address,
        updated_by: authData.user.id, updated_at: new Date().toISOString(),
      }, { onConflict: "setting_key" }).select("setting_value,updated_at").single();
      if (error) return reply({ error: "Could not save USDT main Jetton wallet address: " + error.message }, 500);
      try {
        await logAction(admin, authData.user.id, "usdt_main_jetton_wallet_updated", "wallet", "USDT_MAIN", {
          previous_address: String(previous?.setting_value || ""), new_address: address,
        });
      } catch (auditError) { console.error("USDT main-wallet setting saved but audit logging failed", auditError); }
      return reply({ success: true, address: data.setting_value, updated_at: data.updated_at });
    }


    if (action === "list_simulated_traders") {
      const [{ data: countries, error: countryError }, { data: traders, error: traderError }] = await Promise.all([
        admin.from("p2p_payment_countries").select("id,country_code,country_name,currency_code,is_active").eq("is_active", true).order("country_name"),
        admin.from("p2p_simulated_traders").select("id,country_id,asset,amount,min_amount,max_amount,payment_method,availability_time,display_label,eligibility_status,profile_locked,is_active,created_at,p2p_payment_countries(country_name,country_code)").eq("is_active", true).order("amount", { ascending: true }).limit(20000)
      ]);
      if (countryError || traderError) return reply({ error: "Could not load simulated trader listings" }, 500);
      return reply({ success: true, countries: countries || [], traders: traders || [] });
    }

    if (action === "create_simulated_traders") {
      const countryId = String(body.country_id || "");
      const count = Number.parseInt(String(body.count || "100"), 10);
      const asset = String(body.asset || "").toUpperCase();
      const minAmount = Number(body.min_amount);
      const maxAmount = Number(body.max_amount);
      const availabilityTimes = ["24/7", "08:00–18:00", "09:00–21:00", "12:00–22:00", "18:00–23:00"];
      const availabilityTime = String(body.availability_time || "24/7").trim();
      const paymentMethods = Array.isArray(body.payment_methods)
        ? body.payment_methods.map((x: unknown) => String(x).trim()).filter((x: string) => x.length > 0 && x.length <= 80).slice(0, 12)
        : String(body.payment_methods || "").split(",").map((x: string) => x.trim()).filter((x: string) => x.length > 0 && x.length <= 80).slice(0, 12);
      if (!/^[0-9a-f-]{36}$/i.test(countryId) || !["USDT", "GRAM"].includes(asset)) return reply({ error: "Choose a valid country and asset." }, 400);
      if (!Number.isInteger(count) || count < 1 || count > 500) return reply({ error: "Create between 1 and 500 simulated profiles." }, 400);
      if (!Number.isFinite(minAmount) || !Number.isFinite(maxAmount) || minAmount <= 0 || maxAmount <= minAmount || maxAmount - minAmount < count * 0.01) return reply({ error: "Set a valid minimum and maximum range wide enough for unique listing amounts." }, 400);
      if (!paymentMethods.length) return reply({ error: "Add at least one payment method." }, 400);
      if (!availabilityTimes.includes(availabilityTime)) return reply({ error: "Choose a valid availability time." }, 400);
      const { data: country, error: countryError } = await admin.from("p2p_payment_countries").select("id,country_name").eq("id", countryId).eq("is_active", true).maybeSingle();
      if (countryError || !country) return reply({ error: "Country is not active." }, 404);
      const { count: existingCount, error: countError } = await admin.from("p2p_simulated_traders").select("id", { count: "exact", head: true }).eq("country_id", countryId).eq("is_active", true);
      if (countError) return reply({ error: "Could not check existing simulated profiles." }, 500);
      const remaining = Math.max(0, 500 - Number(existingCount || 0));
      if (remaining === 0) return reply({ error: "This country already has 500 active simulated profiles. Remove some before adding more." }, 409);
      const createCount = Math.min(count, remaining);
      const { data: existing, error: existingError } = await admin.from("p2p_simulated_traders").select("amount").eq("country_id", countryId).eq("asset", asset).eq("is_active", true);
      if (existingError) return reply({ error: "Could not check existing listing amounts." }, 500);
      const used = new Set((existing || []).map((x: any) => Number(x.amount).toFixed(2)));
      const lowCents = Math.ceil(minAmount * 100);
      const highCents = Math.floor(maxAmount * 100);
      const candidates: number[] = [];
      for (let cents = lowCents; cents <= highCents; cents++) if (!used.has((cents / 100).toFixed(2))) candidates.push(cents);
      for (let i = candidates.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [candidates[i], candidates[j]] = [candidates[j], candidates[i]]; }
      if (candidates.length < createCount) return reply({ error: "The selected amount range does not contain enough unused unique values. Increase the maximum or lower the minimum." }, 400);
      const firstNames = ["Amina","Liya","Mekdes","Sara","Hana","Dawit","Samuel","Abel","Yonas","Mimi","Nahom","Rahel","Daniel","Marta","Elias","Ruth","Kaleb","Selam","Mulu","Biniam"];
      const lastNames = ["Bekele","Tesfaye","Hailu","Kebede","Tadesse","Alemu","Getachew","Abebe","Mekonnen","Worku","Demissie","Assefa","Girma","Solomon","Fikru","Desta","Lemma","Negash","Tamiru","Biru"];
      const rows = Array.from({ length: createCount }, (_, i) => ({
        country_id: countryId, asset, amount: Number((candidates[i] / 100).toFixed(2)), min_amount: minAmount, max_amount: maxAmount,
        payment_method: paymentMethods[Math.floor(Math.random() * paymentMethods.length)], availability_time: availabilityTime,
        display_label: firstNames[Math.floor(Math.random() * firstNames.length)] + " " + lastNames[Math.floor(Math.random() * lastNames.length)] + " · Simulated " + String(Date.now()).slice(-5) + "-" + String(i + 1).padStart(3, "0"),
        eligibility_status: "not_eligible", profile_locked: true, is_active: true, created_by: authData.user.id
      }));
      const { data, error } = await admin.from("p2p_simulated_traders").insert(rows).select("id,country_id,asset,amount,min_amount,max_amount,payment_method,availability_time,display_label,eligibility_status,profile_locked,is_active,created_at");
      if (error) return reply({ error: "Could not create simulated listings: " + error.message }, 500);
      await logAction(admin, authData.user.id, "simulated_p2p_traders_created", "country", countryId, { country: country.country_name, count: data?.length || 0, asset, min_amount: minAmount, max_amount: maxAmount });
      return reply({ success: true, created: data || [], country_limit: 500 });
    }

    if (action === "remove_simulated_trader") {
      const traderId = String(body.trader_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(traderId)) return reply({ error: "Invalid simulated trader ID." }, 400);
      const { data, error } = await admin.from("p2p_simulated_traders").update({ is_active: false }).eq("id", traderId).eq("is_active", true).select("id,country_id,display_label").maybeSingle();
      if (error || !data) return reply({ error: "Simulated listing was not found or is already removed." }, 404);
      await logAction(admin, authData.user.id, "simulated_p2p_trader_removed", "simulated_trader", traderId, { label: data.display_label });
      return reply({ success: true, removed: data });
    }

    if (action === "remove_simulated_traders_batch") {
      const countryId = String(body.country_id || "");
      const mode = String(body.mode || "").toLowerCase();
      if (!["half", "all"].includes(mode)) return reply({ error: "Choose half or all." }, 400);
      let query = admin.from("p2p_simulated_traders").select("id,country_id,display_label").eq("is_active", true).order("created_at", { ascending: true });
      if (countryId && countryId !== "all") {
        if (!/^[0-9a-f-]{36}$/i.test(countryId)) return reply({ error: "Invalid country." }, 400);
        query = query.eq("country_id", countryId);
      }
      const { data: activeRows, error: loadError } = await query.limit(20000);
      if (loadError) return reply({ error: "Could not load simulations for removal." }, 500);
      const selected = mode === "all" ? (activeRows || []) : (activeRows || []).slice(0, Math.ceil((activeRows || []).length / 2));
      if (!selected.length) return reply({ success: true, removed_count: 0, mode });
      const ids = selected.map((x: any) => x.id);
      const { error: removeError } = await admin.from("p2p_simulated_traders").update({ is_active: false }).in("id", ids).eq("is_active", true);
      if (removeError) return reply({ error: "Could not remove selected simulated listings." }, 500);
      await logAction(admin, authData.user.id, "simulated_p2p_traders_batch_removed", "country", countryId || "all", { mode, removed_count: ids.length });
      return reply({ success: true, removed_count: ids.length, mode });
    }

    if (req.method === "GET") {
      const params = new globalThis.URL(req.url).searchParams;
      const search = String(params.get("q") || "").trim().slice(0, 80);
      const presence = params.get("presence") === "active" ? "active" : "all";
      const requestedPage = Number.parseInt(params.get("page") || "1", 10);
      const page = Number.isFinite(requestedPage) ? Math.max(1, Math.min(requestedPage, 100000)) : 1;
      const pageSize = 50;
      const activeSince = new Date(Date.now() - 120000).toISOString();
      let userQuery = admin.from("profiles")
        .select("id,username,verification_status,last_seen_at,show_online_status,created_at", { count: "exact" })
        .order("last_seen_at", { ascending: false, nullsFirst: false })
        .range((page - 1) * pageSize, page * pageSize - 1);
      if (search) {
        const safeSearch = search.replace(/[\\%_]/g, "");
        userQuery = userQuery.ilike("username", "%" + safeSearch + "%");
      }
      if (presence === "active") {
        userQuery = userQuery.gte("last_seen_at", activeSince)
          .or("show_online_status.is.null,show_online_status.eq.true");
      }
      let activeQuery = admin.from("profiles")
        .select("id", { count: "exact", head: true })
        .gte("last_seen_at", activeSince)
        .or("show_online_status.is.null,show_online_status.eq.true");
      if (search) {
        const safeSearch = search.replace(/[\\%_]/g, "");
        activeQuery = activeQuery.ilike("username", "%" + safeSearch + "%");
      }
      const [features, users, events, logs, activeUsers] = await Promise.all([
        admin.from("admin_feature_registry").select("feature_key,name,category,priority,readiness,monitoring_enabled,updated_at").order("priority"),
        userQuery,
        admin.from("admin_security_events").select("user_id,event_type,device_type,browser,operating_system,ip_prefix,created_at").order("created_at", { ascending: false }).limit(50),
        admin.from("admin_audit_logs").select("id,actor_id,action,target_type,target_id,details,created_at").order("created_at", { ascending: false }).limit(50),
        activeQuery,
      ]);
      const failure = [features, users, events, logs, activeUsers].find(x => x.error);
      if (failure) return reply({ error: "Could not load controller data" }, 500);
      const userIds = (users.data || []).map((item: any) => item.id);
      const balances = userIds.length
        ? await admin.from("bicycle_balance_snapshots").select("user_id,currency,balance,checked_at").in("user_id", userIds).order("checked_at", { ascending: false })
        : { data: [], error: null };
      if (balances.error) return reply({ error: "Could not load user balance snapshots" }, 500);
      let mainWalletBalance: Record<string, unknown> = {
        TON: null, USDT: null, checked_at: new Date().toISOString(), status: "unavailable",
      };
      const configuredMainWallet = String(Deno.env.get("BICYCLE_MAIN_WALLET_ADDRESS") || "").trim();
      const expectedMainWallet = "UQCt8Gf5ZHPmoXW_d6x0Ttt551tIg-KJZSx1CsSIIwE8NYUv";
      const configuredNormalized = normalizeTonAddress(configuredMainWallet);
      const expectedNormalized = normalizeTonAddress(expectedMainWallet);
      if (configuredNormalized && configuredNormalized === expectedNormalized) {
        const [ton, usdt] = await Promise.allSettled([
          liveWalletBalance("TON", configuredMainWallet),
          liveWalletBalance("USDT", configuredMainWallet),
        ]);
        mainWalletBalance = {
          TON: ton.status === "fulfilled" ? ton.value : null,
          USDT: usdt.status === "fulfilled" ? usdt.value : null,
          checked_at: new Date().toISOString(),
          status: ton.status === "fulfilled" || usdt.status === "fulfilled" ? "live" : "unavailable",
        };
      } else {
        mainWalletBalance.status = configuredMainWallet ? "signer_mismatch" : "signer_not_configured";
      }
      const [walletPolicyResult, userWalletPoliciesResult, amountLocksResult] = await Promise.all([
        admin.from("admin_wallet_policy").select("*").eq("id", true).maybeSingle(),
        admin.from("admin_user_wallet_policy").select("*").order("updated_at", { ascending: false }).limit(1000),
        admin.from("admin_wallet_amount_locks").select("*").order("created_at", { ascending: false }).limit(1000),
      ]);
      const policyFailure = [walletPolicyResult, userWalletPoliciesResult, amountLocksResult].find(x => x.error);
      if (policyFailure) return reply({ error: "Could not load wallet fee and lock controls" }, 500);
      return reply({
        success: true,
        checked_at: new Date().toISOString(),
        wallet_policy: walletPolicyResult.data || {},
        user_wallet_policies: userWalletPoliciesResult.data || [],
        wallet_amount_locks: amountLocksResult.data || [],
        main_wallet_balance: mainWalletBalance,
        current_aal: aal,
        actions_require_mfa: true,
        features: features.data || [],
        users: users.data || [],
        balance_snapshots: balances.data || [],
        user_count: users.count || 0,
        active_count: activeUsers.count || 0,
        user_page: page,
        user_page_size: pageSize,
        security_events: events.data || [],
        audit_logs: logs.data || [],
      });
    }

    if (action === "readonly_reports") {
      const [{ data: userReports, error: userReportError }, { data: postReports, error: postReportError }] = await Promise.all([
        admin.from("user_reports").select("id,reporter_id,reported_user_id,reason,status,created_at").order("created_at", { ascending: false }).limit(250),
        admin.from("post_reports").select("id,reporter_id,post_id,reason,status,created_at").order("created_at", { ascending: false }).limit(250),
      ]);
      if (userReportError || postReportError) return reply({ error: "Could not load incoming reports" }, 500);
      const userIds = [...new Set([...(userReports || []).flatMap((r: any) => [r.reporter_id, r.reported_user_id]), ...(postReports || []).map((r: any) => r.reporter_id)].filter(Boolean))];
      const postIds = [...new Set((postReports || []).map((r: any) => r.post_id).filter(Boolean))];
      const [{ data: people, error: peopleError }, { data: posts, error: postsError }] = await Promise.all([
        userIds.length ? admin.from("profiles").select("id,username,display_name,first_name,last_name,avatar_url").in("id", userIds) : Promise.resolve({ data: [], error: null } as any),
        postIds.length ? admin.from("posts").select("id,user_id,content,media_type,media_url,created_at").in("id", postIds) : Promise.resolve({ data: [], error: null } as any),
      ]);
      if (peopleError || postsError) return reply({ error: "Could not load report context" }, 500);
      const profiles = Object.fromEntries((people || []).map((p: any) => [p.id, p]));
      const postMap = Object.fromEntries((posts || []).map((p: any) => [p.id, p]));
      return reply({
        success: true,
        user_reports: (userReports || []).map((r: any) => ({ ...r, reporter: profiles[r.reporter_id] || null, reported_user: profiles[r.reported_user_id] || null })),
        post_reports: (postReports || []).map((r: any) => ({ ...r, reporter: profiles[r.reporter_id] || null, post: postMap[r.post_id] || null, post_author: profiles[postMap[r.post_id]?.user_id] || null })),
        read_only: true,
      });
    }

    if (action === "readonly_storage_usage") {
      const { data, error } = await admin.rpc("admin_readonly_storage_usage");
      if (error) {
        console.error("[readonly_storage_usage] RPC failed", error.message);
        return reply({ error: "Storage monitor query failed: " + error.message }, 500);
      }
      if (!data || data.success !== true || !Array.isArray(data.buckets)) {
        return reply({ error: "Storage monitor returned an invalid result." }, 502);
      }
      return reply(data);
    }

    if (aal !== "aal2") return reply({ error: "Complete MFA verification before using admin controls" }, 403);

    if (action === "check_wallet_address") {
      const address = String(body.address || "").trim();
      const normalizedAddress = normalizeTonAddress(address);
      if (!normalizedAddress) return reply({ error: "Enter a valid TON owner address (raw or user-friendly format)" }, 400);

      // Address inspection must work for a manually entered owner address. Optional
      // TON balance, registration, audit and Bicycle derivation failures must not
      // collapse into the generic "Admin controller error".
      let tonBalance: number | null = null;
      let tonBalanceError = "";
      try {
        tonBalance = await liveWalletBalance("TON", address);
      } catch (error) {
        tonBalanceError = error instanceof Error ? error.message : String(error);
        console.warn("[check_wallet_address] TON balance lookup failed", tonBalanceError);
      }

      let registeredRows: any[] = [];
      let registrationError = "";
      const registeredResult = await admin.from("bicycle_deposit_addresses")
        .select("user_id,currency,address,jetton_wallet_address").in("currency", ["TON", "USDT"]);
      if (registeredResult.error) {
        registrationError = registeredResult.error.message || "Registration lookup failed";
        console.warn("[check_wallet_address] registration lookup failed", registrationError);
      } else {
        registeredRows = registeredResult.data || [];
      }

      let usdtData: any = {};
      try {
        const usdtResponse = await fetch(
          "https://toncenter.com/api/v3/jetton/wallets?owner_address=" + encodeURIComponent(address) +
          "&jetton_address=" + encodeURIComponent(USDT_MASTER) + "&limit=100",
          { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) },
        );
        const usdtRaw = await usdtResponse.text();
        try { usdtData = usdtRaw ? JSON.parse(usdtRaw) : {}; }
        catch { return reply({ error: "TON Center returned invalid JSON while checking the USDT Jetton wallet." }, 502); }
        if (!usdtResponse.ok) {
          return reply({ error: String(usdtData?.error || usdtData?.message || "TON Center could not inspect this USDT owner address.") }, 502);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return reply({ error: "USDT on-chain lookup failed: " + message }, 502);
      }

      const jettonWallet = Array.isArray(usdtData?.jetton_wallets) ? usdtData.jetton_wallets[0] : null;
      const chainJettonAddress = String(jettonWallet?.address || "").trim();
      const rawUsdt = String(jettonWallet?.balance ?? "0");
      const usdtUnits = Number(rawUsdt);
      if (!Number.isFinite(usdtUnits) || usdtUnits < 0) return reply({ error: "Invalid USDT balance returned by TON Center" }, 502);

      const matchingRows = registeredRows.filter((row: any) =>
        normalizeTonAddress(String(row.address || "")) === normalizedAddress
      );
      const matchingUsers = Array.from(new Set(matchingRows.map((row: any) => String(row.user_id || "").trim()).filter(Boolean)));
      if (matchingUsers.length > 1) return reply({ error: "This owner address is linked to multiple accounts; Jetton lookup blocked." }, 409);

      let bicycleJettonAddress = "";
      let bicycleDerivationError = "";
      if (matchingUsers.length === 1) {
        try {
          const generated = await bicycleFetch("/v1/address/new", { user_id: matchingUsers[0], currency: "USDT" });
          bicycleJettonAddress = String(generated?.jetton_wallet_address || generated?.jetton_wallet || generated?.address || generated?.deposit_address || generated?.wallet_address || "").trim();
          const generatedOwner = normalizeTonAddress(String(generated?.owner_address || generated?.ton_owner_address || ""));
          if (generatedOwner && generatedOwner !== normalizedAddress) {
            bicycleDerivationError = "Bicycle returned a Jetton address for a different TON owner.";
            bicycleJettonAddress = "";
          }
        } catch (error) {
          bicycleDerivationError = error instanceof Error ? error.message : String(error);
          console.warn("[check_wallet_address] optional Bicycle derivation failed", bicycleDerivationError);
        }
      }

      const savedJettons = matchingRows.map((row: any) => String(row.jetton_wallet_address || "").trim()).filter(Boolean);
      const savedJettonAddress = savedJettons[0] || "";
      const generatedNormalized = normalizeTonAddress(bicycleJettonAddress);
      const chainNormalized = normalizeTonAddress(chainJettonAddress);
      const savedNormalized = normalizeTonAddress(savedJettonAddress);
      if (bicycleJettonAddress && (!generatedNormalized || generatedNormalized === normalizedAddress)) {
        bicycleDerivationError = "Bicycle did not return a valid USDT Jetton wallet address distinct from the TON owner.";
        bicycleJettonAddress = "";
      }
      if (chainJettonAddress && (!chainNormalized || chainNormalized === normalizedAddress)) {
        return reply({ error: "TON Center returned an invalid USDT Jetton wallet for this owner. No address was changed." }, 502);
      }

      const derivationMatchesOnChain = !!(generatedNormalized && chainNormalized && generatedNormalized === chainNormalized);
      const savedMatchesOnChain = !!(savedNormalized && chainNormalized && savedNormalized === chainNormalized);
      const jettonAddress = chainJettonAddress || bicycleJettonAddress || savedJettonAddress || null;
      const registeredCurrencies = Array.from(new Set(matchingRows.map((row: any) => String(row.currency || "").toUpperCase())));
      try {
        await logAction(admin, authData.user.id, "check_wallet_address", "ton_address", normalizedAddress, {
          registered: registeredCurrencies.length > 0,
          registered_currencies: registeredCurrencies,
          jetton_wallet_address: jettonAddress,
          on_chain_deployed: !!jettonWallet,
        });
      } catch (error) {
        console.warn("[check_wallet_address] audit logging failed", error);
      }

      return reply({
        success: true,
        owner_address: address,
        normalized_owner_address: normalizedAddress,
        address_valid: true,
        p2p_registered: registeredCurrencies.length > 0,
        registered_currencies: registeredCurrencies,
        registration_lookup_error: registrationError || null,
        ton_balance: tonBalance,
        ton_balance_error: tonBalanceError || null,
        usdt: {
          jetton_master: USDT_MASTER,
          jetton_wallet_address: jettonAddress,
          wallet_found: !!jettonAddress,
          on_chain_deployed: !!jettonWallet,
          wallet_status: jettonWallet ? "deployed_verified" : jettonAddress ? "derived_not_deployed" : "not_found",
          bicycle_derivation_matches_on_chain: jettonWallet ? derivationMatchesOnChain : null,
          bicycle_derivation_error: bicycleDerivationError || null,
          saved_registration_matches_on_chain: jettonWallet ? savedMatchesOnChain : null,
          balance_raw: rawUsdt,
          balance: usdtUnits / 1_000_000,
          decimals: 6,
        },
        checked_at: new Date().toISOString(),
      });
    }

    if (action === "initialize_user_usdt") {
      const targetUserId = String(body.user_id || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetUserId)) {
        return reply({ error: "Search and select a valid user account" }, 400);
      }
      const { data: target, error: targetError } = await admin.from("profiles")
        .select("id,username").eq("id", targetUserId).maybeSingle();
      if (targetError) return reply({ error: "Could not verify the selected user" }, 500);
      if (!target) return reply({ error: "Selected user does not exist" }, 404);

      const { data: currentRows, error: currentError } = await admin.from("bicycle_deposit_addresses")
        .select("currency,address,jetton_wallet_address,created_at").eq("user_id", targetUserId)
        .in("currency", ["TON", "USDT"]);
      if (currentError) return reply({ error: "Could not read the user's saved deposit addresses" }, 500);

      const tonRow = (currentRows || []).find((row: any) => String(row.currency || "").toUpperCase() === "TON");
      const usdtRow = (currentRows || []).find((row: any) => String(row.currency || "").toUpperCase() === "USDT");
      const savedTon = String(tonRow?.address || "").trim();
      const savedUsdt = String(usdtRow?.address || "").trim();
      const normalizedSavedTon = savedTon ? normalizeTonAddress(savedTon) : null;
      const normalizedSavedUsdt = savedUsdt ? normalizeTonAddress(savedUsdt) : null;
      let ownerAddress = normalizedSavedTon ? savedTon : normalizedSavedUsdt ? savedUsdt : (savedTon || savedUsdt);

      if (savedTon && savedUsdt) {
        const bothValidAndDifferent = !!normalizedSavedTon && !!normalizedSavedUsdt && normalizedSavedTon !== normalizedSavedUsdt;
        const onlyOneValid = (!!normalizedSavedTon && !normalizedSavedUsdt) || (!normalizedSavedTon && !!normalizedSavedUsdt);
        const bothInvalidAndDifferent = !normalizedSavedTon && !normalizedSavedUsdt && savedTon !== savedUsdt;
        if (bothValidAndDifferent || onlyOneValid || bothInvalidAndDifferent) {
          return reply({ error: "TON and USDT owner records conflict. Resolve the address mismatch before initialization; no records were changed." }, 409);
        }
      }

      let repairedInvalidAddress = (!!savedTon || !!savedUsdt) && (!normalizedSavedTon || !normalizedSavedUsdt);
      if (!normalizeTonAddress(ownerAddress)) {
        // Reuse Bicycle's existing address if available; never force-replace a valid wallet.
        let createdTon = await bicycleFetch("/v1/address/new", { user_id: targetUserId, currency: "TON" });
        let bicycleOwner = String(createdTon?.address || createdTon?.deposit_address || createdTon?.wallet_address || "").trim();
        if (!normalizeTonAddress(bicycleOwner)) {
          // The saved value is malformed, so it cannot be a valid TON account. Only now allow a forced regeneration.
          createdTon = await bicycleFetch("/v1/address/new", { user_id: targetUserId, currency: "TON", force_new: true });
          bicycleOwner = String(createdTon?.address || createdTon?.deposit_address || createdTon?.wallet_address || "").trim();
        }
        if (!normalizeTonAddress(bicycleOwner)) {
          return reply({ error: "The saved owner address is invalid and Bicycle could not generate a valid replacement. No database records were changed." }, 502);
        }
        ownerAddress = bicycleOwner;
        repairedInvalidAddress = true;
      }
      const normalizedOwner = normalizeTonAddress(ownerAddress);
      if (!normalizedOwner) return reply({ error: "A valid TON owner address could not be established." }, 409);

      // Bicycle derives the deterministic USDT Jetton wallet before the first token transfer.
      // TON Center may not list that wallet until it is deployed, so it is only a cross-check.
      const generatedUsdt = await bicycleFetch("/v1/address/new", { user_id: targetUserId, currency: "USDT" });
      const jettonAddress = String(generatedUsdt?.jetton_wallet_address || generatedUsdt?.jetton_wallet ||
        generatedUsdt?.address || generatedUsdt?.deposit_address || generatedUsdt?.wallet_address || "").trim();
      const normalizedJetton = normalizeTonAddress(jettonAddress);
      const generatedOwner = normalizeTonAddress(String(generatedUsdt?.owner_address || generatedUsdt?.ton_owner_address || ""));
      if (!normalizedJetton || normalizedJetton === normalizedOwner) {
        return reply({ error: "Bicycle did not return a valid USDT Jetton wallet address distinct from the owner. No USDT address was saved." }, 502);
      }
      if (generatedOwner && generatedOwner !== normalizedOwner) {
        return reply({ error: "Bicycle returned a Jetton wallet for a different TON owner. No address was saved." }, 409);
      }

      let onChainJettonAddress = "";
      let onChainDeployed = false;
      const jettonResponse = await fetch(
        "https://toncenter.com/api/v3/jetton/wallets?owner_address=" + encodeURIComponent(ownerAddress) +
          "&jetton_address=" + encodeURIComponent(USDT_MASTER) + "&limit=100",
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) },
      );
      if (jettonResponse.ok) {
        const jettonRaw = await jettonResponse.text();
        let jettonData: any = {};
        try { jettonData = jettonRaw ? JSON.parse(jettonRaw) : {}; }
        catch { return reply({ error: "TON Center returned invalid USDT Jetton data. Saved addresses were not changed." }, 502); }
        const chainWallet = Array.isArray(jettonData?.jetton_wallets) ? jettonData.jetton_wallets[0] : null;
        onChainJettonAddress = String(chainWallet?.address || "").trim();
        onChainDeployed = !!onChainJettonAddress;
        const normalizedOnChain = normalizeTonAddress(onChainJettonAddress);
        if (onChainDeployed && (!normalizedOnChain || normalizedOnChain === normalizedOwner)) {
          return reply({ error: "TON Center returned an invalid USDT Jetton wallet for this owner. No address was saved." }, 502);
        }
      } else {
        console.warn("[admin-controller] TON Center Jetton lookup unavailable; Bicycle derivation is unverified", jettonResponse.status);
      }

      // A deployed Jetton wallet is authoritative for this owner + master.
      // Keep Bicycle's derived value only as a diagnostic; it may be stale or
      // derived from a different wallet implementation/configuration.
      const canonicalJettonAddress = onChainDeployed ? onChainJettonAddress : jettonAddress;
      const canonicalJettonNormalized = normalizeTonAddress(canonicalJettonAddress);
      if (!canonicalJettonNormalized || canonicalJettonNormalized === normalizedOwner) {
        return reply({ error: "Could not establish a valid USDT Jetton wallet. No address was saved." }, 502);
      }

      const { data: duplicates, error: duplicateError } = await admin.from("bicycle_deposit_addresses")
        .select("user_id,currency,address,jetton_wallet_address").in("currency", ["TON", "USDT"]);
      if (duplicateError) return reply({ error: "Could not verify deposit-address ownership" }, 500);
      if ((duplicates || []).some((row: any) => String(row.user_id) !== targetUserId &&
          normalizeTonAddress(String(row.address || "")) === normalizedOwner)) {
        return reply({ error: "This owner address is already assigned to another user. Initialization blocked." }, 409);
      }
      if ((duplicates || []).some((row: any) => String(row.user_id) !== targetUserId &&
          normalizeTonAddress(String(row.jetton_wallet_address || "")) === canonicalJettonNormalized)) {
        return reply({ error: "This USDT Jetton wallet is already assigned to another user. Initialization blocked." }, 409);
      }

      const now = new Date().toISOString();
      const { error: saveError } = await admin.from("bicycle_deposit_addresses").upsert([
        { user_id: targetUserId, currency: "TON", address: ownerAddress, jetton_wallet_address: null, created_at: tonRow?.created_at || now },
        { user_id: targetUserId, currency: "USDT", address: ownerAddress, jetton_wallet_address: canonicalJettonAddress, created_at: usdtRow?.created_at || now },
      ], { onConflict: "user_id,currency" });
      if (saveError) return reply({ error: "Bicycle initialization completed, but Supabase could not save the USDT registration: " + saveError.message }, 500);

      await logAction(admin, authData.user.id, "user_usdt_wallet_initialized", "profile", targetUserId, {
        owner_address: ownerAddress,
        address_repaired: repairedInvalidAddress,
        previous_invalid_owner_address: repairedInvalidAddress ? (!normalizedSavedTon ? (savedTon || null) : (savedUsdt || null)) : null,
        jetton_wallet_address: canonicalJettonAddress,
        bicycle_derived_jetton_wallet: jettonAddress,
        bicycle_derivation_matches_on_chain: onChainDeployed ? normalizeTonAddress(jettonAddress) === canonicalJettonNormalized : null,
        jetton_master: USDT_MASTER,
        on_chain_deployed: onChainDeployed,
        registration_method: onChainDeployed ? "toncenter_on_chain_verified_jetton_wallet" : "bicycle_deterministic_unverified",
      });
      return reply({
        success: true, action, user_id: targetUserId, owner_address: ownerAddress,
        address_repaired: repairedInvalidAddress,
        previous_invalid_owner_address: repairedInvalidAddress ? (savedTon || savedUsdt || null) : null,
        jetton_wallet_address: canonicalJettonAddress, usdt_registered: true,
        bicycle_derived_jetton_wallet: jettonAddress,
        bicycle_derivation_matches_on_chain: onChainDeployed ? normalizeTonAddress(jettonAddress) === canonicalJettonNormalized : null,
        on_chain_deployed: onChainDeployed,
        wallet_status: onChainDeployed ? "deployed_verified" : "derived_not_deployed",
        message: onChainDeployed
          ? "Saved the deployed on-chain USDT Jetton wallet for this TON owner and USDT master. Bicycle derivation mismatch is recorded for backend reconciliation."
          : "Saved Bicycle's deterministic USDT Jetton wallet as unverified because no deployed on-chain wallet exists yet.",
      });
    }
    if (action === "replace_user_deposit_address") {
      const targetUserId = String(body.user_id || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetUserId)) return reply({ error: "Select a valid user account" }, 400);
      const { data: target, error: targetError } = await admin.from("profiles").select("id,username").eq("id", targetUserId).maybeSingle();
      if (targetError) return reply({ error: "Could not verify the selected user" }, 500);
      if (!target) return reply({ error: "Selected user does not exist" }, 404);
      const { data: currentRows, error: currentError } = await admin.from("bicycle_deposit_addresses").select("currency,address").eq("user_id", targetUserId).in("currency", ["TON", "USDT"]);
      if (currentError) return reply({ error: "Could not read the user's current registered addresses" }, 500);
      const oldTon = String((currentRows || []).find((x: any) => String(x.currency).toUpperCase() === "TON")?.address || "").trim();
      const oldUsdt = String((currentRows || []).find((x: any) => String(x.currency).toUpperCase() === "USDT")?.address || "").trim();
      const oldOwner = oldTon || oldUsdt;
      if (!oldOwner || !normalizeTonAddress(oldOwner)) return reply({ error: "A valid registered TON owner address is required before replacement" }, 409);
      if (oldTon && oldUsdt && normalizeTonAddress(oldTon) !== normalizeTonAddress(oldUsdt)) return reply({ error: "TON and USDT owner addresses do not match. Reconcile the existing wallet records before replacement." }, 409);
      const [tonBalance, usdtBalance, tonLocks, usdtLocks] = await Promise.all([
        liveWalletBalance("TON", oldOwner),
        liveWalletBalance("USDT", oldOwner),
        admin.rpc("get_p2p_locked_balance", { p_user_id: targetUserId, p_currency: "TON" }),
        admin.rpc("get_p2p_locked_balance", { p_user_id: targetUserId, p_currency: "USDT" }),
      ]);
      if (tonLocks.error || usdtLocks.error) return reply({ error: "Could not verify P2P-locked balances; replacement blocked" }, 500);
      const lockedTon = Math.max(0, Number(tonLocks.data || 0));
      const lockedUsdt = Math.max(0, Number(usdtLocks.data || 0));
      if (tonBalance > 0 || usdtBalance > 0 || lockedTon > 0 || lockedUsdt > 0) {
        return reply({ error: "Address replacement blocked to protect funds. Current wallet: " + tonBalance + " TON, " + usdtBalance + " USDT; P2P locks: " + lockedTon + " TON, " + lockedUsdt + " USDT. Sweep/settle funds and release locks first." }, 409);
      }
      const created = await bicycleFetch("/v1/address/new", { user_id: targetUserId, currency: "TON", force_new: true });
      const newAddress = String(created?.address || created?.deposit_address || created?.wallet_address || "").trim();
      const normalizedNew = normalizeTonAddress(newAddress);
      if (!normalizedNew) return reply({ error: "Bicycle did not return a valid replacement TON owner address. No database address was changed." }, 502);
      if (normalizedNew === normalizeTonAddress(oldOwner)) return reply({ error: "Bicycle returned the existing address instead of a replacement. No database address was changed." }, 409);
      const { data: duplicateRows, error: duplicateError } = await admin.from("bicycle_deposit_addresses").select("user_id").in("currency", ["TON", "USDT"]).eq("address", newAddress);
      if (duplicateError) return reply({ error: "Could not verify replacement address ownership" }, 500);
      if ((duplicateRows || []).some((x: any) => String(x.user_id) !== targetUserId)) return reply({ error: "Bicycle returned an address already assigned to another user. Replacement blocked." }, 409);
      const now = new Date().toISOString();
      const { error: saveError } = await admin.from("bicycle_deposit_addresses").upsert([
        { user_id: targetUserId, currency: "TON", address: newAddress, created_at: now },
        { user_id: targetUserId, currency: "USDT", address: newAddress, created_at: now },
      ], { onConflict: "user_id,currency" });
      if (saveError) return reply({ error: "Bicycle created a replacement wallet, but Supabase could not save it. Old database address remains unchanged. Contact an operator before retrying; new address: " + newAddress }, 500);
      await logAction(admin, authData.user.id, "user_deposit_address_replaced", "profile", targetUserId, {
        currency_scope: ["TON", "USDT"], old_address: oldOwner, new_address: newAddress,
        previous_ton_address: oldTon || null, previous_usdt_address: oldUsdt || null,
        bicycle_response_id: created?.id || created?.wallet_id || null,
        balances_checked: { TON: tonBalance, USDT: usdtBalance },
        locks_checked: { TON: lockedTon, USDT: lockedUsdt },
      });
      return reply({ success: true, action, user_id: targetUserId, old_address: oldOwner, new_address: newAddress, currencies: ["TON", "USDT"] });
    }

    if (action === "set_monitoring") {
      const key = String(body.feature_key || "");
      if (!/^[a-z0-9_]{2,64}$/.test(key) || typeof body.enabled !== "boolean") return reply({ error: "Invalid feature setting" }, 400);
      const { data, error } = await admin.from("admin_feature_registry")
        .update({ monitoring_enabled: body.enabled, updated_at: new Date().toISOString(), updated_by: authData.user.id })
        .eq("feature_key", key).select("feature_key,monitoring_enabled").maybeSingle();
      if (error || !data) return reply({ error: "Feature setting could not be updated" }, 400);
      await logAction(admin, authData.user.id, "feature_monitoring_changed", "feature", key, { monitoring_enabled: body.enabled });
      return reply({ success: true, action, result: data });
    }

    if (action === "admin_main_wallet_withdraw") {
      if (aal !== "aal2") return reply({ error: "Complete MFA verification before using admin withdrawal controls." }, 403);
      const currency = String(body.currency || "").toUpperCase();
      const senderAddress = String(Deno.env.get("BICYCLE_MAIN_WALLET_ADDRESS") || "").trim();
      const destination = String(body.destination || "").trim();
      const requestedAmount = body.amount === undefined || body.amount === null || body.amount === "" ? null : Number(body.amount);
      const queryId = String(body.query_id || "");
      const expectedMainWallet = "UQCt8Gf5ZHPmoXW_d6x0Ttt551tIg-KJZSx1CsSIIwE8NYUv";
      const normalizedConfigured = normalizeTonAddress(senderAddress);
      const normalizedExpected = normalizeTonAddress(expectedMainWallet);
      const normalizedDestination = normalizeTonAddress(destination);

      if (!normalizedConfigured || normalizedConfigured !== normalizedExpected) {
        return reply({ error: "Withdrawal blocked: configure BICYCLE_MAIN_WALLET_ADDRESS to the verified Bicycle main signer address." }, 503);
      }
      if (!normalizedDestination || !["TON", "USDT"].includes(currency)) {
        return reply({ error: "Enter a valid receiver TON address and select TON or USDT." }, 400);
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queryId)) {
        return reply({ error: "Invalid withdrawal request ID." }, 400);
      }
      const decimals = currency === "TON" ? 9 : 6;
      const scale = currency === "TON" ? 1_000_000_000 : 1_000_000;
      if (requestedAmount === null || !Number.isFinite(requestedAmount) || requestedAmount <= 0 ||
          Math.abs(requestedAmount * scale - Math.round(requestedAmount * scale)) > 0.0001) {
        return reply({ error: "Enter a positive amount with up to " + decimals + " decimal places." }, 400);
      }
      const rawAmount = Math.round(requestedAmount * scale);
      if (!Number.isSafeInteger(rawAmount)) return reply({ error: "Withdrawal amount is too large." }, 400);

      const { data: prior, error: priorError } = await admin.from("bicycle_withdrawals")
        .select("*").eq("user_id", authData.user.id).eq("query_id", queryId).maybeSingle();
      if (priorError) return reply({ error: "Could not check withdrawal request history." }, 500);
      if (prior) {
        if (String(prior.flow_type || "") !== "admin_main_wallet" ||
            String(prior.currency || "") !== currency ||
            Number(prior.amount) !== requestedAmount ||
            normalizeTonAddress(String(prior.destination || "")) !== normalizedDestination) {
          return reply({ error: "This request ID already belongs to a different withdrawal." }, 409);
        }
        const priorStatus = String(prior.status || "processing").toLowerCase();
        const priorResponse = prior.bicycle_response || {};
        const priorMessageHash = String(priorResponse.message_hash || "").replace(/^0x/i, "").trim();
        const priorSuccess = priorResponse.success === true && priorResponse.submitted === true &&
          priorResponse.confirmation_status === "broadcast" && isTonMessageHash(priorMessageHash);
        const priorDisplayStatus = priorSuccess ? "success" :
          (["success", "broadcast", "completed"].includes(priorStatus) ? "broadcast_unknown" : priorStatus);
        return reply({
          success: priorSuccess, accepted: priorSuccess, submitted: priorSuccess,
          status: priorDisplayStatus, confirmation_status: priorSuccess ? "broadcast" : priorDisplayStatus,
          broadcast_status: priorSuccess ? "broadcast" : null, query_id: queryId,
          final_tx_hash: prior.final_tx_hash || null, message_hash: priorMessageHash || null,
          error: prior.error || null, already_recorded: true, retry_blocked: true,
          message: priorSuccess
            ? "This request was already broadcast. No second payout was submitted."
            : "This request is already recorded and is not a verified broadcast success. Review its saved status before any new request.",
        }, 202);
      }

      // Fail closed unless Bicycle's live sync and metrics endpoints are reachable.
      // These safe GET checks confirm API/runtime reachability; they do not claim to
      // independently prove each internal processor or hot-wallet signer is loaded.
      let processorReadiness: { ready: boolean; checks: { path: string; reachable: boolean }[] };
      try {
        processorReadiness = await bicycleReadiness();
      } catch (readinessError) {
        const detail = readinessError instanceof Error ? readinessError.message : String(readinessError);
        console.error("[admin_main_wallet_withdraw] Bicycle readiness failed", detail);
        return reply({
          success: false, status: "processor_not_ready",
          error: "Withdrawal blocked before dispatch because Bicycle readiness could not be verified: " + detail,
          no_transaction_submitted: true,
        }, 503);
      }

      const { data: created, error: insertError } = await admin.from("bicycle_withdrawals").insert({
        user_id: authData.user.id, query_id: queryId, currency, amount: requestedAmount,
        destination, status: "processing", flow_type: "admin_main_wallet",
        fee_percent: 0, fee_amount: 0, fixed_fee_ton: 0, sweep_amount: 0,
      }).select().single();
      if (insertError) return reply({ error: "Could not reserve this admin withdrawal request: " + insertError.message }, 500);

      let bicycleAttempted = false;
      let payoutResponse: any = null;
      let payoutRequest: any = null;
      let payoutEvidence: any = null;
      let txHash: string | null = null;
      let messageHash: string | null = null;
      try {
        const reserve = 0.05;
        let expectedMainJettonWallet = "";
        if (currency === "USDT") {
          const { data: setting, error: settingError } = await admin.from("admin_runtime_settings")
            .select("setting_value").eq("setting_key", "usdt_main_jetton_wallet_address").maybeSingle();
          if (settingError) throw new Error("Could not verify the configured main USDT Jetton wallet.");
          expectedMainJettonWallet = String(setting?.setting_value || "").trim();
          if (!normalizeTonAddress(expectedMainJettonWallet)) {
            throw new Error("A verified main USDT Jetton wallet must be configured before withdrawal.");
          }
        }

        const [assetBalance, tonBalance] = await Promise.all([
          liveWalletBalance(currency, senderAddress, currency === "USDT" ? expectedMainJettonWallet : undefined),
          currency === "USDT" ? liveWalletBalance("TON", senderAddress) : Promise.resolve(null),
        ]);
        if (requestedAmount > assetBalance || (currency === "TON" && requestedAmount + reserve > assetBalance)) {
          throw new Error("Insufficient live main-wallet " + currency + " balance after the required network reserve.");
        }
        if (currency === "USDT" && Number(tonBalance) < reserve) {
          throw new Error("Insufficient GRAM for the main-wallet USDT network gas reserve.");
        }

        const bicycleAmount = requestedAmount.toFixed(decimals).replace(/\.?0+$/, "");
        const directEndpoint = currency === "TON"
          ? "/v1/withdrawal/direct-ton" : "/v1/withdrawal/direct-usdt";

        // One synchronous call: wait only for Bicycle's broadcast response, never for
        // external transaction confirmation, finality, or a background tracking task.
        bicycleAttempted = true;
        payoutRequest = { query_id: queryId, currency, amount: bicycleAmount, destination, comment: "", binary_comment: "" };
        payoutResponse = await bicycleFetch(directEndpoint, payoutRequest, 20000);
        payoutEvidence = { ...payoutResponse, bicycle_request: payoutRequest };
        const payoutStatus = String(payoutResponse?.status || payoutResponse?.confirmation_status || payoutResponse?.broadcast_status || "").toLowerCase();
        if (payoutResponse?.submitted === "unknown") {
          throw Object.assign(new Error(String(payoutResponse?.error || payoutResponse?.message || "Bicycle reported an uncertain broadcast outcome.")), {
            bicycleResponse: payoutResponse, uncertain: true,
          });
        }
        if (payoutResponse?.success === false && payoutResponse?.submitted === false) {
          throw Object.assign(new Error(String(payoutResponse?.error || payoutResponse?.message || "Bicycle explicitly rejected the withdrawal before broadcast.")), {
            bicycleResponse: payoutResponse, definitive: true,
          });
        }

        const validHash = (value: unknown) => {
          const hash = String(value || "").replace(/^0x/i, "").trim();
          return /^[0-9a-f]{64}$/i.test(hash) || /^[A-Za-z0-9_-]{43,44}$/.test(hash);
        };
        const transactionCandidates = [
          payoutResponse?.transaction_hash, payoutResponse?.tx_hash, payoutResponse?.hash,
          payoutResponse?.transaction?.hash, payoutResponse?.result?.transaction_hash, payoutResponse?.result?.tx_hash,
        ];
        txHash = transactionCandidates.find(validHash) || null;
        const returnedMessageHash = String(payoutResponse?.message_hash || "").replace(/^0x/i, "").trim();
        messageHash = isTonMessageHash(returnedMessageHash) ? returnedMessageHash : null;
        const canonicalBroadcastAccepted = payoutResponse?.success === true &&
          payoutResponse?.submitted === true &&
          payoutResponse?.confirmation_status === "broadcast" && !!messageHash;
        const acceptedStatus = ["broadcast", "broadcast_submitted", "submitted", "accepted"].includes(payoutStatus);
        const explicitAcknowledgment = canonicalBroadcastAccepted || acceptedStatus ||
          String(payoutResponse?.broadcast_status || "").toLowerCase() === "broadcast" ||
          payoutResponse?.submitted === true || payoutResponse?.broadcast === true;
        // A generic success flag is not enough: require an explicit broadcast acceptance.
        // A transaction hash is useful when returned, but is not required for Success.
        const acknowledged = canonicalBroadcastAccepted;
        if (!acknowledged) {
          const uncertain = new Error("Bicycle did not explicitly acknowledge the broadcast. Do not retry this original query_id.");
          (uncertain as any).uncertain = true;
          throw uncertain;
        }

        const { error: updateError } = await admin.from("bicycle_withdrawals").update({
          status: "success", final_tx_hash: txHash, message_hash: messageHash, bicycle_response: payoutEvidence, error: null, updated_at: new Date().toISOString(),
        }).eq("id", created.id);
        if (updateError) throw updateError;
        try {
          await logAction(admin, authData.user.id, "admin_main_wallet_withdrawal_broadcast",
            "wallet", senderAddress, {
              sender_address: senderAddress, receiver_address: destination, currency,
              amount: requestedAmount, query_id: queryId, platform_fee: 0,
              fixed_fee_ton: 0, final_tx_hash: txHash, message_hash: messageHash,
            });
        } catch (auditError) {
          console.error("Admin payout audit log failed after Bicycle response", auditError);
        }
        return reply({
          success: true, accepted: true, submitted: true, status: "success", broadcast_status: "broadcast", confirmation_status: "broadcast", broadcast_only: true, confirmation: "not_checked",
          query_id: queryId, withdrawal_id: created.id, sender_address: senderAddress,
          destination, currency, amount: requestedAmount, platform_fee: 0, fixed_fee_ton: 0,
          transaction_hash: txHash, transaction_hash_missing: !txHash, message_hash: messageHash, bicycle_response: payoutResponse, bicycle_request: payoutRequest,
          processor_readiness: processorReadiness,
          message: txHash ? "Bicycle acknowledged the broadcast. No external confirmation was awaited or tracked." : "Bicycle acknowledged the broadcast; transaction_hash is missing. This is valid because message_hash exists. No external confirmation was awaited or tracked.",
        }, 202);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const httpStatus = error instanceof BicycleHttpError ? error.status : null;
        const response = (error as any)?.bicycleResponse || payoutEvidence || payoutResponse;
        const explicitRejected = response?.success === false && response?.submitted === false;
        const definitive = (error as any)?.definitive === true || !bicycleAttempted || explicitRejected ||
          (httpStatus !== null && httpStatus >= 400 && httpStatus < 500 && ![408, 409, 425, 429].includes(httpStatus));
        const uncertain = bicycleAttempted && !definitive;
        const finalStatus = uncertain ? "broadcast_unknown" : "failed";
        const recordedError = uncertain
          ? "Main-wallet payout broadcast outcome is uncertain. Keep this query_id blocked and reconcile the original Bicycle response before any new payout. " + message
          : message;
        const { error: saveError } = await admin.from("bicycle_withdrawals").update({
          status: finalStatus, message_hash: messageHash, bicycle_response: response || null, error: recordedError, updated_at: new Date().toISOString(),
        }).eq("id", created.id);
        if (saveError) console.error("Could not save withdrawal result", queryId, saveError);
        try {
          await logAction(admin, authData.user.id, "admin_main_wallet_withdrawal_" + finalStatus,
            "wallet", senderAddress, {
              sender_address: senderAddress, receiver_address: destination, currency,
              amount: requestedAmount, query_id: queryId, error: message, http_status: httpStatus,
            });
        } catch (auditError) {
          console.error("Admin payout result audit log failed", auditError);
        }
        console.error("[admin_main_wallet_withdraw] synchronous result", queryId, finalStatus, recordedError);
        return reply({
          success: false, accepted: false, submitted: uncertain ? "unknown" : false,
          status: uncertain?"broadcast":finalStatus, internal_status:finalStatus, confirmation_status: uncertain?"broadcast":finalStatus, query_id: queryId,
          withdrawal_id: created.id, message_hash: messageHash, bicycle_response: response?.response_body ?? payoutResponse ?? response ?? null, bicycle_request: response?.request_body ?? payoutRequest, bicycle_transport: response?.response_body !== undefined ? { endpoint: response.endpoint || null, http_status: response.http_status ?? null, transport_error: response.transport_error || null } : null,
          admin_review_required: uncertain, error: recordedError,
          message: uncertain
            ? "Payout outcome is uncertain. Do not submit another request; reconcile this original query_id."
            : "Bicycle rejected the payout before a successful broadcast was acknowledged.",
        }, uncertain ? 202 : (httpStatus && httpStatus >= 400 && httpStatus < 500 ? httpStatus : 502));
      }
    }

    if (action === "sweep_user_balance") {
      if (aal !== "aal2") return reply({ error: "Complete MFA verification before using admin sweep controls." }, 403);
      const userAddress = String(body.address || "").trim();
      const currency = String(body.currency || "").toUpperCase();
      const amount = body.amount === undefined || body.amount === null || body.amount === "" ? null : Number(body.amount);
      const queryId = String(body.query_id || "");
      const normalizedInputAddress = normalizeTonAddress(userAddress);
      if (!normalizedInputAddress || !["TON", "USDT"].includes(currency)) return reply({ error: "Enter a valid TON address and select TON or USDT." }, 400);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queryId)) return reply({ error: "A valid original query_id is required." }, 400);
      const decimals = currency === "TON" ? 9 : 6;
      const scale = currency === "TON" ? 1_000_000_000 : 1_000_000;
      if (amount === null || !Number.isFinite(amount) || amount <= 0 || Math.abs(amount * scale - Math.round(amount * scale)) > 0.0001) {
        return reply({ error: "Enter an exact positive amount with up to " + decimals + " decimal places." }, 400);
      }

      const { data: prior, error: priorError } = await admin.from("bicycle_sweep_requests").select("*").eq("query_id", queryId).maybeSingle();
      if (priorError) return reply({ error: "Could not check sweep idempotency." }, 500);
      if (prior) {
        if (String(prior.currency || "").toUpperCase() !== currency) return reply({ error: "This query_id already belongs to a different asset." }, 409);
        const priorStatus = String(prior.status || "processing").toLowerCase();
        const priorResponse = prior.bicycle_response || {};
        const priorMessageHash = String(priorResponse.message_hash || "").replace(/^0x/i, "").trim();
        const priorAccepted = priorResponse.success === true && priorResponse.submitted === true &&
          priorResponse.confirmation_status === "broadcast" && isTonMessageHash(priorMessageHash);
        const priorDisplayStatus = priorAccepted ? "broadcast" :
          (["broadcast_unknown","broadcast_partial","processing","pending","broadcast"].includes(priorStatus) ? "broadcast" : priorStatus);
        return reply({ ...prior, status: priorDisplayStatus, internal_status: priorStatus,
          success: priorAccepted, accepted: priorAccepted, submitted: priorAccepted ? true : (priorDisplayStatus==="broadcast" ? "unknown" : null),
          confirmation_status: priorDisplayStatus,
          message_hash: priorMessageHash || null, already_recorded: true, retry_blocked: true,
          message: "Original sweep request returned. No second sweep was submitted." }, 202);
      }

      const { data: registeredWallets, error: walletError } = await admin.from("bicycle_deposit_addresses")
        .select("user_id,address,currency,jetton_wallet_address").in("currency", ["TON", "USDT"]);
      if (walletError) return reply({ error: "Could not verify registered wallet ownership." }, 500);
      const ownerMatches = (registeredWallets || []).filter((item: any) =>
        normalizeTonAddress(String(item.address || "")) === normalizedInputAddress
      );
      const jettonMatches = currency === "USDT" ? (registeredWallets || []).filter((item: any) =>
        normalizeTonAddress(String(item.jetton_wallet_address || "")) === normalizedInputAddress
      ) : [];
      const matchedRows = ownerMatches.length ? ownerMatches : jettonMatches;
      const matchedOwners = Array.from(new Set(matchedRows.map((item: any) =>
        normalizeTonAddress(String(item.address || ""))
      ).filter(Boolean)));
      if (matchedOwners.length !== 1) return reply({ error: matchedOwners.length > 1 ? "This address maps to multiple TON owners; sweep blocked." : "The source address is not linked to one registered TON owner." }, 409);
      const sourceOwnerRow = matchedRows.find((item: any) => normalizeTonAddress(String(item.address || "")) === matchedOwners[0]);
      const sourceAddress = String(sourceOwnerRow?.address || "").trim();
      const registeredUsdtRow = (registeredWallets || []).find((item: any) =>
        String(item.currency || "").toUpperCase() === "USDT" && normalizeTonAddress(String(item.address || "")) === matchedOwners[0]
      );
      const sourceJettonAddress = currency === "USDT" ? normalizeTonAddress(String(registeredUsdtRow?.jetton_wallet_address || "")) || "" : "";
      if (currency === "USDT" && (!sourceJettonAddress || sourceJettonAddress === normalizeTonAddress(sourceAddress))) {
        return reply({ error: "A distinct registered USDT Jetton wallet contract is required. The TON owner address cannot be used as the Jetton source." }, 409);
      }

      const linkedUserIds = Array.from(new Set((registeredWallets || [])
        .filter((item: any) => normalizeTonAddress(String(item.address || "")) === matchedOwners[0])
        .map((item: any) => String(item.user_id || "").trim())
        .filter((id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))));
      const userId = linkedUserIds.length === 1 ? linkedUserIds[0] : null;
      const liveBalance = currency === "USDT"
        ? await liveWalletBalance("USDT", sourceAddress, sourceJettonAddress)
        : await liveWalletBalance("TON", sourceAddress);
      let lockedBalance = 0;
      let adminLockedBalance = 0;
      if (linkedUserIds.length) {
        const [lockResults, adminLocksResult] = await Promise.all([
          Promise.all(linkedUserIds.map((id: string) =>
            admin.rpc("get_p2p_locked_balance", { p_user_id: id, p_currency: currency })
          )),
          admin.from("admin_wallet_amount_locks").select("remaining_amount").in("user_id", linkedUserIds).eq("currency", currency).in("status", ["locked", "partially_unlocked"]),
        ]);
        if (lockResults.some((result: any) => result.error)) return reply({ error: "Could not verify P2P-locked funds for linked accounts." }, 500);
        if (adminLocksResult.error) return reply({ error: "Could not verify admin-locked funds for linked accounts." }, 500);
        lockedBalance = lockResults.reduce((total: number, result: any) => total + Math.max(0, Number(result.data || 0)), 0);
        adminLockedBalance = (adminLocksResult.data || []).reduce((total: number, row: any) => total + Math.max(0, Number(row.remaining_amount || 0)), 0);
      }
      const feeReserve = currency === "TON" ? 0.05 : 0;
      const availableBalance = Math.max(0, liveBalance - lockedBalance - adminLockedBalance - feeReserve);
      if (amount > availableBalance) return reply({ error: "Requested sweep exceeds available " + currency + " balance after P2P and admin locks.", live_balance: liveBalance, locked_balance: lockedBalance, admin_locked_balance: adminLockedBalance, fee_reserve: feeReserve, available_balance: availableBalance, requested_amount: amount }, 400);

      let usdtSweepPreview: any = null;

      let usdtMainJettonWalletAddress = "";
      if (currency === "USDT") {
        const { data: mainSetting, error: mainSettingError } = await admin.from("admin_runtime_settings")
          .select("setting_value").eq("setting_key", "usdt_main_jetton_wallet_address").maybeSingle();
        if (mainSettingError) return reply({ error: "Could not load USDT main Jetton wallet destination." }, 500);
        usdtMainJettonWalletAddress = String(mainSetting?.setting_value || "").trim();
        if (!normalizeTonAddress(usdtMainJettonWalletAddress) || normalizeTonAddress(usdtMainJettonWalletAddress) === sourceJettonAddress) {
          return reply({ error: "USDT main Jetton wallet destination is missing, invalid, or equals the source Jetton wallet." }, 503);
        }
      }

      let processorReadiness: any;
      try { processorReadiness = await bicycleReadiness(); }
      catch (readinessError) {
        const detail = readinessError instanceof Error ? readinessError.message : String(readinessError);
        return reply({ success: false, status: "processor_not_ready", error: detail, no_transaction_submitted: true }, 503);
      }
      if (currency === "USDT") {
        try {
          usdtSweepPreview = await bicycleFetch("/v1/admin/sweep-preview", { currency: "USDT", source_address: sourceAddress });
        } catch (previewError) {
          const detail = previewError instanceof Error ? previewError.message : String(previewError);
          return reply({ success: false, status: "sweep_preflight_failed", error: "Bicycle USDT sweep preflight failed: " + detail, no_transaction_submitted: true }, 503);
        }
        const previewJetton = normalizeTonAddress(String(usdtSweepPreview?.jetton_wallet_address || usdtSweepPreview?.source_jetton_wallet || usdtSweepPreview?.jetton_wallet || ""));
        const registeredJetton = normalizeTonAddress(sourceJettonAddress);
        const ownershipVerified = usdtSweepPreview?.success === true && usdtSweepPreview?.registered === true && !!previewJetton && !!registeredJetton && previewJetton === registeredJetton;
        if (!ownershipVerified || usdtSweepPreview?.fee_ready !== true) {
          return reply({ success: false, status: "sweep_preflight_failed", error: "Bicycle did not verify the registered USDT Jetton wallet and required TON gas reserve. No USDT sweep was submitted.", ownership_verified: ownershipVerified, registered: usdtSweepPreview?.registered === true, jetton_wallet_address: usdtSweepPreview?.jetton_wallet_address || null, fee_ready: usdtSweepPreview?.fee_ready === true, ton_fee_balance_nano: usdtSweepPreview?.ton_fee_balance ?? null, ton_fee_reserve_nano: usdtSweepPreview?.ton_fee_reserve ?? null, no_transaction_submitted: true }, 409);
        }
        const previewRaw = Number(usdtSweepPreview?.sweepable_usdt ?? usdtSweepPreview?.usdt_balance);
        if (!Number.isFinite(previewRaw) || previewRaw < 0 || amount > previewRaw / 1_000_000) {
          return reply({ success: false, status: "sweep_preflight_failed", error: "Requested USDT amount exceeds Bicycle's live sweepable balance.", sweepable_usdt_raw: usdtSweepPreview?.sweepable_usdt ?? null, requested_amount: amount, no_transaction_submitted: true }, 400);
        }
      }

      // Keep the canonical raw 0:<hex> Jetton wallet in the database for
      // ownership matching and idempotency, but send Bicycle a valid friendly
      // TON address. The Go TON address parser rejects raw 0:<hex> as base64.
      const bicycleSourceAddress = currency === "USDT" ? sourceJettonAddress : sourceAddress;
      const bicycleRequestSourceAddress = currency === "USDT"
        ? toFriendlyTonAddress(sourceJettonAddress)
        : sourceAddress;
      if (!bicycleRequestSourceAddress) return reply({
        success: false, status: "sweep_preflight_failed",
        error: "Could not encode the registered source wallet as a valid TON friendly address. No sweep was submitted.",
        source_owner_address: sourceAddress, source_jetton_wallet: sourceJettonAddress || null,
        no_transaction_submitted: true,
      }, 409);
      const { data: unresolvedPrior, error: unresolvedPriorError } = await admin.from("bicycle_sweep_requests")
        .select("*").eq("currency", currency).eq("amount", amount).eq("source_address", bicycleSourceAddress)
        .in("status", ["broadcast_unknown", "processing"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (unresolvedPriorError) return reply({ error: "Could not check unresolved sweep requests." }, 500);
      if (unresolvedPrior) return reply({ ...unresolvedPrior, already_recorded: true, retry_blocked: true,
        status: "broadcast", internal_status: String(unresolvedPrior.status || "broadcast_unknown").toLowerCase(), confirmation_status: "broadcast", submitted: "unknown", success: false, admin_review_required: true, message: "The original sweep outcome is displayed as broadcast for admin review. Inspect its query_id before any new sweep." }, 202);
      const { data: created, error: insertError } = await admin.from("bicycle_sweep_requests").insert({
        user_id: userId, requested_by: authData.user.id, request_origin: "admin", currency, amount,
        source_address: bicycleSourceAddress,
        destination_address: currency === "USDT" ? usdtMainJettonWalletAddress : "BICYCLE_MAIN_WALLET",
        query_id: queryId, status: "processing",
      }).select().single();
      if (insertError) {
        if (insertError.code === "23505") {
          const { data: duplicate } = await admin.from("bicycle_sweep_requests").select("*").eq("query_id", queryId).maybeSingle();
          if (duplicate) return reply({ ...duplicate, retry_blocked: true }, 202);
        }
        return reply({ error: "Could not reserve this sweep request." }, 500);
      }

      let bicycleAttempted = false;
      let bicycle: any = null;
      let bicycleRequest: any = null;
      let bicycleEvidence: any = null;
      try {
        const bicycleAmount = amount.toFixed(decimals).replace(/\.?0+$/, "");
        const sweepPath = currency === "USDT" ? "/v1/admin/usdt-sweep-to-main" : "/v1/admin/sweep-to-main";
        bicycleAttempted = true;
        bicycleRequest = { source_address: bicycleRequestSourceAddress, currency, amount: bicycleAmount };
        bicycle = await bicycleFetch(sweepPath, bicycleRequest, 20000);
        bicycleEvidence = { ...bicycle, bicycle_request: bicycleRequest };
        const txHashValue = String(bicycle?.transaction_hash || bicycle?.tx_hash || bicycle?.hash || "").replace(/^0x/i, "").trim();
        const txHash = /^[0-9a-f]{64}$/i.test(txHashValue) ? txHashValue.toLowerCase() : null;
        const returnedMessageHash = String(bicycle?.message_hash || "").replace(/^0x/i, "").trim();
        const messageHash = isTonMessageHash(returnedMessageHash) ? returnedMessageHash : null;
        const status = String(bicycle?.status || bicycle?.confirmation_status || "").toLowerCase();
        // Bicycle broadcast success requires the exact four-field acknowledgment.
        const canonicalBroadcastAccepted = bicycle?.success === true &&
          bicycle?.submitted === true && bicycle?.confirmation_status === "broadcast" && !!messageHash;
        const accepted = canonicalBroadcastAccepted;
        if (!accepted) {
          throw Object.assign(new Error(String(bicycle?.error || bicycle?.message || "Bicycle did not return the exact broadcast acknowledgment.")), {
            bicycleResponse: bicycle,
            definitive: bicycle?.success === false && bicycle?.submitted === false,
            uncertain: bicycle?.submitted === "unknown" || bicycle?.success === true || bicycle?.submitted === true,
          });
        }
        const destination = currency === "USDT" ? usdtMainJettonWalletAddress : String(bicycle?.destination_address || bicycle?.destination || "BICYCLE_MAIN_WALLET");
        const { data: updated, error: updateError } = await admin.from("bicycle_sweep_requests").update({
          destination_address: destination, status: "broadcast", bicycle_response: bicycleEvidence,
          error: null, updated_at: new Date().toISOString(),
        }).eq("id", created.id).select().single();
        if (updateError) throw updateError;
        try {
          await logAction(admin, authData.user.id, "user_balance_swept_to_main", "user", userId, {
            currency, amount, query_id: queryId, status: "broadcast", supplied_address: userAddress,
            source_owner_address: sourceAddress, source_jetton_wallet: sourceJettonAddress || null,
            destination_jetton_wallet_address: currency === "USDT" ? usdtMainJettonWalletAddress : null,
            transaction_hash: txHash, message_hash: messageHash,
          });
        } catch (auditError) { console.error("Sweep broadcast audit logging failed", auditError); }
        return reply({ ...updated, success: true, accepted: true, submitted: true, status: "broadcast", confirmation_status: "broadcast", broadcast_only: true, query_id: queryId,
          source_owner_address: sourceAddress, source_jetton_wallet: sourceJettonAddress || null,
          jetton_wallet_address: currency === "USDT" ? (usdtSweepPreview?.jetton_wallet_address || sourceJettonAddress) : null,
          transaction_hash: txHash, transaction_hash_missing: !txHash, message_hash: messageHash, bicycle_response: bicycle, bicycle_request: bicycleRequest, live_balance: liveBalance,
          locked_balance: lockedBalance, admin_locked_balance: adminLockedBalance, available_balance: availableBalance, ton_fee_balance: usdtSweepPreview ? Number(usdtSweepPreview.ton_fee_balance || 0) / 1_000_000_000 : null, ton_fee_reserve: usdtSweepPreview ? Number(usdtSweepPreview.ton_fee_reserve || 0) / 1_000_000_000 : null,
          processor_readiness: processorReadiness, confirmation: "not_checked", retry_blocked: true }, 202);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const httpStatus = error instanceof BicycleHttpError ? error.status : null;
        const response = (error as any)?.bicycleResponse || bicycleEvidence || bicycle;
        const explicitRejected = response?.success === false && response?.submitted === false;
        const definitive = (error as any)?.definitive === true || !bicycleAttempted || explicitRejected ||
          (httpStatus !== null && httpStatus >= 400 && httpStatus < 500 && ![408, 409, 425, 429].includes(httpStatus));
        const status = definitive ? "failed" : "broadcast_unknown";
        const recordedError = status === "broadcast_unknown"
          ? "USDT/TON sweep broadcast outcome is ambiguous. Keep this query_id blocked and inspect the original Bicycle response before any retry. " + message
          : message;
        await admin.from("bicycle_sweep_requests").update({
          status, error: recordedError, bicycle_response: response || bicycle || null, updated_at: new Date().toISOString(),
        }).eq("id", created.id);
        return reply({ success: false, accepted: false, submitted: status === "failed" ? false : "unknown",
          status: status === "failed" ? "failed" : "broadcast", internal_status: status, confirmation_status: status === "failed" ? "failed" : "broadcast", query_id: queryId, retry_blocked: true,
          source_owner_address: sourceAddress, source_jetton_wallet: sourceJettonAddress || null,
          message_hash: response?.message_hash || bicycle?.message_hash || null, bicycle_response: response?.response_body ?? bicycle ?? response ?? null, bicycle_request: response?.request_body ?? bicycleRequest, bicycle_transport: response?.response_body !== undefined ? { endpoint: response.endpoint || null, http_status: response.http_status ?? null, transport_error: response.transport_error || null } : null, error: recordedError,
          admin_review_required: status === "broadcast_unknown",
          message: "Inspect the original query_id before any retry. No duplicate sweep will be submitted." }, status === "failed" ? 502 : 202);
      }
    }

    if (action === "set_wallet_policy") {
      const fields = ["withdrawal_fee_percent","withdrawal_fixed_ton","withdrawal_fixed_usdt","transfer_fee_percent","transfer_fixed_ton","transfer_fixed_usdt","p2p_release_fee_percent","p2p_release_fixed_ton","p2p_release_fixed_usdt"];
      const update: Record<string, unknown> = { updated_by: authData.user.id, updated_at: new Date().toISOString() };
      for (const field of fields) { const value = Number(body[field] ?? 0); if (!Number.isFinite(value) || value < 0 || field.endsWith("_percent") && value > 100) return reply({ error: "Invalid fee value: " + field }, 400); update[field] = value; }
      if (typeof body.withdrawal_suspended === "boolean") update.withdrawal_suspended = body.withdrawal_suspended;
      const { data, error } = await admin.from("admin_wallet_policy").upsert({ id: true, ...update }).select().single();
      if (error) return reply({ error: "Could not save global wallet policy" }, 400);
      await logAction(admin, authData.user.id, "global_wallet_policy_updated", "wallet_policy", "all_users", update);
      return reply({ success: true, action, result: data });
    }
    if (action === "set_user_wallet_policy") {
      const userId = String(body.user_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(userId)) return reply({ error: "Invalid user ID" }, 400);
      const fields = ["withdrawal_fee_percent","withdrawal_fixed_ton","withdrawal_fixed_usdt","transfer_fee_percent","transfer_fixed_ton","transfer_fixed_usdt","p2p_release_fee_percent","p2p_release_fixed_ton","p2p_release_fixed_usdt"];
      const update: Record<string, unknown> = { user_id: userId, updated_by: authData.user.id, updated_at: new Date().toISOString() };
      for (const field of fields) { if (body[field] === null || body[field] === "") { update[field] = null; continue; } const value = Number(body[field]); if (!Number.isFinite(value) || value < 0 || field.endsWith("_percent") && value > 100) return reply({ error: "Invalid fee value: " + field }, 400); update[field] = value; }
      if (body.withdrawal_suspended === null || typeof body.withdrawal_suspended === "boolean") update.withdrawal_suspended = body.withdrawal_suspended;
      const { data, error } = await admin.from("admin_user_wallet_policy").upsert(update).select().single();
      if (error) return reply({ error: "Could not save user wallet policy" }, 400);
      await logAction(admin, authData.user.id, "user_wallet_policy_updated", "user", userId, update);
      return reply({ success: true, action, result: data });
    }
    if (action === "lock_withdrawal_amount") {
      const userId = String(body.user_id || ""), currency = String(body.currency || "").toUpperCase(), amount = Number(body.amount);
      if (!/^[0-9a-f-]{36}$/i.test(userId) || !["TON","USDT"].includes(currency) || !Number.isFinite(amount) || amount <= 0) return reply({ error: "Invalid user, asset or amount" }, 400);
      const { data, error } = await admin.from("admin_wallet_amount_locks").insert({ user_id: userId, currency, amount, remaining_amount: amount, reason: String(body.reason || "Admin withdrawal hold").slice(0,300), status: "locked", created_by: authData.user.id }).select().single();
      if (error) return reply({ error: "Could not create amount lock" }, 400);
      await logAction(admin, authData.user.id, "withdrawal_amount_locked", "user", userId, { lock_id: data.id, currency, amount });
      return reply({ success: true, action, result: data });
    }
    if (action === "unlock_withdrawal_amount") {
      const userId = String(body.user_id || ""), currency = String(body.currency || "").toUpperCase();
      if (!/^[0-9a-f-]{36}$/i.test(userId) || !["TON","USDT"].includes(currency)) return reply({ error: "Invalid user or asset" }, 400);
      const { data: locks, error } = await admin.from("admin_wallet_amount_locks").select("*").eq("user_id", userId).eq("currency", currency).in("status", ["locked","partially_unlocked"]).order("created_at", { ascending: true });
      if (error) return reply({ error: "Could not load active locks" }, 500);
      let amount = body.amount === undefined || body.amount === null || body.amount === "" ? (locks || []).reduce((n: number, x: any) => n + Number(x.remaining_amount || 0), 0) : Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) return reply({ error: "No locked amount to unlock" }, 400);
      const requested = amount, changed: string[] = [];
      for (const lock of locks || []) { if (amount <= 0) break; const current = Number(lock.remaining_amount || 0), release = Math.min(current, amount), next = current - release; const { error: updateError } = await admin.from("admin_wallet_amount_locks").update({ remaining_amount: next, status: next === 0 ? "unlocked" : "partially_unlocked", unlocked_by: authData.user.id, updated_at: new Date().toISOString() }).eq("id", lock.id); if (updateError) return reply({ error: "Partial unlock occurred; refresh before retrying" }, 500); amount -= release; changed.push(String(lock.id)); }
      const unlocked = requested - amount;
      await logAction(admin, authData.user.id, "withdrawal_amount_unlocked", "user", userId, { currency, unlocked_amount: unlocked, lock_ids: changed });
      return reply({ success: true, action, currency, unlocked_amount: unlocked, remaining_to_unlock: amount });
    }

    if (action === "set_verification") {
      const userId = String(body.user_id || "");
      const status = String(body.status || "");
      if (!/^[0-9a-f-]{36}$/i.test(userId) || !["verified", "unverified"].includes(status)) return reply({ error: "Invalid verification request" }, 400);
      const { data, error } = await admin.from("profiles").update({ verification_status: status })
        .eq("id", userId).select("id,username,verification_status").maybeSingle();
      if (error || !data) return reply({ error: "User verification status was not changed" }, 400);
      await logAction(admin, authData.user.id, "user_verification_changed", "user", userId, { status });
      return reply({ success: true, action, result: data });
    }

    return reply({ error: "Unsupported admin action" }, 400);
  } catch (error) {
    console.error("[admin-controller] request failed", error);
    return reply({ error: "Admin controller error" }, 500);
  }
});
