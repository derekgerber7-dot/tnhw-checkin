import { createServer } from "node:http";
import { loadConfig } from "./lib/config.js";
import { createCrm } from "./lib/crm.js";
import { createApp } from "./lib/app.js";
import { makeApplePass } from "./lib/apple.js";
import { createGoogle } from "./lib/google.js";

const cfg = loadConfig();
const app = createApp({
  cfg,
  crm: createCrm(cfg.zoho),
  makeApplePass: cfg.apple && ((member) => makeApplePass(cfg, member)),
  googleSaveUrl: cfg.google && createGoogle(cfg),
});
createServer(app).listen(process.env.PORT || 8080);
