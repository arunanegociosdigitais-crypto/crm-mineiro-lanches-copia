import { useEffect, useState, type ReactNode } from "react";
import { loginIcons } from "@/lib/login-icons";

const defaultBrand = "/assets/mineiro-logo.png?v=original-hd-20261202";

export function Icon({ name }: { name: string }) {
  return <span style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: loginIcons[name] ?? "" }} />;
}

/** Layout of the original "Entrar no CRM" page, with the form panel supplied by the route. */
export function LoginShell({ title, children }: { title: string; children: ReactNode }) {
  const [brand, setBrand] = useState(defaultBrand);
  useEffect(() => {
    try {
      const value = localStorage.getItem("mineiro-brand-logo-v1");
      // Ignore only the previously cached opaque Mineiro logo; the bundled PNG has real transparency.
      if (value && !(value.length === 126222 && value.startsWith("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAoAAAACqCAYAAAA9Zf5aAAAQAElEQVR4Aey9B4BlWVUu/K0dzo1V") && value.endsWith("4Arphd4QfiEfAIeAQ8AnMi4At4BDwCi4LAvwIAAP//UCd+KQAAAAZJREFUAwCIPUEj+TmMTwAAAABJRU5ErkJggg==")) && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value)) setBrand(value);
    } catch { /* Keep the default brand when storage is unavailable. */ }
  }, []);
  return (
    <>
      <aside className="rail" aria-label="Mineiro Lanches">
        <div className="wordmark">
          <img src={brand} alt="" />
          <div>
            <strong>Mineiro Lanches</strong>
            <span>CRM Hambúrgueria</span>
          </div>
        </div>
        <div className="rail-active">
          <Icon name="key" /> <strong>{title}</strong>
        </div>
        <div className="rail-foot">
          <Icon name="store" /> <span>Mineiro Lanches</span>
        </div>
      </aside>
      <main className="workspace">
        <header className="head">
          <div className="head-title">
            <Icon name="app" />
            <strong>Acesso ao CRM</strong>
          </div>
          <span className="head-profile">
            <img src={brand} alt="" />
            <span>Mineiro Lanches</span>
          </span>
        </header>
        <div className="layout">
          <section className="modules" aria-label="Áreas do CRM">
            <div className="module"><Icon name="register" /><span>Operação<strong>Caixa e PDV</strong></span></div>
            <div className="module"><Icon name="order" /><span>Atendimento<strong>Pedidos</strong></span></div>
            <div className="module"><Icon name="truck" /><span>Entregas<strong>Delivery</strong></span></div>
            <div className="module"><Icon name="wallet" /><span>Gestão<strong>Financeiro</strong></span></div>
          </section>
          <section className="profile panel" aria-label="Perfil do estabelecimento">
            <div className="logo-ring"><img src={brand} alt="Logo do Mineiro Lanches" /></div>
            <h2>Mineiro Lanches</h2>
            <p>Hamburgueria</p>
            <div className="login-attendant"><img src="/assets/mineiro-atendente-original.png" alt="Atendente Mineiro Lanches" width={304} height={320} /></div>
            <div className="channels">
              <span><Icon name="utensils" />Salão</span>
              <span><Icon name="register" />Balcão</span>
              <span><Icon name="truck" />Delivery</span>
            </div>
            <dl className="areas">
              <div><dt><Icon name="app" /> Administração</dt><dd>Caixa, pedidos e financeiro</dd></div>
              <div><dt><Icon name="sparkles" /> Automação IA</dt><dd>Ads, funil e Muse</dd></div>
            </dl>
          </section>
          <section className="form-panel panel">
            <div className="form-title">
              <span className="form-icon"><Icon name="lock" /></span>
              <h1>{title}</h1>
            </div>
            <div className="form-content">{children}</div>
          </section>
        </div>
      </main>
    </>
  );
}

export const loginHeadLinks = [
  { rel: "stylesheet", href: "/legacy/login.css" },
  { rel: "stylesheet", href: "/legacy/login-extra.css?v=mineiro-visual-20261216" },
];
