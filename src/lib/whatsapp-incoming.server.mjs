// Process only after authenticating the native connector. No network, replies or payment mutations.
export function applyWhatsAppEvents(crm,payload,receivedAt){
 const arr=v=>Array.isArray(v)?v:[];
 const phone=v=>{const d=String(v||"").replace(/\D/g,"");return d.length===10||d.length===11?"55"+d:d;};
 const validPhone=v=>typeof v==="string"&&/^[1-9]\d{7,14}$/.test(v);
 const validId=v=>typeof v==="string"&&v.length>0&&v.length<=512;
 const timestamp=v=>{const x=Number(v);return Number.isFinite(x)&&x>0&&x<4102444800?new Date(x*1000).toISOString():receivedAt;};
 if(!crm||crm.version!==1||!Array.isArray(crm.customers)||!Array.isArray(crm.orders)||!Array.isArray(crm.products))throw Error("CRM state unavailable");
 if(!payload||typeof payload!=="object"||!Array.isArray(payload.entry))throw Error("Unsupported webhook payload");
 let count=0,changed=false;
 const records=arr(crm.manualCaptures).slice(), customers=crm.customers.slice(), leads=arr(crm.adsLeads).slice(), statuses=arr(crm.whatsappDeliveryStatuses).slice();
 const seen=new Set(records.filter(r=>r?.whatsappMessageId).map(r=>r.whatsappMessageId));
 for(const entry of payload.entry)for(const change of arr(entry?.changes)){
  const value=change?.value;if(!value||typeof value!=="object")continue;
  const contacts=new Map(arr(value.contacts).filter(c=>validPhone(c?.wa_id)).map(c=>[c.wa_id,String(c.profile?.name||"").trim().slice(0,160)]));
  for(const m of arr(value.messages)){
   if(!validId(m?.id)||!validPhone(m?.from)||m.group_id||m.context?.group_id||seen.has(m.id))continue;
   if(!["text","audio","image","video","document","sticker","location","interactive","button","reaction","contacts","order","unsupported"].includes(m.type))continue;
   const p=phone(m.from),name=contacts.get(m.from)||"Contato do WhatsApp";
   const matches=customers.filter(c=>phone(c.phone)===p);
   let customer=matches.length===1?matches[0]:null;
   const when=timestamp(m.timestamp);
   if(!matches.length){customer={id:"wa-contact-"+p,name,phone:p,address:"",notes:"",createdAt:when,automationOptIn:false};customers.unshift(customer);}
   const media=m[m.type];const body=m.type==="text"?m.text?.body:m.type==="interactive"?(m.interactive?.button_reply?.title||m.interactive?.list_reply?.title):m.type==="button"?m.button?.text:media?.caption;
   const notes=typeof body==="string"&&body.trim()?body.slice(0,16000):"["+({audio:"Áudio recebido — transcrição pendente",image:"Imagem recebida",video:"Vídeo recebido",document:"Documento recebido",location:"Localização recebida",sticker:"Figurinha recebida"}[m.type]||"Mensagem "+m.type)+"]";
   const row={id:"wa-event-"+m.id,actor:"muse",kind:"conversation",mode:"Conversa",customerId:customer?.id||null,customerName:customer?.name||name,phone:p,address:"",mapsUrl:"",notes,createdAt:when,status:"Mensagem oficial recebida",orderId:null,whatsappSource:"lovable",whatsappMessageId:m.id,whatsappMessageType:m.type,whatsappMediaId:validId(media?.id)?media.id:null};
   if(customer){
    const idx=leads.findIndex(l=>l.customerId===customer.id||phone(l.phone)===p);
    const existing=idx>=0?leads[idx]:null,fromAds=Boolean(m.referral?.source_id&&m.referral?.source_type==="ad");
    const lead=existing?{...existing,lastActivityAt:Date.parse(existing.lastActivityAt)>Date.parse(when)?existing.lastActivityAt:when}:{id:"wa-lead-"+p,contact:customer.name,customerId:customer.id,phone:p,origin:fromAds?"Ads":"Incerto",platform:"WhatsApp",createdAt:when,lastActivityAt:when,stage:"Novo contato",stageHistory:[{stage:"Novo contato",changedAt:when}],adsOrders:0,revenue:0};
    if(fromAds&&!existing?.originManual){lead.origin="Ads";lead.whatsappAdSourceId=String(m.referral.source_id).slice(0,256);}
    if(idx>=0)leads[idx]=lead;else leads.unshift(lead);row.leadId=lead.id;
   }
   records.unshift(row);seen.add(m.id);count++;changed=true;
  }
  for(const s of arr(value.statuses)){
   if(!validId(s?.id)||!["sent","delivered","read","failed"].includes(s.status))continue;
   const when=timestamp(s.timestamp);const id=s.id+":"+s.status+":"+when;
   if(statuses.some(x=>x.id===id))continue;
   statuses.unshift({id,messageId:s.id,status:s.status,createdAt:when});changed=true;
  }
 }
 return {changed,count,state:changed?{...crm,customers,adsLeads:leads,manualCaptures:records,whatsappDeliveryStatuses:statuses}:crm};
}
