(() => {
  let scanTimer = 0;
  let lastHash = "";
  let running = false;

  function visible(element) {
    return element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";
  }

  function chatSnapshot() {
    const panel = document.querySelector("#main");
    if (!panel) return null;
    const titleNode = panel.querySelector("header span[title], header [data-testid='conversation-info-header-chat-title'], header [data-testid='conversation-info-header-chat-title-container'] span");
    const title = (titleNode?.getAttribute("title") || titleNode?.innerText || "").trim().slice(0, 100);
    const messages = Array.from(panel.querySelectorAll(".message-in, .message-out"))
      .filter(visible)
      .map(node => {
        const parts = Array.from(node.querySelectorAll(".selectable-text")).map(part => (part.innerText || "").trim()).filter(Boolean);
        const text = parts.join(" ").replace(/\s+/g, " ").slice(0, 500);
        return text ? { role: node.classList.contains("message-in") ? "cliente" : "empresa", text } : null;
      })
      .filter(Boolean)
      .slice(-20);
    if (!messages.length) return null;
    return { title, messages };
  }

  async function digest(value) {
    const result = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(result)).map(byte => byte.toString(16).padStart(2, "0")).join("").slice(0, 32);
  }

  function scan(manual) {
    if (running) return;
    running = true;
    (async () => {
      const chat = chatSnapshot();
      if (!chat) {
        if (manual) chrome.runtime.sendMessage({ type: "WHATSAPP_SCAN_NOTICE", message: "Abra uma conversa do WhatsApp Web com mensagens visíveis." });
        return;
      }
      if (!manual && !chat.messages.some(message => message.role === "cliente")) return;
      if (manual && !chat.messages.length) {
        chrome.runtime.sendMessage({ type: "WHATSAPP_SCAN_NOTICE", message: "Não encontrei mensagens visíveis nesta conversa." });
        return;
      }
      const signature = await digest(chat.title + "\n" + chat.messages.map(item => item.role + ":" + item.text).join("\n"));
      if (!manual && signature === lastHash) return;
      const config = await chrome.runtime.sendMessage({ type: "GET_SCAN_CONFIG" }).catch(() => null);
      if (!config?.autoAnalyze && !manual) return;
      lastHash = signature;
      await chrome.runtime.sendMessage({
        type: "VISIBLE_WHATSAPP_CHAT",
        chat: { title: chat.title, messages: chat.messages, fingerprint: signature },
        manual: Boolean(manual)
      }).catch(() => null);
    })().finally(() => { running = false; });
  }

  function schedule(manual) {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => scan(Boolean(manual)), manual ? 40 : 1800);
  }

  chrome.runtime.onMessage.addListener(message => {
    if (message?.type === "SCAN_NOW") schedule(true);
  });

  new MutationObserver(() => schedule(false)).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  schedule(false);
})();
