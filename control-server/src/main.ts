// Start-up only: config (checked on import), logger, listen. This is the one place a signed, expiring licence
// check goes later, before anything starts.
import { config } from "./core/config";
import { componentLogger } from "./core/logger";
import { createServer } from "./server";
import { sttAvailable, sttModel, ttsAvailable, warmUp } from "./voice";

const log = componentLogger("server");

createServer().listen(config.port, () => {
  log.info({ port: config.port }, `Control server on http://localhost:${config.port} (ws + /voice)`);
  if (sttAvailable()) log.info({ model: sttModel() }, "Speech-to-text ready");
  else log.warn("Speech-to-text missing, run tools/setup.ps1");
  warmUp();
  if (ttsAvailable()) log.info("Text-to-speech ready");
  else log.warn("Text-to-speech missing, run tools/setup.ps1");
});
