import { test } from "node:test";
import assert from "node:assert/strict";
import { mineiroInboxPage, stampMineiroInbox } from "../src/lib/mineiro-inbox.server.mjs";
const row = (id) => ({ kind:"conversation", whatsappSource:"lovable", whatsappMessageId:id, notes:id, phone:"5537000000000", customerName:"Fixture", whatsappMessageType:"text" });
test("Pages signed captures in commit order without exporting name or phone",()=>{
  const a = stampMineiroInbox({manualCaptures:[row("B"),row("A"),row("historic")]},2,8);
  const b = stampMineiroInbox({manualCaptures:[row("C"),...a.manualCaptures]},1,11);
  const p1 = mineiroInboxPage(b,"0.0",1);
  assert.equal(p1.next_cursor,"8.1"); assert.equal(p1.has_more,true);
  assert.deepEqual(p1.messages,[{message_id:"A",received_at:null,type:"text",text:"A"}]);
  const p2 = mineiroInboxPage(b,p1.next_cursor);
  assert.deepEqual(p2.messages.map(r=>r.message_id),["B","C"]); assert.equal(p2.next_cursor,"11.1");
  assert.deepEqual(mineiroInboxPage(b,p2.next_cursor).messages,[]);
  assert.equal(a.manualCaptures[2].n8nRevision,undefined);
});
test("Refuses absent state and ignores non-WhatsApp entries",()=>{
  assert.throws(()=>mineiroInboxPage({},"0.0"));
  const a = {manualCaptures:[{ ...row("not-official"), whatsappSource:"other", n8nRevision:1, n8nIndex:1 }]};
  assert.deepEqual(mineiroInboxPage(a,"0.0"),{next_cursor:"0.0",has_more:false,messages:[]});
});

test("HTTP route denies reads without its own token, then returns only the authorized page", async () => {
  const { readFile } = await import("node:fs/promises");
  const { createRequire } = await import("node:module");
  const { runInNewContext } = await import("node:vm");
  const localRequire = createRequire(import.meta.url);
  const ts = localRequire("typescript");
  const src = await readFile(new URL("../src/routes/api/public/n8n/mineiro/inbox.ts", import.meta.url),"utf8");
  const code = ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  let reads=0;
  const state=stampMineiroInbox({manualCaptures:[row("A")]},1,1);
  const db={from(table){assert.equal(table,"crm_state"); reads++;return {select:()=>({eq:()=>({maybeSingle:async()=>({data:{state},error:null})})})};}};
  const SDK={
    "@tanstack/react-router": {createFileRoute: () => config => config},
    "@/lib/mineiro-inbox.server.mjs":{mineiroInboxPage},
    "@/integrations/supabase/client.server":{supabaseAdmin:db},
  };
  const exports={},secret="A".repeat(43),env={};
  runInNewContext(code,{exports,require:id=>SDK[id]??localRequire(id),URL,Response,process:{env}});
  const call=(token,after="0.0")=>exports.Route.server.handlers.GET({request:new Request("https://unit.test/?after="+after,{headers:token?{Authorization:"Bearer "+token}:{}})});
  assert.equal((await call(secret)).status,401);
  env.MINEIRO_N8N_READ_TOKEN=secret;
  assert.equal((await call("wrong")).status,401);
  assert.equal((await call(secret,"invalid")).status,400);
  assert.equal(reads,0);
  const ok=await call(secret);
  assert.equal(ok.status,200);
  assert.equal(ok.headers.get("Cache-Control"),"private, no-store");
  assert.equal((await ok.json()).messages[0].message_id,"A");
  assert.equal(reads,1);
});
