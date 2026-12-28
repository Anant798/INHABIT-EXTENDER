import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import argon2 from "argon2";
import type { Server } from "node:http";
import { app } from "./server";
import { migrate, pool } from "./db";

const configured=Boolean(process.env.DATABASE_URL && !process.env.DATABASE_URL.includes("ENTER_URL_ENCODED_PASSWORD_HERE"));
const sha=(value:string)=>createHash("sha256").update(value).digest();
const publicCategories=["tap","commode","washbasin","showerhead","walltile","lighting","tapfinish","showerheadfinish","commodefinish","commodelidfinish","washbasinfinish","screenfinish"] as const;
async function post(base:string,path:string,body:unknown,headers:Record<string,string>={}){return fetch(`${base}${path}`,{method:"POST",headers:{"content-type":"application/json",origin:process.env.PUBLIC_ORIGIN??"http://localhost:5174",...headers},body:JSON.stringify(body)});}

test("activation is single-use, sessions are revocable, designs remain customer-scoped, and stale sync cannot resurrect a deletion",{skip:configured ? false : "Set a valid DATABASE_URL in cloud-service/.env to run PostgreSQL integration tests."},async t=>{
  await migrate();const showroomId=randomUUID();const deviceToken=randomBytes(32).toString("base64url");const deviceHash=sha(deviceToken).toString("hex");const ownerId=randomUUID();const strangerId=randomUUID();const pendingId=randomUUID();const templateId=randomUUID();const privateTemplateId=randomUUID();const pendingName=`portal-${pendingId.slice(0,8)}`;const passwordHash=await argon2.hash("customer-password-123",{type:argon2.argon2id});
  await pool.query("INSERT INTO showrooms(id,name) VALUES($1,'test showroom')",[showroomId]);await pool.query("INSERT INTO showroom_devices(showroom_id,name,credential_hash) VALUES($1,'test device',$2) RETURNING id",[showroomId,deviceHash]);
  await pool.query("INSERT INTO customers(id,username,username_norm,display_name,status,password_hash) VALUES($1,$2,$2,'Portal owner','active',$3),($4,$5,$5,'Another person','active',$3),($6,$7,$7,'Pending customer','pending',NULL)",[ownerId,pendingName,passwordHash,strangerId,`other-${pendingName}`,pendingId,`pending-${pendingName}`]);
  await pool.query("INSERT INTO customer_showroom_links(customer_id,showroom_id,local_customer_id,state,actor) VALUES($1,$3,$2,'linked','test'),($4,$3,$5,'linked','test'),($6,$3,$7,'linked','test')",[ownerId,randomUUID(),showroomId,strangerId,randomUUID(),pendingId,randomUUID()]);
  await pool.query("INSERT INTO templates(id,customer_id,origin_showroom_id,local_template_id,name,choices,product_snapshot,preview_images,revision,created_at,updated_at) VALUES($1,$2,$3,$4,'Owner design','{}','{}','[]',1,now(),now()),($5,$6,$3,$7,'Other design','{}','{}','[]',1,now(),now())",[templateId,ownerId,showroomId,randomUUID(),privateTemplateId,strangerId,randomUUID()]);
  const server:Server=app.listen(0,"127.0.0.1");await new Promise<void>(resolve=>server.once("listening",resolve));const address=server.address();assert.ok(address&&typeof address!=="string");const base=`http://127.0.0.1:${address.port}`;
  t.after(async()=>{await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});await pool.query("DELETE FROM audit_events WHERE showroom_id=$1 OR customer_id=ANY($2::uuid[])",[showroomId,[ownerId,strangerId,pendingId]]);await pool.query("DELETE FROM templates WHERE origin_showroom_id=$1",[showroomId]);await pool.query("DELETE FROM sync_events WHERE showroom_id=$1",[showroomId]);await pool.query("DELETE FROM template_tombstones WHERE origin_showroom_id=$1",[showroomId]);await pool.query("DELETE FROM customer_showroom_links WHERE showroom_id=$1",[showroomId]);await pool.query("DELETE FROM showroom_devices WHERE showroom_id=$1",[showroomId]);await pool.query("DELETE FROM showrooms WHERE id=$1",[showroomId]);await pool.query("DELETE FROM customers WHERE id=ANY($1::uuid[])",[[ownerId,strangerId,pendingId]]);});
  const issued=await post(base,`/v1/showrooms/${showroomId}/customers/${pendingId}/activation`,{}, {"x-inhabit-device":deviceToken});assert.equal(issued.status,201);const activation=(await issued.json() as {activation_credential:string}).activation_credential;assert.equal(activation.length,43);const stored=await pool.query("SELECT token_hash FROM account_activations WHERE customer_id=$1 AND consumed_at IS NULL",[pendingId]);assert.equal(stored.rows.length,1);assert.deepEqual(stored.rows[0].token_hash,sha(activation));
  const activated=await post(base,"/auth/activate",{username:`pending-${pendingName}`,activation_credential:activation,password:"new-customer-password-123"});assert.equal(activated.status,204);const replay=await post(base,"/auth/activate",{username:`pending-${pendingName}`,activation_credential:activation,password:"another-customer-password-123"});assert.equal(replay.status,400);
  const login=await post(base,"/auth/login",{username:`pending-${pendingName}`,password:"new-customer-password-123"});assert.equal(login.status,200);const loginBody=await login.json() as {csrf_token:string};const cookie=login.headers.get("set-cookie")?.split(";")[0];assert.ok(cookie);const designs=await fetch(`${base}/me/designs`,{headers:{cookie}});assert.equal(designs.status,200);assert.deepEqual((await designs.json() as {templates:unknown[]}).templates,[]);
  const ownerLogin=await post(base,"/auth/login",{username:pendingName,password:"customer-password-123"});const ownerCookie=ownerLogin.headers.get("set-cookie")?.split(";")[0];assert.ok(ownerCookie);const ownerDesigns=await fetch(`${base}/me/designs`,{headers:{cookie:ownerCookie}});assert.equal((await ownerDesigns.json() as {templates:unknown[]}).templates.length,1);
  const wrong=await fetch(`${base}/me/designs/${privateTemplateId}`,{headers:{cookie:ownerCookie}});assert.equal(wrong.status,404);const logout=await post(base,"/auth/logout",{}, {cookie:ownerCookie,"x-csrf-token":(await ownerLogin.json() as {csrf_token:string}).csrf_token});assert.equal(logout.status,204);assert.equal((await fetch(`${base}/me`,{headers:{cookie:ownerCookie}})).status,401);assert.ok(loginBody.csrf_token.length>30);
  const localCustomerId=randomUUID();await pool.query("INSERT INTO customer_showroom_links(customer_id,showroom_id,local_customer_id,state,actor) VALUES($1,$2,$3,'linked','test')",[ownerId,showroomId,localCustomerId]);const localTemplateId=randomUUID();const event=(id:string,type:string,payload:unknown)=>post(base,`/v1/showrooms/${showroomId}/sync/events`,{event_id:id,type,payload},{"x-inhabit-device":deviceToken});const upsertPayload={local_template_id:localTemplateId,template_id:localTemplateId,local_customer_id:localCustomerId,revision:2,name:"Synced design",choices:{tap:"A"},product_snapshot:{tap:{value:"A",name:"Tap"}},preview_images:[],created_at:new Date().toISOString(),updated_at:new Date().toISOString()};const upsertId=randomUUID();assert.equal((await event(upsertId,"template.upserted",upsertPayload)).status,200);assert.equal((await event(upsertId,"template.upserted",upsertPayload)).status,200);const deleted=await event(randomUUID(),"template.deleted",{template_id:localTemplateId,revision:3});assert.equal(deleted.status,200);const audit=await pool.query("SELECT template_id FROM audit_events WHERE showroom_id=$1 AND action='template.synced' AND customer_id=$2",[showroomId,ownerId]);assert.equal(audit.rows.length,1);assert.equal(audit.rows[0].template_id,null);const stale=await event(randomUUID(),"template.upserted",upsertPayload);assert.equal(stale.status,200);const count=await pool.query("SELECT count(*)::int AS count FROM templates WHERE origin_showroom_id=$1 AND local_template_id=$2",[showroomId,localTemplateId]);assert.equal(count.rows[0].count,0);
});

test("showroom sync creates a customer and makes multiple synced designs available after activation",{skip:configured ? false : "Set a valid DATABASE_URL in cloud-service/.env to run PostgreSQL integration tests."},async t=>{
  await migrate();
  const showroomId=randomUUID();
  const localCustomerId=randomUUID();
  const deviceToken=randomBytes(32).toString("base64url");
  const deviceHash=sha(deviceToken).toString("hex");
  const username=`portal-${randomUUID().slice(0,8)}`;
  let customerId:string|undefined;
  await pool.query("INSERT INTO showrooms(id,name) VALUES($1,'sync integration showroom')",[showroomId]);
  await pool.query("INSERT INTO showroom_devices(showroom_id,name,credential_hash) VALUES($1,'sync integration device',$2)",[showroomId,deviceHash]);
  const server:Server=app.listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>server.once("listening",resolve));
  const address=server.address();
  assert.ok(address&&typeof address!=="string");
  const base=`http://127.0.0.1:${address.port}`;
  t.after(async()=>{
    await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});
    const customerIds=customerId?[customerId]:[];
    await pool.query("DELETE FROM audit_events WHERE showroom_id=$1 OR customer_id=ANY($2::uuid[])",[showroomId,customerIds]);
    await pool.query("DELETE FROM templates WHERE origin_showroom_id=$1",[showroomId]);
    await pool.query("DELETE FROM sync_events WHERE showroom_id=$1",[showroomId]);
    await pool.query("DELETE FROM template_tombstones WHERE origin_showroom_id=$1",[showroomId]);
    await pool.query("DELETE FROM customer_showroom_links WHERE showroom_id=$1",[showroomId]);
    await pool.query("DELETE FROM showroom_devices WHERE showroom_id=$1",[showroomId]);
    await pool.query("DELETE FROM showrooms WHERE id=$1",[showroomId]);
    if(customerId)await pool.query("DELETE FROM customers WHERE id=$1",[customerId]);
  });

  const sync=(eventId:string,type:string,payload:unknown,credential=deviceToken)=>post(base,`/v1/showrooms/${showroomId}/sync/events`,{event_id:eventId,type,payload},{"x-inhabit-device":credential});
  const createEventId=randomUUID();
  const createPayload={local_customer_id:localCustomerId,username,display_name:"Integration customer"};
  const created=await sync(createEventId,"customer.created",createPayload);
  assert.equal(created.status,200);
  const createdBody=await created.json() as {customer_id:string;state:string};
  customerId=createdBody.customer_id;
  assert.equal(createdBody.state,"activation_pending");
  assert.equal((await sync(createEventId,"customer.created",createPayload)).status,200);
  assert.equal((await sync(randomUUID(),"customer.created",createPayload,"x".repeat(43))).status,401);

  const designIds=[randomUUID(),randomUUID()];
  for(const [index,templateId] of designIds.entries()){
    const now=new Date().toISOString();
    const payload={local_template_id:templateId,template_id:templateId,local_customer_id:localCustomerId,revision:1,name:`Synced design ${index+1}`,choices:{tap:"A"},product_snapshot:{tap:{value:"A",name:"Tap"}},preview_images:[],created_at:now,updated_at:now};
    assert.equal((await sync(randomUUID(),"template.upserted",payload)).status,200);
  }

  const issued=await post(base,`/v1/showrooms/${showroomId}/customers/${customerId}/activation`,{}, {"x-inhabit-device":deviceToken});
  assert.equal(issued.status,201);
  const activation=(await issued.json() as {activation_credential:string}).activation_credential;
  assert.equal((await post(base,"/auth/activate",{username,activation_credential:activation,password:"sync-customer-password-123"})).status,204);
  const login=await post(base,"/auth/login",{username,password:"sync-customer-password-123"});
  assert.equal(login.status,200);
  const cookie=login.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);
  const designs=await fetch(`${base}/me/designs`,{headers:{cookie}});
  assert.equal(designs.status,200);
  const result=await designs.json() as {templates:Array<{id:string;name:string}>};
  assert.deepEqual(result.templates.map(item=>item.id).sort(),designIds.sort());
  assert.deepEqual(result.templates.map(item=>item.name).sort(),["Synced design 1","Synced design 2"]);
  assert.equal((await fetch(`${base}/me/designs/${designIds[0]}`,{headers:{cookie}})).status,200);
  assert.equal((await post(base,"/auth/logout",{}, {cookie,"x-csrf-token":(await login.json() as {csrf_token:string}).csrf_token})).status,204);
  assert.equal((await fetch(`${base}/me`,{headers:{cookie}})).status,401);
});

test("public templates publish, update and unpublish using a revocable showroom device credential",{skip:configured ? false : "Set a valid DATABASE_URL in cloud-service/.env to run PostgreSQL integration tests."},async t=>{
  await migrate();
  const showroomId=randomUUID(),templateId=randomUUID(),privateCustomerId=randomUUID(),privateTemplateId=randomUUID();
  const deviceToken=randomBytes(32).toString("base64url");
  const choices=Object.fromEntries(publicCategories.map((category,index)=>[category,String.fromCharCode(65+index)]));
  const productSnapshot=Object.fromEntries(publicCategories.map((category,index)=>[category,{value:String.fromCharCode(65+index),name:`${category} product`,brand:"Inhabit catalogue",image:"/assets/thumb-tap-A.png"}]));
  await pool.query("INSERT INTO showrooms(id,name) VALUES($1,'public template integration showroom')",[showroomId]);
  await pool.query("INSERT INTO showroom_devices(showroom_id,name,credential_hash) VALUES($1,'temporary publish device',$2)",[showroomId,sha(deviceToken).toString("hex")]);
  await pool.query("INSERT INTO customers(id,username,username_norm,display_name,status) VALUES($1,$2,$2,'Future customer record','pending')",[privateCustomerId,`private-${privateCustomerId.slice(0,8)}`]);
  await pool.query("INSERT INTO templates(id,customer_id,origin_showroom_id,local_template_id,name,choices,product_snapshot,preview_images,revision,created_at,updated_at) VALUES($1,$2,$3,$4,'Private future template','{}','{}','[]',1,now(),now())",[privateTemplateId,privateCustomerId,showroomId,privateTemplateId]);
  const server:Server=app.listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>server.once("listening",resolve));
  let restarted:Server|undefined;
  const address=server.address();assert.ok(address&&typeof address!=="string");
  const base=`http://127.0.0.1:${address.port}`;
  const device={"x-inhabit-device":deviceToken};
  const closeServer=async(target:Server)=>{if(target.listening)await new Promise<void>(resolve=>{target.close(()=>resolve());target.closeAllConnections();});};
  t.after(async()=>{
    await closeServer(server);
    if(restarted)await closeServer(restarted);
    await pool.query("DELETE FROM audit_events WHERE showroom_id=$1 OR customer_id=$2",[showroomId,privateCustomerId]);
    await pool.query("DELETE FROM templates WHERE origin_showroom_id=$1",[showroomId]);
    await pool.query("DELETE FROM showroom_devices WHERE showroom_id=$1",[showroomId]);
    await pool.query("DELETE FROM showrooms WHERE id=$1",[showroomId]);
    await pool.query("DELETE FROM customers WHERE id=$1",[privateCustomerId]);
  });

  assert.equal((await fetch(`${base}/templates`)).status,200);
  const before=await (await fetch(`${base}/templates`)).json() as {templates:Array<{id:string}>};
  assert.ok(!before.templates.some(item=>item.id===privateTemplateId));
  assert.equal((await fetch(`${base}/templates/${privateTemplateId}`)).status,404);
  const body={name:"Published bathroom",choices,product_snapshot:productSnapshot,preview_images:["/assets/thumb-tap-A.png"],revision:1,created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
  const privateWritePath=`/v1/showrooms/${showroomId}/templates/${privateTemplateId}`;
  assert.equal((await fetch(`${base}${privateWritePath}`,{method:"PUT",headers:{"content-type":"application/json",...device},body:JSON.stringify(body)})).status,409);
  const privatePersisted=await pool.query("SELECT customer_id,published FROM templates WHERE id=$1",[privateTemplateId]);assert.equal(privatePersisted.rows[0].customer_id,privateCustomerId);assert.equal(privatePersisted.rows[0].published,false);
  const writePath=`/v1/showrooms/${showroomId}/templates/${templateId}`;
  assert.equal((await fetch(`${base}${writePath}`,{method:"PUT",headers:{"content-type":"application/json",...device},body:JSON.stringify(body)})).status,200);
  assert.equal((await fetch(`${base}${writePath}`,{method:"PUT",headers:{"content-type":"application/json","x-inhabit-device":"x"},body:JSON.stringify({...body,revision:2})})).status,401);
  const publicList=await (await fetch(`${base}/templates`)).json() as {templates:Array<{id:string;choices:Record<string,string>;preview_images:string[]}>};
  assert.equal(publicList.templates.length,1);
  assert.equal(publicList.templates[0].id,templateId);
  assert.deepEqual(Object.keys(publicList.templates[0].choices).sort(),[...publicCategories].sort());
  assert.deepEqual(publicList.templates[0].preview_images,["/assets/thumb-tap-A.png"]);
  assert.equal((await fetch(`${base}/templates/${templateId}`)).status,200);

  const updated={...body,name:"Updated published bathroom",revision:2,updated_at:new Date().toISOString(),choices:{...choices,tap:"D"}};
  assert.equal((await fetch(`${base}${writePath}`,{method:"PUT",headers:{"content-type":"application/json",...device},body:JSON.stringify(updated)})).status,200);
  const detail=await (await fetch(`${base}/templates/${templateId}`)).json() as {name:string;choices:Record<string,string>;product_snapshot:Record<string,unknown>};
  assert.equal(detail.name,"Updated published bathroom");
  assert.equal(detail.choices.tap,"D");
  assert.equal(Object.keys(detail.product_snapshot).length,12);

  await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});
  const restartedServer:Server=app.listen(0,"127.0.0.1");restarted=restartedServer;
  await new Promise<void>(resolve=>restartedServer.once("listening",resolve));
  const restartedAddress=restartedServer.address();assert.ok(restartedAddress&&typeof restartedAddress!=="string");
  const restartedBase=`http://127.0.0.1:${restartedAddress.port}`;
  const afterRestart=await fetch(`${restartedBase}/templates/${templateId}`);
  assert.equal(afterRestart.status,200);

  assert.equal((await fetch(`${restartedBase}${writePath}`,{method:"DELETE",headers:{"content-type":"application/json",...device},body:JSON.stringify({revision:3})})).status,200);
  assert.equal((await fetch(`${restartedBase}/templates/${templateId}`)).status,404);
  const persisted=await pool.query("SELECT published,revision,product_snapshot FROM templates WHERE id=$1",[templateId]);
  assert.equal(persisted.rows[0].published,false);
  assert.equal(Number(persisted.rows[0].revision),3);
  assert.equal(Object.keys(persisted.rows[0].product_snapshot).length,12);
  await pool.query("UPDATE showroom_devices SET revoked_at=now() WHERE showroom_id=$1",[showroomId]);
  assert.equal((await fetch(`${restartedBase}${writePath}`,{method:"PUT",headers:{"content-type":"application/json",...device},body:JSON.stringify({...body,revision:4})})).status,401);
  await closeServer(restartedServer);restarted=undefined;
});
