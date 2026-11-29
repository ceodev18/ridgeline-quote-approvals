import { createServer, type Server } from "node:http";

import type { QuoteApprovalService } from "@ridgeline/application";

import { createApiContext, type ApiContext } from "./bootstrap.js";
import { handleHttpRequest } from "./http/router.js";

export type ApiServer = {
  readonly server: Server;
  readonly context: ApiContext;
};

export async function createApiServer(context?: ApiContext): Promise<ApiServer> {
  const apiContext = context ?? (await createApiContext());
  const server = createServer((req, res) => {
    void handleHttpRequest(req, res, { service: apiContext.service });
  });
  return { server, context: apiContext };
}

export async function listenApi(
  port: number,
  context?: ApiContext
): Promise<ApiServer> {
  const api = await createApiServer(context);
  await new Promise<void>((resolve) => {
    api.server.listen(port, resolve);
  });
  return api;
}

export function injectRequest(
  service: QuoteApprovalService,
  method: string,
  path: string,
  options?: {
    readonly headers?: Record<string, string>;
    readonly body?: unknown;
  }
): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      void handleHttpRequest(req, res, { service });
    });
    server.listen(0, () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        reject(new Error("unable to bind test server"));
        return;
      }
      const payload =
        options?.body !== undefined ? JSON.stringify(options.body) : undefined;
      void fetch(`http://127.0.0.1:${address.port}${path}`, {
        method,
        headers: {
          Accept: "application/json",
          ...(payload !== undefined
            ? { "Content-Type": "application/json" }
            : {}),
          ...options?.headers
        },
        body: payload
      })
        .then(async (response) => {
          const text = await response.text();
          const body = text === "" ? null : JSON.parse(text);
          resolve({ status: response.status, body });
        })
        .catch(reject)
        .finally(() => {
          server.close();
        });
    });
  });
}