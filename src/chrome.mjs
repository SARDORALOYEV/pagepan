import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export function findChrome(env = process.env, exists = existsSync) {
  if (env.CHROME_PATH) {
    if (exists(env.CHROME_PATH)) return env.CHROME_PATH;
    throw new Error(`CHROME_PATH does not exist: ${env.CHROME_PATH}`);
  }
  const win = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [
    path.join(d, "Google/Chrome/Application/chrome.exe"),
    path.join(d, "Microsoft/Edge/Application/msedge.exe"),
  ]);
  const found = [
    ...win,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
  ].find((p) => exists(p));
  if (!found) throw new Error("Chrome, Edge or Chromium was not found. Set CHROME_PATH to its executable.");
  return found;
}

/** Starts a headless browser with a throwaway profile and opens one page over the DevTools protocol. */
export async function openPage({ sandbox = true } = {}) {
  const profile = mkdtempSync(path.join(os.tmpdir(), "pagepan-chrome-"));
  const proc = spawn(findChrome(), [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars",
    "--mute-audio", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    ...(sandbox ? [] : ["--no-sandbox"]), "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  const exited = new Promise((done) => proc.once("exit", done));
  let ws;

  const close = async () => {
    try { ws?.send(JSON.stringify({ id: 0, method: "Browser.close" })); } catch { /* already gone */ }
    const kill = setTimeout(() => proc.kill(), 3000);
    if (proc.exitCode === null && proc.pid) await exited;
    clearTimeout(kill);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* temp folder */ }
  };

  try {
    const endpoint = await new Promise((ok, fail) => {
      let log = "";
      const timer = setTimeout(() => fail(new Error("Chrome did not start within 20 seconds")), 20000);
      const settle = (fn, value) => { clearTimeout(timer); fn(value); };
      proc.stderr.on("data", (d) => {
        log = (log + d).slice(-4000);
        const m = log.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) settle(ok, m[1]);
      });
      proc.once("error", (e) => settle(fail, e));
      proc.once("exit", (code) => settle(fail, new Error(`Chrome exited with code ${code}\n${log.trim()}`)));
    });

    ws = new WebSocket(endpoint);
    await new Promise((ok, fail) => {
      ws.onopen = ok;
      ws.onerror = () => fail(new Error("Could not connect to Chrome"));
    });

    let id = 0;
    const pending = new Map();
    const listeners = new Map();
    ws.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.id) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p?.fail(new Error(msg.error.message));
        else p?.ok(msg.result);
      } else listeners.get(msg.method)?.(msg.params);
    };
    ws.onclose = () => {
      for (const p of pending.values()) p.fail(new Error("Chrome closed unexpectedly"));
      pending.clear();
    };
    const call = (method, params = {}, sessionId) => new Promise((ok, fail) => {
      pending.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

    const { targetId } = await call("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await call("Target.attachToTarget", { targetId, flatten: true });
    return {
      send: (method, params) => call(method, params, sessionId),
      once: (event) => new Promise((ok) => listeners.set(event, ok)),
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
