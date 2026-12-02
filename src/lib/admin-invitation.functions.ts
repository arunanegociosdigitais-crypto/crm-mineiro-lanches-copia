import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Temporary, narrowly scoped invitation. The random token itself is never in Git.
const invitationDigest = "bcff6fe80178835317ea44029efe1851cc8433038caa33d7c278d06bfa6c914d";
const invitationExpiresAt = Date.parse("2026-12-03T01:30:00Z");
const email = "gislane@adm.invalid";
const invalid = "Convite inválido, expirado ou já utilizado.";

export const activateLegacyAdmin = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    password: z.string().max(64).refine((value) => /^\d{4}$/.test(value) || value.length >= 8),
  }))
  .handler(async ({ data }) => {
    if (Date.now() >= invitationExpiresAt) return { ok: false, message: invalid };
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data.token))), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (digest !== invitationDigest) return { ok: false, message: invalid };
    if (new TextEncoder().encode(data.password).length > 72) return { ok: false, message: "Use uma senha de até 72 bytes." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const existing = await supabaseAdmin.from("crm_members").select("email").eq("email", email).maybeSingle();
    if (existing.error) return { ok: false, message: "Não foi possível verificar a autorização. Tente novamente." };
    if (existing.data) return { ok: false, message: invalid };

    // Never update an existing identity or accept an arbitrary email or role.
    const created = await supabaseAdmin.auth.admin.createUser({ email, password: data.password, email_confirm: true });
    if (created.error || !created.data.user) {
      const code = created.error?.code;
      if (code === "weak_password" || /password.{0,35}(?:least|minimum|weak|short)/i.test(created.error?.message ?? "")) {
        return { ok: false, message: "O provedor de autenticação recusou o PIN: o banco exige uma senha mais longa." };
      }
      if (code === "email_address_invalid" || code === "validation_failed" || /invalid email|email address.*invalid/i.test(created.error?.message ?? "")) {
        return { ok: false, message: "O provedor de autenticação recusou o identificador interno da conta." };
      }
      if (code === "email_exists" || code === "user_already_exists") return { ok: false, message: "A conta já existe. A autorização precisa ser conferida." };
      return { ok: false, message: "O serviço de autenticação não criou a conta." + (code && /^[a-z_]{1,64}$/.test(code) ? " Código: " + code : "") };
    }

    const membership = await supabaseAdmin.from("crm_members").insert({ email });
    if (membership.error) {
      // Roll back only the account just created by this invitation.
      const rollback = await supabaseAdmin.auth.admin.deleteUser(created.data.user.id);
      return { ok: false, message: rollback.error ? "A conta foi criada, mas a autorização precisa de revisão administrativa." : "Não foi possível liberar o acesso. Tente novamente." };
    }

    return { ok: true, message: "Acesso criado." };
  });
