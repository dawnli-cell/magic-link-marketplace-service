import assert from "node:assert/strict";
import { planHandoff, SignInRequest } from "./magic_link_marketplace.ts";

const order = { order_id: "ord-7", asset: { seller_id: "seller-2", asset_id: "asset-3", title: "Field guide" }, update: { order_id: "ord-7", buyer_email: "buyer@example.com", message: "Ready" } };
assert.equal(planHandoff(order), "release-asset");
assert.equal(planHandoff({ ...order, update: { ...order.update, order_id: "ord-8" } }), "hold-for-review");
assert.equal(SignInRequest.safeParse({ email: "bad", return_to: "https://marketplace.example", idempotency_key: "abcdefgh" }).success, false);
console.log("handoff decision and request boundary passed");
