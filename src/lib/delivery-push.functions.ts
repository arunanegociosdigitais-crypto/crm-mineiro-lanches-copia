import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";

const pushSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("key")}),
 z.object({action:z.literal("subscribe"),endpoint:z.string().url().max(2048)}),
 z.object({action:z.literal("unsubscribe"),endpoint:z.string().url().max(2048)}),
 z.object({action:z.literal("test")})
]);
export const deliveryPushApi=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(pushSchema).handler(async({data,context})=>{
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
 const identity=await supabaseAdmin.auth.admin.getUserById(context.userId);
 if(identity.error||identity.data.user?.app_metadata?.mineiro_role!=="driver"||!identity.data.user.email_confirmed_at)throw new Error("Notificações exclusivas dos entregadores.");
 const service=await import("./delivery-push.server");
 if(data.action==="key")return {publicKey:await service.getDeliveryPushKey()};
 if(data.action==="subscribe"){await service.registerDeliveryEndpoint(context.userId,data.endpoint);return {ok:true};}
 if(data.action==="unsubscribe"){await service.removeDeliveryEndpoint(context.userId,data.endpoint);return {ok:true};}
 return {accepted:await service.sendDeliveryPush(context.userId)};
});

type Order={id?:unknown;type?:unknown;status?:unknown;driverId?:unknown;assignedAt?:unknown};
const orders=(state:unknown):Order[]=>{
 if(!state||typeof state!=="object")return [];
 const values=(state as {orders?:unknown}).orders;
 return Array.isArray(values)?values.filter(o=>o&&typeof o==="object"):[];
};
// This is the existing CRM save RPC, with notification dispatch only after the write commits.
export const saveCrmStateWithDeliveryPush=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(z.object({expectedRevision:z.number().int().nonnegative(),state:z.json()})).handler(async({data,context})=>{
 const member=await context.supabase.rpc("is_crm_member");
 if(member.error||member.data!==true)return {status:401,error:"Sessão expirada."};
 const previous=await context.supabase.from("crm_state").select("state,revision").eq("id",1).maybeSingle();
 if(previous.error)return {status:503,error:"Não foi possível carregar os dados salvos."};
 const {data:result,error}=await context.supabase.rpc("save_crm_state",{expected_revision:data.expectedRevision,new_state:data.state as Json});
 if(error||!result)return {status:503,error:"Não foi possível salvar os dados."};
 const saved=result as {status?:number;ok?:boolean};
 if(saved.status===200&&saved.ok){
   const old=new Map(orders(previous.data?.state).map(o=>[String(o.id),o]));
   const recipients=new Set<string>();
   for(const o of orders(data.state)){
     if(o.type!=="Delivery"||["Concluído","Cancelado"].includes(String(o.status))||typeof o.driverId!=="string"||!o.driverId)continue;
     const before=old.get(String(o.id));
     if(before?.driverId!==o.driverId||before.assignedAt!==o.assignedAt)recipients.add(o.driverId);
   }
   if(recipients.size){
     try{const {sendDeliveryPush}=await import("./delivery-push.server");await Promise.allSettled([...recipients].map(id=>sendDeliveryPush(id)));}catch{/* A push service failure must not undo a saved order. */}
   }
 }
 return result;
});
