import { createServer } from "node:http";

export function mcpResult(body: string, id: number) {
  for (const line of body.split("\n")) {
    if (!line.startsWith("data: {")) continue;
    const message = JSON.parse(line.slice(6));
    if (message.id === id && !message.error && message.result)
      return message.result;
  }
  throw Error("Missing MCP result");
}

// Run inside the target Neo network namespace without profile or credentials.
export async function mcpReady() {
  const endpoint = "http://127.0.0.1:9010/mcp";
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  });
  const signal = AbortSignal.timeout(4000);
  async function rpc(method: string, params: object, id?: number) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      signal,
      redirect: "error",
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    });
    if (!response.ok) throw Error("MCP unavailable");
    if (method === "initialize") {
      const session = response.headers.get("mcp-session-id");
      if (!session) throw Error("Missing MCP session");
      headers.set("Mcp-Session-Id", session);
    }
    const body = await response.text();
    if (!id) return;
    return mcpResult(body, id);
  }
  try {
    await rpc(
      "initialize",
      {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "cueia-readiness", version: "1" },
      },
      1,
    );
    await rpc("notifications/initialized", {});
    const { tools } = await rpc("tools/list", {}, 2);
    return ["tabs", "navigate", "read", "screenshot"].every((name) =>
      tools.some((tool: { name: string }) => tool.name === name),
    );
  } finally {
    if (headers.has("Mcp-Session-Id")) {
      await fetch(endpoint, {
        method: "DELETE",
        headers,
        signal,
        redirect: "error",
      })
        .then((response) => response.body?.cancel())
        .catch(() => {});
    }
  }
}

export function viewerReady() {
  // Check the actual display backend behind noVNC, not just its static HTML.
  return new Promise<boolean>((resolve) => {
    const socket = new WebSocket("ws://127.0.0.1:6080/websockify", "binary");
    socket.binaryType = "arraybuffer";
    const timeout = setTimeout(() => finish(false), 4000);
    function finish(ready: boolean) {
      clearTimeout(timeout);
      resolve(ready);
      socket.close();
    }
    socket.onmessage = ({ data }) =>
      finish(
        data instanceof ArrayBuffer &&
          /^RFB 003\.00[378]\n$/.test(new TextDecoder().decode(data)),
      );
    socket.onerror = socket.onclose = () => finish(false);
  });
}

export async function readiness(mcp = mcpReady, viewer = viewerReady) {
  const [control, display] = await Promise.all([
    mcp().catch(() => false),
    viewer().catch(() => false),
  ]);
  if (control && display) return "ready";
  return control || display ? "partial" : "unreachable";
}

if (import.meta.main) {
  createServer(async (req, res) => {
    if (req.method !== "GET" || req.url !== "/ready")
      return res.writeHead(404).end();
    res.end(await readiness());
  }).listen("/run/probe/ready.sock");
}
