import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { activateLegacyAdmin } from "@/lib/admin-invitation.functions";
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
  const [driverAccess, setDriverAccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invitation, setInvitation] = useState("");

  useEffect(() => {
    setDriverAccess(new URLSearchParams(window.location.search).get("perfil") === "entregador");
    const hash = window.location.hash;
    if (!hash.startsWith("#ativar=")) return;
    const token = hash.slice("#ativar=".length);
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    if (/^[A-Za-z0-9_-]{43}$/.test(token)) setInvitation(token);
  }, []);

  async function onActivate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const password = String(values.get("password") ?? "");
    if ((!/^\d{4}$/.test(password) && password.length < 8) || password !== String(values.get("repeat") ?? "")) {
      setError("Informe um PIN de quatro dígitos ou uma senha de pelo menos oito caracteres e confirme.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await activateLegacyAdmin({ data: { token: invitation, password } });
      if (!result.ok) { setError(result.message); return; }
      setInvitation("");
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: "gislane@adm.invalid", password });
      if (signInError) { setNotice("Acesso criado. Entre com gislane@adm e sua nova senha."); return; }
      navigate({ to: "/" });
    } catch {
      setError("Não foi possível concluir a ativação. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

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

  if (invitation) return (
    <LoginShell title="Ativar acesso administrativo">
      <p>Usuário: <strong>gislane@adm</strong>. Defina sua senha para entrar no CRM. Este convite é temporário e exclusivo.</p>
      <form onSubmit={onActivate}>
        <label htmlFor="activation-password">Senha ou PIN de quatro dígitos</label>
        <div className="field"><Icon name="lock" /><input id="activation-password" name="password" type="password" minLength={4} maxLength={64} autoComplete="new-password" required /></div>
        <label htmlFor="activation-repeat">Confirmar senha</label>
        <div className="field"><Icon name="lock" /><input id="activation-repeat" name="repeat" type="password" minLength={4} maxLength={64} autoComplete="new-password" required /></div>
        <button type="submit" disabled={busy}>{busy ? "Ativando..." : "Ativar e entrar"} <Icon name="arrow" /></button>
        <div className="error" role="alert">{error}</div>
      </form>
      <div className="link-row"><button type="button" className="link-btn" disabled={busy} onClick={() => { setInvitation(""); setError(""); }}>Voltar ao login</button></div>
    </LoginShell>
  );

  return (
    <LoginShell title={driverAccess && mode === "signin" ? "Acesso do entregador" : titles[mode]}>
      <p>
        {mode === "signin" && (driverAccess ? "Entre com o e-mail e a senha cadastrados pelo administrador para acessar suas ordens de serviço." : "Use seu usuário ou e-mail e a senha do estabelecimento.")}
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
        {!driverAccess && mode !== "signup" && <button type="button" className="link-btn" onClick={() => switchTo("signup")}>Primeiro acesso</button>}
        {mode !== "forgot" && <button type="button" className="link-btn" onClick={() => switchTo("forgot")}>Esqueci a senha</button>}
      </div>
      <div className="link-row"><a className="link-btn" href={driverAccess ? "/login" : "/login?perfil=entregador"}>{driverAccess ? "Acesso administrativo" : "Acesso do entregador"}</a></div>
      <small>Seu acesso fica salvo neste navegador.</small>
    </LoginShell>
  );
}
