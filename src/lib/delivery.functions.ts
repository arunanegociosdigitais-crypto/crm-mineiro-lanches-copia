import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";

type Entry = Record<string, unknown>;
const arr = (v: unknown): Entry[] => Array.isArray(v) ? v.filter(x => x && typeof x === "object") : [];
const str = (v: unknown) => String(v ?? "");
const amount = (v: unknown) => Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0;
const active = (o: Entry) => !["Concluído", "Cancelado"].includes(str(o.status));
const day = (v: unknown) => { const d = new Date(str(v)); return Number.isFinite(d.getTime()) ? new Intl.DateTimeFormat("en-CA", {timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(d) : ""; };
const schema = z.discriminatedUnion("action", [
  z.object({action:z.literal("drivers")}),
  z.object({action:z.literal("create"),name:z.string().trim().min(2).max(80),email:z.string().trim().email().max(200),password:z.string().min(8).max(64)}),
  z.object({action:z.literal("snapshot")}),
  z.object({action:z.literal("preview"),driverId:z.string().uuid().optional()}),
  z.object({action:z.literal("complete"),id:z.string().max(100)}),
  z.object({action:z.literal("payment"),id:z.string().max(100),received:z.boolean(),method:z.enum(["Dinheiro","Pix","Cartão"])}),
  z.object({action:z.literal("transfer"),id:z.string().max(100),driverId:z.string().uuid()}),
  z.object({action:z.literal("expense"),id:z.string().uuid(),description:z.string().trim().min(1).max(120),amount:z.number().positive().max(100000)}),
  z.object({action:z.literal("settle"),driverId:z.string().uuid(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),received:z.boolean()}),
  z.object({action:z.literal("confirm"),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)})
]);

export const deliveryApi = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator(schema)
  .handler(async ({data,context}) => {
    const {supabaseAdmin:db} = await import("@/integrations/supabase/client.server");
    const identity = await db.auth.admin.getUserById(context.userId);
    const user = identity.data.user;
    if(identity.error || !user || !user.email_confirmed_at) throw new Error("Acesso não autorizado.");
    const driver = user.app_metadata?.mineiro_role === "driver";
    const me = {id:user.id,name:str(user.app_metadata?.mineiro_driver_name)};
    const membership = await context.supabase.rpc("is_crm_member");
    const admin = !driver && !membership.error && membership.data === true;
    if(!driver && !admin) throw new Error("Acesso não autorizado.");
    async function drivers() {
      const found = [];
      for(let page=1;page<=20;page++){
        const r=await db.auth.admin.listUsers({page,perPage:100});
        if(r.error) throw new Error("Não foi possível consultar os entregadores.");
        for(const u of r.data.users) if(u.app_metadata?.mineiro_role === "driver") found.push({id:u.id,name:str(u.app_metadata.mineiro_driver_name),email:u.email??""});
        if(r.data.users.length<100) break;
      }
      return found;
    }
    if(data.action === "drivers" || data.action === "create"){
      if(!admin) throw new Error("Somente o administrador pode cadastrar entregadores.");
      const list=await drivers();
      if(data.action==="drivers") return {drivers:list};
      if(list.some(d=>d.name.toLowerCase()===data.name.toLowerCase())) throw new Error("Já existe um entregador com esse nome.");
      const email=data.email.toLowerCase();
      const member=await db.from("crm_members").select("email").ilike("email",email).maybeSingle();
      if(member.error || member.data) throw new Error("Use um e-mail exclusivo do entregador.");
      const result=await db.auth.admin.createUser({email,password:data.password,email_confirm:true,app_metadata:{mineiro_role:"driver",mineiro_driver_name:data.name}});
      if(result.error || !result.data.user) throw new Error("Não foi possível criar a conta. Confira se o e-mail já existe e a senha é válida.");
      return {drivers:[...list,{id:result.data.user.id,name:data.name,email}]};
    }
    if(data.action==="preview"){if(!admin)throw new Error("Prévia exclusiva do administrador.");}
    else if(data.action==="settle" ? !admin : !driver && data.action!=="snapshot") throw new Error("Operação não autorizada.");
    if(data.action==="snapshot" && !driver) throw new Error("Acesso exclusivo do entregador.");
    const owns=(o:Entry)=>o.type==="Delivery" && str(o.driverId)===me.id;
    for(let attempt=0;attempt<4;attempt++){
      const result=await db.from("crm_state").select("state,revision").eq("id",1).maybeSingle();
      if(result.error) throw new Error("Não foi possível consultar as entregas.");
      const row=result.data;
      const state=(row?.state ?? {}) as Entry;
      const orders=arr(state.orders);
      const expenses=arr(state.driverExpenses);
      if(data.action==="snapshot"||data.action==="preview"){
        const registry=await drivers();
        const profile=data.action==="preview"?registry.find(d=>d.id===data.driverId):me;
        const profileId=profile?.id;
        const profileName=profile?.name||"Entregador";
        const customers=arr(state.customers);
        const selected=orders.filter(o=>profileId&&o.type==="Delivery"&&str(o.driverId)===profileId&&o.status!=="Cancelado");
        return {name:profileName,orders:selected.map(o=>{
          const c=customers.find(c=>c.id===o.customerId);
          return {id:str(o.id),number:str(o.displayNumber||o.id),status:str(o.status),createdAt:str(o.createdAt),assignedAt:str(o.assignedAt),completedAt:str(o.completedAt),date:day(o.completedAt||o.createdAt),customer:str(c?.name||"Cliente"),address:str(o.deliveryAddress||c?.address),notes:str(o.notes),items:arr(o.items).map(i=>({name:str(i.name),qty:amount(i.qty),note:str(i.note)})),total:Math.max(0,arr(o.items).reduce((s,i)=>s+amount(i.price)*amount(i.qty),0)-amount(o.discount)),fee:amount(o.deliveryFee),payments:arr(o.payments).map(p=>({method:str(p.method),amount:amount(p.amount),change:amount(p.change)})),received:o.driverPaymentReceived===true,method:str(o.driverPaymentMethod),settlement:o.driverSettlement===true,confirmed:o.driverSettlementConfirmed===true};
        }),expenses:expenses.filter(e=>profileId&&e.driverId===profileId).map(e=>({id:str(e.id),description:str(e.description),amount:amount(e.amount),date:day(e.createdAt)})),drivers:registry.filter(d=>d.id!==profileId).map(d=>({id:d.id,name:d.name}))};
      }
      if(!row) throw new Error("O CRM ainda não tem dados salvos.");
      const now=new Date().toISOString();
      if(data.action==="expense"){
        if(!expenses.some(e=>e.id===data.id)) expenses.push({id:data.id,driverId:me.id,description:data.description,amount:data.amount,createdAt:now});
        state.driverExpenses=expenses;
      }else if(data.action==="settle" || data.action==="confirm"){
        const id=data.action==="settle"?data.driverId:me.id;
        const matches=orders.filter(o=>o.type==="Delivery"&&o.driverId===id&&o.status==="Concluído"&&day(o.completedAt||o.createdAt)===data.date);
        if(!matches.length) throw new Error("Nenhuma entrega concluída nessa data.");
        for(const o of matches){
          if(data.action==="settle"){o.driverSettlement=data.received;o.driverSettlementAt=now;o.driverSettlementConfirmed=false;}
          else if(o.driverSettlement===true){o.driverSettlementConfirmed=true;o.driverSettlementConfirmedAt=now;}
        }
      }else{
        const o=orders.find(o=>str(o.id)===data.id&&owns(o));
        if(!o||o.status==="Cancelado") throw new Error("Ordem de serviço indisponível.");
        if(data.action==="complete" && active(o)){o.status="Concluído";o.completedAt=now;if(!arr(o.payments).length)o.payments=[{method:"A cobrar",amount:0}];}
        if(data.action==="payment"){o.driverPaymentReceived=data.received;o.driverPaymentMethod=data.method;o.driverPaymentAt=now;}
        if(data.action==="transfer"){
          if(!active(o)) throw new Error("Entrega já concluída.");
          const target=(await drivers()).find(d=>d.id===data.driverId&&d.id!==me.id);
          if(!target) throw new Error("Entregador indisponível.");
          o.handoffHistory=[...arr(o.handoffHistory),{from:me.name,to:target.name,changedAt:now}];o.driverId=target.id;o.driverName=target.name;o.assignedAt=now;
        }
      }
      state.orders=orders;
      const saved=await db.from("crm_state").update({state:state as Json,revision:row.revision+1,saved_at:now,saved_by:user.id}).eq("id",1).eq("revision",row.revision).select("revision").maybeSingle();
      if(saved.error) throw new Error("Não foi possível salvar a operação.");
      if(saved.data) { if(data.action==="transfer"){try{const {sendDeliveryPush}=await import("./delivery-push.server");await sendDeliveryPush(data.driverId);}catch{/* Keep the saved transfer. */}} return {ok:true}; }
    }
    throw new Error("O CRM está atualizando. Tente novamente.");
  });
