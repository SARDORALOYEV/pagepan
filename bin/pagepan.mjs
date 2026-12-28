#!/usr/bin/env node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { capture, MAX_HEIGHT } from "../src/capture.mjs";
import { HELP, parseOptions } from "../src/options.mjs";
import { ffmpeg, render } from "../src/render.mjs";

const size = (f) => `${(statSync(f).size / 1048576).toFixed(1)} MB`;
let dir;
try {
  const opts = parseOptions(process.argv.slice(2));
  if (opts.help) console.log(HELP);
  else if (opts.version) console.log(JSON.parse(readFileSync(new URL("../package.json", import.meta.url))).version);
  else {
    await ffmpeg(["-version"]);
    opts.out = path.resolve(opts.out);
    mkdirSync(path.dirname(opts.out), { recursive: true });
    dir = mkdtempSync(path.join(os.tmpdir(), "pagepan-"));
    console.log(`Capturing ${opts.url}`);
    const shot = await capture(opts, dir);
    if (shot.cut) console.warn(`The page is very long, only the first ${MAX_HEIGHT}px are recorded`);
    console.log(`Rendering ${shot.height}px of page into ${opts.duration}s`);
    const { gif, distance } = await render(shot, opts, dir);
    if (distance === 0) console.warn("The page fits on one screen, so there is nothing to scroll");
    for (const f of [opts.out, gif].filter(Boolean)) console.log(`Saved ${f} (${size(f)})`);
  }
} catch (error) {
  console.error(`pagepan: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (dir) rmSync(dir, { recursive: true, force: true });
}
