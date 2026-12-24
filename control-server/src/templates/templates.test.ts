import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import express from "express";
import type { Server } from "node:http";
import { CATALOGUE } from "../catalogue";
import { openTemplateDatabase } from "./database";
import { templateService, TemplateError } from "./service";
import { templateRouter } from "./templates.routes";

async function api(t: TestContext, cidrs?:string) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-template-api-"));
  const {db,showroomId}=openTemplateDatabase(dir); const app=express(); app.use(express.json(),templateRouter(templateService(db,showroomId,CATALOGUE),cidrs));
  const server:Server=app.listen(0,"127.0.0.1"); await new Promise<void>(resolve=>server.once("listening",resolve));
  t.after(async()=>{await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});db.close();});
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const address=server.address(); if(!address||typeof address==="string")throw new Error("No test server address."); const base=`http://127.0.0.1:${address.port}`;
  return {base,request:(url:string,init?:RequestInit)=>fetch(base+url,init)};
}

test("templates persist with showroom identity and all defaults; product rows stay transactional", (t) => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-templates-")); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let {db,showroomId}=openTemplateDatabase(dir); const service=templateService(db,showroomId,CATALOGUE);
  const item=service.create({name:"Demo",choices:{}}); assert.equal(Object.keys(item.choices).length,12);
  assert.equal((db.prepare("SELECT count(*) n FROM template_products WHERE template_id=?").get(item.id) as {n:number}).n,12);
  db.close(); ({db,showroomId}=openTemplateDatabase(dir));
  assert.equal(showroomId,(db.prepare("SELECT id FROM showrooms").get() as {id:string}).id);
  assert.equal(templateService(db,showroomId,CATALOGUE).get(item.id).name,"Demo"); db.close();
});

test("templates reject unknown catalogue values and delete only template-owned data", (t) => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-templates-")); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {db,showroomId}=openTemplateDatabase(dir); const service=templateService(db,showroomId,CATALOGUE);
  assert.throws(()=>service.create({name:"Bad",choices:{tap:"not-a-value"}}),TemplateError);
  const item=service.create({name:"Delete",choices:{}}); service.remove(item.id);
  assert.equal(service.list().length,0); assert.ok(CATALOGUE.tap.length>0); db.close();
});

test("template CRUD endpoints scope reads and writes; writes require trusted socket peer",async t=>{
  const blocked=await api(t); const denied=await blocked.request("/templates",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Denied",choices:{}})}); assert.equal(denied.status,403);
  const allowed=await api(t,"127.0.0.1/32"); const create=await allowed.request("/templates",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"API demo",choices:{tap:CATALOGUE.tap[1].value}})}); assert.equal(create.status,201); const item=await create.json() as {id:string;choices:Record<string,string>}; assert.equal(Object.keys(item.choices).length,12);
  assert.equal((await allowed.request("/templates")).status,200); assert.equal((await allowed.request(`/templates/${item.id}`)).status,200);
  const update=await allowed.request(`/templates/${item.id}`,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Updated",choices:{}})}); assert.equal(update.status,200); assert.equal(((await update.json()) as {name:string}).name,"Updated");
  assert.equal((await allowed.request(`/templates/${item.id}`,{method:"DELETE"})).status,204); assert.equal((await allowed.request(`/templates/${item.id}`)).status,404);
  const invalid=await allowed.request("/templates",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Bad",choices:{tap:"bogus"}})}); const invalidJson:unknown=await invalid.json(); assert.equal(invalid.status,400); assert.deepEqual(invalidJson,{error:"Unknown tap value: bogus"});
});
