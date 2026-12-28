import { parseArgs } from "node:util";

export const HELP = `pagepan <url> [options]

  -o, --out <file>        output file (default: <hostname>.mp4)
  -d, --duration <sec>    video length, 4 to 300 (default: 15)
  -w, --width <px>        viewport width (default: 1920, mobile: 390)
      --mobile            phone layout, 9:19.5
      --fps <n>           10 to 60 (default: 30)
      --gif               also write a GIF
      --gif-width <px>    GIF width (default: 800, mobile: 390)
      --wait <ms>         extra wait before the capture (default: 500)
      --hide <selector>   hide elements, for example a cookie banner
      --no-sandbox        disable the Chrome sandbox (only for containers)
  -h, --help              show this help
  -v, --version           show the version

Environment: CHROME_PATH, FFMPEG_PATH`;

const even = (n) => Math.round(n / 2) * 2;

function number(name, raw, min, max) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`--${name} must be a number from ${min} to ${max}, got "${raw}"`);
  }
  return n;
}

export function parseOptions(argv) {
  const { values: v, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: "string", short: "o" },
      duration: { type: "string", short: "d", default: "15" },
      width: { type: "string", short: "w" },
      mobile: { type: "boolean", default: false },
      fps: { type: "string", default: "30" },
      gif: { type: "boolean", default: false },
      "gif-width": { type: "string" },
      wait: { type: "string", default: "500" },
      hide: { type: "string" },
      "no-sandbox": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });
  if (v.help) return { help: true };
  if (v.version) return { version: true };
  if (positionals.length !== 1) throw new Error("Expected exactly one URL. Try: pagepan https://example.com");

  const raw = positionals[0];
  let url;
  try {
    const local = /^(localhost|127\.0\.0\.1)(:|\/|$)/.test(raw);
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `${local ? "http" : "https"}://${raw}`);
  } catch {
    throw new Error(`Not a valid URL: ${raw}`);
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only http and https URLs are supported");

  const width = even(number("width", v.width ?? (v.mobile ? 390 : 1920), 200, 3840));
  let out = v.out ?? `${url.hostname}.mp4`;
  if (!out.toLowerCase().endsWith(".mp4")) out += ".mp4";
  return {
    url: url.href,
    out,
    width,
    height: even(v.mobile ? (width * 19.5) / 9 : (width * 9) / 16),
    scale: v.mobile ? 2 : 1,
    mobile: v.mobile,
    duration: number("duration", v.duration, 4, 300),
    fps: number("fps", v.fps, 10, 60),
    gif: v.gif,
    gifWidth: even(number("gif-width", v["gif-width"] ?? (v.mobile ? 390 : 800), 100, 1920)),
    wait: number("wait", v.wait, 0, 60000),
    hide: v.hide,
    sandbox: !v["no-sandbox"],
  };
}
