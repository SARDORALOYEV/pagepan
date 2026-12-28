import { writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { openPage } from "./chrome.mjs";

/** Longest page we record. A taller image needs too much memory in ffmpeg. */
export const MAX_HEIGHT = 30000;

/** Splits a page into tiles, because Chrome cannot paint a single very tall image. */
export function tiles(total, size) {
  const list = [];
  for (let y = 0; y < total; y += size) list.push({ y, height: Math.min(size, total - y) });
  return list;
}

// Runs in the page: walks down once so lazy images load, then returns to the top.
const WALK = `(async () => {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = document.scrollingElement;
  const end = Date.now() + 20000;
  for (let y = 0; y < root.scrollHeight && y < ${MAX_HEIGHT} && Date.now() < end; y += innerHeight / 2) {
    scrollTo({ top: y, behavior: "instant" });
    await pause(80);
  }
  await Promise.race([pause(5000), Promise.all([...document.images].map((i) => i.decode().catch(() => {})))]);
  scrollTo({ top: 0, behavior: "instant" });
  await pause(300);
  return Math.ceil(root.scrollHeight);
})()`;

export async function capture(opts, dir) {
  const page = await openPage(opts);
  try {
    const evaluate = async (expression) => {
      const r = await page.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    await page.send("Page.enable");
    await page.send("Emulation.setDeviceMetricsOverride", {
      width: opts.width, height: opts.height, deviceScaleFactor: opts.scale, mobile: opts.mobile,
    });
    const loaded = page.once("Page.loadEventFired");
    const nav = await page.send("Page.navigate", { url: opts.url });
    if (nav.errorText) throw new Error(`Could not open ${opts.url}: ${nav.errorText}`);
    await Promise.race([loaded, sleep(30000, null, { ref: false })]);
    if (opts.hide) {
      await evaluate(`document.querySelectorAll(${JSON.stringify(opts.hide)}).forEach((e) => e.style.setProperty("display", "none", "important"))`);
    }
    const full = await evaluate(WALK);
    await sleep(opts.wait);

    const height = Math.min(full, MAX_HEIGHT);
    const files = [];
    for (const [i, t] of tiles(height, 4000).entries()) {
      const { data } = await page.send("Page.captureScreenshot", {
        format: "png", captureBeyondViewport: true,
        clip: { x: 0, y: t.y, width: opts.width, height: t.height, scale: 1 },
      });
      const file = path.join(dir, `tile-${i}.png`);
      writeFileSync(file, Buffer.from(data, "base64"));
      files.push(file);
    }
    return { files, height, cut: full > MAX_HEIGHT };
  } finally {
    await page.close();
  }
}
