import { createServer } from "node:http";
import { readFile, rename, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

type Item = { type: "text"; text: string } | { type: "image"; data: string };
type Result = { tools: { name: string }[]; content: Item[]; isError?: boolean };

async function inspectPage(recover: boolean) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  });
  let sequence = 0;
  async function rpc(method: string, params: object) {
    const request = {
      jsonrpc: "2.0",
      id: method.startsWith("notifications/") ? undefined : ++sequence,
      method,
      params,
    };
    const response = await fetch("http://127.0.0.1:9010/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw Error(method + " returned " + response.status);
    if (method === "initialize") {
      const session = response.headers.get("mcp-session-id");
      if (!session) throw Error("Neo did not issue an MCP session");
      headers.set("Mcp-Session-Id", session);
    }
    const events = await response.text();
    if (!request.id) return;
    for (const line of events.split("\n")) {
      if (!line.startsWith("data: {")) continue;
      const message = JSON.parse(line.slice(6));
      if (message.id !== request.id) continue;
      if (message.error) throw Error(message.error.message);
      return message.result as Result;
    }
    throw Error("No MCP response for " + method);
  }
  async function call(name: string, args: object) {
    const result = await rpc("tools/call", { name, arguments: args });
    if (!result || result.isError) throw Error("Neo failed to run " + name);
    return result.content;
  }
  const text = (items: Item[]) =>
    items.find((item) => item.type === "text")?.text ?? "";
  await rpc("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "cueia", version: "1" },
  });
  await rpc("notifications/initialized", {});
  const tools =
    (await rpc("tools/list", {}))?.tools.map((tool) => tool.name) ?? [];
  for (const name of ["tabs", "navigate", "read", "screenshot"]) {
    if (!tools.includes(name)) throw Error("Missing MCP tool " + name);
  }
  const page = Number(
    text(await call("tabs", { action: "active" })).match(/\[(\d+)\]/)?.[1],
  );
  if (!page) throw Error("No active tab");
  const url = "http://127.0.0.1:8765/";
  async function visit(save: boolean, expected: string) {
    await call("navigate", {
      page,
      action: "url",
      url: save ? url + "?save" : url,
    });
    const read = text(await call("read", { page }));
    if (
      !read.includes("North Pier timetable") ||
      !read.includes("Clock preference: " + expected)
    )
      throw Error(
        "Expected North Pier timetable with a " + expected + " clock",
      );
    return read.match(/Clock preference: [^\n]+/)![0];
  }
  const initial = await visit(false, recover ? "24-hour" : "12-hour");
  const preference = recover ? initial : await visit(true, "24-hour");
  const screenshot = (await call("screenshot", { page, format: "png" })).find(
    (item) => item.type === "image",
  );
  if (!screenshot) throw Error("No MCP screenshot");
  return { tools, preference, image: screenshot.data };
}

async function webdriver(path: string, body: object) {
  const response = await fetch("http://127.0.0.1:9515/session" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const { value } = await response.json();
  if (!response.ok) throw Error(value.message);
  return value;
}

// Publish complete files only. The UI has a read-only mount of this volume.
async function publish(name: string, data: string | Buffer) {
  const file = "/results/" + name;
  await writeFile(file + ".tmp", data);
  await rename(file + ".tmp", file);
}

export type BrowserResult = Awaited<ReturnType<typeof inspectPage>> & {
  recovered: boolean;
};

async function check() {
  await publish("result.json", "null");
  const fixture = await readFile("fixture.html");
  createServer((req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end(fixture);
  }).listen(8765, "127.0.0.1");

  const recovered = process.env.CHECK_PHASE === "recover";
  const result = await inspectPage(recovered);
  const { sessionId } = await webdriver("", {
    capabilities: {
      alwaysMatch: {
        "goog:chromeOptions": {
          binary: "/usr/lib/browserclaw/browserclaw",
          args: ["--headless", "--no-sandbox", "--disable-gpu"],
        },
      },
    },
  });
  await webdriver("/" + sessionId + "/url", {
    url: "http://127.0.0.1:6080/vnc.html?autoconnect=1&view_only=1&quality=9",
  });
  let ready = false;
  for (let attempt = 0; ; attempt++) {
    const frame = await webdriver("/" + sessionId + "/execute/sync", {
      script: "return document.querySelector('canvas')?.toDataURL()",
      args: [],
    });
    if (frame?.startsWith("data:image/png;base64,") && frame.length > 1000) {
      await publish("frame.png", Buffer.from(frame.split(",")[1], "base64"));
      if (!ready) {
        await publish("result.json", JSON.stringify({ ...result, recovered }));
        console.log(
          result.tools.length,
          "MCP tools",
          result.preference,
          recovered ? "recovered" : "saved",
        );
        await writeFile("/tmp/ready", "");
        ready = true;
      }
    } else if (attempt > 15) throw Error("Missing noVNC frame");
    await delay(1000);
  }
}

check().catch(async (error) => {
  console.error(error);
  await publish("result.json", JSON.stringify({ error: String(error) }));
  process.exit(1);
});
