const $ = selector => document.querySelector(selector);
let snapshot = { keys: [], activeKeyId: "", autoAnalyze: true, usage: {}, errors: [] };
let toastTimer = 0;

function send(type, payload) {
  return new Promise(resolve => {
    chrome.runtime.sendMessage(Object.assign({ type }, payload || {}), response => {
      if (chrome.runtime.lastError) return resolve({ ok: false, error: chrome.runtime.lastError.message });
      resolve(response || {});
    });
  });
}
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2500);
}
function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}
function renderKeys() {
  const list = $("#key-list");
  list.replaceChildren();
  $("#key-count").textContent = String(snapshot.keys.length);
  if (!snapshot.keys.length) {
    list.append(node("div", "empty", "Nenhuma chave cadastrada. Adicione uma chave Gemini no formulário abaixo."));
    return;
  }
  snapshot.keys.forEach(key => {
    const row = node("div", "key-row" + (key.active ? " active" : ""));
    const info = node("div");
    const title = node("div", "key-title");
    title.append(node("span", "", key.label));
    if (key.active) title.append(node("span", "badge active-badge", "Ativa"));
    info.append(title);
    info.append(node("div", "key-sub", (key.provider === "gemini" ? "Gemini" : "API compatível") + " · •••• " + key.last4 + (key.model ? " · " + key.model : "")));
    const usage = snapshot.usage[key.id] || {};
    const stats = node("div", "key-sub", (usage.requests || 0) + " chamadas · " + (usage.inputTokens || 0) + " tokens de entrada · " + (usage.outputTokens || 0) + " de saída");
    const status = node("div", "key-sub", usage.lastStatus || "Ainda não usada");
    row.append(info, stats, status);
    const actions = node("div", "key-actions");
    if (!key.active) {
      const activate = node("button", "button small", "Usar esta");
      activate.type = "button";
      activate.addEventListener("click", async () => {
        const result = await send("SET_ACTIVE_KEY", { id: key.id });
        if (result.ok) { showToast("Chave ativa alterada."); await refresh(); }
      });
      actions.append(activate);
    }
    const remove = node("button", "button small danger", "Remover");
    remove.type = "button";
    remove.addEventListener("click", async () => {
      if (!confirm("Remover esta chave da extensão?")) return;
      const result = await send("REMOVE_KEY", { id: key.id });
      if (result.ok) { showToast("Chave removida."); await refresh(); }
    });
    actions.append(remove);
    row.append(actions);
    list.append(row);
  });
}
function renderUsage() {
  const list = $("#usage-list");
  list.replaceChildren();
  snapshot.keys.forEach(key => {
    const usage = snapshot.usage[key.id] || {};
    const card = node("div", "usage-card");
    card.append(node("strong", "", key.label));
    card.append(node("span", "", "Chamadas: " + (usage.requests || 0) + " · erros: " + (usage.errors || 0)));
    card.append(node("span", "", "Tokens registrados: " + ((usage.inputTokens || 0) + (usage.outputTokens || 0))));
    if (usage.lastUsed) card.append(node("span", "", "Último uso: " + new Date(usage.lastUsed).toLocaleString("pt-BR") + " · " + (usage.lastStatus || "")));
    list.append(card);
  });
  if (!snapshot.keys.length) list.append(node("div", "empty", "O uso aparecerá depois da primeira análise."));
  const errors = $("#error-list");
  errors.replaceChildren();
  (snapshot.errors || []).slice(0, 10).forEach(item => {
    errors.append(node("div", "error-row", new Date(item.at).toLocaleString("pt-BR") + " · " + item.provider + " · " + item.alias + " · " + item.status));
  });
  if (!(snapshot.errors || []).length) errors.append(node("div", "key-sub", "Nenhum erro registrado."));
}
async function refresh() {
  const data = await send("GET_OPTIONS_DATA");
  if (data.keys) snapshot = data;
  renderKeys();
  renderUsage();
  $("#auto-analyze").checked = snapshot.autoAnalyze !== false;
}

$("#provider").addEventListener("change", () => {
  const compatible = $("#provider").value === "openai-compatible";
  $("#url-wrap").hidden = !compatible;
  $("#base-url").required = compatible;
  $("#base-url").value = compatible ? ($("#base-url").value || "https://api.openai.com/v1") : "";
  $("#model").value = compatible ? "" : "gemini-3.8-flash";
  $("#model").required = true;
});
$("#key-form").addEventListener("submit", async event => {
  event.preventDefault();
  const status = $("#form-status");
  status.textContent = "Salvando...";
  const provider = $("#provider").value;
  const apiKey = $("#api-key").value.trim();
  let baseUrl = $("#base-url").value.trim();
  if (provider === "openai-compatible") {
    let parsed;
    try { parsed = new URL(baseUrl); } catch (_) { status.textContent = "Informe uma URL HTTPS válida."; return; }
    if (parsed.protocol !== "https:") { status.textContent = "A URL precisa usar HTTPS."; return; }
    baseUrl = parsed.toString();
    const granted = await chrome.permissions.request({ origins: [parsed.origin + "/*"] });
    if (!granted) { status.textContent = "Permissão do domínio não concedida."; return; }
  }
  const result = await send("ADD_KEY", {
    key: {
      provider,
      key: apiKey,
      label: $("#label").value.trim(),
      model: $("#model").value.trim(),
      baseUrl
    }
  });
  $("#api-key").value = "";
  if (!result.ok) { status.textContent = result.error || "Não foi possível salvar a chave."; return; }
  status.textContent = "Chave salva. A chave completa não será exibida novamente.";
  $("#label").value = "";
  showToast("Chave adicionada.");
  await refresh();
});
$("#auto-analyze").addEventListener("change", async event => {
  const result = await send("SET_AUTO_ANALYZE", { enabled: event.target.checked });
  if (result.ok) showToast(event.target.checked ? "Leitura automática ativada." : "Leitura automática pausada.");
});
$("#clear-errors").addEventListener("click", async () => {
  await send("CLEAR_ERRORS");
  showToast("Registros de erro limpos.");
  await refresh();
});
refresh();
