const ROOT = document.getElementById("app");
const compactNavigation = window.matchMedia("(max-width: 760px)");
const smallChart = window.matchMedia("(max-width: 600px)");
const STORAGE_KEY = "consumer-web-clone-v1";
const CLOUD_UPDATED_KEY = STORAGE_KEY + "-updated-at";
const moneyFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

function makeId() { return window.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function money(value) { return moneyFmt.format(Number(value || 0)); }
function num(value) { return Number(value || 0); }
function nowIso() { return new Date().toISOString(); }
function agoIso(minutes) { return new Date(Date.now() - minutes * 60000).toISOString(); }
function pad(value, size = 6) { return String(value).padStart(size, "0"); }
function safe(value = "") { return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
function dateTime(value) { return value ? dateTimeFmt.format(new Date(value)) : "—"; }
function sameDay(value) { const a = new Date(value); const b = new Date(); return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function localDateKey(date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`; }
function parseLocalDate(value) {
  const [year, month, day] = String(value || "").split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day) : new Date();
}

function freshState() {
  const products = [
    { id: "p-1", name: "Smash Salada", category: "Hambúrgueres", price: 22, stock: null, active: true, description: "Pão, maionese especial, queijo, alface, tomate, picles e cebola roxa." },
    { id: "p-2", name: "Smash Cheddar", category: "Hambúrgueres", price: 25, stock: null, active: true, description: "Pão, maionese especial, smash, bacon e cheddar." },
    { id: "p-3", name: "Smash Queijo Duplo", category: "Hambúrgueres", price: 27, stock: null, active: true, description: "Pão, maionese especial, smash, bacon, mussarela e Catupiry." },
    { id: "p-4", name: "Smash Especial", category: "Hambúrgueres", price: 29, stock: null, active: true, description: "Pão, maionese especial, mussarela, bacon, cebola caramelizada e molho barbecue." },
    { id: "p-5", name: "Smash Duplo", category: "Hambúrgueres", price: 39, stock: null, active: true, description: "Pão, maionese especial, dois smashburgers, cheddar e bacon em dobro." },
    { id: "p-6", name: "Mineiro Supremo", category: "Hambúrgueres", price: 35, stock: null, active: true, description: "Carne bovina desfiada, mussarela, Catupiry, cebola caramelizada e molho especial." },
    { id: "p-7", name: "Smash Abacaxi", category: "Hambúrgueres", price: 32, stock: null, active: true, description: "Pão artesanal, carne smash artesanal, mussarela derretida, bacon crocante, abacaxi grelhado, maionese especial e mel." },
    { id: "p-8", name: "Macarrão na Chapa", category: "Diversos", price: 20, stock: null, active: true, description: "Cubos de frango, calabresa, cebola, tomate e milho." },
    { id: "p-9", name: "Pão com Pernil", category: "Diversos", price: 15, stock: null, active: true, description: "Pão de sal, cebola, tomate, milho e alface." },
    { id: "p-10", name: "Omelete Recheado", category: "Diversos", price: 20, stock: null, active: true, description: "3 ovos, presunto, mussarela, bacon e cebola." },
    { id: "p-11", name: "Macarrão à Bolonhesa", category: "Diversos", price: 25, stock: null, active: true, description: "Molho de carne moída, mussarela, milho e azeitonas." }
  ];
  return {
    version: 1,
    business: { name: "Mineiro Lanches", phone: "", address: "Avenida Joaquina do Pompeu, 968 · Bairro São João · Abaeté, MG", cnpj: "", deliveryFee: 6 },
    operator: "Débora",
    cash: { isOpen: false, openedAt: null, openingAmount: 0, movements: [] },
    customers: [], products, orders: [], manualCaptures: [], museCampaigns: [], museResults: [], museMessages: [], museAudiences: [],
    draftOrder: null,
    editOrderId: null,
    nextOrder: 1,
    financeMovements: [], stockMovements: [], receivables: [], scheduledOrders: [], coupons: [], adsLeads: [], adsExpenses: []
  };
}

function mineiroMenu() { return freshState().products; }

function mergeConsumerBackup(target) {
  const backup = window.CONSUMER_BACKUP_IMPORT;
  if (!backup || !backup.importId || target.backupImportId === backup.importId) return target;
  const normalizeText = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  const normalizePhone = value => String(value || "").replace(/\D/g, "");
  const defaults = new Map(freshState().products.map(product => [product.id, product]));
  const referencedProductIds = new Set((target.orders || []).flatMap(order => (order.items || []).map(item => item.productId).filter(Boolean)));
  target.products = (target.products || []).filter(product => {
    const seed = defaults.get(product.id);
    return !(seed && seed.name === product.name && num(seed.price) === num(product.price) && !referencedProductIds.has(product.id));
  });

  const customerIds = new Map();
  for (const incoming of backup.customers || []) {
    let existing = (target.customers || []).find(customer => customer.id === incoming.id);
    if (!existing) {
      const phone = normalizePhone(incoming.phone);
      const name = normalizeText(incoming.name);
      const address = normalizeText(incoming.address);
      existing = (target.customers || []).find(customer => {
        const sameName = normalizeText(customer.name) === name;
        const existingPhone = normalizePhone(customer.phone);
        if (phone && existingPhone) return phone === existingPhone && sameName;
        return sameName && address && normalizeText(customer.address) === address;
      });
    }
    if (existing) customerIds.set(incoming.id, existing.id);
    else {
      target.customers.push({ ...incoming });
      customerIds.set(incoming.id, incoming.id);
    }
  }

  const productIds = new Map();
  for (const incoming of backup.products || []) {
    let existing = (target.products || []).find(product => product.id === incoming.id);
    if (!existing) {
      const name = normalizeText(incoming.name);
      const category = normalizeText(incoming.category);
      existing = (target.products || []).find(product => normalizeText(product.name) === name && normalizeText(product.category) === category);
    }
    if (existing) productIds.set(incoming.id, existing.id);
    else {
      target.products.push({ ...incoming });
      productIds.set(incoming.id, incoming.id);
    }
  }

  const existingOrderIds = new Set((target.orders || []).map(order => String(order.id)));
  for (const incoming of backup.orders || []) {
    if (existingOrderIds.has(String(incoming.id))) continue;
    const order = { ...incoming, items: (incoming.items || []).map(item => ({ ...item, productId: productIds.get(item.productId) || item.productId })) };
    order.customerId = customerIds.get(incoming.customerId) || incoming.customerId || null;
    target.orders.push(order);
    existingOrderIds.add(String(order.id));
  }

  target.archivedReceivables ||= [];
  const existingReceivables = new Set((target.receivables || []).map(item => String(item.id)));
  const archivedReceivables = new Set(target.archivedReceivables.map(item => String(item.id)));
  for (const incoming of backup.archivedReceivables || []) {
    const item = { ...incoming, customerId: customerIds.get(incoming.customerId) || incoming.customerId };
    if (item.id && !archivedReceivables.has(String(item.id))) { target.archivedReceivables.push(item); archivedReceivables.add(String(item.id)); }
  }
  for (const incoming of backup.receivables || []) {
    if (existingReceivables.has(String(incoming.id))) continue;
    const item = { ...incoming, customerId: customerIds.get(incoming.customerId) || incoming.customerId };
    if (receivableHasFiadoOrder(item, target.orders)) target.receivables.push(item);
    else if (!archivedReceivables.has(String(item.id))) {
      target.archivedReceivables.push({ ...item, archivedAt: nowIso(), archiveReason: "Importado sem pedido válido com pagamento Fiado vinculado; mantido no backup, fora das contas ativas." });
      archivedReceivables.add(String(item.id));
    }
  }
  const settledIds = new Set(backup.settledReceivableIds || []);
  for (const item of target.receivables) {
    if (!settledIds.has(item.id) || num(item.balance) <= 0) continue;
    item.balance = 0;
    item.paidAmount = num(item.amount);
    item.status = "Quitado";
  }
  const existingMovementIds = new Set((target.financeMovements || []).map(item => String(item.id)));
  for (const incoming of backup.financeMovements || []) {
    if (existingMovementIds.has(String(incoming.id))) continue;
    target.financeMovements.push({ ...incoming, customerId: customerIds.get(incoming.customerId) || incoming.customerId });
  }

  if (backup.business?.deliveryFee != null) target.business.deliveryFee = num(backup.business.deliveryFee);
  target.nextOrder = Math.max(1, Number(target.nextOrder || 1), Number(backup.counts?.maxOrderNumber || 1) + 1);
  target.backupImportId = backup.importId;
  target.backupDate = backup.backupDate || "";
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
    window.CONSUMER_BACKUP_IMPORTED_NOW = backup.importId;
  } catch (_) {
    window.CONSUMER_BACKUP_IMPORT_ERROR = true;
  }
  return target;
}

function receivableHasFiadoOrder(item, orders) {
  const order = (orders || []).find(candidate => String(candidate.id) === String(item.orderId));
  return Boolean(order && order.status !== "Cancelado" && (order.payments || []).some(payment => payment.method === "Fiado" && num(payment.amount) > 0.001));
}
function normalizeReceivableState(target) {
  target.receivables = Array.isArray(target.receivables) ? target.receivables : [];
  target.archivedReceivables = Array.isArray(target.archivedReceivables) ? target.archivedReceivables : [];
  const archivedIds = new Set(target.archivedReceivables.map(item => String(item.id || "")).filter(Boolean));
  const active = [];
  for (const item of target.receivables) {
    if (receivableHasFiadoOrder(item, target.orders)) { active.push(item); continue; }
    const id = String(item.id || "");
    if (!id || !archivedIds.has(id)) {
      target.archivedReceivables.push({ ...item, archivedAt: item.archivedAt || nowIso(), archiveReason: "Sem pedido válido com pagamento Fiado vinculado; mantido no backup, fora das contas ativas." });
      if (id) archivedIds.add(id);
    }
  }
  target.receivables = active;
  return target;
}
function validReceivables() {
  return (state.receivables || []).filter(item => receivableHasFiadoOrder(item, state.orders || []));
}

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (parsed?.version === 1 && Array.isArray(parsed.products) && Array.isArray(parsed.orders)) {
      parsed.cash ||= { isOpen: false, openedAt: null, openingAmount: 0, movements: [] };
      parsed.cash.movements ||= [];
      parsed.customers ||= [];
      parsed.financeMovements ||= [];
      parsed.stockMovements ||= [];
      parsed.receivables ||= [];
      parsed.scheduledOrders ||= [];
      parsed.coupons ||= [];
      parsed.adsLeads = Array.isArray(parsed.adsLeads) ? parsed.adsLeads : [];
      parsed.adsExpenses = Array.isArray(parsed.adsExpenses) ? parsed.adsExpenses : [];
      parsed.manualCaptures = Array.isArray(parsed.manualCaptures) ? parsed.manualCaptures : [];
      parsed.museCampaigns = Array.isArray(parsed.museCampaigns) ? parsed.museCampaigns : [];
      parsed.museResults = Array.isArray(parsed.museResults) ? parsed.museResults : [];
      parsed.museAudiences = Array.isArray(parsed.museAudiences) ? parsed.museAudiences : [];
      parsed.museMessages = Array.isArray(parsed.museMessages) ? parsed.museMessages : [];
      parsed.business ||= { name: "Mineiro Lanches", phone: "", address: "Avenida Joaquina do Pompeu, 968 · Bairro São João · Abaeté, MG", cnpj: "", deliveryFee: 6 };
      if (parsed.business.name === "Restaurante Modelo") parsed.business.name = "Mineiro Lanches";
      if (!parsed.operator || ["Administrador", "Admin", "Administrator"].includes(parsed.operator)) parsed.operator = "Débora";
      if (!parsed.business.address || parsed.business.address === "Abaeté, MG") parsed.business.address = "Avenida Joaquina do Pompeu, 968 · Bairro São João · Abaeté, MG";
      if (parsed.business.phone === "(37) 99999-0000") parsed.business.phone = "";
      parsed.business.deliveryFee = parsed.business.deliveryFee == null ? 6 : Math.max(0, num(parsed.business.deliveryFee));
      const demoProducts = new Map([["p-1", "X-Burger Clássico"], ["p-2", "X-Salada Especial"], ["p-3", "Batata com Cheddar"], ["p-4", "Anéis de Cebola"], ["p-5", "Pizza Calabresa"], ["p-6", "Pizza Frango e Catupiry"], ["p-7", "Refrigerante Lata"], ["p-8", "Suco Natural"], ["p-9", "Água Mineral"], ["p-10", "Brownie"], ["p-11", "Milk-shake"], ["p-12", "Combo da Casa"]]);
      parsed.products = parsed.products.filter(product => !demoProducts.has(product.id) || product.name !== demoProducts.get(product.id));
      const demoCustomers = new Set(["Ana Oliveira", "Carlos Henrique", "Mariana Costa", "Roberto Almeida", "Juliana Mendes"]);
      parsed.customers = parsed.customers.filter(customer => !/^c-[1-5]$/.test(customer.id) || !demoCustomers.has(customer.name));
      const demoOrderIds = new Set(["000014", "000015", "000016", "000017", "000018"]);
      parsed.orders = parsed.orders.filter(order => !demoOrderIds.has(String(order.id)));
      parsed.receivables = parsed.receivables.filter(item => !demoOrderIds.has(String(item.orderId)));
      parsed.financeMovements = parsed.financeMovements.filter(move => !["f-1", "f-2", "f-3"].includes(move.id));
      if (parsed.cash?.movements) parsed.cash.movements = parsed.cash.movements.filter(move => !(move.type === "abertura" && move.description === "Fundo de caixa" && num(move.amount) === 250) && move.description !== "Pedido 000017");
      if (parsed.cash.isOpen && num(parsed.cash.openingAmount) === 250 && parsed.cash.movements.length === 0 && parsed.orders.length === 0) parsed.cash = { isOpen: false, openedAt: null, openingAmount: 0, movements: [] };
      if (parsed.products.length === 0) parsed.products = mineiroMenu();
      parsed.nextOrder = Math.max(1, Number(parsed.nextOrder || 1));
      if (parsed.nextOrder === 19 && parsed.orders.length === 0) parsed.nextOrder = 1;
      parsed.orders = parsed.orders.map(order => ({
        ...order,
        deliveryFee: order.type === "Delivery"
          ? (order.deliveryFee == null ? (parsed.business.deliveryFee ?? 6) : num(order.deliveryFee))
          : 0
      }));
      if (parsed.draftOrder) parsed.draftOrder.deliveryFee = parsed.draftOrder.type === "Delivery" ? (parsed.draftOrder.deliveryFee == null ? parsed.business.deliveryFee : num(parsed.draftOrder.deliveryFee)) : 0;
      return normalizeReceivableState(applyMineiroCatalog(mergeConsumerBackup(parsed)));
    }
  } catch (_) {}
  const initial = freshState();
  return normalizeReceivableState(applyMineiroCatalog(mergeConsumerBackup(initial)));
}
const hadLocalStateAtBoot = Boolean(localStorage.getItem(STORAGE_KEY));
let state = loadState();
const localStateAtBoot = hadLocalStateAtBoot ? JSON.parse(JSON.stringify(state)) : null;
let consumerStateReady = false;
let consumerCloudRevision = 0;
let consumerCloudStatus = "loading";
let consumerCloudSaveTimer = null;
let consumerCloudSaveInFlight = false;
let consumerCloudWriteVersion = 0;
let mineiroDriverRegistry = [];
let mineiroDriverRegistryReady = false;
let mineiroCloudSyncBusy = false;
let mineiroCloudBaseState = null;
const MINEIRO_CONFLICT_KEY=STORAGE_KEY+"-conflict-backup";
function applyMineiroDriverAssignments() {
  if (!mineiroDriverRegistryReady) return false;
  let changed=false;
  const chosen = mineiroDriverRegistry.find(d => d.id === state.business?.defaultDriverId) || (mineiroDriverRegistry.length === 1 ? mineiroDriverRegistry[0] : null);
  for (const order of state.orders || []) {
    if (order.type !== "Delivery" || ["Concluído","Cancelado"].includes(order.status) || order.driverId) continue;
    const matched = order.driverName ? mineiroDriverRegistry.find(d => d.name === order.driverName) : chosen;
    if (matched) { order.driverId=matched.id;order.driverName=matched.name;order.assignedAt=nowIso();changed=true; }
  }
  return changed;
}
async function refreshMineiroSharedState() {
  if (!consumerStateReady || consumerCloudStatus !== "saved" || consumerCloudSaveInFlight || mineiroCloudSyncBusy || ui.modal || ui.view === "pdv" || document.activeElement?.matches("input,textarea,select,[contenteditable]")) return;
  const version=consumerCloudWriteVersion;
  mineiroCloudSyncBusy=true;
  try {
    const response=await fetch("/api/state",{cache:"no-store"});
    if(!response.ok)return;
    const remote=await response.json();
    if(!remote.state || Number(remote.revision)<=consumerCloudRevision || version!==consumerCloudWriteVersion || consumerCloudSaveInFlight || consumerCloudStatus!=="saved" || ui.modal || ui.view==="pdv")return;
    state=remote.state; mineiroCloudBaseState=JSON.parse(JSON.stringify(remote.state)); consumerCloudRevision=Number(remote.revision);
    localStorage.setItem(STORAGE_KEY,JSON.stringify(state)); if(remote.savedAt)localStorage.setItem(CLOUD_UPDATED_KEY,remote.savedAt);
    render();
  }catch(_){}finally{mineiroCloudSyncBusy=false;}
}
window.addEventListener("mineiro:driver-registry",event=>{
  mineiroDriverRegistry=Array.isArray(event.detail)?event.detail:[];
  mineiroDriverRegistryReady=true;
  if(consumerStateReady){window.dispatchEvent(new CustomEvent("mineiro:default-driver",{detail:state.business?.defaultDriverId||""}));if(consumerCloudStatus!=="conflict"&&applyMineiroDriverAssignments()){persist();if(!ui.modal&&ui.view!=="pdv")render();}else if(ui.view==="drivers"&&!ui.modal)render();}
});
window.addEventListener("mineiro:set-default-driver",event=>{
  if(!consumerStateReady)return;
  const id=String(event.detail||""); if(id&&!mineiroDriverRegistry.some(d=>d.id===id))return;
  state.business.defaultDriverId=id; persist(); render();
});
window.addEventListener("mineiro:refresh-crm",()=>void refreshMineiroSharedState());
setInterval(refreshMineiroSharedState,3000);

let ui = {
  view: new URLSearchParams(window.location.search).get("modulo") === "whatsapp" ? "whatsappBusiness" : "home", modal: null, topTab: new URLSearchParams(window.location.search).get("modulo") === "whatsapp" ? "WhatsApp Business" : "Principal", category: "Todas", settingsTab: "Estabelecimento",
  filters: { customers: "", products: "", orders: "", delivery: "", catalog: "" },
  paymentMethod: "Dinheiro", paymentAmount: "", paymentManual: false, paymentSplitCount: 1, catalogSelected: 0, cashAmount: "", toastTimer: null,
  financeTab: "Resumo", financePeriod: "today", financeStartDate: localDateKey(new Date()), financeEndDate: localDateKey(new Date()), museTab: "Painel", sidebarCollapsed: false, mobileNavOpen: false, theme: localStorage.getItem("consumer-theme") || "light"
};

function consumerCloudStatusMarkup() {
  const labels = { loading: "Carregando dados", saving: "Salvando na nuvem", saved: "Salvo na nuvem", offline: "Sem conexão · salvo neste aparelho", conflict: "Atualização em outra sessão · recarregue" };
  return `<span class="business-cloud-status ${consumerCloudStatus}" id="consumer-cloud-status"><i></i>${labels[consumerCloudStatus] || labels.offline}</span>`;
}

function updateConsumerCloudStatus(status) {
  consumerCloudStatus = status;
  const badge = document.getElementById("consumer-cloud-status");
  if (!badge) return;
  const labels = { loading: "Carregando dados", saving: "Salvando na nuvem", saved: "Salvo na nuvem", offline: "Sem conexão · salvo neste aparelho", conflict: "Atualização em outra sessão · recarregue" };
  badge.className = "business-cloud-status " + status;
  badge.innerHTML = "<i></i>" + (labels[status] || labels.offline);
}

function mergeCloudState(remoteState, localState) {
  const merged = { ...remoteState };
  let addedLocalRecords = false;
  for (const [key, localValue] of Object.entries(localState || {})) {
    if (!Array.isArray(merged[key]) || !Array.isArray(localValue)) continue;
    const records = merged[key].slice();
    const ids = new Set(records.map((item) => item && item.id != null ? String(item.id) : "").filter(Boolean));
    const fingerprints = new Set(records.filter((item) => !item || item.id == null).map((item) => JSON.stringify(item)));
    for (const item of localValue) {
      const id = item && item.id != null ? String(item.id) : "";
      if (id ? ids.has(id) : fingerprints.has(JSON.stringify(item))) continue;
      records.push(item);
      if (id) ids.add(id); else fingerprints.add(JSON.stringify(item));
      addedLocalRecords = true;
    }
    merged[key] = records;
  }
  if (!merged.draftOrder && localState?.draftOrder) { merged.draftOrder = localState.draftOrder; addedLocalRecords = true; }
  const remoteNextOrder = Number(merged.nextOrder || 1);
  const localNextOrder = Number(localState?.nextOrder || 1);
  merged.nextOrder = Math.max(remoteNextOrder, localNextOrder);
  if (localNextOrder > remoteNextOrder) addedLocalRecords = true;
  if (!merged.backupImportId && localState?.backupImportId) { merged.backupImportId = localState.backupImportId; addedLocalRecords = true; }
  return { state: merged, addedLocalRecords };
}


// Allow only newly prepended, unchanged WhatsApp inbox records in a concurrent save.
function mergeMineiroWhatsAppCaptures(before, after, current) {
  if (![before, after, current].every(Array.isArray) || after.length <= before.length) return null;
  const count = after.length - before.length;
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!equal(after.slice(count), before)) return null;
  const remaining = current.slice(), added = [], incomingIds = new Set();
  for (const row of after.slice(0, count)) {
    if (!row || row.whatsappSource !== "lovable" || row.kind !== "conversation" ||
        typeof row.whatsappMessageId !== "string" || !row.whatsappMessageId ||
        row.id !== "wa-event-" + row.whatsappMessageId || incomingIds.has(row.id)) return null;
    incomingIds.add(row.id);
    const existing = remaining.findIndex(item => item?.id === row.id);
    if (existing >= 0 && !equal(remaining[existing], row)) return null;
    if (existing >= 0) remaining.splice(existing, 1);
    added.push(row);
  }
  return [...added, ...remaining];
}

// Merge concurrent courier and WhatsApp inbox updates without replacing unrelated admin data.
function mergeMineiroConcurrentChanges(base,local,remote){
  if(!base||!local||!remote||!Array.isArray(base.orders)||!Array.isArray(remote.orders)||!Array.isArray(local.orders))return null;
  const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
  const fields=new Set(["driverId","driverName","assignedAt","handoffHistory","driverPaymentReceived","driverPaymentMethod","driverPaymentAt","driverSettlement","driverSettlementAt","driverSettlementConfirmed","driverSettlementConfirmedAt","status","completedAt","payments"]);
  let mergedCaptures;
  for(const key of new Set([...Object.keys(base),...Object.keys(remote)])){
    if(key==="orders"||key==="driverExpenses"||eq(base[key],remote[key]))continue;
    if(key!=="manualCaptures")return null;
    mergedCaptures=mergeMineiroWhatsAppCaptures(base[key]??[],remote[key],local[key]??[]);
    if(!mergedCaptures)return null;
  }
  if(base.orders.length!==remote.orders.length)return null;
  const next=JSON.parse(JSON.stringify(local));
  if(mergedCaptures)next.manualCaptures=mergedCaptures;
  for(const order of remote.orders){
    const old=base.orders.find(o=>o.id===order.id);
    if(!old)return null;
    if(eq(old,order))continue;
    const target=next.orders.find(o=>o.id===order.id);
    if(!target||String(local.editOrderId||"")===String(order.id))return null;
    for(const key of new Set([...Object.keys(old),...Object.keys(order)])){
      if(eq(old[key],order[key]))continue;
      if(!fields.has(key)||(!eq(target[key],old[key])&&!eq(target[key],order[key])))return null;
      if(key in order)target[key]=order[key];else delete target[key];
    }
  }
  const before=base.driverExpenses||[],after=remote.driverExpenses||[],current=next.driverExpenses||[];
  for(const old of before)if(!after.some(e=>e.id===old.id&&eq(e,old)))return null;
  for(const e of after){const existing=current.find(x=>x.id===e.id);if(existing&&!eq(existing,e))return null;if(!existing)current.push(e);}
  if(after.length||next.driverExpenses)next.driverExpenses=current;
  return next;
}

function scheduleConsumerCloudSave() {
  clearTimeout(consumerCloudSaveTimer);
  consumerCloudSaveTimer = setTimeout(saveConsumerStateToCloud, 650);
  updateConsumerCloudStatus("saving");
}

async function saveConsumerStateToCloud() {
  if (consumerCloudSaveInFlight || !consumerStateReady) return;
  consumerCloudSaveInFlight = true;
  const version = consumerCloudWriteVersion;
  const savedState = JSON.stringify(state);
  try {
    const response = await fetch("/api/state", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{\"expectedRevision\":" + consumerCloudRevision + ",\"state\":" + savedState + "}"
    });
    const result = await response.json();
    if (response.status === 409) {
      const remoteResponse=await fetch("/api/state",{cache:"no-store"});
      if(remoteResponse.ok){
        const remote=await remoteResponse.json();
        const merged=mergeMineiroConcurrentChanges(mineiroCloudBaseState,state,remote.state);
        if(merged){
          state=merged; mineiroCloudBaseState=JSON.parse(JSON.stringify(remote.state)); consumerCloudRevision=Number(remote.revision);
          consumerCloudWriteVersion+=1;localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
          updateConsumerCloudStatus("saving");return;
        }
      }
      try{localStorage.setItem(MINEIRO_CONFLICT_KEY,JSON.stringify({state,at:nowIso()}));}catch(_){}
      updateConsumerCloudStatus("conflict");
      return;
    }
    if (!response.ok) throw new Error(result.error || "Falha no salvamento.");
    consumerCloudRevision = Number(result.revision) || consumerCloudRevision + 1;
    mineiroCloudBaseState=JSON.parse(savedState);
    if (version === consumerCloudWriteVersion && result.savedAt) {
      try { localStorage.setItem(CLOUD_UPDATED_KEY, result.savedAt); } catch (_) {}
    }
    updateConsumerCloudStatus("saved");
  } catch (_) {
    updateConsumerCloudStatus("offline");
  } finally {
    consumerCloudSaveInFlight = false;
    if (consumerCloudStatus !== "conflict" && version !== consumerCloudWriteVersion) scheduleConsumerCloudSave();
  }
}

async function initializeConsumerCloudState() {
  let needsSave = false;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    let response;
    try { response = await fetch("/api/state", { credentials: "same-origin", cache: "no-store", signal: controller.signal }); }
    finally { clearTimeout(timeout); }
    if (!response.ok) throw new Error("Dados compartilhados indisponíveis.");
    const remote = await response.json();
    consumerCloudRevision = Number(remote.revision) || 0;
    mineiroCloudBaseState=remote.state?JSON.parse(JSON.stringify(remote.state)):null;
    if (remote.state) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(remote.state));
      const remoteState = loadState();
      const remoteNeedsMigration = JSON.stringify(remoteState) !== JSON.stringify(remote.state);
      const localUpdatedAt = Date.parse(localStorage.getItem(CLOUD_UPDATED_KEY) || "") || 0;
      const remoteSavedAt = Date.parse(remote.savedAt || "") || 0;
      if (localStateAtBoot && localUpdatedAt > remoteSavedAt && !localStorage.getItem(MINEIRO_CONFLICT_KEY)) {
        state = localStateAtBoot;
        needsSave = true;
      } else {
        const merged = localStateAtBoot ? mergeCloudState(remoteState, localStateAtBoot) : { state: remoteState, addedLocalRecords: false };
        state = merged.state;
        needsSave = remoteNeedsMigration || merged.addedLocalRecords || remoteState.backupImportId !== remote.state.backupImportId;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (needsSave) localStorage.setItem(CLOUD_UPDATED_KEY, new Date().toISOString());
      else if (remote.savedAt) localStorage.setItem(CLOUD_UPDATED_KEY, remote.savedAt);
      consumerCloudStatus = needsSave ? "saving" : "saved";
    } else {
      consumerCloudStatus = "saving";
      needsSave = true;
    }
  } catch (_) {
    consumerCloudStatus = "offline";
  }
  consumerStateReady = true;
  if(consumerCloudStatus!=="offline"&&applyMineiroDriverAssignments())needsSave=true;
  window.dispatchEvent(new CustomEvent("mineiro:default-driver",{detail:state.business?.defaultDriverId||""}));
  render();
  if (needsSave && consumerCloudStatus !== "offline") {
    consumerCloudWriteVersion += 1;
    scheduleConsumerCloudSave();
  }
}

function persist() {
  applyMineiroDriverAssignments();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (_) { notify("Não foi possível salvar os dados neste navegador.", "error"); }
  if (consumerStateReady) {
    consumerCloudWriteVersion += 1;
    try { localStorage.setItem(CLOUD_UPDATED_KEY, new Date().toISOString()); } catch (_) {}
    if (consumerCloudStatus !== "conflict") scheduleConsumerCloudSave();
  }
}
function newDraft(type = "Balcão", table = null) {
  state.draftOrder = { id: pad(state.nextOrder || 1), type, table, status: "Em atendimento", customerId: null, createdAt: nowIso(), channel: type === "Mesa" ? "Salão" : type, deliveryFee: type === "Delivery" ? num(state.business.deliveryFee ?? 6) : 0, items: [], notes: "", payments: [] };
  state.editOrderId = null;
  persist();
}
function ensureDraft() { if (!state.draftOrder) newDraft(); return state.draftOrder; }
function orderSubtotal(order) { return (order?.items || []).reduce((sum, item) => sum + num(item.price) * num(item.qty), 0); }
function orderTotal(order) { return Math.max(0, orderSubtotal(order) - num(order?.discount)); }
function activeOrders() { return state.orders.filter(order => !["Concluído", "Cancelado"].includes(order.status)); }
function currentCashMovements() {
  const openedAt = state.cash?.openedAt ? new Date(state.cash.openedAt).getTime() : 0;
  return (state.cash?.movements || []).filter(move => new Date(move.createdAt).getTime() >= openedAt);
}
function getCustomer(id) { return state.customers.find(customer => customer.id === id); }
function getProduct(id) { return state.products.find(product => product.id === id); }
function customerName(id) { return getCustomer(id)?.name || "Cliente não identificado"; }
function productCategoryIcon(category) { return category === "Bebidas" ? "cup" : category === "Pizzas" ? "tag" : category === "Porções" ? "fork" : "box"; }
function dailyCompletedOrders() { return state.orders.filter(order => order.status === "Concluído" && sameDay(order.createdAt)); }
function dailySales() { return dailyCompletedOrders().reduce((sum, order) => sum + orderTotal(order), 0); }
function financeRange() {
  const mode = ui.financePeriod || "today";
  const selectedStart = parseLocalDate(ui.financeStartDate);
  const selectedEnd = parseLocalDate(ui.financeEndDate);
  const base = mode === "selected" ? selectedStart : new Date();
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  if (mode === "selected") {
    const finalDay = new Date(selectedEnd.getFullYear(), selectedEnd.getMonth(), selectedEnd.getDate());
    const end = new Date(finalDay); end.setDate(end.getDate() + 1);
    const days = Math.max(1, Math.round((finalDay - start) / 86400000) + 1);
    return { mode, start, end, days, selectedEnd: finalDay };
  }
  if (mode === "week") {
    const offset = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - offset);
  }
  const days = mode === "week" ? 7 : 1;
  const end = new Date(start); end.setDate(end.getDate() + days);
  return { mode, start, end, days };
}
function inFinanceRange(value, range) {
  const time = new Date(value || 0).getTime();
  return Number.isFinite(time) && time >= range.start.getTime() && time < range.end.getTime();
}
function financeRangeLabel(range) {
  const date = date => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(date);
  if (range.mode === "today") return "Hoje";
  if (range.mode === "week") { const last = new Date(range.end); last.setDate(last.getDate() - 1); return `${date(range.start)} a ${date(last)}`; }
  const last = new Date(range.end); last.setDate(last.getDate() - 1);
  const shortDate = date => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  return shortDate(range.start) === shortDate(last) ? shortDate(range.start) : `${shortDate(range.start)} a ${shortDate(last)}`;
}
function renderPeriodControls(range) {
  const periodTabs = `<div class="tabs-row"><button type="button" class="filter-tab ${range.mode === "today" ? "active" : ""}" data-finance-period="today">Hoje</button><button type="button" class="filter-tab ${range.mode === "week" ? "active" : ""}" data-finance-period="week">Esta semana</button><button type="button" class="filter-tab ${range.mode === "selected" ? "active" : ""}" data-finance-period="selected">Data selecionada</button></div>`;
  const dateControl = range.mode === "selected" ? `<div class="finance-date-controls"><label class="finance-date-control"><span>De</span><input class="field" type="date" data-change="finance-start-date" value="${safe(ui.financeStartDate)}"></label><label class="finance-date-control"><span>Até</span><input class="field" type="date" data-change="finance-end-date" value="${safe(ui.financeEndDate)}"></label></div>` : `<span class="finance-range-label">${safe(financeRangeLabel(range))}</span>`;
  return `<div class="finance-period-toolbar">${periodTabs}${dateControl}</div>`;
}
function ordersInCreatedRange(range) { return state.orders.filter(order => inFinanceRange(order.createdAt, range)); }
function completedInRange(range) { return state.orders.filter(order => order.status === "Concluído" && inFinanceRange(order.completedAt || order.createdAt, range)); }
function completedDeliveriesInRange(range) { return completedInRange(range).filter(order => order.type === "Delivery"); }
function registeredDeliveriesInRange(range) { return state.orders.filter(order => order.type === "Delivery" && order.status !== "Cancelado" && inFinanceRange(order.createdAt, range)); }
function deliveryFeeTotal(orders) { return orders.reduce((sum, order) => sum + num(order.deliveryFee), 0); }
function receivedTotal(orders, range = null) { const orderPayments = orders.reduce((sum, order) => sum + (order.payments || []).filter(payment => payment.method !== "Fiado" && payment.method !== "A cobrar").reduce((partial, payment) => partial + num(payment.amount), 0), 0); const receivablePayments = (state.financeMovements || []).filter(move => move.kind === "Recebimento de fiado" && (!range || inFinanceRange(move.date || move.createdAt, range))).reduce((sum, move) => sum + num(move.amount), 0); return orderPayments + receivablePayments; }
function openReceivableTotal(range = null) { return validReceivables().filter(item => num(item.balance) > .001 && (!range || inFinanceRange(item.createdAt, range))).reduce((sum, item) => sum + num(item.balance), 0); }
function todayOrderCount() { return state.orders.filter(order => sameDay(order.createdAt)).length; }
function activeTableOrder(table) { return activeOrders().find(order => order.type === "Mesa" && Number(order.table) === Number(table)); }
function statusClass(status) {
  if (["Concluído", "Pronto", "Aguardando retirada"].includes(status)) return "green";
  if (["Saiu para entrega", "Em preparo", "Em atendimento"].includes(status)) return "yellow";
  if (status === "Cancelado") return "red";
  return "blue";
}
function badge(status) { return `<span class="badge ${statusClass(status)}">${safe(status)}</span>`; }
function empty(iconName, title, description) { return `<div class="empty-state"><span class="empty-icon">${icon(iconName)}</span><strong>${safe(title)}</strong><span>${safe(description)}</span></div>`; }
function pageHead(title, subtitle = "", actions = "", crumb = "Principal") {
  return `<div class="page-head"><div class="page-head-copy"><div class="crumb">${safe(crumb)}</div><h1 class="page-title">${safe(title)}</h1>${subtitle ? `<p class="page-subtitle">${safe(subtitle)}</p>` : ""}</div>${actions ? `<div class="page-actions">${actions}</div>` : ""}</div>`;
}
function btn(label, action, style = "", extra = "", iconName = "") {
  return `<button class="btn ${style}" type="button" data-action="${action}" ${extra}>${iconName ? icon(iconName) : ""}${label}</button>`;
}
function searchBox(placeholder, filter, value = "") {
  return `<label class="search-field">${icon("search")}<input class="field" type="search" data-filter="${filter}" placeholder="${safe(placeholder)}" value="${safe(value)}" aria-label="${safe(placeholder)}"></label>`;
}

const sideGroups = [
  { module: "ADM", label: "Visão geral", items: [
    ["home", "Início", "home"], ["whatsappBusiness", "WhatsApp Business", "chat"], ["business", "Meu Negócio", "chart"], ["reports", "Relatórios", "report"]
  ] },
  { module: "ADM", label: "Operação", items: [
    ["pdv", "Caixa / PDV", "register", "F5"], ["tables", "Mesas / Comandas", "table", "F3"],
    ["delivery", "Delivery", "truck", "F4"], ["drivers", "Entregadores", "users"], ["queue", "Fila de Atendimento", "queue"],
    ["scheduled", "Agendados", "calendar"], ["orders", "Pedidos", "order"], ["customers", "Clientes", "users", "F11"]
  ] },
  { module: "ADM", label: "Cardápio e produtos", items: [
    ["menu", "Cardápio Digital", "utensils"], ["products", "Produtos", "tag"],
    ["inventory", "Estoque", "box"], ["marketing", "Marketing", "campaign"]
  ] },
  { module: "ADM", label: "Financeiro", items: [
    ["finance", "Financeiro / Fiados", "wallet"], ["cashHistory", "Histórico do Caixa", "history"]
  ] },
  { module: "ADM", label: "Sistema", items: [
    ["settings", "Configurações", "settings"]
  ] },
  { module: "IA", label: "Relacionamento", items: [
    ["adsFunnel", "Ads e Funil", "funnel"]
  ] }
];
function activeTopTab(view) {
  if (["products", "inventory"].includes(view)) return "Produtos";
  if (view === "marketing") return "Marketing";
  if (["finance", "cashHistory"].includes(view)) return "Financeiro";
  if (view === "business") return "Meu Negócio";
  if (["reports", "orders", "bestsellers", "ranking", "queue", "scheduled"].includes(view)) return "Relatórios";
  if (view === "settings") return "Configurações";
  if (view === "adsFunnel") return "Ads e Funil";
  if (view === "whatsappBusiness") return "WhatsApp Business";
  if (["museAdmin", "museAutomation"].includes(view)) return "Automação";
  return "Principal";
}
function renderTopbar() {
  const labels = { home: "Visão geral", business: "Meu Negócio", pdv: "Caixa / PDV", tables: "Mesas / Comandas", delivery: "Delivery", drivers: "Central de Entregadores", queue: "Fila de Atendimento", scheduled: "Agendados", marketing: "Marketing", reports: "Relatórios", customers: "Clientes", products: "Produtos", inventory: "Estoque", finance: "Financeiro / Fiados", cashHistory: "Histórico do Caixa", orders: "Pedidos", bestsellers: "Mais vendidos", ranking: "Ranking", menu: "Cardápio Digital", settings: "Configurações", adsFunnel: "Ads e Funil", whatsappBusiness: "WhatsApp Business", museAdmin: "Automação", museAutomation: "Automação" };
  return `<header class="topbar"><button class="top-menu-toggle" type="button" data-action="toggle-sidebar" aria-controls="crm-navigation" aria-label="Menu de navegação">${icon("menu")}</button><div class="topbar-heading"><strong>${safe(labels[ui.view] || "CRM Hambúrgueria")}</strong><small><img class="topbar-brand-logo" src="${safe(businessBrandImage("logoPng"))}" alt="Mineiro Lanches"></small></div><button class="top-search" type="button" data-action="global-search" aria-label="Pesquisar no CRM Hambúrgueria">${icon("search")}<span>Pesquisar no CRM Hambúrgueria</span></button><div class="topbar-spacer"></div><button class="theme-toggle" type="button" data-action="theme" aria-label="Alternar modo de cor" title="Alternar modo de cor">${icon(ui.theme === "dark" ? "moon" : "sun")}<span>${ui.theme === "dark" ? "Modo escuro" : "Modo claro"}</span><i class="theme-switch ${ui.theme === "dark" ? "on" : ""}"></i></button><button class="top-icon" type="button" title="Ajuda" data-action="help">${icon("help")}</button><button class="top-icon" type="button" title="Notificações" data-action="notifications">${icon("bell")}</button><button class="user-button" type="button" data-action="user-menu"><span class="user-avatar">${safe((state.operator || "D").slice(0, 1).toUpperCase())}</span><span class="user-name">${safe(state.operator || "Débora")}</span></button></header>`;
}
function renderCashPriorityButton() {
  const label = state.cash.isOpen ? "Caixa aberto" : "Abrir caixa";
  return '<button type="button" class="side-nav side-cash-nav" data-action="open-cash" title="' + label + ' · F2" aria-label="' + label + '">' + icon("register") + '<span>' + label + '</span><span class="side-shortcut">F2</span></button>';
}

ROOT.addEventListener("toggle", event => {
  if (event.target.id === "automation-menu" && event.target.isConnected) ui.automationOpen = event.target.open;
}, true);

function renderSidebar() {
  const groups = sideGroups;
  return `<div class="crm-left-rail"><aside id="crm-navigation" class="sidebar" aria-label="Navegação do CRM"><button type="button" class="mobile-sidebar-dismiss" data-action="toggle-sidebar" aria-label="Fechar menu">${icon("close")}<span>Fechar menu</span></button><div class="sidebar-brand"><span>CRM Hambúrgueria<small>MINEIRO LANCHES</small></span></div><div class="restaurant-switch"><img class="restaurant-logo" src="${safe(businessBrandImage("logoPng") || "/assets/mineiro-logo.png?v=original-hd-20261202")}" alt="Logo Mineiro Lanches"><div class="restaurant-meta"><strong>${safe(state.business.name)}</strong><span><i class="live-dot"></i> Unidade principal</span></div><button class="icon-button" data-action="switch-business" title="Dados do estabelecimento" aria-label="Dados do estabelecimento">${icon("chevron")}</button></div><div class="sidebar-group sidebar-cash-group"><div class="sidebar-label">Caixa</div>${renderCashPriorityButton()}</div><button type="button" class="side-menu-search" data-action="global-search" title="Pesquisar no CRM Hambúrgueria" aria-label="Pesquisar no CRM Hambúrgueria">${icon("search")}<span>Pesquisar</span></button>${groups.map(group => `<div class="sidebar-group"><div class="sidebar-label">${group.label}</div>${group.items.map(([view, label, glyph, shortcut]) => `<button type="button" class="side-nav ${ui.view === view ? "active" : ""}" data-view="${view}" aria-current="${ui.view === view ? "page" : "false"}" title="${label}${shortcut ? ` (${shortcut})` : ""}">${icon(glyph)}<span>${label}</span>${shortcut ? `<span class="side-shortcut">${shortcut}</span>` : ""}</button>`).join("")}</div>`).join("")}<div class="sidebar-bottom"><div class="help-card"><strong>${safe(state.business.name)}</strong><span>${safe(state.business.address || "Cadastre o endereço do estabelecimento.")}</span></div></div></aside>${renderAutomationDock()}</div>`;
}
function renderQuickAccess() {
  const items = [["open-cash", "Abrir / Fechar", "cash"], ["open-tables", "Mesas / Comandas", "table"], ["open-delivery", "Delivery", "truck"], ["new-order", "Caixa / PDV", "plus"], ["open-queue", "Fila de Atendimento", "order"], ["open-scheduled", "Agendados", "calendar"], ["open-menu", "Cardápio Digital", "menu"], ["open-customers", "Clientes", "users"], ["open-ads-funnel", "Ads + Funil", "chart"]];
  return `<nav class="quick-access" aria-label="Acesso rápido">${items.map(([action, label, glyph]) => `<button type="button" class="quick-action" data-action="${action}">${icon(glyph)}<span>${label}</span></button>`).join("")}</nav>`;
}
function cashStrip() {
  const open = state.cash.isOpen;
  return `<div class="cash-strip ${open ? "" : "closed"}"><span class="cash-icon">${icon(open ? "cash" : "lock")}</span><div class="cash-copy"><strong>${open ? "Caixa aberto" : "Caixa fechado"}</strong><span>${open ? `Aberto em ${dateTime(state.cash.openedAt)} · Fundo ${money(state.cash.openingAmount)}` : "Abra o caixa para iniciar as vendas."}</span></div>${btn(open ? "Movimentar Caixa" : "Abrir Caixa", "open-cash", open ? "" : "btn-primary", "", open ? "wallet" : "plus")}</div>`;
}
function renderStats(range, periodOrders) {
  const completed = completedInRange(range);
  const delivered = completedDeliveriesInRange(range);
  const registeredDeliveries = registeredDeliveriesInRange(range);
  const sales = completed.reduce((sum, order) => sum + orderTotal(order), 0);
  const stats = [
    { symbol: "money", color: "", label: "Faturamento da empresa", value: money(sales), foot: `${completed.length} concluídos · sem taxa de entrega` },
    { symbol: "order", color: "", label: "Pedidos no período", value: periodOrders.length, foot: `${periodOrders.filter(order => order.status === "Cancelado").length} cancelados` },
    { symbol: "truck", color: "", label: "Entregas concluídas", value: delivered.length, foot: `${registeredDeliveries.length} entregas registradas` },
    { symbol: "clock", color: "", label: "Em andamento", value: activeOrders().length, foot: "Salão, balcão e delivery" }
  ];
  return `<div class="stats-grid dashboard-stats">${stats.map(item => `<div class="card stat-card"><span class="stat-symbol ${item.color}">${icon(item.symbol)}</span><div class="stat-info"><span class="stat-label">${item.label}</span><strong class="stat-value">${item.value}</strong><span class="stat-foot">${item.foot}</span></div></div>`).join("")}</div>`;
}
function orderActivityBuckets(range, orders) {
  if (range.days > 1) return Array.from({ length: range.days }, (_, index) => {
    const date = new Date(range.start); date.setDate(date.getDate() + index);
    const end = new Date(date); end.setDate(end.getDate() + 1);
    return { label: new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(date).replace(".", ""), count: orders.filter(order => { const time = new Date(order.createdAt).getTime(); return time >= date.getTime() && time < end.getTime(); }).length };
  });
  return Array.from({ length: 8 }, (_, index) => {
    const startHour = index * 3, endHour = startHour + 3;
    const count = orders.filter(order => {
      const date = new Date(order.createdAt);
      return inFinanceRange(order.createdAt, range) && date.getHours() >= startHour && date.getHours() < endHour;
    }).length;
    return { label: `${pad(startHour, 2)}h`, count, detail: `${pad(startHour, 2)}h–${pad(endHour, 2)}h` };
  });
}
function renderOrderActivity(range, orders) {
  const buckets = orderActivityBuckets(range, orders);
  const max = Math.max(1, ...buckets.map(bucket => bucket.count));
  return `<div class="activity-chart" aria-label="Quantidade de pedidos por ${range.days > 1 ? "dia" : "faixa de horário"}">${buckets.map(bucket => `<div class="activity-bar-item" title="${safe(bucket.detail || bucket.label)}: ${bucket.count} pedidos"><strong>${bucket.count}</strong><div class="activity-bar-track"><i style="height:${bucket.count ? Math.max(7, bucket.count / max * 100) : 2}%"></i></div><span>${safe(bucket.label)}</span></div>`).join("")}</div>`;
}
function renderDashboardActivityChart(range, orders) {
  const buckets = orderActivityBuckets(range, orders);
  const width = smallChart.matches ? 400 : 900;
  const height = smallChart.matches ? 208 : 260;
  const left = 38, right = 23, top = 16, bottom = 30;
  const chartHeight = height - top - bottom;
  const peak = Math.max(1, ...buckets.map(bucket => bucket.count));
  const scaleMax = Math.max(4, Math.ceil(peak / 4) * 4);
  const x = index => left + (buckets.length > 1 ? index / (buckets.length - 1) : .5) * (width - left - right);
  const y = value => top + chartHeight - value / scaleMax * chartHeight;
  const grid = Array.from({ length: 5 }, (_, index) => {
    const value = Math.round(scaleMax - scaleMax * index / 4);
    const position = top + chartHeight * index / 4;
    return `<line class="dashboard-chart-gridline" x1="${left}" y1="${position}" x2="${width - right}" y2="${position}"/><text class="dashboard-chart-y-label" x="${left - 12}" y="${position + 4}" text-anchor="end">${value}</text>`;
  }).join("");
  const types = [
    { label: "Delivery", type: "Delivery", className: "delivery" },
    { label: "Balcão", type: "Balcão", className: "counter" },
    { label: "Mesas e salão", type: "Mesa", className: "tables" }
  ];
  const series = types.map(item => {
    const values = buckets.map((_, index) => {
      if (range.days > 1) {
        const start = new Date(range.start);
        start.setDate(start.getDate() + index);
        const end = new Date(start);
        end.setDate(end.getDate() + 1);
        return orders.filter(order => {
          const time = new Date(order.createdAt).getTime();
          return order.type === item.type && time >= start.getTime() && time < end.getTime();
        }).length;
      }
      const startHour = index * 3, endHour = startHour + 3;
      return orders.filter(order => {
        const date = new Date(order.createdAt);
        return order.type === item.type && inFinanceRange(order.createdAt, range) && date.getHours() >= startHour && date.getHours() < endHour;
      }).length;
    });
    const points = values.map((value, index) => ({ x: x(index), y: y(value), value, label: buckets[index]?.detail || buckets[index]?.label || "" }));
    const path = points.length ? points.slice(1).reduce((value, point, index) => {
      const previous = points[index], middle = (previous.x + point.x) / 2;
      return value + ` C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
    }, `M ${points[0].x} ${points[0].y}`) : "";
    return `<g class="dashboard-chart-series ${item.className}"><path d="${path}"/>${points.map(point => `<circle cx="${point.x}" cy="${point.y}" r="4"><title>${item.label} · ${safe(point.label)}: ${point.value} pedidos</title></circle>`).join("")}</g>`;
  }).join("");
  const labelStep = Math.max(1, Math.ceil(buckets.length / (smallChart.matches ? 4 : 8)));
  const labels = buckets.map((bucket, index) => (index % labelStep === 0 && buckets.length - 1 - index >= Math.max(1, labelStep / 2)) || index === buckets.length - 1
    ? `<text class="dashboard-chart-x-label" x="${x(index)}" y="${height - 8}" text-anchor="middle">${safe(bucket.label)}</text>` : "").join("");
  return `<div class="dashboard-line-chart"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="dashboard-orders-chart-title"><title id="dashboard-orders-chart-title">Pedidos por canal no período selecionado</title>${grid}${series}${labels}</svg><div class="dashboard-chart-legend"><span><i class="delivery"></i>Delivery</span><span><i class="counter"></i>Balcão</span><span><i class="tables"></i>Mesas e salão</span></div></div>`;
}
function renderHomeActivityInsights(range, orders) {
  const buckets = orderActivityBuckets(range, orders);
  const peak = buckets.filter(bucket => bucket.count > 0).sort((a, b) => b.count - a.count)[0];
  const deliveries = orders.filter(order => order.type === "Delivery");
  const typeCounts = ["Delivery", "Balcão", "Mesa"].map(type => ({ type, count: orders.filter(order => order.type === type).length })).sort((a, b) => b.count - a.count);
  const leader = typeCounts[0]?.count ? `${typeCounts[0].type} · ${typeCounts[0].count}` : "Sem pedidos";
  const peakLabel = range.days > 1 ? "Dia de pico" : "Horário de pico";
  const cancelled = orders.filter(order => order.status === "Cancelado").length;
  return `<div class="activity-insights"><div><span>${peakLabel}</span><strong>${safe(peak ? (peak.detail || peak.label) : "Sem pedidos")}</strong><small>${peak ? `${peak.count} pedidos registrados` : "Nenhum pedido neste período"}</small></div><div><span>Tipo mais usado</span><strong>${safe(leader)}</strong><small>Delivery, balcão e salão</small></div><div><span>Participação do delivery</span><strong>${orders.length ? `${Math.round(deliveries.length / orders.length * 100)}%` : "0%"}</strong><small>${deliveries.length} de ${orders.length} pedidos criados</small></div><div><span>Cancelamentos</span><strong>${cancelled}</strong><small>Pedidos cancelados no período</small></div></div>`;
}
function orderTypeIcon(type) { return icon(type === "Delivery" ? "truck" : type === "Mesa" ? "table" : "cash"); }
function renderActiveOrderList(type = null) {
  const orders = activeOrders().filter(order => !type || order.type === type).slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (!orders.length) return empty("order", "Nenhum pedido em aberto", "Os novos pedidos aparecerão nesta lista.");
  return `<div class="active-orders">${orders.map(order => `<div class="active-order" role="button" tabindex="0" data-action="edit-order" data-order-id="${safe(order.id)}"><span class="order-type-icon ${order.type === "Delivery" ? "delivery" : ""}">${orderTypeIcon(order.type)}</span><span class="active-order-info"><strong>${order.type === "Mesa" ? `Mesa ${pad(order.table || "—", 2)}` : `${order.type} · ${customerName(order.customerId)}`}</strong><span>Pedido ${safe(order.displayNumber || order.id)} · ${dateTime(order.createdAt)} · ${order.items.reduce((n, item) => n + num(item.qty), 0)} itens</span></span><span class="active-order-total"><strong>${money(orderTotal(order))}</strong><span>${safe(order.status)}</span></span></div>`).join("")}</div>`;
}
function renderSmallTables() {
  return `<div class="table-grid">${Array.from({ length: 10 }, (_, index) => {
    const n = index + 1, order = activeTableOrder(n), status = order?.status;
    return `<button class="table-tile ${order ? status === "Pronto" ? "ready" : "busy" : ""}" type="button" data-action="open-table" data-table="${n}"><strong>Mesa ${pad(n, 2)}</strong><span>${order ? `Pedido ${safe(order.displayNumber || order.id)}` : "Livre"}</span>${order ? `<small>${money(orderTotal(order))}</small>` : `<small>ABRIR</small>`}</button>`;
  }).join("")}</div>`;
}
function renderDashboardQuickMetrics(range, registeredDeliveries) {
  const completed = completedInRange(range);
  const received = receivedTotal(completed, range);
  const average = completed.length ? completed.reduce((sum, order) => sum + orderTotal(order), 0) / completed.length : 0;
  const metrics = [
    { label: "Recebido", symbol: "wallet", value: money(received) },
    { label: "Ticket médio", symbol: "order", value: money(average) },
    { label: "Taxas para repasse", symbol: "truck", value: money(deliveryFeeTotal(registeredDeliveries)) },
    { label: "Fiado em aberto", symbol: "clock", value: money(openReceivableTotal(range)) }
  ];
  return `<div class="dashboard-mini-metrics">${metrics.map(item => `<div class="dashboard-mini-stat"><span class="dashboard-mini-ring">${icon(item.symbol)}</span><strong>${safe(item.value)}</strong><small>${item.label}</small></div>`).join("")}</div>`;
}
function renderDashboardRecentActivity(orders) {
  const recent = orders.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 4);
  if (!recent.length) return `<div class="dashboard-recent-empty">Nenhum pedido recente neste período.</div>`;
  return `<div class="dashboard-recent-list">${recent.map(order => `<div class="dashboard-recent-row"><span class="dashboard-recent-icon">${orderTypeIcon(order.type)}</span><div class="dashboard-recent-copy"><strong>Pedido ${safe(order.displayNumber || order.id)}</strong><small>${safe(order.type)} · ${safe(customerName(order.customerId))}</small></div><div class="dashboard-recent-meta"><strong>${money(orderTotal(order))}</strong>${badge(order.status)}</div></div>`).join("")}</div>`;
}
function renderBusinessChannels(orders) {
  const channels = ["Delivery", "Balcão", "Mesa"].map(type => {
    const selected = orders.filter(order => order.type === type);
    return { type, count: selected.length, total: selected.reduce((sum, order) => sum + orderTotal(order), 0) };
  });
  const max = Math.max(1, ...channels.map(channel => channel.total));
  return `<div class="business-channel-list">${channels.map(channel => `<div class="business-channel-row"><div class="business-channel-heading"><span>${channel.type}</span><div class="business-channel-values"><strong>${money(channel.total)}</strong><small>${channel.count} pedidos</small></div></div><div class="business-channel-track"><i style="width:${channel.total ? Math.max(3, channel.total / max * 100) : 0}%"></i></div></div>`).join("")}</div>`;
}
function renderBusinessDashboard() {
  const range = financeRange();
  const orders = ordersInCreatedRange(range);
  const completed = completedInRange(range);
  const actions = `<button class="btn" type="button" data-view="finance">${icon("wallet")}Abrir Financeiro</button>`;
  return `${pageHead("Meu Negócio", "Acompanhe o desempenho do Mineiro Lanches por gráficos.", actions, "Gestão / Visão do negócio")}<div class="content-stack">${renderPeriodControls(range)}<section class="card"><div class="card-head"><h2>Faturamento por período</h2><span class="card-meta">${safe(financeRangeLabel(range))}</span></div><div class="card-body"><div class="mini-chart">${renderChart(range, completed)}</div></div></section><div class="business-chart-grid"><section class="card"><div class="card-head"><h2>Pedidos por período</h2><span class="card-meta">${safe(financeRangeLabel(range))}</span></div><div class="card-body">${renderOrderActivity(range, orders)}</div></section><section class="card"><div class="card-head"><h2>Faturamento por canal</h2><span class="card-meta">Pedidos concluídos</span></div><div class="card-body">${renderBusinessChannels(completed)}</div></section></div></div>`;
}
function businessBrandImage(key) {
  const value = state.business?.[key];
  // The legacy uploaded Mineiro logo has an opaque black background. Keep other uploads intact.
  if (key === "logoPng" && typeof value === "string" && value.length === 126222 && value.startsWith("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAoAAAACqCAYAAAA9Zf5aAAAQAElEQVR4Aey9B4BlWVUu/K0dzo1V") && value.endsWith("4Arphd4QfiEfAIeAQ8AnMi4At4BDwCi4LAvwIAAP//UCd+KQAAAAZJREFUAwCIPUEj+TmMTwAAAABJRU5ErkJggg==")) return "/assets/mineiro-logo.png?v=original-hd-20261202";
  return typeof value === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value) ? value : (key === "attendantPng" ? "/assets/mineiro-atendente-original.png" : "/assets/mineiro-logo.png?v=original-hd-20261202");
}
function renderHome() {
  const range = financeRange();
  const periodOrders = ordersInCreatedRange(range);
  const delivered = completedDeliveriesInRange(range);
  const registeredDeliveries = registeredDeliveriesInRange(range);
  const deliveryOrders = periodOrders.filter(order => order.type === "Delivery");
  const actions = `${btn("Novo pedido", "new-order", "btn-primary", "", "plus")}${btn("Nova entrega", "new-delivery", "", "", "truck")}${btn("Novo cliente", "new-customer", "", "", "users")}${btn("Trabalho do Muse", "open-muse-work", "", "", "star")}`;
  return `${pageHead("Início", "Visão geral da operação do Mineiro Lanches.", actions)}<div class="content-stack">${renderStats(range, periodOrders)}<div class="dashboard-overview-grid"><aside class="card dashboard-profile-card"><div class="dashboard-profile-heading"><img src="${safe(businessBrandImage("logoPng") || "/assets/mineiro-logo.png?v=original-hd-20261202")}" alt="Logo Mineiro Lanches"><div><span>PAINEL DO SEU NEGÓCIO</span><strong>${safe(state.business.name)}</strong><small>${safe(state.business.address || "Cadastre o endereço do estabelecimento.")}</small></div></div><figure class="dashboard-side-attendant"><img src="${safe(businessBrandImage("attendantPng"))}" alt="Atendente Mineiro Lanches" width="784" height="800" decoding="async"></figure><div class="dashboard-recent-heading"><h2>Resumo do período</h2><span>${safe(financeRangeLabel(range))}</span></div>${renderDashboardQuickMetrics(range, registeredDeliveries)}<div class="dashboard-recent-heading"><h2>Atividade recente</h2><button class="btn btn-small" type="button" data-view="orders">Ver pedidos</button></div>${renderDashboardRecentActivity(periodOrders)}<div class="dashboard-profile-footer">${cashStrip()}<div class="delivery-fee-note">Taxa configurada: ${money(state.business.deliveryFee ?? 6)} · fica registrada no Delivery e não entra nos pedidos nem no faturamento da empresa.</div><div class="dashboard-delivery-heading"><div><strong>Delivery e repasses</strong><span>${deliveryOrders.length} pedidos no período · ${delivered.length} concluídos · ${activeOrders().filter(order => order.type === "Delivery").length} em andamento</span></div><button class="btn btn-small" type="button" data-view="delivery">Abrir</button></div></div></aside><section class="card dashboard-activity-card"><div class="card-head dashboard-chart-head"><div><h2>Movimento de pedidos</h2><span class="card-meta">${safe(financeRangeLabel(range))}</span></div><div class="dashboard-chart-controls">${renderPeriodControls(range)}</div></div><div class="card-body">${renderDashboardActivityChart(range, periodOrders)}${renderHomeActivityInsights(range, periodOrders)}</div></section></div><section class="card dashboard-orders-card"><div class="card-head"><div><h2>Pedidos em andamento</h2><span class="card-meta">${activeOrders().length} pedidos</span></div><span class="head-spacer"></span><button class="btn btn-small" type="button" data-view="queue">Fila completa</button></div><div class="card-body">${renderActiveOrderList()}</div></section><section class="card dashboard-tables-card"><div class="card-head"><div><h2>Mesas e comandas</h2><span class="card-meta">Visão rápida</span></div><span class="head-spacer"></span><button class="btn btn-small" type="button" data-view="tables">Ver todas</button></div><div class="card-body">${renderSmallTables()}</div></section><section class="card dashboard-orders-period"><div class="card-head"><h2>Pedidos do período</h2><span class="card-meta">${periodOrders.length} registros · ${safe(financeRangeLabel(range))}</span><span class="head-spacer"></span><button class="btn btn-small" type="button" data-action="export-period">Exportar CSV</button></div>${renderOrdersTable(periodOrders)}</section></div>`;
}

function renderOrdersTable(orders) {
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Pedido</th><th>Data e hora</th><th>Tipo</th><th>Cliente</th><th>Status</th><th>Itens</th><th class="align-right">Pedido</th><th class="align-right">Taxa delivery</th></tr></thead><tbody>${orders.length ? orders.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(order => `<tr data-action="view-order" data-order-id="${safe(order.id)}" style="cursor:pointer"><td class="primary-cell">${safe(order.displayNumber || order.id)}</td><td>${dateTime(order.createdAt)}</td><td>${safe(order.type)}</td><td>${safe(customerName(order.customerId))}</td><td>${badge(order.status)}</td><td>${order.items.reduce((n, item) => n + num(item.qty), 0)}</td><td class="align-right">${money(orderTotal(order))}</td><td class="align-right text-gold">${order.type === "Delivery" ? money(order.deliveryFee) : "—"}</td></tr>`).join("") : `<tr><td colspan="8">${empty("order", "Nenhum pedido neste período", "Os pedidos reais do Mineiro Lanches aparecerão aqui depois do primeiro lançamento.")}</td></tr>`}</tbody></table></div>`;
}

function pdvSearchText(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
function pdvCatalogProducts() {
  const query = pdvSearchText(ui.filters.catalog);
  const tokens = query.split(/\s+/).filter(Boolean);
  const products = state.products.filter(product => {
    if (!product.active || (ui.category !== "Todas" && product.category !== ui.category)) return false;
    const searchable = pdvSearchText([product.name, product.category, product.description, product.id, product.code, product.sku, product.barcode].filter(Boolean).join(" "));
    return tokens.every(token => searchable.includes(token));
  });
  if (!query) return products;
  const score = product => {
    const name = pdvSearchText(product.name);
    const codes = [product.id, product.code, product.sku, product.barcode].map(pdvSearchText);
    if (codes.includes(query) || name === query) return 0;
    if (name.startsWith(query)) return 1;
    if (tokens.every(token => name.includes(token))) return 2;
    return 3;
  };
  return products.slice().sort((a, b) => score(a) - score(b) || String(a.name).localeCompare(String(b.name), "pt-BR"));
}
function pdvQuickIndex(products) {
  return Math.max(0, Math.min(Number(ui.catalogSelected) || 0, Math.min(products.length, 8) - 1));
}
function renderPdvQuickRows(products) {
  if (!String(ui.filters.catalog || "").trim()) return "";
  if (!products.length) return '<p class="pdv-quick-empty">Nenhum produto encontrado.</p>';
  const selected = pdvQuickIndex(products);
  return products.slice(0, 8).map((product, index) => `<button type="button" role="option" tabindex="-1" id="pdv-quick-option-${index}" aria-selected="${index === selected}" class="pdv-quick-option ${index === selected ? "selected" : ""}" data-action="pdv-quick-add" data-product-id="${safe(product.id)}"><span><strong>${safe(product.name)}</strong><small>${safe(product.category)}</small></span><strong>${money(product.price)}</strong>${icon("plus")}</button>`).join("");
}
function renderPdvSearch(products) {
  const searching = Boolean(String(ui.filters.catalog || "").trim());
  const active = searching && products.length ? `aria-activedescendant="pdv-quick-option-${pdvQuickIndex(products)}"` : "";
  return `<div class="pdv-search-block"><label class="search-field">${icon("search")}<input class="field" type="search" role="combobox" aria-autocomplete="list" aria-controls="pdv-quick-results" aria-expanded="${searching}" ${active} data-filter="catalog" value="${safe(ui.filters.catalog || "")}" placeholder="Digite o produto ou código" aria-label="Buscar produto ou código" autocomplete="off"></label><div class="pdv-quick-results" id="pdv-quick-results" role="listbox" aria-label="Seleção rápida de produtos" ${searching ? "" : "hidden"}>${renderPdvQuickRows(products)}</div></div>`;
}
function renderPdvProductCards(products) {
  return products.length ? products.map(product => `<button type="button" class="product-card" data-action="add-product" data-product-id="${safe(product.id)}"><span class="product-add-mark" aria-hidden="true">${icon("plus")}</span><span class="product-color">${icon(productCategoryIcon(product.category))}</span><span class="product-card-name">${safe(product.name)}</span><span class="product-card-price">${money(product.price)}</span></button>`).join("") : empty("search", "Nenhum produto encontrado", "Ajuste a busca ou selecione outra categoria.");
}
function updatePdvQuickSelection(products = pdvCatalogProducts()) {
  const search = ROOT.querySelector('[data-filter="catalog"]');
  const searching = Boolean(String(ui.filters.catalog || "").trim());
  const selected = pdvQuickIndex(products);
  ui.catalogSelected = selected;
  if (search) {
    search.setAttribute("aria-expanded", String(searching));
    if (searching && products.length) search.setAttribute("aria-activedescendant", `pdv-quick-option-${selected}`);
    else search.removeAttribute("aria-activedescendant");
  }
  ROOT.querySelectorAll(".pdv-quick-option").forEach((button, index) => {
    button.classList.toggle("selected", index === selected);
    button.setAttribute("aria-selected", String(index === selected));
  });
}
function updatePdvCatalog() {
  const products = pdvCatalogProducts();
  const quick = ROOT.querySelector("#pdv-quick-results");
  const grid = ROOT.querySelector(".product-grid");
  const count = ROOT.querySelector(".pdv-catalog-count");
  if (quick) { quick.hidden = !String(ui.filters.catalog || "").trim(); quick.innerHTML = renderPdvQuickRows(products); }
  if (grid) grid.innerHTML = renderPdvProductCards(products);
  if (count) count.textContent = `${products.length} produtos`;
  ROOT.querySelectorAll(".category-strip .category-chip").forEach(button => button.classList.toggle("active", button.dataset.category === ui.category));
  updatePdvQuickSelection(products);
}
function focusPdvCatalog() {
  ROOT.querySelector('[data-filter="catalog"]')?.focus();
}
function handlePdvSearchKey(event) {
  if (ui.view !== "pdv" || ui.modal || event.target?.dataset?.filter !== "catalog" || event.isComposing) return false;
  if (!String(ui.filters.catalog || "").trim()) return false;
  const products = pdvCatalogProducts();
  const count = Math.min(products.length, 8);
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (count) {
      ui.catalogSelected = (pdvQuickIndex(products) + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
      updatePdvQuickSelection(products);
      ROOT.querySelector(".pdv-quick-option.selected")?.scrollIntoView({ block: "nearest" });
    }
    return true;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    const product = products[pdvQuickIndex(products)];
    if (product) addProduct(product.id, true);
    return true;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    ui.filters.catalog = ""; ui.catalogSelected = 0; event.target.value = "";
    updatePdvCatalog();
    return true;
  }
  return false;
}
function renderPdv() {
  const order = ensureDraft();
  const customer = getCustomer(order.customerId);
  const total = orderTotal(order);
  const categories = ["Todas", ...new Set(state.products.filter(p => p.active).map(p => p.category))];
  const products = pdvCatalogProducts();
  const actions = `${btn("Selecionar pedido", "select-open-order", "", "", "order")}${btn("Cancelar pedido", "cancel-draft", "btn-danger", "", "close")}${btn("Pagamento  ·  F5", "payment", "btn-success", total <= 0 ? "disabled" : "", "wallet")}`;
  return `${pageHead("Pedido no Caixa", "Lance produtos, vincule o cliente e conclua o pagamento.", actions, "Principal / PDV")}<div class="pdv-workspace"><section class="pdv-panel"><div class="pdv-panel-head"><span class="order-type-icon">${orderTypeIcon(order.type)}</span><div><h2>Pedido ${safe(order.displayNumber || order.id)}</h2><small>${order.table ? `Mesa ${pad(order.table, 2)} · ` : ""}${dateTime(order.createdAt)}</small></div><span class="head-spacer"></span><select class="select order-type-select" data-change="order-type" aria-label="Tipo de pedido"><option ${order.type === "Balcão" ? "selected" : ""}>Balcão</option><option ${order.type === "Mesa" ? "selected" : ""}>Mesa</option><option ${order.type === "Delivery" ? "selected" : ""}>Delivery</option></select></div><div class="order-panel-body"><div class="client-picker"><span class="order-type-icon">${icon("person")}</span><div class="client-picker-info"><strong>${safe(customer?.name || "Cliente não identificado")}</strong><span>${safe(customer?.phone || (order.type === "Delivery" ? "Selecione o cliente do delivery" : "Sem cliente vinculado"))}</span></div><button type="button" class="btn" data-action="pick-customer">${customer ? "Trocar" : "Vincular cliente"}</button></div>${order.type === "Delivery" ? renderDeliveryOrderFields(order, customer) : ""}<div class="order-items-wrap">${order.items.length ? order.items.map((item, index) => `<div class="order-item"><span class="order-item-name">${safe(item.name)}<small>${money(item.price)} cada</small></span><button type="button" class="icon-button order-item-edit" data-action="edit-order-item" data-index="${index}" title="Editar produto">${icon("edit")}<span>Editar</span></button><span class="qty-control"><button type="button" data-action="qty" data-index="${index}" data-delta="-1" aria-label="Diminuir">${icon("minus")}</button><span>${num(item.qty)}</span><button type="button" data-action="qty" data-index="${index}" data-delta="1" aria-label="Aumentar">${icon("plus")}</button></span><span class="order-item-price">${money(item.price * item.qty)}</span><button type="button" class="icon-button order-item-remove" data-action="remove-item" data-index="${index}" title="Remover">${icon("trash")}</button></div>`).join("") : empty("box", "Pedido sem produtos", "Escolha um produto na lista ao lado.")}</div><div class="order-notes"><input class="field" type="text" name="draft-notes" data-change="draft-notes" value="${safe(order.notes || "")}" placeholder="Observação do pedido"><button type="button" class="btn btn-small" data-action="print-order">${icon("printer")}Imprimir</button></div>${renderPdvMobileActions(order)}<div class="order-summary"><div class="summary-line"><span>Subtotal</span><strong>${money(orderSubtotal(order))}</strong></div><div class="summary-line"><span>${order.couponCode ? `Cupom ${safe(order.couponCode)} · ` : ""}${order.discount ? `Desconto · ${money(order.discount)}` : "Desconto"}</span><div class="summary-actions"><button type="button" class="btn btn-quiet btn-small" data-action="apply-coupon">Cupom</button><button type="button" class="btn btn-quiet btn-small" data-action="discount">Desconto</button></div></div>${order.type === "Delivery" ? `<div class="summary-line delivery-fee-line"><span>Taxa de entrega · repasse separado</span><strong>${money(order.deliveryFee ?? state.business.deliveryFee ?? 6)}</strong></div>` : ""}<div class="summary-line total"><span>Total do pedido</span><strong>${money(total)}</strong></div><div class="order-actions">${btn("Salvar e voltar", "save-draft", "", "", "check")}${btn("Receber pagamento", "payment", "btn-success", total <= 0 ? "disabled" : "", "wallet")}</div></div></div></section><section class="pdv-panel"><div class="pdv-panel-head"><div><h2>Localizar Produto</h2><small>Selecione para adicionar ao pedido</small></div><span class="head-spacer"></span><span class="badge blue pdv-catalog-count">${products.length} produtos</span></div><div class="catalog-panel-body"><div class="catalog-tools">${renderPdvSearch(products)}<button type="button" class="btn" data-view="products">${icon("settings")}Gerenciar</button></div><div class="category-strip">${categories.map(category => `<button type="button" class="category-chip ${ui.category === category ? "active" : ""}" data-category="${safe(category)}">${safe(category)}</button>`).join("")}</div><div class="product-grid">${renderPdvProductCards(products)}</div><div class="catalog-hint">Digite para localizar · ↑ ↓ selecionam · Enter adiciona · F3 busca · F5 pagamento</div></div></section></div>`;
}

function renderTables() {
  const actions = btn("Selecionar pedido", "select-table-order", "btn-primary", "", "order");
  const tiles = Array.from({ length: 24 }, (_, index) => {
    const table = index + 1, order = activeTableOrder(table), status = order?.status;
    return `<button class="table-card ${order ? status === "Pronto" ? "ready" : "busy" : ""}" type="button" data-action="open-table" data-table="${table}"><span class="table-number">${pad(table, 2)}</span><strong>${order ? status === "Pronto" ? "Pronto" : "Ocupada" : "Livre"}</strong><small>${order ? `Pedido ${safe(order.displayNumber || order.id)} · ${money(orderTotal(order))}` : "Clique para abrir"}</small></button>`;
  }).join("");
  return `${pageHead("Mesas / Comandas", "Acompanhe o salão e abra pedidos por mesa.", actions, "Principal / Operação")}<div class="content-stack"><section class="card"><div class="card-head"><h2>Salão principal</h2><span class="card-meta">24 mesas</span><span class="head-spacer"></span><div class="table-status-legend"><span class="legend-item"><i class="legend-dot"></i>Livre</span><span class="legend-item"><i class="legend-dot busy"></i>Ocupada</span><span class="legend-item"><i class="legend-dot ready"></i>Pronto</span></div></div><div class="card-body"><div class="table-map">${tiles}</div></div></section><section class="card"><div class="card-head"><h2>Comandas em atendimento</h2><span class="card-meta">${activeOrders().filter(order => order.type === "Mesa").length} abertas</span></div><div class="card-body">${renderActiveOrderList("Mesa")}</div></section></div>`;
}



function renderDriverAdmin() {
  const range=financeRange();
  const all=state.orders.filter(o=>o.type==="Delivery"&&o.status!=="Cancelado");
  const pending=all.filter(o=>o.status!=="Concluído");
  const completed=all.filter(o=>o.status==="Concluído"&&inFinanceRange(o.completedAt||o.createdAt,range));
  const assigned=pending.filter(o=>o.driverId);
  const settled=completed.filter(o=>o.driverSettlement===true);
  const unpaid=completed.filter(o=>o.driverSettlement!==true);
  const defaultDriver=mineiroDriverRegistry.find(d=>d.id===state.business?.defaultDriverId);
  const previewDriver=mineiroDriverRegistry.find(d=>d.id===ui.driverPreviewId)||defaultDriver||mineiroDriverRegistry[0];
  const previewOptions=mineiroDriverRegistry.map(d=>'<option value="'+safe(d.id)+'" '+(previewDriver?.id===d.id?"selected":"")+'>'+safe(d.name)+'</option>').join("");
  const roster=mineiroDriverRegistry.map(d=>{
    const activeCount=pending.filter(o=>o.driverId===d.id).length;
    const done=completed.filter(o=>o.driverId===d.id);
    const due=done.filter(o=>o.driverSettlement!==true).reduce((s,o)=>s+num(o.deliveryFee),0);
    const expenses=(state.driverExpenses||[]).filter(e=>e.driverId===d.id&&inFinanceRange(e.createdAt,range)).reduce((s,e)=>s+num(e.amount),0);
    return '<tr><td class="primary-cell">'+safe(d.name)+(defaultDriver?.id===d.id?' <span class="badge yellow">Padrão</span>':'')+'<div class="secondary-cell">'+safe(d.email||"")+'</div></td><td>'+activeCount+'</td><td>'+done.length+'</td><td class="align-right">'+money(deliveryFeeTotal(done))+'</td><td class="align-right">'+money(expenses)+'</td><td class="align-right">'+money(due)+'</td></tr>';
  }).join("");
  const rows=[...pending,...completed].sort((a,b)=>String(a.createdAt||"").localeCompare(String(b.createdAt||""))).map(o=>{
    const address=o.deliveryAddress||getCustomer(o.customerId)?.address||"";
    const paid=o.driverPaymentReceived===true;
    const settlement=o.driverSettlementConfirmed===true?"Confirmado":o.driverSettlement===true?"Aguardando confirmação":"Pendente";
    return '<tr><td class="primary-cell">#'+safe(o.displayNumber||o.id)+'<div class="secondary-cell">'+dateTime(o.createdAt)+'</div></td><td>'+safe(customerName(o.customerId))+'<div class="secondary-cell">'+safe(address)+'</div></td><td>'+safe(o.driverName||"Sem responsável")+'</td><td>'+badge(o.status)+'</td><td><span class="badge '+(paid?'green':'yellow')+'">'+(paid?'Recebido':'Sem receber')+'</span>'+(o.driverPaymentMethod?' · '+safe(o.driverPaymentMethod):'')+'</td><td>'+safe(settlement)+'</td><td class="align-right">'+money(o.deliveryFee)+'</td><td class="align-right">'+(o.status!=="Concluído"?'<button type="button" class="btn btn-small" data-action="assign-delivery" data-order-id="'+safe(o.id)+'">'+(o.driverId?'Transferir':'Atribuir')+'</button>':'<button type="button" class="btn btn-small" data-action="view-order" data-order-id="'+safe(o.id)+'">Ver</button>')+'</td></tr>';
  }).join("");
  return pageHead("Central de Entregadores","Administração das ordens de serviço, acessos e acertos dos entregadores.","","Principal / Operação")+
  '<div class="driver-admin-module content-stack"><section class="driver-access-grid"><article class="card driver-access-card"><div class="card-body"><span class="driver-access-icon">'+icon("users")+'</span><span class="driver-access-label">ACESSO ADMINISTRATIVO</span><h2>ADM · Entregadores</h2><p>Cadastre os entregadores, defina quem recebe os novos pedidos e registre os acertos.</p><div class="driver-access-actions">'+btn("Cadastrar / gerenciar","manage-drivers","btn-primary","","plus")+'<button type="button" class="btn" data-view="delivery">'+icon("truck")+'Pedidos Delivery</button></div></div></article><article class="card driver-access-card"><div class="card-body"><span class="driver-access-icon">'+icon("truck")+'</span><span class="driver-access-label">ACESSO INDEPENDENTE · MOBILE</span><h2>Painel do entregador</h2><p>Link exclusivo de entrada. Cada entregador entra com a própria conta e visualiza somente as suas ordens.</p><div class="driver-access-actions"><a class="btn btn-primary" href="/login?perfil=entregador" target="_blank" rel="noopener">'+icon("lock")+'Abrir acesso do entregador</a>'+btn("Copiar link","copy-driver-login","","","link")+'</div><small>Para testar sem substituir sua sessão ADM, utilize outro aparelho ou janela anônima.</small></div></article></section>'+
  '<section class="card driver-preview-section"><div class="card-head"><h2>Preview do aplicativo do entregador</h2><span class="card-meta">Mesmo painel do celular · somente visualização</span></div><div class="card-body driver-preview-body"><div class="driver-preview-controls"><h3>Veja o aplicativo por dentro do CRM</h3><p>Use o menu do aplicativo na prévia. Nenhuma alteração ou notificação é disparada neste modo.</p><label class="form-group"><span class="field-label">Visualizar entregador</span><select class="select" data-change="driver-preview-select">'+(previewOptions||'<option value="">Sem entregador cadastrado</option>')+'</select></label><p>O acesso independente utiliza exatamente o mesmo componente desta prévia.</p></div><div class="driver-preview-phone"><iframe class="driver-preview-frame" title="Prévia mobile do painel do entregador" src="/?preview=entregador'+(previewDriver?'&amp;driver='+encodeURIComponent(previewDriver.id):'')+'"></iframe></div></div></section>'+ 
  renderPeriodControls(range)+
  '<div class="finance-grid finance-grid-four driver-admin-kpis"><div class="card finance-card"><span>Entregadores cadastrados</span><strong>'+(mineiroDriverRegistryReady?mineiroDriverRegistry.length:"—")+'</strong></div><div class="card finance-card"><span>Em andamento · atribuídas</span><strong>'+assigned.length+' / '+pending.length+'</strong></div><div class="card finance-card"><span>Concluídas no período</span><strong>'+completed.length+'</strong></div><div class="card finance-card"><span>Repasse pendente</span><strong>'+money(deliveryFeeTotal(unpaid))+'</strong><small>Pago: '+money(deliveryFeeTotal(settled))+'</small></div></div>'+
  '<section class="card"><div class="card-head"><h2>Entregadores cadastrados</h2><span class="card-meta">'+(mineiroDriverRegistryReady?'Cadastro sincronizado':'Consultando cadastro…')+'</span><span class="head-spacer"></span>'+btn("Gerenciar acessos e acertos","manage-drivers","","","settings")+'</div><div class="card-body"><div class="driver-default-info">'+icon("truck")+'<span>Envio automático: <b>'+safe(defaultDriver?.name||(mineiroDriverRegistry.length===1?mineiroDriverRegistry[0].name:"Defina um entregador padrão"))+'</b></span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Entregador</th><th>Em andamento</th><th>Concluídas</th><th class="align-right">Taxas</th><th class="align-right">Gastos</th><th class="align-right">A pagar</th></tr></thead><tbody>'+(roster||'<tr><td colspan="6">'+empty("users",mineiroDriverRegistryReady?"Nenhum entregador cadastrado":"Cadastro ainda não carregado","Use Gerenciar acessos e acertos para cadastrar ou atualizar.")+'</td></tr>')+'</tbody></table></div></div></section>'+
  '<section class="card"><div class="card-head"><h2>Ordens de serviço</h2><span class="card-meta">Em andamento e concluídas no período</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Ordem</th><th>Cliente / endereço</th><th>Entregador</th><th>Status</th><th>Recebimento</th><th>Acerto</th><th class="align-right">Taxa</th><th>Ações</th></tr></thead><tbody>'+(rows||'<tr><td colspan="8">'+empty("truck","Nenhuma ordem de serviço","Os pedidos Delivery serão exibidos aqui.")+'</td></tr>')+'</tbody></table></div></section></div>';
}

function renderDelivery() {
  const range = financeRange();
  const statuses = ["Novo pedido", "Em preparo", "Aguardando entregador", "Saiu para entrega"];
  const labelFor = status => ["Aguardando retirada", "Em atendimento"].includes(status) ? "Novo pedido" : status;
  const drivers = [...new Set(state.orders.filter(order => order.type === "Delivery").map(order => String(order.driverName || "").trim()).filter(Boolean))].sort();
  const driverFilter = ui.filters.deliveryDriver || "Todos";
  const allActive = activeOrders().filter(order => order.type === "Delivery");
  const orders = allActive.filter(order => driverFilter === "Todos" || (driverFilter === "__unassigned" ? !order.driverName : order.driverName === driverFilter));
  const periodDeliveries = state.orders.filter(order => order.type === "Delivery" && (inFinanceRange(order.createdAt, range) || (order.status === "Concluído" && inFinanceRange(order.completedAt || order.createdAt, range)))).sort((a, b) => new Date(b.completedAt || b.createdAt) - new Date(a.completedAt || a.createdAt));
  const registeredDeliveries = registeredDeliveriesInRange(range);
  const options = ['<option ' + (driverFilter === "Todos" ? "selected" : "") + '>Todos</option>', '<option value="__unassigned" ' + (driverFilter === "__unassigned" ? "selected" : "") + '>Sem entregador</option>'].concat(drivers.map(name => '<option ' + (driverFilter === name ? "selected" : "") + '>' + safe(name) + '</option>')).join("");
  const columns = statuses.map(status => {
    const matching = orders.filter(order => labelFor(order.status) === status);
    const cards = matching.map(order => {
      const address = order.deliveryAddress || getCustomer(order.customerId)?.address || "";
      const driver = order.driverName ? '<span class="badge green">Entregador: ' + safe(order.driverName) + '</span>' : '<span class="badge yellow">Sem entregador</span>';
      const map = order.googleMapsUrl || address ? '<button type="button" class="btn btn-small" data-action="view-delivery-map" data-order-id="' + safe(order.id) + '">Ver mapa</button>' : "";
      const history = (order.handoffHistory || []).length ? '<small class="delivery-handoff-note">Transferências: ' + safe(order.handoffHistory.map(item => item.from + ' → ' + item.to).join(" · ")) + '</small>' : "";
      const next = order.status === "Saiu para entrega" ? "Concluir entrega" : order.status === "Aguardando entregador" ? "Saiu para entrega" : order.status === "Em preparo" ? "Aguardando entregador" : "Iniciar preparo";
      const progress = order.status === "Saiu para entrega" ? 100 : order.status === "Aguardando entregador" ? 75 : order.status === "Em preparo" ? 50 : 25;
      return '<article class="delivery-card"><div class="delivery-card-top"><strong>Pedido ' + safe(order.displayNumber || order.id) + '</strong>' + badge(order.status) + '<small>' + dateTime(order.createdAt) + '</small></div><p>' + safe(customerName(order.customerId)) + ' · ' + order.items.reduce((n, item) => n + num(item.qty), 0) + ' itens · Pedido ' + money(orderTotal(order)) + '</p><div class="delivery-card-fee">Taxa de entrega: ' + money(order.deliveryFee) + ' · controle separado</div>' + (address ? '<div class="delivery-card-address">' + safe(address) + '</div>' : "") + '<div class="delivery-card-assignment">' + driver + '</div>' + history + '<div class="order-progress"><span>' + (order.status === "Saiu para entrega" ? "Em rota" : order.status === "Aguardando entregador" ? "Aguardando entregador" : order.status === "Em preparo" ? "Em preparo" : "Pedido recebido") + '</span><span class="progress-line"><i style="width:' + progress + '%"></i></span></div><div class="delivery-card-actions">' + map + '<button type="button" class="btn btn-small" data-action="assign-delivery" data-order-id="' + safe(order.id) + '">' + (order.driverName ? "Transferir entregador" : "Atribuir entregador") + '</button><button type="button" class="btn btn-small btn-primary" data-action="advance-delivery" data-order-id="' + safe(order.id) + '">' + next + '</button></div></article>';
    }).join("");
    return '<section class="delivery-column"><h3><span class="legend-dot ' + (status === "Saiu para entrega" ? "ready" : status === "Em preparo" ? "busy" : "") + '"></span>' + status + '<span>' + matching.length + '</span></h3>' + (cards || empty("truck", "Sem pedidos nesta etapa", "Novos pedidos aparecerão aqui.")) + '</section>';
  }).join("");
  const historyRows = periodDeliveries.length ? periodDeliveries.map(order => '<tr data-action="view-order" data-order-id="' + safe(order.id) + '" style="cursor:pointer"><td>' + dateTime(order.completedAt || order.createdAt) + '</td><td class="primary-cell">' + safe(order.displayNumber || order.id) + '</td><td>' + safe(customerName(order.customerId)) + '</td><td>' + safe(order.driverName || "—") + '</td><td>' + badge(order.status) + '</td><td class="align-right">' + money(orderTotal(order)) + '</td><td class="align-right text-gold">' + money(order.deliveryFee) + '</td></tr>').join("") : '<tr><td colspan="7">' + empty("truck", "Nenhuma entrega no período", "Cadastre um novo pedido delivery para iniciar o histórico.") + '</td></tr>';
  return pageHead("Pedidos Delivery", "Gerencie pedidos, endereços, responsáveis e entregas.", '<button type="button" class="btn" data-view="drivers">'+icon("users")+'Central de entregadores</button>' + btn("Novo pedido", "new-delivery", "btn-primary", "", "plus"), "Principal / Operação")
    + '<div class="content-stack">' + renderPeriodControls(range)
    + '<div class="finance-grid finance-grid-four delivery-stats"><div class="card finance-card"><span>Pedidos delivery no período</span><strong>' + periodDeliveries.length + '</strong></div><div class="card finance-card"><span>Entregas concluídas</span><strong>' + periodDeliveries.filter(order => order.status === "Concluído").length + '</strong></div><div class="card finance-card"><span>Em andamento agora</span><strong>' + allActive.length + '</strong></div><div class="card finance-card"><span>Taxas de entrega · repasse</span><strong class="text-gold">' + money(deliveryFeeTotal(registeredDeliveries)) + '</strong></div></div>'
    + '<div class="delivery-fee-note">A taxa fica separada do faturamento da empresa. Endereço e link do mapa são informados manualmente no pedido.</div>'
    + '<section class="card delivery-driver-filter"><label class="form-group"><span class="field-label">Visualizar entregas</span><select class="select" data-change="delivery-driver-filter">' + options + '</select></label><span class="card-meta">Ao transferir, o pedido sai da lista do entregador anterior; o histórico concluído permanece.</span></section>'
    + '<section class="card"><div class="card-head"><h2>Histórico de entregas</h2><span class="card-meta">' + periodDeliveries.length + ' registros · ' + safe(financeRangeLabel(range)) + '</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Data</th><th>Pedido</th><th>Cliente</th><th>Entregador</th><th>Status</th><th class="align-right">Pedido</th><th class="align-right">Taxa de entrega</th></tr></thead><tbody>' + historyRows + '</tbody></table></div></section><div class="delivery-grid">' + columns + '</div></div>';
}
function renderCustomers() {
  const query = (ui.filters.customers || "").toLowerCase();
  const customers = state.customers.filter(customer => `${customer.name} ${customer.phone} ${customer.address}`.toLowerCase().includes(query));
  const actions = btn("Cadastrar cliente", "new-customer", "btn-primary", "", "plus");
  return `${pageHead("Clientes", "Cadastre clientes, consulte contatos e vincule pedidos.", actions, "Principal / Cadastros")}<section class="card"><div class="card-head"><h2>Cadastro de clientes</h2><span class="card-meta">${state.customers.length} cadastrados</span></div><div class="card-body"><div class="toolbar-row" style="margin-bottom:12px">${searchBox("Buscar por nome, telefone ou endereço", "customers", ui.filters.customers)}<button class="btn" type="button" data-action="refresh">${icon("refresh")}Atualizar</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Cliente</th><th>Telefone</th><th>Endereço</th><th>Pedidos</th><th>Último cadastro</th><th class="align-right">Ações</th></tr></thead><tbody>${customers.length ? customers.map(customer => {
    const count = state.orders.filter(order => order.customerId === customer.id).length;
    return `<tr><td><span class="primary-cell">${safe(customer.name)}</span>${customer.notes ? `<div class="secondary-cell">${safe(customer.notes)}</div>` : ""}</td><td>${safe(customer.phone || "—")}</td><td>${safe(customer.address || "—")}</td><td>${count}</td><td>${dateFmt.format(new Date(customer.createdAt))}</td><td class="align-right"><button class="icon-button" type="button" data-action="customer-history" data-customer-id="${safe(customer.id)}" title="Histórico do cliente">${icon("history")}</button><button class="icon-button" type="button" data-action="edit-customer" data-customer-id="${safe(customer.id)}" title="Editar">${icon("edit")}</button><button class="icon-button" type="button" data-action="delete-customer" data-customer-id="${safe(customer.id)}" title="Excluir">${icon("trash")}</button></td></tr>`;
  }).join("") : `<tr><td colspan="6">${empty("users", "Nenhum cliente encontrado", "Cadastre um novo cliente ou ajuste sua busca.")}</td></tr>`}</tbody></table></div></div></section>`;
}

function renderProducts() {
  const query = (ui.filters.products || "").toLowerCase();
  const products = state.products.filter(product => `${product.name} ${product.category} ${product.description || ""}`.toLowerCase().includes(query));
  return `${pageHead("Produtos", "Cadastre o cardápio, preços e disponibilidade dos itens.", btn("Novo produto", "new-product", "btn-primary", "", "plus"), "Produtos / Cardápio")}<section class="card"><div class="card-head"><h2>Cardápio</h2><span class="card-meta">${state.products.length} produtos</span></div><div class="card-body"><div class="toolbar-row" style="margin-bottom:12px">${searchBox("Buscar produto ou categoria", "products", ui.filters.products)}<button class="btn" type="button" data-view="inventory">${icon("box")}Ver estoque</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Produto</th><th>Categoria</th><th>Preço</th><th>Estoque</th><th>Status</th><th class="align-right">Ações</th></tr></thead><tbody>${products.length ? products.map(product => `<tr><td><span class="primary-cell">${safe(product.name)}</span><div class="secondary-cell">${safe(product.description || "")}</div></td><td>${safe(product.category)}</td><td>${money(product.price)}</td><td>${product.stock == null ? "Sem controle" : `${num(product.stock)} un.`}</td><td><span class="badge ${product.active ? "green" : "red"}">${product.active ? "Disponível" : "Inativo"}</span></td><td class="align-right"><button class="icon-button" type="button" data-action="edit-product" data-product-id="${safe(product.id)}" title="Editar">${icon("edit")}</button><button class="icon-button" type="button" data-action="toggle-product" data-product-id="${safe(product.id)}" title="${product.active ? "Desativar" : "Ativar"}">${icon(product.active ? "close" : "check")}</button></td></tr>`).join("") : `<tr><td colspan="6">${empty("box", "Nenhum produto encontrado", "Cadastre um produto ou ajuste a busca.")}</td></tr>`}</tbody></table></div></div></section>`;
}

function renderInventory() {
  const tracked = state.products.filter(product => product.stock != null);
  const low = tracked.filter(product => num(product.stock) <= 5).length;
  return `${pageHead("Estoque", "Acompanhe os itens com controle de quantidade e registre entradas ou saídas.", btn("Registrar entrada", "stock-entry", "btn-primary", "", "plus"), "Produtos / Estoque")}<div class="content-stack"><div class="stats-grid"><div class="card stat-card"><span class="stat-symbol">${icon("box")}</span><div class="stat-info"><span class="stat-label">Produtos no cardápio</span><strong class="stat-value">${state.products.length}</strong><span class="stat-foot">Itens cadastrados</span></div></div><div class="card stat-card"><span class="stat-symbol gold">${icon("history")}</span><div class="stat-info"><span class="stat-label">Com estoque controlado</span><strong class="stat-value">${tracked.length}</strong><span class="stat-foot">Quantidades informadas</span></div></div><div class="card stat-card"><span class="stat-symbol green">${icon("check")}</span><div class="stat-info"><span class="stat-label">Estoque baixo</span><strong class="stat-value">${low}</strong><span class="stat-foot">Somente produtos controlados</span></div></div><div class="card stat-card"><span class="stat-symbol violet">${icon("chart")}</span><div class="stat-info"><span class="stat-label">Movimentações</span><strong class="stat-value">${state.stockMovements.length}</strong><span class="stat-foot">Entradas e saídas registradas</span></div></div></div><section class="card"><div class="card-head"><h2>Posição de estoque</h2><span class="card-meta">${tracked.length} controlados · ${state.products.length - tracked.length} sem controle</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Produto</th><th>Categoria</th><th>Quantidade</th><th>Nível</th><th class="align-right">Ação</th></tr></thead><tbody>${state.products.length ? state.products.map(product => { const hasStock = product.stock != null; const status = !hasStock ? "Sem controle" : num(product.stock) <= 5 ? "Repor" : num(product.stock) < 12 ? "Atenção" : "Normal"; return `<tr><td class="primary-cell">${safe(product.name)}</td><td>${safe(product.category)}</td><td>${hasStock ? `${num(product.stock)} un.` : "Não informado"}</td><td><span class="badge ${!hasStock ? "blue" : num(product.stock) <= 5 ? "red" : num(product.stock) < 12 ? "yellow" : "green"}">${status}</span></td><td class="align-right"><button class="btn btn-small" type="button" data-action="stock-move" data-product-id="${safe(product.id)}">Movimentar</button></td></tr>`; }).join("") : `<tr><td colspan="5">${empty("box", "Cadastre produtos primeiro", "Os produtos do cardápio serão listados aqui.")}</td></tr>`}</tbody></table></div></section><section class="card"><div class="card-head"><h2>Movimentações recentes</h2><span class="card-meta">${state.stockMovements.length} registros</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Data</th><th>Produto</th><th>Tipo</th><th>Quantidade</th><th>Observação</th></tr></thead><tbody>${state.stockMovements.length ? state.stockMovements.slice().reverse().slice(0, 12).map(move => `<tr><td>${dateTime(move.createdAt)}</td><td>${safe(getProduct(move.productId)?.name || "Produto removido")}</td><td>${badge(move.kind)}</td><td>${move.kind === "Saída" ? "−" : "+"}${num(move.quantity)} un.</td><td>${safe(move.note || "—")}</td></tr>`).join("") : `<tr><td colspan="5">${empty("history", "Sem movimentações", "Registre uma entrada ou saída para iniciar o controle.")}</td></tr>`}</tbody></table></div></section></div>`;
}

function renderFinanceTabs(active = "Resumo") {
  return `<div class="tabs-row"><button type="button" class="filter-tab ${active === "Resumo" ? "active" : ""}" data-finance-tab="Resumo">Resumo financeiro</button><button type="button" class="filter-tab ${active === "Fiados" ? "active" : ""}" data-finance-tab="Fiados">Fiados</button></div>`;
}
function renderFinance() {
  if (ui.financeTab === "Fiados") return renderReceivables();
  const range = financeRange();
  const orders = completedInRange(range);
  const financeMoves = state.financeMovements.filter(move => inFinanceRange(move.date || move.createdAt, range));
  const sales = orders.reduce((sum, order) => sum + orderTotal(order), 0);
  const received = receivedTotal(orders, range);
  const expenses = financeMoves.filter(move => move.kind === "Despesa").reduce((sum, move) => sum + num(move.amount), 0);
  const otherIncome = financeMoves.filter(move => move.kind === "Receita").reduce((sum, move) => sum + num(move.amount), 0);
  const creditCreated = validReceivables().filter(item => inFinanceRange(item.createdAt, range)).reduce((sum, item) => sum + num(item.amount), 0);
  const creditOpen = openReceivableTotal(range);
  const deliveryFees = deliveryFeeTotal(registeredDeliveriesInRange(range));
  const net = sales + otherIncome - expenses;
  const allMoves = [
    ...orders.map(order => ({ kind: "Venda", category: order.type, description: `Pedido ${order.id} · ${customerName(order.customerId)}`, amount: orderTotal(order), date: order.completedAt || order.createdAt, method: (order.payments || []).map(payment => payment.method).join(" + ") || "—" })),
    ...validReceivables().filter(item => num(item.balance) > .001 && inFinanceRange(item.createdAt, range)).map(item => ({ kind: "Fiado lançado", category: "Contas a receber", description: `Pedido ${item.orderId} · ${customerName(item.customerId)}`, amount: item.balance, date: item.createdAt, method: "Saldo a receber" })),
    ...financeMoves
  ].sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));
  return `${pageHead("Financeiro", "Vendas, recebimentos, despesas, fiados e repasses do delivery.", `${btn("Nova despesa", "new-expense", "", "", "close")}${btn("Nova receita", "new-income", "btn-primary", "", "plus")}`, "Financeiro / Visão geral")}<div class="content-stack">${renderFinanceTabs("Resumo")}${renderPeriodControls(range)}<div class="finance-grid finance-grid-six"><div class="card finance-card"><span>Faturamento da empresa</span><strong class="text-green">${money(sales)}</strong><small class="finance-card-note">Pedidos concluídos · sem taxa de entrega</small></div><div class="card finance-card"><span>Recebido</span><strong>${money(received)}</strong><small class="finance-card-note">Inclui recebimentos de fiados</small></div><div class="card finance-card"><span>Despesas</span><strong class="text-red">${money(expenses)}</strong></div><div class="card finance-card"><span>Resultado operacional</span><strong>${money(net)}</strong><small class="finance-card-note">Faturamento + receitas − despesas</small></div><div class="card finance-card"><span>Fiados lançados</span><strong class="text-gold">${money(creditCreated)}</strong></div><div class="card finance-card"><span>Saldo de fiados</span><strong class="text-gold">${money(creditOpen)}</strong></div><div class="card finance-card"><span>Taxas para repasse</span><strong class="text-gold">${money(deliveryFees)}</strong><small class="finance-card-note">Somente no Delivery · fora do faturamento</small></div></div><div class="home-columns"><section class="card"><div class="card-head"><h2>Movimento financeiro</h2><span class="card-meta">${safe(financeRangeLabel(range))}</span></div><div class="card-body"><div class="mini-chart">${renderChart(range, orders)}</div></div></section><section class="card"><div class="card-head"><h2>Resumo por forma de pagamento</h2><span class="card-meta">${safe(financeRangeLabel(range))}</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Forma</th><th>Pagamentos</th><th class="align-right">Total</th></tr></thead><tbody>${renderPaymentBreakdown(orders, range)}</tbody></table></div></section></div><section class="card"><div class="card-head"><h2>Lançamentos financeiros</h2><span class="card-meta">${allMoves.length} registros · ${safe(financeRangeLabel(range))}</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Descrição</th><th>Forma</th><th class="align-right">Valor</th></tr></thead><tbody>${allMoves.length ? allMoves.slice(0, 40).map(move => { const isCredit = String(move.kind).startsWith("Fiado"); const color = move.kind === "Despesa" ? "red" : isCredit ? "yellow" : move.kind === "Venda" || move.kind === "Receita" || move.kind === "Recebimento de fiado" ? "green" : "blue"; const amountColor = move.kind === "Despesa" ? "text-red" : isCredit ? "text-gold" : "text-green"; const prefix = move.kind === "Despesa" ? "−" : isCredit ? "" : "+"; return `<tr><td>${dateTime(move.date || move.createdAt)}</td><td><span class="badge ${color}">${safe(move.kind)}</span></td><td>${safe(move.category || "—")}</td><td>${safe(move.description || "—")}</td><td>${safe(move.method || "—")}</td><td class="align-right ${amountColor}">${prefix}${money(move.amount)}</td></tr>`; }).join("") : `<tr><td colspan="6">${empty("wallet", "Sem lançamentos", "Os registros aparecem aqui quando houver movimentações no período.")}</td></tr>`}</tbody></table></div></section></div>`;
}
function renderReceivables() {
  const items = validReceivables().filter(item => num(item.balance) > 0.001).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const openTotal = items.reduce((sum, item) => sum + num(item.balance), 0);
  return `${pageHead("Fiados", "Somente saldos em aberto vinculados a pedidos reais.", "", "Financeiro / Contas a receber")}<div class="content-stack">${renderFinanceTabs("Fiados")}<div class="finance-grid"><div class="card finance-card"><span>Saldo em aberto</span><strong class="text-gold">${money(openTotal)}</strong></div><div class="card finance-card"><span>Fiados em aberto</span><strong>${items.length}</strong></div></div><div class="customer-history-note">Os recebimentos e valores quitados aparecem no histórico do cliente. Esta tela mostra apenas fiados com saldo real em aberto.</div><section class="card"><div class="card-head"><h2>Contas em aberto</h2><span class="card-meta">${items.length} contas</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Cliente</th><th>Pedido</th><th>Data</th><th>Valor original</th><th>Já pago</th><th>Saldo</th><th>Status</th><th class="align-right">Ação</th></tr></thead><tbody>${items.length ? items.map(item => { const status = num(item.paidAmount) > 0 ? "Parcial" : "Em aberto"; return `<tr><td class="primary-cell">${safe(customerName(item.customerId))}</td><td>${safe(item.orderId)}</td><td>${dateTime(item.createdAt)}</td><td>${money(item.amount)}</td><td>${money(item.paidAmount)}</td><td class="primary-cell">${money(item.balance)}</td><td><span class="badge ${status === "Parcial" ? "blue" : "yellow"}">${status}</span></td><td class="align-right"><button class="btn btn-small btn-primary" type="button" data-action="receive-receivable" data-receivable-id="${safe(item.id)}">Receber</button></td></tr>`; }).join("") : `<tr><td colspan="8">${empty("wallet", "Nenhum fiado em aberto", "Contas aparecem quando um pedido real é salvo com pagamento em Fiado.")}</td></tr>`}</tbody></table></div></section></div>`;
}

function renderCustomerHistory(customer) {
  if (!customer) return modalShell("Histórico do cliente", `<p>Este cadastro não foi encontrado.</p>`, btn("Fechar", "close-modal"));
  const orders = state.orders.filter(order => String(order.customerId) === String(customer.id)).slice().sort((a, b) => new Date(b.completedAt || b.createdAt) - new Date(a.completedAt || a.createdAt));
  const receipts = (state.financeMovements || []).filter(move => move.kind === "Recebimento de fiado" && String(move.customerId || "") === String(customer.id)).slice().sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));
  const orderRows = orders.map(order => `<tr><td>${dateTime(order.completedAt || order.createdAt)}</td><td>${safe(order.displayNumber || order.id)}</td><td>${badge(order.status)}</td><td class="align-right">${money(orderTotal(order))}</td></tr>`).join("");
  const receiptRows = receipts.map(move => `<tr><td>${dateTime(move.date || move.createdAt)}</td><td>${safe(move.description || "Recebimento de fiado")}</td><td>${safe(move.method || "—")}</td><td class="align-right text-green">${money(move.amount)}</td></tr>`).join("");
  return modalShell("Histórico · " + customer.name, `<div class="customer-history-summary"><strong>${safe(customer.name)}</strong><span>${orders.length} pedidos · ${receipts.length} recebimentos de fiado</span></div><section class="customer-history-section"><h3>Pedidos</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Data</th><th>Pedido</th><th>Status</th><th class="align-right">Total</th></tr></thead><tbody>${orderRows || `<tr><td colspan="4">${empty("order", "Nenhum pedido no histórico", "Pedidos vinculados a este cliente aparecerão aqui.")}</td></tr>`}</tbody></table></div></section><section class="customer-history-section"><h3>Fiados recebidos</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Data</th><th>Registro</th><th>Forma</th><th class="align-right">Valor</th></tr></thead><tbody>${receiptRows || `<tr><td colspan="4">${empty("history", "Nenhum recebimento de fiado", "Pagamentos parciais ou quitados aparecerão neste histórico do cliente.")}</td></tr>`}</tbody></table></div></section>`, btn("Fechar", "close-modal"), true);
}

function renderChart(range, orders) {
  const days = Array.from({ length: range.days }, (_, index) => {
    const date = new Date(range.start); date.setDate(date.getDate() + index);
    const total = orders.filter(order => {
      const created = new Date(order.completedAt || order.createdAt);
      return created.getFullYear() === date.getFullYear() && created.getMonth() === date.getMonth() && created.getDate() === date.getDate();
    }).reduce((sum, order) => sum + orderTotal(order), 0);
    const label = range.days === 1 ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(date) : new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(date).replace(".", "");
    return { label, total };
  });
  const max = Math.max(1, ...days.map(day => day.total));
  return days.map(day => `<div class="chart-col"><strong>${money(day.total)}</strong><span class="chart-bar" style="height:${Math.max(4, (day.total / max) * 76)}%"></span><span>${safe(day.label)}</span></div>`).join("");
}
function renderPaymentBreakdown(orders, range = null) {
  const totals = {};
  for (const order of orders) {
    for (const payment of order.payments || []) {
      totals[payment.method] ||= { count: 0, amount: 0 };
      totals[payment.method].count += 1; totals[payment.method].amount += num(payment.amount);
    }
  }
  const fiadoReceipts = (state.financeMovements || []).filter(move => move.kind === "Recebimento de fiado" && (!range || inFinanceRange(move.date || move.createdAt, range)));
  if (fiadoReceipts.length) totals["Recebimento de fiado"] = { count: fiadoReceipts.length, amount: fiadoReceipts.reduce((sum, move) => sum + num(move.amount), 0) };
  if (!Object.keys(totals).length) return `<tr><td colspan="3">${empty("money", "Sem pagamentos no período", "O resumo será atualizado após receber pagamentos.")}</td></tr>`;
  return Object.entries(totals).map(([method, data]) => `<tr><td class="primary-cell">${safe(method)}</td><td>${data.count}</td><td class="align-right">${money(data.amount)}</td></tr>`).join("");
}
function renderCashHistory() {
  const movements = state.cash.movements.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const cashSales = movements.filter(move => move.type === "venda" && move.method === "Dinheiro").reduce((sum, move) => sum + num(move.amount), 0);
  const moves = movements.filter(move => ["suprimento", "sangria"].includes(move.type));
  const actions = `${btn("Suprimento / Sangria", "cash-move", "", "", "wallet")}${btn("Fechar Caixa", "open-cash", "btn-primary", state.cash.isOpen ? "" : "disabled", "lock")}`;
  return `${pageHead("Histórico do Caixa", "Consulte entradas, saídas e o status do caixa atual.", actions, "Financeiro / Caixa")}<div class="content-stack"><div class="finance-grid"><div class="card finance-card"><span>Status</span><strong>${state.cash.isOpen ? "Aberto" : "Fechado"}</strong></div><div class="card finance-card"><span>Fundo de abertura</span><strong>${money(state.cash.openingAmount)}</strong></div><div class="card finance-card"><span>Vendas em dinheiro</span><strong>${money(cashSales)}</strong></div></div><section class="card"><div class="card-head"><h2>Movimentações do caixa</h2><span class="card-meta">${movements.length} registros</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Data e hora</th><th>Movimentação</th><th>Forma</th><th>Descrição</th><th class="align-right">Valor</th></tr></thead><tbody>${movements.length ? movements.map(move => `<tr><td>${dateTime(move.createdAt)}</td><td><span class="badge ${move.type === "sangria" ? "red" : move.type === "venda" ? "green" : "blue"}">${move.type === "abertura" ? "Abertura" : move.type === "venda" ? "Venda" : move.type === "suprimento" ? "Suprimento" : move.type === "sangria" ? "Sangria" : "Fechamento"}</span></td><td>${safe(move.method || "—")}</td><td>${safe(move.description || "—")}</td><td class="align-right">${move.type === "sangria" ? "−" : "+"}${money(move.amount)}</td></tr>`).join("") : `<tr><td colspan="5">${empty("history", "Nenhuma movimentação", "Abra o caixa para começar a registrar movimentações.")}</td></tr>`}</tbody></table></div></section><section class="card"><div class="card-head"><h2>Movimentações manuais</h2><span class="card-meta">${moves.length} suprimentos e sangrias</span></div><div class="card-body">${moves.length ? moves.slice(-4).reverse().map(move => `<div class="summary-line"><span>${safe(move.description)} · ${dateTime(move.createdAt)}</span><strong>${move.type === "sangria" ? "−" : "+"}${money(move.amount)}</strong></div>`).join("") : `<span class="muted">Nenhum suprimento ou sangria registrado.</span>`}</div></section></div>`;
}

function renderOrders() {
  const query = (ui.filters.orders || "").toLowerCase();
  const orders = state.orders.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).filter(order => `${order.id} ${order.type} ${customerName(order.customerId)} ${order.status}`.toLowerCase().includes(query));
  return `${pageHead("Histórico de Pedidos", "Pesquise pedidos e acompanhe os registros da operação.", btn("Novo pedido", "new-order", "btn-primary", "", "plus"), "Principal / Relatórios")}<section class="card"><div class="card-head"><h2>Pedidos registrados</h2><span class="card-meta">${state.orders.length} pedidos</span></div><div class="card-body"><div class="toolbar-row" style="margin-bottom:12px">${searchBox("Buscar número, cliente ou status", "orders", ui.filters.orders)}<select class="select" data-change="order-status-filter"><option value="Todos">Todos os status</option><option>Em preparo</option><option>Saiu para entrega</option><option>Aguardando retirada</option><option>Concluído</option><option>Cancelado</option></select></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Pedido</th><th>Data</th><th>Tipo</th><th>Cliente</th><th>Status</th><th>Itens</th><th class="align-right">Total</th></tr></thead><tbody>${orders.length ? orders.map(order => `<tr data-action="view-order" data-order-id="${safe(order.id)}" style="cursor:pointer"><td class="primary-cell">${safe(order.displayNumber || order.id)}</td><td>${dateTime(order.createdAt)}</td><td>${safe(order.type)}</td><td>${safe(customerName(order.customerId))}</td><td>${badge(order.status)}</td><td>${order.items.reduce((n, item) => n + num(item.qty), 0)}</td><td class="align-right">${money(orderTotal(order))}</td></tr>`).join("") : `<tr><td colspan="7">${empty("order", "Nenhum pedido encontrado", "Ajuste a busca para consultar outros pedidos.")}</td></tr>`}</tbody></table></div></div></section>`;
}

function renderBestsellers() {
  const totals = {};
  state.orders.forEach(order => order.items.forEach(item => {
    totals[item.productId] ||= { name: item.name, qty: 0, amount: 0 };
    totals[item.productId].qty += num(item.qty); totals[item.productId].amount += num(item.qty) * num(item.price);
  }));
  const list = Object.values(totals).sort((a, b) => b.qty - a.qty);
  const max = Math.max(1, ...list.map(item => item.qty));
  return `${pageHead("Mais Vendidos", "Produtos com maior volume de vendas nos pedidos registrados.", "", "Principal / Relatórios")}<section class="card"><div class="card-head"><h2>Ranking de produtos</h2><span class="card-meta">${list.length} produtos vendidos</span></div>${list.length ? list.map((item, index) => `<div class="ranking-row"><span class="ranking-place">${index + 1}</span><span class="primary-cell">${safe(item.name)}</span><span class="ranking-bar"><i style="width:${Math.max(4, item.qty / max * 100)}%"></i></span><span class="align-right"><strong>${item.qty}</strong> un.</span></div>`).join("") : `<div class="card-body">${empty("star", "Sem vendas registradas", "O ranking será preenchido conforme os pedidos forem concluídos.")}</div>`}</section>`;
}

function renderRanking() {
  const range = financeRange();
  const totals = {};
  completedInRange(range).forEach(order => {
    const name = order.operator || "Operador não identificado";
    totals[name] ||= { name, count: 0, sales: 0 };
    totals[name].count += 1;
    totals[name].sales += orderTotal(order);
  });
  const attendants = Object.values(totals).sort((a, b) => b.sales - a.sales);
  const max = Math.max(1, ...attendants.map(person => person.count));
  return `${pageHead("Ranking de Atendimentos", "Acompanhe os pedidos concluídos por operador no período selecionado.", "", "Principal / Relatórios")}${renderPeriodControls(range)}<section class="card"><div class="card-head"><h2>Atendimentos por operador</h2><span class="card-meta">${safe(financeRangeLabel(range))}</span></div>${attendants.length ? attendants.map((person, index) => `<div class="ranking-row"><span class="ranking-place">${index + 1}</span><span class="primary-cell">${safe(person.name)}</span><span class="ranking-bar"><i style="width:${Math.max(4, person.count / max * 100)}%"></i></span><span class="align-right"><strong>${person.count}</strong> pedidos · ${money(person.sales)}</span></div>`).join("") : `<div class="card-body">${empty("users", "Sem pedidos concluídos", "O ranking será preenchido pelos atendimentos registrados no período.")}</div>`}</section>`;
}

function renderMenu() {
  const groups = [...new Set(state.products.filter(product => product.active).map(product => product.category))];
  return `${pageHead("Cardápio Online", "Prévia do catálogo e disponibilidade dos produtos.", btn("Gerenciar produtos", "", "", "data-view=\"products\"", "settings"), "Principal / Canais de venda")}<div class="menu-preview"><section class="card menu-preview-aside"><img class="restaurant-logo" src="${safe(businessBrandImage("logoPng") || "/assets/mineiro-logo.png?v=original-hd-20261202")}" alt="Mineiro Lanches" style="margin-bottom:12px"><h3>${safe(state.business.name)}</h3><p>${safe(state.business.address || "Configure o endereço do estabelecimento")}</p><span class="badge blue">Prévia do cardápio</span><p style="margin-top:12px">A prévia reflete os produtos ativos cadastrados. Os pedidos recebidos são lançados manualmente no PDV.</p></section><section class="card"><div class="card-head"><h2>Prévia do menu</h2><span class="card-meta">${groups.length} categorias · ${state.products.filter(product => product.active).length} produtos</span></div>${groups.map(group => `<div class="card-body" style="padding-bottom:0"><div class="section-head"><h2>${safe(group)}</h2></div><div class="menu-product-list" style="padding:0 0 14px">${state.products.filter(product => product.active && product.category === group).map(product => `<div class="menu-product"><strong>${safe(product.name)}</strong><span>${money(product.price)}</span></div>`).join("")}</div></div>`).join("")}</section></div>`;
}

function renderSettings() {
  const settings = ["Estabelecimento", "Caixa e pagamentos", "Impressoras", "Usuários e permissões"];
  let content = "";
  if (ui.settingsTab === "Estabelecimento") content = `<h2>Dados do estabelecimento</h2><p>Informações básicas exibidas nos pedidos e relatórios.</p><form class="modal-form" data-form="business"><div class="form-group"><label class="field-label">Nome do restaurante</label><input class="field" name="name" required value="${safe(state.business.name)}"></div><div class="form-row"><div class="form-group"><label class="field-label">Telefone</label><input class="field" name="phone" value="${safe(state.business.phone || "")}" placeholder="(00) 00000-0000"></div><div class="form-group"><label class="field-label">CNPJ</label><input class="field" name="cnpj" value="${safe(state.business.cnpj || "")}" placeholder="00.000.000/0000-00"></div></div><div class="form-group"><label class="field-label">Endereço</label><input class="field" name="address" value="${safe(state.business.address || "")}" placeholder="Rua, número, cidade"></div><div class="form-group"><label class="field-label">Taxa padrão do delivery</label><input class="field" name="deliveryFee" type="number" min="0" step="0.01" value="${num(state.business.deliveryFee ?? 6).toFixed(2)}"><small class="form-help">Valor registrado no Delivery para repasse ao entregador. Não soma no pedido nem no faturamento da empresa.</small></div><div class="modal-foot" style="margin:0 -16px -16px"><span class="spacer"></span><button class="btn btn-primary" type="submit">Salvar alterações</button></div></form><section class="mineiro-brand-settings"><h2>Identidade visual</h2><p>Escolha imagens PNG, JPG ou WebP. O CRM converte e salva em PNG.</p><div class="mineiro-brand-grid"><div><img src="${safe(businessBrandImage("logoPng") || "/assets/mineiro-logo.png?v=original-hd-20261202")}" alt="Logo atual"><label class="field-label" for="mineiro-logo-file">Trocar logo</label><input id="mineiro-logo-file" class="field" type="file" accept="image/png,image/jpeg,image/webp" data-change="mineiro-brand-logo"></div><div>${businessBrandImage("attendantPng") ? '<img src="' + safe(businessBrandImage("attendantPng")) + '" alt="Atendente atual">' : '<span class="mineiro-image-placeholder">Imagem da atendente</span>'}<label class="field-label" for="mineiro-attendant-file">Trocar atendente</label><input id="mineiro-attendant-file" class="field" type="file" accept="image/png,image/jpeg,image/webp" data-change="mineiro-brand-attendant"></div></div></section><section class="settings-backup"><div><strong>Backup completo</strong><span>Pedidos, clientes, financeiro e dados históricos de fiado em um arquivo JSON.</span></div><button class="btn" type="button" data-action="backup-export">${icon("download")}Baixar backup</button></section>`;
  else if (ui.settingsTab === "Caixa e pagamentos") content = `<h2>Formas de pagamento</h2><p>Formas disponíveis no fechamento do pedido.</p><div class="settings-list">${["Dinheiro", "Pix", "Cartão de débito", "Cartão de crédito", "Vale-refeição", "Fiado"].map(method => `<div class="summary-line"><span>${safe(method)}</span><span class="badge green">Ativo</span></div>`).join("")}</div><div class="modal-note" style="margin-top:12px">Fiado fica disponível no pagamento do pedido e gera uma conta a receber no Financeiro. Maquininhas são operadas separadamente; os recebimentos são registrados manualmente no caixa.</div>`;
  else if (ui.settingsTab === "Impressoras") content = `<h2>Impressoras e produção</h2><p>Configure impressão de pedidos e organização da cozinha.</p><div class="integration-card"><span class="integration-icon">${icon("printer")}</span><strong>Impressora de produção</strong><p>Use o botão Imprimir no pedido para abrir a impressão disponível neste aparelho.</p></div>`;
  else content = `<h2>Usuários e permissões</h2><p>Operador ativo: <strong>${safe(state.operator)}</strong></p><div class="integration-card"><span class="integration-icon">${icon("users")}</span><strong>Administrador</strong><p>Acesso de demonstração a todas as rotinas da aplicação.</p><span class="badge blue">Perfil administrativo</span><button class="btn btn-small btn-block" type="button" data-action="user-menu">Trocar operador</button></div>`;
  return `${pageHead("Configurações", "Preferências e dados da operação.", "", "Configurações")}<div class="settings-layout"><nav class="card settings-nav">${settings.map(item => `<button type="button" class="${ui.settingsTab === item ? "active" : ""}" data-settings-tab="${safe(item)}">${safe(item)}</button>`).join("")}</nav><section class="card settings-content">${content}</section></div>`;
}

const FUNNEL_STAGES = ["Novo contato", "Qualificado", "Pedido confirmado", "Perdido"];
function renderAdsFunnel() {
  const range = financeRange();
  const leads = (state.adsLeads || []).filter(item => inFinanceRange(item.convertedAt || item.createdAt, range));
  const expenses = (state.adsExpenses || []).filter(item => inFinanceRange(item.spentAt || item.createdAt, range));
  const adsSpend = expenses.reduce((sum, item) => sum + num(item.amount), 0);
  const converted = leads.filter(item => item.stage === "Pedido confirmado");
  const adsOrders = converted.reduce((sum, item) => sum + num(item.adsOrders ?? 1), 0);
  const revenue = converted.reduce((sum, item) => sum + num(item.revenue || 0), 0);
  const profit = revenue - adsSpend;
  const leadRows = leads.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(lead =>
    '<tr><td class="primary-cell">' + safe(lead.contact) + '</td><td>' + safe(lead.origin || "Incerto") + '</td><td>' + safe(lead.platform || "—") + '</td><td>' + safe(lead.campaign || "—") + '</td><td><select class="select" data-change="ads-lead-stage" data-lead-id="' + safe(lead.id) + '">' + FUNNEL_STAGES.map(stage => '<option ' + (lead.stage === stage ? "selected" : "") + '>' + safe(stage) + '</option>').join("") + '</select></td><td><input class="field ads-number-field" data-change="ads-lead-orders" data-lead-id="' + safe(lead.id) + '" type="number" min="0" step="1" value="' + num(lead.adsOrders ?? (lead.stage === "Pedido confirmado" ? 1 : 0)) + '"></td><td><input class="field ads-number-field" data-change="ads-lead-revenue" data-lead-id="' + safe(lead.id) + '" type="number" min="0" step="0.01" value="' + num(lead.revenue || 0) + '"></td><td>' + dateTime(lead.createdAt) + '</td></tr>'
  ).join("");
  const expenseRows = expenses.map(item => '<tr><td>' + dateTime(item.spentAt || item.createdAt) + '</td><td>' + safe(item.platform || "—") + '</td><td>' + safe(item.campaign || "—") + '</td><td class="align-right">' + money(item.amount) + '</td></tr>').join("");
  const metrics = [
    ["Conversas registradas", leads.length, ""],
    ["Pedidos Ads", adsOrders, "text-green"],
    ["Faturamento informado", money(revenue), "text-green"],
    ["Gasto no período", money(adsSpend), "text-red"],
    ["Resultado Ads", money(profit), profit >= 0 ? "text-green" : "text-red"]
  ].map(item => '<div class="card finance-card"><span>' + item[0] + '</span><strong class="' + item[2] + '">' + item[1] + '</strong></div>').join("");
  return pageHead("Ads e Funil", "Registre manualmente a origem das conversas e acompanhe pedidos e gastos.", "", "IA / Gestão")
    + '<div class="content-stack"><div class="modal-note">Operação manual: o Muse observa a conversa no WhatsApp e cadastra os dados nesta tela. O CRM não lê conversas nem envia mensagens por integração.</div>'
    + renderPeriodControls(range)
    + '<div class="finance-grid finance-grid-four ads-summary">' + metrics + '</div>'
    + '<section class="card"><div class="card-head"><div><h2>Registrar conversa</h2><span class="card-meta">O Muse ou a equipe informa a origem e o estágio do contato.</span></div></div><div class="card-body"><form class="ads-manual-form" data-form="ads-manual-lead"><label class="form-group"><span class="field-label">Cliente ou contato</span><input class="field" name="contact" required placeholder="Nome ou telefone"></label><label class="form-group"><span class="field-label">Origem</span><select class="select" name="origin"><option>Ads</option><option>Orgânico</option><option>Incerto</option></select></label><label class="form-group"><span class="field-label">Plataforma</span><input class="field" name="platform" placeholder="Instagram, Facebook..."></label><label class="form-group"><span class="field-label">Campanha</span><input class="field" name="campaign" placeholder="Se identificada"></label><button class="btn btn-primary" type="submit">Registrar contato</button></form></div></section>'
    + '<section class="card"><div class="card-head"><div><h2>Funil manual</h2><span class="card-meta">Atualize estágio, pedidos confirmados e valor conferido.</span></div><span class="badge blue">' + leads.length + ' contatos</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Contato</th><th>Origem</th><th>Plataforma</th><th>Campanha</th><th>Etapa</th><th>Pedidos</th><th>Faturamento</th><th>Data</th></tr></thead><tbody>' + (leadRows || '<tr><td colspan="8">Nenhuma conversa registrada manualmente.</td></tr>') + '</tbody></table></div></section>'
    + '<section class="card"><div class="card-head"><div><h2>Gastos de Ads</h2><span class="card-meta">Lançamento manual; os valores confirmados entram nos indicadores acima.</span></div></div><div class="card-body"><form class="ads-expense-form" data-form="ads-expense"><label><span>Plataforma</span><input class="field" name="platform" placeholder="Meta, Google ou outra"></label><label><span>Campanha</span><input class="field" name="campaign" placeholder="Nome da campanha"></label><label><span>Data</span><input class="field" name="date" type="date" required></label><label><span>Valor gasto</span><input class="field" name="amount" type="number" min="0.01" step="0.01" required></label><button class="btn btn-primary" type="submit">Registrar gasto</button></form></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Data</th><th>Plataforma</th><th>Campanha</th><th class="align-right">Gasto informado</th></tr></thead><tbody>' + (expenseRows || '<tr><td colspan="4">Nenhum gasto registrado neste período.</td></tr>') + '</tbody></table></div></section></div>';
}
function renderQueue() {
  const active = activeOrders().slice().sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const groups = [
    ["Recebidos", ["Em atendimento", "Aguardando retirada"]],
    ["Em preparo", ["Em preparo"]],
    ["Prontos / aguardando entregador", ["Pronto", "Aguardando entregador"]],
    ["Em rota", ["Saiu para entrega"]]
  ];
  return `${pageHead("Fila de Atendimento", "Acompanhe o preparo e avance cada pedido pela operação.", `${btn("Novo pedido", "new-order", "btn-primary", "", "plus")}`, "Principal / Operação")}<div class="queue-grid">${groups.map(([label, statuses]) => {
    const items = active.filter(order => statuses.includes(order.status));
    return `<section class="delivery-column queue-column"><h3>${safe(label)}<span>${items.length}</span></h3>${items.length ? items.map(order => `<article class="delivery-card"><div class="delivery-card-top"><strong>Pedido ${safe(order.displayNumber || order.id)}</strong>${badge(order.status)}</div><p>${safe(order.type)} · ${safe(customerName(order.customerId))} · ${dateTime(order.createdAt)}</p><div class="summary-line"><span>Itens</span><strong>${order.items.reduce((n, item) => n + num(item.qty), 0)}</strong></div><div class="summary-line"><span>Valor do pedido</span><strong>${money(orderTotal(order))}</strong></div>${order.type === "Delivery" ? `<div class="delivery-card-fee">Taxa para repasse: ${money(order.deliveryFee)}</div>` : ""}<div class="queue-actions"><button class="btn btn-small" type="button" data-action="edit-order" data-order-id="${safe(order.id)}">Abrir pedido</button><button class="btn btn-small btn-primary" type="button" data-action="advance-order" data-order-id="${safe(order.id)}">Avançar etapa</button></div></article>`).join("") : `<div class="queue-empty">Nenhum pedido nesta etapa.</div>`}`;
  }).join("")}</div><section class="card"><div class="card-head"><h2>Concluídos no período</h2><button class="btn btn-small" type="button" data-view="orders">Histórico completo</button></div>${renderOrdersTable(completedInRange(financeRange()))}</section>`;
}

function renderScheduled() {
  const items = (state.scheduledOrders || []).slice().sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
  return `${pageHead("Pedidos Agendados", "Cadastre pedidos para uma data e horário futuros.", btn("Agendar pedido", "new-scheduled", "btn-primary", "", "plus"), "Principal / Operação")}<div class="content-stack"><section class="card"><div class="card-head"><h2>Agenda do Mineiro Lanches</h2><span class="card-meta">${items.filter(item => item.status === "Agendado" || item.status === "Em montagem").length} ativos</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Data e hora</th><th>Cliente</th><th>Tipo</th><th>Observações</th><th>Status</th><th class="align-right">Ações</th></tr></thead><tbody>${items.length ? items.map(item => `<tr><td class="primary-cell">${dateTime(item.scheduledAt)}</td><td>${safe(customerName(item.customerId))}</td><td>${safe(item.type)}</td><td>${safe(item.notes || "—")}</td><td>${badge(item.status)}</td><td class="align-right">${item.status === "Agendado" ? `<button class="btn btn-small btn-primary" type="button" data-action="start-scheduled" data-scheduled-id="${safe(item.id)}">Montar pedido</button> <button class="icon-button" type="button" title="Cancelar agendamento" data-action="cancel-scheduled" data-scheduled-id="${safe(item.id)}">${icon("close")}</button>` : item.status === "Em montagem" ? `<span class="muted">Pedido em preparo</span>` : "—"}</td></tr>`).join("") : `<tr><td colspan="6">${empty("calendar", "Nenhum pedido agendado", "Use Agendar pedido para registrar uma data, um cliente e o tipo de atendimento.")}</td></tr>`}</tbody></table></div></section><div class="modal-note">O agendamento fica salvo neste navegador e não envia mensagens ao cliente.</div></div>`;
}

function renderMarketing() {
  const coupons = (state.coupons || []).slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return `${pageHead("Marketing", "Cupons de desconto cadastrados para os pedidos do Mineiro Lanches.", btn("Novo cupom", "new-coupon", "btn-primary", "", "plus"), "Marketing / Promoções")}<div class="content-stack"><div class="finance-grid"><div class="card finance-card"><span>Cupons cadastrados</span><strong>${coupons.length}</strong></div><div class="card finance-card"><span>Cupons ativos</span><strong>${coupons.filter(coupon => coupon.active).length}</strong></div><div class="card finance-card"><span>Usos registrados</span><strong>${coupons.reduce((sum, coupon) => sum + num(coupon.uses), 0)}</strong></div></div><section class="card"><div class="card-head"><h2>Cupons promocionais</h2><span class="card-meta">Aplicação manual no caixa</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Código</th><th>Desconto</th><th>Validade</th><th>Usos</th><th>Status</th><th class="align-right">Ação</th></tr></thead><tbody>${coupons.length ? coupons.map(coupon => { const expired = coupon.validUntil && coupon.validUntil < localDateKey(new Date()); const value = coupon.discountType === "percent" ? `${num(coupon.value)}%` : money(coupon.value); return `<tr><td class="primary-cell">${safe(coupon.code)}</td><td>${safe(value)}</td><td>${coupon.validUntil ? dateFmt.format(new Date(`${coupon.validUntil}T12:00:00`)) : "Sem prazo"}</td><td>${num(coupon.uses)}</td><td><span class="badge ${coupon.active && !expired ? "green" : "yellow"}">${coupon.active && !expired ? "Ativo" : expired ? "Expirado" : "Inativo"}</span></td><td class="align-right"><button class="btn btn-small" type="button" data-action="toggle-coupon" data-coupon-id="${safe(coupon.id)}">${coupon.active ? "Desativar" : "Ativar"}</button></td></tr>`; }).join("") : `<tr><td colspan="6">${empty("tag", "Nenhum cupom cadastrado", "Cadastre códigos promocionais e aplique-os manualmente no pedido.")}</td></tr>`}</tbody></table></div></section><div class="modal-note">Este módulo é do CRM Hambúrgueria e não envia mensagens ou anúncios para clientes.</div></div>`;
}

function renderReports() {
  const range = financeRange();
  const orders = ordersInCreatedRange(range);
  const completed = completedInRange(range);
  const sales = completed.reduce((sum, order) => sum + orderTotal(order), 0);
  const buckets = orderActivityBuckets(range, orders);
  const peak = buckets.filter(bucket => bucket.count > 0).sort((a, b) => b.count - a.count)[0];
  const totals = {};
  orders.forEach(order => (order.items || []).forEach(item => { totals[item.productId || item.name] ||= { name: item.name, qty: 0, total: 0 }; totals[item.productId || item.name].qty += num(item.qty); totals[item.productId || item.name].total += num(item.qty) * num(item.price); }));
  const bests = Object.values(totals).sort((a, b) => b.qty - a.qty).slice(0, 5);
  return `${pageHead("Relatórios", "Desempenho de vendas e pedidos por dia, semana ou data escolhida.", `<button class="btn btn-primary" type="button" data-action="export-period">Exportar CSV</button>`, "Relatórios")}<div class="content-stack">${renderPeriodControls(range)}<div class="finance-grid finance-grid-four"><div class="card finance-card"><span>Pedidos no período</span><strong>${orders.length}</strong></div><div class="card finance-card"><span>Faturamento da empresa</span><strong class="text-green">${money(sales)}</strong><small class="finance-card-note">Sem as taxas do delivery</small></div><div class="card finance-card"><span>Entregas registradas</span><strong>${orders.filter(order => order.type === "Delivery").length}</strong></div><div class="card finance-card"><span>${range.days > 1 ? "Dia de pico" : "Horário de pico"}</span><strong>${safe(peak ? peak.detail || peak.label : "—")}</strong><small class="finance-card-note">${peak ? `${peak.count} pedidos` : "Sem pedidos"}</small></div></div><div class="home-columns"><section class="card"><div class="card-head"><h2>Volume de pedidos</h2><span class="card-meta">${safe(financeRangeLabel(range))}</span></div><div class="card-body">${renderOrderActivity(range, orders)}</div></section><section class="card"><div class="card-head"><h2>Produtos mais pedidos</h2><span class="card-meta">${bests.length} itens</span></div>${bests.length ? bests.map((item, index) => `<div class="ranking-row"><span class="ranking-place">${index + 1}</span><span class="primary-cell">${safe(item.name)}</span><span class="ranking-bar"><i style="width:${Math.max(4, item.qty / Math.max(1, bests[0].qty) * 100)}%"></i></span><span class="align-right"><strong>${item.qty}</strong> un.</span></div>`).join("") : `<div class="card-body">${empty("star", "Sem vendas registradas", "O ranking aparece depois dos primeiros pedidos.")}</div>`}</section></div><section class="card"><div class="card-head"><h2>Pedidos analisados</h2><span class="card-meta">${orders.length} registros</span></div>${renderOrdersTable(orders)}</section></div>`;
}

function exportFullBackup() {
  const activeReceivables = validReceivables();
  const backup = {
    format: "crm-hamburgueria-backup",
    version: 1,
    createdAt: nowIso(),
    summary: {
      orders: (state.orders || []).length,
      customers: (state.customers || []).length,
      openReceivables: activeReceivables.filter(item => num(item.balance) > 0.001).length,
      openReceivableBalance: activeReceivables.filter(item => num(item.balance) > 0.001).reduce((sum, item) => sum + num(item.balance), 0),
      archivedHistoricalReceivables: (state.archivedReceivables || []).length
    },
    state,
    collections: Object.fromEntries(Object.entries(state).filter(([, value]) => Array.isArray(value)).map(([key, value]) => [key, value.length]))
  };
  const blobUrl = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  const link = document.createElement("a"); link.href = blobUrl;
  link.download = "backup-crm-hamburgueria-" + localDateKey(new Date()) + ".json";
  link.click(); setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  notify("Backup do CRM baixado com todos os registros deste painel.");
}

function findOrCreateMuseCustomer(name, phone, address) {
  const cleanName = String(name || "").trim();
  const cleanPhone = String(phone || "").trim();
  const digits = cleanPhone.replace(/\D/g, "");
  let customer = state.customers.find(item => digits && String(item.phone || "").replace(/\D/g, "") === digits);
  if (!customer && cleanName) customer = state.customers.find(item => (!digits || !item.phone) && String(item.name || "").trim().toLowerCase() === cleanName.toLowerCase());
  if (customer) {
    if (!customer.phone && cleanPhone) customer.phone = cleanPhone;
    if (!customer.address && address) customer.address = String(address).trim();
    return customer;
  }
  if (!cleanName && !cleanPhone) return null;
  customer = { id: makeId(), name: cleanName || "Contato do WhatsApp", phone: cleanPhone, address: String(address || "").trim(), notes: "", createdAt: nowIso() };
  state.customers.unshift(customer);
  return customer;
}


function renderMain() {
  const renderers = { home: renderHome, business: renderBusinessDashboard, pdv: renderPdv, tables: renderTables, delivery: renderDelivery, drivers: renderDriverAdmin, queue: renderQueue, scheduled: renderScheduled, marketing: renderMarketing, reports: renderReports, customers: renderCustomers, products: renderProducts, inventory: renderInventory, finance: renderFinance, cashHistory: renderCashHistory, orders: renderOrders, bestsellers: renderBestsellers, ranking: renderRanking, menu: renderMenu, settings: renderSettings, adsFunnel: renderAdsFunnel, whatsappBusiness: () => `<div class="automation-area automation-admin">${pageHead("WhatsApp Business", "Central de relacionamento e automações", "", "Relacionamento")}<div class="automation-content">${waRender()}</div></div>`, museAdmin: renderAutomationAdmin, museAutomation: renderAutomationWork };
  const view = renderers[ui.view] ? ui.view : "home";
  return renderers[view]();
}

function modalShell(title, body, footer = "", wide = false) {
  return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${safe(title)}"><div class="modal-head"><h2>${safe(title)}</h2><button class="modal-close" type="button" data-action="close-modal" aria-label="Fechar">${icon("close")}</button></div><div class="modal-body">${body}</div>${footer ? `<div class="modal-foot">${footer}</div>` : ""}</section></div>`;
}
function renderCashModal() {
  if (!state.cash.isOpen) {
    const amount = ui.cashAmount || "";
    return modalShell("Abrir Caixa", `<form class="modal-form" data-form="open-cash"><div class="modal-note">Informe o valor inicial disponível no caixa para começar o expediente.</div><div class="form-group"><label class="field-label">Valor de abertura</label><input class="field" name="amount" type="number" step="0.01" min="0" required value="${safe(amount)}" placeholder="0,00"></div><div class="form-group"><label class="field-label">Observação</label><input class="field" name="description" placeholder="Ex.: fundo de caixa"></div><div class="modal-foot" style="margin:0 -17px -17px"><button class="btn" type="button" data-action="close-modal">Cancelar</button><span class="spacer"></span><button class="btn btn-primary" type="submit">${icon("cash")}Abrir caixa</button></div></form>`);
  }
  const today = dailyCompletedOrders();
  const current = currentCashMovements();
  const cashReceived = current.filter(move => move.type === "venda" && move.method === "Dinheiro").reduce((sum, move) => sum + num(move.amount), 0);
  const allSales = today.reduce((sum, order) => sum + orderTotal(order), 0);
  const expected = num(state.cash.openingAmount) + cashReceived + current.filter(move => move.type === "suprimento").reduce((sum, move) => sum + num(move.amount), 0) - current.filter(move => move.type === "sangria").reduce((sum, move) => sum + num(move.amount), 0);
  return modalShell("Caixa aberto", `<div class="cash-result"><div class="cash-result-item"><span>Aberto desde</span><strong>${dateTime(state.cash.openedAt)}</strong></div><div class="cash-result-item"><span>Fundo de abertura</span><strong>${money(state.cash.openingAmount)}</strong></div><div class="cash-result-item"><span>Vendas do dia</span><strong>${money(allSales)}</strong></div><div class="cash-result-item"><span>Dinheiro esperado</span><strong>${money(expected)}</strong></div></div><div class="modal-note" style="margin-top:13px">O fechamento encerra as vendas deste caixa e mostra o resumo da operação.</div>`, `${btn("Cancelar", "close-modal")}${btn("Suprimento / Sangria", "cash-move", "")}${btn("Fechar Caixa", "close-cash", "btn-primary")}`);
}
function pdvMoneyCents(value) {
  const amount = Number(value);
  const cents = Math.round((amount + Number.EPSILON) * 100);
  return Number.isSafeInteger(cents) ? Math.max(0, cents) : 0;
}
function pdvParsePaymentCents(value) {
  const text = String(value ?? "").trim();
  if (!/^(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})$/.test(text)) return null;
  const amount = Number(text.replace(",", "."));
  const cents = Math.round((amount + Number.EPSILON) * 100);
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : null;
}
function pdvAmountText(cents) {
  return (cents / 100).toFixed(2).replace(".", ",");
}
function pdvPaymentDetails(order) {
  const total = pdvMoneyCents(orderTotal(order));
  const paid = (order.payments || []).reduce((sum, payment) => sum + pdvMoneyCents(payment.amount), 0);
  const due = Math.max(0, total - paid);
  const parts = Math.max(1, Math.min(20, Number.isInteger(ui.paymentSplitCount) ? ui.paymentSplitCount : 1, Math.max(1, due)));
  const target = Math.ceil(due / parts);
  const received = ui.paymentManual ? pdvParsePaymentCents(ui.paymentAmount) : target;
  const cash = ui.paymentMethod === "Dinheiro";
  let error = "";
  if (paid > total) error = "Os lançamentos superam o total. Remova ou ajuste um pagamento antes de concluir.";
  else if (total <= 0) error = "O pedido precisa ter um valor maior que zero.";
  else if (due > 0 && (received === null || received <= 0)) error = "Informe um valor válido maior que zero.";
  else if (due > 0 && !cash && received > target) error = "Esta forma de pagamento não gera troco. Informe até " + money(target / 100) + ".";
  const settled = total > 0 && due === 0 && paid === total;
  const applied = !error && due > 0 ? Math.min(received, target) : 0;
  const change = cash && !error && due > 0 ? Math.max(0, received - applied) : 0;
  const remaining = Math.max(0, due - applied);
  const canConfirm = !error && (settled || applied > 0);
  return { total, paid, due, parts, target, received, applied, change, remaining, error, settled, canConfirm };
}
function pdvPaymentButtonLabel(details) {
  return details.settled || (details.canConfirm && details.remaining === 0) ? "Concluir venda" : "Registrar pagamento";
}
function updatePdvPaymentLive() {
  if (ui.modal?.type !== "payment" || !state.draftOrder) return;
  const details = pdvPaymentDetails(state.draftOrder);
  const write = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
  write("pdv-payment-applied", money(details.applied / 100));
  write("pdv-payment-change", money(details.change / 100));
  write("pdv-payment-remaining", money(details.remaining / 100));
  write("pdv-payment-error", details.error);
  write("pdv-payment-confirm-label", pdvPaymentButtonLabel(details));
  const error = document.getElementById("pdv-payment-error");
  if (error) error.hidden = !details.error;
  const confirm = document.getElementById("pdv-payment-confirm");
  if (confirm) confirm.disabled = !details.canConfirm;
}
function pdvKeypadValue(value, manual, key, exactCents) {
  let current = manual ? String(value || "") : "";
  if (key === "exact") return pdvAmountText(exactCents);
  if (key === "clear") return "";
  if (key === "⌫") return current.slice(0, -1);
  if (key === ",") return /[.,]/.test(current) ? current : (current || "0") + ",";
  if (!/^\d+$/.test(key)) return current;
  const next = current + key;
  return pdvParsePaymentCents(next) === null ? current : next;
}
function openDraftPayment() {
  if (!state.draftOrder?.items?.length) return notify("Adicione produtos ao pedido primeiro.", "error");
  if (!state.cash.isOpen) return openModal("cash");
  ui.paymentMethod = "Dinheiro";
  ui.paymentAmount = "";
  ui.paymentManual = false;
  ui.paymentSplitCount = 1;
  openModal("payment");
  if (!compactNavigation.matches) {
    const input = document.getElementById("payment-amount");
    input?.focus(); input?.select();
  }
}
function renderPaymentModal() {
  const order = ensureDraft();
  const details = pdvPaymentDetails(order);
  const methods = [["Dinheiro", "money"], ["Pix", "tag"], ["Cartão de débito", "wallet"], ["Cartão de crédito", "wallet"], ["Vale-refeição", "cup"], ["Fiado", "users"]];
  const payments = order.payments || [];
  const splitOptions = Array.from({ length: 19 }, (_, i) => i + 2).map(parts => `<option value="${parts}" ${details.parts === parts ? "selected" : ""} ${parts > details.due ? "disabled" : ""}>${parts} partes iguais</option>`).join("");
  const history = payments.length ? payments.map((payment, index) => `<div class="pdv-payment-history-row"><div><strong>${safe(payment.method)}</strong>${payment.method === "Dinheiro" && pdvMoneyCents(payment.change) > 0 ? `<small>Recebido ${money(payment.received)} · Troco ${money(payment.change)}</small>` : ""}</div><strong>${money(payment.amount)}</strong><button type="button" class="pdv-payment-remove icon-button" data-action="remove-draft-payment" data-index="${index}" aria-label="Remover pagamento ${index + 1}" title="Remover lançamento antes de concluir">${icon("trash")}</button></div>`).join("") : '<p class="pdv-payment-empty">Nenhum pagamento lançado.</p>';
  const body = `<div class="payment-layout pdv-payment"><div class="pdv-payment-summary"><div class="pdv-payment-balance"><small>Falta receber</small><strong>${money(details.due / 100)}</strong><span>Pedido ${safe(order.displayNumber || order.id)} · ${safe(order.type)}</span></div><div class="pdv-payment-totals"><div><span>Total do pedido</span><strong>${money(details.total / 100)}</strong></div><div><span>Já lançado</span><strong>${money(details.paid / 100)}</strong></div>${order.type === "Delivery" ? `<div class="delivery-fee-line"><span>Repasse ao entregador (separado)</span><strong>${money(order.deliveryFee ?? state.business.deliveryFee ?? 6)}</strong></div>` : ""}</div><span class="field-label">Forma de pagamento</span><div class="payment-methods">${methods.map(([method, glyph]) => `<button class="payment-method ${ui.paymentMethod === method ? "active" : ""}" type="button" aria-pressed="${ui.paymentMethod === method}" data-payment-method="${safe(method)}">${icon(glyph)}${safe(method)}</button>`).join("")}</div><label class="pdv-split-control"><span class="field-label">Dividir o pagamento</span><select class="field" data-change="payment-split-count" aria-label="Dividir pagamento">${`<option value="1" ${details.parts === 1 ? "selected" : ""}>Valor livre / pagamento único</option>`}${splitOptions}</select><small>${details.parts > 1 ? `Parte atual: ${money(details.target / 100)} · ${details.parts} partes restantes` : "Digite um valor parcial para combinar diferentes formas de pagamento."}</small></label><section class="pdv-payment-history"><strong>Pagamentos lançados</strong>${history}</section></div><div class="pdv-payment-entry"><label class="field-label" for="payment-amount">${ui.paymentMethod === "Dinheiro" ? "Valor recebido em dinheiro" : ui.paymentMethod === "Fiado" ? "Valor lançado no fiado" : "Valor desta forma de pagamento"}</label><input id="payment-amount" class="calculator-display" type="text" inputmode="decimal" autocomplete="off" value="${safe(ui.paymentManual ? ui.paymentAmount : pdvAmountText(details.target))}" aria-describedby="pdv-payment-error" ${details.settled ? "disabled" : ""}><div class="pdv-keypad-actions"><button type="button" class="btn btn-small" data-key="clear">Limpar</button><button type="button" class="btn btn-small" data-key="exact">Valor exato</button></div><div class="keypad">${["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"].map(key => `<button type="button" data-key="${key}" aria-label="${key === "⌫" ? "Apagar último dígito" : key === "," ? "Vírgula decimal" : key}">${key}</button>`).join("")}</div><div class="pdv-payment-preview" aria-live="polite"><div><span>Valor aplicado ao pedido</span><strong id="pdv-payment-applied">${money(details.applied / 100)}</strong></div><div class="pdv-change-highlight"><span>Troco (dinheiro)</span><strong id="pdv-payment-change">${money(details.change / 100)}</strong></div><div><span>Saldo após este pagamento</span><strong id="pdv-payment-remaining">${money(details.remaining / 100)}</strong></div></div><p id="pdv-payment-error" class="pdv-payment-error" role="alert" ${details.error ? "" : "hidden"}>${safe(details.error)}</p></div></div>`;
  return modalShell("Receber pagamento", body, `${btn("Voltar", "close-modal")}<button type="button" id="pdv-payment-confirm" class="btn btn-success" data-action="confirm-payment" ${details.canConfirm ? "" : "disabled"}>${icon("check")}<span id="pdv-payment-confirm-label">${pdvPaymentButtonLabel(details)}</span></button>`, true);
}
function customerForm(customer = null) {
  return modalShell(customer ? "Editar Cliente" : "Cadastrar Cliente", `<form class="modal-form" data-form="customer"><input type="hidden" name="id" value="${safe(customer?.id || "")}"><div class="form-group"><label class="field-label">Nome do cliente *</label><input class="field" name="name" required value="${safe(customer?.name || "")}" placeholder="Nome completo" autofocus></div><div class="form-row"><div class="form-group"><label class="field-label">Telefone (opcional)</label><input class="field" name="phone" type="tel" autocomplete="tel" value="${safe(customer?.phone || "")}" placeholder="(00) 00000-0000"></div><div class="form-group"><label class="field-label">Endereço</label><input class="field" name="address" value="${safe(customer?.address || "")}" placeholder="Rua, número, bairro"></div></div><div class="form-group"><label class="field-label">Observações</label><textarea class="textarea" name="notes" placeholder="Preferências ou informações úteis">${safe(customer?.notes || "")}</textarea></div></form>`, `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">${icon("check")}Salvar cliente</button>`);
}
function productForm(product = null) {
  const cats = ["Hambúrgueres", "Pizzas", "Porções", "Bebidas", "Sobremesas", "Combos", "Outros"];
  return modalShell(product ? "Editar Produto" : "Cadastrar Produto", `<form class="modal-form" data-form="product"><input type="hidden" name="id" value="${safe(product?.id || "")}"><div class="form-group"><label class="field-label">Nome do produto *</label><input class="field" name="name" required value="${safe(product?.name || "")}" placeholder="Ex.: X-Burger"></div><div class="form-row"><div class="form-group"><label class="field-label">Categoria</label><select class="select" name="category">${cats.map(category => `<option ${product?.category === category ? "selected" : ""}>${category}</option>`).join("")}</select></div><div class="form-group"><label class="field-label">Preço de venda *</label><input class="field" name="price" type="number" min="0" step="0.01" required value="${safe(product?.price ?? "")}" placeholder="0,00"></div></div><div class="form-row"><div class="form-group"><label class="field-label">Estoque inicial</label><input class="field" name="stock" type="number" min="0" step="1" value="${product?.stock == null ? "" : safe(product.stock)}"></div><div class="form-group"><label class="field-label">Disponibilidade</label><select class="select" name="active"><option value="true" ${product?.active !== false ? "selected" : ""}>Ativo no cardápio</option><option value="false" ${product?.active === false ? "selected" : ""}>Inativo</option></select></div></div><div class="form-group"><label class="field-label">Descrição</label><textarea class="textarea" name="description" placeholder="Detalhes do produto">${safe(product?.description || "")}</textarea></div></form>`, `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">${icon("check")}Salvar produto</button>`);
}
function renderPickCustomer() {
  const query = (ui.filters.customerPick || "").toLowerCase();
  const returnToPayment = Boolean(ui.modal?.data?.returnToPayment);
  const customers = state.customers.filter(customer => `${customer.name} ${customer.phone}`.toLowerCase().includes(query));
  const body = `${searchBox("Buscar cliente", "customerPick", ui.filters.customerPick || "")}<div class="table-wrap" style="margin-top:12px"><table class="data-table"><thead><tr><th>Nome</th><th>Telefone</th><th></th></tr></thead><tbody>${customers.map(customer => `<tr><td class="primary-cell">${safe(customer.name)}</td><td>${safe(customer.phone || "—")}</td><td class="align-right"><button class="btn btn-small btn-primary" type="button" data-action="select-customer" data-customer-id="${safe(customer.id)}">Selecionar</button></td></tr>`).join("")}</tbody></table></div>`;
  return modalShell("Vincular Cliente", body, `${btn("Novo Cliente", "new-customer", "btn-primary", "", "plus")}${returnToPayment ? btn("Voltar ao pagamento", "resume-payment") : btn("Sem cliente", "select-no-customer")}`, true);
}
function renderMovementModal(kind = "Suprimento") {
  const isFinance = ["Despesa", "Receita"].includes(kind);
  const title = isFinance ? (kind === "Despesa" ? "Nova despesa" : "Nova receita") : "Suprimento ou Sangria";
  const categories = isFinance ? (kind === "Despesa" ? ["Fornecedores", "Aluguel", "Salários", "Operação", "Impostos", "Outros"] : ["Outras receitas", "Ajustes", "Outros"]) : ["Suprimento", "Sangria"];
  return modalShell(title, `<form class="modal-form" data-form="movement"><input type="hidden" name="kind" value="${safe(kind)}"><div class="form-row"><div class="form-group"><label class="field-label">${isFinance ? "Categoria" : "Tipo"}</label><select class="select" name="category">${categories.map(item => `<option>${safe(item)}</option>`).join("")}</select></div><div class="form-group"><label class="field-label">Valor *</label><input class="field" name="amount" type="number" min="0.01" step="0.01" required placeholder="0,00"></div></div><div class="form-group"><label class="field-label">Descrição *</label><input class="field" name="description" required placeholder="Descreva a movimentação"></div><div class="form-group"><label class="field-label">Forma de pagamento</label><select class="select" name="method"><option>Dinheiro</option><option>Pix</option><option>Cartão de débito</option><option>Cartão de crédito</option><option>Transferência</option></select></div></form>`, `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">${icon("check")}Salvar lançamento</button>`);
}
function renderStockModal(product = null) {
  const productOptions = state.products.map(item => `<option value="${safe(item.id)}" ${product?.id === item.id ? "selected" : ""}>${safe(item.name)} · ${item.stock == null ? "sem controle de estoque" : `${num(item.stock)} un.`}</option>`).join("");
  return modalShell("Movimentar Estoque", `<form class="modal-form" data-form="stock"><div class="form-group"><label class="field-label">Produto</label><select class="select" name="productId">${productOptions}</select></div><div class="form-row"><div class="form-group"><label class="field-label">Movimentação</label><select class="select" name="kind"><option>Entrada</option><option>Saída</option></select></div><div class="form-group"><label class="field-label">Quantidade *</label><input class="field" name="quantity" type="number" min="1" step="1" required value="1"></div></div><div class="form-group"><label class="field-label">Observação</label><input class="field" name="note" placeholder="Ex.: compra ou ajuste"></div></form>`, `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">${icon("check")}Registrar</button>`);
}
function renderCloseCashModal() {
  const current = currentCashMovements();
  const cashSales = current.filter(move => move.type === "venda" && move.method === "Dinheiro").reduce((sum, move) => sum + num(move.amount), 0);
  const expected = num(state.cash.openingAmount) + cashSales + current.filter(move => move.type === "suprimento").reduce((sum, move) => sum + num(move.amount), 0) - current.filter(move => move.type === "sangria").reduce((sum, move) => sum + num(move.amount), 0);
  return modalShell("Fechar Caixa", `<div class="modal-note">Confira os valores antes de encerrar o caixa. Os dados ficam registrados neste navegador.</div><div class="cash-result"><div class="cash-result-item"><span>Fundo de abertura</span><strong>${money(state.cash.openingAmount)}</strong></div><div class="cash-result-item"><span>Vendas recebidas em dinheiro</span><strong>${money(cashSales)}</strong></div><div class="cash-result-item"><span>Valor esperado em caixa</span><strong>${money(expected)}</strong></div><div class="cash-result-item"><span>Vendas totais hoje</span><strong>${money(dailySales())}</strong></div></div><div class="form-group" style="margin-top:13px"><label class="field-label">Valor contado (opcional)</label><input class="field" id="counted-cash" type="number" step="0.01" min="0" placeholder="${expected.toFixed(2)}"></div>`, `${btn("Voltar", "close-modal")}<span class="spacer"></span>${btn("Confirmar fechamento", "confirm-close-cash", "btn-primary")}`);
}
function renderScheduleModal() {
  const today = localDateKey(new Date());
  const time = `${pad(new Date().getHours(), 2)}:${pad(new Date().getMinutes(), 2)}`;
  const customers = state.customers.map(customer => `<option value="${safe(customer.id)}">${safe(customer.name)}${customer.phone ? ` · ${safe(customer.phone)}` : ""}</option>`).join("");
  const body = `<form class="modal-form" data-form="scheduled"><div class="form-row"><div class="form-group"><label class="field-label">Data *</label><input class="field" name="date" type="date" min="${today}" required value="${today}"></div><div class="form-group"><label class="field-label">Horário *</label><input class="field" name="time" type="time" required value="${time}"></div></div><div class="form-row"><div class="form-group"><label class="field-label">Tipo do pedido</label><select class="select" name="type"><option>Delivery</option><option>Balcão</option><option>Mesa</option></select></div><div class="form-group"><label class="field-label">Cliente</label><select class="select" name="customerId"><option value="">Sem cliente vinculado</option>${customers}</select></div></div><div class="form-group"><label class="field-label">Observações</label><textarea class="textarea" name="notes" placeholder="Endereço, referência ou observações do pedido"></textarea></div></form>`;
  return modalShell("Agendar pedido", body, `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">Salvar agendamento</button>`);
}
function renderCouponModal() {
  return modalShell("Cadastrar cupom", `<form class="modal-form" data-form="coupon"><div class="form-group"><label class="field-label">Código do cupom *</label><input class="field" name="code" required maxlength="24" placeholder="Ex.: MINEIRO10" autocomplete="off"></div><div class="form-row"><div class="form-group"><label class="field-label">Tipo de desconto</label><select class="select" name="discountType"><option value="percent">Percentual</option><option value="value">Valor em reais</option></select></div><div class="form-group"><label class="field-label">Desconto *</label><input class="field" name="value" type="number" min="0.01" step="0.01" required placeholder="10"></div></div><div class="form-group"><label class="field-label">Validade (opcional)</label><input class="field" name="validUntil" type="date"></div></form>`, `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">Salvar cupom</button>`);
}
function renderCouponApplyModal() {
  const coupons = (state.coupons || []).filter(coupon => coupon.active && (!coupon.validUntil || coupon.validUntil >= localDateKey(new Date())));
  const body = coupons.length ? `<form class="modal-form" data-form="apply-coupon"><div class="form-group"><label class="field-label">Cupom</label><select class="select" name="couponId">${coupons.map(coupon => `<option value="${safe(coupon.id)}">${safe(coupon.code)} · ${coupon.discountType === "percent" ? `${num(coupon.value)}%` : money(coupon.value)}</option>`).join("")}</select></div><div class="modal-note">O desconto será aplicado ao pedido atual. Taxa de entrega não é afetada.</div></form>` : `<div class="modal-note">Não há cupons ativos e dentro da validade. Cadastre um em Marketing.</div>`;
  return modalShell("Aplicar cupom", body, coupons.length ? `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">Aplicar no pedido</button>` : btn("Fechar", "close-modal"));
}
function renderGlobalSearch() {
  const query = (ui.filters.globalSearch || "").trim().toLowerCase();
  const modules = [["home", "Painel principal"], ["pdv", "Caixa / novo pedido"], ["delivery", "Pedidos Delivery"], ["drivers", "Central de Entregadores"], ["finance", "Financeiro e fiados"], ["customers", "Clientes"], ["products", "Produtos"], ["reports", "Relatórios"], ["scheduled", "Agendados"], ["whatsappBusiness", "WhatsApp Business"], ["museAdmin", "Automação · ADM e funil"], ["museAutomation", "Automação · IA e registros do Muse"]].filter(([, label]) => !query || label.toLowerCase().includes(query));
  const products = state.products.filter(item => query && `${item.name} ${item.category}`.toLowerCase().includes(query)).slice(0, 5);
  const customers = state.customers.filter(item => query && `${item.name} ${item.phone || ""}`.toLowerCase().includes(query)).slice(0, 5);
  const orders = state.orders.filter(item => query && `${item.id} ${item.type} ${customerName(item.customerId)}`.toLowerCase().includes(query)).slice(0, 5);
  const result = [...modules.map(([view, label]) => `<button class="global-result" type="button" data-view="${view}"><span>${icon("app")}</span><strong>${safe(label)}</strong><small>Área</small></button>`), ...products.map(item => `<button class="global-result" type="button" data-view="products"><span>${icon("box")}</span><strong>${safe(item.name)}</strong><small>Produto · ${money(item.price)}</small></button>`), ...customers.map(item => `<button class="global-result" type="button" data-view="customers"><span>${icon("users")}</span><strong>${safe(item.name)}</strong><small>Cliente · ${safe(item.phone || "sem telefone")}</small></button>`), ...orders.map(item => `<button class="global-result" type="button" data-action="view-order" data-order-id="${safe(item.id)}"><span>${icon("order")}</span><strong>Pedido ${safe(item.id)}</strong><small>${safe(item.type)} · ${safe(item.status)}</small></button>`)].join("");
  return modalShell("Pesquisar no CRM Hambúrgueria", `${searchBox("Produto, cliente, pedido ou área", "globalSearch", ui.filters.globalSearch || "")}<div class="global-results">${result || `<div class="queue-empty">${query ? "Nenhum resultado encontrado." : "Digite para pesquisar produtos, clientes e pedidos."}</div>`}</div>`, btn("Fechar", "close-modal"), true);
}
function renderUserModal() {
  return modalShell("Trocar operador", `<form class="modal-form" data-form="operator"><div class="form-group"><label class="field-label">Nome do operador</label><select class="select" name="operator"><option ${state.operator === "Administrador" ? "selected" : ""}>Administrador</option><option ${state.operator === "Caixa 01" ? "selected" : ""}>Caixa 01</option><option ${state.operator === "Gerente" ? "selected" : ""}>Gerente</option></select></div><div class="modal-note">Perfis são demonstrativos nesta versão local.</div></form>`, `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">Trocar usuário</button>`);
}
function renderReceivablePaymentModal(receivable) {
  if (!receivable) return modalShell("Receber fiado", `<p>Conta a receber não encontrada.</p>`, btn("Fechar", "close-modal"));
  return modalShell("Receber fiado", `<div class="modal-note"><strong>${safe(customerName(receivable.customerId))}</strong> · Pedido ${safe(receivable.orderId)}<br>Saldo atual: <strong>${money(receivable.balance)}</strong></div><form class="modal-form" data-form="receivable-payment"><input type="hidden" name="receivableId" value="${safe(receivable.id)}"><div class="form-group"><label class="field-label">Valor recebido *</label><input class="field" name="amount" type="number" min="0.01" max="${num(receivable.balance).toFixed(2)}" step="0.01" required value="${num(receivable.balance).toFixed(2)}"></div><div class="form-group"><label class="field-label">Forma de pagamento</label><select class="select" name="method"><option>Dinheiro</option><option>Pix</option><option>Cartão de débito</option><option>Cartão de crédito</option><option>Transferência</option></select></div></form>`, `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">Registrar recebimento</button>`);
}
function renderOrderDetail(order) {
  const rows = order.items.map(item => `<div class="summary-line"><span>${num(item.qty)} × ${safe(item.name)}</span><strong>${money(item.price * item.qty)}</strong></div>`).join("");
  const buttons = order.status === "Concluído" ? btn("Imprimir resumo", "print-order") : `${btn("Voltar", "close-modal")}${btn("Abrir pedido", "edit-order", "btn-primary", `data-order-id="${safe(order.id)}"`)}`;
  return modalShell(`Pedido ${safe(order.displayNumber || order.id)}`, `<div class="summary-line"><span>Tipo / canal</span><strong>${safe(order.type)} · ${safe(order.channel || "—")}</strong></div><div class="summary-line"><span>Cliente</span><strong>${safe(customerName(order.customerId))}</strong></div><div class="summary-line"><span>Data</span><strong>${dateTime(order.createdAt)}</strong></div><div class="summary-line"><span>Status</span><strong>${safe(order.status)}</strong></div><div style="height:8px"></div>${rows}${order.type === "Delivery" ? `<div class="summary-line delivery-fee-line"><span>Taxa para repasse ao entregador</span><strong>${money(order.deliveryFee ?? state.business.deliveryFee ?? 6)}</strong></div>` : ""}<div class="summary-line total"><span>Total do pedido</span><strong>${money(orderTotal(order))}</strong></div>`, buttons);
}
function renderDeliveryOrderFields(order, customer) {
  const address = order.deliveryAddress || customer?.address || "";
  return '<section class="delivery-order-fields"><div class="delivery-fields-heading"><strong>Entrega</strong><span>Endereço e link adicionados manualmente</span></div><label class="form-group"><span class="field-label">Endereço de entrega</span><input class="field" name="deliveryAddress" data-change="delivery-address" value="' + safe(address) + '" placeholder="Rua, número, bairro e cidade"></label><label class="form-group"><span class="field-label">Link do Google Maps</span><input class="field" name="googleMapsUrl" data-change="delivery-map-url" value="' + safe(order.googleMapsUrl || "") + '" placeholder="Cole o link do Google Maps"></label></section>';
}
function renderPdvMobileActions(order) {
  const action = order.type === "Delivery"
    ? btn("Enviar ao entregador", "send-to-delivery", "btn-primary", "", "truck")
    : btn("Salvar anotação local", "save-local-note", "btn-primary", "", "check");
  return '<div class="pdv-mobile-actions">' + action + '</div>';
}
function renderOrderItemModal(index) {
  const item = state.draftOrder?.items?.[Number(index)];
  if (!item) return modalShell("Editar produto", "Este item não está mais no pedido.", btn("Fechar", "close-modal"));
  const body = '<form class="modal-form" data-form="order-item"><input type="hidden" name="index" value="' + Number(index) + '"><label class="form-group"><span class="field-label">Nome do produto</span><input class="field" name="name" required value="' + safe(item.name) + '"></label><div class="form-row"><label class="form-group"><span class="field-label">Preço unitário</span><input class="field" name="price" type="number" min="0" step="0.01" required value="' + num(item.price).toFixed(2) + '"></label><label class="form-group"><span class="field-label">Quantidade</span><input class="field" name="quantity" type="number" min="1" step="1" required value="' + num(item.qty) + '"></label></div><label class="form-group"><span class="field-label">Observação deste item</span><textarea class="field" name="note" rows="3" placeholder="Ex.: sem cebola, ponto da carne">' + safe(item.note || "") + '</textarea></label></form>';
  return modalShell("Editar produto do pedido", body, btn("Cancelar", "close-modal") + '<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">Salvar produto</button>');
}


function renderDriverAssignmentModal(order) {
  if (!order) return modalShell("Entregador", "Pedido não encontrado.", btn("Fechar", "close-modal"));
  const previous=order.driverName || "";
  const body='<form class="modal-form" data-form="driver-assignment"><input type="hidden" name="orderId" value="'+safe(order.id)+'"><label class="form-group"><span class="field-label">Entregador cadastrado</span><select class="select" name="driverId" required><option value="">Selecione</option>'+mineiroDriverRegistry.map(d=>'<option value="'+safe(d.id)+'" '+(order.driverId===d.id||(!order.driverId&&previous===d.name)?"selected":"")+'>'+safe(d.name)+'</option>').join("")+'</select></label><div class="modal-note">Atribuir um novo nome transfere o pedido. O entregador anterior deixa de vê-lo na lista ativa; o histórico continua no CRM.</div></form>';
  return modalShell(previous ? "Transferir entrega" : "Atribuir entregador",body,btn("Cancelar","close-modal")+'<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">Salvar atribuição</button>');
}
function renderDeliveryMapModal(order) {
  if (!order) return modalShell("Mapa da entrega","Pedido não encontrado.",btn("Fechar","close-modal"));
  const destination=String(order.googleMapsUrl || order.deliveryAddress || getCustomer(order.customerId)?.address || "").trim();
  if (!destination) return modalShell("Mapa da entrega","Adicione um endereço ou link do Google Maps no pedido.",btn("Fechar","close-modal"));
  const src="https://www.google.com/maps?output=embed&q="+encodeURIComponent(destination);
  const body='<iframe class="delivery-map-frame" title="Mapa da entrega" src="'+safe(src)+'" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe><p class="modal-note">'+safe(order.deliveryAddress || destination)+'</p>';
  return modalShell("Mapa · Pedido "+safe(order.displayNumber || order.id),body,btn("Fechar","close-modal"),true);
}

function renderModal() {
  if (!ui.modal) return "";
  const { type, data } = ui.modal;
  if (type === "cash") return renderCashModal();
  if (type === "payment") return renderPaymentModal();
  if (type === "receivablePayment") return renderReceivablePaymentModal(data?.receivable);
  if (type === "customer") return customerForm(data?.customer || null);
  if (type === "customerHistory") return renderCustomerHistory(data?.customer);
  if (type === "selectOrder") {
    const orders = activeOrders().filter(order => !data.tablesOnly || order.type === "Mesa");
    const rows = orders.map(order => btn(
      `Pedido ${safe(order.displayNumber || order.id)} · ${safe(order.table ? "Mesa " + order.table : order.type)} · ${money(orderTotal(order))}`,
      "edit-order", "", `data-order-id="${safe(order.id)}"`, "order"
    )).join("");
    return modalShell("Selecionar pedido", rows ? `<div class="content-stack">${rows}</div>` : "<p>Nenhum pedido em andamento.</p>", btn("Voltar", "close-modal"));
  }
  if (type === "pickCustomer") return renderPickCustomer();
  if (type === "product") return productForm(data?.product || null);
  if (type === "movement") return renderMovementModal(data?.kind || "Suprimento");
  if (type === "stock") return renderStockModal(data?.product || null);
  if (type === "closeCash") return renderCloseCashModal();
  if (type === "scheduled") return renderScheduleModal();
  if (type === "coupon") return renderCouponModal();
  if (type === "couponApply") return renderCouponApplyModal();
  if (type === "globalSearch") return renderGlobalSearch();
  if (type === "operator") return renderUserModal();
  if (type === "orderDetail") return renderOrderDetail(data.order);
  if (type === "orderItem") return renderOrderItemModal(data.index);
  if (type === "driverAssignment") return renderDriverAssignmentModal(data.order);
  if (type === "deliveryMap") return renderDeliveryMapModal(data.order);
  if (type === "confirmClear") return modalShell("Cancelar pedido", `<p>Deseja cancelar o pedido ${safe(state.draftOrder?.id || "")} e descartar os itens lançados?</p>`, `${btn("Continuar pedido", "close-modal")}${btn("Cancelar pedido", "confirm-cancel-draft", "btn-danger")}`);
  if (type === "discount") return modalShell("Desconto do pedido", `<form class="modal-form" data-form="discount"><div class="form-row"><div class="form-group"><label class="field-label">Tipo de desconto</label><select class="select" name="discountType"><option value="value">Valor em reais</option><option value="percent">Percentual</option></select></div><div class="form-group"><label class="field-label">Valor</label><input class="field" name="discount" type="number" min="0" step="0.01" required></div></div><div class="modal-note">O desconto será aplicado ao pedido atual.</div></form>`, `${btn("Cancelar", "close-modal")}<span class="spacer"></span><button class="btn btn-primary" type="button" data-action="submit-modal-form">Aplicar</button>`);
  return "";
}
function render() {
  if (!consumerStateReady) {
    ROOT.innerHTML = '<main class="consumer-loading"><span class="consumer-loading-mark">M</span><strong>Carregando o CRM Hambúrgueria</strong><span>Preparando o painel do Mineiro Lanches.</span></main>';
    return;
  }
  ui.topTab = activeTopTab(ui.view);
  const brandLogo = businessBrandImage("logoPng");
  if (brandLogo) {
    try { if (localStorage.getItem("mineiro-brand-logo-v1") !== brandLogo) localStorage.setItem("mineiro-brand-logo-v1", brandLogo); } catch (_) {}
  }
  document.documentElement.dataset.theme = ui.theme;
  ROOT.innerHTML = `<div class="app-shell" data-current-view="${safe(ui.view)}"><div class="app-frame">${renderSidebar()}<div class="workspace-column">${renderTopbar()}<main class="main-area">${renderMain()}</main></div></div>${renderModal()}<div class="toast-region" id="toast-region" aria-live="polite"></div></div>`;
  syncNavigation();
}
function syncNavigation() {
  const shell = ROOT.querySelector(".app-shell");
  if (!shell) return;
  shell.classList.toggle("sidebar-collapsed", !compactNavigation.matches && ui.sidebarCollapsed);
  shell.classList.toggle("mobile-nav-open", compactNavigation.matches && ui.mobileNavOpen);
  const toggle = shell.querySelector(".top-menu-toggle");
  const open = compactNavigation.matches ? ui.mobileNavOpen : !ui.sidebarCollapsed;
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Recolher menu" : "Abrir menu");
}
function closeMobileNavigation() {
  ui.mobileNavOpen = false;
  syncNavigation();
  ROOT.querySelector(".top-menu-toggle")?.focus({ preventScroll: true });
}
compactNavigation.addEventListener("change", () => {
  ui.mobileNavOpen = false;
  syncNavigation();
});
smallChart.addEventListener("change", () => {
  const chart = ROOT.querySelector(".dashboard-line-chart");
  if (!chart) return;
  const range = financeRange();
  chart.outerHTML = renderDashboardActivityChart(range, ordersInCreatedRange(range));
});
function openModal(type, data = {}) { ui.modal = { type, data }; render(); }
function notify(message, type = "success") {
  const region = document.getElementById("toast-region");
  if (!region) return;
  region.innerHTML = `<div class="toast ${type}">${safe(message)}</div>`;
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => { const current = document.getElementById("toast-region"); if (current) current.innerHTML = ""; }, 2800);
}
function setView(view) {
  if (!view || view === "") return;
  if (view === "openCash") { openModal("cash"); return; }
  if (view === "pdv") ensureDraft();
  ui.view = view;
  ui.topTab = activeTopTab(view);
  ui.modal = null;
  render();
}
function startOrder(type = "Balcão", table = null) { newDraft(type, table); ui.view = "pdv"; ui.category = "Todas"; render(); }
function editOrder(id) {
  const order = state.orders.find(item => String(item.id) === String(id));
  if (!order) return;
  if (["Concluído", "Cancelado"].includes(order.status)) { openModal("orderDetail", { order }); return; }
  state.draftOrder = JSON.parse(JSON.stringify(order)); state.editOrderId = order.id; ui.modal = null; ui.mobileFullPdv = true; persist(); ui.view = "pdv"; render();
}
function countBurgerExtras(order) {
  let burgers = 0, extras = 0;
  for (const item of order.items) {
    if (/^Hambúrgueres (artesanais|tradicionais)$/.test(getProduct(item.productId)?.category || "")) burgers += num(item.qty);
    if (item.productId === "mineiro-batatarefricomhamburguer") extras += num(item.qty);
  }
  return { burgers, extras };
}
function addProduct(id, quick = false) {
  const product = getProduct(id); if (!product) return;
  const order = ensureDraft();
  if (product.id === "mineiro-batatarefricomhamburguer") {
    const { burgers, extras } = countBurgerExtras(order);
    if (extras >= burgers) return notify("Adicione um hambúrguer para cada adicional de batata e refri.","error");
  }
  const existing = order.items.find(item => item.productId === product.id);
  if (existing) existing.qty += 1;
  else order.items.push({ productId: product.id, name: product.name, price: num(product.price), qty: 1 });
  if (quick) { ui.filters.catalog = ""; ui.catalogSelected = 0; }
  persist(); render(); notify(`${product.name} adicionado ao pedido.`);
  if (quick) focusPdvCatalog();
}
function changeQuantity(index, delta) {
  const order = ensureDraft(); const item = order.items[Number(index)]; if (!item) return;
  item.qty += Number(delta);
  if (item.qty <= 0) order.items.splice(Number(index), 1);
  persist(); render();
}

function queueDraftDelivery() {
  const draft = ensureDraft();
  if (draft.type !== "Delivery") return notify("Mude o pedido para Delivery antes de enviar.", "error");
  if (!draft.items.length && !String(draft.notes || "").trim()) return notify("Inclua os itens ou a anotação do pedido antes de enviar.", "error");
  const customer = getCustomer(draft.customerId);
  draft.deliveryAddress = String(draft.deliveryAddress || customer?.address || "").trim();
  if (!draft.deliveryAddress && !String(draft.googleMapsUrl || "").trim()) return notify("Informe o endereço ou o link do mapa antes de enviar ao entregador.", "error");
  const saved = JSON.parse(JSON.stringify(draft));
  saved.status = "Aguardando entregador";
  saved.deliveryFee = saved.deliveryFee == null ? num(state.business.deliveryFee ?? 6) : num(saved.deliveryFee);
  saved.handoffHistory ||= [];
  if (saved.manualCaptureId) {
    const capture = (state.manualCaptures || []).find(item => item.id === saved.manualCaptureId);
    if (capture) { capture.orderId = saved.id; capture.status = "Enviado à fila do Delivery"; }
  }
  if (state.editOrderId) {
    const index = state.orders.findIndex(item => item.id === state.editOrderId);
    if (index >= 0) state.orders[index] = saved;
    else state.orders.unshift(saved);
  } else state.orders.unshift(saved);
  state.nextOrder = Math.max(Number(state.nextOrder || 1), Number(saved.id) + 1);
  state.draftOrder = null;
  state.editOrderId = null;
  persist();
  setView("delivery");
  notify("Pedido registrado na fila do Delivery.");
}

function saveDraftLocalNote() {
  const order = ensureDraft();
  const notes = String(order.notes || "").trim();
  if (!notes) return notify("Escreva a anotação do pedido antes de salvar.", "error");
  state.manualCaptures ||= [];
  state.manualCaptures.unshift({
    id: makeId(), actor: "equipe", kind: "local", mode: "Local", customerId: order.customerId, customerName: customerName(order.customerId),
    phone: getCustomer(order.customerId)?.phone || "", address: "", mapsUrl: "",
    notes: notes, createdAt: nowIso(), status: "Anotação local",
    orderId: state.editOrderId || null
  });
  persist();
  notify("Anotação local salva no CRM.");
}

function finalizeOrder(change = 0) {
  const order = ensureDraft();
  if (!order.items.length) return notify("Adicione produtos antes de receber o pagamento.", "error");
  if (!state.cash.isOpen) { ui.modal = null; openModal("cash"); return notify("Abra o caixa antes de concluir a venda.", "error"); }
  const saved = JSON.parse(JSON.stringify(order));
  saved.deliveryFee = saved.type === "Delivery" ? (saved.deliveryFee == null ? num(state.business.deliveryFee ?? 6) : num(saved.deliveryFee)) : 0;
  saved.status = "Concluído"; saved.completedAt = nowIso(); saved.change = (saved.payments || []).reduce((sum, payment) => sum + (payment.method === "Dinheiro" ? pdvMoneyCents(payment.change) : 0), 0) / 100; saved.operator = state.operator || "Operador não identificado";
  for (const item of saved.items) { const product = getProduct(item.productId); if (product && product.stock != null) product.stock = Math.max(0, num(product.stock) - num(item.qty)); }
  if (state.editOrderId) {
    const index = state.orders.findIndex(item => item.id === state.editOrderId);
    if (index >= 0) state.orders[index] = saved;
  } else state.orders.unshift(saved);
  for (const payment of saved.payments || []) {
    if (payment.method === "Dinheiro") state.cash.movements.push({ id: makeId(), type: "venda", method: payment.method, amount: payment.amount, description: `Pedido ${saved.id}`, createdAt: nowIso() });
  }
  const creditTotal = (saved.payments || []).filter(payment => payment.method === "Fiado").reduce((sum, payment) => sum + num(payment.amount), 0);
  if (creditTotal > 0) {
    state.receivables ||= [];
    state.receivables.unshift({ id: makeId(), orderId: saved.id, customerId: saved.customerId, amount: creditTotal, paidAmount: 0, balance: creditTotal, createdAt: saved.completedAt, status: "Em aberto" });
  }
  state.nextOrder = Math.max(Number(state.nextOrder || 19), Number(saved.id) + 1);
  if (saved.manualCaptureId) {
    const capture = (state.manualCaptures || []).find(item => item.id === saved.manualCaptureId);
    if (capture) { capture.orderId = saved.id; capture.status = "Pedido registrado no PDV"; }
  }
  if (saved.scheduledId) {
    const appointment = (state.scheduledOrders || []).find(item => item.id === saved.scheduledId);
    if (appointment) { appointment.status = "Concluído"; appointment.orderId = saved.id; }
  }
  state.draftOrder = null; state.editOrderId = null;
  persist(); ui.modal = null; ui.view = "home"; render();
  notify(`Pedido ${saved.id} concluído${change ? ` · troco ${money(change)}` : ""}.`);
}
function addPayment() {
  const order = ensureDraft();
  const { burgers, extras } = countBurgerExtras(order);
  if (extras > burgers) return notify("Ajuste o adicional de batata e refri. É preciso um hambúrguer por adicional.", "error");
  if (!order.items.length) return notify("O pedido está sem produtos.", "error");
  if (!state.cash.isOpen) { ui.modal = null; openModal("cash"); return notify("Abra o caixa antes de concluir a venda.", "error"); }
  const details = pdvPaymentDetails(order);
  if (details.error) return notify(details.error, "error");
  if (details.settled) return finalizeOrder(0);
  if (!details.canConfirm) return notify("Informe o valor do pagamento.", "error");
  if (ui.paymentMethod === "Fiado" && !order.customerId) {
    ui.modal = { type: "pickCustomer", data: { returnToPayment: true } };
    render();
    return notify("Vincule o cliente antes de lançar o fiado.", "error");
  }
  order.payments ||= [];
  order.payments.push({ method: ui.paymentMethod, amount: details.applied / 100, received: ui.paymentMethod === "Fiado" ? 0 : details.received / 100, change: details.change / 100 });
  if (details.remaining === 0) return finalizeOrder(details.change / 100);
  ui.paymentSplitCount = Math.max(1, details.parts - 1);
  ui.paymentAmount = "";
  ui.paymentManual = false;
  persist(); render();
  notify(`Pagamento parcial registrado. Falta ${money(details.remaining / 100)}${details.change ? " · Troco " + money(details.change / 100) : ""}.`);
}

function cashBalanceExpected() {
  const current = currentCashMovements();
  const cashSales = current.filter(move => move.type === "venda" && move.method === "Dinheiro").reduce((sum, move) => sum + num(move.amount), 0);
  const supply = current.filter(move => move.type === "suprimento").reduce((sum, move) => sum + num(move.amount), 0);
  const sangria = current.filter(move => move.type === "sangria").reduce((sum, move) => sum + num(move.amount), 0);
  return num(state.cash.openingAmount) + cashSales + supply - sangria;
}
function submitModalForm() {
  const form = document.querySelector(".modal form");
  if (form) form.requestSubmit();
}

function advanceOrder(order) {
  let next;
  if (order.type === "Delivery") {
    next = ["Em atendimento", "Aguardando retirada", "Novo pedido"].includes(order.status) ? "Em preparo" : order.status === "Em preparo" ? "Aguardando entregador" : order.status === "Aguardando entregador" ? "Saiu para entrega" : "Concluído";
  } else {
    next = order.status === "Em atendimento" ? "Em preparo" : order.status === "Em preparo" ? "Pronto" : order.status === "Pronto" ? "Aguardando retirada" : "Concluído";
  }
  order.status = next;
  if (next === "Concluído") {
    order.completedAt = nowIso();
    if (!order.payments?.length) order.payments = [{ method: "A cobrar", amount: 0 }];
  }
  return next;
}

function exportPeriodCSV() {
  const range = financeRange();
  const rows = [["Pedido", "Data", "Tipo", "Cliente", "Status", "Itens", "Valor do pedido", "Taxa de entrega (repasse)"]];
  for (const order of ordersInCreatedRange(range)) rows.push([order.id, new Date(order.createdAt).toLocaleString("pt-BR"), order.type, customerName(order.customerId), order.status, order.items.reduce((sum, item) => sum + num(item.qty), 0), orderTotal(order).toFixed(2), order.type === "Delivery" ? num(order.deliveryFee).toFixed(2) : ""]);
  const csv = "\ufeff" + rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const lastDay = new Date(range.end); lastDay.setDate(lastDay.getDate() - 1);
  const link = document.createElement("a"); link.href = url; link.download = "mineiro-lanches-pedidos-" + localDateKey(range.start) + "-a-" + localDateKey(lastDay) + ".csv"; link.click();
  URL.revokeObjectURL(url);
  notify(`${rows.length - 1} pedidos exportados.`);
}

ROOT.addEventListener("click", event => {
  const target = event.target.closest("button, [data-view]:not(.app-shell), [data-action], [data-category], [data-tab], [data-settings-tab], [data-payment-method], [data-key], tr[data-action]");
  if (!target) return;
  if (ui.mobileNavOpen && target.closest(".sidebar, .automation-dock")) closeMobileNavigation();
  if (handleAutomationClick(target)) return;
  if (target.dataset.view) { setView(target.dataset.view); return; }
  if (target.dataset.tab) { ui.topTab = target.dataset.tab; setView(target.dataset.view); return; }
  if (target.dataset.settingsTab) { ui.settingsTab = target.dataset.settingsTab; render(); return; }
  if (target.dataset.financeTab) { ui.financeTab = target.dataset.financeTab; render(); return; }
  if (target.dataset.financePeriod) { ui.financePeriod = target.dataset.financePeriod; render(); return; }

  if (target.dataset.category) { ui.category = target.dataset.category; if (ui.view === "pdv") ui.catalogSelected = 0; render(); return; }
  if (target.dataset.paymentMethod && ui.modal?.type === "payment") { ui.paymentMethod = target.dataset.paymentMethod; render(); return; }
  if (target.dataset.key && ui.modal?.type === "payment") {
    const details = pdvPaymentDetails(ensureDraft());
    if (details.settled) return;
    ui.paymentAmount = pdvKeypadValue(ui.paymentAmount, ui.paymentManual, target.dataset.key, details.target);
    ui.paymentManual = true;
    const input = document.getElementById("payment-amount");
    if (input) input.value = ui.paymentAmount;
    updatePdvPaymentLive();
    return;
  }
  const action = target.dataset.action;
  if (!action) return;
  if (action === "backdrop-close" && event.target === target) { ui.modal = null; render(); return; }
  if (action === "close-modal") { ui.modal = null; render(); return; }
  if (action === "theme") { ui.theme = ui.theme === "dark" ? "light" : "dark"; localStorage.setItem("consumer-theme", ui.theme); render(); return; }
  if (action === "toggle-sidebar") {
    if (compactNavigation.matches) ui.mobileNavOpen = !ui.mobileNavOpen;
    else ui.sidebarCollapsed = !ui.sidebarCollapsed;
    syncNavigation();
    if (ui.mobileNavOpen) ROOT.querySelector(".sidebar [aria-current=page], .sidebar .side-nav")?.focus();
    return;
  }
  if (action === "global-search") { ui.filters.globalSearch = ""; openModal("globalSearch"); return; }
  if (action === "open-muse-work") { setView("museAutomation"); return; }
  if (action === "open-tables") { setView("tables"); return; }
  if (action === "open-delivery") { setView("delivery"); return; }
  if (action === "open-queue") { setView("queue"); return; }
  if (action === "open-scheduled") { setView("scheduled"); return; }
  if (action === "open-menu") { setView("menu"); return; }
  if (action === "open-customers") { setView("customers"); return; }
  if (action === "open-ads-funnel") { setView("adsFunnel"); return; }
  if (action === "copy-driver-login") { const url=location.origin+"/login?perfil=entregador"; if(navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(()=>notify("Link do entregador copiado.")).catch(()=>window.prompt("Copie o link do entregador:",url)); else window.prompt("Copie o link do entregador:",url); return; }
  if (action === "manage-drivers") { window.dispatchEvent(new Event("mineiro:manage-drivers")); return; }
  if (action === "assign-delivery") { const order = state.orders.find(item => item.id === target.dataset.orderId); if (order) openModal("driverAssignment", { order }); return; }
  if (action === "view-delivery-map") { const order = state.orders.find(item => item.id === target.dataset.orderId); if (order) openModal("deliveryMap", { order }); return; }
  if (action === "open-muse-local") {
    const capture = state.manualCaptures.find(item => item.id === target.dataset.captureId);
    if (!capture) return;
    const customer = getCustomer(capture.customerId) || findOrCreateMuseCustomer(capture.customerName, capture.phone, capture.address);
    if (capture.orderId) { editOrder(capture.orderId); return; }
    if (state.draftOrder?.manualCaptureId === capture.id) { ui.mobileFullPdv = true; setView("pdv"); return; }
    if (state.draftOrder && (state.draftOrder.items.length || String(state.draftOrder.notes || "").trim() || state.editOrderId)) return notify("Salve o pedido aberto no PDV antes de continuar esta anotação.", "error");
    newDraft(capture.mode === "Delivery" ? "Delivery" : "Balcão");
    state.draftOrder.customerId = customer?.id || null;
    state.draftOrder.notes = capture.notes || "";
    state.draftOrder.deliveryAddress = capture.address || "";
    state.draftOrder.googleMapsUrl = capture.mapsUrl || "";
    state.draftOrder.manualCaptureId = capture.id;
    ui.mobileFullPdv = true;
    persist(); setView("pdv"); return;
  }
  if (action === "muse-campaign-done") {
    const campaign = (state.museCampaigns || []).find(item => item.id === target.dataset.campaignId);
    if (campaign) { campaign.status = "Executada manualmente"; campaign.completedAt = nowIso(); persist(); render(); notify("Campanha marcada como executada manualmente."); }
    return;
  }
      if (action === "export-period") { exportPeriodCSV(); return; }
  if (action === "backup-export") { exportFullBackup(); return; }
  if (action === "select-open-order" || action === "select-table-order") {
    openModal("selectOrder", { tablesOnly: action === "select-table-order" }); return;
  }
  if (action === "new-order") { startOrder("Balcão"); return; }
  if (action === "new-delivery") { startOrder("Delivery"); return; }
  if (action === "new-scheduled") { openModal("scheduled"); return; }
  if (action === "new-coupon") { openModal("coupon"); return; }
  if (action === "apply-coupon") { openModal("couponApply"); return; }
  if (action === "toggle-coupon") { const coupon = state.coupons.find(item => item.id === target.dataset.couponId); if (coupon) coupon.active = !coupon.active; persist(); render(); return; }
  if (action === "start-scheduled") {
    const appointment = state.scheduledOrders.find(item => item.id === target.dataset.scheduledId);
    if (!appointment || appointment.status !== "Agendado") return;
    startOrder(appointment.type); state.draftOrder.customerId = appointment.customerId || null; state.draftOrder.notes = appointment.notes || ""; state.draftOrder.scheduledId = appointment.id; state.draftOrder.scheduledFor = appointment.scheduledAt; appointment.status = "Em montagem"; persist(); render(); return;
  }
  if (action === "cancel-scheduled") { const appointment = state.scheduledOrders.find(item => item.id === target.dataset.scheduledId); if (appointment) appointment.status = "Cancelado"; persist(); render(); return; }
  if (action === "advance-order") { const order = state.orders.find(item => item.id === target.dataset.orderId); if (!order) return; const status = advanceOrder(order); persist(); render(); notify(`Pedido ${order.id}: ${status}.`); return; }
  if (action === "open-cash") { openModal("cash"); return; }
  if (action === "close-cash") { openModal("closeCash"); return; }
  if (action === "confirm-close-cash") {
    const countedValue = document.getElementById("counted-cash")?.value;
    const counted = countedValue === "" ? cashBalanceExpected() : num(countedValue);
    state.cash.movements.push({ id: makeId(), type: "fechamento", method: "Dinheiro", amount: counted, description: `Fechamento · esperado ${money(cashBalanceExpected())}`, createdAt: nowIso() });
    state.cash.isOpen = false; state.cash.closedAt = nowIso(); persist(); ui.modal = null; render(); notify("Caixa fechado e resumo registrado."); return;
  }
  if (action === "cash-move") { openModal("movement", { kind: "Suprimento" }); return; }
  if (action === "payment") { openDraftPayment(); return; }
  if (action === "confirm-payment") { addPayment(); return; }
  if (action === "remove-draft-payment" && ui.modal?.type === "payment") {
    const payments = state.draftOrder?.payments;
    const index = Number(target.dataset.index);
    if (!payments || !Number.isInteger(index) || !payments[index]) return;
    if (!window.confirm("Remover este lançamento do pedido ainda não concluído?")) return;
    payments.splice(index, 1);
    ui.paymentAmount = ""; ui.paymentManual = false; ui.paymentSplitCount = 1;
    persist(); render(); notify("Lançamento removido do pedido."); return;
  }
  if (action === "new-customer") {
    const returnToPick = ui.modal?.type === "pickCustomer";
    openModal("customer", { returnToPick, returnToPayment: Boolean(ui.modal?.data?.returnToPayment) }); return;
  }
  if (action === "resume-payment") { ui.modal = { type: "payment", data: {} }; render(); return; }
  if (action === "receive-receivable") {
    const receivable = state.receivables.find(item => item.id === target.dataset.receivableId);
    if (receivable && num(receivable.balance) > 0.001) openModal("receivablePayment", { receivable });
    return;
  }
  if (action === "pick-customer") { ui.filters.customerPick = ""; openModal("pickCustomer"); return; }
  if (action === "select-customer") {
    const resumePayment = ui.modal?.type === "pickCustomer" && ui.modal.data?.returnToPayment;
    const order = ensureDraft(); order.customerId = target.dataset.customerId;
    persist(); ui.modal = resumePayment ? { type: "payment", data: {} } : null; if (ui.view !== "pdv") ui.view = "pdv"; render(); notify("Cliente vinculado ao pedido."); return;
  }
  if (action === "select-no-customer") { if (state.draftOrder) state.draftOrder.customerId = null; persist(); ui.modal = null; render(); return; }
  if (action === "customer-history") { openModal("customerHistory", { customer: getCustomer(target.dataset.customerId) }); return; }
  if (action === "edit-customer") { openModal("customer", { customer: getCustomer(target.dataset.customerId) }); return; }
  if (action === "delete-customer") {
    const customer = getCustomer(target.dataset.customerId); if (!customer) return;
    if (window.confirm(`Excluir o cadastro de ${customer.name}?`)) { state.customers = state.customers.filter(item => item.id !== customer.id); persist(); render(); notify("Cliente removido."); }
    return;
  }
  if (action === "new-product") { openModal("product"); return; }
  if (action === "edit-product") { openModal("product", { product: getProduct(target.dataset.productId) }); return; }
  if (action === "toggle-product") { const product = getProduct(target.dataset.productId); if (product) product.active = !product.active; persist(); render(); return; }
  if (action === "stock-entry") { openModal("stock"); return; }
  if (action === "stock-move") { openModal("stock", { product: getProduct(target.dataset.productId) }); return; }
  if (action === "pdv-quick-add") { addProduct(target.dataset.productId, true); return; }
  if (action === "add-product") { addProduct(target.dataset.productId); return; }
  if (action === "edit-order-item") { openModal("orderItem", { index: target.dataset.index }); return; }
  if (action === "save-local-note") { saveDraftLocalNote(); return; }
  if (action === "send-to-delivery") { queueDraftDelivery(); return; }
  if (action === "qty") { changeQuantity(target.dataset.index, target.dataset.delta); return; }
  if (action === "remove-item") { const order = ensureDraft(); order.items.splice(Number(target.dataset.index), 1); persist(); render(); return; }
  if (action === "open-table") {
    const table = Number(target.dataset.table), existing = activeTableOrder(table);
    if (existing) editOrder(existing.id); else startOrder("Mesa", table);
    return;
  }
  if (action === "edit-order") { editOrder(target.dataset.orderId); return; }
  if (action === "view-order") { const order = state.orders.find(item => item.id === target.dataset.orderId); if (order) openModal("orderDetail", { order }); return; }
  if (action === "advance-delivery") {
    const order = state.orders.find(item => item.id === target.dataset.orderId); if (!order) return;
    if (order.deliveryFee == null) order.deliveryFee = num(state.business.deliveryFee ?? 6);
    const status = advanceOrder(order);
    persist(); render(); notify(`Pedido ${order.id}: ${status}.`); return;
  }
  if (action === "cancel-draft") { openModal("confirmClear"); return; }
  if (action === "confirm-cancel-draft") { state.draftOrder = null; state.editOrderId = null; persist(); ui.modal = null; ui.view = "home"; render(); notify("Pedido cancelado."); return; }
  if (action === "save-draft") { persist(); ui.view = "home"; render(); notify("Pedido salvo para continuar depois."); return; }
  if (action === "print-order") { window.print(); return; }
  if (action === "discount") { openModal("discount"); return; }
  if (action === "new-expense") { openModal("movement", { kind: "Despesa" }); return; }
  if (action === "new-income") { openModal("movement", { kind: "Receita" }); return; }
  if (action === "user-menu") { openModal("operator"); return; }
  if (action === "switch-business") { ui.settingsTab = "Estabelecimento"; setView("settings"); return; }
  if (action === "help") { notify("Atalhos: F2 caixa · F3 mesas · F5 pedido no caixa · F11 clientes"); return; }
  if (action === "notifications") { notify("Não há novas notificações."); return; }
  if (action === "refresh") { persist(); render(); notify("Dados atualizados."); return; }
  if (action === "submit-modal-form") { submitModalForm(); return; }
});

ROOT.addEventListener("submit", event => {
  const form = event.target.closest("form[data-form]"); if (!form) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  if (handleAutomationSubmit(form, data, event.submitter)) return;
  if (form.dataset.form === "ads-manual-lead") {
    state.adsLeads ||= [];
    const createdAt=nowIso();
    state.adsLeads.unshift({ id: makeId(), contact: String(data.contact || "").trim(), origin: data.origin, platform: String(data.platform || "").trim(), campaign: String(data.campaign || "").trim(), reason: "Registrado manualmente", confidence: 1, createdAt: createdAt, stage: "Novo contato", originManual: true, adsOrders: 0, revenue: 0, stageHistory: [{ stage: "Novo contato", changedAt: createdAt }] });
    persist(); render(); notify("Contato registrado manualmente no funil."); return;
  }
  if (form.dataset.form === "driver-assignment") {
    const order = state.orders.find(item => String(item.id) === String(data.orderId));
    const registered = mineiroDriverRegistry.find(d=>d.id===String(data.driverId||""));
    const driverName = registered?.name;
    if (!order || !registered || !driverName) return notify("Selecione um entregador cadastrado.", "error");
    const previous = String(order.driverName || "").trim();
    if (previous !== driverName) {
      order.handoffHistory ||= [];
      if (previous) order.handoffHistory.push({ from: previous, to: driverName, changedAt: nowIso() });
      order.driverName = driverName; order.assignedAt = nowIso();
    }
    order.driverId=registered.id; if(!order.assignedAt)order.assignedAt=nowIso();
    persist(); ui.modal = null; render(); notify(previous ? "Entrega transferida." : "Entregador atribuído."); return;
  }
  if (form.dataset.form === "order-item") {
    const item = state.draftOrder?.items?.[Number(data.index)];
    if (!item) return notify("O item não foi encontrado no pedido.", "error");
    const price = Number(data.price), quantity = Math.floor(Number(data.quantity));
    if (!String(data.name || "").trim() || !Number.isFinite(price) || price < 0 || !Number.isInteger(quantity) || quantity < 1) return notify("Confira nome, preço e quantidade do produto.", "error");
    item.name = String(data.name).trim(); item.price = price; item.qty = quantity; item.note = String(data.note || "").trim();
    const openOrder = state.orders.find(o => o.id === state.editOrderId && !["Concluído", "Cancelado"].includes(o.status));
    if (openOrder) openOrder.items = state.draftOrder.items.map(line => ({ ...line }));
    persist(); ui.modal = null; render(); notify("Produto do pedido atualizado."); return;
  }
  if (form.dataset.form === "ads-expense") {
    const amount = Number(data.amount);
    if (!Number.isFinite(amount) || amount <= 0) return notify("Informe o gasto real de Ads.", "error");
    const spentDate = parseLocalDate(data.date);
    spentDate.setHours(12, 0, 0, 0);
    state.adsExpenses ||= [];
    state.adsExpenses.unshift({ id: makeId(), platform: String(data.platform || "").trim().slice(0, 60), campaign: String(data.campaign || "").trim().slice(0, 120), amount, spentAt: spentDate.toISOString() });
    persist(); render(); notify("Gasto de Ads registrado."); return;
  }
  if (form.dataset.form === "scheduled") {
    const scheduledAt = new Date(`${data.date}T${data.time}`);
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() - 60000) return notify("Escolha uma data e horário futuros.", "error");
    state.scheduledOrders ||= [];
    state.scheduledOrders.unshift({ id: makeId(), customerId: data.customerId || null, type: data.type, scheduledAt: scheduledAt.toISOString(), notes: data.notes.trim(), status: "Agendado", createdAt: nowIso() });
    persist(); ui.modal = null; render(); notify("Pedido agendado."); return;
  }
  if (form.dataset.form === "coupon") {
    state.coupons ||= [];
    const code = data.code.trim().toUpperCase();
    const value = num(data.value);
    if (state.coupons.some(coupon => coupon.code.toUpperCase() === code)) return notify("Este código de cupom já existe.", "error");
    if (!code || value <= 0 || data.discountType === "percent" && value > 100) return notify("Confira o código e o valor do desconto.", "error");
    state.coupons.unshift({ id: makeId(), code, discountType: data.discountType, value, validUntil: data.validUntil || "", active: true, uses: 0, createdAt: nowIso() });
    persist(); ui.modal = null; render(); notify("Cupom cadastrado."); return;
  }
  if (form.dataset.form === "apply-coupon") {
    const order = ensureDraft();
    if (!order.items.length) return notify("Adicione produtos antes de aplicar um cupom.", "error");
    const coupon = (state.coupons || []).find(item => item.id === data.couponId && item.active && (!item.validUntil || item.validUntil >= localDateKey(new Date())));
    if (!coupon) return notify("Cupom indisponível ou fora da validade.", "error");
    const previousCoupon = (state.coupons || []).find(item => item.code === order.couponCode);
    if (previousCoupon && previousCoupon.id !== coupon.id) previousCoupon.uses = Math.max(0, num(previousCoupon.uses) - 1);
    const subtotal = orderSubtotal(order);
    const discount = coupon.discountType === "percent" ? subtotal * num(coupon.value) / 100 : num(coupon.value);
    order.discount = Math.min(subtotal, discount); order.couponCode = coupon.code;
    if (previousCoupon?.id !== coupon.id) coupon.uses = num(coupon.uses) + 1;
    persist(); ui.modal = null; render(); notify(`Cupom ${coupon.code} aplicado.`); return;
  }
  if (form.dataset.form === "customer") {
    const customer = { id: data.id || makeId(), name: data.name.trim(), phone: String(data.phone || "").trim(), address: data.address.trim(), notes: data.notes.trim(), createdAt: data.id ? getCustomer(data.id)?.createdAt || nowIso() : nowIso() };
    if (data.id) state.customers = state.customers.map(item => item.id === data.id ? customer : item); else state.customers.unshift(customer);
    if (ui.modal?.type === "customer" && ui.modal.data?.returnToPick) { ui.modal = { type: "pickCustomer", data: { returnToPayment: Boolean(ui.modal.data.returnToPayment) } }; }
    else { ui.modal = null; if (ui.view === "pdv" && !state.draftOrder?.customerId) { state.draftOrder.customerId = customer.id; } }
    persist(); render(); notify(data.id ? "Cadastro do cliente atualizado." : "Cliente cadastrado."); return;
  }
  if (form.dataset.form === "product") {
    const product = { id: data.id || makeId(), name: data.name.trim(), category: data.category, price: num(data.price), stock: data.stock === "" ? null : num(data.stock), active: data.active === "true", description: data.description.trim() };
    if (data.id) state.products = state.products.map(item => item.id === data.id ? product : item); else state.products.unshift(product);
    persist(); ui.modal = null; render(); notify(data.id ? "Produto atualizado." : "Produto cadastrado."); return;
  }
  if (form.dataset.form === "open-cash") {
    const amount = num(data.amount);
    const openedAt = nowIso();
    state.cash = { ...state.cash, isOpen: true, openedAt, openingAmount: amount, movements: [...(state.cash.movements || []), { id: makeId(), type: "abertura", method: "Dinheiro", amount, description: data.description || "Fundo de caixa", createdAt: openedAt }] };
    persist(); ui.modal = null; render(); notify("Caixa aberto."); return;
  }
  if (form.dataset.form === "receivable-payment") {
    const receivable = state.receivables.find(item => item.id === data.receivableId);
    if (!receivable) return notify("Conta a receber não encontrada.", "error");
    const amount = num(data.amount);
    if (amount <= 0 || amount - num(receivable.balance) > 0.001) return notify("O valor precisa ser maior que zero e não pode exceder o saldo.", "error");
    if (data.method === "Dinheiro" && !state.cash.isOpen) return notify("Abra o caixa para registrar recebimento em dinheiro.", "error");
    const receivedAt = nowIso();
    receivable.paidAmount = num(receivable.paidAmount) + amount;
    receivable.balance = Math.max(0, num(receivable.amount) - receivable.paidAmount);
    receivable.status = receivable.balance <= 0.001 ? "Quitado" : "Parcial";
    state.financeMovements.unshift({ id: makeId(), kind: "Recebimento de fiado", category: "Contas a receber", description: `${customerName(receivable.customerId)} · Pedido ${receivable.orderId}`, amount, date: receivedAt, method: data.method, receivableId: receivable.id });
    if (data.method === "Dinheiro") state.cash.movements.push({ id: makeId(), type: "venda", method: "Dinheiro", amount, description: `Recebimento de fiado · Pedido ${receivable.orderId}`, createdAt: receivedAt });
    persist(); ui.modal = null; render(); notify("Recebimento do fiado registrado."); return;
  }
  if (form.dataset.form === "movement") {
    const isFinance = ["Despesa", "Receita"].includes(data.kind);
    if (!isFinance && !state.cash.isOpen) return notify("Abra o caixa para registrar suprimento ou sangria.", "error");
    if (isFinance) state.financeMovements.unshift({ id: makeId(), kind: data.kind, category: data.category, description: data.description.trim(), amount: num(data.amount), date: nowIso(), method: data.method });
    else {
      const type = data.category === "Sangria" ? "sangria" : "suprimento";
      state.cash.movements.push({ id: makeId(), type, method: data.method, amount: num(data.amount), description: data.description.trim(), createdAt: nowIso() });
    }
    persist(); ui.modal = null; render(); notify("Movimentação registrada."); return;
  }
  if (form.dataset.form === "stock") {
    const product = getProduct(data.productId); if (!product) return;
    const quantity = num(data.quantity); const kind = data.kind;
    if (kind === "Saída" && num(product.stock) < quantity) return notify("A quantidade de saída é maior que o estoque disponível.", "error");
    product.stock = Math.max(0, num(product.stock) + (kind === "Entrada" ? quantity : -quantity));
    state.stockMovements.push({ id: makeId(), productId: product.id, kind, quantity, note: data.note.trim(), createdAt: nowIso() });
    persist(); ui.modal = null; render(); notify("Estoque atualizado."); return;
  }
  if (form.dataset.form === "business") {
    state.business = { ...state.business, name: data.name.trim(), phone: String(data.phone || "").trim(), cnpj: data.cnpj.trim(), address: data.address.trim(), deliveryFee: Math.max(0, num(data.deliveryFee)) };
    persist(); render(); notify("Dados do estabelecimento salvos."); return;
  }
  if (form.dataset.form === "operator") { state.operator = data.operator; persist(); ui.modal = null; render(); notify(`Operador alterado para ${state.operator}.`); return; }
  if (form.dataset.form === "discount") {
    const order = ensureDraft(); const amount = num(data.discount);
    if (data.discountType === "percent") order.discount = Math.min(orderTotal(order), orderTotal(order) * amount / 100); else order.discount = Math.min(orderTotal(order), amount);
    order.couponCode = "";
    persist(); ui.modal = null; render(); notify("Desconto aplicado ao pedido."); return;
  }
});

ROOT.addEventListener("input", event => {
  const form = event.target.form;
  if (form?.dataset.form === "auto-campaign" && ["message", "coupon"].includes(event.target.name)) {
    form.querySelector("[data-auto-preview]").textContent = automationMessagePreview(form.elements.message.value, "cliente", form.elements.coupon.value);
    form.querySelector("[data-auto-length]").textContent = form.elements.message.value.length + " caracteres";
  }
  const filter = event.target.dataset.filter;
  if (filter) {
    if (filter === "catalog" && ui.view === "pdv") {
      if (!String(ui.filters.catalog || "").trim() && event.target.value.trim()) ui.category = "Todas";
      ui.filters.catalog = event.target.value; ui.catalogSelected = 0;
      updatePdvCatalog(); return;
    }
    ui.filters[filter] = event.target.value;
    const position = event.target.selectionStart;
    render();
    const next = document.querySelector(`[data-filter="${filter}"]`);
    if (next) { next.focus(); try { next.setSelectionRange(position, position); } catch (_) {} }
    return;
  }
  if (event.target.id === "payment-amount" && ui.modal?.type === "payment") {
    ui.paymentAmount = event.target.value; ui.paymentManual = true;
    updatePdvPaymentLive();
  }
});
ROOT.addEventListener("change", async event => {
  const change = event.target.dataset.change;
  if (change === "payment-split-count" && ui.modal?.type === "payment") {
    const count = Number(event.target.value);
    const details = pdvPaymentDetails(ensureDraft());
    if (!Number.isInteger(count) || count < 1 || count > 20 || count > Math.max(1, details.due)) return;
    ui.paymentSplitCount = count; ui.paymentManual = false; ui.paymentAmount = "";
    render(); return;
  }
  if (change === "mineiro-brand-logo" || change === "mineiro-brand-attendant") {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) { notify("Selecione uma imagem PNG, JPG ou WebP de até 12 MB.", "error"); return; }
    try {
      const bitmap = await createImageBitmap(file);
      const max = change === "mineiro-brand-logo" ? 640 : 720;
      const ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio)); canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("Canvas indisponível");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
      const png = canvas.toDataURL("image/png");
      if (png.length > 1800000) throw Error("Imagem muito grande");
      state.business[change === "mineiro-brand-logo" ? "logoPng" : "attendantPng"] = png;
      persist(); render(); notify("Identidade visual atualizada.");
    } catch (_) { notify("Não foi possível processar a imagem. Escolha um arquivo menor.", "error"); }
    return;
  }
  if (handleAutomationChange(event.target)) return;
  if (change === "muse-followup-status") {
    const customer = getCustomer(event.target.dataset.customerId);
    if (customer) customer.museFollowupStatus = event.target.value;
    persist(); render(); return;
  }
  if (change === "delivery-driver-filter") { ui.filters.deliveryDriver = event.target.value; render(); return; }
  if (change === "driver-preview-select") { ui.driverPreviewId=event.target.value; render(); return; }
  if (change === "delivery-address") { const order=ensureDraft(); order.deliveryAddress=event.target.value; persist(); return; }
  if (change === "delivery-map-url") { const order=ensureDraft(); order.googleMapsUrl=event.target.value; persist(); return; }
  if (change === "ads-lead-origin") {
    const lead = state.adsLeads.find(item => item.id === event.target.dataset.leadId);
    if (lead && ["Ads", "Orgânico", "Incerto"].includes(event.target.value)) { lead.origin = event.target.value; lead.originManual = true; }
    persist(); render(); return;
  }
  if (change === "ads-lead-stage") {
    const lead = state.adsLeads.find(item => item.id === event.target.dataset.leadId);
    if (!lead || !FUNNEL_STAGES.includes(event.target.value)) return;
    lead.stage = event.target.value;
    lead.stageHistory ||= [];
    lead.stageHistory.push({ stage: lead.stage, changedAt: nowIso() });
    if (lead.stage === "Pedido confirmado") {
      lead.convertedAt = nowIso();
      if (lead.adsOrders == null) lead.adsOrders = 1;
    }
    persist(); render(); return;
  }
  if (change === "ads-lead-orders") {
    const lead = state.adsLeads.find(item => item.id === event.target.dataset.leadId);
    if (lead) lead.adsOrders = Math.max(0, Math.floor(Number(event.target.value) || 0));
    persist(); render(); return;
  }
  if (change === "ads-lead-revenue") {
    const lead = state.adsLeads.find(item => item.id === event.target.dataset.leadId);
    if (lead) lead.revenue = event.target.value === "" ? null : Math.max(0, Number(event.target.value) || 0);
    persist(); render(); return;
  }
  if (change === "finance-start-date") { ui.financeStartDate = event.target.value || localDateKey(new Date()); if (ui.financeStartDate > ui.financeEndDate) ui.financeEndDate = ui.financeStartDate; render(); return; }
  if (change === "finance-end-date") { ui.financeEndDate = event.target.value || localDateKey(new Date()); if (ui.financeEndDate < ui.financeStartDate) ui.financeStartDate = ui.financeEndDate; render(); return; }
  if (change === "order-type") {
    const order = ensureDraft(); order.type = event.target.value; order.channel = event.target.value === "Mesa" ? "Salão" : event.target.value;
    order.deliveryFee = event.target.value === "Delivery" ? num(state.business.deliveryFee ?? 6) : 0;
    if (event.target.value !== "Mesa") order.table = null;
    persist(); render(); return;
  }
  if (change === "draft-notes") { const order = ensureDraft(); order.notes = event.target.value; persist(); return; }
  if (event.target.dataset.change === "order-status-filter") {
    const status = event.target.value;
    document.querySelectorAll("tbody tr[data-action='view-order']").forEach(row => {
      const order = state.orders.find(item => item.id === row.dataset.orderId);
      row.style.display = status === "Todos" || order?.status === status ? "" : "none";
    });
  }
});

document.addEventListener("keydown", event => {
  if (handlePdvSearchKey(event)) return;
  if (ui.modal?.type === "payment" && event.target?.id === "payment-amount" && event.key === "Enter" && !event.isComposing) {
    event.preventDefault(); addPayment(); return;
  }
  if (event.key === "Escape" && ui.mobileNavOpen) { closeMobileNavigation(); return; }
  if (event.key === "Escape" && ui.modal) { ui.modal = null; render(); return; }
  if (ui.modal) return;
  if (event.key === "F2") { event.preventDefault(); openModal("cash"); }
  if (event.key === "F3") {
    event.preventDefault();
    if (ui.view === "pdv") document.querySelector('[data-filter="catalog"]')?.focus();
    else { ui.view = "tables"; render(); }
  }
  if (event.key === "F4" && ui.view !== "pdv") { event.preventDefault(); ui.view = "delivery"; render(); }
  if (event.key === "F5") { event.preventDefault(); if (ui.view !== "pdv") startOrder("Balcão"); else openDraftPayment(); }
  if (event.key === "F11") { event.preventDefault(); ui.view = "customers"; render(); }
});

initializeConsumerCloudState();
