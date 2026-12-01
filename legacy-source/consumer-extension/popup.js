function send(type, payload) {
  return new Promise(resolve => chrome.runtime.sendMessage(Object.assign({ type }, payload || {}), response => {
    if (chrome.runtime.lastError) return resolve({ ok: false, error: chrome.runtime.lastError.message });
    resolve(response || {});
  }));
}
function statusText(analysis) {
  const labels = { analyzing: "Analisando conversa…", pending: "Classificação pronta; aguardando sincronização", success: "Análise concluída", error: "Análise não concluída" };
  return analysis && labels[analysis.state] ? labels[analysis.state] : "Pronta para analisar";
}
async function refreshStatus() {
  const data = await send("GET_OPTIONS_DATA");
  const analysis = await send("GET_ANALYSIS_STATUS");
  const active = (data.keys || []).find(item => item.active);
  document.querySelector("#status").textContent = statusText(analysis);
  document.querySelector("#key-info").textContent = active ? active.provider + " · " + active.label + " · •••• " + active.last4 : "Nenhuma chave configurada no CRM";
  document.querySelector("#scan").disabled = !active;
  document.querySelector("#message").textContent = analysis?.message || (active ? "Abra uma conversa no WhatsApp Web para analisar." : "Cadastre uma chave Gemini na Central de IA do CRM.");
  document.querySelector("#status").className = "status" + (analysis?.state === "error" ? " error" : analysis?.state === "success" ? " success" : analysis?.state === "analyzing" || analysis?.state === "pending" ? " pending" : "");
}
async function load() { await refreshStatus(); }
document.querySelector("#scan").addEventListener("click", async () => {
  const message = document.querySelector("#message");
  const status = document.querySelector("#status");
  message.textContent = "Aguardando resposta da IA…";
  status.textContent = "Solicitando análise…";
  const startedAt = Date.now();
  const result = await send("SCAN_NOW");
  if (!result.ok) {
    message.textContent = result.error || "Não foi possível iniciar a análise.";
    status.textContent = "Não iniciou";
    status.className = "status error";
    return;
  }
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 500));
    const latest = await send("GET_ANALYSIS_STATUS");
    const timestamp = Date.parse(latest?.at || "") || 0;
    if (timestamp >= startedAt && latest?.state !== "analyzing" && latest?.state !== "idle") {
      message.textContent = latest.message || "Confira Ads + Funil no CRM.";
      status.textContent = statusText(latest);
      status.className = "status" + (latest.state === "success" ? " success" : latest.state === "pending" ? " pending" : " error");
      return;
    }
  }
  message.textContent = "A análise ainda está em andamento. Deixe o WhatsApp Web aberto e confira o Ads + Funil no CRM.";
  status.textContent = "Aguardando resposta…";
  status.className = "status pending";
});
document.querySelector("#options").addEventListener("click", () => chrome.runtime.openOptionsPage());
setInterval(refreshStatus, 1800);
document.querySelector("#dashboard").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") }));
load();
