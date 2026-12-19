import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "stripe-signature, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function response(body: string, status = 200) { return new Response(body, { status, headers: { ...cors, "Content-Type": "text/plain" } }); }
function serviceKey() {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) { try { const value = JSON.parse(raw); if (value.default) return value.default; } catch { /* fallback */ } }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
async function dbPatch(path: string, body: unknown) {
  const key = serviceKey(), url = Deno.env.get("SUPABASE_URL") || "";
  const r = await fetch(`${url}/rest/v1/${path}`, { method: "PATCH", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Database update failed: ${r.status} ${(await r.text()).slice(0, 300)}`);
}
function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}
async function validSignature(payload: string, header: string, secret: string) {
  const parts = header.split(",").map(x => x.trim());
  const timestamp = parts.find(x => x.startsWith("t="))?.slice(2) || "";
  const signatures = parts.filter(x => x.startsWith("v1=")).map(x => x.slice(3));
  if (!timestamp || !signatures.length || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`)));
  const expected = [...digest].map(x => x.toString(16).padStart(2, "0")).join("");
  return signatures.some(value => constantTimeEqual(value, expected));
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return response("Method not allowed.", 405);
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
  if (!secret || !serviceKey()) return response("Webhook is not configured.", 503);
  const payload = await req.text();
  const signature = req.headers.get("stripe-signature") || "";
  if (!await validSignature(payload, signature, secret)) return response("Invalid signature.", 400);
  try {
    const event = JSON.parse(payload);
    if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
      const session = event.data?.object;
      if (session?.payment_status === "paid" || event.type.endsWith("async_payment_succeeded")) {
        const orderId = session.metadata?.order_id;
        const tenantId = session.metadata?.tenant_id;
        if (!orderId || !tenantId) return response("Missing order metadata.", 400);
        await dbPatch(`payment_transactions?provider=eq.stripe&provider_order_id=eq.${encodeURIComponent(session.id)}&tenant_id=eq.${tenantId}`, {
          status: "captured", provider_payment_id: typeof session.payment_intent === "string" ? session.payment_intent : null,
          provider_payload: { checkout_session_id: session.id, payment_status: session.payment_status, event_id: event.id },
        });
        await dbPatch(`orders?id=eq.${orderId}&tenant_id=eq.${tenantId}`, { payment_status: "paid", status: "confirmed" });
      }
    } else if (event.type === "checkout.session.async_payment_failed") {
      const session = event.data?.object;
      const orderId = session.metadata?.order_id, tenantId = session.metadata?.tenant_id;
      if (orderId && tenantId) {
        await dbPatch(`payment_transactions?provider=eq.stripe&provider_order_id=eq.${encodeURIComponent(session.id)}&tenant_id=eq.${tenantId}`, { status: "failed", provider_payload: { checkout_session_id: session.id, event_id: event.id } });
        await dbPatch(`orders?id=eq.${orderId}&tenant_id=eq.${tenantId}`, { payment_status: "failed" });
      }
    }
    return response("ok");
  } catch (error) {
    return response(error instanceof Error ? error.message : "Webhook processing failed.", 500);
  }
});
