import type Database from "better-sqlite3";
import type { Server } from "node:http";

type OutboxRow={id:string;event_type:string;payload:string;attempts:number};
function parsePayload(payload:string):unknown{return JSON.parse(payload) as unknown;}
export function startTemplateSync(db:Database.Database,showroomId:string,endpoint:string,deviceToken:string,server?:Server):()=>void{
  let stopped=false;let timer:NodeJS.Timeout|undefined;let busy=false;let closed=false;
  function closeIfDone(){if(stopped&&!busy&&!closed){closed=true;db.close();}}
  async function run():Promise<void>{if(stopped||busy)return;busy=true;let event:OutboxRow|undefined;try{event=db.prepare("SELECT id,event_type,payload,attempts FROM sync_outbox WHERE acknowledged_at IS NULL AND next_attempt_at<=? ORDER BY created_at,rowid LIMIT 1").get(new Date().toISOString()) as OutboxRow|undefined;if(!event)return;const current=event;
      const publicTemplate=current.event_type==="template.publish"||current.event_type==="template.unpublish";
      const payload=parsePayload(current.payload) as Record<string,unknown>;
      const templateId=typeof payload.template_id==="string"?payload.template_id:"";
      const url=publicTemplate
        ? `${endpoint.replace(/\/$/,"")}/v1/showrooms/${encodeURIComponent(showroomId)}/templates/${encodeURIComponent(templateId)}`
        : `${endpoint.replace(/\/$/,"")}/v1/showrooms/${encodeURIComponent(showroomId)}/sync/events`;
      const response=await fetch(url,{method:current.event_type==="template.publish"?"PUT":current.event_type==="template.unpublish"?"DELETE":"POST",headers:{"content-type":"application/json","x-inhabit-device":deviceToken},body:JSON.stringify(publicTemplate?payload:{event_id:current.id,type:current.event_type,payload}),signal:AbortSignal.timeout(10_000)});
      if(!response.ok)throw new Error("sync rejected");const result=await response.json() as {customer_id?:string;state?:string};const tx=db.transaction(()=>{if(current.event_type==="customer.created"){const payload=JSON.parse(current.payload) as {local_customer_id:string};const state=result.state==="conflict"?"conflict":result.state==="linked"?"linked":"activation_pending";db.prepare("UPDATE customers SET global_customer_id=coalesce(?,global_customer_id),account_state=?,updated_at=? WHERE id=?").run(result.customer_id??null,state,new Date().toISOString(),payload.local_customer_id);if(result.state==="conflict"){db.prepare("UPDATE sync_outbox SET next_attempt_at='9999-12-31T23:59:59.999Z',last_error='Customer identity conflict requires staff resolution' WHERE acknowledged_at IS NULL AND event_type='template.upserted' AND json_extract(payload,'$.local_customer_id')=?").run(payload.local_customer_id);}}db.prepare("UPDATE sync_outbox SET acknowledged_at=?,last_error=NULL WHERE id=?").run(new Date().toISOString(),current.id);});tx();
    }catch{if(event){const attempts=event.attempts+1;const delay=Math.min(3_600_000,1000*2**Math.min(12,attempts));const retryAt=new Date(Date.now()+delay).toISOString();db.prepare("UPDATE sync_outbox SET attempts=?,next_attempt_at=?,last_error='sync attempt failed' WHERE id=? AND acknowledged_at IS NULL").run(attempts,retryAt,event.id);}}
    finally{busy=false;closeIfDone();}
  }
  async function tick():Promise<void>{await run();if(!stopped)timer=setTimeout(()=>void tick(),5000);}
  void tick();const stop=()=>{stopped=true;if(timer)clearTimeout(timer);closeIfDone();};server?.once("close",stop);return stop;
}

/** Compatibility alias for the deferred customer synchronization flow. */
export const startCustomerSync = startTemplateSync;
