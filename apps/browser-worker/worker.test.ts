import { afterAll, expect, test } from "bun:test";
import { testIdentity } from "./identity";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { worker } from "./src";
import { launcher } from "./src/launcher";
import { mcpResult, readiness } from "./src/probe";

// Cueia test-only identity and protocol doubles. No dashboard or Neo credentials.
const dir = mkdtempSync(join(tmpdir(), "cueia-worker-"));
const socket = join(dir, "neo.sock");
const tls = await testIdentity();
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function start(path?: string) {
  const server = worker(
    tls,
    "test",
    path ? { launcher: path, probe: path } : undefined,
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as { port: number };
  return {
    close: () => server.close(),
    async check(
      route: string,
      status: number,
      state: string,
      method = "GET",
      token = "test",
      body?: string,
    ) {
      const res = await fetch("https://127.0.0.1:" + port + route, {
        method,
        body,
        headers: { Authorization: "Bearer " + token },
        tls: { ca: tls.cert },
      });
      expect([res.status, await res.json()]).toEqual([status, { state }]);
    },
  };
}

test("liveness is independent of disabled and unreachable launchers", async () => {
  for (const path of [undefined, socket]) {
    const { check, close } = await start(path);
    try {
      await check("/live", 200, "live");
      await check("/ready", 503, path ? "unreachable" : "disabled");
      await check("/launch", 503, path ? "unreachable" : "disabled", "POST");
    } finally {
      close();
    }
  }
});

test("only authenticated fixed operations reach the launcher", async () => {
  const calls: string[] = [];
  let result = "starting";
  const host = createServer((req, res) => {
    calls.push(req.method + " " + req.url);
    res.end(result);
  }).listen(socket);
  await once(host, "listening");
  const { check, close } = await start(socket);
  try {
    await check("/launch", 401, "unauthorized", "POST", "fake");
    await check("/launch?image=other", 404, "unknown", "POST");
    await check("/launch", 400, "invalid", "POST", "test", "{}");
    await check("/stop", 404, "unknown");
    expect(calls).toEqual([]);
    await check("/launch", 202, "starting", "POST");
    for (const [control, display] of [
      [false, false],
      [false, true],
      [true, false],
      [true, true],
    ]) {
      result = await readiness(
        async () => control,
        async () => display,
      );
      await check(
        "/ready",
        control && display ? 200 : 503,
        control && display
          ? "ready"
          : control || display
            ? "partial"
            : "unreachable",
      );
    }
    result = "unexpected private details";
    await check("/ready", 503, "unreachable");
    result = "stopped";
    await check("/stop", 200, "stopped", "POST");
    expect(calls).toEqual([
      "POST /launch",
      ...Array(5).fill("GET /ready"),
      "POST /stop",
    ]);
  } finally {
    close();
    host.close();
  }
});

test("launcher rejects arbitrary Docker arguments and worker requires a bearer", () => {
  expect(() => launcher("--help")).toThrow();
  expect(() => worker(tls, "")).toThrow();
});

test("Neo can send an empty SSE event before the matching MCP result", () => {
  const events = [
    "data: ",
    "",
    'data: {"id":1,"result":{}}',
    "",
    'data: {"id":2,"result":{"tools":[]}}',
  ].join("\n");
  expect(mcpResult(events, 2)).toEqual({ tools: [] });
  expect(() => mcpResult(events, 3)).toThrow();
});

test("the launcher constructs only the two fixed Engine requests", async () => {
  const enginePath = join(dir, "engine.sock");
  const controlPath = join(dir, "control.sock");
  const calls: string[] = [];
  const engine = createServer((req, res) => {
    calls.push(
      req.method + " " + req.url + " " + (req.headers.authorization ?? ""),
    );
    res.writeHead(204).end();
  }).listen(enginePath);
  const control = launcher("check-neo", enginePath).listen(controlPath);
  try {
    await Promise.all([once(engine, "listening"), once(control, "listening")]);
    async function send(path: string, body?: string) {
      const response = await fetch("http://localhost" + path, {
        unix: controlPath,
        method: "POST",
        body,
        headers: { Authorization: "Bearer private" },
      });
      await response.text();
      return response.status;
    }
    expect(await send("/launch?name=other")).toBe(404);
    expect(await send("/containers/create")).toBe(404);
    expect(await send("/stop", "{}")).toBe(400);
    expect(calls).toEqual([]);
    expect(await send("/launch")).toBe(200);
    expect(await send("/stop")).toBe(200);
    expect(calls).toEqual([
      "POST /v1.45/containers/check-neo/start ",
      "POST /v1.45/containers/check-neo/stop?t=16 ",
    ]);
  } finally {
    control.close();
    engine.close();
  }
});
