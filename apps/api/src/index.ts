export { createApiContext, type ApiContext } from "./bootstrap.js";
export {
  createApiServer,
  injectRequest,
  listenApi,
  type ApiServer
} from "./server.js";
export const API_SERVICE_NAME = "ridgeline-quote-approvals-api" as const;