import { createServer, request } from "node:http";

// Only this networkless service has Engine access. Never forward an incoming
// URL, header or body to Docker. The target is fixed by the deployment.
export function launcher(container: string, engine = "/var/run/docker.sock") {
  if (!/^[a-z0-9][a-z0-9_-]*-neo$/.test(container))
    throw Error("Expected the configured Neo container name");
  let busy = false;
  return createServer((req, res) => {
    const route = req.method + " " + req.url;
    if (route !== "POST /launch" && route !== "POST /stop")
      return res.writeHead(404).end();
    if (
      req.headers["transfer-encoding"] ||
      Number(req.headers["content-length"] ?? 0) !== 0
    )
      return res.writeHead(400).end();
    if (busy) return res.writeHead(409).end("busy");
    busy = true;
    const launch = route === "POST /launch";
    const call = request(
      {
        socketPath: engine,
        method: "POST",
        path:
          "/v1.45/containers/" + container + (launch ? "/start" : "/stop?t=16"),
        signal: AbortSignal.timeout(20000),
      },
      (response) => {
        response.resume();
        if (response.statusCode === 204 || response.statusCode === 304)
          res.end(launch ? "starting" : "stopped");
        else res.writeHead(503).end("unreachable");
      },
    );
    call.on("error", () => res.writeHead(503).end("unreachable"));
    call.on("close", () => {
      busy = false;
    });
    call.end();
  });
}

if (import.meta.main) {
  process.umask(0o007); // Only the worker mounts the private socket volume.
  launcher(process.env.NEO_CONTAINER ?? "").listen("/run/launcher/neo.sock");
}
