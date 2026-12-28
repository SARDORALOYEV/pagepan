import assert from "node:assert/strict";
import test from "node:test";
import { tiles } from "../src/capture.mjs";
import { findChrome } from "../src/chrome.mjs";
import { parseOptions } from "../src/options.mjs";
import { panFilter, position } from "../src/render.mjs";

test("defaults to 1920x1080 and names the file after the host", () => {
  const o = parseOptions(["example.com/a?b=1"]);
  assert.deepEqual([o.url, o.out, o.width, o.height, o.sandbox], ["https://example.com/a?b=1", "example.com.mp4", 1920, 1080, true]);
});
test("localhost without a scheme uses http", () => assert.equal(parseOptions(["localhost:3000"]).url, "http://localhost:3000/"));
test("sizes are always even, because H.264 needs it", () => {
  for (const w of ["201", "721", "1367"]) {
    const o = parseOptions(["a.com", "-w", w]);
    assert.equal((o.width % 2) + (o.height % 2), 0);
  }
  assert.equal(parseOptions(["a.com", "--mobile"]).height % 2, 0);
});
test("rejects bad input", () => {
  for (const args of [[], ["a.com", "b.com"], ["file:///etc/passwd"], ["javascript://x"], ["a.com", "-d", "abc"], ["a.com", "-d", "1"], ["a.com", "--fps", "500"], ["a.com", "--nope"]]) {
    assert.throws(() => parseOptions(args), Error, args.join(" "));
  }
});
test("adds .mp4 when it is missing", () => assert.equal(parseOptions(["a.com", "-o", "x"]).out, "x.mp4"));
test("tiles cover the page without gaps or overlap", () => {
  const t = tiles(9001, 4000);
  assert.deepEqual(t, [{ y: 0, height: 4000 }, { y: 4000, height: 4000 }, { y: 8000, height: 1001 }]);
});
test("the pan rests, never goes back and ends exactly at the bottom", () => {
  assert.equal(position(0, 5000, 10), 0);
  assert.equal(position(1, 5000, 10), 0);
  assert.equal(position(5, 5000, 10), 2500);
  assert.equal(position(10, 5000, 10), 5000);
  for (let t = 0; t < 10; t += 0.1) assert.ok(position(t + 0.1, 5000, 10) >= position(t, 5000, 10));
});
test("fps is set before the crop so slow scrolls stay smooth", () => {
  const f = panFilter({ viewport: 1080, distance: 100, duration: 10, fps: 60 });
  assert.ok(f.indexOf("fps=60") < f.indexOf("crop="));
});
test("a wrong CHROME_PATH gives a clear error", () => {
  assert.throws(() => findChrome({ CHROME_PATH: "/nope" }, () => false), /CHROME_PATH does not exist/);
  assert.throws(() => findChrome({}, () => false), /Set CHROME_PATH/);
});
