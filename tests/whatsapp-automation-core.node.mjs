import { evaluateCampaignSend, validateConfirmedOrder } from '../src/lib/whatsapp-automation-core.server.mjs';
import { test } from 'node:test';
function runCoreChecks(evaluateCampaignSend,validateConfirmedOrder) {
  const now="2026-12-01T20:00:00Z";
  const campaign={id:"c",status:"Ativa",authorized:true,version:1,authorizedVersion:1,excludedContactIds:[],startsAt:"2026-12-01T00:00:00Z",endsAt:"2026-12-02T00:00:00Z",weekdays:["Tue"],from:"16:00",to:"22:00",maxContacts:10,perMinute:2,perHour:10,perDay:20,maxMessages:30,maxPerContact:3,intervalSeconds:5,contactCooldownSeconds:60,budgetCents:100};
  const base={campaign,contact:{id:"u",optIn:true,optOut:false,eligible:true},controls:{emergencyStop:false,campaignsEnabled:true},connection:{verified:true},ledger:[],now,estimatedCostCents:10,templateRequired:true,templateApproved:true,stepId:"s"};
  const state={products:[{id:"p",name:"Item",price:25,active:true}],customers:[],orders:[],business:{deliveryFee:6}};
  const extraction={confirmed:true,customerName:"Teste",phone:"31999999999",type:"Delivery",address:"Endereço de teste",paymentMethod:"Pix",items:[{productId:"p",qty:2,price:1}],quotedTotalCents:5600};
  const input={crmState:state,extraction,confirmationEventId:"test-event"};
  const entry={campaignId:"c",contactId:"u",stepId:"s",status:"reserved",at:"2026-12-01T19:59:50Z",costCents:10};
  const checks=[
    ["campaign eligible",evaluateCampaignSend(base).allowed===true],
    ["emergency stop",evaluateCampaignSend({...base,controls:{emergencyStop:true,campaignsEnabled:true}}).reason==="disabled"],
    ["authorization changed",evaluateCampaignSend({...base,campaign:{...campaign,version:2}}).reason==="not_authorized"],
    ["no consent",evaluateCampaignSend({...base,contact:{...base.contact,optIn:false}}).reason==="no_consent"],
    ["opt out",evaluateCampaignSend({...base,contact:{...base.contact,optOut:true}}).reason==="no_consent"],
    ["unverified connection",evaluateCampaignSend({...base,connection:{verified:false}}).reason==="connection_unverified"],
    ["template",evaluateCampaignSend({...base,templateApproved:false}).reason==="template_required"],
    ["duplicate reservation",evaluateCampaignSend({...base,ledger:[entry]}).reason==="duplicate_step"],
    ["budget",evaluateCampaignSend({...base,estimatedCostCents:101}).reason==="budget_limit"],
    ["limit",evaluateCampaignSend({...base,campaign:{...campaign,perMinute:1},stepId:"s2",ledger:[entry]}).reason==="minute_limit"],
    ["outside hours",evaluateCampaignSend({...base,now:"2026-12-01T12:00:00Z"}).reason==="outside_hours"],
    ["sequence purchase",evaluateCampaignSend({...base,sequenceStartedAt:"2026-12-01T10:00:00Z",sequencePurchaseAt:"2026-12-01T11:00:00Z"}).reason==="sequence_purchase"],
    ["order catalog total",validateConfirmedOrder(input).candidate?.total===56],
    ["order no recorded payment",validateConfirmedOrder(input).candidate?.payments.length===0],
    ["delivery fee separate",validateConfirmedOrder(input).candidate?.subtotal===50&&validateConfirmedOrder(input).candidate?.deliveryFee===6],
    ["order requires confirmation",validateConfirmedOrder({...input,extraction:{...extraction,confirmed:false}}).reason==="confirmation_required"],
    ["unknown item review",validateConfirmedOrder({...input,extraction:{...extraction,items:[{productId:"unknown",qty:1}]}}).reason==="unknown_product"],
    ["wrong total review",validateConfirmedOrder({...input,extraction:{...extraction,quotedTotalCents:1}}).reason==="quoted_total_mismatch"],
    ["duplicate order",validateConfirmedOrder({...input,crmState:{...state,orders:[{id:"001",whatsappConfirmationEventId:"test-event"}]}}).status==="duplicate"],
    ["missing address",validateConfirmedOrder({...input,extraction:{...extraction,address:""}}).reason==="address_required"]
  ];
  for(const [name,ok] of checks)if(!ok)throw new Error("Failed: "+name);
  return checks.map(([name])=>name);
}
test('WhatsApp automation core policy checks', () => { runCoreChecks(evaluateCampaignSend, validateConfirmedOrder); });
