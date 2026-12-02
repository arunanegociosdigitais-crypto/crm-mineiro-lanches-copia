import { test } from "node:test";
import assert from "node:assert/strict";
import { applyWhatsAppEvents } from "../src/lib/whatsapp-incoming.server.mjs";

const receivedAt = "2026-12-02T01:00:00Z";
const crm = { version: 1, customers: [], orders: [], products: [], manualCaptures: [], adsLeads: [], cash: { isOpen: true } };
const sender = "5537999990000";
const message = { id: "wamid.test", from: sender, type: "text", text: { body: "Mensagem de teste" }, timestamp: "1780000000" };
const contact = { wa_id: sender, profile: { name: "Teste sintético" } };
const status = { id: "wamid.out", status: "delivered", timestamp: "1780000000" };
const webhook = (value) => ({ entry: [{ changes: [{ value }] }] });

test("Captures incoming text exactly once and leaves every other CRM record unchanged", () => {
  const payload = webhook({
    contacts: [contact],
    messages: [{ ...message, referral: { source_id: "test-ad", source_type: "ad" } }],
    statuses: [status],
  });
  const result = applyWhatsAppEvents(crm, payload, receivedAt);
  assert.equal(result.count, 1);
  const { manualCaptures, ...remaining } = result.state;
  assert.deepEqual(remaining, Object.fromEntries(Object.entries(crm).filter(([key]) => key !== "manualCaptures")));
  assert.equal(manualCaptures[0].whatsappSource, "lovable");
  assert.equal(manualCaptures[0].notes, "Mensagem de teste");
  assert.equal(manualCaptures[0].customerName, contact.profile.name);
  assert.equal(manualCaptures[0].orderId, null);
  assert.equal(crm.manualCaptures.length, 0);
  assert.equal(applyWhatsAppEvents(result.state, payload, receivedAt).changed, false);
});

test("Links an existing contact without editing it and ignores outbound delivery updates", () => {
  const existing = { ...crm, customers: [{ id: "existing", name: "Teste", phone: sender }] };
  const withAudio = applyWhatsAppEvents(existing, webhook({ messages: [{ ...message, type: "audio", audio: { id: "media-id" } }] }), receivedAt);
  assert.equal(withAudio.state.manualCaptures[0].customerId, "existing");
  assert.equal(withAudio.state.manualCaptures[0].whatsappMediaId, "media-id");
  assert.strictEqual(withAudio.state.customers, existing.customers);
  assert.strictEqual(applyWhatsAppEvents(crm, webhook({ statuses: [status] }), receivedAt).state, crm);
});

test("A new inbox message survives a concurrent admin save without overwriting local edits", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const legacy = await readFile(new URL("../public/legacy/app.js", import.meta.url), "utf8");
  const start = legacy.indexOf("function mergeMineiroWhatsAppCaptures(");
  const end = legacy.indexOf("function scheduleConsumerCloudSave(", start);
  assert.ok(start >= 0 && end > start);
  const merge = runInNewContext(legacy.slice(start, end) + "\nmergeMineiroConcurrentChanges;");
  const base = { ...crm, manualCaptures: [{ id: "manual", notes: "Antes" }] };
  const local = { ...base, cash: { isOpen: false }, manualCaptures: [{ id: "manual", notes: "Editado" }] };
  const remote = applyWhatsAppEvents(base, webhook({ messages: [message] }), receivedAt).state;
  const merged = merge(base, local, remote);
  assert.equal(merged.manualCaptures[0].whatsappMessageId, message.id);
  assert.equal(merged.manualCaptures[1].notes, "Editado");
  assert.equal(merged.cash.isOpen, false);
  assert.equal(merge(base, local, { ...remote, manualCaptures: [remote.manualCaptures[0], { id: "manual", notes: "Sobrescrito" }] }), null);
});
