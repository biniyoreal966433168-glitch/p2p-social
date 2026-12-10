import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const BICYCLE_URL = URL + "/functions/v1/bicycle-api";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Unauthorized" }, 401);

    const client = createClient(URL, ANON_KEY, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: auth, error: authError } = await client.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "Invalid or expired session" }, 401);

    const body = await req.json();
    const action = String(body?.action || "");
    if (body?.user_id && String(body.user_id) !== auth.user.id) {
      return json({ error: "User ID does not match authenticated session" }, 403);
    }

    if (action === "create_buy_order") {
      const currency = String(body.currency || "").toUpperCase();
      if (!["TON", "USDT"].includes(currency)) return json({ error: "Unsupported currency" }, 400);
      const featureKey = currency === "TON" ? "ton_p2p_market" : "usdt_p2p_market";
      const { data: featureAccess, error: featureError } = await client.rpc("get_my_feature_access");
      if (featureError) return json({ error: "Could not verify market access" }, 503);
      if ((featureAccess || []).some((item: any) => item.feature_key === featureKey && item.locked === true)) {
        return json({ error: currency + " P2P market is temporarily locked by the administrator.", feature_locked: true, feature_key: featureKey }, 423);
      }
      const amount = Number(body.amount);
      const price = Number(body.price);
      const paymentMethods = (Array.isArray(body.payment_method) ? body.payment_method : String(body.payment_method || "").split(",")).map((value: unknown) => String(value || "").trim()).filter(Boolean).filter((value: string, index: number, all: string[]) => all.indexOf(value) === index);
      if (paymentMethods.length > 10) return json({ error: "You can select up to 10 payment methods." }, 400);
      if (!["TON", "USDT"].includes(currency)) return json({ error: "Unsupported currency" }, 400);
      if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(price) || price <= 0 || !paymentMethods.length) {
        return json({ error: "Enter a valid amount, price, and payment method" }, 400);
      }
      const response = await fetch(BICYCLE_URL, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          apikey: ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "create_buy_order",
          query_id: String(body.query_id || crypto.randomUUID()),
          user_id: auth.user.id,
          currency,
          amount,
          price,
          payment_method: paymentMethods.join(", "),
          trading_pair: String(body.trading_pair || (currency + "_ETB")).toUpperCase(),
          payment_time_limit: body.payment_time_limit,
          min_amount: body.min_amount,
          max_amount: body.max_amount,
          eligibility: body.eligibility,
        }),
      });
      const raw = await response.text();
      let result: any;
      try { result = raw ? JSON.parse(raw) : {}; } catch { result = { error: raw }; }
      return json(result, response.status);
    }

    if (action === "create_sell_order") {
      const currency = String(body.currency || "").toUpperCase();
      if (!["TON", "USDT"].includes(currency)) return json({ error: "Unsupported currency" }, 400);
      const featureKey = currency === "TON" ? "ton_p2p_market" : "usdt_p2p_market";
      const { data: featureAccess, error: featureError } = await client.rpc("get_my_feature_access");
      if (featureError) return json({ error: "Could not verify market access" }, 503);
      if ((featureAccess || []).some((item: any) => item.feature_key === featureKey && item.locked === true)) {
        return json({ error: currency + " P2P market is temporarily locked by the administrator.", feature_locked: true, feature_key: featureKey }, 423);
      }
      const response = await fetch(BICYCLE_URL, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          apikey: ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "create_sell_order",
          query_id: String(body.query_id || crypto.randomUUID()),
          user_id: auth.user.id,
          currency: body.currency,
          amount: body.amount,
          price: body.price,
          payment_method: body.payment_method,
          trading_pair: body.trading_pair,
          country_code: body.country_code,
          fiat_currency: body.fiat_currency,
          payment_time_limit: body.payment_time_limit,
          min_amount: body.min_amount,
          max_amount: body.max_amount,
          eligibility: body.eligibility,
        }),
      });
      const raw = await response.text();
      let result: any;
      try { result = raw ? JSON.parse(raw) : {}; } catch { result = { error: raw }; }
      return json(result, response.status);
    }

    if (action === "cancel_order") {
      const orderId = Number(body.order_id);
      if (!Number.isSafeInteger(orderId) || orderId <= 0) return json({ error: "Invalid order ID" }, 400);
      const { data, error } = await client.rpc("cancel_p2p_order", { p_order_id: orderId });
      if (error) return json({ error: error.message }, 400);
      return json(data || { success: true });
    }

    if (action === "complete_trade") {
      const tradeId = Number(body.trade_id);
      if (!Number.isSafeInteger(tradeId) || tradeId <= 0) return json({ error: "Invalid trade ID" }, 400);
      const { data, error } = await client.rpc("complete_p2p_trade", { p_trade_id: tradeId });
      if (error) return json({ error: error.message }, 400);
      return json(data);
    }

    return json({ error: "Unsupported action" }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected error" }, 500);
  }
});
