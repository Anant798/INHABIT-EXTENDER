import { openTemplateDatabase } from "./database";
import { config } from "../core/config";

const identity=openTemplateDatabase(config.dataDir);
try{process.stdout.write(`${identity.showroomId}\n`);}finally{identity.db.close();}
