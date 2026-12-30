import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";

const actions = new Map([
  ["GET /ready", ["ready", "partial", "unreachable"]],
  ["POST /launch", ["starting"]],
  ["POST /stop", ["stopped"]],
]);

function dispatch(socketPath: string, method: string, path: string) {
  return new Promise<string>((resolve, reject) => {
    const req = request(
      { socketPath, method, path, signal: AbortSignal.timeout(22000) },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("error", reject);
        res.on("end", () =>
          resolve(
            res.statusCode === 200 || res.statusCode === 409
              ? body
              : "unreachable",
          ),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}

export function worker(
  tls: { cert: Buffer; key: Buffer },
  token: string,
  sockets?: { launcher: string; probe: string },
) {
  if (!token || /\s/.test(token))
    throw Error("Missing or invalid worker token");
  const expected = Buffer.from("Bearer " + token);
  return createServer(tls, async (req, res) => {
    function reply(status: number, state: string) {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify({ state }));
    }
    const provided = Buffer.from(req.headers.authorization ?? "");
    if (
      provided.length !== expected.length ||
      !timingSafeEqual(provided, expected)
    )
      return reply(401, "unauthorized");
    if (
      req.headers["transfer-encoding"] ||
      Number(req.headers["content-length"] ?? 0) !== 0
    )
      return reply(400, "invalid");
    const action = req.method + " " + req.url;
    if (action === "GET /live") return reply(200, "live");
    const states = actions.get(action);
    if (!states) return reply(404, "unknown");
    if (!sockets) return reply(503, "disabled");
    const state = await dispatch(
      action === "GET /ready" ? sockets.probe : sockets.launcher,
      req.method!,
      req.url!,
    ).catch(() => "unreachable");
    if (state === "busy") return reply(409, state);
    if (!states.includes(state) || state === "unreachable")
      return reply(503, "unreachable");
    return reply(
      state === "partial" ? 503 : state === "starting" ? 202 : 200,
      state,
    );
  });
}

export const localSockets = {
  launcher: "/run/launcher/neo.sock",
  probe: "/run/probe/ready.sock",
};

if (import.meta.main) {
  worker(
    {
      cert: readFileSync("/run/secrets/tls.crt"),
      key: readFileSync("/run/secrets/tls.key"),
    },
    readFileSync("/run/secrets/token", "utf8").trim(),
    process.env.BROWSER_ENABLED === "true" ? localSockets : undefined,
  ).listen(8443, "0.0.0.0");
}
