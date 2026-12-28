import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const bin = new URL("../bin/pagepan.mjs", import.meta.url);
const run = (args) => new Promise((ok) => {
  const extra = process.env.CI ? ["--no-sandbox"] : [];
  const p = spawn(process.execPath, [bin.pathname.replace(/^\/([A-Za-z]:)/, "$1"), ...args, ...extra]);
  let out = "";
  p.stdout.on("data", (d) => { out += d; });
  p.stderr.on("data", (d) => { out += d; });
  p.on("close", (code) => ok({ code, out }));
});
/** Average colour of a small patch in the bottom left corner of the frame at a given second. */
const pixel = (file, at) => [...spawnSync("ffmpeg", ["-v", "error", "-ss", String(at), "-i", file, "-frames:v", "1",
  "-vf", "crop=8:8:0:ih-8,scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout];
const near = (a, b) => a.length === 3 && a.every((v, i) => Math.abs(v - b[i]) < 14);

test("records the demo page from the first to the last section", { timeout: 90000 }, async () => {
  const html = readFileSync(new URL("../examples/demo.html", import.meta.url));
  const server = http.createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end(html)).listen(0, "127.0.0.1");
  await new Promise((ok) => server.once("listening", ok));
  const dir = mkdtempSync(path.join(os.tmpdir(), "pagepan-test-"));
  try {
    const out = path.join(dir, "demo.mp4");
    const r = await run([`http://127.0.0.1:${server.address().port}/`, "-w", "640", "-d", "4", "--gif", "--gif-width", "320", "-o", out]);
    assert.equal(r.code, 0, r.out);
    assert.ok(existsSync(out) && existsSync(out.replace(".mp4", ".gif")));
    // Four 100vh sections plus the header. A stretched viewport would make this many times taller.
    const height = Number(r.out.match(/Rendering (\d+)px/)[1]);
    assert.ok(height >= 1440 && height < 2200, `page height ${height}`);
    assert.ok(near(pixel(out, 0), [255, 216, 77]), `first frame ${pixel(out, 0)}`);
    assert.ok(near(pixel(out, 3.8), [36, 56, 201]), `last frame ${pixel(out, 3.8)}`);
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("fails cleanly when the site cannot be reached", { timeout: 60000 }, async () => {
  const r = await run(["http://127.0.0.1:9/", "-o", path.join(os.tmpdir(), "never.mp4")]);
  assert.equal(r.code, 1);
  assert.match(r.out, /Could not open/);
});
