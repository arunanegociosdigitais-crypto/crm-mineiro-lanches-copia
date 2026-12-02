import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Icon, LoginShell, loginHeadLinks } from "@/components/LoginShell";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "Entrar · CRM Hambúrgueria" }, { name: "theme-color", content: "#151512" }],
    links: loginHeadLinks,
  }),
  component: LoginPage,
});

type Mode = "signin" | "signup" | "forgot";

const titles: Record<Mode, string> = {
  signin: "Entrar no CRM",
  signup: "Primeiro acesso",
  forgot: "Recuperar senha",
};

function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const switchTo = (next: Mode) => {
    setMode(next);
    setError("");
    setNotice("");
  };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const identifier = String(data.get("email") ?? "").trim().toLowerCase();
    const isLegacyAdmin = identifier === "gislane@adm" || identifier === "gislane@adm.invalid";
    const email = mode === "signin" && isLegacyAdmin ? "gislane@adm.invalid" : identifier;
    const password = String(data.get("password") ?? "");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode !== "signin" && isLegacyAdmin) {
        setError("Este usuário administrativo é gerenciado pelo estabelecimento. Solicite a recuperação de acesso ao administrador.");
        return;
      }
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setError(
            /confirm/i.test(error.message)
              ? "Confirme seu e-mail pelo link que enviamos antes de entrar."
              : "E-mail ou senha incorretos.",
          );
          return;
        }
        navigate({ to: "/" });
      } else if (mode === "signup") {
        if (password.length < 8) {
          setError("A senha precisa ter pelo menos 8 caracteres.");
          return;
        }
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/" },
        });
        if (error) {
          setError("Não foi possível criar o acesso. Verifique o e-mail ou tente recuperar a senha.");
          return;
        }
        setNotice("Enviamos um link de confirmação para " + email + ". Abra o e-mail e depois entre com sua senha.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/redefinir-senha",
        });
        if (error) {
          setError("Não foi possível enviar o e-mail. Tente novamente em alguns minutos.");
          return;
        }
        setNotice("Se este e-mail tiver acesso, você vai receber um link para criar uma nova senha.");
      }
    } catch {
      setError("Não foi possível conectar. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <LoginShell title={titles[mode]}>
      <p>
        {mode === "signin" && "Use seu usuário ou e-mail e a senha do estabelecimento."}
        {mode === "signup" && "Use o e-mail autorizado do estabelecimento e escolha uma senha. Vamos confirmar o e-mail antes de liberar o acesso."}
        {mode === "forgot" && "Informe seu e-mail para receber um link e escolher uma nova senha."}
      </p>
      <form onSubmit={onSubmit} key={mode}>
        <label htmlFor="login-user">{mode === "signin" ? "Usuário ou e-mail" : "E-mail"}</label>
        <div className="field">
          <Icon name="person" />
          <input id="login-user" name="email" type={mode === "signin" ? "text" : "email"} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </div>
        {mode !== "forgot" && (
          <>
            <label htmlFor="login-password">Senha</label>
            <div className="field">
              <Icon name="lock" />
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                required
              />
            </div>
          </>
        )}
        <button type="submit" disabled={busy}>
          {mode === "signin" ? "Entrar" : mode === "signup" ? "Criar acesso" : "Enviar link"} <Icon name="arrow" />
        </button>
        <div className="error" role="alert">{error}</div>
        <div className="notice" role="status">{notice}</div>
      </form>
      <div className="link-row">
        {mode !== "signin" && <button type="button" className="link-btn" onClick={() => switchTo("signin")}>Já tenho senha</button>}
        {mode !== "signup" && <button type="button" className="link-btn" onClick={() => switchTo("signup")}>Primeiro acesso</button>}
        {mode !== "forgot" && <button type="button" className="link-btn" onClick={() => switchTo("forgot")}>Esqueci a senha</button>}
      </div>
      <small>Seu acesso fica salvo neste navegador.</small>
    </LoginShell>
  );
}
