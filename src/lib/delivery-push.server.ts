import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Payload-free Web Push: no customer, address, order amount or private key travels to the push provider.
const enc=new TextEncoder();
const dec=new TextDecoder();
const bucket=()=>supabaseAdmin.storage.from("crm-private");
const base64=(data:Uint8Array)=>btoa(String.fromCharCode(...data)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unbase64=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
type Keys={privateKey:JsonWebKey;publicKey:string};
type Subscription={endpoint:string;registeredAt:string};
const keyPath="delivery-push/vapid-v1.json";
const subPath=(id:string)=>"delivery-push/subscriptions/"+id+".json";
async function storageKey(){
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!secret)throw new Error("Serviço de notificações indisponível.");
  const digest=await crypto.subtle.digest("SHA-256",enc.encode("mineiro-delivery-push-storage-v1:"+secret));
  return crypto.subtle.importKey("raw",digest,{name:"AES-GCM"},false,["encrypt","decrypt"]);
}
async function readPrivate<T>(path:string):Promise<T|null>{
  const {data,error}=await bucket().download(path);
  if(error||!data)return null;
  const envelope=JSON.parse(await data.text()) as {iv:string;ciphertext:string};
  const plaintext=await crypto.subtle.decrypt({name:"AES-GCM",iv:unbase64(envelope.iv),additionalData:enc.encode(path)},await storageKey(),unbase64(envelope.ciphertext));
  return JSON.parse(dec.decode(plaintext)) as T;
}
async function writePrivate(path:string,value:unknown,upsert:boolean){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(path)},await storageKey(),enc.encode(JSON.stringify(value)));
  const blob=new Blob([JSON.stringify({iv:base64(iv),ciphertext:base64(new Uint8Array(ciphertext))})],{type:"application/json"});
  const {error}=await bucket().upload(path,blob,{upsert,contentType:"application/json",cacheControl:"0"});
  return !error;
}
async function keys():Promise<Keys>{
  const existing=await readPrivate<Keys>(keyPath);
  if(existing)return existing;
  const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
  const generated={privateKey:await crypto.subtle.exportKey("jwk",pair.privateKey),publicKey:base64(new Uint8Array(await crypto.subtle.exportKey("raw",pair.publicKey)))};
  if(await writePrivate(keyPath,generated,false))return generated;
  const concurrent=await readPrivate<Keys>(keyPath);
  if(!concurrent)throw new Error("Não foi possível preparar as notificações.");
  return concurrent;
}
export function validateEndpoint(value:string){
  try{
    const u=new URL(value);
    const h=u.hostname.toLowerCase();
    return u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&!u.hash&&(
      h==="fcm.googleapis.com"||h==="updates.push.services.mozilla.com"||h==="web.push.apple.com"||h.endsWith(".web.push.apple.com")||h==="notify.windows.com"||h.endsWith(".notify.windows.com")
    );
  }catch{return false;}
}
export async function getDeliveryPushKey(){return (await keys()).publicKey;}
export async function registerDeliveryEndpoint(id:string,endpoint:string){
  if(!validateEndpoint(endpoint))throw new Error("Serviço de notificação incompatível.");
  const current=await readPrivate<Subscription[]>(subPath(id))??[];
  const next=[{endpoint,registeredAt:new Date().toISOString()},...current.filter(s=>s.endpoint!==endpoint)].slice(0,3);
  if(!await writePrivate(subPath(id),next,true))throw new Error("Não foi possível registrar este aparelho.");
}
export async function removeDeliveryEndpoint(id:string,endpoint:string){
  const current=await readPrivate<Subscription[]>(subPath(id))??[];
  if(current.length&&!await writePrivate(subPath(id),current.filter(s=>s.endpoint!==endpoint),true))throw new Error("Não foi possível remover a inscrição.");
}
async function sendEndpoint(endpoint:string,k:Keys){
  if(!validateEndpoint(endpoint))return false;
  const audience=new URL(endpoint).origin;
  const signingKey=await crypto.subtle.importKey("jwk",k.privateKey,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
  const head=base64(enc.encode(JSON.stringify({typ:"JWT",alg:"ES256"})));
  const claims=base64(enc.encode(JSON.stringify({aud:audience,exp:Math.floor(Date.now()/1000)+3600,sub:"https://id-preview--a044160a-415c-472e-b825-e724870f1201.lovable.app"})));
  const input=head+"."+claims;
  const signature=base64(new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},signingKey,enc.encode(input))));
  const response=await fetch(endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(3500),headers:{Authorization:"vapid t="+input+"."+signature+", k="+k.publicKey,TTL:"120",Urgency:"high",Topic:"mineiro-delivery"}});
  return response.ok;
}
export async function sendDeliveryPush(id:string):Promise<number>{
  try{
    if(!/^[0-9a-f-]{36}$/i.test(id))return 0;
    const user=await supabaseAdmin.auth.admin.getUserById(id);
    if(user.error||user.data.user?.app_metadata?.mineiro_role!=="driver")return 0;
    const list=await readPrivate<Subscription[]>(subPath(id))??[];
    if(!list.length)return 0;
    const k=await keys();
    const sent=await Promise.allSettled(list.map(s=>sendEndpoint(s.endpoint,k)));
    return sent.filter(r=>r.status==="fulfilled"&&r.value).length;
  }catch{return 0;}
}
