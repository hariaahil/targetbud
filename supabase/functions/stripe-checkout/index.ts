import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}
function secretKey() {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try { const parsed = JSON.parse(raw); if (parsed.default) return parsed.default; } catch { /* legacy fallback */ }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const serviceKey = secretKey();
const stripeKey = Deno.env.get("STRIPE_SECRET_KEY") || "";

async function dbRequest(path: string, method = "GET", body?: unknown, prefer = "") {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Database request failed (${response.status}): ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}
const safe = (value: unknown, max = 180) => String(value ?? "").trim().slice(0, max);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!supabaseUrl || !serviceKey) return json({ error: "Checkout service is not configured." }, 503);
  if (!stripeKey.startsWith("sk_test_")) return json({ error: "Stripe sandbox is not configured. Live payments are intentionally disabled." }, 503);

  let orderId: string | null = null;
  try {
    const body = await req.json();
    const storeSlug = safe(body.storeSlug, 60).toLowerCase();
    const customer = body.customer || {};
    const email = safe(customer.email, 254).toLowerCase();
    const name = safe(customer.name, 120);
    const items = Array.isArray(body.items) ? body.items : [];
    if (!storeSlug || !email.includes("@") || !name || items.length < 1 || items.length > 20) {
      return json({ error: "Enter your name, a valid email and at least one basket item." }, 400);
    }
    const storeRows = await dbRequest(`stores?select=id,tenant_id,name,slug,currency,status&slug=eq.${encodeURIComponent(storeSlug)}&status=eq.published&limit=1`);
    const store = storeRows?.[0];
    if (!store) return json({ error: "This store is not available for checkout." }, 404);
    const currency = String(store.currency || "GBP").trim().toLowerCase();
    if (!["gbp", "eur", "usd", "inr"].includes(currency)) return json({ error: "This store currency is not supported yet." }, 400);

    const productRows = await dbRequest(`products?select=id,title,description,tenant_id,store_id,status&store_id=eq.${store.id}&tenant_id=eq.${store.tenant_id}&status=eq.active`);
    const productIds = productRows.map((p: any) => p.id);
    if (!productIds.length) return json({ error: "This store has no items available." }, 400);
    const variantRows = await dbRequest(`product_variants?select=id,product_id,title,sku,price_minor,is_default&product_id=in.(${productIds.join(",")})`);
    const productById = new Map(productRows.map((p: any) => [p.id, p]));
    const variantById = new Map(variantRows.map((v: any) => [v.id, v]));
    const normalized = [];
    const seen = new Set<string>();
    for (const raw of items) {
      const variantId = safe(raw.variantId, 64);
      const quantity = Number(raw.quantity);
      const variant = variantById.get(variantId);
      if (!variant || seen.has(variantId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        return json({ error: "Your basket contains an invalid item or quantity. Refresh and try again." }, 400);
      }
      seen.add(variantId);
      const product = productById.get(variant.product_id);
      const price = Number(variant.price_minor);
      if (!Number.isSafeInteger(price) || price < 0) return json({ error: "An item has an invalid price." }, 400);
      normalized.push({ product, variant, quantity, total: price * quantity });
    }
    const total = normalized.reduce((sum, item) => sum + item.total, 0);
    if (!Number.isSafeInteger(total) || total <= 0 || total > 10_000_000) return json({ error: "Basket total is outside the allowed range." }, 400);

    const orderNumber = Date.now() * 1000 + Math.floor(Math.random() * 1000);
    const address = {
      name, email, phone: safe(customer.phone, 40), line1: safe(customer.address, 180),
      city: safe(customer.city, 100), postal_code: safe(customer.postcode, 24),
      country: safe(customer.country, 2).toUpperCase() || "GB",
    };
    const created = await dbRequest("orders", "POST", {
      tenant_id: store.tenant_id, store_id: store.id, order_number: orderNumber,
      status: "pending", payment_status: "pending", fulfillment_status: "unfulfilled",
      currency: currency.toUpperCase(), subtotal_minor: total, discount_minor: 0,
      shipping_minor: 0, tax_minor: 0, total_minor: total,
      shipping_address_snapshot: address, billing_address_snapshot: address,
      notes: "Created through SiteForge Stripe sandbox checkout.",
    }, "return=representation");
    orderId = created?.[0]?.id;
    if (!orderId) throw new Error("Could not create the order.");
    const orderItems = normalized.map(item => ({
      tenant_id: store.tenant_id, order_id: orderId, product_id: item.product.id,
      variant_id: item.variant.id, product_title_snapshot: item.product.title,
      variant_title_snapshot: item.variant.title || "Default", sku_snapshot: item.variant.sku || null,
      quantity: item.quantity, unit_price_minor: Number(item.variant.price_minor), total_minor: item.total,
    }));
    await dbRequest("order_items", "POST", orderItems, "return=minimal");

    const form = new URLSearchParams();
    form.set("mode", "payment");
    form.set("success_url", `https://siteforge.targetbud.com/site/${encodeURIComponent(store.slug)}?payment=success`);
    form.set("cancel_url", `https://siteforge.targetbud.com/site/${encodeURIComponent(store.slug)}?payment=cancelled`);
    form.set("customer_email", email);
    form.set("client_reference_id", orderId);
    form.set("billing_address_collection", "required");
    form.set("metadata[order_id]", orderId);
    form.set("metadata[tenant_id]", store.tenant_id);
    form.set("metadata[store_id]", store.id);
    normalized.forEach((item, index) => {
      form.set(`line_items[${index}][price_data][currency]`, currency);
      form.set(`line_items[${index}][price_data][unit_amount]`, String(item.variant.price_minor));
      form.set(`line_items[${index}][price_data][product_data][name]`, safe(item.product.title, 120));
      form.set(`line_items[${index}][quantity]`, String(item.quantity));
    });
    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${stripeKey}`, "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": `siteforge-${orderId}` },
      body: form,
    });
    const session = await stripeResponse.json();
    if (!stripeResponse.ok || !session.url) throw new Error(session.error?.message || "Stripe could not start checkout.");
    await dbRequest("payment_transactions", "POST", {
      tenant_id: store.tenant_id, order_id: orderId, provider: "stripe",
      provider_order_id: session.id, status: "pending", amount_minor: total,
      currency: currency.toUpperCase(), idempotency_key: `checkout-${orderId}`,
      provider_payload: { checkout_session_id: session.id, mode: "test" },
    }, "return=minimal");
    return json({ url: session.url, orderNumber });
  } catch (error) {
    if (orderId) {
      try { await dbRequest(`orders?id=eq.${orderId}`, "PATCH", { status: "cancelled", payment_status: "failed" }, "return=minimal"); } catch { /* retain original error */ }
    }
    return json({ error: error instanceof Error ? error.message : "Checkout could not be started." }, 400);
  }
});
