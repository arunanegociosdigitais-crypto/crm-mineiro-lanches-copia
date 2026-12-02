import { createFileRoute } from "@tanstack/react-router";
import { createHash, timingSafeEqual } from "node:crypto";
import { mineiroInboxPage } from "@/lib/mineiro-inbox.server.mjs";

const apiHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const hash = (s: string) => createHash("sha256").update(s).digest();
const unauthorized = () => Response.json({ error: "unauthorized" }, {
  status: 401, headers: { ...apiHeaders, "WWW-Authenticate": "Bearer" },
});

export const Route = createFileRoute("/api/public/n8n/mineiro/inbox")({
  server: { handlers: {
    GET: async ({ request }) => {
      const secret = process.env["MINEIRO_N8N_READ_TOKEN"] ?? "";
      const authorization = request.headers.get("authorization") ?? "";
      if (!/^[A-Za-z0-9_-]{43,128}$/.test(secret) || authorization.length > 140 ||
          !authorization.startsWith("Bearer ") ||
          !timingSafeEqual(hash(authorization.slice(7)), hash(secret))) return unauthorized();
      const cursor = new URL(request.url).searchParams.get("after") ?? "0.0";
      if (!/^(?:0|[1-9]\d{0,14})\.(?:0|[1-9]\d{0,8})$/.test(cursor)) {
        return Response.json({ error: "invalid_cursor" }, { status: 400, headers: apiHeaders });
      }
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.from("crm_state").select("state").eq("id", 1).maybeSingle();
        if (error || !data) throw Error("Inbox unavailable");
        return Response.json(mineiroInboxPage(data.state, cursor), { headers: apiHeaders });
      } catch {
        return Response.json({ error: "inbox_unavailable" }, { status: 503, headers: apiHeaders });
      }
    },
  } },
});
