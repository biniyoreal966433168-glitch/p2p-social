import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TONAPI_KEY = Deno.env.get("TONAPI_KEY") || "";
const PLATFORM_WALLET = "UQACkUS0J6lEIlo6iHWoAjxnUYoOOR4StNPVbTXDOt-Em1zl";
const USDT_MASTER = "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs";
const cors = {
  "Access-Control-Allow-Origin": "https://p2p-social.vercel.app",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

async function feePolicy(userId: string, currency: string) {
  const [{ data: global, error: ge }, { data: user, error: ue }] = await Promise.all([
    admin.from("admin_wallet_policy").select("p2p_create_fee_percent,p2p_create_fixed_ton,p2p_create_fixed_usdt").eq("id", true).maybeSingle(),
    admin.from("admin_user_wallet_policy").select("p2p_create_fee_percent,p2p_create_fixed_ton,p2p_create_fixed_usdt").eq("user_id", userId).maybeSingle(),
  ]);
  if (ge || ue) throw ge || ue;
  const percent = Number(user?.p2p_create_fee_percent ?? global?.p2p_create_fee_percent ?? 0);
  const fixed = Number(currency === "TON"
    ? (user?.p2p_create_fixed_ton ?? global?.p2p_create_fixed_ton ?? 0)
    : (user?.p2p_create_fixed_usdt ?? global?.p2p_create_fixed_usdt ?? 0));
  if (!Number.isFinite(percent) || percent < 0 || percent > 100 || !Number.isFinite(fixed) || fixed < 0) {
    throw new Error("Invalid P2P creation fee configuration.");
  }
  return { percent, fixed };
}

function scaleFor(currency: string) { return currency === "TON" ? 1_000_000_000 : 1_000_000; }
function decimalsFor(currency: string) { return currency === "TON" ? 9 : 6; }
function feeFor(orderAmount: number, currency: string, percent: number, fixed: number) {
  const scale = scaleFor(currency);
  return Math.round((orderAmount * percent / 100 + fixed) * scale) / scale;
}

async function tonapiEvents(wallet: string) {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (TONAPI_KEY) headers.Authorization = "Bearer " + TONAPI_KEY;
  const response = await fetch("https://tonapi.io/v2/accounts/" + encodeURIComponent(wallet) + "/events?limit=100", {
    headers, signal: AbortSignal.timeout(25000),
  });
  const raw = await response.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error("Invalid TON API event response."); }
  if (!response.ok) throw new Error(String(data?.error || data?.message || "TON API HTTP " + response.status));
  return Array.isArray(data.events) ? data.events : [];
}

function getActionTransfer(action: any, currency: string) {
  if (currency === "USDT") {
    const t = action?.JettonTransfer || action?.jetton_transfer || action?.jettonTransfer;
    if (!t) return null;
    return {
      sender: String(t.sender?.address || t.sender || ""),
      recipient: String(t.recipient?.address || t.recipient || ""),
      asset: String(t.jetton?.address || t.jetton || ""),
      rawAmount: String(t.amount || "0"),
    };
  }
  const t = action?.TonTransfer || action?.ton_transfer || action?.tonTransfer;
  if (!t) return null;
  return {
    sender: String(t.sender?.address || t.sender || ""),
    recipient: String(t.recipient?.address || t.recipient || ""),
    asset: "TON",
    rawAmount: String(t.amount || "0"),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ success: false, error: "Unauthorized" }, 401);
    const client = createClient(URL, ANON, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: auth, error: authError } = await client.auth.getUser(token);
    if (authError || !auth.user) return json({ success: false, error: "Invalid or expired session" }, 401);

    const body = await req.json();
    const action = String(body?.action || "quote");
    const currency = String(body?.currency || "USDT").toUpperCase();
    const orderAmount = Number(body?.order_amount);
    if (!["TON", "USDT"].includes(currency)) return json({ success: false, error: "Currency must be TON or USDT." }, 400);
    if (!Number.isFinite(orderAmount) || orderAmount <= 0) return json({ success: false, error: "Invalid order amount." }, 400);

    const policy = await feePolicy(auth.user.id, currency);
    const feeAmount = feeFor(orderAmount, currency, policy.percent, policy.fixed);
    const quote = {
      success: true,
      fee_type: "p2p_create_order",
      currency,
      fee_percent: policy.percent,
      fixed_fee: policy.fixed,
      order_amount: orderAmount,
      fee_amount: feeAmount,
      fee_raw: String(Math.round(feeAmount * scaleFor(currency))),
      wallet_address: null,
      platform_wallet: PLATFORM_WALLET,
      usdt_master: currency === "USDT" ? USDT_MASTER : null,
      fee_required: feeAmount > 0,
    };

    if (action === "quote") {
      const { data: wallet, error: walletError } = await admin.from("bicycle_deposit_addresses")
        .select("address").eq("user_id", auth.user.id).eq("currency", currency).maybeSingle();
      if (walletError) throw walletError;
      return json({ ...quote, wallet_address: wallet?.address || null });
    }

    if (action !== "verify") return json({ success: false, error: "Unsupported action." }, 400);
    if (feeAmount <= 0) return json({ success: false, verified: false, error: "No P2P creation fee is configured for this currency." }, 400);

    const walletAddress = String(body?.wallet_address || "").trim();
    const txHash = String(body?.transaction_hash || "").replace(/^0x/i, "").trim();
    const suppliedFee = Number(body?.fee_amount);
    if (!walletAddress || !/^[0-9a-f]{64}$/i.test(txHash) || !Number.isFinite(suppliedFee)) {
      return json({ success: false, verified: false, error: "wallet_address, a 64-character transaction_hash and fee_amount are required." }, 400);
    }
    const { data: savedWallet, error: savedWalletError } = await admin.from("bicycle_deposit_addresses")
      .select("address").eq("user_id", auth.user.id).eq("currency", currency).maybeSingle();
    if (savedWalletError) throw savedWalletError;
    if (!savedWallet?.address || String(savedWallet.address).trim() !== walletAddress) {
      return json({ success: false, verified: false, error: "Wallet address does not match your registered " + currency + " wallet." }, 403);
    }
    if (Math.abs(suppliedFee - feeAmount) > 0.5 / scaleFor(currency)) {
      return json({ success: false, verified: false, error: "Fee amount does not match the current P2P fee quote.", expected_fee: feeAmount, supplied_fee: suppliedFee }, 400);
    }

    const events = await tonapiEvents(walletAddress);
    let matched = false;
    let actualAmount = 0;
    for (const event of events) {
      const eventHash = String(event?.event_id || event?.transaction?.hash || event?.tx_hash || "").replace(/^0x/i, "").trim().toLowerCase();
      if (eventHash !== txHash.toLowerCase()) continue;
      for (const actionItem of (Array.isArray(event?.actions) ? event.actions : [])) {
        const transfer = getActionTransfer(actionItem, currency);
        if (!transfer) continue;
        if (transfer.sender !== walletAddress) {
          return json({ success: false, verified: false, error: "Sender does not match your registered wallet." }, 400);
        }
        if (transfer.recipient !== PLATFORM_WALLET) {
          return json({ success: false, verified: false, error: "Recipient does not match the P2P Social fee wallet." }, 400);
        }
        if (currency === "USDT" && transfer.asset !== USDT_MASTER) {
          return json({ success: false, verified: false, error: "Jetton is not the configured USDT asset." }, 400);
        }
        const raw = Number(transfer.rawAmount);
        if (!Number.isFinite(raw) || raw <= 0) return json({ success: false, verified: false, error: "Invalid on-chain fee amount." }, 400);
        actualAmount = raw / scaleFor(currency);
        if (Math.abs(actualAmount - feeAmount) > 0.5 / scaleFor(currency)) {
          return json({ success: false, verified: false, error: "On-chain fee amount does not match.", expected_fee: feeAmount, actual_amount: actualAmount }, 400);
        }
        matched = true;
        break;
      }
      if (matched) break;
    }
    if (!matched) return json({ success: false, verified: false, error: "Matching on-chain P2P creation fee transfer was not found." }, 404);

    const { data: inserted, error: insertError } = await admin.from("create_order_fee_payments").insert({
      user_id: auth.user.id,
      wallet_address: walletAddress,
      transaction_hash: txHash.toLowerCase(),
      order_amount: orderAmount,
      fee_amount: actualAmount,
      currency,
      status: "verified",
    }).select("id,user_id,wallet_address,transaction_hash,order_amount,fee_amount,currency,status,created_at").single();

    if (insertError) {
      if (insertError.code === "23505") {
        const { data: previous } = await admin.from("create_order_fee_payments")
          .select("id,user_id,wallet_address,transaction_hash,order_amount,fee_amount,currency,status,used_order_id")
          .eq("transaction_hash", txHash.toLowerCase()).maybeSingle();
        if (previous && previous.user_id === auth.user.id && previous.currency === currency &&
            Number(previous.order_amount) === orderAmount && Number(previous.fee_amount) === actualAmount) {
          return json({ success: true, verified: true, already_verified: true, fee_payment: previous });
        }
        return json({ success: false, verified: false, error: "Transaction hash has already been used." }, 409);
      }
      throw insertError;
    }
    return json({ success: true, verified: true, fee_payment: inserted, ...quote, fee_amount: actualAmount });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[p2p-fee] error", message);
    return json({ success: false, error: message }, 500);
  }
});