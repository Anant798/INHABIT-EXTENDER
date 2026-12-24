import express, { Router, type Request, type Response, type NextFunction } from "express";
import { TemplateError } from "./service";
import type { TemplateInput, TemplateService } from "./service";
import { isTrustedPeer, parseTrustedNetworks } from "./network";
export function templateRouter(service: TemplateService, cidrs?: string) {
  const router=Router({strict:true,caseSensitive:true}); const networks=parseTrustedNetworks(cidrs);router.use(express.json({limit:"64kb"}));
  const guarded=(handler:(req:Request,res:Response)=>void)=>(req:Request,res:Response,next:NextFunction):void=>{try{if(!isTrustedPeer(req.socket.remoteAddress,networks)){res.status(403).json({error:"Template writes require the trusted store network."});return;}handler(req,res);}catch(e){next(e);}};
  router.get("/templates",(_req,res)=>res.json(service.list()));
  const body=(value:unknown,keys:readonly string[]):TemplateInput=>{if(!value||typeof value!=="object"||Array.isArray(value))throw new TemplateError(400,"Request body must be a JSON object.");const object=value as Record<string,unknown>;if(Object.keys(object).some(k=>!keys.includes(k)))throw new TemplateError(400,"Request body contains an unsupported field.");return object;};
  const id=(req:Request):string=>{const value=req.params.id;return Array.isArray(value)?value[0]??"":value??"";};
  const customerId=(req:Request):string=>{const value=req.params.customerId;return Array.isArray(value)?value[0]??"":value??"";};
  router.post("/customers",(req,res,next)=>guarded((r,s)=>s.status(201).json(service.createCustomer(body(r.body,["name","email"]))))(req,res,next));
  router.post("/templates/:id/customer",(req,res,next)=>guarded((r,s)=>{const value=body(r.body,["customer_id"]).customer_id;if(typeof value!=="string"){s.status(400).json({error:"customer_id is required."});return;}service.associate(id(r),value);s.status(204).end();})(req,res,next));
  router.post("/templates/:id/share",(req,res,next)=>guarded((r,s)=>{const value=body(r.body,["customer_id"]).customer_id;if(typeof value!=="string"){s.status(400).json({error:"customer_id is required."});return;}s.status(201).json({access_token:service.share(id(r),value)});})(req,res,next));
  router.delete("/templates/:id/share/:customerId",(req,res,next)=>guarded((r,s)=>{service.revoke(id(r),customerId(r));s.status(204).end();})(req,res,next));
  router.get("/customer/templates",(req,res,next)=>{const auth=req.get("authorization")??"";const match=/^Bearer ([A-Za-z0-9_-]{40,128})$/.exec(auth);if(!match){res.status(401).json({error:"Valid share access is required."});return;}try{res.json(service.shared(match[1]));}catch(e){next(e);}});
  router.get("/templates/:id",(req,res,next)=>{try{res.json(service.get(id(req)));}catch(e){next(e);}});
  router.post("/templates",(req,res,next)=>guarded((r,s)=>s.status(201).json(service.create(body(r.body,["name","choices","preview_images"]))))(req,res,next));
  router.put("/templates/:id",(req,res,next)=>guarded((r,s)=>s.json(service.update(id(r),body(r.body,["name","choices","preview_images"]))))(req,res,next));
  router.delete("/templates/:id",(req,res,next)=>guarded((r,s)=>{service.remove(id(r));s.status(204).end();})(req,res,next));
  router.use((err:unknown,_req:Request,res:Response,_next:NextFunction)=>{if(err instanceof TemplateError)res.status(err.status).json({error:err.message});else if(err instanceof SyntaxError)res.status(400).json({error:"Malformed JSON request body."});else if(err&&typeof err==="object"&&"status" in err&&err.status===413)res.status(413).json({error:"Request body exceeds the 64 KB limit."});else res.status(500).json({error:"Template operation failed."});});
  return router;
}
