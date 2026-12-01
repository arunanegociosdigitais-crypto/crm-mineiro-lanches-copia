(() => {
  const ORIGIN = window.location.origin;
  const pageWaiters = new Map();

  window.addEventListener("message", event => {
    if (event.source !== window || event.origin !== ORIGIN) return;
    const message = event.data || {};
    const waiter = pageWaiters.get(String(message.requestId || ""));
    if (!waiter) return;
    if (message.type === "CONSUMER_EXTENSION_DASHBOARD_DATA") waiter({ ok: true, data: message.payload || {} });
    if (message.type === "CONSUMER_EXTENSION_LEAD_STAGE_UPDATED") waiter({ ok: Boolean(message.ok) });
  });

  function postPage(type, fields) {
    window.postMessage(Object.assign({ type }, fields || {}), ORIGIN);
  }

  function sendStatus() {
    chrome.runtime.sendMessage({ type: "GET_PUBLIC_STATUS" }, response => {
      if (chrome.runtime.lastError) return postPage("CONSUMER_EXTENSION_STATUS", { status: null });
      postPage("CONSUMER_EXTENSION_STATUS", { status: response || null });
    });
  }

  function deliverToPage(capture, reply) {
    const id = String(capture?.captureId || "");
    if (!id) { if (reply) reply({ stored: false }); return; }
    let done = false;
    const finish = stored => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener("message", onAck);
      if (reply) reply({ stored });
    };
    const onAck = event => {
      if (event.source === window && event.origin === ORIGIN && event.data?.type === "CONSUMER_CAPTURE_STORED" && event.data.captureId === id) {
        chrome.runtime.sendMessage({ type: "CAPTURE_STORED", captureId: id });
        finish(true);
      }
    };
    const timer = setTimeout(() => finish(false), 8000);
    window.addEventListener("message", onAck);
    postPage("CONSUMER_ADS_LEAD", { capture });
  }

  function requestPage(type, fields, reply) {
    const requestId = "consumer-ext-" + Date.now() + "-" + Math.random().toString(16).slice(2);
    const timer = setTimeout(() => {
      pageWaiters.delete(requestId);
      reply({ ok: false, error: "Abra o CRM Hambúrgueria no mesmo perfil e tente atualizar novamente." });
    }, 8000);
    pageWaiters.set(requestId, result => {
      clearTimeout(timer);
      pageWaiters.delete(requestId);
      reply(result);
    });
    postPage(type, Object.assign({ requestId }, fields || {}));
  }

  window.addEventListener("message", event => {
    if (event.source !== window || event.origin !== ORIGIN) return;
    const message = event.data || {};
    if (message.type === "CONSUMER_EXTENSION_PING") sendStatus();
    if (message.type === "CONSUMER_AI_SETTINGS_REQUEST") {
      chrome.runtime.sendMessage({ type: "GET_CRM_AI_SETTINGS" }, response => {
        if (chrome.runtime.lastError) return postPage("CONSUMER_AI_SETTINGS_DATA", { settings: null, error: "Extensão indisponível neste Chrome." });
        postPage("CONSUMER_AI_SETTINGS_DATA", { settings: response || null });
      });
    }
    if (message.type === "CONSUMER_AI_SETTINGS_ACTION") {
      const action = String(message.action || "");
      chrome.runtime.sendMessage({ type: "APPLY_CRM_AI_ACTION", action, id: String(message.id || ""), enabled: Boolean(message.enabled), key: message.key || null }, response => {
        if (chrome.runtime.lastError) return postPage("CONSUMER_AI_SETTINGS_RESULT", { ok: false, action, error: "A extensão não respondeu. Recarregue o CRM e tente novamente." });
        postPage("CONSUMER_AI_SETTINGS_RESULT", Object.assign({ action }, response || { ok: false, error: "Não foi possível atualizar a Central de IA." }));
      });
    }
    if (message.type === "CONSUMER_OPEN_IA_SETTINGS") {
      chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" }, response => {
        postPage("CONSUMER_EXTENSION_OPTIONS_OPENED", { ok: Boolean(response?.ok) });
      });
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === "CONSUMER_CAPTURE") {
      deliverToPage(message.capture, sendResponse);
      return true;
    }
    if (message?.type === "GET_EXTENSION_DASHBOARD_DATA") {
      requestPage("CONSUMER_EXTENSION_DASHBOARD_REQUEST", {}, sendResponse);
      return true;
    }
    if (message?.type === "UPDATE_EXTENSION_LEAD_STAGE") {
      requestPage("CONSUMER_EXTENSION_LEAD_STAGE_UPDATE", {
        leadId: String(message.leadId || ""),
        stage: String(message.stage || "")
      }, sendResponse);
      return true;
    }
    return false;
  });

  function flushPending() {
    chrome.runtime.sendMessage({ type: "GET_PENDING_CAPTURES" }, response => {
      (response?.captures || []).forEach(capture => deliverToPage(capture));
    });
  }

  sendStatus();
  flushPending();
})();
