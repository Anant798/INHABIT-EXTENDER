import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { Catalogue } from "../generated/catalogue/catalogue";
import { CATEGORIES, type Category } from "../catalogue";

export class TemplateError extends Error { constructor(readonly status: number, message: string) { super(message); } }
type Template = { id: string; name: string; choices: Record<string,string>; product_snapshot: Record<string,unknown>; preview_images: unknown[]; created_at: string; updated_at: string };
export type TemplateInput = { name?: unknown; choices?: unknown; preview_images?: unknown };
export interface TemplateService { list:()=>Template[]; get:(id:string)=>Template; create:(body:TemplateInput)=>Template; update:(id:string,body:TemplateInput)=>Template; remove:(id:string)=>void }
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
    if (!Array.isArray(preview)) throw new TemplateError(400,"preview_images must be an array.");
    return { name:name.trim(), choices:resolved, snapshot, preview };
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
  return {
    list: () => (db.prepare("SELECT * FROM templates WHERE showroom_id=? ORDER BY created_at DESC").all(showroomId) as Record<string,unknown>[]).map(row),
    get,
    create: (body:TemplateInput) => { const data=compose(body?.name,body?.choices,body?.preview_images); const now=new Date().toISOString(),id=randomUUID(); insert(id,data,now); return row(db.prepare("SELECT * FROM templates WHERE id=?").get(id) as Record<string,unknown>); },
    update: (id:string, body:TemplateInput) => { const old=(db.prepare("SELECT id FROM templates WHERE id=? AND showroom_id=?").get(id,showroomId)); if(!old) throw new TemplateError(404,"Template not found."); const data=compose(body?.name,body?.choices,body?.preview_images); const tx=db.transaction(()=>{ db.prepare("UPDATE templates SET name=?,choices=?,product_snapshot=?,preview_images=?,updated_at=? WHERE id=? AND showroom_id=?").run(data.name,JSON.stringify(data.choices),JSON.stringify(data.snapshot),JSON.stringify(data.preview),new Date().toISOString(),id,showroomId); db.prepare("DELETE FROM template_products WHERE template_id=?").run(id); for(const c of CATEGORIES) products.run(randomUUID(),id,c,data.choices[c],JSON.stringify(data.snapshot[c])); }); tx(); return get(id); },
    remove: (id:string) => { if(db.prepare("DELETE FROM templates WHERE id=? AND showroom_id=?").run(id,showroomId).changes===0) throw new TemplateError(404,"Template not found."); },
  };
}
