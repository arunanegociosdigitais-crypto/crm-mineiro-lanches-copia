import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type CSSProperties } from "react";
import { supabase } from "@/integrations/supabase/client";
import { bootLegacyCrm } from "@/lib/crm-legacy";
import { DriverPanel, DriverManager } from "@/components/DriverPanel";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: "CRM Hambúrgueria — Mineiro Lanches" }],
    links: [
      { rel: "stylesheet", href: "/legacy/styles.css" },
      { rel: "stylesheet", href: "/legacy/crm-layout.css" },
      { rel: "stylesheet", href: "/legacy/automacao.css?v=mineiro-logo-transparent-20261216" },
      { rel: "stylesheet", href: "/legacy/dashboard-theme.css?v=mineiro-dashboard-20261216" },
      { rel: "stylesheet", href: "/legacy/pdv-enhancements.css?v=mineiro-pdv-quick-20261216" },
    ],
  }),
  component: CrmPage,
});

type Status = "checking" | "ready" | "denied" | "error";

const overlay: CSSProperties = {
  position: "fixed",
  inset: 0,
  display: "grid",
  placeItems: "center",
  padding: 24,
  background: "#151512",
  color: "#fff",
  fontFamily: 'Inter, "Segoe UI", system-ui, sans-serif',
  textAlign: "center",
  zIndex: 50,
};

function CrmPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>("checking");
  const [email, setEmail] = useState("");
  const [driver, setDriver] = useState(false);
  const [preview,setPreview]=useState<{driverId?:string}|null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        navigate({ to: "/login", replace: true });
        return;
      }
      setEmail(data.session.user.email ?? "");
      const verified = await supabase.auth.getUser();
      if (cancelled) return;
      if (!verified.error && verified.data.user?.app_metadata?.mineiro_role === "driver") { setDriver(true); setStatus("ready"); return; }
      const { data: member, error } = await supabase.rpc("is_crm_member");
      if (cancelled) return;
      if (error) return setStatus("error");
      if (!member) return setStatus("denied");
      const params=new URLSearchParams(window.location.search);
      if(params.get("preview")==="entregador"){
        const id=params.get("driver")||"";
        setPreview({driverId:/^[0-9a-f-]{36}$/i.test(id)?id:undefined});setStatus("ready");return;
      }
      try {
        await bootLegacyCrm();
        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") window.location.replace("/login");
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [navigate]);

  if (driver) return <DriverPanel />;
  if (preview && status==="ready") return <DriverPanel preview previewDriverId={preview.driverId} />;
  return (
    <>
      <main id="app" aria-live="polite" />
      {status === "ready" && <DriverManager />}
      {status !== "ready" && (
        <div style={overlay}>
          <div style={{ maxWidth: 420 }}>
            <img src="/assets/mineiro-logo.png?v=original-hd-20261202" alt="Mineiro Lanches" width={240} height={48} style={{ maxWidth: "100%", objectFit: "contain" }} />
            {status === "checking" && <p style={{ marginTop: 18 }}>Abrindo o CRM…</p>}
            {status === "denied" && (
              <>
                <h1 style={{ fontSize: 20, marginTop: 18 }}>Acesso não liberado</h1>
                <p style={{ color: "#d4d2c5", lineHeight: 1.5 }}>
                  O e-mail {email} ainda não tem permissão para abrir o CRM do Mineiro Lanches.
                </p>
              </>
            )}
            {status === "error" && (
              <>
                <h1 style={{ fontSize: 20, marginTop: 18 }}>Não foi possível abrir o CRM</h1>
                <p style={{ color: "#d4d2c5" }}>Verifique a conexão e tente novamente.</p>
                <button type="button" onClick={() => window.location.reload()} style={btn}>Tentar novamente</button>
              </>
            )}
            {(status === "denied" || status === "error") && (
              <button type="button" onClick={() => supabase.auth.signOut()} style={{ ...btn, background: "transparent", color: "#fff", border: "1px solid #62625c" }}>
                Sair
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

const btn: CSSProperties = {
  marginTop: 14,
  marginInline: 6,
  padding: "10px 18px",
  border: 0,
  borderRadius: 10,
  background: "#ffca0b",
  color: "#17160f",
  fontWeight: 700,
  cursor: "pointer",
};
