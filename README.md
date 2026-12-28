# pagepan

Turn any web page into a smooth scrolling MP4 or GIF with one command.

![A demo page scrolling from top to bottom](examples/demo.gif)

```bash
npx pagepan https://example.com --gif
```

- **Smooth:** the scroll eases in and out
- **Correct layout:** `100vh` sections, lazy images and sticky headers are captured at a normal viewport size
- **Desktop and phone:** 16:9 by default, `--mobile` for a phone layout
- **Small:** no npm dependencies, it uses the Chrome and ffmpeg you already have

## Install

You need [Node.js 22+](https://nodejs.org), [ffmpeg](https://ffmpeg.org/download.html) and Chrome, Edge or Chromium.

```bash
# Try it without installing
npx pagepan https://example.com

# Or install it
npm install -g pagepan
```

## Examples

```bash
# Phone layout, 20 seconds
pagepan https://example.com --mobile --duration 20

# Your local dev server, with a GIF next to the MP4
pagepan localhost:3000 --gif -o demo.mp4

# Hide a cookie banner
pagepan https://example.com --hide "#cookie-banner"
```

## Options

| Option | Default | What it does |
|---|---|---|
| `-o, --out <file>` | `<hostname>.mp4` | Output file |
| `-d, --duration <sec>` | `15` | Video length, 4 to 300 |
| `-w, --width <px>` | `1920` (mobile `390`) | Viewport width |
| `--mobile` | off | Phone layout, 9:19.5 at 2x |
| `--fps <n>` | `30` | Frames per second, 10 to 60 |
| `--gif` | off | Also write a GIF |
| `--gif-width <px>` | `800` (mobile `390`) | GIF width |
| `--wait <ms>` | `500` | Extra wait before the capture |
| `--hide <selector>` | none | Hide matching elements |
| `--no-sandbox` | off | Turn off the Chrome sandbox. Only for containers and pages you trust |

Set `CHROME_PATH` or `FFMPEG_PATH` if they are not found automatically.

## How it works

1. Headless Chrome opens the page with a clean, temporary profile and scrolls through it once so lazy content loads.
2. The full page is captured as a still image.
3. ffmpeg moves a window down that image and encodes the video.

Read the story behind it: [I built a CLI that turns any web page into a smooth scrolling video](https://dev.to/sardor_aloyev/i-built-a-cli-that-turns-any-web-page-into-a-smooth-scrolling-video-3oi7).

## Limits

- It records a still capture, so videos and animations on the page do not play.
- Sections that only appear while you scroll (pinned or scroll-linked animations) can look empty.
- Sticky headers stay at the top of the page and do not follow the scroll.
- Pages behind a login are not supported.
- Only the first 30,000 px of a page are recorded.

## Development

```bash
npm test
```

The tests record a real page, so they need Chrome and ffmpeg.

## License

[MIT](LICENSE) © Sardor Aloyev
