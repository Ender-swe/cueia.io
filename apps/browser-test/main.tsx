import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@cueia/ui/button";
import "@fontsource-variable/dm-sans";
import "./style.css";
import type { BrowserResult } from "./neo";

function Viewer({ result }: { result: BrowserResult }) {
  const capture = useRef<HTMLImageElement>(null);
  const screen = useRef<HTMLImageElement>(null);
  const [status, setStatus] = useState("Waiting for noVNC…");
  const [showCapture, setShowCapture] = useState(false);
  useEffect(() => {
    const frame = screen.current!;
    function refresh() {
      frame.src = "/check/frame.png?frame=" + Date.now();
    }
    refresh();
    const timer = setInterval(refresh, 1000);
    return () => clearInterval(timer);
  }, []);
  function compare() {
    const frame = screen.current!;
    const image = capture.current!;
    if (!image.naturalHeight || !frame.naturalHeight) return;
    // Compare the two lines of fixture text below the browser toolbar.
    const sample = document.createElement("canvas");
    sample.width = 350;
    sample.height = 100;
    const context = sample.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0);
    const expected = context.getImageData(0, 0, 350, 100).data;
    context.drawImage(frame, 0, image.naturalHeight - frame.naturalHeight);
    const actual = context.getImageData(0, 0, 350, 100).data;
    const match =
      frame.naturalWidth === image.naturalWidth &&
      frame.naturalHeight >= image.naturalHeight &&
      expected.some((value) => value < 128) &&
      expected.every((value, i) => Math.abs(value - actual[i]) <= 8);
    setStatus(
      match ? "Live page text matches the MCP screenshot" : "The frames differ",
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-4 border-b border-line px-5 py-3">
        {["Live browser", "MCP screenshot"].map((name, index) => (
          <Button
            key={name}
            aria-pressed={showCapture === !!index}
            onPress={() => setShowCapture(!!index)}
            className="text-muted aria-pressed:text-apricot hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-apricot"
          >
            {name}
          </Button>
        ))}
        <span role="status" className="ml-auto text-muted">
          {status}
        </span>
      </div>
      <div className="relative min-h-64 grow bg-rail">
        <img
          ref={screen}
          alt="Live noVNC browser"
          hidden={showCapture}
          onLoad={compare}
          onError={() => setStatus("Viewer unavailable")}
          className="absolute inset-0 size-full object-contain"
        />
        <img
          ref={capture}
          alt="North Pier timetable from MCP"
          hidden={!showCapture}
          onLoad={compare}
          className="absolute inset-0 size-full object-contain"
          src={"data:image/png;base64," + result.image}
        />
      </div>
    </>
  );
}

function App() {
  const [result, setResult] = useState<BrowserResult | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let stopped = false;
    let timer: number;
    async function refresh() {
      try {
        const response = await fetch("/check/result.json", {
          cache: "no-store",
        });
        if (!response.ok) throw Error("Waiting for the Docker Compose test…");
        const data = await response.json();
        if (data?.error) throw Error(data.error);
        setResult(data);
        setError("");
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setResult(null);
      }
      if (!stopped) timer = window.setTimeout(refresh, 2000);
    }
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
  return (
    <main className="flex min-h-dvh flex-col bg-canvas font-sans text-interface text-ink">
      <header className="flex min-h-[62px] flex-wrap items-center gap-5 border-b border-line bg-panel px-5 py-3">
        <h1 className="text-[17px] font-semibold tracking-[-0.025em]">
          Browser test
        </h1>
        {result && (
          <>
            <span>North Pier timetable</span>
            <span>{result.preference}</span>
            <span className="text-muted">
              {result.recovered
                ? "Preference retained after replacement"
                : "Changed from 12-hour time"}
            </span>
            <details className="ml-auto text-muted">
              <summary className="cursor-pointer">
                {result.tools.length} MCP tools
              </summary>
              <p className="max-w-lg py-2">{result.tools.join(", ")}</p>
            </details>
          </>
        )}
      </header>
      {result ? (
        <Viewer result={result} />
      ) : (
        <p role="status" className="p-5 text-muted">
          {error || "Checking the browser…"}
        </p>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
