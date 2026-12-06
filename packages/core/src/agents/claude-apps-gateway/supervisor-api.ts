import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { appsGatewayReportRefusal, appsGatewaySupervisorTokenDigest, knownAppsGatewaySupervisor, pollAppsGatewaySupervisor } from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisors";
import { AppsGatewayVersionUnreadableError } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";

export type AppsGatewaySupervisorApi = { address: { host: string; port: number }; close: () => Promise<void> };

export const appsGatewaySupervisorPollPath = "/apps-gateway/supervisor/v1/poll";
export const maxBodyBytes = 256 * 1024;

class BodyTooLarge extends Error {}
class BodyCut extends Error {}

function send(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "cache-control": "no-store", "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function readBody(request: IncomingMessage): Promise<string> {
  if (Number(request.headers["content-length"]) > maxBodyBytes) return Promise.reject(new BodyTooLarge());
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBodyBytes) {
        request.removeAllListeners("data");
        reject(new BodyTooLarge());
        return;
      }
      chunks.push(chunk);
    });
    request.once("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.once("error", () => reject(new BodyCut()));
  });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function answer(request: IncomingMessage, response: ServerResponse, processStartedAt: Date): Promise<void> {
  if (URL.parse(request.url ?? "/", "http://supervisor-api")?.pathname !== appsGatewaySupervisorPollPath) return send(response, 404, { error: "Not found." });
  if (request.method !== "POST") return send(response, 405, { error: "Only POST is answered here." });
  const bearer = /^Bearer (\S+)$/.exec(request.headers.authorization ?? "")?.[1];
  if (!bearer) return send(response, 401, { error: "A supervisor's token is missing." });
  const tokenDigest = appsGatewaySupervisorTokenDigest(bearer);
  if (!(await knownAppsGatewaySupervisor(tokenDigest))) return send(response, 401, { error: "This token is unknown or revoked." });
  let text: string;
  try {
    text = await readBody(request);
  } catch (error) {
    if (error instanceof BodyCut) return;
    if (!(error instanceof BodyTooLarge)) throw error;
    response.setHeader("connection", "close");
    return send(response, 413, { error: `A report is at most ${maxBodyBytes} bytes.` });
  }
  const polled = await pollAppsGatewaySupervisor(tokenDigest, parseJson(text), { now: new Date(), processStartedAt });
  switch (polled.outcome) {
    case "answered": return send(response, 200, polled.answer);
    case "unauthorized": return send(response, 401, { error: "This token is unknown or revoked." });
    case "protocol": return send(response, 409, { error: "This LLM Router speaks protocol 1.", protocol: 1 });
    case "in-use": return send(response, 409, { error: "Another supervisor is using this token." });
    case "other-gateway": return send(response, 409, { error: "This token is for another gateway.", gatewayId: polled.gatewayId });
    case "invalid": return send(response, 400, { error: appsGatewayReportRefusal(polled.field) });
  }
}

function unreadableVersion(error: unknown): AppsGatewayVersionUnreadableError | undefined {
  for (let current = error; current instanceof Error; current = current.cause) {
    if (current instanceof AppsGatewayVersionUnreadableError) return current;
  }
  return undefined;
}

// Its own port, with no fallback to the next one and no Host check: a supervisor calls by whatever name its network gives.
export async function startAppsGatewaySupervisorApi({ host, port }: { host: string; port: number }): Promise<AppsGatewaySupervisorApi> {
  const processStartedAt = new Date();
  const server = createServer((request, response) => {
    answer(request, response, processStartedAt).catch((error) => {
      console.error(`[apps-gateway] The supervisor API could not answer a poll: ${error instanceof Error ? error.stack : String(error)}`);
      if (!response.headersSent) send(response, 503, { error: unreadableVersion(error)?.message ?? "LLM Router could not read its store." });
    });
  });
  await new Promise<void>((resolve, reject) => {
    const refuse = (error: Error) => reject(new Error(`The supervisor API could not listen on ${host} port ${port}: ${error.message}`));
    server.once("error", refuse);
    server.listen(port, host, () => {
      server.off("error", refuse);
      resolve();
    });
  });
  const address = server.address();
  return {
    address: { host, port: typeof address === "object" && address ? address.port : port },
    close: () => new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    })
  };
}
