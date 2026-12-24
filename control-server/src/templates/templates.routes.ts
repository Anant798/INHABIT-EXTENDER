import { Router, type Request, type Response, type NextFunction } from "express";
import { isIP } from "node:net";
import { TemplateError } from "./service";
import type { TemplateInput, TemplateService } from "./service";

function ipv4(value:string): number | null { if(isIP(value)!==4) return null; return value.split(".").reduce((n,p)=>((n<<8)|Number(p))>>>0,0); }
function allowed(peer:string|undefined, rules:string[]):boolean {
  if(!peer) return false; const ip=peer.startsWith("::ffff:")?peer.slice(7):peer;
  return rules.some(rule=>{ const [network,bitsText]=rule.split("/"); if(isIP(ip)===6) return ip===network; const a=ipv4(ip),b=ipv4(network); if(a===null||b===null)return false; const bits=bitsText===undefined?32:Number(bitsText); if(!Number.isInteger(bits)||bits<0||bits>32)return false; const mask=bits===0?0:(0xffffffff<<(32-bits))>>>0; return (a&mask)===(b&mask); });
}
export function templateRouter(service: TemplateService, cidrs?: string) {
  const router=Router({strict:true,caseSensitive:true}); const rules=(cidrs??"").split(",").map(x=>x.trim()).filter(Boolean);
  const guarded=(handler:(req:Request,res:Response)=>void)=>(req:Request,res:Response,next:NextFunction):void=>{try{if(!allowed(req.socket.remoteAddress,rules)){res.status(403).json({error:"Template writes require the trusted store network."});return;}handler(req,res);}catch(e){next(e);}};
  router.get("/templates",(_req,res)=>res.json(service.list()));
  const body=(value:unknown):TemplateInput=>value&&typeof value==="object"&&!Array.isArray(value)?value:{};
  const id=(req:Request):string=>{const value=req.params.id;return Array.isArray(value)?value[0]??"":value??"";};
  router.get("/templates/:id",(req,res,next)=>{try{res.json(service.get(id(req)));}catch(e){next(e);}});
  router.post("/templates",(req,res,next)=>guarded((r,s)=>s.status(201).json(service.create(body(r.body))))(req,res,next));
  router.put("/templates/:id",(req,res,next)=>guarded((r,s)=>s.json(service.update(id(r),body(r.body))))(req,res,next));
  router.delete("/templates/:id",(req,res,next)=>guarded((r,s)=>{service.remove(id(r));s.status(204).end();})(req,res,next));
  router.use((err:unknown,_req:Request,res:Response,_next:NextFunction)=>{if(err instanceof TemplateError)res.status(err.status).json({error:err.message});else res.status(500).json({error:"Template operation failed."});});
  return router;
}
