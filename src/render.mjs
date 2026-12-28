import { spawn } from "node:child_process";
import path from "node:path";

const HOLD = 1; // seconds to rest at the top and at the bottom

export function ffmpeg(args) {
  return new Promise((ok, fail) => {
    const p = spawn(process.env.FFMPEG_PATH || "ffmpeg", ["-y", "-v", "error", ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let log = "";
    p.stderr.on("data", (d) => { log = (log + d).slice(-3000); });
    p.on("error", (e) => fail(e.code === "ENOENT" ? new Error("ffmpeg was not found. Install it from https://ffmpeg.org or set FFMPEG_PATH.") : e));
    p.on("close", (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg failed (${code})\n${log.trim()}`))));
  });
}

/** Scroll position in pixels at time t. Kept next to the ffmpeg version so tests can check the curve. */
export function position(t, distance, duration) {
  const p = Math.min(1, Math.max(0, (t - HOLD) / (duration - HOLD * 2)));
  return distance * (3 * p ** 2 - 2 * p ** 3);
}

export function panFilter({ viewport, distance, duration, fps }) {
  const p = `clip((t-${HOLD})/${duration - HOLD * 2}\\,0\\,1)`;
  return `fps=${fps},crop=iw:${viewport}:0:'${distance}*(3*pow(${p}\\,2)-2*pow(${p}\\,3))',format=yuv420p`;
}

export async function render(shot, opts, dir) {
  let image = shot.files[0];
  if (shot.files.length > 1) {
    image = path.join(dir, "page.png");
    await ffmpeg([...shot.files.flatMap((f) => ["-i", f]), "-filter_complex", `vstack=inputs=${shot.files.length}`, "-frames:v", "1", image]);
  }
  const even = (n) => Math.floor(n / 2) * 2;
  const total = shot.height * opts.scale;
  const viewport = even(Math.min(opts.height * opts.scale, total));
  const distance = total - viewport;
  await ffmpeg([
    "-loop", "1", "-framerate", String(opts.fps), "-i", image,
    "-vf", panFilter({ viewport, distance, duration: opts.duration, fps: opts.fps }),
    "-t", String(opts.duration), "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-movflags", "+faststart", opts.out,
  ]);
  if (!opts.gif) return { distance };
  const gif = opts.out.replace(/\.mp4$/i, ".gif");
  const scale = `fps=${Math.min(15, opts.fps)},scale=${opts.gifWidth}:-2:flags=lanczos`;
  await ffmpeg(["-i", opts.out, "-filter_complex",
    `${scale},split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, gif]);
  return { distance, gif };
}
