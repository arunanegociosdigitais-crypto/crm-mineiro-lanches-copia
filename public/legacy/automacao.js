const automationTabs = ["WhatsApp Business", "Painel", "Registro manual", "Lista de envios", "Fidelidade e brindes", "Ads diário", "Funil", "Sua base", "Oportunidades", "Campanhas", "Mensagens prontas", "Canais", "Resultado"];
const automationChannels = ["WhatsApp Web", "SMS", "E-mail", "RCS", "Push", "Instagram", "Telefone", "Presencial"];
const automationSegments = ["Campeões", "Clientes fiéis", "Fiéis em potencial", "Novos", "Promissores", "Precisam de atenção", "Não posso perder", "Em risco", "Quase dormentes", "Hibernando", "Perdidos", "Sem pedidos"];
const automationAudiences = {
  "Recorrência": ["Campeões", "Clientes fiéis", "Fiéis em potencial", "Novos", "Promissores"],
  "Recuperação": ["Precisam de atenção", "Não posso perder", "Em risco", "Quase dormentes", "Hibernando", "Perdidos"],
  "Captação": ["Sem pedidos"]
};
const automationKinds = {conversation:"Conversa analisada", message:"Mensagem preparada", local:"Pedido local anotado", delivery:"Entrega encaminhada"};
const initialMessages = [
  {id:"modelo-recompra", name:"Nova visita", type:"Recorrência", channel:"WhatsApp Web", text:"Olá, {nome}! Vai querer repetir seu último pedido no Mineiro Lanches ou prefere ver o cardápio de hoje?"},
  {id:"modelo-retorno", name:"Cliente que sumiu", type:"Recuperação", channel:"WhatsApp Web", text:"Olá, {nome}! Faz um tempo desde seu último pedido no Mineiro Lanches. Quer receber o cardápio de hoje?"},
  {id:"modelo-primeiro", name:"Primeiro pedido", type:"Captação", channel:"WhatsApp Web", text:"Olá, {nome}! Prefere um smash ou um hambúrguer artesanal? Posso te ajudar a escolher seu primeiro pedido no Mineiro Lanches."}
];
function automationMessages() {
  const items = new Map(initialMessages.map(item => [item.id, item]));
  for (const item of state.museMessages || []) items.set(item.id, item);
  return Array.from(items.values());
}
function automationOptions(list, selected) {
  return list.map(item => `<option${item === selected ? " selected" : ""}>${safe(item)}</option>`).join("");
}
function automationPanel(title, body, meta = "") {
  return `<section class="card automation-panel"><div class="card-head"><h2>${safe(title)}</h2>${meta ? `<span class="card-meta">${safe(meta)}</span>` : ""}</div><div class="card-body">${body}</div></section>`;
}
function automationMetrics(items) {
  return `<div class="automation-metrics">${items.map(([label,value])=>`<div class="card finance-card"><span>${safe(label)}</span><strong>${safe(value)}</strong></div>`).join("")}</div>`;
}
function renderAutomationDock() {
  return `<nav class="automation-dock" aria-label="Automação"><details id="automation-menu"${ui.automationOpen ? " open" : ""}><summary aria-label="Abrir opções de Automação">${icon("sliders")}<span>Automação</span><i aria-hidden="true">⌃</i></summary><div class="automation-destinations">${[["museAdmin","ADM","Dashboard, funil e mensagens","chart"],["museAutomation","IA","Trabalho do Muse","star"]].map(([view,label,hint,glyph])=>`<button type="button" data-view="${view}" title="${safe(label+" · "+hint)}" ${ui.view===view?'aria-current="page"':""}>${icon(glyph)}<span><strong>${label}</strong><small>${hint}</small></span></button>`).join("")}<div class="automation-dock-areas" aria-label="Áreas do ADM">${automationTabs.map(tab=>`<button type="button" data-auto-entry="${safe(tab)}" ${ui.view==="museAdmin" && ui.museTab===tab ? 'aria-current="page"' : ""}>${safe(tab)}</button>`).join("")}</div></div></details></nav>`;
}
function automationPeriod() {
  const period=ui.automationPeriod || "30 dias";
  const today=localDateKey(new Date());
  const days=period==="Hoje"?1:period==="7 dias"?7:30;
  const start=new Date();start.setDate(start.getDate()-days+1);
  if(period==="Todo o período") return {start:"",end:""};
  if(period==="Personalizado") return {start:ui.automationStart || localDateKey(start),end:ui.automationEnd || today};
  return {start:localDateKey(start),end:today};
}
function inAutomationPeriod(date, range) {
  if(!date || !Number.isFinite(Date.parse(date))) return false;
  const key=localDateKey(new Date(date));
  return (!range.start || key>=range.start) && (!range.end || key<=range.end);
}
function automationPeriodPicker() {
  const period=ui.automationPeriod || "30 dias", range=automationPeriod();
  const dates=period==="Personalizado"?`<label>De <input class="field" type="date" data-change="auto-start" value="${safe(range.start)}" max="${safe(range.end)}"></label><label>Até <input class="field" type="date" data-change="auto-end" value="${safe(range.end)}" min="${safe(range.start)}"></label>`:"";
  return `<div class="automation-period"><label>Período <select class="select" data-change="auto-period">${automationOptions(["Hoje","7 dias","30 dias","Todo o período","Personalizado"],period)}</select></label>${dates}</div>`;
}
function automationSegment(days, frequency, value, typicalValue) {
  if(!frequency || days===null) return "Sem pedidos";
  if(days<=30 && frequency>=5 && value>=typicalValue) return "Campeões";
  if(days<=30 && frequency>=3) return "Clientes fiéis";
  if(days<=45 && frequency>=2) return "Fiéis em potencial";
  if(days<=14 && frequency===1) return "Novos";
  if(days<=30) return "Promissores";
  if(days<=180 && frequency>=5 && value>=typicalValue) return "Não posso perder";
  if(days<=120 && frequency>=3) return "Em risco";
  if(days<=60) return "Precisam de atenção";
  if(days<=120) return "Quase dormentes";
  return days<=240 ? "Hibernando" : "Perdidos";
}
function automationCustomers() {
  const byId=new Map();
  for(const order of state.orders) {
    if(order.status!=="Concluído" || !order.customerId) continue;
    const key=String(order.customerId);
    if(!byId.has(key)) byId.set(key,[]);
    byId.get(key).push(order);
  }
  const enrolled = new Set((state.manualCaptures || []).filter(r=>r.actor==="muse" && r.customerId).map(r=>String(r.customerId)));
  const rows=state.customers.filter(c=>enrolled.has(String(c.id))).map(customer=>{
    const orders=byId.get(String(customer.id)) || [];
    orders.sort((a,b)=>Date.parse(b.completedAt || b.createdAt)-Date.parse(a.completedAt || a.createdAt));
    const last=orders[0], date=last && (last.completedAt || last.createdAt);
    const days=date ? Math.max(0,Math.floor((Date.now()-Date.parse(date))/86400000)) : null;
    const value=orders.reduce((total,o)=>total+orderTotal(o),0);
    const quantity=new Map();
    for(const order of orders) for(const item of order.items || []) quantity.set(item.name,(quantity.get(item.name)||0)+num(item.qty));
    const favorite=Array.from(quantity).sort((a,b)=>b[1]-a[1])[0]?.[0] || "";
    return {customer,orders,frequency:orders.length,value,days,lastDate:date,average:orders.length?value/orders.length:0,favorite};
  });
  const values=rows.filter(row=>row.frequency).map(row=>row.value).sort((a,b)=>a-b);
  const median=values[Math.floor(values.length/2)] || 0;
  for(const row of rows) row.segment=automationSegment(row.days,row.frequency,row.value,median);
  return rows;
}
function museWorkRows(range=automationPeriod()) {
  return (state.manualCaptures || []).filter(item=>item.actor==="muse" && inAutomationPeriod(item.createdAt,range));
}
function automationDashboard(customers) {
  const range=automationPeriod();
  const orders=state.orders.filter(o=>o.status==="Concluído" && inAutomationPeriod(o.completedAt || o.createdAt, range));
  const people=customers.filter(c=>c.orders.some(o=>inAutomationPeriod(o.completedAt || o.createdAt,range)));
  const firstOrders=people.filter(c=>{const first=c.orders.at(-1);return inAutomationPeriod(first.completedAt || first.createdAt,range);});
  const recovered=people.filter(c=>c.orders.some((o,i)=>{
    const prior=c.orders[i+1]; if(!prior || !inAutomationPeriod(o.completedAt || o.createdAt,range)) return false;
    return Date.parse(o.completedAt||o.createdAt)-Date.parse(prior.completedAt||prior.createdAt)>=30*86400000;
  }));
  const result=(state.museResults || []).filter(r=>inAutomationPeriod(r.createdAt,range));
  const work=museWorkRows(range);
  const kpis=automationMetrics([["Vendas incentivadas",money(result.reduce((s,r)=>s+num(r.revenue),0))],["Pedidos concluídos",orders.length],["Clientes ativos",people.length],["Novos clientes com pedido",firstOrders.length],["Clientes reconquistados",recovered.length],["Registros feitos pela IA",work.length],["Mensagens preparadas pela IA",work.filter(r=>r.kind==="message").length]]);
  const series=new Map();
  for(const order of orders){const key=localDateKey(new Date(order.completedAt||order.createdAt));series.set(key,(series.get(key)||0)+1);}
  const end=range.end?parseLocalDate(range.end):new Date(), cells=[];
  for(let i=6;i>=0;i--){const d=new Date(end);d.setDate(d.getDate()-i);const key=localDateKey(d);if(!range.start || key>=range.start)cells.push([d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}),series.get(key)||0]);}
  const max=Math.max(1,...cells.map(c=>c[1]));
  const chart=`<div class="automation-chart" aria-label="Pedidos concluídos por dia">${cells.map(([date,n])=>`<div aria-label="${date}, ${n} pedidos"><b>${n}</b><i style="height:${Math.max(2,n/max*75)}px"></i><small>${date}</small></div>`).join("")}</div>`;
  const segments=automationSegments.map(s=>[s,customers.filter(c=>c.segment===s).length]);
  return kpis+`<div class="automation-two">${automationPanel("Pedidos por dia",chart,"Até sete dias no fim do período")}${automationPanel("Fidelização e recorrência",`<div class="automation-segments">${segments.map(([s,n])=>`<button type="button" data-auto-segment="${safe(s)}"><span>${safe(s)}</span><b>${n}</b></button>`).join("")}</div>`)}</div>`;
}
const segmentGroups = [
  { title: "Risco de perda", tone: "risk", segments: ["Perdidos", "Hibernando", "Não posso perder", "Em risco"] },
  { title: "Precisam de atenção", tone: "attention", segments: ["Precisam de atenção", "Quase dormentes", "Sem pedidos"] },
  { title: "Clientes ativos", tone: "active", segments: ["Campeões", "Clientes fiéis", "Fiéis em potencial", "Novos", "Promissores"] }
];

function renderRfvMatrix(customers) {
  const totals = new Map(automationSegments.map(segment => [segment, 0]));
  for (const { segment } of customers) totals.set(segment, (totals.get(segment) || 0) + 1);
  const percent = count => (customers.length ? count * 100 / customers.length : 0)
    .toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return `<div class="rfv-matrix">${segmentGroups.map(group => {
    const total = group.segments.reduce((sum, segment) => sum + totals.get(segment), 0);
    return `<section class="rfv-group rfv-${group.tone}"><header><h3>${group.title}</h3><span>${percent(total)}% da base</span></header><div class="rfv-tiles">${group.segments.map(segment => {
      const count = totals.get(segment);
      return `<button type="button" class="rfv-tile" style="--segment-weight:${Math.max(1, Math.round(10 * count / Math.max(1, total)))}" data-auto-segment="${safe(segment)}"><span>${safe(segment)}</span><strong>${count.toLocaleString("pt-BR")}</strong><small>${percent(count)}% da base</small></button>`;
    }).join("")}</div></section>`;
  }).join("")}</div>`;
}

function automationLeadRows() {
  const stage=ui.autoStage || "Todas", range=automationPeriod();
  const museLeads = new Set((state.manualCaptures || []).filter(r=>r.actor==="muse").map(r=>r.leadId));
  const all=(state.adsLeads || []).filter(l=>museLeads.has(l.id) && inAutomationPeriod(l.lastActivityAt && (!l.stageHistory?.at(-1)?.changedAt || l.lastActivityAt > l.stageHistory.at(-1).changedAt) ? l.lastActivityAt : l.stageHistory?.at(-1)?.changedAt || l.createdAt,range));
  const rows=all.filter(l=>stage==="Todas" || l.stage===stage);
  const counts=FUNNEL_STAGES.map(s=>`<button type="button" data-auto-stage="${safe(s)}" aria-pressed="${s===stage}"><strong>${all.filter(l=>l.stage===s).length}</strong><span>${safe(s)}</span></button>`).join("");
  const base=automationCustomers();
  const relationship=Object.entries(automationAudiences).map(([goal,segments])=>{
    const quantity=base.filter(row=>segments.includes(row.segment)).length;
    return `<button type="button" data-auto-public="${safe(goal)}"><strong>${quantity}</strong><span>${safe(goal)}</span><small>Ver público</small></button>`;
  }).join("");
  return automationPanel("Funil de relacionamento",`<div class="automation-stages">${relationship}</div>`) + automationPanel("Sua base por recência, frequência e valor",renderRfvMatrix(base)) + automationPanel("Funil de atendimento",`<div class="automation-stages">${counts}</div><div class="automation-row"><button type="button" class="btn btn-small" data-auto-stage="Todas">Ver todas as etapas</button><button type="button" class="btn btn-small" data-send-stage="${safe(stage)}">Ver mensagens desta etapa</button><button type="button" class="btn btn-small" data-auto-tab="Registro manual">Registrar manualmente</button><span>${rows.length} contatos</span></div><div class="automation-entries">${rows.map(l=>`<article><div><strong>${safe(l.contact)}</strong><small>${safe([l.phone,l.origin,l.campaign].filter(Boolean).join(" · "))}</small></div><label>Etapa <select class="select" data-change="ads-lead-stage" data-lead-id="${safe(l.id)}">${automationOptions(FUNNEL_STAGES,l.stage)}</select></label></article>`).join("") || "<p>Nenhum contato neste período e etapa.</p>"}</div>`);
}
function automationBase(customers) {
  const segment=ui.autoSegment || "Todos", filter=ui.autoBaseFilter || "";
  const publicSegments=automationAudiences[segment] || [segment];
  const contact=ui.autoContactFilter || "Todos";
  const ordersMin=ui.autoOrdersMin || 0;
  const matchesContact = ({customer:c}) => ({Todos:true, "Com telefone":Boolean(c.phone), "Com e-mail":Boolean(c.email), "Com permissão":c.automationOptIn===true, "Sem telefone ou e-mail":!c.phone && !c.email})[contact];
  const shown=customers.filter(x=>matchesContact(x) && x.frequency>=ordersMin && (segment==="Todos"||publicSegments.includes(x.segment)) && (!filter || `${x.customer.name} ${x.customer.phone||""} ${x.customer.email||""}`.toLocaleLowerCase().includes(filter.toLocaleLowerCase())));
  const filters=`<form data-form="auto-base" class="automation-filters"><label>Segmento RFV<select class="select" name="segment">${automationOptions(["Todos",...Object.keys(automationAudiences),...automationSegments],segment)}</select></label><label>Nome, telefone ou e-mail<input class="field" name="query" value="${safe(filter)}"></label><label>Contato<select class="select" name="contact">${automationOptions(["Todos","Com telefone","Com e-mail","Com permissão","Sem telefone ou e-mail"],contact)}</select></label><label>Mínimo de pedidos<input class="field" name="ordersMin" type="number" min="0" step="1" value="${ordersMin}"></label><button class="btn" type="submit">Filtrar clientes</button></form>`;
  const page=Math.min(ui.autoBasePage||0,Math.max(0,Math.ceil(shown.length/30)-1)),pageRows=shown.slice(page*30,page*30+30);
  const list=pageRows.map(row=>{
    const c=row.customer;
    const orders=row.orders.slice(0,8).map(o=>`<li>${safe(o.displayNumber || o.id)} · ${dateTime(o.completedAt||o.createdAt)} · ${money(orderTotal(o))} · ${safe(o.channel || o.type || "Canal não registrado")} · ${safe((o.items||[]).map(i=>i.name).join(", "))}</li>`).join("");
    return `<details class="automation-client"><summary><span><strong>${safe(c.name)}</strong><small>${safe([c.phone,c.email].filter(Boolean).join(" · ") || "Contato ainda sem telefone ou e-mail")}</small></span><span>${safe(row.segment)}</span></summary><div><label class="automation-check"><input type="checkbox" data-change="auto-permission" data-customer-id="${safe(c.id)}" ${c.automationOptIn?"checked":""}>Permissão de contato registrada</label><label>Acompanhamento <select class="select" data-change="muse-followup-status" data-customer-id="${safe(c.id)}">${automationOptions(["Pendente","Contato feito","Sem interesse"],c.museFollowupStatus||"Pendente")}</select></label><p>${row.frequency} pedidos · ${money(row.value)} em compras · Ticket médio ${money(row.average)}</p><p>Última compra ${row.lastDate?dateTime(row.lastDate):"—"} · Produto favorito ${safe(row.favorite||"—")}</p>${orders?`<ul>${orders}</ul>`:""}</div></details>`;
  }).join("");
  const pages=shown.length>30?`<div class="automation-row"><button class="btn" type="button" data-auto-page="${page-1}" ${page===0?"disabled":""}>Anterior</button><span>${page+1} de ${Math.ceil(shown.length/30)}</span><button class="btn" type="button" data-auto-page="${page+1}" ${(page+1)*30>=shown.length?"disabled":""}>Próxima</button></div>`:"";
  return automationPanel("Mapa da base",renderRfvMatrix(customers),`${customers.length} clientes`)+automationPanel("Lista de clientes",filters+`<p>${shown.length} clientes</p>`+(list||"<p>Nenhum cliente corresponde ao filtro.</p>")+pages);
}
function automationOpportunities(customers) {
  const reachable=customers.filter(r=>r.customer.phone || r.customer.email).length;
  const types=Object.entries(automationAudiences).map(([type,segments])=>{
    const group=customers.filter(r=>segments.includes(r.segment));
    return `<article><div><strong>${safe(type)}</strong><small>${safe(segments.join(" · "))}</small></div><span>${group.length} clientes · ${group.filter(row=>row.customer.phone || row.customer.email).length} com contato</span><button type="button" class="btn" data-auto-public="${safe(type)}">Ver público</button><button type="button" class="btn" data-auto-audience="${safe(type)}">Preparar campanha</button></article>`;
  }).join("");
  return automationMetrics([["Clientes com telefone ou e-mail",reachable],["Clientes sem contato",customers.length-reachable],["Clientes recorrentes",customers.filter(r=>r.frequency>1).length]])+automationPanel("Oportunidades de hoje",`<div class="automation-entries">${types}</div>`);
}

function automationTemplateOptions(id="") {
  return `<option value="">Selecionar mensagem</option>`+automationMessages().map(t=>`<option value="${safe(t.id)}"${t.id===id?" selected":""}>${safe(t.name)}</option>`).join("");
}
function automationMessagePreview(text, name="cliente", coupon="") {
  return String(text||"").replaceAll("{nome}",String(name||"cliente").split(" ")[0]).replaceAll("{cupom}",coupon||"[cupom]");
}
function automationMessagePage() {
  const messages=automationMessages(), selected=messages.find(t=>t.id===ui.autoEditMessage);
  const cards=messages.map(t=>`<article class="automation-template"><div><span class="automation-key">${safe(t.type)} · ${safe(t.channel)}</span><h3>${safe(t.name)}</h3><p>${safe(t.text)}</p></div><div class="automation-row"><button class="btn btn-small" type="button" data-auto-copy="${safe(t.id)}">Copiar texto</button><button class="btn btn-small" type="button" data-auto-edit="${safe(t.id)}">Editar</button></div></article>`).join("");
  const editor=`<form data-form="auto-message" class="automation-form"><input type="hidden" name="id" value="${safe(selected?.id || "")}"><div class="form-row"><label>Nome da mensagem<input class="field" name="name" required value="${safe(selected?.name||"")}"></label><label>Objetivo<select class="select" name="type">${automationOptions(Object.keys(automationAudiences),selected?.type)}</select></label><label>Canal<select class="select" name="channel">${automationOptions(automationChannels,selected?.channel)}</select></label></div><label>Texto da mensagem<textarea class="field" name="text" rows="3" required placeholder="Use {nome} para o primeiro nome e {cupom} para um cupom.">${safe(selected?.text||"")}</textarea></label><div class="automation-row"><button class="btn btn-primary" type="submit">Salvar mensagem</button>${selected?'<button class="btn" type="button" data-auto-edit="">Cancelar edição</button>':""}</div></form>`;
  return automationPanel("Mensagens prontas",`<div class="automation-templates">${cards}</div>`)+automationPanel(selected?"Editar mensagem":"Nova mensagem",editor);
}
function campaignAudience(customers, campaign) {
  const segments=campaign.segments || (campaign.segment && campaign.segment!=="Todos" ? [campaign.segment] : []);
  const favorite=String(campaign.favorite||"").trim().toLocaleLowerCase();
  return customers.filter(c=>(!segments.length || segments.includes(c.segment)) && (!campaign.minDays || (c.days!==null && c.days>=campaign.minDays)) && c.frequency>=num(campaign.minOrders) && c.average>=num(campaign.minAverage) && (!favorite || c.favorite.toLocaleLowerCase().includes(favorite)) && (!campaign.optIn || c.customer.automationOptIn===true));
}
function readCampaign(form) {
  const fd=new FormData(form), val=k=>String(fd.get(k)||"").trim();
  return {name:val("name"),type:val("type"),segments:fd.getAll("segments"),minDays:num(val("minDays")),minOrders:num(val("minOrders")),minAverage:num(val("minAverage")),favorite:val("favorite"),optIn:fd.has("optIn"),start:val("start"),end:val("end"),limit:num(val("limit")),weekdays:fd.getAll("weekdays"),hourMode:val("hourMode"),from:val("from"),to:val("to"),channel:val("channel"),message:val("message"),coupon:val("coupon"),templateId:val("template"),costPerContact:num(val("costPerContact"))};
}
const campaignStatuses = ["Rascunho", "Ativa", "Pausada", "Concluída"];
function campaignStatus(c) { return c.status === "Executada manualmente" ? "Concluída" : c.status || "Rascunho"; }
function campaignList(customers) {
  const channel = ui.campaignChannel || "Todos";
  const status = ui.campaignStatus || "Todos";
  const filters = `<div class="automation-filters"><label>Canal<select class="select" data-change="campaign-filter-channel">${automationOptions(["Todos", ...automationChannels],channel)}</select></label><label>Status<select class="select" data-change="campaign-filter-status">${automationOptions(["Todos", ...campaignStatuses],status)}</select></label></div>`;

  const rows=(state.museCampaigns||[]).filter(c=>(channel==="Todos"||c.channel===channel)&&(status==="Todos"||campaignStatus(c)===status)).map(c=>{
    const results=(state.museResults||[]).filter(r=>r.campaignId===c.id || (!r.campaignId && r.campaign===c.name && r.channel===c.channel));
    const reached=results.reduce((s,r)=>s+num(r.reached),0),revenue=results.reduce((s,r)=>s+num(r.revenue),0);
    const orders=results.reduce((n,r)=>n+num(r.orders),0);
    const investment=results.reduce((n,r)=>n+num(r.investment),0);
    const plan=[c.start&&`De ${c.start}`,c.end&&`até ${c.end}`,c.limit&&`${c.limit}/dia`,(c.weekdays||[]).join(" "),c.hourMode,c.from,c.to].filter(Boolean).join(" · ");
    return `<article><div><span class="automation-key">${safe(c.type||"Campanha")} · ${safe(c.channel)}</span><strong>${safe(c.name)}</strong><small>${safe((c.segments||[c.segment||"Todos"]).join(" · "))} · ${campaignAudience(customers,c).length} no público atual</small>${plan?`<small>${safe(plan)}</small>`:""}<p>${safe(c.message)}</p><small>${reached} alcançados · ${money(revenue)} em vendas atribuídas · ${orders} pedidos · Conversão ${reached ? Math.round(1000*orders/reached)/10+"%" : "—"} · Retorno por R$ 1 ${investment ? money(revenue/investment) : "—"}</small></div><label>Status<select aria-label="Status de ${safe(c.name)}" class="select" data-change="campaign-update-status" data-id="${safe(c.id)}">${automationOptions(campaignStatuses,campaignStatus(c))}</select></label><form data-form="auto-campaign-duplicate"><input type="hidden" name="id" value="${safe(c.id)}"><label>Duplicar para<select class="select" name="channel">${automationOptions(automationChannels,c.channel)}</select></label><button type="submit" class="btn btn-small">Duplicar campanha</button></form></article>`;
  }).join("");
  return automationPanel("Campanhas salvas",filters+`<div class="automation-entries">${rows||"<p>Nenhuma campanha salva.</p>"}</div>`);
}
function automationCampaigns(customers) {
  const type=ui.autoCampaignType || "Recorrência",suggested=automationAudiences[type],template=automationMessages().find(m=>m.type===type);
  const fields=`<form data-form="auto-campaign" class="automation-form"><div data-campaign-step class="form-row"><label>Nome da campanha<input class="field" name="name" required></label><label>Tipo de campanha<select class="select" name="type" data-change="auto-type">${automationOptions(Object.keys(automationAudiences),type)}</select></label></div><fieldset data-campaign-step hidden><legend>Público por recência, frequência e valor</legend><div class="automation-checks">${automationSegments.map(s=>`<label><input type="checkbox" name="segments" value="${safe(s)}" ${suggested.includes(s)?"checked":""}>${safe(s)}</label>`).join("")}</div><div class="automation-filters"><label>Dias sem pedir, mínimo<input name="minDays" class="field" type="number" min="0" placeholder="0"></label><label>Pedidos, mínimo<input name="minOrders" class="field" type="number" min="0" placeholder="0"></label><label>Ticket médio mínimo (R$)<input name="minAverage" class="field" type="number" min="0" step=".01" placeholder="0,00"></label><label>Produto favorito<input name="favorite" class="field"></label></div><label class="automation-check"><input type="checkbox" name="optIn">Somente clientes com permissão de contato registrada</label><label>Público salvo<select class="select" data-change="auto-saved-audience"><option value="">Selecionar público</option>${(state.museAudiences||[]).map(a=>`<option value="${safe(a.id)}">${safe(a.name)}</option>`).join("")}</select></label><label>Nome para reutilizar este público<input class="field" name="audienceName"></label><button class="btn" type="button" data-auto-save-audience>Salvar público</button><output data-auto-count>${campaignAudience(customers,{segments:suggested}).length} clientes no público</output></fieldset><fieldset data-campaign-step hidden><legend>Período e ritmo</legend><div class="automation-filters"><label>Início<input class="field" name="start" type="date"></label><label>Fim<input class="field" name="end" type="date"></label><label>Limite diário<input class="field" name="limit" type="number" min="1" placeholder="Opcional"></label><label>Horário<select class="select" name="hourMode" data-change="auto-hours">${automationOptions(["Funcionamento da loja","Horário fixo","Intervalo de horário"])}</select></label><label data-auto-from hidden>Das<input class="field" name="from" type="time" disabled></label><label data-auto-to hidden>Até<input class="field" name="to" type="time" disabled></label></div><div class="automation-checks">${["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map(d=>`<label><input name="weekdays" type="checkbox" value="${d}" checked>${d}</label>`).join("")}</div></fieldset><fieldset data-campaign-step hidden><legend>Canal e mensagem</legend><div class="automation-filters"><label>Canal<select class="select" name="channel">${automationOptions(automationChannels,ui.autoChannel||template?.channel)}</select></label><label>Mensagem pronta<select class="select" name="template" data-change="auto-template">${automationTemplateOptions(template?.id)}</select></label><label>Cupom, se houver<input class="field" name="coupon"></label></div><label>Mensagem<textarea class="field" name="message" required rows="3">${safe(template?.text||"")}</textarea></label><label>Custo estimado por contato (R$)<input name="costPerContact" class="field" type="number" min="0" step=".01"></label><output data-auto-estimate></output><div class="automation-preview"><small>Prévia da mensagem</small><p data-auto-preview>${safe(automationMessagePreview(template?.text))}</p><small data-auto-length>${(template?.text||"").length} caracteres</small></div></fieldset><p data-campaign-progress aria-live="polite">Etapa 1 de 4</p><div class="automation-row"><button class="btn" type="button" data-campaign-direction="-1" hidden>Voltar</button><button class="btn btn-primary" type="button" data-campaign-direction="1">Continuar</button><button class="btn btn-primary" type="submit" hidden>Salvar campanha manual</button></div></form>`;
  return automationPanel("Criar campanha",fields)+campaignList(customers);
}
function automationChannelsPage() {
  const channel = ui.previewChannel || "WhatsApp Web";
  const products = state.products.filter(product => product.active && num(product.price) > 0)
    .slice().sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
  const selected = products.filter(product => [ui.previewProduct,ui.previewSecondProduct].includes(String(product.id)));
  const options = products.map(p => `<option value="${safe(p.id)}">${safe(p.name)} · ${money(p.price)}</option>`).join("");
  const productFields = `<label>Produto do cardápio<select class="select" data-preview-product><option value="">Escolher produto</option>${options}</select></label><label>Segundo produto<select class="select" data-preview-second><option value="">Opcional</option>${options}</select></label>`;
  const template = automationMessages().find(item => item.channel === channel)?.text || "";
  const offer = selected.map(p=>`${safe(p.name)} · ${money(p.price)}`).join("<br>");
  const preview = `<div class="automation-two"><form class="automation-form" data-channel-preview><label>Canal<select class="select" data-change="channel-preview">${automationOptions(automationChannels,channel)}</select></label>${productFields}<label>Mensagem<textarea class="field" rows="4" data-preview-text>${safe(template)}</textarea></label></form><section class="automation-preview"><h3>Como o cliente pode receber</h3><strong>${safe(channel)} · ${safe(state.business.name)}</strong><p data-preview-output>${safe(automationMessagePreview(template,"cliente"))}</p><div data-preview-offer>${offer}</div><small data-preview-counter></small></section></div>`;
  const cards = automationChannels.map(name => {
    const results = (state.museResults || []).filter(r=>r.channel===name || (name==="WhatsApp Web" && r.channel==="WhatsApp"));
    return `<article class="automation-template"><div><h3>${safe(name)}</h3><small>${results.reduce((s,r)=>s+num(r.reached),0)} contatos alcançados</small><p>${money(results.reduce((s,r)=>s+num(r.revenue),0))} em vendas informadas</p></div><button type="button" class="btn btn-small" data-auto-channel="${safe(name)}">Preparar campanha</button></article>`;
  }).join("");
  return automationPanel("Prévia por canal",preview,"Simulação para preparar a mensagem")+automationPanel("Canais de comunicação",`<div class="automation-templates">${cards}</div>`);
}
function updateChannelPreview(form) {
  const box = form.nextElementSibling;
  const text = form.querySelector("[data-preview-text]").value;
  const ids = new Set([form.querySelector("[data-preview-product]").value, form.querySelector("[data-preview-second]").value]);
  box.querySelector("[data-preview-output]").textContent = automationMessagePreview(text,"cliente");
  const products = state.products.filter(p => p.active && ids.has(String(p.id)));
  box.querySelector("[data-preview-offer]").innerHTML = products.map(p=>`<p><strong>${safe(p.name)}</strong> · ${money(p.price)}</p>`).join("");
  box.querySelector("[data-preview-counter]").textContent = ui.previewChannel === "SMS" ? `${text.length} caracteres · referência de 160 por SMS simples` : "";
}
function compareCampaignResults(records) {
  const groups = new Map();
  for (const entry of records) {
    const key = JSON.stringify([entry.campaignId || entry.campaign, entry.channel]);
    if (!groups.has(key)) groups.set(key, { name: entry.campaign, channel: entry.channel, reached: 0, orders: 0, investment: 0, revenue: 0 });
    const group = groups.get(key);
    for (const field of ["reached", "orders", "investment", "revenue"]) group[field] += num(entry[field]);
  }
  const rows = Array.from(groups.values()).sort((a, b) => b.revenue - a.revenue).map(group => `<tr><td>${safe(group.name)}</td><td>${safe(group.channel)}</td><td>${group.reached}</td><td>${group.orders}</td><td>${money(group.investment)}</td><td>${money(group.revenue)}</td><td>${group.reached ? (100 * group.orders / group.reached).toLocaleString("pt-BR", {maximumFractionDigits:1}) + "%" : "—"}</td><td>${group.investment ? money(group.revenue / group.investment) : "—"}</td><td>${group.orders ? money(group.investment / group.orders) : "—"}</td></tr>`).join("");
  return rows ? automationPanel("Comparar campanhas e canais", `<div class="table-wrap"><table class="data-table"><thead><tr><th>Campanha</th><th>Canal</th><th>Alcance</th><th>Pedidos</th><th>Investimento</th><th>Vendas</th><th>Conversão</th><th>Retorno por R$ 1</th><th>Custo por pedido</th></tr></thead><tbody>${rows}</tbody></table></div>`) : "";
}
function automationResults() {
  const range=automationPeriod(),records=(state.museResults||[]).filter(r=>inAutomationPeriod(r.createdAt,range)),sum=key=>records.reduce((s,r)=>s+num(r[key]),0);
  const investment=sum("investment"),revenue=sum("revenue"),orders=sum("orders"),reached=sum("reached");
  const totals=automationMetrics([["Alcançados",reached],["Cliques",sum("clicks")],["Taxa de cliques",reached ? (100*sum("clicks")/reached).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%" : "—"],["Respostas",sum("responses")],["Pedidos atribuídos",orders],["Vendas atribuídas",money(revenue)],["Investimento",money(investment)],["Retorno por R$ 1",investment?money(revenue/investment):"—"],["Conversão em pedido",reached?`${(100*orders/reached).toLocaleString("pt-BR",{maximumFractionDigits:1})}%`:"—"],["Custo por pedido",orders?money(investment/orders):"—"]]);
  const choices=(state.museCampaigns||[]).map(c=>`<option value="${safe(c.name)}"></option>`).join("");
  const form=`<form data-form="auto-result" class="automation-form"><div class="automation-filters"><label>Campanha<input class="field" name="campaign" list="automation-campaign-names" required><datalist id="automation-campaign-names">${choices}</datalist></label><label>Canal<select class="select" name="channel">${automationOptions(automationChannels)}</select></label></div><div class="automation-filters">${[["reached","Alcançados"],["clicks","Cliques"],["responses","Respostas"],["orders","Pedidos"],["revenue","Vendas (R$)"],["investment","Investimento (R$)"]].map(([k,l])=>`<label>${l}<input name="${k}" class="field" type="number" min="0" step="${["revenue","investment"].includes(k)?".01":"1"}" value="0" required></label>`).join("")}</div><button class="btn btn-primary" type="submit">Registrar resultado</button></form>`;
  const rows=records.map(r=>`<article><div><strong>${safe(r.campaign)}</strong><small>${safe(r.channel)} · ${dateTime(r.createdAt)}</small><small>${num(r.reached)} alcançados · ${num(r.responses)} respostas · ${num(r.orders)} pedidos</small></div><div><strong>${money(r.revenue)}</strong><small>Investido ${money(r.investment||0)}</small></div></article>`).join("");
  return totals+compareCampaignResults(records)+automationPanel("Lançamentos por campanha e canal",`<div class="automation-entries">${rows||"<p>Nenhum resultado registrado neste período.</p>"}</div>`)+automationPanel("Registrar resultado manual",form);
}
function museWhatsAppNumber(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return "55" + digits;
  return /^55\d{10,11}$/.test(digits) ? digits : "";
}

const dispatchStatuses = ["Pendente", "Enviado", "Respondeu", "Comprou", "Descartado"];
const museQualifications = ["A avaliar", "Frio", "Morno", "Quente", "Sem interesse"];

function renderMuseDispatchList() {
  const filter = ui.museDispatchFilter || "Todos";
  const stage = ui.museDispatchStage || "Todas";
  const records = (state.manualCaptures || []).filter(r => r.actor === "muse" && r.kind === "message" && (stage === "Todas" || state.adsLeads.find(l=>l.id===r.leadId)?.stage===stage));
  const totals = automationMetrics(dispatchStatuses.slice(0,4).map(status =>
    [status, records.filter(r => (r.dispatchStatus || "Pendente") === status).length]));
  const rows = records.filter(r => filter === "Todos" || (r.dispatchStatus || "Pendente") === filter).map(r => {
    const lead = (state.adsLeads || []).find(l => l.id === r.leadId);
    const phone = museWhatsAppNumber(r.phone);
    const campaign = (state.museCampaigns || []).find(c => c.id === r.campaignId);
    const message = automationMessagePreview(r.notes, r.customerName, campaign?.coupon);
    const status = r.dispatchStatus || "Pendente";
    const link = phone && message && status !== "Descartado" && lead?.museQualification !== "Sem interesse"
      ? `<a class="btn btn-primary" href="https://wa.me/${phone}?text=${safe(encodeURIComponent(message))}" target="_blank" rel="noopener noreferrer">Enviar pelo WhatsApp</a>`
      : "<small>Envio indisponível. Confira o número, a mensagem e a qualificação.</small>";
    return `<article><div><strong>${safe(r.customerName || r.phone || "Contato")}</strong><small>${safe([r.phone,lead?.stage,lead?.museQualification || "A avaliar",r.campaign].filter(Boolean).join(" · "))}</small><p>${safe(message)}</p></div><div>${link}<label>Acompanhamento<select class="select" data-change="muse-dispatch-status" data-id="${safe(r.id)}">${automationOptions(dispatchStatuses,status)}</select></label></div></article>`;
  }).join("");
  const toolbar = `<div class="automation-filters"><label>Etapa do funil<select class="select" data-change="muse-dispatch-stage">${automationOptions(["Todas", ...FUNNEL_STAGES],stage)}</select></label><label>Status<select class="select" data-change="muse-dispatch-filter">${automationOptions(["Todos", ...dispatchStatuses],filter)}</select></label></div>`;
  return totals + automationPanel("Mensagens preparadas pelo Muse", toolbar + `<div class="automation-entries">${rows || "<p>Nenhuma mensagem para este filtro. O Muse pode preparar uma mensagem na área IA.</p>"}</div>`);
}

function renderDailyAds() {
  const date = ui.dailyAdsDate || localDateKey(new Date());
  const daily = (state.adsExpenses || []).find(item=>item.dailyAdsDate===date);
  const otherSpend = (state.adsExpenses || []).filter(item=>!item.dailyAdsDate && String(item.spentAt || "").slice(0,10)===date)
    .reduce((sum,item)=>sum+num(item.amount),0);
  const spend = num(daily?.amount) + otherSpend;
  const revenue = num(daily?.revenue), costs = num(daily?.costs);
  const form = `<form class="automation-form" data-form="auto-daily-ads"><input type="hidden" name="date" value="${safe(date)}"><div class="automation-filters">${[["amount","Gasto adicional de Ads (R$)"],["orders","Pedidos de Ads"],["revenue","Faturamento de Ads (R$)"],["costs","Outros custos dos pedidos (R$)"]].map(([key,label])=>`<label>${label}<input class="field" name="${key}" type="number" min="0" step="${key==="orders"?"1":".01"}" value="${num(daily?.[key])}" required></label>`).join("")}</div><small>Gastos de Ads já lançados para este dia ${money(otherSpend)}. Informe acima somente o que falta lançar.</small><button type="submit" class="btn btn-primary">Salvar dia</button></form>`;
  return automationPanel("Lançamento diário de Ads",`<label>Data<input class="field" type="date" data-change="daily-ads-date" value="${safe(date)}"></label>` + form) +
    automationMetrics([["Gasto total de Ads",money(spend)],["Pedidos de Ads",num(daily?.orders)],["Faturamento",money(revenue)],["Lucro após Ads e outros custos",money(revenue-spend-costs)]]);
}

const loyaltyPurchaseMinimum = 4;
const loyaltyGiftStatuses = ["A definir", "Separado", "Entregue"];
function renderLoyaltyGifts() {
  const customers = automationCustomers().filter(row => row.frequency >= loyaltyPurchaseMinimum)
    .sort((a,b) => b.frequency - a.frequency);
  const captures = (state.manualCaptures || []).filter(r => r.actor === "muse" && r.kind === "message");
  const rows = customers.map(({customer,frequency,lastDate}) => {
    const gift = customer.loyaltyGift || {};
    const draft = captures.filter(r=>String(r.customerId)===String(customer.id) && (r.dispatchStatus || "Pendente")==="Pendente")
      .sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    const phone = museWhatsAppNumber(draft?.phone || customer.phone);
    const campaign = (state.museCampaigns || []).find(c=>c.id===draft?.campaignId);
    const message = draft?.notes ? automationMessagePreview(draft.notes,customer.name,campaign?.coupon)
      : "Oi, " + String(customer.name || "tudo bem?").trim().split(" ")[0] + "! Obrigado por pedir novamente no " + state.business.name + ".";
    const latestLead = (state.adsLeads || []).filter(lead=>String(lead.customerId)===String(customer.id))
      .sort((a,b)=>String(b.lastActivityAt||"").localeCompare(String(a.lastActivityAt||"")))[0];
    const send = phone && latestLead?.museQualification !== "Sem interesse"
      ? `<a class="btn btn-primary" href="https://wa.me/${phone}?text=${safe(encodeURIComponent(message))}" target="_blank" rel="noopener noreferrer">Enviar pelo WhatsApp</a>`
      : "<small>Sem número válido ou contato marcado como sem interesse.</small>";
    return `<article><div><strong>${safe(customer.name)}</strong><small>${frequency} compras concluídas · Última compra ${safe(lastDate ? dateTime(lastDate) : "—")}</small><small>${draft?.notes?"Mensagem do Muse":"Sugestão de agradecimento"}</small><p>${safe(message)}</p>${send}</div><form class="automation-form" data-form="auto-loyalty-gift"><input type="hidden" name="id" value="${safe(customer.id)}"><label>Brinde<input class="field" name="gift" value="${safe(gift.name || "")}" maxlength="120" placeholder="Informe o brinde"></label><label>Status<select class="select" name="status">${automationOptions(loyaltyGiftStatuses,gift.status || "A definir")}</select></label><button type="submit" class="btn">Salvar brinde</button></form></article>`;
  }).join("");
  return automationPanel("Brindes", `<div class="automation-entries">${rows || "<p>Nenhum cliente da base do Muse tem quatro compras concluídas.</p>"}</div>`, customers.length + " clientes com quatro compras ou mais");
}

function renderAutomationAdmin() {
  const tab=automationTabs.includes(ui.museTab)?ui.museTab:"Painel";
  const routes={"WhatsApp Business":waRender,"Fidelidade e brindes":renderLoyaltyGifts,"Registro manual":()=>automationPanel("Registrar contato e preparar mensagem",captureFields("muse", true)),"Ads diário":renderDailyAds,"Lista de envios":renderMuseDispatchList,"Painel":()=>automationDashboard(automationCustomers()),"Funil":automationLeadRows,"Sua base":()=>automationBase(automationCustomers()),"Oportunidades":()=>automationOpportunities(automationCustomers()),"Campanhas":()=>automationCampaigns(automationCustomers()),"Mensagens prontas":automationMessagePage,"Canais":automationChannelsPage,"Resultado":automationResults};
  const nav=`<nav class="automation-tabs" aria-label="Opções do ADM">${automationTabs.map(t=>`<button type="button" data-auto-tab="${safe(t)}" ${t===tab?'aria-current="page"':""}>${safe(t)}</button>`).join("")}</nav>`;
  return `<div class="automation-area automation-admin">${pageHead(tab==="Painel"?"Dashboard de relacionamento":tab,"",["Painel","Funil","Resultado"].includes(tab)?automationPeriodPicker():"","Automação / ADM")}${nav}<div class="automation-content">${routes[tab]()}</div></div>`;
}

function captureDeliveryFields() {
  const drivers=Array.from(new Set(state.orders.filter(o=>o.type==="Delivery" && o.driverName).map(o=>o.driverName)));
  return `<div class="automation-form" data-auto-delivery hidden><label>Endereço de entrega<input class="field" name="address" autocomplete="street-address"></label><div class="form-row"><label>Entregador<input class="field" name="driver" list="auto-drivers" placeholder="Deixe vazio para enviar à fila"><datalist id="auto-drivers">${drivers.map(d=>`<option value="${safe(d)}"></option>`).join("")}</datalist></label><label>Link do mapa (opcional)<input class="field" name="mapsUrl" type="url" placeholder="https://"></label></div></div>`;
}
function captureFields(actor, manual = false) {
  const muse=actor==="muse", entries=manual?[["message","Preparar mensagem"],["conversation","Registrar conversa"]]:muse?Object.entries(automationKinds):[["local","Pedido local"],["delivery","Entrega"]];
  const workOptions=muse?`<label>Qualificação do contato<select class="select" name="qualification"><option value="">Manter qualificação</option>${automationOptions(museQualifications)}</select></label><div class="form-row"><label>Origem da conversa<select name="origin" class="select"><option value="">Manter origem registrada</option>${automationOptions(["Orgânico","Ads","Incerto"])}</select></label><label>Etapa do funil<select class="select" name="stage"><option value="">Manter etapa atual</option>${automationOptions(FUNNEL_STAGES)}</select></label></div><label>Campanha vinculada<select class="select" name="campaignId"><option value="">Sem campanha</option>${(state.museCampaigns||[]).map(c=>`<option value="${safe(c.id)}">${safe(c.name)}</option>`).join("")}</select></label><label data-auto-message ${manual?"":"hidden"}>Mensagem pronta<select class="select" name="template" data-change="auto-template">${automationTemplateOptions()}</select></label>`:"";
  return `<form class="automation-form" data-form="${muse?"auto-work":"auto-quick"}"><input type="hidden" name="entryId" value="${safe(makeId())}"><label>${muse?"O que o Muse fez?":"Tipo de pedido"}<select class="select" name="kind" data-change="auto-kind">${entries.map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label><div class="form-row"><label>Nome do cliente<input name="customerName" class="field" autocomplete="off"></label><label>Número do WhatsApp<input class="field" name="phone" type="tel" autocomplete="off" placeholder="DDD e número"></label></div>${workOptions}<label>${muse?"Registro da conversa ou texto preparado":"Anotação do pedido"}<textarea class="field" name="notes" rows="3" required></textarea></label>${captureDeliveryFields()}<button class="btn btn-primary" type="submit" data-auto-submit>${muse?"Registrar atividade":"Salvar anotação local"}</button></form>`;
}
function renderMobileCapture() {
  return `<section class="card automation-mobile-quick ${ui.mobileFullPdv?"show-full":""}"><div class="card-head"><h2>Pedido rápido</h2><button class="btn btn-small" type="button" data-auto-pdv>${ui.mobileFullPdv?"Voltar ao pedido rápido":"Abrir PDV completo"}</button></div>${ui.mobileFullPdv?"":`<div class="card-body">${captureFields("equipe")}${renderQuickNoteHistory()}</div>`}</section>`;
}
function renderQuickNoteHistory() {
  const rows=(state.manualCaptures||[]).filter(c=>c.mode==="Local"||c.kind==="local").slice(0,6);
  return rows.length?`<details class="automation-history"><summary>Anotações recentes</summary>${rows.map(c=>`<article><strong>${safe(c.customerName||"Balcão")}</strong><p>${safe(c.notes)}</p><small>${dateTime(c.createdAt)}</small></article>`).join("")}</details>`:"";
}
function renderAutomationWork() {
  const records=museWorkRows().sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const phones=new Set(records.map(r=>String(r.phone||"").replace(/\D/g,"")).filter(Boolean));
  const kpis=automationMetrics([["Total feito pela IA",records.length],["Números de WhatsApp registrados",phones.size],...Object.entries(automationKinds).map(([k,label])=>[label,records.filter(r=>r.kind===k).length])]);
  const history=(state.manualCaptures||[]).filter(r=>inAutomationPeriod(r.createdAt,automationPeriod())).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
  const list=history.map(r=>{
    const title=automationKinds[r.kind] || (r.mode==="Delivery"?"Registro de entrega":"Anotação local");
    const phone=r.phone || getCustomer(r.customerId)?.phone;
    const item=r.orderId?`<button type="button" class="btn btn-small" data-action="edit-order" data-order-id="${safe(r.orderId)}">Pedido ${safe(r.orderId)}</button>`:r.kind==="local" || !r.kind?`<button type="button" class="btn btn-small" data-action="open-muse-local" data-capture-id="${safe(r.id)}">Continuar no PDV</button>`:"";
    return `<article><div><strong>${safe(title)} · ${safe(r.customerName||phone||"Balcão")}</strong><small>${dateTime(r.createdAt)} · ${r.actor==="muse"?"Muse":r.actor==="equipe"?"Equipe":"Origem não identificada"}${phone?" · "+safe(phone):""}</small><p>${safe(r.notes)}</p>${r.campaign?`<small>${safe(r.campaign)}</small>`:""}</div>${item}</article>`;
  });
  const limit=ui.autoHistoryLimit||30;
  return `<div class="automation-area">${pageHead("Trabalho do Muse","Registre conversas, qualifique contatos e prepare mensagens. O ADM confirma os envios na Lista de envios.",automationPeriodPicker(),"Automação / IA")}<div class="automation-content">${kpis}${automationPanel("Registrar atividade do WhatsApp",captureFields("muse"))}${automationPanel("Histórico de atividades",`<div class="automation-entries">${list.slice(0,limit).join("")||"<p>Nenhum registro neste período.</p>"}</div>${list.length>limit?'<button type="button" class="btn" data-auto-more>Mostrar mais registros</button>':""}`,"Contagem da IA por registro identificado como Muse")}</div></div>`;
}
function ensureAutomationLead(record, origin, stage) {
  const contact=record.customerName||record.phone;
  if(!contact) return;
  const digits=String(record.phone||"").replace(/\D/g,"");
  const sameDigits=v=>digits && String(v||"").replace(/\D/g,"")===digits;
  state.adsLeads ||= [];
  let lead=state.adsLeads.find(l=>(record.customerId && l.customerId===record.customerId) || sameDigits(l.phone) || sameDigits(l.contact));
  if(!lead && !digits) lead=state.adsLeads.find(l=>!l.phone && String(l.contact||"").toLowerCase()===contact.toLowerCase());
  if(!lead){
    lead={id:makeId(),contact,createdAt:record.createdAt,origin:origin||"Incerto",originManual:true,platform:"WhatsApp",adsOrders:0,revenue:0,stageHistory:[]};
    state.adsLeads.unshift(lead);
  }
  lead.customerId=record.customerId || lead.customerId;
  lead.phone=record.phone || lead.phone;
  if(record.campaign) lead.campaign=record.campaign;
  if(origin) lead.origin=origin;
  const next=stage || lead.stage || FUNNEL_STAGES[0];
  if(next!==lead.stage) {
    lead.stage=next;
    (lead.stageHistory||=[]).push({stage:next,changedAt:record.createdAt});
    if(next==="Pedido confirmado") lead.convertedAt=record.createdAt;
  }
  lead.lastActivityAt=record.createdAt;
  record.leadId=lead.id;
}
function queueAutomationDelivery(record, driver) {
  const hasDraft=state.draftOrder && (state.editOrderId || state.draftOrder.items.length || String(state.draftOrder.notes||"").trim() || state.draftOrder.customerId || state.draftOrder.deliveryAddress || state.draftOrder.type!=="Balcão");
  let next=Math.max(1,Number(state.nextOrder)||1);
  const occupied=new Set(state.orders.map(o=>String(o.id)));
  if(hasDraft) occupied.add(String(state.draftOrder.id));
  while(occupied.has(pad(next))) next++;
  const order={id:pad(next),type:"Delivery",channel:record.actor==="muse"?"WhatsApp":"Delivery",table:null,customerId:record.customerId,notes:record.notes,deliveryAddress:record.address,googleMapsUrl:record.mapsUrl,createdAt:record.createdAt,status:"Aguardando entregador",deliveryFee:num(state.business.deliveryFee??6),items:[],payments:[],handoffHistory:[],manualCaptureId:record.id};
  if(driver) {order.driverName=driver;order.assignedAt=record.createdAt;}
  state.orders.unshift(order);
  state.nextOrder=next+1;
  if(!hasDraft && state.draftOrder?.id===order.id) state.draftOrder.id=pad(state.nextOrder);
  record.orderId=order.id;
  record.status=driver?`Atribuído a ${driver}`:"Enviado à fila do Delivery";
}
function saveAutomationWork(data, actor) {
  const kind=String(data.kind),notes=String(data.notes||"").trim(),name=String(data.customerName||"").trim(),phone=String(data.phone||"").trim();
  const address=String(data.address||"").trim(),mapsUrl=String(data.mapsUrl||"").trim();
  if(!Object.hasOwn(automationKinds,kind) || !notes) return notify("Informe a atividade e a anotação.", "error");
  if(actor==="equipe" && !["local","delivery"].includes(kind)) return;
  if((kind==="conversation" || kind==="message") && !name && !phone) return notify("Informe o nome ou número do contato para atualizar o funil.","error");
  if(kind==="delivery" && !address && !mapsUrl) return notify("Informe o endereço ou o link do mapa para a entrega.","error");
  if(kind==="delivery" && mapsUrl && !/^https?:\/\//i.test(mapsUrl)) return notify("Confira o link do mapa.","error");
  const records=state.manualCaptures||=[];
  if(!data.entryId || records.some(r=>r.id===data.entryId)) return;
  const customer=findOrCreateMuseCustomer(name,phone,kind==="delivery"?address:"");
  const campaign=(state.museCampaigns||[]).find(c=>c.id===data.campaignId);
  const record={id:data.entryId,actor,kind,mode:kind==="delivery"?"Delivery":kind==="local"?"Local":"Conversa",customerId:customer?.id||null,customerName:name||customer?.name||"",phone:phone||customer?.phone||"",address:kind==="delivery"?address:"",mapsUrl:kind==="delivery"?mapsUrl:"",notes,createdAt:nowIso(),status:automationKinds[kind],orderId:null,campaignId:campaign?.id || null,campaign:campaign?.name || "",templateId:kind==="message"?data.template||null:null};
  if(actor==="muse") ensureAutomationLead(record,["Ads","Orgânico","Incerto"].includes(data.origin)?data.origin:"",FUNNEL_STAGES.includes(data.stage)?data.stage:"");
  if (actor === "muse" && museQualifications.includes(data.qualification)) {
    const lead = (state.adsLeads || []).find(item => item.id === record.leadId);
    if (lead) lead.museQualification = data.qualification;
  }
  if(kind==="delivery") queueAutomationDelivery(record,String(data.driver||"").trim());
  records.unshift(record);
  persist();render();notify(kind==="delivery"?`Pedido ${record.orderId} · ${record.status}.`:kind==="local"?"Anotação local salva.":"Atividade registrada no histórico do Muse.");
}
function handleAutomationSubmit(form,data) {
  if(waSubmit(form)) return true;
  const type=form.dataset.form;
  if(!type.startsWith("auto-")) return false;
  if(type==="auto-work" || type==="auto-quick") {saveAutomationWork(data,type==="auto-work"?"muse":"equipe");return true;}
  if (type === "auto-loyalty-gift") {
    const row = automationCustomers().find(row=>String(row.customer.id)===data.id && row.frequency >= loyaltyPurchaseMinimum);
    const name = String(data.gift || "").trim();
    if (!row || !loyaltyGiftStatuses.includes(data.status)) return true;
    if (!name && data.status !== "A definir") { notify("Informe o brinde antes de alterar o status.","error");return true; }
    row.customer.loyaltyGift = {name,status:data.status,updatedAt:nowIso()};
    persist();render();notify("Brinde salvo.");return true;
  }
  if (type === "auto-daily-ads") {
    const {date} = data;
    const values = Object.fromEntries(["amount","orders","revenue","costs"].map(key=>[key,Number(data[key])]));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Object.values(values).some(n=>!Number.isFinite(n)||n<0) || !Number.isInteger(values.orders)) {notify("Confira os valores do dia.","error");return true;}
    const expenses = state.adsExpenses ||= [];
    const index = expenses.findIndex(item=>item.dailyAdsDate===date);
    const entry = {id:"ads-dia-"+date,dailyAdsDate:date,spentAt:date+"T12:00:00-03:00",platform:"Ads",campaign:"Consolidado diário",...values};
    if (index < 0) expenses.push(entry); else expenses[index] = entry;
    ui.dailyAdsDate=date;persist();render();notify("Ads do dia salvo.");return true;
  }
  if(type==="auto-base") {ui.autoSegment=data.segment;ui.autoBaseFilter=String(data.query||"").trim();ui.autoContactFilter=data.contact;ui.autoOrdersMin=Math.max(0,Math.floor(num(data.ordersMin)));ui.autoBasePage=0;render();return true;}
  if(type==="auto-message"){
    const name=String(data.name||"").trim(),message=String(data.text||"").trim();
    if(!name || !message) {notify("Preencha o nome e o texto da mensagem.","error");return true;}
    const id=data.id || makeId(),records=state.museMessages||=[], index=records.findIndex(m=>m.id===id), record={id,name,text:message,type:data.type,channel:data.channel};
    if(index<0) records.push(record);else records[index]=record;
    ui.autoEditMessage=null;persist();render();notify("Mensagem pronta salva.");return true;
  }
  if (type === "auto-campaign-duplicate") {
    const c = (state.museCampaigns || []).find(item => item.id === data.id);
    if (!c || !automationChannels.includes(data.channel)) return true;
    state.museCampaigns.unshift({ ...c, id:makeId(), name:c.name+" · Cópia", channel:data.channel, status:"Rascunho", createdAt:nowIso() });
    ui.campaignStatus = "Rascunho"; ui.campaignChannel = "Todos";
    persist();render();notify("Cópia salva como rascunho.");return true;
  }
  if(type==="auto-campaign") {
    if(form.querySelector?.('[type="submit"]')?.hidden) return true;
    const c=readCampaign(form);
    if(!c.name || !c.message || !c.weekdays.length || (c.start && c.end && c.end<c.start) || (c.hourMode==="Intervalo de horário" && c.to<c.from)){notify("Confira nome, mensagem, dias da semana e intervalo da campanha.","error");return true;}
    (state.museCampaigns||=[]).unshift({...c,id:makeId(),createdAt:nowIso(),status:"Rascunho"});
    persist();render();notify("Campanha manual salva.");return true;
  }
  if(type==="auto-result") {
    const campaign=String(data.campaign||"").trim();
    if(!campaign){notify("Informe a campanha.","error");return true;}
    const linked=(state.museCampaigns||[]).find(c=>c.name===campaign);
    (state.museResults||=[]).unshift({id:makeId(),campaign,campaignId:linked?.id||null,channel:data.channel,reached:num(data.reached),clicks:num(data.clicks),responses:num(data.responses),orders:num(data.orders),revenue:num(data.revenue),investment:num(data.investment),createdAt:nowIso()});
    persist();render();notify("Resultado da campanha salvo.");return true;
  }
  return false;
}
function moveCampaignStep(button) {
  const form = button.form;
  const steps = Array.from(form.querySelectorAll("[data-campaign-step]"));
  const current = steps.findIndex(step => !step.hidden);
  const fields = step => Array.from(step.querySelectorAll("input, select, textarea"));
  if (Number(button.dataset.campaignDirection) > 0 && fields(steps[current]).some(field => !field.reportValidity())) return;
  const next = Math.max(0, Math.min(steps.length - 1, current + Number(button.dataset.campaignDirection)));
  if (next === steps.length - 1) updateCampaignPreview(form);
  steps.forEach((step, index) => { step.hidden = index !== next; });
  form.querySelector('[data-campaign-direction="-1"]').hidden = next === 0;
  form.querySelector('[data-campaign-direction="1"]').hidden = next === steps.length - 1;
  form.querySelector('[type="submit"]').hidden = next !== steps.length - 1;
  form.querySelector("[data-campaign-progress]").textContent = `Etapa ${next + 1} de ${steps.length}`;
  fields(steps[next])[0]?.focus();
}
function handleAutomationClick(target) {
  if(waClick(target)) return true;
  const d=target.dataset;
  if(d.sendStage){ui.museDispatchStage=d.sendStage;ui.museTab="Lista de envios";render();return true;}
  if (d.autoSaveAudience !== undefined) {
    const form = target.form;
    const name = form.elements.audienceName.value.trim();
    if (!name) { notify("Informe o nome do público.", "error"); return true; }
    const {segments,minDays,minOrders,minAverage,favorite,optIn} = readCampaign(form);
    const audience = {id:makeId(),name,segments,minDays,minOrders,minAverage,favorite,optIn};
    (state.museAudiences ||= []).push(audience);
    const select = form.querySelector('[data-change="auto-saved-audience"]');
    select.add(new Option(name,audience.id,true,true));
    persist();notify("Público salvo.");return true;
  }
  if(d.campaignDirection){moveCampaignStep(target);return true;}
  if(d.view==="museAdmin" || d.view==="museAutomation"){ui.automationOpen=false;if(d.view==="museAdmin")ui.museTab="Painel";setView(d.view);return true;}
  if(automationTabs.includes(d.autoEntry)){ui.automationOpen=false;ui.museTab=d.autoEntry;setView("museAdmin");return true;}
  if(d.autoTab){ui.museTab=d.autoTab;if(ui.view==="whatsappBusiness"){setView("museAdmin");}else render();return true;}
  if(d.autoSegment || d.autoPublic){ui.museTab="Sua base";ui.autoSegment=d.autoSegment || d.autoPublic;ui.autoBaseFilter="";ui.autoContactFilter="Todos";ui.autoOrdersMin=0;ui.autoBasePage=0;render();return true;}
  if(d.autoStage){ui.autoStage=d.autoStage;render();return true;}
  if(d.autoPage!==undefined){ui.autoBasePage=Number(d.autoPage);render();return true;}
  if(d.autoAudience || d.autoChannel){ui.autoCampaignType=d.autoAudience||"Recorrência";ui.autoChannel=d.autoChannel||"";ui.museTab="Campanhas";render();return true;}
  if(d.autoEdit!==undefined){ui.autoEditMessage=d.autoEdit;render();document.querySelector('[data-form="auto-message"] [name="name"]')?.focus();return true;}
  if(d.autoCopy){const t=automationMessages().find(m=>m.id===d.autoCopy);if(t && navigator.clipboard) navigator.clipboard.writeText(t.text).then(()=>notify("Texto copiado.")).catch(()=>notify("Selecione o texto e use Copiar.","error"));else notify("Selecione o texto e use Copiar.");return true;}
  if(d.autoPdv!==undefined){ui.mobileFullPdv=!ui.mobileFullPdv;render();return true;}
  if(d.autoMore!==undefined){ui.autoHistoryLimit=(ui.autoHistoryLimit||30)+30;render();return true;}
  return false;
}
function updateCampaignPreview(form) {
  const c=readCampaign(form);
  form.querySelector("[data-auto-preview]").textContent=automationMessagePreview(c.message,"cliente",c.coupon);
  form.querySelector("[data-auto-length]").textContent=c.message.length+" caracteres";
  const audience = campaignAudience(automationCustomers(), c);
  form.querySelector("[data-auto-count]").textContent = audience.length + " clientes no público";
  const sms = c.channel === "SMS";
  const email = c.channel === "E-mail";
  const reachable = audience.filter(({customer}) => email ? customer.email :
    sms || ["WhatsApp Web","RCS","Telefone"].includes(c.channel) ? customer.phone : false).length;
  form.querySelector("[data-auto-estimate]").textContent =
    email || sms || ["WhatsApp Web","RCS","Telefone"].includes(c.channel)
      ? `${reachable} contatos com dados para este canal. Custo estimado ${c.costPerContact > 0 ? money(reachable * c.costPerContact) : "a informar"}.`
      : "Alcance a confirmar manualmente para este canal.";
}
function handleAutomationChange(target) {
  const k=target.dataset.change, form=target.form;
  if(k==="muse-dispatch-stage"){ui.museDispatchStage=target.value;render();return true;}
  if(k==="daily-ads-date"){if(target.value){ui.dailyAdsDate=target.value;render();}return true;}
  if (k === "channel-preview") { ui.previewChannel=target.value;render();const form=ROOT.querySelector("[data-channel-preview]");if(form)updateChannelPreview(form);return true; }
  if (target.matches?.("[data-preview-text], [data-preview-product], [data-preview-second]")) { updateChannelPreview(target.form);return true; }
  if (k === "muse-dispatch-filter") { ui.museDispatchFilter=target.value; render(); return true; }
  if (k === "muse-dispatch-status") {
    const record = (state.manualCaptures || []).find(r => r.id === target.dataset.id && r.actor === "muse" && r.kind === "message");
    if (record && dispatchStatuses.includes(target.value)) {
      record.dispatchStatus = target.value;
      record.dispatchUpdatedAt = nowIso();
      persist(); render();
    }
    return true;
  }
  if (k === "campaign-filter-channel" || k === "campaign-filter-status") {
    ui[k === "campaign-filter-channel" ? "campaignChannel" : "campaignStatus"] = target.value;
    render();return true;
  }
  if (k === "campaign-update-status") {
    const c = (state.museCampaigns || []).find(item => item.id === target.dataset.id);
    if (c && campaignStatuses.includes(target.value)) { c.status=target.value; persist();render(); }
    return true;
  }
  if(k==="auto-permission"){const c=getCustomer(target.dataset.customerId);if(c){c.automationOptIn=target.checked;persist();}return true;}
  if(["auto-start","auto-end","auto-period"].includes(k)){if(k==="auto-period")ui.automationPeriod=target.value;else if(k==="auto-start"&&target.value)ui.automationStart=target.value;else if(k==="auto-end"&&target.value)ui.automationEnd=target.value;render();return true;}
  if(!form || !form.dataset.form?.startsWith("auto-")) return false;
  if(k==="auto-kind"){
    const delivery=target.value==="delivery",message=target.value==="message",box=form.querySelector("[data-auto-delivery]");
    box.hidden=!delivery;
    for(const field of box.querySelectorAll("input"))field.disabled=!delivery;
    const models=form.querySelector("[data-auto-message]");if(models)models.hidden=!message;
    form.querySelector("[data-auto-submit]").textContent=delivery?"Enviar ao entregador":target.value==="local"?"Salvar anotação local":"Registrar atividade";
  }
  if (k === "auto-saved-audience") {
    const audience = (state.museAudiences || []).find(item => item.id === target.value);
    if (audience) {
      form.querySelectorAll('[name="segments"]').forEach(input => { input.checked = audience.segments.includes(input.value); });
      for (const name of ["minDays","minOrders","minAverage","favorite"]) form.elements[name].value = audience[name];
      form.elements.optIn.checked = audience.optIn;
    }
  }
  if(k==="auto-type") {
    const segments=automationAudiences[target.value]||[];
    form.querySelectorAll('[name="segments"]').forEach(el=>el.checked=segments.includes(el.value));
    const model=automationMessages().find(m=>m.type===target.value);
    if(model){form.elements.template.value=model.id;form.elements.message.value=model.text;}
  }
  if(k==="auto-template"){
    const t=automationMessages().find(m=>m.id===target.value);
    if(t && form.elements.message) form.elements.message.value=t.text;
    if(t && form.elements.notes) form.elements.notes.value=automationMessagePreview(t.text,form.elements.customerName.value);
  }
  if(k==="auto-hours"){
    const fixed=target.value==="Horário fixo",interval=target.value==="Intervalo de horário";
    for(const [field,enabled] of [["from",fixed||interval],["to",interval]]) {
      form.elements[field].disabled=!enabled;form.elements[field].required=enabled;form.elements[field].closest("label").hidden=!enabled;
    }
  }
  if(form.dataset.form==="auto-campaign")updateCampaignPreview(form);
  return true;
}


// WhatsApp Business: persisted planning only; no transport or credentials in the browser.
function waDefaults(){
 return [["new","Novos contatos"],["unanswered","Clientes sem resposta"],["abandoned","Pedidos abandonados"],["menu","Solicitaram cardápio"],["first","Primeira compra"],["repeat","Clientes recorrentes"],["vip","Clientes VIP"],["loyalty","Fidelidade · quatro compras"],["inactive","Clientes inativos"],["lost","Clientes perdidos"],["ads","Clientes de Ads"],["unhappy","Clientes insatisfeitos"],["birthday","Aniversariantes"]].map(([id,name])=>({id,name,enabled:false,minOrders:id==="loyalty"?4:id==="repeat"?2:id==="first"?1:0,minDays:id==="inactive"?15:id==="lost"?60:0}));
}

function waFunnels(){
 const saved=Array.isArray(state.whatsappFunnels)?state.whatsappFunnels:[];
 return [...waDefaults().map(f=>({...f,...saved.find(x=>x.id===f.id)})),...saved.filter(f=>!waDefaults().some(x=>x.id===f.id))];
}

function waStats(){
 const map=new Map();
 for(const o of state.orders||[]){if(o.status!=="Concluído"||!o.customerId)continue;const k=String(o.customerId);const prev=map.get(k)||{count:0,last:0};prev.count++;prev.last=Math.max(prev.last,Date.parse(o.completedAt||o.createdAt)||0);map.set(k,prev);}
 return (state.customers||[]).map(c=>{const a=map.get(String(c.id))||{count:0,last:0};return {customer:c,count:a.count,days:a.last?Math.max(0,Math.floor((Date.now()-a.last)/86400000)):null};});
}

function waAudience(f){
 const rows=waStats(); const valid=["first","repeat","loyalty","inactive","lost","ads","custom"];
 if(!valid.includes(f.id)&&!f.id.startsWith("custom-"))return null;
 const ads=new Set((state.adsLeads||[]).filter(l=>l.origin==="Ads"||l.source==="Ads").map(l=>String(l.customerId||"")).filter(Boolean));
 return rows.filter(r=>r.count>=f.minOrders&&(!f.minDays||(r.days!==null&&r.days>=f.minDays))&&(f.id!=="first"||r.count===1)&&(f.id!=="ads"||ads.has(String(r.customer.id))));
}

function waRender(){
 const tab=ui.waTab||"Conversas e envios", tabs=["Conversas e envios","Visão geral","Funis inteligentes","Campanhas","Editor visual","IA e controles"];
 const nav=`<nav class="wa-nav">${tabs.map(t=>`<button type="button" data-wa-tab="${safe(t)}" aria-current="${t===tab?"page":"false"}">${safe(t)}</button>`).join("")}</nav>`;
 const latest=waInboxRows(state).find(r=>r.whatsappSource==="lovable"&&r.whatsappMessageId);
 const notice=`<div class="wa-status">${icon("lock")}<div><strong>WhatsApp em modo de captação</strong><span>${latest?"Última mensagem oficial registrada: "+safe(dateTime(latest.createdAt))+".":"Ainda não há mensagem oficial registrada nesta caixa."} O CRM não envia respostas nem cria pedidos automaticamente.</span></div></div>`;
 const records=state.whatsappDrafts||[], funnels=waFunnels(), enabled=funnels.filter(f=>f.enabled).length;
 let body="";
 if(tab==="Visão geral"){
  const purchases=waStats(), orders=(state.orders||[]).filter(o=>o.channel==="WhatsApp"&&o.status!=="Cancelado"&&inAutomationPeriod(o.createdAt,automationPeriod())), completed=orders.filter(o=>o.status==="Concluído");
  body=automationMetrics([["Clientes cadastrados",purchases.length],["Fidelidade · 4+ compras",purchases.filter(r=>r.count>=4).length],["Funis configurados",enabled],["Campanhas em preparação",records.filter(r=>r.status!=="Encerrada").length]])+automationPanel("Pedidos com origem WhatsApp",automationPeriodPicker()+automationMetrics([["Pedidos registrados",orders.length],["Faturamento concluído",money(completed.reduce((s,o)=>s+orderTotal(o),0))],["Taxas de entrega separadas",money(completed.reduce((s,o)=>s+num(o.deliveryFee),0))]])+"<p>Indicadores calculados exclusivamente dos registros existentes. Conversões de mensagens e ROAS aguardam eventos verificados.</p>");
 }
 if(tab==="Funis inteligentes"){
  const editing=funnels.find(f=>f.id===ui.waEditFunnel);
  body=`<div class="wa-grid">${funnels.map(f=>{const audience=waAudience(f);return `<article class="wa-tile"><small>${f.enabled?"Configurado":"Desativado"}</small><h3>${safe(f.name)}</h3><strong>${audience===null?"—":audience.length}</strong><p>${audience===null?"Depende de dados de conversas ou critério específico":"Clientes correspondentes aos critérios cadastrados"}</p><button class="btn btn-small" data-wa-edit-funnel="${safe(f.id)}">Editar regras</button></article>`}).join("")}</div>`+automationPanel(editing?"Editar funil":"Criar funil personalizado",`<form data-form="auto-wa-funnel" class="automation-form"><input type="hidden" name="id" value="${safe(editing?.id||"")}"><label>Nome<input class="field" name="name" required maxlength="100" value="${safe(editing?.name||"")}"></label><div class="form-row"><label>Mínimo de compras<input class="field" type="number" min="${editing?.id==="loyalty"?4:0}" name="minOrders" value="${editing?.minOrders||0}" required></label><label>Dias sem comprar<input class="field" type="number" min="0" name="minDays" value="${editing?.minDays||0}" required></label></div><label><input type="checkbox" name="enabled" ${editing?.enabled?"checked":""}> Habilitar regra de segmentação (não habilita envio)</label><button class="btn btn-primary" type="submit">Salvar funil</button>${editing?'<button type="button" class="btn" data-wa-edit-funnel="">Novo funil</button>':""}</form>`);
 }
 if(tab==="Campanhas"){
  const edit=records.find(r=>r.id===ui.waEditDraft)||{};
  const f=(key,label,min=1,step=1)=>`<label>${safe(label)}<input class="field" name="${key}" type="number" min="${min}" step="${step}" required value="${safe(edit[key]??"")}"></label>`;
  body=automationPanel("Planejamento de campanhas",`<form class="automation-form" data-form="auto-wa-draft"><input type="hidden" name="id" value="${safe(edit.id||"")}"><label>Nome<input name="name" class="field" required maxlength="120" value="${safe(edit.name||"")}"></label><label>Funil<select class="select" name="funnelId" required><option value="">Escolher</option>${funnels.map(x=>`<option value="${safe(x.id)}" ${edit.funnelId===x.id?"selected":""}>${safe(x.name)}</option>`).join("")}</select></label><label>Público-alvo / critérios adicionais<textarea class="field" name="audience" rows="2">${safe(edit.audience||"")}</textarea></label><div class="wa-grid">${f("maxContacts","Máximo de clientes")}${f("perMinute","Mensagens/minuto")}${f("perHour","Mensagens/hora")}${f("perDay","Mensagens/dia")}${f("maxMessages","Limite total")}${f("maxPerContact","Limite por cliente")}${f("intervalSeconds","Intervalo entre envios (s)")}${f("contactCooldownSeconds","Intervalo entre campanhas (s)")}${f("budget","Orçamento máximo (R$)",0,.01)}${f("priority","Prioridade",1)}</div><div class="form-row"><label>Início<input type="date" name="start" class="field" required value="${safe(edit.start||"")}"></label><label>Fim<input type="date" name="end" class="field" required value="${safe(edit.end||"")}"></label><label>Das<input type="time" name="from" class="field" required value="${safe(edit.from||"")}"></label><label>Até<input type="time" name="to" class="field" required value="${safe(edit.to||"")}"></label></div><div class="automation-checks">${["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map(d=>`<label><input type="checkbox" name="days" value="${d}" ${(edit.days||[]).includes(d)?"checked":""}>${d}</label>`).join("")}</div><label>Excluir clientes (IDs, separados por vírgula)<input class="field" name="excluded" value="${safe(edit.excluded||"")}"></label><label>Execução<select class="select" name="recurrence">${automationOptions(["Única","Recorrente"],edit.recurrence)}</select></label><label>Aprovação<select class="select" name="approval">${automationOptions(["Manual","Automática previamente autorizada"],edit.approval)}</select></label><label>Mensagem para revisão<textarea class="field" name="message" required rows="4">${safe(edit.message||"")}</textarea></label><button class="btn btn-primary" type="submit">Salvar rascunho</button>${edit.id?'<button type="button" class="btn" data-wa-edit-draft="">Novo rascunho</button>':""}</form>`)+automationPanel("Campanhas configuradas",`<div class="automation-entries">${records.map(r=>`<article><div><strong>${safe(r.name)}</strong><small>${safe(r.status)} · ${safe(r.maxMessages)} mensagens planejadas</small><p>${safe(r.message)}</p></div><div class="wa-actions"><button class="btn btn-small" data-wa-edit-draft="${safe(r.id)}">Editar</button><button class="btn btn-small" data-wa-copy-draft="${safe(r.id)}">Duplicar</button><button class="btn btn-small" data-wa-close-draft="${safe(r.id)}" ${r.status==="Encerrada"?"disabled":""}>Encerrar</button></div></article>`).join("")||"<p>Nenhum rascunho registrado.</p>"}</div>`);
 }
 if(tab==="Editor visual"){
  const steps=state.whatsappFlowSteps||[], kinds=["Gatilho","Condição E","Condição OU","Filtro","Ação","Espera","Mensagem","Análise por IA","Ramificação","Atualizar funil","Encerrar"];
  const edit=steps.find(s=>s.id===ui.waEditStep)||{};
  const links=(selected)=>`<option value="">Sem conexão</option>${steps.filter(s=>s.id!==edit.id).map(s=>`<option value="${safe(s.id)}" ${selected===s.id?"selected":""}>${safe(s.label)}</option>`).join("")}`;
  body=automationPanel("Fluxo de automação · projeto",`<div class="wa-flow">${steps.map(s=>`<article class="wa-tile"><small>${safe(s.kind)}</small><h3>${safe(s.label)}</h3><p>${safe(s.config)}</p><small>Próximo: ${safe(steps.find(x=>x.id===s.next)?.label||"—")} · Alternativa: ${safe(steps.find(x=>x.id===s.other)?.label||"—")}</small><button class="btn btn-small" data-wa-edit-step="${safe(s.id)}">Editar bloco</button></article>`).join("")||"<p>Adicione o primeiro bloco para construir o fluxo.</p>"}</div><form class="automation-form" data-form="auto-wa-step"><input name="id" type="hidden" value="${safe(edit.id||"")}"><div class="form-row"><label>Tipo<select class="select" name="kind">${automationOptions(kinds,edit.kind)}</select></label><label>Nome<input class="field" name="label" required value="${safe(edit.label||"")}"></label></div><label>Regra ou ação<textarea class="field" name="config" rows="2">${safe(edit.config||"")}</textarea></label><div class="form-row"><label>Conexão principal<select name="next" class="select">${links(edit.next)}</select></label><label>Conexão alternativa<select name="other" class="select">${links(edit.other)}</select></label></div><button class="btn btn-primary" type="submit">Salvar bloco</button><button class="btn" type="button" data-wa-edit-step="">Novo bloco</button></form><p>O desenho é persistido no CRM; execução no servidor ainda não disponível.</p>`);
 }
 if(tab==="Conversas e envios")body=waInboxView();
 if(tab==="IA e controles")body=automationPanel("Provedores de inteligência artificial","<p>Gemini, OpenAI e DeepSeek: nenhuma credencial verificada para este módulo. O cadastro seguro depende de armazenamento de segredos no servidor. Não insira chaves em campos do CRM ou no GitHub.</p>")+automationPanel("Controle de execução","<p>Todos os disparos deste módulo permanecem bloqueados. O registro de pedidos existente não foi alterado.</p><a href=\"https://lovable.dev\" target=\"_blank\" rel=\"noopener noreferrer\">Abrir Lovable para conferir a conexão</a>");
 return `<section class="wa-center">${notice}${nav}${body}</section>`;
}

function waSubmit(form){
 if(waInboxSubmit(form))return true;
 const type=form.dataset.form;if(!["auto-wa-funnel","auto-wa-draft","auto-wa-step"].includes(type))return false;
 const fd=new FormData(form), val=k=>String(fd.get(k)||"").trim(), int=k=>Number(val(k));
 if(type==="auto-wa-funnel"){
  const id=val("id")||"custom-"+makeId(), name=val("name"), minOrders=int("minOrders"),minDays=int("minDays");
  if(!name||!Number.isSafeInteger(minOrders)||minOrders<(id==="loyalty"?4:0)||!Number.isSafeInteger(minDays)||minDays<0){notify("Confira as regras.","error");return true;}
  const rows=state.whatsappFunnels||=[];const row={id,name,minOrders,minDays,enabled:fd.has("enabled")},i=rows.findIndex(x=>x.id===id);if(i<0)rows.push(row);else rows[i]=row;ui.waEditFunnel="";
 }
 if(type==="auto-wa-draft"){
  const id=val("id")||makeId(), days=fd.getAll("days"), fields=["maxContacts","perMinute","perHour","perDay","maxMessages","maxPerContact","intervalSeconds","contactCooldownSeconds","priority"], limits=Object.fromEntries(fields.map(k=>[k,int(k)])),budget=int("budget");
  if(!val("name")||!val("message")||!waFunnels().some(f=>f.id===val("funnelId"))||!days.length||!val("start")||!val("end")||val("end")<val("start")||!val("from")||!val("to")||val("to")<=val("from")||fields.some(k=>!Number.isSafeInteger(limits[k])||limits[k]<1)||!Number.isFinite(budget)||budget<0){notify("Confira os limites, os dias e o período.","error");return true;}
  const rows=state.whatsappDrafts||=[], i=rows.findIndex(x=>x.id===id);const row={id,...limits,budget,days,status:"Rascunho",authorized:false,updatedAt:nowIso()};for(const k of ["name","funnelId","audience","start","end","from","to","excluded","recurrence","approval","message"])row[k]=val(k);if(i<0)rows.unshift(row);else rows[i]=row;ui.waEditDraft="";
 }
 if(type==="auto-wa-step"){
  const id=val("id")||makeId(),rows=state.whatsappFlowSteps||=[],row={id,kind:val("kind"),label:val("label"),config:val("config"),next:val("next"),other:val("other")};
  if(!row.label||[row.next,row.other].some(k=>k&&(k===id||!rows.some(x=>x.id===k)))){notify("Confira os blocos conectados.","error");return true;}
  const i=rows.findIndex(x=>x.id===id);if(i<0)rows.push(row);else rows[i]=row;ui.waEditStep="";
 }
 persist();render();notify("Configuração registrada. Confira o status de sincronização do CRM.");return true;
}

function waClick(target){
 if(waInboxClick(target))return true;
 const d=target.dataset;
 if(d.waTab!==undefined){ui.waTab=d.waTab;render();return true;}
 for(const [key,field] of [["waEditFunnel","waEditFunnel"],["waEditDraft","waEditDraft"],["waEditStep","waEditStep"]]){if(d[key]!==undefined){ui[field]=d[key];render();return true;}}
 if(d.waCopyDraft||d.waCloseDraft){const row=(state.whatsappDrafts||[]).find(x=>x.id===(d.waCopyDraft||d.waCloseDraft));if(row){if(d.waCopyDraft)state.whatsappDrafts.unshift({...row,id:makeId(),name:row.name+" · Cópia",status:"Rascunho",authorized:false});else{row.status="Encerrada";row.authorized=false;}persist();render();}return true;}
 return false;
}


function waInboxRows(crm){
 return (Array.isArray(crm.manualCaptures)?crm.manualCaptures:[]).filter(r=>r&&r.actor==="muse"&&["conversation","message","delivery"].includes(r.kind)&&typeof r.id==="string").slice().sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0));
}

function waInboxOrder(crm,recordId,input){
 const fail=reason=>({ok:false,reason});
 const record=waInboxRows(crm).find(r=>r.id===recordId&&r.kind==="conversation");
 if(!record)return fail("Selecione uma conversa registrada.");
 if(record.orderId||crm.orders.some(o=>o.manualCaptureId===record.id||o.whatsappSourceRecordId===record.id))return fail("Esta conversa já possui pedido vinculado.");
 const customer=crm.customers.find(c=>c.id===record.customerId);
 if(!customer)return fail("Vincule o cliente ao registro antes de criar o pedido.");
 if(input.confirmed!==true||!["Balcão","Delivery"].includes(input.type))return fail("Confirme o pedido e o tipo de atendimento.");
 const address=String(input.address||"").trim();
 if(input.type==="Delivery"&&!address)return fail("Informe o endereço da entrega.");
 if(!["Pix","Dinheiro","Cartão","Fiado","A definir"].includes(input.method))return fail("Selecione a forma de pagamento.");
 if(!Array.isArray(input.lines)||!input.lines.length||input.lines.length>30)return fail("Selecione os produtos.");
 const quantities=new Map();
 for(const line of input.lines){if(!line.productId||!Number.isSafeInteger(line.qty)||line.qty<1||line.qty>99)return fail("Confira os itens e quantidades.");quantities.set(line.productId,(quantities.get(line.productId)||0)+line.qty);}
 const items=[];
 for(const [id,qty] of quantities){const p=crm.products.find(p=>p.id===id&&p.active===true);if(!p||!Number.isFinite(p.price)||p.price<0||qty>99)return fail("Produto ou quantidade inválida.");items.push({productId:p.id,name:p.name,price:p.price,qty,notes:""});}
 const fee=input.type==="Delivery"?crm.business?.deliveryFee??6:0;if(!Number.isFinite(fee)||fee<0)return fail("Taxa de entrega inválida.");
 const occupied=new Set(crm.orders.map(o=>String(o.id)));if(crm.draftOrder)occupied.add(String(crm.draftOrder.id));
 let next=Math.max(1,Number(crm.nextOrder)||1);if(!Number.isSafeInteger(next))return fail("Numeração inválida.");
 while(occupied.has(String(next).padStart(6,"0")))next++;
 return {ok:true,next:next+1,order:{id:String(next).padStart(6,"0"),type:input.type,channel:"WhatsApp",table:null,customerId:customer.id,createdAt:input.createdAt,status:input.type==="Delivery"?"Aguardando entregador":"Em atendimento",deliveryFee:fee,deliveryAddress:input.type==="Delivery"?address:"",items,notes:String(input.notes||"").trim(),paymentMethodRequested:input.method,payments:[],handoffHistory:[],manualCaptureId:record.id,whatsappSourceRecordId:record.id}};
}

function waInboxView(){
 const all=waInboxRows(state),query=String(ui.waInboxQuery||"").toLowerCase(),rows=all.filter(r=>!query||[r.customerName,r.phone,r.notes].some(x=>String(x||"").toLowerCase().includes(query)));
 const selected=rows.find(r=>r.id===ui.waInboxRecord)||rows[0],linked=selected&&(state.orders||[]).find(o=>o.manualCaptureId===selected.id||o.whatsappSourceRecordId===selected.id||String(o.id)===String(selected.orderId||""));
 const products=(state.products||[]).filter(p=>p.active===true);
 const opts='<option value="">Escolha um produto</option>'+products.map(p=>`<option value="${safe(p.id)}">${safe(p.name)} · ${money(p.price)}</option>`).join("");
 const customer=selected&&getCustomer(selected.customerId);
 const lines=Array.from({length:Math.min(30,Math.max(1,ui.waInboxLines||3))},(_,i)=>`<div class="wa-inbox-line"><label>Produto ${i+1}<select class="select" name="productId">${opts}</select></label><label>Qtd.<input name="qty" class="field" type="number" min="1" max="99" value="1"></label></div>`).join("");
 const form=selected?.kind==="conversation"&&!linked&&!selected.orderId&&customer?`<form class="automation-form" data-form="auto-wa-inbox-order"><input type="hidden" name="recordId" value="${safe(selected.id)}"><div class="form-row"><label>Tipo<select class="select" name="type">${automationOptions(["Balcão","Delivery"])}</select></label><label>Pagamento solicitado<select class="select" name="method">${automationOptions(["A definir","Pix","Dinheiro","Cartão","Fiado"])}</select></label></div><label>Endereço (obrigatório para delivery)<input class="field" name="address" value="${safe(selected.address||customer.address||"")}"></label>${lines}<button type="button" class="btn" data-wa-more-lines>Adicionar mais linhas</button><label>Observação do pedido<textarea class="field" name="notes" rows="2"></textarea></label><label><input type="checkbox" name="confirmed" required> Conferi os itens, quantidades e a confirmação do cliente.</label><button type="submit" class="btn btn-primary">Registrar pedido confirmado</button><small>Preços do cardápio vigente. Pagamento não é registrado como recebido. Delivery segue a fila e atribuição existentes.</small></form>`:"";
 return automationMetrics([["Registros do CRM",all.length],["Conversas registradas",all.filter(r=>r.kind==="conversation").length],["Textos preparados",all.filter(r=>r.kind==="message").length]])+automationPanel("Caixa de entrada · histórico registrado",`<p class="wa-inbox-note">Histórico do Muse e do conector oficial. Mensagens autenticadas pelo Lovable são identificadas como oficiais; registros manuais continuam separados.</p><form class="wa-actions" data-form="auto-wa-inbox-search"><input class="field" name="query" placeholder="Buscar nome, telefone ou texto" value="${safe(ui.waInboxQuery||"")}"><button class="btn" type="submit">Buscar</button><button class="btn" data-wa-clear-search type="button">Limpar</button></form><div class="wa-inbox"><div class="wa-inbox-list">${rows.slice(0,ui.waInboxLimit||50).map(r=>`<button type="button" class="wa-inbox-entry" data-wa-inbox-record="${safe(r.id)}" aria-current="${selected?.id===r.id?"true":"false"}"><strong>${safe(r.customerName||r.phone||"Contato")}</strong><small>${safe(r.whatsappSource==="lovable"?"WhatsApp oficial":r.kind==="message"?"Texto preparado":r.kind==="delivery"?"Entrega registrada":"Conversa registrada")} · ${safe(dateTime(r.createdAt))}</small><span>${safe(String(r.notes||"").slice(0,130))}</span></button>`).join("")||"<p>Nenhum registro correspondente.</p>"}${rows.length>(ui.waInboxLimit||50)?'<button class="btn" data-wa-more-inbox type="button">Mais registros</button>':""}</div><div class="wa-inbox-detail">${selected?`<h3>${safe(selected.customerName||selected.phone||"Contato")}</h3><p>${safe(selected.phone||"Telefone não registrado")}</p><div class="wa-inbox-note"><small>${safe(dateTime(selected.createdAt))} · ${safe(selected.whatsappSource==="lovable"?"Mensagem recebida pelo conector":selected.kind==="message"?"Texto preparado (não comprova envio)":"Registro do CRM")}</small><p>${safe(selected.notes||"")}</p></div>${linked?`<p>Pedido vinculado: <strong>${safe(linked.id)}</strong> · ${safe(linked.status)}</p><button class="btn" data-action="view-order" data-order-id="${safe(linked.id)}">Consultar pedido</button>`:selected.orderId?`<p>Pedido vinculado: ${safe(selected.orderId)}</p>`:!customer&&selected.kind==="conversation"?"<p>Cliente não vinculado. Revise o cadastro antes de converter.</p>":""}${form}`:"<p>Selecione um registro para visualizar os detalhes.</p>"}</div></div>`)+automationPanel("Eventos oficiais",automationMetrics([["Mensagens autenticadas",all.filter(r=>r.whatsappSource==="lovable").length],["Eventos de entrega",(state.whatsappDeliveryStatuses||[]).length]])+"<p>O recebimento depende da entrega real de eventos pelo conector. O painel não envia mensagens por conta própria.</p>");
}

function waInboxSubmit(form){
 const type=form.dataset.form;if(!["auto-wa-inbox-search","auto-wa-inbox-order"].includes(type))return false;
 const data=new FormData(form),val=k=>String(data.get(k)||"").trim();
 if(type==="auto-wa-inbox-search"){ui.waInboxQuery=val("query");ui.waInboxRecord="";ui.waInboxLimit=50;render();return true;}
 if(!consumerStateReady||consumerCloudStatus!=="saved"||consumerCloudSaveInFlight){notify("Aguarde a sincronização do CRM antes de registrar o pedido.","error");return true;}
 const products=data.getAll("productId"),qtys=data.getAll("qty"),lines=products.map((productId,i)=>({productId:String(productId),qty:Number(qtys[i])})).filter(x=>x.productId);
 const result=waInboxOrder(state,val("recordId"),{confirmed:data.has("confirmed"),type:val("type"),address:val("address"),method:val("method"),notes:val("notes"),lines,createdAt:nowIso()});
 if(!result.ok){notify(result.reason,"error");return true;}
 const record=(state.manualCaptures||[]).find(r=>r.id===val("recordId"));
 state.orders.unshift(result.order);state.nextOrder=result.next;record.orderId=result.order.id;record.status="Pedido registrado após conferência";persist();render();notify("Pedido registrado. Confira o status de sincronização.");return true;
}

function waInboxClick(target){
 const d=target.dataset;
 if(d.waInboxRecord!==undefined){ui.waInboxRecord=d.waInboxRecord;ui.waInboxLines=3;render();return true;}
 if(d.waClearSearch!==undefined){ui.waInboxQuery="";ui.waInboxRecord="";ui.waInboxLimit=50;render();return true;}
 if(d.waMoreInbox!==undefined){ui.waInboxLimit=(ui.waInboxLimit||50)+50;render();return true;}
 if(d.waMoreLines!==undefined){const form=target.form;if(!form)return true;const rows=form.querySelectorAll(".wa-inbox-line");if(rows.length>=30){notify("Limite de 30 linhas.","error");return true;}const clone=rows[rows.length-1].cloneNode(true);clone.querySelector("select").value="";clone.querySelector("input").value="1";clone.querySelector("label").firstChild.textContent="Produto "+(rows.length+1);target.before(clone);return true;}
 return false;
}
