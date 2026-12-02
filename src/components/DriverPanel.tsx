import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Bell, Bike, MapPin, CheckCircle2, Wallet, LogOut, Package, History, RefreshCw, Plus, X, ArrowRightLeft } from "lucide-react";
import { deliveryApi } from "@/lib/delivery.functions";
import { deliveryPushApi } from "@/lib/delivery-push.functions";
import { supabase } from "@/integrations/supabase/client";

type Driver = {id:string;name:string;email?:string};
type Order={id:string;number:string;status:string;createdAt:string;assignedAt:string;completedAt:string;date:string;customer:string;address:string;notes:string;items:{name:string;qty:number;note:string}[];total:number;fee:number;payments:{method:string;amount:number;change:number}[];received:boolean;method:string;settlement:boolean;confirmed:boolean};
type Snapshot={name:string;orders:Order[];expenses:{id:string;description:string;amount:number;date:string}[];drivers:Driver[]};
type Action=NonNullable<Parameters<typeof deliveryApi>[0]>["data"];
const money=(n:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n);
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const errorText=(e:unknown)=>e instanceof Error?e.message:"Não foi possível concluir.";
const active=(o:Order)=>o.status!=="Concluído";
const style=`
.ml-driver{color:#242720;background:#f6f7f5;min-height:100dvh;font:15px/1.45 Inter,"Segoe UI",system-ui,sans-serif}
.ml-driver *,.ml-manager *{box-sizing:border-box}
.ml-driver button,.ml-manager button,.ml-driver input,.ml-manager input,.ml-driver select,.ml-manager select{font:inherit}
.ml-driver button,.ml-manager button{cursor:pointer}
.ml-driver button:disabled,.ml-manager button:disabled{opacity:.55;cursor:wait}
.ml-driver header{background:#fff;border-bottom:1px solid #e9ebe5;position:sticky;top:0;z-index:5}
.ml-head,.ml-body{max-width:740px;margin:auto;padding:16px}
.ml-head{display:flex;align-items:center;gap:12px}
.ml-head b{display:block;font-size:17px}.ml-head small{color:#74786e}.ml-spacer{flex:1}
.ml-icon{position:relative;display:grid;place-items:center;width:44px;height:44px;border-radius:14px;border:1px solid #e4e6df;background:#fff;color:#343a2d}
.ml-icon i{position:absolute;right:-3px;top:-4px;background:#b51e32;color:white;font-size:11px;font-style:normal;border-radius:20px;padding:2px 6px}
.ml-hero{background:linear-gradient(125deg,#fff7d7,#ffe791);padding:21px;border:1px solid #f0d573;border-radius:24px;margin:4px 0 16px}
.ml-hero h1{font-size:26px;letter-spacing:-.06em;margin:5px 0}
.ml-hero p{margin:0;color:#5e553b}.ml-eyebrow{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#82702e}
.ml-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
.ml-card,.ml-kpi{background:#fff;border:1px solid #e4e7df;border-radius:19px;padding:16px;margin-bottom:12px;box-shadow:0 6px 22px #383a2510}
.ml-kpi{margin:0}.ml-kpi small{display:block;color:#777b70}.ml-kpi strong{display:block;font-size:24px;letter-spacing:-.04em;overflow-wrap:anywhere}
.ml-row{display:flex;align-items:center;gap:9px;flex-wrap:wrap}.ml-row h2,.ml-row h3{margin:0}
.ml-pill{font-size:12px;border-radius:20px;padding:5px 9px;font-weight:700;background:#fff1c0;color:#72560e}.ml-pill.done{background:#e7f3e9;color:#256c3c}
.ml-card h2,.ml-card h3{margin:0;font-size:18px}.ml-card p{margin:8px 0;color:#565b50}
.ml-card details{margin:12px 0}.ml-card summary{cursor:pointer;font-weight:700}
.ml-map{display:block;border:0;border-radius:14px;width:100%;height:220px;margin-top:9px}
.ml-btn{border:1px solid #e2e5dc;background:white;color:#30372c;font-weight:700;border-radius:12px;min-height:44px;padding:10px 14px;display:inline-flex;justify-content:center;align-items:center;gap:7px}
.ml-btn.primary{background:#ffd21a;border-color:#e9bd0d;color:#27230e}.ml-btn.full{width:100%}.ml-btn:focus-visible,.ml-icon:focus-visible{outline:3px solid #ae880d;outline-offset:2px}
.ml-field{display:block;width:100%;padding:11px 12px;border-radius:11px;border:1px solid #dfe3d9;background:#fff;color:#232720;min-height:44px}
.ml-label{display:grid;gap:5px;font-size:13px;font-weight:650;margin:9px 0}
.ml-nav{position:fixed;bottom:0;left:0;right:0;z-index:6;background:#fff;border-top:1px solid #e6e9e0;display:flex;justify-content:center;padding:7px 8px max(7px,env(safe-area-inset-bottom))}
.ml-nav button{display:grid;justify-items:center;gap:3px;min-width:0;width:min(25%,160px);border:0;background:transparent;color:#686d62;font-size:12px;padding:8px 3px;border-radius:12px}.ml-nav button[aria-current=true]{background:#fff4c9;color:#4f410f;font-weight:800}
.ml-body{padding-bottom:110px}.ml-error{background:#fff1ef;color:#a1262c;border-radius:12px;padding:12px;margin:10px 0}.ml-empty{text-align:center;padding:28px 16px;color:#686d62}.ml-online{font-size:12px;color:#237448}
.ml-manager{position:fixed;inset:0;z-index:10000;overflow:auto;background:#f7f7f2;color:#252720;font:15px/1.4 Inter,system-ui,sans-serif;padding:20px}
.ml-manager-inner{max-width:680px;margin:auto}.ml-manager h1{font-size:25px;margin:0}.ml-manager .ml-card{margin-top:16px}

/* Mobile delivery identity — white, burgundy, rose. Shared by real panel and ADM preview. */
.ml-driver{background:#fff;color:#30242a}
.ml-driver header{background:#fff;border-color:#f1e7eb}
.ml-driver .ml-head{padding:14px 18px}
.ml-driver .ml-head b{color:#70263e}
.ml-driver .ml-head small{color:#8c7180}
.ml-driver .ml-brand{background:linear-gradient(145deg,#a14362,#79263f);border:0;color:#fff;box-shadow:0 6px 16px #79263f24}
.ml-driver .ml-icon{border-color:#efdce4;color:#79263f;background:#fff}
.ml-driver .ml-icon.ml-brand{background:linear-gradient(145deg,#a14362,#79263f);color:#fff}
.ml-driver .ml-hero{background:linear-gradient(120deg,#fff1f5,#f9dfe8);border-color:#f1d4df;border-radius:22px;box-shadow:0 8px 25px #8a34510c}
.ml-driver .ml-eyebrow{color:#93435e}
.ml-driver .ml-hero h1{color:#6e263f}
.ml-driver .ml-hero p{color:#846373}
.ml-driver .ml-card,.ml-driver .ml-kpi{border-color:#f0e5ea;background:#fff;box-shadow:0 8px 22px #73334b09;border-radius:18px}
.ml-driver .ml-kpi small{color:#8c7180}.ml-driver .ml-kpi strong{color:#79263f}
.ml-driver .ml-pill{background:#fbe6ed;color:#8a2f50}
.ml-driver .ml-pill.done{background:#eaf3ed;color:#38674a}
.ml-driver .ml-btn{border-color:#eddce4;color:#79263f}
.ml-driver .ml-btn.primary{background:linear-gradient(135deg,#a64364,#79263f);border-color:#79263f;color:#fff;box-shadow:0 5px 12px #79263f15}
.ml-driver .ml-field{border-color:#eddce4;color:#30242a}
.ml-driver .ml-nav{border-color:#f1e7eb;box-shadow:0 -8px 22px #79263f08;background:#fff}
.ml-driver .ml-nav button{color:#927685}
.ml-driver .ml-nav button[aria-current=true]{background:#fbe5ee;color:#79263f}
.ml-driver .ml-btn:focus-visible,.ml-driver .ml-icon:focus-visible{outline-color:#a64364}
.ml-driver .ml-online{color:#6c5a63}
.ml-driver .ml-card p{color:#6d5c65}

.ml-driver {background:radial-gradient(ellipse at 90% 0%,#ffca0b16,transparent 45%),#f1f2f4;color:#20242b}
.ml-driver header,.ml-nav {background:#ffffffd9;backdrop-filter:blur(14px);border-color:#d9dde4}
.ml-brand {min-width:0;flex:0 1 auto}
.ml-brand img {display:block;width:min(145px,36vw);height:auto;max-height:32px;object-fit:contain;object-position:left center;filter:brightness(0) saturate(100%);background:transparent}
.ml-brand small {display:block;font-size:11px}
.ml-hero {background:linear-gradient(135deg,#ffca0b1c,#ffffffb8);border-color:#ffca0b65;box-shadow:0 8px 28px #1d222c0e}
.ml-card,.ml-kpi {background:#ffffffb8;border-color:#d9dde4;box-shadow:0 8px 24px #1d222c0c}
.ml-btn.primary {background:#ffca0b;border-color:#e2b300;color:#201b09}
.ml-nav button[aria-current=true] {background:#ffca0b24;color:#594600}
`;
async function notifyDevice(count:number){
  if(!("Notification" in window)||Notification.permission!=="granted")return;
  const options={body:count===1?"Abra o painel para ver a nova ordem de serviço.":count+" novas ordens de serviço.",icon:"/favicon.png",tag:"mineiro-delivery",data:{url:"/"}};
  try{const registration=await navigator.serviceWorker?.getRegistration("/");if(registration)await registration.showNotification("Mineiro Lanches · Nova entrega",options);else new Notification("Mineiro Lanches · Nova entrega",options);}catch{/* In-app bell remains available. */}
}
function playSound(){try{const C=window.AudioContext;if(!C)return;const c=new C();const o=c.createOscillator();const g=c.createGain();o.type="sine";o.frequency.value=740;g.gain.value=.13;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.23);o.onended=()=>{void c.close();};}catch{/* Device may require a gesture. */}}
export function DriverPanel({preview=false,previewDriverId}:{preview?:boolean;previewDriverId?:string}={}){
  const [snap,setSnap]=useState<Snapshot|null>(null),[tab,setTab]=useState("active"),[date,setDate]=useState(today),[unread,setUnread]=useState(0),[error,setError]=useState(""),[busy,setBusy]=useState(false),[live,setLive]=useState(false),[permission,setPermission]=useState("default");
  const seen=useRef<Set<string>|null>(null),running=useRef(false),mounted=useRef(true),pushActive=useRef(false);
  const [deviceRegistered,setDeviceRegistered]=useState(false),[pushNotice,setPushNotice]=useState("");
  const refresh=useCallback(async()=>{if(running.current)return;running.current=true;try{
    const s=await deliveryApi({data:preview?{action:"preview",driverId:previewDriverId||undefined}:{action:"snapshot"}}) as unknown as Snapshot;if(!mounted.current)return;
    const keys=new Set(s.orders.filter(active).map(o=>o.id+"|"+o.assignedAt));const previous=seen.current;
    if(previous){const n=[...keys].filter(k=>!previous.has(k)).length;if(n){setUnread(v=>v+n);if(!preview){playSound();if(!pushActive.current)void notifyDevice(n);}}}
    else if(keys.size)setUnread(keys.size);
    seen.current=keys;setSnap(s);setLive(true);
  }catch(e){if(mounted.current){setError(errorText(e));setLive(false);}}finally{running.current=false;}},[preview,previewDriverId]);
  useEffect(()=>{mounted.current=true;if("Notification" in window)setPermission(Notification.permission);void refresh();const timer=window.setInterval(refresh,3000);const visible=()=>{if(!document.hidden)void refresh();};document.addEventListener("visibilitychange",visible);return()=>{mounted.current=false;clearInterval(timer);document.removeEventListener("visibilitychange",visible);};},[refresh]);
  async function act(data:Action){if(preview){setError("Prévia do ADM: nenhuma operação é gravada.");return;}setBusy(true);setError("");try{await deliveryApi({data});await refresh();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  useEffect(()=>{
    if(preview)return;
    const manifest=document.createElement("link");manifest.rel="manifest";manifest.href="/delivery.webmanifest";document.head.append(manifest);
    let alive=true;
    void (async()=>{try{
      if(!("serviceWorker" in navigator))return;
      const reg=await navigator.serviceWorker.getRegistration("/");
      const sub=await reg?.pushManager.getSubscription();
      const user=(await supabase.auth.getUser()).data.user;
      if(alive&&sub&&user&&localStorage.getItem("mineiro-push-owner")===user.id){pushActive.current=true;setDeviceRegistered(true);}
    }catch{/* Registration is optional until the user grants permission. */}})();
    const message=(event:MessageEvent)=>{if(event.data?.type==="mineiro-delivery-push")void refresh();};
    navigator.serviceWorker?.addEventListener("message",message);
    return()=>{alive=false;manifest.remove();navigator.serviceWorker?.removeEventListener("message",message);};
  },[refresh,preview]);
  async function enable(){
    if(preview){setPushNotice("Prévia: as notificações são ativadas pelo entregador no próprio aparelho.");return;}
    setError("");setPushNotice("");
    try{
      if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window))throw new Error("Abra o CRM em um navegador compatível com Web Push.");
      const p=await Notification.requestPermission();setPermission(p);
      if(p!=="granted"){setPushNotice("Permita notificações nas configurações do navegador.");return;}
      playSound();
      await navigator.serviceWorker.register("/delivery-sw.js",{scope:"/"});
      const reg=await navigator.serviceWorker.ready;
      const key=await deliveryPushApi({data:{action:"key"}}) as {publicKey:string};
      const user=(await supabase.auth.getUser()).data.user;
      if(!user)throw new Error("Sessão expirada.");
      const bytes=Uint8Array.from(atob(key.publicKey.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(key.publicKey.length/4)*4,"=")),c=>c.charCodeAt(0));
      let subscription=await reg.pushManager.getSubscription();
      if(subscription){
        const current=subscription.options.applicationServerKey;
        const same=current&&Array.from(new Uint8Array(current)).join(",")===Array.from(bytes).join(",");
        if(!same||localStorage.getItem("mineiro-push-owner")!==user.id){await subscription.unsubscribe();subscription=null;}
      }
      subscription??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
      await deliveryPushApi({data:{action:"subscribe",endpoint:subscription.endpoint}});
      localStorage.setItem("mineiro-push-owner",user.id);
      pushActive.current=true;setDeviceRegistered(true);setPushNotice("Aparelho registrado. Envie uma notificação de teste para conferir.");
    }catch(e){setError(errorText(e));}
  }
  async function testPush(){if(preview)return;setPushNotice("");try{const result=await deliveryPushApi({data:{action:"test"}}) as {accepted:number};setPushNotice(result.accepted>0?"O serviço aceitou o teste. Confira a central de notificações do celular.":"O serviço não aceitou o teste. Ative as notificações novamente.");}catch(e){setError(errorText(e));}}
  async function logout(){
    if(preview)return;
    try{const r=await navigator.serviceWorker?.getRegistration("/");const s=await r?.pushManager.getSubscription();if(s){try{await deliveryPushApi({data:{action:"unsubscribe",endpoint:s.endpoint}});}finally{await s.unsubscribe();}}localStorage.removeItem("mineiro-push-owner");}catch{/* Sign out even when the push service is unavailable. */}
    await supabase.auth.signOut();location.replace("/login");
  }
  const orders=snap?.orders??[], pending=orders.filter(active).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)),history=orders.filter(o=>!active(o)&&o.date===date),expenses=(snap?.expenses??[]).filter(e=>e.date===date),gross=history.reduce((s,o)=>s+o.fee,0),spent=expenses.reduce((s,e)=>s+e.amount,0);
  function orderCard(o:Order){return <article className="ml-card" key={o.id}><div className="ml-row"><span className={"ml-pill "+(!active(o)?"done":"")}>{active(o)?"Em andamento":"Concluído"}</span><span className="ml-spacer"/><small>{new Date(o.createdAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</small></div><h2 style={{marginTop:10}}>Ordem de serviço #{o.number}</h2><p><b>{o.customer}</b></p><div className="ml-row"><MapPin size={18}/><span>{o.address||"Endereço não informado"}</span></div><details><summary>Itens e observações</summary>{o.items.map((i,k)=><p key={k}>{i.qty}× {i.name} {i.note&&" · "+i.note}</p>)}{o.notes&&<p>{o.notes}</p>}</details>{o.address&&<details><summary>Mapa da entrega</summary><iframe className="ml-map" loading="lazy" title={"Mapa "+o.number} src={"https://www.google.com/maps?output=embed&q="+encodeURIComponent(o.address+", Abaeté, MG")}/></details>}<div className="ml-grid"><div><small>Pedido</small><h3>{money(o.total)}</h3></div><div><small>Taxa separada</small><h3>{money(o.fee)}</h3></div></div>{o.payments.map((p,k)=><p key={k}>{p.method} · {money(p.amount)} {p.change>0&&" · Troco "+money(p.change)}</p>)}<p>Recebimento do pedido: <b>{o.received?"Recebido":"Sem receber"}</b></p><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void act({action:"payment",id:o.id,received:f.get("received")==="yes",method:String(f.get("method")) as "Pix"|"Dinheiro"|"Cartão"});}}><div className="ml-grid"><select aria-label="Recebimento" className="ml-field" name="received" defaultValue={o.received?"yes":"no"}><option value="no">Sem receber</option><option value="yes">Recebido</option></select><select aria-label="Forma de pagamento" className="ml-field" name="method" defaultValue={o.method||"Dinheiro"}><option>Dinheiro</option><option>Pix</option><option>Cartão</option></select></div><button className="ml-btn full" disabled={busy}>Salvar recebimento</button></form>{active(o)&&<><button className="ml-btn primary full" style={{marginTop:10}} disabled={busy} onClick={()=>void act({action:"complete",id:o.id})}><CheckCircle2 size={19}/> Concluir entrega</button>{!!snap?.drivers.length&&<form className="ml-row" style={{marginTop:12}} onSubmit={e=>{e.preventDefault();const id=String(new FormData(e.currentTarget).get("driver"));if(id)void act({action:"transfer",id:o.id,driverId:id});}}><select className="ml-field" style={{flex:1}} name="driver" required aria-label="Transferir para"><option value="">Transferir para...</option>{snap.drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select><button className="ml-btn" disabled={busy}><ArrowRightLeft size={17}/> Transferir</button></form>}</>}</article>}
  return <div className="ml-driver"><style>{style}</style><header><div className="ml-head"><span className="ml-icon ml-brand"><Bike/></span><div className="ml-brand"><img src="/assets/mineiro-logo.png?v=original-hd-20261202" alt="Mineiro Lanches"/><small>Central do entregador</small></div><span className="ml-spacer"/><button className="ml-icon" aria-label="Notificações" onClick={()=>{setTab("alerts");setUnread(0);}}><Bell/>{unread>0&&<i>{unread}</i>}</button><button className="ml-icon" aria-label="Sair" disabled={preview} onClick={()=>void logout()}><LogOut size={19}/></button></div></header><main className="ml-body"><div className="ml-hero"><span className="ml-eyebrow">Seu painel de trabalho</span><h1>Olá, {snap?.name||"entregador"}</h1><p>Suas ordens de serviço, direto do CRM.</p></div><div className="ml-row"><span className="ml-online">{live?"● Conectado":"○ Conectando / sem conexão"}</span><span className="ml-spacer"/><button className="ml-btn" onClick={()=>void refresh()}><RefreshCw size={15}/> Atualizar</button></div>{error&&<div role="alert" className="ml-error">{error}</div>}<div className="ml-grid"><div className="ml-kpi"><small>Em andamento</small><strong>{pending.length}</strong></div><div className="ml-kpi"><small>Concluídas no dia</small><strong>{orders.filter(o=>!active(o)&&o.date===today()).length}</strong></div></div>{tab==="active"&&<><h2>Ordens de serviço</h2>{pending.length?pending.map(orderCard):<div className="ml-card ml-empty">Nenhuma entrega em andamento.</div>}</>}{tab==="history"&&<><label className="ml-label">Data<input className="ml-field" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>{history.length?history.map(orderCard):<div className="ml-card ml-empty">Nenhuma entrega concluída nessa data.</div>}</>}{tab==="wallet"&&<><h2>Acertos e gastos</h2><label className="ml-label">Data<input className="ml-field" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><div className="ml-grid"><div className="ml-kpi"><small>Taxas</small><strong>{money(gross)}</strong></div><div className="ml-kpi"><small>Gastos</small><strong>{money(spent)}</strong></div></div><div className="ml-card"><h3>Saldo do entregador: {money(gross-spent)}</h3><p>{history.length} entregas · {money(history.filter(o=>o.settlement).reduce((s,o)=>s+o.fee,0))} marcado como pago pelo ADM</p>{history.some(o=>o.settlement&&!o.confirmed)&&<button className="ml-btn primary full" disabled={busy} onClick={()=>void act({action:"confirm",date})}>Confirmar recebimento do acerto</button>}</div><form className="ml-card" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);void act({action:"expense",id:crypto.randomUUID(),description:String(f.get("description")),amount:Number(f.get("amount"))});form.reset();}}><h3>Registrar gasto</h3><label className="ml-label">Descrição<input className="ml-field" name="description" required maxLength={120}/></label><label className="ml-label">Valor<input className="ml-field" type="number" name="amount" min=".01" step=".01" required/></label><button className="ml-btn primary full" disabled={busy}><Plus size={18}/> Registrar</button></form>{expenses.map(e=><div className="ml-card ml-row" key={e.id}>{e.description}<span className="ml-spacer"/>{money(e.amount)}</div>)}</>}{tab==="alerts"&&<><h2>Notificações</h2><div className="ml-card"><p>{deviceRegistered?"Aparelho registrado para receber Web Push.":permission==="granted"?"Permissão concedida. Registre o aparelho para receber avisos.":"Ative as notificações do dispositivo para novas entregas."}</p><button className="ml-btn primary full" onClick={()=>void enable()}><Bell size={18}/> {deviceRegistered?"Reativar notificações":"Ativar notificações e som"}</button>{deviceRegistered&&<button className="ml-btn full" style={{marginTop:8}} onClick={()=>void testPush()}>Enviar notificação de teste</button>}{pushNotice&&<p role="status">{pushNotice}</p>}<small>Web Push depende do navegador e das permissões do aparelho. O painel também consulta novas ordens enquanto está aberto.</small></div>{pending.map(o=><button className="ml-card ml-btn full" key={o.id} onClick={()=>setTab("active")}>Ordem de serviço #{o.number} · {o.customer}</button>)}</>}</main><nav className="ml-nav" aria-label="Menu do entregador">{[{id:"active",label:"Entregas",Icon:Package},{id:"history",label:"Histórico",Icon:History},{id:"wallet",label:"Acertos",Icon:Wallet},{id:"alerts",label:"Avisos",Icon:Bell}].map(({id,label,Icon})=><button key={id} aria-current={tab===id} onClick={()=>{setTab(id);if(id==="alerts")setUnread(0);}}><Icon size={22}/>{label}</button>)}</nav></div>
}

export function DriverManager(){
  const [open,setOpen]=useState(false),[drivers,setDrivers]=useState<Driver[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[date,setDate]=useState(today),[defaultId,setDefaultId]=useState("");
  const load=useCallback(async()=>{try{const r=await deliveryApi({data:{action:"drivers"}}) as {drivers:Driver[]};setDrivers(r.drivers);window.dispatchEvent(new CustomEvent("mineiro:driver-registry",{detail:r.drivers}));}catch(e){setError(errorText(e));}},[]);
  useEffect(()=>{const onOpen=()=>{setOpen(true);void load();};const onDefault=(e:Event)=>setDefaultId(String((e as CustomEvent).detail||""));window.addEventListener("mineiro:manage-drivers",onOpen);window.addEventListener("mineiro:default-driver",onDefault);void load();return()=>{window.removeEventListener("mineiro:manage-drivers",onOpen);window.removeEventListener("mineiro:default-driver",onDefault);};},[load]);
  async function create(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget,f=new FormData(form);setBusy(true);setError("");try{await deliveryApi({data:{action:"create",name:String(f.get("name")),email:String(f.get("email")),password:String(f.get("password"))}});form.reset();await load();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  async function settle(driverId:string,received:boolean){setBusy(true);setError("");try{await deliveryApi({data:{action:"settle",driverId,date,received}});window.dispatchEvent(new Event("mineiro:refresh-crm"));setError(received?"Acerto registrado. O entregador pode confirmar.":"Acerto marcado como pendente.");}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  if(!open)return null;
  return <section className="ml-manager" role="dialog" aria-modal="true" aria-label="Gerenciar entregadores"><style>{style}</style><div className="ml-manager-inner"><div className="ml-row"><h1>Central de entregadores</h1><span className="ml-spacer"/><button className="ml-icon" aria-label="Fechar" onClick={()=>setOpen(false)}><X/></button></div>{error&&<p role="status" className="ml-card">{error}</p>}<form className="ml-card" onSubmit={create}><h2>Cadastrar acesso independente</h2><label className="ml-label">Nome<input name="name" className="ml-field" minLength={2} required/></label><label className="ml-label">E-mail exclusivo<input name="email" type="email" className="ml-field" required/></label><label className="ml-label">Senha inicial<input name="password" type="password" className="ml-field" minLength={8} maxLength={64} required/></label><button className="ml-btn primary full" disabled={busy}>Cadastrar entregador</button></form><div className="ml-card"><h2>Envio automático</h2><label className="ml-label">Entregador padrão<select className="ml-field" value={defaultId} onChange={e=>{setDefaultId(e.target.value);window.dispatchEvent(new CustomEvent("mineiro:set-default-driver",{detail:e.target.value}));}}><option value="">Automático se houver apenas um</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><p>Novos pedidos Delivery sem responsável seguem para o entregador padrão. Com vários entregadores e sem padrão, o ADM escolhe o responsável.</p></div><div className="ml-card"><h2>Acertos por data</h2><label className="ml-label">Data<input type="date" className="ml-field" value={date} onChange={e=>setDate(e.target.value)}/></label>{drivers.map(d=><div className="ml-card" key={d.id}><b>{d.name}</b><p>{d.email}</p><div className="ml-row"><button className="ml-btn primary" disabled={busy} onClick={()=>void settle(d.id,true)}>Marcar pago</button><button className="ml-btn" disabled={busy} onClick={()=>void settle(d.id,false)}>Sem receber</button></div></div>)}</div></div></section>
}
