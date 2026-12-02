// Pure server-side policy helpers. No network, DB writes or sends.
// A positive result is NOT permission to send: the server must atomically reserve and recheck against authoritative state.
// Order candidates require a verified event and transactional persistence; never trust model-generated confirmation or price.
export function evaluateCampaignSend({campaign,contact,controls,connection,ledger,now,estimatedCostCents,templateRequired,templateApproved,stepId,sequencePurchaseAt,sequenceStartedAt}) {
  const deny=reason=>({allowed:false,reason});
  const timestamp=Date.parse(now);
  if(!Number.isFinite(timestamp)||!Array.isArray(ledger))return deny("invalid_context");
  if(controls?.emergencyStop!==false||controls?.campaignsEnabled!==true)return deny("disabled");
  if(connection?.verified!==true)return deny("connection_unverified");
  if(campaign?.status!=="Ativa"||campaign.authorized!==true||campaign.authorizedVersion!==campaign.version||!Number.isSafeInteger(campaign.version)||campaign.version<1)return deny("not_authorized");
  if(!campaign.id||!contact?.id||!stepId||contact.optIn!==true||contact.optOut!==false)return deny("no_consent");
  if(!Array.isArray(campaign.excludedContactIds)||campaign.excludedContactIds.includes(contact.id))return deny("excluded");
  if(contact.eligible!==true)return deny("not_eligible");
  if(typeof templateRequired!=="boolean"||(templateRequired&&templateApproved!==true))return deny("template_required");
  if(sequencePurchaseAt&&(!Number.isFinite(Date.parse(sequenceStartedAt))||!Number.isFinite(Date.parse(sequencePurchaseAt))||Date.parse(sequencePurchaseAt)>=Date.parse(sequenceStartedAt)))return deny("sequence_purchase");
  const start=Date.parse(campaign.startsAt),end=Date.parse(campaign.endsAt);
  if(!Number.isFinite(start)||!Number.isFinite(end)||timestamp<start||timestamp>=end)return deny("outside_dates");
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(timestamp));
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  const clock=p.hour+":"+p.minute;
  const timeFormat=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if(!Array.isArray(campaign.weekdays)||!campaign.weekdays.includes(p.weekday)||!timeFormat.test(campaign.from)||!timeFormat.test(campaign.to)||campaign.from>=campaign.to||clock<campaign.from||clock>=campaign.to)return deny("outside_hours");
  const limits=["maxContacts","perMinute","perHour","perDay","maxMessages","maxPerContact","intervalSeconds","contactCooldownSeconds"];
  if(limits.some(k=>!Number.isSafeInteger(campaign[k])||campaign[k]<1))return deny("invalid_limits");
  const counted=ledger.filter(e=>["reserved","sent","delivered","read","uncertain"].includes(e.status));
  if(counted.some(e=>!e.campaignId||!e.contactId||!e.stepId||!Number.isFinite(Date.parse(e.at))||Date.parse(e.at)>timestamp||!Number.isSafeInteger(e.costCents)||e.costCents<0))return deny("invalid_ledger");
  const own=counted.filter(e=>e.campaignId===campaign.id);
  const same=own.filter(e=>e.contactId===contact.id);
  if(same.some(e=>e.stepId===stepId))return deny("duplicate_step");
  const contacts=new Set(own.map(e=>e.contactId));
  if(!contacts.has(contact.id)&&contacts.size>=campaign.maxContacts)return deny("contact_limit");
  if(own.length>=campaign.maxMessages||same.length>=campaign.maxPerContact)return deny("total_limit");
  const dayKey=d=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
  if(own.filter(e=>timestamp-Date.parse(e.at)<60000).length>=campaign.perMinute)return deny("minute_limit");
  if(own.filter(e=>timestamp-Date.parse(e.at)<3600000).length>=campaign.perHour)return deny("hour_limit");
  if(own.filter(e=>dayKey(new Date(e.at))===dayKey(new Date(timestamp))).length>=campaign.perDay)return deny("day_limit");
  if(own.some(e=>timestamp-Date.parse(e.at)<campaign.intervalSeconds*1000))return deny("send_interval");
  if(counted.some(e=>e.campaignId!==campaign.id&&e.contactId===contact.id&&timestamp-Date.parse(e.at)<campaign.contactCooldownSeconds*1000))return deny("contact_cooldown");
  if(!Number.isSafeInteger(estimatedCostCents)||estimatedCostCents<0)return deny("unknown_cost");
  if(campaign.budgetCents!==null&&(!Number.isSafeInteger(campaign.budgetCents)||campaign.budgetCents<0||own.reduce((s,e)=>s+e.costCents,0)+estimatedCostCents>campaign.budgetCents))return deny("budget_limit");
  return {allowed:true,reason:"eligible_for_atomic_reservation"};
}

export function validateConfirmedOrder({crmState,extraction,confirmationEventId}) {
  const review=reason=>({status:"review",reason});
  if(!crmState||!Array.isArray(crmState.products)||!Array.isArray(crmState.orders)||!Array.isArray(crmState.customers))return review("missing_crm_state");
  if(typeof confirmationEventId!=="string"||!confirmationEventId.trim()||extraction?.confirmed!==true)return review("confirmation_required");
  const existing=crmState.orders.find(o=>o.whatsappConfirmationEventId===confirmationEventId);
  if(existing)return {status:"duplicate",orderId:existing.id};
  const phone=typeof extraction.phone==="string"?extraction.phone.replace(/\D/g,""):"";
  const normalize=value=>{const digits=String(value??"").replace(/\D/g,"");return /^(?:55)?\d{10,11}$/.test(digits)?(digits.length<=11?"55"+digits:digits):""};
  const normalized=normalize(phone);
  if(!normalized||typeof extraction.customerName!=="string"||!extraction.customerName.trim())return review("customer_required");
  const customers=crmState.customers.filter(c=>normalize(c.phone)===normalized);
  if(customers.length>1)return review("ambiguous_customer");
  if(!["Delivery","Retirada"].includes(extraction.type))return review("order_type_required");
  if(extraction.type==="Delivery"&&(typeof extraction.address!=="string"||!extraction.address.trim()))return review("address_required");
  if(!["Pix","Dinheiro","Cartão","Fiado"].includes(extraction.paymentMethod))return review("payment_method_required");
  if(!Array.isArray(extraction.items)||!extraction.items.length)return review("items_required");
  const items=[];
  let subtotalCents=0;
  for(const line of extraction.items){
    if(!line||typeof line.productId!=="string"||!Number.isSafeInteger(line.qty)||line.qty<1)return review("invalid_item");
    if(line.additions?.length)return review("unresolved_additions");
    const products=crmState.products.filter(p=>p.id===line.productId&&p.active===true);
    if(products.length!==1)return review("unknown_product");
    const p=products[0],cents=Math.round(Number(p.price)*100);
    if(typeof p.price!=="number"||!Number.isSafeInteger(cents)||cents<0)return review("invalid_catalog_price");
    subtotalCents+=cents*line.qty;
    if(!Number.isSafeInteger(subtotalCents))return review("invalid_total");
    items.push({productId:p.id,name:p.name,price:cents/100,qty:line.qty,notes:typeof line.notes==="string"?line.notes:""});
  }
  const fee=extraction.type==="Delivery"?crmState.business?.deliveryFee:0;
  if(typeof fee!=="number"||!Number.isSafeInteger(Math.round(fee*100))||fee<0)return review("delivery_fee_required");
  const deliveryFeeCents=Math.round(fee*100);
  if(!Number.isSafeInteger(subtotalCents+deliveryFeeCents))return review("invalid_total");
  if(extraction.quotedTotalCents!=null&&extraction.quotedTotalCents!==subtotalCents+deliveryFeeCents)return review("quoted_total_mismatch");
  return {status:"validated",candidate:{whatsappConfirmationEventId:confirmationEventId,customerId:customers[0]?.id??null,customerName:extraction.customerName.trim(),phone:normalized,type:extraction.type,channel:"WhatsApp",deliveryAddress:extraction.type==="Delivery"?extraction.address.trim():"",items,notes:typeof extraction.notes==="string"?extraction.notes:"",deliveryFee:deliveryFeeCents/100,subtotal:subtotalCents/100,total:(subtotalCents+deliveryFeeCents)/100,paymentMethod:extraction.paymentMethod,payments:[],status:extraction.type==="Delivery"?"Aguardando entregador":"Em atendimento"}};
}
