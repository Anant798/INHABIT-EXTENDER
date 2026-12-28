import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import express from "express";
import type { Server } from "node:http";
import { CATALOGUE } from "../catalogue";
import { openTemplateDatabase, shareTokenHash } from "./database";
import { templateService, TemplateError } from "./service";
import { templateRouter } from "./templates.routes";

async function api(t: TestContext, cidrs?:string) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-template-api-"));
  const {db,showroomId}=openTemplateDatabase(dir); const app=express(); app.use(templateRouter(templateService(db,showroomId,CATALOGUE),cidrs));
  const server:Server=app.listen(0,"127.0.0.1"); await new Promise<void>(resolve=>server.once("listening",resolve));
  t.after(async()=>{await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});db.close();});
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const address=server.address(); if(!address||typeof address==="string")throw new Error("No test server address."); const base=`http://127.0.0.1:${address.port}`;
  return {base,db,showroomId,request:(url:string,init?:RequestInit)=>fetch(base+url,init)};
}

test("templates persist with showroom identity and all defaults; product rows stay transactional", (t) => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-templates-")); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const initial=openTemplateDatabase(dir);let db=initial.db;const showroomId=initial.showroomId;const service=templateService(db,showroomId,CATALOGUE);
  const item=service.create({name:"Demo",choices:{}}); assert.equal(Object.keys(item.choices).length,12);
  assert.equal((db.prepare("SELECT count(*) n FROM template_products WHERE template_id=?").get(item.id) as {n:number}).n,12);
  db.close(); db=openTemplateDatabase(dir).db;
  assert.equal(showroomId,(db.prepare("SELECT id FROM showrooms").get() as {id:string}).id);
  assert.equal(templateService(db,showroomId,CATALOGUE).get(item.id).name,"Demo"); db.close();
});

test("migration 6 repairs old outbox trigger references without changing saved templates", (t) => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-outbox-repair-")); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const first=openTemplateDatabase(dir); const service=templateService(first.db,first.showroomId,CATALOGUE);
  const item=service.create({name:"Saved before trigger repair",choices:{tap:CATALOGUE.tap[1].value}});
  const savedChoices=item.choices; const savedSnapshot=item.product_snapshot;
  first.db.exec("DROP TRIGGER customer_new_sync_eligible; DROP TRIGGER customer_template_sync; DROP TRIGGER template_sync_update; DROP TRIGGER template_sync_delete; ALTER TABLE customers DROP COLUMN sync_eligible; CREATE TRIGGER template_sync_update AFTER UPDATE OF revision ON templates BEGIN INSERT INTO sync_outbox_v4(id,event_type,entity_id,payload,created_at,next_attempt_at) VALUES('stale-trigger','template.publish',NEW.id,'{}','now','now'); END; DELETE FROM schema_migrations WHERE version IN (6,7);");
  first.db.close();

  const migrated=openTemplateDatabase(dir); const repaired=templateService(migrated.db,migrated.showroomId,CATALOGUE);
  assert.deepEqual(repaired.get(item.id).choices,savedChoices);
  assert.deepEqual(repaired.get(item.id).product_snapshot,savedSnapshot);
  assert.equal((migrated.db.prepare("SELECT version FROM schema_migrations WHERE version=7").get() as {version:number}).version,7);
  assert.ok((migrated.db.pragma("table_info(customers)") as Array<{name:string}>).some((column)=>column.name==="sync_eligible"));
  assert.deepEqual(repaired.publish(item.id),{id:item.id,revision:2});
  assert.equal((migrated.db.prepare("SELECT count(*) n FROM sync_outbox WHERE event_type='template.publish' AND entity_id=?").get(item.id) as {n:number}).n,1);
  migrated.db.close();
});

test("customer and template sync outbox is durable and changes are recorded in database transactions",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-outbox-"));let {db,showroomId}=openTemplateDatabase(dir);t.after(()=>{if(db.open)db.close();});t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const service=templateService(db,showroomId,CATALOGUE);const customer=service.createCustomer({name:"Portal customer"});const template=service.create({name:"Portal design",choices:{}});service.associate(template.id,customer.id);assert.equal((db.prepare("SELECT count(*) n FROM sync_outbox WHERE acknowledged_at IS NULL").get() as {n:number}).n,2);service.update(template.id,{name:"Changed design",choices:{}});assert.equal((db.prepare("SELECT count(*) n FROM sync_outbox WHERE event_type='template.upserted'").get() as {n:number}).n,2);service.remove(template.id);assert.equal((db.prepare("SELECT count(*) n FROM sync_outbox WHERE event_type='template.deleted'").get() as {n:number}).n,1);db.close();({db,showroomId}=openTemplateDatabase(dir));assert.equal((db.prepare("SELECT count(*) n FROM sync_outbox WHERE acknowledged_at IS NULL").get() as {n:number}).n,4);
  assert.equal(showroomId,(db.prepare("SELECT id FROM showrooms").get() as {id:string}).id);
});

test("templates reject unknown catalogue values and delete only template-owned data", (t) => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-templates-")); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {db,showroomId}=openTemplateDatabase(dir); const service=templateService(db,showroomId,CATALOGUE);
  assert.throws(()=>service.create({name:"Bad",choices:{tap:"not-a-value"}}),TemplateError);
  const item=service.create({name:"Delete",choices:{}}); service.remove(item.id);
  assert.equal(service.list().length,0); assert.ok(CATALOGUE.tap.length>0); db.close();
});

test("trusted store can queue public template publish and unpublish without customer association",async t=>{
  const allowed=await api(t,"127.0.0.1/32");const blocked=await api(t);
  const created=await allowed.request("/templates",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Public design",choices:{}})});assert.equal(created.status,201);const template=await created.json() as {id:string};
  assert.equal((await blocked.request(`/templates/${template.id}/publish`,{method:"POST"})).status,403);
  const published=await allowed.request(`/templates/${template.id}/publish`,{method:"POST"});assert.equal(published.status,202);assert.deepEqual(await published.json(),{id:template.id,revision:2,state:"queued"});
  const queued=allowed.db.prepare("SELECT event_type,payload FROM sync_outbox WHERE entity_id=? AND acknowledged_at IS NULL ORDER BY created_at").all(template.id) as Array<{event_type:string;payload:string}>;assert.equal(queued.length,1);assert.equal(queued[0].event_type,"template.publish");const payload=JSON.parse(queued[0].payload) as {choices:Record<string,string>;product_snapshot:Record<string,unknown>;preview_images:string[]};assert.equal(Object.keys(payload.choices).length,12);assert.equal(Object.keys(payload.product_snapshot).length,12);assert.ok(payload.preview_images.length>0);
  const updated=await allowed.request(`/templates/${template.id}`,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Updated public design",choices:{tap:CATALOGUE.tap[1].value}})});assert.equal(updated.status,200);
  const unpublished=await allowed.request(`/templates/${template.id}/publish`,{method:"DELETE"});assert.equal(unpublished.status,202);const last=allowed.db.prepare("SELECT event_type,payload FROM sync_outbox WHERE entity_id=? AND event_type='template.unpublish' ORDER BY created_at DESC LIMIT 1").get(template.id) as {event_type:string;payload:string};assert.equal(last.event_type,"template.unpublish");assert.equal((JSON.parse(last.payload) as {revision:number}).revision,4);
});

test("preview references accept existing local asset forms and reject unsafe or oversized values",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-preview-"));const {db,showroomId}=openTemplateDatabase(dir);t.after(()=>db.close());t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const service=templateService(db,showroomId,CATALOGUE);
  const saved=service.create({name:"Valid previews",choices:{},preview_images:["/assets/logo.svg","/tile-image"]});assert.deepEqual(saved.preview_images,["/assets/logo.svg","/tile-image"]);assert.deepEqual(service.get(saved.id).preview_images,saved.preview_images);
  for(const preview of [["C:\\secret.png"],["../private.png"],["javascript:alert(1)"],["file:///secret.png"],["https://example.test/image.png"],["data:image/png;base64,AAAA"],[{url:"/assets/logo.svg"}],["/assets/"+"x".repeat(510)],[...Array(7).fill("/assets/a.png")]])assert.throws(()=>service.create({name:"Invalid",choices:{},preview_images:preview}),TemplateError);
});

test("template CRUD endpoints scope reads and writes; writes require trusted socket peer",async t=>{
  const blocked=await api(t); const denied=await blocked.request("/templates",{method:"POST",headers:{"content-type":"application/json","x-forwarded-for":"127.0.0.1"},body:JSON.stringify({name:"Denied",choices:{}})}); assert.equal(denied.status,403);assert.equal((await blocked.request("/templates")).status,403);assert.equal((await blocked.request("/templates/not-a-template")).status,403);
  const allowed=await api(t,"127.0.0.1/32"); const create=await allowed.request("/templates",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"API demo",choices:{tap:CATALOGUE.tap[1].value}})}); assert.equal(create.status,201); const item=await create.json() as {id:string;choices:Record<string,string>}; assert.equal(Object.keys(item.choices).length,12);
  assert.equal((await allowed.request("/templates")).status,200); assert.equal((await allowed.request(`/templates/${item.id}`)).status,200);
  const update=await allowed.request(`/templates/${item.id}`,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Updated",choices:{}})}); assert.equal(update.status,200); assert.equal(((await update.json()) as {name:string}).name,"Updated");
  const customerResponse=await allowed.request("/customers",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Shared customer"})});const customer=await customerResponse.json() as {id:string};assert.equal(customerResponse.status,201);
  assert.equal((await allowed.request(`/templates/${item.id}/customer`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({customer_id:customer.id})})).status,204);
  const shareResponse=await allowed.request(`/templates/${item.id}/share`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({customer_id:customer.id})});const share=await shareResponse.json() as {access_token:string};assert.equal(shareResponse.status,201);
  assert.equal((await allowed.request("/customer/templates")).status,401);const sharedResponse=await allowed.request("/customer/templates",{headers:{authorization:`Bearer ${share.access_token}`}});assert.equal(sharedResponse.status,200);assert.equal(((await sharedResponse.json()) as Array<{id:string}>)[0].id,item.id);
  assert.equal((await allowed.request(`/templates/${item.id}/share/${customer.id}`,{method:"DELETE"})).status,204);assert.equal((await allowed.request("/customer/templates",{headers:{authorization:`Bearer ${share.access_token}`}})).status,404);
  assert.equal((await allowed.request(`/templates/${item.id}`,{method:"DELETE"})).status,204); assert.equal((await allowed.request(`/templates/${item.id}`)).status,404);
  const invalid=await allowed.request("/templates",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Bad",choices:{tap:"bogus"}})}); const invalidJson:unknown=await invalid.json(); assert.equal(invalid.status,400); assert.deepEqual(invalidJson,{error:"Unknown tap value: bogus"});
  assert.equal((await allowed.request("/customers",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"No extra",unexpected:"data"})})).status,400);
  assert.equal((await allowed.request("/customers",{method:"POST",headers:{"content-type":"application/json"},body:"{"})).status,400);
  assert.equal((await blocked.request("/templates/x/share",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({customer_id:customer.id})})).status,403);
  for(const preview of [["/assets/ok.png"],["javascript:alert(1)"],[{url:"/assets/ok.png"}],Array(7).fill("/assets/a.png"),["/assets/"+"x".repeat(520)]]){const response=await allowed.request("/templates",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Preview",choices:{},preview_images:preview})});assert.equal(response.status,preview[0]==="/assets/ok.png"?201:400);await response.arrayBuffer();}
  const oversized=await allowed.request("/templates",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Large",choices:{},preview_images:["/assets/"+"x".repeat(70_000)]})});assert.equal(oversized.status,413);assert.deepEqual(await oversized.json(),{error:"Request body exceeds the 64 KB limit."});
  for(const [url,method] of [["/customers","POST"],["/templates/x/share","POST"],["/templates/x/share/customer","DELETE"]] as const){const response=await allowed.request(url,{method,headers:{"content-type":"application/json"},body:JSON.stringify({name:"x".repeat(70_000)})});assert.equal(response.status,413);await response.arrayBuffer();}
});

test("customers own multiple templates; share links isolate access and revoke cleanly",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-customer-"));const {db,showroomId}=openTemplateDatabase(dir);t.after(()=>db.close());t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const service=templateService(db,showroomId,CATALOGUE);
  const a=service.createCustomer({name:"Customer A"}),b=service.createCustomer({name:"Customer B"});const first=service.create({name:"First",choices:{}}),second=service.create({name:"Second",choices:{}});service.associate(first.id,a.id);service.associate(second.id,a.id);
  assert.throws(()=>service.associate(first.id,b.id),(e:unknown)=>e instanceof TemplateError&&e.status===409);assert.throws(()=>service.associate("missing",a.id),(e:unknown)=>e instanceof TemplateError&&e.status===404);
  const token=service.share(first.id,a.id);assert.equal(token.length,43);assert.equal(service.shared(token).length,1);assert.equal(service.shared(token)[0].id,first.id);assert.throws(()=>service.shared(randomUUID()),TemplateError);assert.throws(()=>service.share(first.id,a.id),(e:unknown)=>e instanceof TemplateError&&e.status===409);
  assert.throws(()=>service.share(second.id,b.id),(e:unknown)=>e instanceof TemplateError&&e.status===409);service.revoke(first.id,a.id);assert.throws(()=>service.shared(token),(e:unknown)=>e instanceof TemplateError&&e.status===404);
  const rotated=service.share(first.id,a.id);assert.notEqual(rotated,token);assert.throws(()=>service.shared(token),(e:unknown)=>e instanceof TemplateError&&e.status===404);assert.equal(service.shared(rotated)[0].id,first.id);db.prepare("UPDATE template_shares SET expires_at=? WHERE token_hash=?").run("2000-01-01T00:00:00.000Z",shareTokenHash(rotated));assert.throws(()=>service.shared(rotated),(e:unknown)=>e instanceof TemplateError&&e.status===404);
});

test("migration preserves legacy templates and leaves them unassigned and unshared",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"inhabit-legacy-"));let {db,showroomId}=openTemplateDatabase(dir);t.after(()=>{if(db.open)db.close();});t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const service=templateService(db,showroomId,CATALOGUE);const legacy=service.create({name:"Legacy",choices:{tap:"B"}});
  db.exec("DROP TABLE template_shares; DROP TABLE customer_templates; DROP TABLE customers; DELETE FROM schema_migrations WHERE version IN (2,3)");db.close();({db,showroomId}=openTemplateDatabase(dir));
  const migrated=templateService(db,showroomId,CATALOGUE);assert.equal(migrated.get(legacy.id).name,"Legacy");assert.equal((db.prepare("SELECT count(*) n FROM customer_templates WHERE template_id=?").get(legacy.id) as {n:number}).n,0);const customer=migrated.createCustomer({name:"Later customer"});assert.throws(()=>migrated.share(legacy.id,customer.id),(e:unknown)=>e instanceof TemplateError&&e.status===409);db.close();
});
