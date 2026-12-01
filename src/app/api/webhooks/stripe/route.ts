import type Stripe from "stripe";
import { db } from "@/lib/db";
import { getStripe, getStripeWebhookSecret } from "@/lib/stripe";
import { sendPurchaseReceiptEmail } from "@/lib/email";
import { notifyAdmins } from "@/lib/notify";
import { getBaseUrl } from "@/lib/url";
import { formatPrice } from "@/lib/utils";
import { upsertFromStripe } from "@/lib/billing";

/** Webhook de Stripe: confirma compras y reembolsos. URL: /api/webhooks/stripe */
export async function POST(req: Request) {
  const [stripe, secret] = await Promise.all([getStripe(), getStripeWebhookSecret()]);
  if (!stripe || !secret) return new Response("Stripe no configurado", { status: 503 });

  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, req.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return new Response("Firma no válida", { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode === "subscription") {
        // Alta de un plan de almacenamiento
        const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
        if (subId) {
          await upsertFromStripe(await stripe.subscriptions.retrieve(subId));
          const userId = session.metadata?.userId;
          const user = userId ? await db.user.findUnique({ where: { id: userId } }) : null;
          await notifyAdmins(`💾 Nueva suscripción de almacenamiento${user ? ` de @${user.username}` : ""}`);
        }
        break;
      }
      if (session.payment_status !== "paid") break;
      const purchase = await db.purchase.findUnique({
        where: { stripeSessionId: session.id },
        include: { app: true, user: true },
      });
      if (!purchase || purchase.status === "PAID") break;
      await db.purchase.update({ where: { id: purchase.id }, data: { status: "PAID" } });
      const amount = formatPrice(purchase.amountCents, purchase.currency);
      const to = purchase.user.email ?? session.customer_details?.email;
      if (to) await sendPurchaseReceiptEmail(to, purchase.app.name, amount, `${await getBaseUrl()}/apps/${purchase.app.slug}`);
      await notifyAdmins(`💰 Venta: **${purchase.app.name}** (${amount}) a @${purchase.user.username}`);
      break;
    }
    case "checkout.session.expired": {
      const session = event.data.object as Stripe.Checkout.Session;
      await db.purchase.deleteMany({ where: { stripeSessionId: session.id, status: "PENDING" } });
      break;
    }
    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      if (!pi) break;
      const sessions = await stripe.checkout.sessions.list({ payment_intent: pi, limit: 1 });
      const sessionId = sessions.data[0]?.id;
      if (sessionId) await db.purchase.updateMany({ where: { stripeSessionId: sessionId }, data: { status: "REFUNDED" } });
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      await upsertFromStripe(event.data.object as Stripe.Subscription);
      break;
    }
    case "account.updated": {
      const account = event.data.object as Stripe.Account;
      await db.user.updateMany({ where: { stripeAccountId: account.id }, data: { stripeChargesEnabled: Boolean(account.charges_enabled) } });
      break;
    }
  }
  return Response.json({ received: true });
}
