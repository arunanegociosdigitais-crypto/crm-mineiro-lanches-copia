import { test } from "node:test";
import assert from "node:assert/strict";
import { applyWhatsAppEvents } from "../src/lib/whatsapp-incoming.server.mjs";
test("Native payload: customer, message, lead, deduplication and unchanged financial state",()=>{
const crm={"version":1,"customers":[],"orders":[],"products":[],"manualCaptures":[],"adsLeads":[],"cash":{"isOpen":true}}, payload={"entry":[{"changes":[{"value":{"contacts":[{"wa_id":"5537999990000","profile":{"name":"Teste sintético"}}],"messages":[{"id":"wamid.test","from":"5537999990000","type":"text","text":{"body":"Pedido de teste"},"timestamp":"1780000000"}],"statuses":[{"id":"wamid.out","status":"delivered","timestamp":"1780000000"}]}}]}]};
const first=applyWhatsAppEvents(crm,payload,"2026-12-02T01:00:00Z");assert.equal(first.count,1);assert.equal(first.state.manualCaptures[0].whatsappSource,"lovable");assert.equal(first.state.customers[0].automationOptIn,false);assert.equal(first.state.adsLeads.length,1);assert.equal(first.state.whatsappDeliveryStatuses.length,1);assert.equal(first.state.orders.length,0);assert.deepEqual(first.state.cash,crm.cash);assert.equal(crm.customers.length,0);assert.equal(applyWhatsAppEvents(first.state,payload,"2026-12-02T01:00:00Z").changed,false);
});
