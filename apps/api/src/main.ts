import { listenApi } from "./server.js";

const port = Number(process.env.PORT ?? "3000");

void listenApi(port).then(() => {
  // eslint-disable-next-line no-console
  console.log(`ridgeline-quote-approvals-api listening on http://localhost:${port}`);
});