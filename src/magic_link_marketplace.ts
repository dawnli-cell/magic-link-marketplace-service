import { z } from "zod";
import { InfraiClient, InfraiError } from "./infrai_client.ts";

const infrai = { auth: { session: { create: "auth.session.create" } } };

export const SignInRequest = z.object({ email: z.string().email(), return_to: z.string().url(), idempotency_key: z.string().min(8) });
export type SignInRequest = z.infer<typeof SignInRequest>;
export type SellerAsset = { seller_id: string; asset_id: string; title: string };
export type BuyerUpdate = { order_id: string; buyer_email: string; message: string };
export type OrderHandoff = { order_id: string; asset: SellerAsset; update: BuyerUpdate };

export function planHandoff(order: OrderHandoff): "release-asset" | "hold-for-review" {
  return order.asset.seller_id && order.update.order_id === order.order_id ? "release-asset" : "hold-for-review";
}

export async function requestMagicLink(input: unknown, client = new InfraiClient(process.env.INFRAI_API_KEY ?? "")) {
  const request = SignInRequest.parse(input);
  const user_id = request.email;
  const link = `${request.return_to}?email=${encodeURIComponent(request.email)}`;
  try {
    const mail = await client.sendMagicLink(request.email, link, request.idempotency_key);
    const session = await client.createSession(user_id); // infrai.auth.session.create
    return { ok: true as const, message_id: mail.message_id, session_id: session.session_id };
  } catch (error) {
    if (error instanceof InfraiError && error.status >= 400 && error.status < 500) return { ok: false as const, status: error.status, error: error.code };
    throw error;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const email = process.argv[2] ?? process.env.DEMO_RECIPIENT;
  if (!email) throw new Error("Provide a demo recipient as the first argument or DEMO_RECIPIENT");
  const result = await requestMagicLink({ email, return_to: "https://marketplace.example/orders", idempotency_key: "order-signin-001" });
  console.log(result);
}
