import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Icon, LoginShell, loginHeadLinks } from "@/components/LoginShell";

export const Route = createFileRoute("/redefinir-senha")({
  head: () => ({
    meta: [{ title: "Nova senha · CRM Hambúrgueria" }],
    links: loginHeadLinks,
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    if (password.length < 8) {
      setError("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setError("O link expirou ou já foi usado. Peça um novo em “Esqueci a senha”.");
      return;
    }
    navigate({ to: "/" });
  }

  return (
    <LoginShell title="Nova senha">
      <p>Escolha a nova senha de acesso ao CRM.</p>
      <form onSubmit={onSubmit}>
        <label htmlFor="new-password">Nova senha</label>
        <div className="field">
          <Icon name="lock" />
          <input id="new-password" name="password" type="password" autoComplete="new-password" required />
        </div>
        <button type="submit" disabled={busy}>Salvar senha <Icon name="arrow" /></button>
        <div className="error" role="alert">{error}</div>
      </form>
    </LoginShell>
  );
}
