import { randomUUID, randomBytes } from "node:crypto";
import type Database from "better-sqlite3";
import type { Catalogue } from "../generated/catalogue/catalogue";
import { CATEGORIES, type Category } from "../catalogue";
import { shareTokenHash } from "./database";

export class TemplateError extends Error { constructor(readonly status: number, message: string) { super(message); } }
type Template = { id: string; name: string; choices: Record<string,string>; product_snapshot: Record<string,unknown>; preview_images: unknown[]; created_at: string; updated_at: string };
export type TemplateInput = { name?: unknown; choices?: unknown; preview_images?: unknown; customer_id?: unknown; claim_token?:unknown; email?: unknown };
export interface TemplateService { showroomId:string; list:()=>Template[]; get:(id:string)=>Template; create:(body:TemplateInput)=>Template; update:(id:string,body:TemplateInput)=>Template; remove:(id:string)=>void; publish:(id:string)=>{id:string;revision:number}; unpublish:(id:string)=>{id:string;revision:number}; createCustomer:(body:CustomerInput)=>Customer; customers:()=>Customer[]; customerTemplates:(customerId:string)=>Template[]; linkCustomerAccount:(customerId:string,globalId:string)=>void; associate:(templateId:string,customerId:string)=>void; share:(templateId:string,customerId:string)=>string; revoke:(templateId:string,customerId:string)=>void; shared:(token:string)=>Template[] }
export type CustomerInput={name?:unknown;email?:unknown};
type Customer={id:string;name:string;email:string|null;username:string|null;global_customer_id:string|null;account_state:string;created_at:string;updated_at:string};
export const MAX_PREVIEW_IMAGES=6;
export const MAX_PREVIEW_REFERENCE_LENGTH=512;
const PREVIEW_ASSET=/^\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
export function validatePreviewImages(value:unknown):string[]{
  if(!Array.isArray(value))throw new TemplateError(400,"preview_images must be an array.");
  if(value.length>MAX_PREVIEW_IMAGES)throw new TemplateError(400,`preview_images may contain at most ${MAX_PREVIEW_IMAGES} images.`);
  const refs:string[]=[];
  for(const image of value){
    if(typeof image!=="string")throw new TemplateError(400,"Each preview image must be a local image reference string.");
    if(image.length>MAX_PREVIEW_REFERENCE_LENGTH)throw new TemplateError(400,`Preview image references may not exceed ${MAX_PREVIEW_REFERENCE_LENGTH} characters.`);
    if(image!=="/tile-image"&&!PREVIEW_ASSET.test(image))throw new TemplateError(400,"Preview images must reference /assets/<filename> or /tile-image.");
    refs.push(image);
  }
  return refs;
}
export function templateService(db: Database.Database, showroomId: string, catalogue: Catalogue) {
  function get(id:string): Template { const r=db.prepare("SELECT * FROM templates WHERE id=? AND showroom_id=?").get(id,showroomId) as Record<string,unknown>|undefined; if(!r) throw new TemplateError(404,"Template not found."); return row(r); }
  function compose(name: unknown, choices: unknown, preview: unknown = [] as unknown[]) {
    if (typeof name !== "string" || !name.trim() || name.trim().length > 120) throw new TemplateError(400,"Name must be 1–120 characters.");
    if (!choices || typeof choices !== "object" || Array.isArray(choices)) throw new TemplateError(400,"choices must be an object.");
    const input = choices as Record<string,unknown>; const resolved: Record<string,string> = {}; const snapshot: Record<string,unknown> = {};
    for (const c of CATEGORIES) {
      const options = catalogue[c]; const value = input[c] === undefined ? options[0].value : input[c];
      if (typeof value !== "string") throw new TemplateError(400,`Invalid ${c} selection.`);
      const option = options.find(o => o.value === value); if (!option) throw new TemplateError(400,`Unknown ${c} value: ${value}`);
      resolved[c] = value; snapshot[c] = { ...option };
    }
    if (Object.keys(input).some(k => !CATEGORIES.includes(k as Category))) throw new TemplateError(400,"Unknown choice category.");
    const suppliedPreview=validatePreviewImages(preview);
    const productPreviews=["walltile","washbasin","tap","showerhead","commode"]
      .map((category)=>{const product=snapshot[category];return product&&typeof product==="object"&&!Array.isArray(product)?(product as Record<string,unknown>).image:undefined;})
      .filter((image):image is string=>typeof image==="string");
    const previewImages=suppliedPreview.length?suppliedPreview:validatePreviewImages([...new Set(productPreviews)].slice(0,MAX_PREVIEW_IMAGES));
    return { name:name.trim(), choices:resolved, snapshot, preview:previewImages };
  }
  const products = db.prepare("INSERT INTO template_products(id,template_id,category,option_value,product_snapshot) VALUES (?,?,?,?,?)");
  const insert = db.transaction((id:string, data:ReturnType<typeof compose>, now:string) => {
    db.prepare("INSERT INTO templates(id,showroom_id,name,choices,product_snapshot,preview_images,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
      .run(id,showroomId,data.name,JSON.stringify(data.choices),JSON.stringify(data.snapshot),JSON.stringify(data.preview),now,now);
    for (const c of CATEGORIES) products.run(randomUUID(),id,c,data.choices[c],JSON.stringify(data.snapshot[c]));
  });
  function row(r: Record<string,unknown>): Template {
    const choices:unknown=JSON.parse(String(r.choices)); const productSnapshot:unknown=JSON.parse(String(r.product_snapshot)); const previewImages:unknown=JSON.parse(String(r.preview_images));
    if(!choices||typeof choices!=="object"||Array.isArray(choices)||!productSnapshot||typeof productSnapshot!=="object"||Array.isArray(productSnapshot)||!Array.isArray(previewImages)) throw new Error("Stored template data is invalid.");
    return {id:String(r.id),name:String(r.name),choices:choices as Record<string,string>,product_snapshot:productSnapshot as Record<string,unknown>,preview_images:previewImages,created_at:String(r.created_at),updated_at:String(r.updated_at)};
  }
  function enqueuePublicPublish(id:string):number {
    const stored=db.prepare("SELECT * FROM templates WHERE id=? AND showroom_id=?").get(id,showroomId) as Record<string,unknown>|undefined;
    if(!stored)throw new TemplateError(404,"Template not found.");
    const template=row(stored);
    const revision=Number(stored.revision);
    db.prepare("INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at) VALUES(?,?,?,?,?,?)")
      .run(randomUUID(),"template.publish",id,JSON.stringify({local_template_id:id,template_id:id,revision,name:template.name,choices:template.choices,product_snapshot:template.product_snapshot,preview_images:template.preview_images,created_at:template.created_at,updated_at:template.updated_at}),new Date().toISOString(),new Date().toISOString());
    return revision;
  }
  function enqueuePublicUnpublish(id:string,revision:number):void {
    const now=new Date().toISOString();
    db.prepare("INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at) VALUES(?,?,?,?,?,?)")
      .run(randomUUID(),"template.unpublish",id,JSON.stringify({local_template_id:id,template_id:id,revision}),now,now);
  }
  function customerRow(r:Record<string,unknown>):Customer{const id=String(r.id);return {id,name:String(r.name),email:typeof r.email==="string"?r.email:null,username:typeof r.username==="string"?r.username:`inhabit-${id.replaceAll("-","").slice(0,12)}`,global_customer_id:typeof r.global_customer_id==="string"?r.global_customer_id:null,account_state:typeof r.account_state==="string"?r.account_state:"local_pending",created_at:String(r.created_at),updated_at:String(r.updated_at)};}
  const hasTemplate=db.prepare("SELECT id FROM templates WHERE id=? AND showroom_id=?");
  const hasCustomer=db.prepare("SELECT id FROM customers WHERE id=? AND showroom_id=?");
  function requireAssociation(templateId:string,customerId:string):void{if(!hasTemplate.get(templateId,showroomId))throw new TemplateError(404,"Template not found.");if(!hasCustomer.get(customerId,showroomId))throw new TemplateError(404,"Customer not found.");if(!db.prepare("SELECT 1 FROM customer_templates WHERE template_id=? AND customer_id=?").get(templateId,customerId))throw new TemplateError(409,"Template is not associated with this customer.");}
  return {
    showroomId,
    list: () => (db.prepare("SELECT * FROM templates WHERE showroom_id=? ORDER BY created_at DESC").all(showroomId) as Record<string,unknown>[]).map(row),
    get,
    customers:()=> (db.prepare("SELECT * FROM customers WHERE showroom_id=? ORDER BY created_at DESC").all(showroomId) as Record<string,unknown>[]).map(customerRow),
    customerTemplates:(customerId:string)=>{if(!hasCustomer.get(customerId,showroomId))throw new TemplateError(404,"Customer not found.");return (db.prepare("SELECT t.* FROM templates t JOIN customer_templates ct ON ct.template_id=t.id WHERE t.showroom_id=? AND ct.customer_id=? ORDER BY t.created_at DESC").all(showroomId,customerId) as Record<string,unknown>[]).map(row);},
    linkCustomerAccount:(customerId:string,globalId:string)=>{if(!/^[0-9a-f-]{36}$/i.test(globalId))throw new TemplateError(400,"Global customer ID is invalid.");const tx=db.transaction(()=>{const changed=db.prepare("UPDATE customers SET global_customer_id=?,account_state='linked',updated_at=? WHERE id=? AND showroom_id=? AND global_customer_id IS NULL").run(globalId,new Date().toISOString(),customerId,showroomId);if(changed.changes===0){const existing=db.prepare("SELECT global_customer_id FROM customers WHERE id=? AND showroom_id=?").get(customerId,showroomId) as {global_customer_id:string|null}|undefined;if(!existing)throw new TemplateError(404,"Customer not found.");if(existing.global_customer_id!==globalId)throw new TemplateError(409,"Customer is already linked to another account.");}db.prepare("UPDATE templates SET revision=revision+1 WHERE id IN (SELECT template_id FROM customer_templates WHERE customer_id=?)").run(customerId);});tx();},
    create: (body:TemplateInput) => { const data=compose(body?.name,body?.choices,body?.preview_images); const now=new Date().toISOString(),id=randomUUID(); insert(id,data,now); return row(db.prepare("SELECT * FROM templates WHERE id=?").get(id) as Record<string,unknown>); },
    update: (id:string, body:TemplateInput) => { const old=db.prepare("SELECT id,published FROM templates WHERE id=? AND showroom_id=?").get(id,showroomId) as {id:string;published:number}|undefined; if(!old) throw new TemplateError(404,"Template not found."); const data=compose(body?.name,body?.choices,body?.preview_images); const tx=db.transaction(()=>{ db.prepare("UPDATE templates SET name=?,choices=?,product_snapshot=?,preview_images=?,updated_at=?,revision=revision+1 WHERE id=? AND showroom_id=?").run(data.name,JSON.stringify(data.choices),JSON.stringify(data.snapshot),JSON.stringify(data.preview),new Date().toISOString(),id,showroomId); db.prepare("DELETE FROM template_products WHERE template_id=?").run(id); for(const c of CATEGORIES) products.run(randomUUID(),id,c,data.choices[c],JSON.stringify(data.snapshot[c])); if(old.published)enqueuePublicPublish(id); }); tx(); return get(id); },
    remove: (id:string) => { const tx=db.transaction(()=>{const old=db.prepare("SELECT published,revision FROM templates WHERE id=? AND showroom_id=?").get(id,showroomId) as {published:number;revision:number}|undefined;if(!old)throw new TemplateError(404,"Template not found.");if(old.published)enqueuePublicUnpublish(id,Number(old.revision)+1);db.prepare("DELETE FROM templates WHERE id=? AND showroom_id=?").run(id,showroomId);});tx(); },
    publish: (id:string) => { let revision=0;const tx=db.transaction(()=>{const changed=db.prepare("UPDATE templates SET published=1,revision=revision+1,updated_at=? WHERE id=? AND showroom_id=?").run(new Date().toISOString(),id,showroomId);if(changed.changes===0)throw new TemplateError(404,"Template not found.");revision=enqueuePublicPublish(id);});tx();return {id,revision}; },
    unpublish: (id:string) => { let revision=0;const tx=db.transaction(()=>{const old=db.prepare("SELECT revision,published FROM templates WHERE id=? AND showroom_id=?").get(id,showroomId) as {revision:number;published:number}|undefined;if(!old)throw new TemplateError(404,"Template not found.");if(!old.published){revision=Number(old.revision);return;}revision=Number(old.revision)+1;db.prepare("UPDATE templates SET published=0,revision=?,updated_at=? WHERE id=? AND showroom_id=?").run(revision,new Date().toISOString(),id,showroomId);enqueuePublicUnpublish(id,revision);});tx();return {id,revision}; },
    createCustomer:(body:CustomerInput)=>{if(typeof body?.name!=="string"||!body.name.trim()||body.name.trim().length>160)throw new TemplateError(400,"Customer name must be 1–160 characters.");if(body.email!==undefined&&body.email!==null&&(typeof body.email!=="string"||body.email.length>320||!/^\S+@\S+\.\S+$/.test(body.email)))throw new TemplateError(400,"Customer email is invalid.");const now=new Date().toISOString(),id=randomUUID();db.prepare("INSERT INTO customers(id,showroom_id,name,email,created_at,updated_at) VALUES(?,?,?,?,?,?)").run(id,showroomId,body.name.trim(),body.email??null,now,now);return customerRow(db.prepare("SELECT * FROM customers WHERE id=?").get(id) as Record<string,unknown>);},
    associate:(templateId:string,customerId:string)=>{if(!hasTemplate.get(templateId,showroomId))throw new TemplateError(404,"Template not found.");if(!hasCustomer.get(customerId,showroomId))throw new TemplateError(404,"Customer not found.");try{db.prepare("INSERT INTO customer_templates(customer_id,template_id,created_at) VALUES(?,?,?)").run(customerId,templateId,new Date().toISOString());}catch(e){if(e instanceof Error&&e.message.includes("UNIQUE"))throw new TemplateError(409,"Template already has a customer association.");throw e;}},
    share:(templateId:string,customerId:string)=>{const token=randomBytes(32).toString("base64url"),now=new Date().toISOString(),expiresAt=new Date(Date.now()+30*24*60*60*1000).toISOString();const tx=db.transaction(()=>{requireAssociation(templateId,customerId);if(db.prepare("SELECT 1 FROM template_shares WHERE template_id=? AND customer_id=? AND revoked_at IS NULL AND expires_at>? LIMIT 1").get(templateId,customerId,now))throw new TemplateError(409,"Template is already actively shared with this customer.");db.prepare("INSERT INTO template_shares(id,customer_id,template_id,token_hash,created_at,revoked_at,expires_at) VALUES(?,?,?,?,?,NULL,?)").run(randomUUID(),customerId,templateId,shareTokenHash(token),now,expiresAt);});tx();return token;},
    revoke:(templateId:string,customerId:string)=>{const result=db.prepare("UPDATE template_shares SET revoked_at=? WHERE template_id=? AND customer_id=? AND revoked_at IS NULL").run(new Date().toISOString(),templateId,customerId);if(result.changes===0)throw new TemplateError(404,"Active share not found.");},
    shared:(token:string)=>{if(!token||token.length!==43||!/^[A-Za-z0-9_-]+$/.test(token))throw new TemplateError(404,"Shared templates not found.");const rows=db.prepare("SELECT t.* FROM templates t JOIN template_shares s ON s.template_id=t.id WHERE t.showroom_id=? AND s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? LIMIT 1").all(showroomId,shareTokenHash(token),new Date().toISOString()) as Record<string,unknown>[];if(rows.length===0)throw new TemplateError(404,"Shared templates not found.");return rows.map(row);},
  };
}
