// Start-up only: config (checked on import), logger, listen. This is the one place a signed, expiring licence
// check goes later, before anything starts.
import { config } from "./core/config";
import { componentLogger } from "./core/logger";
import { createServer } from "./app";
import { speech } from "./voice";
import { openTemplateDatabase, startTemplateSync } from "./templates";

const log = componentLogger("server");

const server=createServer();
server.listen(config.port, () => {
  log.info({ port: config.port }, `Control server on http://localhost:${config.port} (ws + /voice)`);
  if (speech.sttAvailable()) log.info({ model: speech.sttModel() }, "Speech-to-text ready");
  else log.warn("Speech-to-text missing, run tools/setup.ps1");
  speech.warmUp();
  if (speech.ttsAvailable()) log.info("Text-to-speech ready");
  else log.warn("Text-to-speech missing, run tools/setup.ps1");
  if(config.customerSyncUrl&&config.customerSyncDeviceToken){const local=openTemplateDatabase(config.dataDir);startTemplateSync(local.db,local.showroomId,config.customerSyncUrl,config.customerSyncDeviceToken,server);log.info("Template publishing worker enabled");}
});
