# Render Bridge

**Your VPS writes the scene. Your phone renders it. The result flies back to the VPS.**

Render Bridge is a tiny workflow for making vertical video (1080×1920 Shorts/Reels)
without a PC and without rendering on a server:

1. An AI agent (or you) on a VPS/InstaBox writes a scene and drops it in `jobs/<name>/`.
2. You open one private link on your Android phone and tap **Render**.
3. The phone draws every frame and encodes H.264 with WebCodecs hardware acceleration,
   frame by frame — not realtime canvas recording.
4. The finished MP4 uploads itself back to the VPS into `results/`, with an ffprobe report.
5. The agent muxes the voice-over with ffmpeg and QAs the final file.

Why: headless Chromium on a server has no hardware H.264 and falls back to software
WebGL. A mid-range Android phone (tested: Infinix Note 50, Helio G99) encodes
300 frames at 1080×1920@30 in about 11 seconds with zero dropped frames.
The agent keeps its CPU/RAM on the server; the phone only renders.

## Quick start

```bash
git clone https://github.com/biggbluee/render-bridge.git
cd render-bridge
./start.sh          # node server.js on port 8790, no dependencies
```

Then expose port 8790 **privately** (InstaBox private port, Cloudflare Tunnel + Access,
or an authenticated reverse proxy) and open the token link on your phone.
A demo job (5 seconds) is included so you can prove the loop immediately:
tap Render, wait for the bar, see "✓ Terkirim ke VPS" (sent to VPS).

Requirements: Node.js and ffmpeg/ffprobe on the server, Chrome on Android for rendering.
iPhone/WebKit cannot do WebCodecs encoding — use an Android phone to render.

## The job contract

One episode/shot = one folder:

```
jobs/<name>/
  index.html   the scene, must expose window.__render
  job.json     {"title":"Shown on the phone","desc":"duration, notes"}
```

```js
window.__render = async function (onProgress) {
  // draw frame by frame to a 1080x1920 canvas, encode with WebCodecs,
  // call onProgress(0..1), return a Blob of MP4 (video only, silent)
};
```

`jobs/demo-tes/index.html` is a complete working example: codec probing
(`avc1.64002a` → `avc1.640028` → `avc1.42E01E`, `prefer-hardware`),
encoder-queue backpressure, and a minimal fast-start MP4 muxer, no libraries.
Voice-over is muxed on the server afterwards:

```bash
ffmpeg -i results/<render>.mp4 -i vo-final.mp3 -c:v copy -c:a aac -b:a 192k final.mp4
```

## Agent skill included

`skills/render-bridge/SKILL.md` is a ready-made agent skill (Claude Code / OpenCode /
DSH / AntiGem style) that teaches an agent the whole loop: write the job, hand over
to the human for one tap, verify the result in `results/`, mux VO, QA, report.
Copy it into your agent's skills folder and invoke it by name: "use skill render-bridge".

## Rules that keep it working

- Never render in headless/PRoot Chromium on the server.
- Never record the canvas in realtime (MediaRecorder): a stutter becomes dropped frames.
- Timestamps come from frame numbers, never from the wall clock.
- Keep the render link private; never commit the token.
- Long episodes: split into several jobs, concat on the server.

---

## Bahasa Indonesia

Alurnya: agent di VPS/InstaBox menulis scene jadi folder `jobs/<nama>/`,
kamu buka satu link privat di HP Android dan klik **Render**, HP menggambar +
encode WebCodecs H.264 1080×1920 frame-by-frame, MP4 hasil otomatis terupload
balik ke VPS di `results/`, lalu agent mux VO pakai ffmpeg dan QA.

Kenapa: Chromium headless di server tidak punya H.264 hardware. HP Android
kelas menengah (terbukti Infinix Note 50) encode 300 frame 1080×1920@30
sekitar 11 detik tanpa frame hilang. Tanpa PC, tanpa render CPU server.

Mulai: `./start.sh`, publish port 8790 secara **private**, buka link bertoken
di HP, coba job demo 5 detik. Kontrak scene dan workflow lengkap buat agent
ada di `skills/render-bridge/SKILL.md`.

## License

MIT
