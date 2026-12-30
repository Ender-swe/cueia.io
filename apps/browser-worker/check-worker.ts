import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { testIdentity } from "./identity";
import { localSockets, worker } from "./src";

const tls = await testIdentity();
const token = randomBytes(32).toString("hex");
const server = worker(tls, token, localSockets).listen(8443, "127.0.0.1");
await once(server, "listening");

async function check(path: string, expected: string) {
  const response = await fetch("https://127.0.0.1:8443/" + path, {
    method: path === "launch" || path === "stop" ? "POST" : "GET",
    tls: { ca: tls.cert },
    headers: { Authorization: "Bearer " + token },
  });
  const { state } = await response.json();
  console.log(path, state);
  if (path === "ready" && response.status === 503) return false;
  if (!response.ok || state !== expected)
    throw Error("Unexpected worker state");
  return true;
}

try {
  await check("live", "live");
  await check("launch", "starting");
  const deadline = Date.now() + 120000;
  while (!(await check("ready", "ready"))) {
    if (Date.now() > deadline) throw Error("Neo failed to start");
    await delay(2000);
  }
  await check("stop", "stopped");
  await check("live", "live");
} finally {
  server.close();
}
