import { createFileRoute } from "@tanstack/react-router";
import { verifyWebhookRequest } from "@lovable.dev/webhooks-js";
import { stampMineiroInbox } from "@/lib/mineiro-inbox.server.mjs";

export const Route = createFileRoute("/api/public/whatsapp/webhook")({
  server: { handlers: {
    POST: async ({ request }) => {
      const secret = process.env["WHATSAPP_API_KEY"];
      if (!secret) return new Response("Not configured", { status: 503 });
      const delivery = request.headers.get("x-lovable-delivery");
      const event = request.headers.get("x-lovable-event");
      if (!delivery || !event || !event.startsWith("whatsapp.")) return new Response("Invalid event", { status: 400 });
      let payload: unknown;
      try {
        ({ payload } = await verifyWebhookRequest({ req: request, secret, maxBodyBytes: 4 * 1024 * 1024 }));
      } catch { return new Response("Invalid signature", { status: 401 }); }
      // Only authenticated native connector events reach the database.
      // Retry the compare-and-swap on concurrent CRM saves, never overwrite a newer revision.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { applyWhatsAppEvents } = await import("@/lib/whatsapp-incoming.server.mjs");
      for (let attempt = 0; attempt < 5; attempt++) {
        const previous = await supabaseAdmin.from("crm_state").select("state,revision").eq("id",1).maybeSingle();
        if (previous.error || !previous.data) return new Response("CRM unavailable", { status: 503 });
        let result;
        try { result = applyWhatsAppEvents(previous.data.state, payload, new Date().toISOString()); }
        catch { return new Response("Unsupported payload or CRM unavailable", { status: 422 }); }
        if (!result.changed) return new Response("ok");
        const saved = await supabaseAdmin.from("crm_state").update({
          state: stampMineiroInbox(result.state, result.count, previous.data.revision + 1),
          revision: previous.data.revision + 1, saved_at: new Date().toISOString()
        }).eq("id",1).eq("revision",previous.data.revision).select("revision").maybeSingle();
        if (saved.error) return new Response("Storage failed", { status: 503 });
        if (saved.data) return new Response("ok");
      }
      return new Response("Concurrent update; retry delivery", { status: 503 });
    }
  }}
});
