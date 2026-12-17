import { supabase } from "@/integrations/supabase/client";
import { saveCrmStateWithDeliveryPush } from "@/lib/delivery-push.functions";
import type { Json } from "@/integrations/supabase/types";

/**
 * Boots the original CRM (plain scripts in public/legacy) inside this app.
 * The old server answered GET/PUT /api/state; here those calls go to Lovable Cloud.
 */
const BACKUP_PATH = "consumer-backup-2026-11-29.json";
const SCRIPTS = ["crm-icons.js", "automacao.js", "cardapio-mineiro.js", "app.js", "analytics.js"];

let booted = false;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

async function handleState(init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  if (method === "GET") {
    const { data, error } = await supabase
      .from("crm_state")
      .select("state, revision, saved_at")
      .eq("id", 1)
      .maybeSingle();
    if (error) return jsonResponse({ error: "Não foi possível carregar os dados salvos." }, 503);
    if (!data) return jsonResponse({ state: null, revision: 0, savedAt: null });
    return jsonResponse({ state: data.state, revision: data.revision, savedAt: data.saved_at });
  }
  if (method !== "PUT") return jsonResponse({ error: "Método não permitido." }, 405);
  let input: { expectedRevision?: unknown; state?: unknown };
  try {
    input = JSON.parse(String(init?.body ?? ""));
  } catch {
    return jsonResponse({ error: "Dados inválidos." }, 400);
  }
  const expected = Number(input.expectedRevision);
  if (!Number.isSafeInteger(expected) || expected < 0) return jsonResponse({ error: "Revisão inválida." }, 400);
  try {
    const data=await saveCrmStateWithDeliveryPush({data:{expectedRevision:expected,state:input.state as Json}});
    const result=data as {status?:number};
    return jsonResponse(result,Number(result.status)||200);
  } catch {
    return jsonResponse({error:"Não foi possível salvar os dados."},503);
  }
}

function installStateBridge() {
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const path = new URL(url, window.location.origin);
    if (path.origin === window.location.origin && path.pathname === "/api/state") return handleState(init);
    return original(input, init);
  };
}

function loadScript(name: string) {
  return new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = "/legacy/" + name + (name === "app.js" ? "?v=mineiro-logo-transparent-20261216" : name === "automacao.js" ? "?v=wa-capture-only-20261202" : "");
    el.async = false;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("Falha ao carregar " + name));
    document.body.appendChild(el);
  });
}

export async function bootLegacyCrm() {
  if (booted) return;
  booted = true;
  const { data: file } = await supabase.storage.from("crm-private").download(BACKUP_PATH);
  if (file) {
    try {
      (window as unknown as { CONSUMER_BACKUP_IMPORT: unknown }).CONSUMER_BACKUP_IMPORT = JSON.parse(await file.text());
    } catch {
      /* the CRM runs without the backup when it cannot be read */
    }
  }
  installStateBridge();
  for (const name of SCRIPTS) await loadScript(name);
}
