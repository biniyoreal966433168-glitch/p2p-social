import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BICYCLE_BASE_RAW = Deno.env.get("BICYCLE_API_URL") || "";
const BICYCLE_TOKEN = Deno.env.get("BICYCLE_API_TOKEN") || "";
const TONCENTER_API_KEY = Deno.env.get("TONCENTER_API_KEY") || Deno.env.get("TONCENTER_API_TOKEN") || "";
const MAIN_WALLET_ADDRESS = Deno.env.get("BICYCLE_MAIN_WALLET_ADDRESS") || "";
const EXPECTED_MAIN_WALLET = "UQCt8Gf5ZHPmoXW_d6x0Ttt551tIg-KJZSx1CsSIIwE8NYUv";
const ALLOWED_ORIGIN = "https://p2p-social.vercel.app";

const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeBase(value: string): string {
  const cleaned = value.split("|", 1)[0].trim().replace(/\s+/g, "").replace(/\/+$/, "");
  const parsed = new URL(cleaned);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("BICYCLE_API_URL must use HTTP or HTTPS.");
  return parsed.origin;
}

const BICYCLE_BASE = normalizeBase(BICYCLE_BASE_RAW);
const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

class BicycleError extends Error {
  status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "BicycleError";
    this.status = status;
  }
}

async function bicyclePost(path: string, body: unknown): Promise<any> {
  if (!BICYCLE_BASE || !BICYCLE_TOKEN) throw new BicycleError("Bicycle API is not configured.");
  let response: Response;
  try {
    response = await fetch(BICYCLE_BASE + path, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + BICYCLE_TOKEN,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    });
  } catch (error) {
    throw new BicycleError(error instanceof Error ? error.message : String(error), null);
  }
  const raw = await response.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; }
  catch { data = { message: raw }; }
  if (!response.ok) {
    throw new BicycleError(String(data?.error || data?.message || "Bicycle HTTP " + response.status), response.status);
  }
  return data;
}

function messageHash(data: any): string | null {
  const candidates = [
    data?.message_hash, data?.messageHash, data?.message?.hash,
    data?.message?.message_hash, data?.result?.message_hash,
  ];
  for (const candidate of candidates) {
    const value = String(candidate ?? "").replace(/^0x/i, "").trim();
    if (value) return value;
  }
  return null;
}

function viewerUrl(hash: string | null): string | null {
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;
  return "https://tonviewer.com/transaction/" + hash;
}

function acknowledged(data: any): boolean {
  return data?.success === true &&
    (data?.submitted === true || String(data?.submitted).toLowerCase() === "true") &&
    String(data?.confirmation_status || "").toLowerCase() === "broadcast" &&
    !!messageHash(data);
}

function isExplicitReject(error: unknown): boolean {
  return error instanceof BicycleError && error.status !== null &&
    error.status >= 400 && error.status < 500;
}

function normalizeTonAddress(input: string): string | null {
  const value = String(input || "").trim();
  const raw = value.match(/^(-1|0):([0-9a-fA-F]{64})$/);
  if (raw) return raw[1] + ":" + raw[2].toLowerCase();
  if (!/^[A-Za-z0-9_-]{48}$/.test(value)) return null;
  try {
    let encoded = value.replace(/-/g, "+").replace(/_/g, "/");
    encoded += "=".repeat((4 - encoded.length % 4) % 4);
    const binary = atob(encoded);
    if (binary.length !== 36) return null;
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    if ((bytes[0] & 0x80) !== 0 || (bytes[0] & 0x3f) !== 0x11) return null;
    const workchain = bytes[1] > 127 ? bytes[1] - 256 : bytes[1];
    if (workchain !== -1 && workchain !== 0) return null;
    let crc = 0;
    for (let i = 0; i < 34; i++) {
      crc ^= bytes[i] << 8;
      for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000)
        ? ((crc << 1) ^ 0x1021) & 0xffff
        : (crc << 1) & 0xffff;
    }
    if (bytes[34] !== ((crc >> 8) & 255) || bytes[35] !== (crc & 255)) return null;
    const hash = Array.from(bytes.slice(2, 34), b => b.toString(16).padStart(2, "0")).join("");
    return workchain + ":" + hash;
  } catch { return null; }
}

async function liveSourceBalance(currency: string, address: string): Promise<number> {
  if (currency === "TON") {
    const response = await fetch(
      "https://toncenter.com/api/v2/getAddressBalance?address=" + encodeURIComponent(address),
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) },
    );
    const raw = await response.text();
    let data: any = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error("Invalid TON Center TON balance response."); }
    if (!response.ok || data?.ok !== true) {
      throw new Error(String(data?.error || data?.description || "TON Center HTTP " + response.status));
    }
    const nano = Number(String(data?.result ?? ""));
    if (!Number.isFinite(nano) || nano < 0) throw new Error("Invalid TON balance returned for seller wallet.");
    return nano / 1_000_000_000;
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (TONCENTER_API_KEY) headers["X-API-Key"] = TONCENTER_API_KEY;
  const master = "0:B113A994B5024A16719F69139328EB759596C38A25F59028B146FECDC3621DFE";
  let lastError = "TON Center USDT balance request failed.";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(
        "https://toncenter.com/api/v3/jetton/wallets?owner_address=" + encodeURIComponent(address) +
        "&jetton_address=" + encodeURIComponent(master) + "&limit=100",
        { headers, signal: AbortSignal.timeout(20000) },
      );
      const raw = await response.text();
      let data: any = {};
      try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error("Invalid TON Center USDT balance response."); }
      if (!response.ok) {
        lastError = String(data?.error || data?.message || "TON Center HTTP " + response.status);
        if (response.status !== 429 && response.status < 500) throw new Error(lastError);
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
        continue;
      }
      const wallet = Array.isArray(data?.jetton_wallets) ? data.jetton_wallets[0] : null;
      const rawBalance = Number(String(wallet?.balance ?? "0"));
      if (!Number.isFinite(rawBalance) || rawBalance < 0) throw new Error("Invalid USDT balance returned for seller wallet.");
      return rawBalance / 1_000_000;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt === 2) throw new Error(lastError);
      await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw new Error(lastError);
}

function amountString(value: number, currency: string): string {
  return value.toFixed(currency === "TON" ? 9 : 6).replace(/\.?0+$/, "");
}

async function getExisting(tradeId: number, userId: string) {
  const { data, error } = await admin.from("p2p_release_requests")
    .select("*")
    .eq("trade_id", tradeId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (data.seller_id !== userId && data.buyer_id !== userId) {
    throw new Error("You are not a participant in this P2P release.");
  }
  return data;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ success: false, error: "Unauthorized" }, 401);

    const authClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: auth, error: authError } = await authClient.auth.getUser(token);
    if (authError || !auth.user) return json({ success: false, error: "Invalid or expired session" }, 401);

    const body = await req.json();
    const action = String(body?.action || "release");
    const tradeId = Number(body?.trade_id);
    if (!Number.isSafeInteger(tradeId) || tradeId <= 0) {
      return json({ success: false, error: "Invalid P2P trade ID." }, 400);
    }

    if (action === "status") {
      const existing = await getExisting(tradeId, auth.user.id);
      if (!existing) return json({ success: false, error: "No P2P release request exists for this trade." }, 404);
      return json({ success: existing.status === "completed", ...existing });
    }
    if (action !== "release") return json({ success: false, error: "Unsupported action." }, 400);

    const existing = await getExisting(tradeId, auth.user.id);
    if (existing) {
      return json({
        success: existing.status === "completed",
        already_submitted: true,
        retry_allowed: false,
        message: "A release request already exists. No blockchain transaction was submitted again.",
        ...existing,
      }, 200);
    }

    const { data: trade, error: tradeError } = await admin.from("p2p_trades")
      .select("id,buyer_id,seller_id,amount,status,payment_confirmed,order_id")
      .eq("id", tradeId)
      .maybeSingle();
    if (tradeError) throw tradeError;
    if (!trade) return json({ success: false, error: "P2P trade not found." }, 404);
    if (String(trade.seller_id) !== auth.user.id) {
      return json({ success: false, error: "Only the seller can release this trade." }, 403);
    }
    if (String(trade.status || "").toLowerCase() !== "payment_sent" || trade.payment_confirmed !== true) {
      return json({ success: false, error: "Trade is not ready for release. Buyer payment must be confirmed first." }, 409);
    }

    const { data: order, error: orderError } = await admin.from("p2p_orders")
      .select("id,user_id,order_type,pair,remaining_amount")
      .eq("id", trade.order_id)
      .maybeSingle();
    if (orderError) throw orderError;
    if (!order) return json({ success: false, error: "P2P order linked to this trade was not found." }, 404);

    const orderType = String(order.order_type || "").toLowerCase();
    if ((orderType === "sell" && String(order.user_id) !== String(trade.seller_id)) ||
        (orderType === "buy" && String(order.user_id) !== String(trade.buyer_id))) {
      return json({ success: false, error: "Trade participants do not match the owner of the linked P2P order." }, 409);
    }

    const currency = String(order.pair || "").split("_")[0].toUpperCase();
    if (!["TON", "USDT"].includes(currency)) return json({ success: false, error: "Unsupported P2P release currency." }, 400);

    const configuredMain = normalizeTonAddress(MAIN_WALLET_ADDRESS);
    const expectedMain = normalizeTonAddress(EXPECTED_MAIN_WALLET);
    if (!configuredMain || configuredMain !== expectedMain) {
      return json({ success: false, error: "P2P release blocked: BICYCLE_MAIN_WALLET_ADDRESS is not the verified Bicycle main-wallet address." }, 503);
    }

    const amount = Number(trade.amount);
    if (!Number.isFinite(amount) || amount <= 0) return json({ success: false, error: "Invalid P2P trade amount." }, 400);
    const decimals = currency === "TON" ? 9 : 6;
    const scale = currency === "TON" ? 1_000_000_000 : 1_000_000;
    const rawAmount = Math.round(amount * scale);
    if (!Number.isSafeInteger(rawAmount) || Math.abs(amount * scale - rawAmount) > 1e-6) {
      return json({ success: false, error: "Trade amount exceeds supported " + currency + " precision." }, 400);
    }

    const { data: lockAmount, error: lockError } = await admin.rpc("get_p2p_locked_balance", {
      p_user_id: trade.seller_id,
      p_currency: currency,
    });
    if (lockError) throw lockError;
    if (Number(lockAmount || 0) + 1e-9 < amount) {
      return json({ success: false, error: "The seller's P2P-locked balance does not cover this trade amount." }, 409);
    }

    const totalLocked = Math.max(0, Number(lockAmount || 0));
    const sourceBalance = await liveSourceBalance(currency, sellerAddress);
    const tonFeeReserve = currency === "TON" ? 0.05 : 0;
    if (sourceBalance + 1e-9 < totalLocked + tonFeeReserve) {
      return json({
        success: false,
        error: "Seller wallet balance does not cover all existing P2P locks plus the TON network-fee reserve. No Bicycle sweep was submitted.",
        currency,
        blockchain_balance: sourceBalance,
        p2p_locked_balance: totalLocked,
        ton_fee_reserve: tonFeeReserve,
        requested_trade_amount: amount,
      }, 409);
    }

    const { data: wallets, error: walletsError } = await admin.from("bicycle_deposit_addresses")
      .select("user_id,currency,address")
      .in("user_id", [trade.seller_id, trade.buyer_id])
      .eq("currency", currency);
    if (walletsError) throw walletsError;
    const sellerAddress = String((wallets || []).find((x: any) => String(x.user_id) === String(trade.seller_id))?.address || "").trim();
    const buyerAddress = String((wallets || []).find((x: any) => String(x.user_id) === String(trade.buyer_id))?.address || "").trim();
    const validAddress = (value: string) => /^(?:[A-Za-z0-9_-]{48}|-1:[0-9a-fA-F]{64}|0:[0-9a-fA-F]{64})$/.test(value);
    if (!validAddress(sellerAddress)) return json({ success: false, error: "Seller has no valid registered " + currency + " source address." }, 409);
    if (!validAddress(buyerAddress)) return json({ success: false, error: "Buyer has no valid registered " + currency + " destination address." }, 409);
    if (sellerAddress === buyerAddress) return json({ success: false, error: "Seller and buyer wallet addresses are identical." }, 409);

    const [{ data: globalPolicy, error: globalPolicyError }, { data: userPolicy, error: userPolicyError }] = await Promise.all([
      admin.from("admin_wallet_policy").select("p2p_release_fee_percent,p2p_release_fixed_ton,p2p_release_fixed_usdt").eq("id", true).maybeSingle(),
      admin.from("admin_user_wallet_policy").select("p2p_release_fee_percent,p2p_release_fixed_ton,p2p_release_fixed_usdt").eq("user_id", trade.seller_id).maybeSingle(),
    ]);
    if (globalPolicyError || userPolicyError) throw globalPolicyError || userPolicyError;
    const feePercent = Number(userPolicy?.p2p_release_fee_percent ?? globalPolicy?.p2p_release_fee_percent ?? 0);
    const fixedFee = Number(currency === "TON"
      ? (userPolicy?.p2p_release_fixed_ton ?? globalPolicy?.p2p_release_fixed_ton ?? 0)
      : (userPolicy?.p2p_release_fixed_usdt ?? globalPolicy?.p2p_release_fixed_usdt ?? 0));
    if (!Number.isFinite(feePercent) || feePercent < 0 || feePercent > 100 || !Number.isFinite(fixedFee) || fixedFee < 0) {
      return json({ success: false, error: "Invalid P2P release fee configuration." }, 503);
    }
    const feeAmount = Math.round((amount * feePercent / 100 + fixedFee) * scale) / scale;
    const payoutAmount = Math.round((amount - feeAmount) * scale) / scale;
    if (feeAmount < 0 || payoutAmount <= 0) return json({ success: false, error: "P2P release fee leaves no positive buyer payout." }, 400);

    const requestId = crypto.randomUUID();
    const stage1QueryId = "p2p-" + requestId + "-seller-to-main";
    const stage2QueryId = "p2p-" + requestId + "-main-to-buyer";
    const { data: request, error: createError } = await admin.from("p2p_release_requests").insert({
      trade_id: tradeId,
      seller_id: trade.seller_id,
      buyer_id: trade.buyer_id,
      currency,
      amount,
      fee_percent: feePercent,
      fee_amount: feeAmount,
      payout_amount: payoutAmount,
      seller_source_address: sellerAddress,
      buyer_destination_address: buyerAddress,
      stage1_query_id: stage1QueryId,
      stage2_query_id: stage2QueryId,
      status: "processing_stage1",
    }).select("*").single();

    if (createError) {
      if (createError.code === "23505") {
        const duplicate = await getExisting(tradeId, auth.user.id);
        if (duplicate) return json({ success: duplicate.status === "completed", already_submitted: true, retry_allowed: false, ...duplicate });
      }
      throw createError;
    }

    let stage1: any;
    try {
      stage1 = await bicyclePost("/v1/admin/sweep-to-main", {
        source_address: sellerAddress,
        currency,
        amount: amountString(amount, currency),
        query_id: stage1QueryId,
      });
      const hash = messageHash(stage1);
      if (!acknowledged(stage1)) {
        const rejected = stage1?.success === false || stage1?.submitted === false;
        const status = rejected ? "failed" : "broadcast_unknown";
        const message = String(stage1?.error || stage1?.message || "Bicycle did not confirm the seller-to-main broadcast with a message hash.");
        await admin.from("p2p_release_requests").update({
          stage1_status: status,
          stage1_response: stage1,
          stage1_message_hash: hash,
          stage1_error: message,
          stage1_at: new Date().toISOString(),
          status: status === "failed" ? "stage1_failed" : "stage1_broadcast_unknown",
          updated_at: new Date().toISOString(),
        }).eq("id", request.id);
        return json({ success: false, status: status === "failed" ? "stage1_failed" : "stage1_broadcast_unknown", stage1_status: status, stage1_response: stage1, error: message, retry_allowed: false }, 502);
      }
      const { error: stage1SaveError } = await admin.from("p2p_release_requests").update({
        stage1_status: "broadcast",
        stage1_response: stage1,
        stage1_message_hash: hash,
        stage1_at: new Date().toISOString(),
        status: "processing_stage2",
        updated_at: new Date().toISOString(),
      }).eq("id", request.id);
      if (stage1SaveError) throw stage1SaveError;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const status = isExplicitReject(error) ? "failed" : "broadcast_unknown";
      await admin.from("p2p_release_requests").update({
        stage1_status: status,
        stage1_error: message,
        stage1_at: new Date().toISOString(),
        status: status === "failed" ? "stage1_failed" : "stage1_broadcast_unknown",
        updated_at: new Date().toISOString(),
      }).eq("id", request.id);
      return json({ success: false, status: status === "failed" ? "stage1_failed" : "stage1_broadcast_unknown", stage1_status: status, error: message, retry_allowed: false, query_id: stage1QueryId }, 502);
    }

    let stage2: any;
    try {
      const endpoint = currency === "USDT" ? "/v1/withdrawal/direct-usdt" : "/v1/withdrawal/direct-ton";
      stage2 = await bicyclePost(endpoint, {
        query_id: stage2QueryId,
        currency,
        amount: amountString(payoutAmount, currency),
        destination: buyerAddress,
      });
      const hash = messageHash(stage2);
      if (!acknowledged(stage2)) {
        const rejected = stage2?.success === false || stage2?.submitted === false;
        const status = rejected ? "failed" : "broadcast_unknown";
        const message = String(stage2?.error || stage2?.message || "Bicycle did not confirm the main-to-buyer broadcast with a message hash.");
        await admin.from("p2p_release_requests").update({
          stage2_status: status,
          stage2_response: stage2,
          stage2_message_hash: hash,
          stage2_error: message,
          stage2_at: new Date().toISOString(),
          status: status === "failed" ? "stage1_broadcast_stage2_failed" : "stage2_broadcast_unknown",
          updated_at: new Date().toISOString(),
        }).eq("id", request.id);
        return json({
          success: false,
          status: status === "failed" ? "stage1_broadcast_stage2_failed" : "stage2_broadcast_unknown",
          stage1_status: "broadcast",
          stage1_message_hash: request.stage1_message_hash || messageHash(stage1),
          stage2_status: status,
          stage2_response: stage2,
          error: message,
          retry_allowed: false,
        }, 502);
      }

      const { error: stage2SaveError } = await admin.from("p2p_release_requests").update({
        stage2_status: "broadcast",
        stage2_response: stage2,
        stage2_message_hash: hash,
        stage2_at: new Date().toISOString(),
        status: "stage2_broadcast_db_sync",
        updated_at: new Date().toISOString(),
      }).eq("id", request.id);
      if (stage2SaveError) throw stage2SaveError;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const status = isExplicitReject(error) ? "failed" : "broadcast_unknown";
      await admin.from("p2p_release_requests").update({
        stage2_status: status,
        stage2_error: message,
        stage2_at: new Date().toISOString(),
        status: status === "failed" ? "stage1_broadcast_stage2_failed" : "stage2_broadcast_unknown",
        updated_at: new Date().toISOString(),
      }).eq("id", request.id);
      return json({
        success: false,
        status: status === "failed" ? "stage1_broadcast_stage2_failed" : "stage2_broadcast_unknown",
        stage1_status: "broadcast",
        stage2_status: status,
        error: message,
        retry_allowed: false,
        query_id: stage2QueryId,
      }, 502);
    }

    const { error: tradeUpdateError } = await admin.from("p2p_trades")
      .update({ status: "completed", updated_at: new Date().toISOString() })
      .eq("id", tradeId)
      .eq("seller_id", auth.user.id)
      .eq("status", "payment_sent")
      .eq("payment_confirmed", true);
    if (tradeUpdateError) {
      await admin.from("p2p_release_requests").update({
        status: "stage2_broadcast_db_sync_error",
        stage2_error: "Both broadcasts were acknowledged, but the trade status update failed: " + tradeUpdateError.message,
        updated_at: new Date().toISOString(),
      }).eq("id", request.id);
      return json({ success: false, status: "stage2_broadcast_db_sync_error", stage1_status: "broadcast", stage2_status: "broadcast", stage1_message_hash: messageHash(stage1), stage2_message_hash: messageHash(stage2), error: tradeUpdateError.message, retry_allowed: false }, 500);
    }

    const remaining = Number(order.remaining_amount ?? 0);
    const { error: orderUpdateError } = await admin.from("p2p_orders")
      .update({ status: remaining <= 0 ? "completed" : "open", updated_at: new Date().toISOString() })
      .eq("id", order.id);
    if (orderUpdateError) {
      await admin.from("p2p_release_requests").update({
        status: "completed_order_sync_error",
        stage2_error: "Both broadcasts succeeded and the trade was completed, but order status update failed: " + orderUpdateError.message,
        updated_at: new Date().toISOString(),
      }).eq("id", request.id);
      return json({ success: false, status: "completed_order_sync_error", stage1_status: "broadcast", stage2_status: "broadcast", stage1_message_hash: messageHash(stage1), stage2_message_hash: messageHash(stage2), error: orderUpdateError.message, retry_allowed: false }, 500);
    }

    const { data: completed, error: completeSaveError } = await admin.from("p2p_release_requests")
      .update({
        stage2_status: "broadcast",
        status: "completed",
        stage2_response: stage2,
        stage2_message_hash: messageHash(stage2),
        updated_at: new Date().toISOString(),
      })
      .eq("id", request.id)
      .select("*")
      .single();
    if (completeSaveError) {
      return json({ success: false, status: "stage2_broadcast_db_sync_error", stage1_status: "broadcast", stage2_status: "broadcast", stage1_message_hash: messageHash(stage1), stage2_message_hash: messageHash(stage2), error: completeSaveError.message, retry_allowed: false }, 500);
    }

    return json({
      success: true,
      submitted: true,
      status: "completed",
      confirmation_status: "broadcast",
      trade_id: tradeId,
      currency,
      amount,
      fee_amount: feeAmount,
      payout_amount: payoutAmount,
      stage1_status: "broadcast",
      stage1_message_hash: messageHash(stage1),
      stage1_tonviewer_url: viewerUrl(messageHash(stage1)),
      stage2_status: "broadcast",
      message_hash: messageHash(stage2),
      stage2_message_hash: messageHash(stage2),
      tonviewer_url: viewerUrl(messageHash(stage2)),
      transaction_hash: null,
      release: completed,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[p2p-release] request failed", message);
    return json({ success: false, error: message }, 500);
  }
});