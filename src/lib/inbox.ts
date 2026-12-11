// Reads an incoming email and pulls out what sales needs. Rule-based, so capture
// works without any external service.
import { ALLOY_CODES, PRODUCTS } from "./catalog";
import type { Customer, Inquiry } from "./types";

export function categorise(
  input: { from: string; email: string; subject: string; body: string }, customers: Customer[],
): Pick<Inquiry, "category" | "alloy" | "product" | "qtyKg" | "urgency"> & { customerId?: string } {
  const text = `${input.subject}\n${input.body}`;
  const lower = text.toLowerCase();
  const customer = customers.find(
    (c) => c.name.toLowerCase() === input.from.trim().toLowerCase() || c.email.toLowerCase() === input.email.trim().toLowerCase());

  // Longest codes first so CuZn39Pb3 is not read as CuZn39Pb2.
  const alloy = [...ALLOY_CODES].sort((a, b) => b.length - a.length)
    .find((a) => new RegExp(`\\b${a}\\b`, "i").test(text)) ?? "Not stated";
  const product =
    PRODUCTS.find((p) => lower.includes(p.toLowerCase())) ??
    (/\bhex/.test(lower) ? "Hex Rod" : /\bflat/.test(lower) ? "Flat Bar" : /\bround|\brod/.test(lower) ? "Round Rod" : /profile|section/.test(lower) ? "Profile" : "Not stated");

  const weight = lower.match(/([\d,]+(?:\.\d+)?)\s*(kgs?\b|mt\b|tonnes?\b|tons?\b|t\b)/);
  const qtyKg = weight ? Math.round(Number(weight[1].replace(/,/g, "")) * (weight[2].startsWith("kg") ? 1 : 1000)) : 0;

  const urgency = /urgent|immediately|asap|line (is )?stopp|this week/.test(lower) ? "High"
    : /no rush|next quarter|for reference|budgetary/.test(lower) ? "Low" : "Medium";

  const category = /quot|price|rate\b/.test(lower) ? "Quotation"
    : /follow(ing)?[ -]?up|reminder|any update/.test(lower) ? "Follow-Up"
    : customer ? "Existing Customer" : "New Inquiry";

  return { customerId: customer?.id, alloy, product, qtyKg, urgency, category };
}

export function templateDraft(i: Pick<Inquiry, "thread" | "alloy" | "product">): string {
  const name = i.thread[0]?.by.split(" ")[0] ?? "Sir/Madam";
  const what = i.alloy === "Not stated" ? "copper alloy extrusions" : `${i.alloy} ${i.product === "Not stated" ? "products" : `${i.product}s`}`;
  return `Dear ${name},\n\nThank you for your inquiry. We manufacture ${what} across a wide range of sizes. Please share your required dimensions and delivery location so we can prepare a detailed response.\n\nRegards,\nSales Team, Rajhans Metals`;
}

export const mentionsPrice = (text: string) => /₹|\brs\.?\s*\d|\binr\b|\busd\b|\$\s*\d|per\s*kg|\/\s*kg/i.test(text);
