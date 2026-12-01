const stages = ["Novo contato", "Qualificado", "Pedido confirmado", "Perdido"];
let latestData = null;
let inactivityDays = 30;
let latestOffline = false;

function text(value) {
  return String(value || "").replace(/[&<>"']/g, function (character) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
  });
}
function message(type, payload) {
  return new Promise(function (resolve) {
    chrome.runtime.sendMessage(Object.assign({ type: type }, payload || {}), function (response) {
      if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
      else resolve(response || { ok: false, error: "Sem resposta do CRM Hambúrgueria." });
    });
  });
}
function date(value) {
  if (!value) return "Sem data";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Sem data" : new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(parsed);
}
function relativeDays(value) {
  if (!Number.isFinite(Number(value))) return "Sem compra registrada";
  return Number(value) === 0 ? "Hoje" : "Há " + Number(value) + " dias";
}
function money(value, known) {
  if (!known) return "Não preenchido";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);
}
function setStatus(value, type) {
  const node = document.querySelector("#status");
  node.className = "status" + (type ? " " + type : "");
  node.textContent = value;
}
function renderSummary(data) {
  const leads = data.leads || [];
  const customers = data.customers || [];
  const repeats = customers.filter(function (item) { return item.completedOrders >= 2; });
  const inactive = customers.filter(function (item) { return Number(item.daysSincePurchase) >= inactivityDays; });
  const ads = leads.filter(function (item) { return item.origin === "Ads"; }).length;
  const conversions = leads.filter(function (item) { return item.origin === "Ads" && item.stage === "Pedido confirmado"; }).length;
  document.querySelector("#summary").innerHTML =
    '<article><span>Contatos no funil</span><strong>' + leads.length + '</strong><small>Classificados pela extensão</small></article>' +
    '<article><span>Conversas com origem Ads</span><strong>' + ads + '</strong><small>Registros classificados pela extensão</small></article>' +
    '<article><span>Conversões Ads</span><strong>' + conversions + '</strong><small>Etapa “Pedido confirmado”</small></article>' +
    '<article><span>Clientes recorrentes</span><strong>' + repeats.length + '</strong><small>Dois ou mais pedidos concluídos</small></article>';
  const adsSummary = data.adsSummary || {};
  document.querySelector("#ads-result").innerHTML =
    '<article><span>Conversas Ads</span><strong>' + Number(adsSummary.messages || 0) + '</strong><small>Classificadas pela extensão</small></article>' +
    '<article><span>Pedidos Ads</span><strong>' + Number(adsSummary.orders || 0) + '</strong><small>Confirmados manualmente no funil</small></article>' +
    '<article><span>Faturamento Ads</span><strong>' + text(money(adsSummary.revenue, adsSummary.revenueKnown)) + '</strong><small>Valor manual; pode estar parcial</small></article>' +
    '<article><span>Valor gasto</span><strong>' + text(money(adsSummary.spend, adsSummary.spendKnown)) + '</strong><small>Lançado manualmente no CRM</small></article>' +
    '<article><span>Lucro de Ads</span><strong>' + text(money(adsSummary.profit, adsSummary.profit != null)) + '</strong><small>Faturamento menos gastos</small></article>';
}
function renderFunnel(data) {
  const leads = data.leads || [];
  document.querySelector("#funnel").innerHTML = stages.map(function (stage) {
    const items = leads.filter(function (lead) { return lead.stage === stage; });
    const cards = items.map(function (lead) {
      const originClass = lead.origin === "Orgânico" ? "organic" : lead.origin === "Incerto" ? "uncertain" : "";
      const detail = [lead.platform, lead.campaign].filter(Boolean).join(" · ");
      const options = stages.map(function (item) { return '<option value="' + text(item) + '"' + (item === stage ? " selected" : "") + '>' + text(item) + '</option>'; }).join("");
      return '<article class="lead"><strong>' + text(lead.contact || "Contato sem identificação") + '</strong><span class="origin ' + originClass + '">' + text(lead.origin) + '</span>' +
        '<span class="lead-meta">' + text(date(lead.createdAt)) + ' · Confiança ' + Math.round(Number(lead.confidence || 0) * 100) + '%</span>' +
        (detail ? '<span class="lead-detail">' + text(detail) + '</span>' : "") +
        '<label class="lead-meta">Etapa<select data-lead-id="' + text(lead.id) + '">' + options + '</select></label></article>';
    }).join("");
    return '<section class="stage"><header>' + text(stage) + '<span>' + items.length + '</span></header>' + (cards || '<div class="empty">Nenhuma conversa nesta etapa.</div>') + '</section>';
  }).join("");
}
function renderCustomers(data) {
  const customers = data.customers || [];
  const repeats = customers.filter(function (item) { return item.completedOrders >= 2; })
    .sort(function (a, b) { return b.completedOrders - a.completedOrders || Number(b.daysSincePurchase) - Number(a.daysSincePurchase); });
  const inactive = customers.filter(function (item) { return Number(item.daysSincePurchase) >= inactivityDays; })
    .sort(function (a, b) { return Number(b.daysSincePurchase) - Number(a.daysSincePurchase); });
  const rows = function (items) {
    return items.slice(0, 50).map(function (item) {
      return '<div class="customer-row"><div><strong>' + text(item.name) + '</strong><span>' + text(item.phone || "Telefone não cadastrado") + '</span></div>' +
        '<div><strong>' + Number(item.completedOrders) + ' pedidos</strong><span>Concluídos no CRM</span></div>' +
        '<div><strong>' + text(relativeDays(item.daysSincePurchase)) + '</strong><span>Última compra: ' + text(date(item.lastPurchaseAt)) + '</span></div>' +
        '<div><strong class="days">' + Number(item.daysSincePurchase) + ' dias</strong><span>Desde a última compra</span></div></div>';
    }).join("");
  };
  document.querySelector("#repeat-customers").innerHTML = repeats.length ? rows(repeats) : '<div class="empty">Ainda não há clientes com mais de um pedido concluído no histórico carregado.</div>';
  document.querySelector("#inactive-customers").innerHTML = inactive.length ? rows(inactive) : '<div class="empty">Nenhum cliente passou de ' + inactivityDays + ' dias sem comprar.</div>';
  return { repeats: repeats.length, inactive: inactive.length };
}
function render(data, offline) {
  latestData = data;
  latestOffline = Boolean(offline);
  renderSummary(data);
  renderFunnel(data);
  const result = renderCustomers(data);
  const stamp = data.generatedAt ? date(data.generatedAt) + " às " + new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(data.generatedAt)) : "horário indisponível";
  setStatus((offline ? "Última sincronização " : "Sincronizado em ") + stamp + " · " + result.inactive + " clientes sem compra há " + inactivityDays + "+ dias.", offline ? "offline" : "");
}
async function refresh() {
  const button = document.querySelector("#refresh");
  button.disabled = true;
  setStatus("Atualizando dados do CRM...");
  const response = await message("GET_CONSUMER_DASHBOARD_DATA");
  button.disabled = false;
  if (!response.ok || !response.data) {
    setStatus(response.error || "Não foi possível sincronizar. Abra o CRM no mesmo perfil do Chrome.", "error");
    return;
  }
  render(response.data, Boolean(response.offline));
  const analysis = await message("GET_ANALYSIS_STATUS");
  if (analysis?.message && ["error", "pending", "success", "analyzing"].includes(analysis.state)) {
    setStatus(analysis.message, analysis.state === "error" ? "error" : analysis.state === "pending" ? "offline" : "");
  }
}
document.querySelector("#refresh").addEventListener("click", refresh);
document.querySelector("#open-consumer").addEventListener("click", function () {
  chrome.tabs.create({ url: "https://crm-hamburgueria.veromedigital.chatgpt.site/" });
});
document.querySelector("#inactive-days").addEventListener("change", function (event) {
  inactivityDays = Number(event.target.value) || 30;
  if (latestData) render(latestData, latestOffline);
});
document.querySelector("#funnel").addEventListener("change", async function (event) {
  const leadId = event.target.dataset.leadId;
  if (!leadId) return;
  const response = await message("UPDATE_CONSUMER_LEAD_STAGE", { leadId: leadId, stage: event.target.value });
  if (!response.ok) {
    setStatus(response.error || "Não foi possível atualizar a etapa.", "error");
    return;
  }
  await refresh();
});
refresh();
