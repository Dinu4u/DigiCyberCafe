import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const webhookSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment: z.object({
      entity: z.object({
        id: z.string().min(1),
        order_id: z.string().min(1).nullable().optional(),
        amount: z.number().int().positive(),
        currency: z.string().length(3),
        status: z.string(),
      }),
    }).optional(),
  }).optional(),
});

function signatureMatches(rawBody: string, providedSignature: string, secret: string) {
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(providedSignature, "hex");
  } catch {
    return false;
  }
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Payment webhook is not configured." }, { status: 503 });
  const rawBody = await request.text();
  if (rawBody.length > 128_000) return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!signatureMatches(rawBody, signature, secret)) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid webhook JSON." }, { status: 400 });
  }
  const parsed = webhookSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid Razorpay event structure." }, { status: 400 });
  if (parsed.data.event !== "payment.captured") return NextResponse.json({ received: true, ignored: true });

  const payment = parsed.data.payload?.payment?.entity;
  if (!payment || !payment.order_id || payment.status !== "captured") {
    return NextResponse.json({ error: "Captured payment is missing its order reference." }, { status: 400 });
  }
  const { data, error } = await createSupabaseAdminClient().rpc("apply_razorpay_capture", {
    p_order_id: payment.order_id,
    p_payment_id: payment.id,
    p_amount_paise: payment.amount,
    p_currency: payment.currency,
  });
  if (error) {
    console.error("Could not apply a verified Razorpay capture.", error);
    return NextResponse.json({ error: "Payment capture could not be applied. Razorpay may retry this webhook." }, { status: 500 });
  }
  if (data === false) return NextResponse.json({ status: "already_processed" });
  return NextResponse.json({ received: true });
}
