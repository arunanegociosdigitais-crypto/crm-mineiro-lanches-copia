<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture (migrated CRM)
- The CRM UI is the original plain-JS app in `public/legacy/` (app.js etc.), booted by `src/lib/crm-legacy.ts` from the `/` route. Why: faithful migration of a ~300 KB vanilla app; rewriting risks behaviour changes.
- The legacy app still calls `fetch("/api/state")`; `crm-legacy.ts` intercepts it and maps GET to `crm_state` and PUT to the `save_crm_state` RPC (optimistic `revision` check, 409 on conflict). Why: keeps app.js unmodified.
- All CRM data is one jsonb row (`crm_state.id = 1`), mirroring the old D1 store. Why: the app saves its whole state at once.
- Access = Cloud email/password auth + verified email listed in `crm_members` (`is_crm_member()`), enforced by RLS. Why: replaces the old single shared login; client checks are UX only.
- Customer data (the 2026-11-29 backup) lives in the private `crm-private` storage bucket, never in `public/`. Why: `public/` is world-readable.
- No global stylesheet in `__root.tsx`: `/` loads the legacy CSS, auth pages load `public/legacy/login.css`. Why: Tailwind's reset would alter the CRM's look.
- `legacy-source/` holds the Chrome extension and old schema for reference; it is not part of the build.
