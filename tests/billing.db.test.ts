import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, enqueue, moveCredits } from "@/core/db";
import { handleEvent } from "@/server/stripe";
import { credits, newUser } from "./fakes";

let a: Awaited<ReturnType<typeof newUser>>, b: typeof a;
beforeAll(async () => { [a, b] = await Promise.all([newUser(), newUser()]); });
afterAll(async () => { await Promise.all([a.drop(), b.drop()]); });
const job = (n: number) => [{ type: "product_analyze" as const, target_id: crypto.randomUUID(), credits: n }];

describe("cloisonnement des espaces (RLS)", () => {
  it("un client ne lit que son espace", async () => {
    await admin().from("products").insert([{ workspace_id: a.ws, name: "A" }, { workspace_id: b.ws, name: "B" }]);
    expect((await a.client.from("products").select("name")).data).toEqual([{ name: "A" }]);
    expect((await a.client.from("workspaces").select("id")).data).toEqual([{ id: a.ws }]);
  });
  it.each(["jobs", "api_calls", "reports", "admin_log"])("la table interne %s est illisible", async (t) => expect((await a.client.from(t).select("*")).error).toBeTruthy());
  it("un client ne peut ni se créditer, ni devenir administrateur, ni écrire", async () => {
    expect((await a.client.from("workspaces").update({ credits: 99999 }).eq("id", a.ws)).error).toBeTruthy();
    expect((await a.client.from("profiles").update({ role: "admin" }).eq("id", a.userId)).error).toBeTruthy();
    expect((await a.client.from("products").insert({ workspace_id: a.ws, name: "X" })).error).toBeTruthy();
    for (const [f, p] of [["move_credits", { p_workspace: a.ws, p_delta: 500, p_reason: "x" }], ["admin_stats", {}], ["fail_job", { p_job: a.ws, p_error: "x" }], ["claim_job", { p_worker: "x" }]] as const) expect((await a.client.rpc(f, p)).error).toBeTruthy();
    expect(await credits(a.ws)).toBe(60);
  });
  it("les fichiers des autres sont inaccessibles", async () => {
    await admin().storage.from("media").upload(`${b.ws}/uploads/x.jpg`, Buffer.from("x"), { contentType: "image/jpeg" });
    expect((await a.client.storage.from("media").download(`${b.ws}/uploads/x.jpg`)).error).toBeTruthy();
    expect((await a.client.storage.from("media").upload(`${b.ws}/uploads/y.jpg`, Buffer.from("x"), { contentType: "image/jpeg" })).error).toBeTruthy();
    await admin().storage.from("media").remove([`${b.ws}/uploads/x.jpg`]);
  });
});

describe("crédits et file d'attente", () => {
  it("vingt débits simultanés ne dépassent jamais le solde", async () => {
    const r = await Promise.all(Array.from({ length: 20 }, () => moveCredits(b.ws, -7, "test")));
    expect(r.filter(Boolean)).toHaveLength(8);
    expect(await credits(b.ws)).toBe(4);
  });
  it("sans crédits, rien n'est mis en file", async () => {
    expect(await enqueue(b.ws, "test", job(5))).toBe("insufficient_credits");
    expect((await admin().from("jobs").select("id").eq("workspace_id", b.ws)).data).toEqual([]);
  });
  it("deux lancements du même élément n'en débitent qu'un", async () => {
    const j = job(10), before = await credits(a.ws), r = await Promise.all([enqueue(a.ws, "x", j), enqueue(a.ws, "x", j)]);
    expect(r.sort()).toEqual(["already_running", "ok"]);
    expect(await credits(a.ws)).toBe(before - 10);
    // Échec définitif : remboursé une seule fois, même si l'échec est signalé deux fois.
    const id = (await admin().from("jobs").select("id").eq("target_id", j[0]!.target_id).single()).data!.id;
    await admin().from("jobs").update({ status: "running" }).eq("id", id);
    await Promise.all([admin().rpc("fail_job", { p_job: id, p_error: "x" }), admin().rpc("fail_job", { p_job: id, p_error: "x" })]);
    expect(await credits(a.ws)).toBe(before);
  });
  it("un job abandonné par un worker mort repart, sans nouveau débit", async () => {
    const j = job(3);
    await enqueue(a.ws, "x", j);
    const before = await credits(a.ws), find = () => admin().from("jobs").select("status").eq("target_id", j[0]!.target_id).single();
    await admin().from("jobs").update({ status: "running", heartbeat_at: new Date(Date.now() - 300_000).toISOString() }).eq("target_id", j[0]!.target_id);
    await admin().rpc("requeue_stale_jobs");
    expect((await find()).data!.status).toBe("queued");
    expect(await credits(a.ws)).toBe(before);
    await admin().from("jobs").delete().eq("target_id", j[0]!.target_id);
  });
  it("un espace suspendu ne génère plus", async () => {
    await admin().from("workspaces").update({ suspended: true }).eq("id", b.ws);
    expect(await enqueue(b.ws, "x", job(1))).toBe("suspended");
  });
});

describe("compte administrateur", () => {
  it("génère sans crédits ni débit, et redevient normal si le rôle est retiré", async () => {
    const boss = await newUser(), role = (r: string) => admin().from("profiles").update({ role: r }).eq("id", boss.userId);
    try {
      await role("admin");
      expect(await enqueue(boss.ws, "x", job(5000))).toBe("ok");
      const { data: j } = await admin().from("jobs").select("id").eq("workspace_id", boss.ws).single();
      await admin().from("jobs").update({ status: "running" }).eq("id", j!.id);
      await admin().rpc("fail_job", { p_job: j!.id, p_error: "x" });
      expect(await credits(boss.ws)).toBe(60); // ni débit, ni remboursement indu
      expect((await boss.client.rpc("is_unlimited", { p_workspace: boss.ws })).error).toBeTruthy();
      await role("user");
      expect(await enqueue(boss.ws, "x", job(5000))).toBe("insufficient_credits");
    } finally { await boss.drop(); }
  });
});

describe("Stripe", () => {
  const meta = () => ({ workspace_id: a.ws, plan: "pro" });
  const invoice = (id: string, billing_reason: string) => ({ type: "invoice.paid", data: { object: { id, amount_paid: 7900, currency: "eur", billing_reason, parent: { subscription_details: { metadata: meta() } } } } }) as unknown as Stripe.Event;
  const sub = (type: string, id: string, status: string) => ({ type, data: { object: { id, status, metadata: meta(), items: { data: [{ current_period_end: 1_900_000_000 }] } } } }) as unknown as Stripe.Event;
  const plan = async () => (await admin().from("workspaces").select("plan").eq("id", a.ws).single()).data!.plan;

  it("refuse une signature falsifiée", () => {
    const s = new Stripe("sk_test_x"), body = JSON.stringify({ id: "evt_1", type: "invoice.paid", data: {} });
    const good = s.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_test" });
    expect(s.webhooks.constructEvent(body, good, "whsec_test").id).toBe("evt_1");
    expect(() => s.webhooks.constructEvent(body + " ", good, "whsec_test")).toThrow();
  });
  it("crédite une facture une seule fois, même rejouée", async () => {
    const before = await credits(a.ws), id = `in_${crypto.randomUUID()}`;
    await Promise.all([handleEvent(invoice(id, "subscription_create")), handleEvent(invoice(id, "subscription_create"))]).catch(() => {});
    await handleEvent(invoice(id, "subscription_create"));
    expect(await credits(a.ws)).toBe(before + 1300);
    expect((await admin().from("payments").select("id").eq("stripe_ref", id)).data).toHaveLength(1);
    await handleEvent(invoice(`in_${crypto.randomUUID()}`, "subscription_update"));
    expect(await credits(a.ws)).toBe(before + 1300);
  });
  it("ouvre l'offre, puis la ferme à la résiliation", async () => {
    await handleEvent(sub("customer.subscription.created", `sub_${a.ws}`, "active"));
    expect(await plan()).toBe("pro");
    await handleEvent(sub("customer.subscription.deleted", "sub_ancien", "canceled"));
    expect(await plan()).toBe("pro");
    await handleEvent(sub("customer.subscription.deleted", `sub_${a.ws}`, "canceled"));
    expect(await plan()).toBe("decouverte");
  });
});
