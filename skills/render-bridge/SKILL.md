---
name: render-bridge
description: Workflow render video Segment Zero lewat HP tanpa PC — agent di mesin VPS/InstaBox (DSH Go, AntiGem, OpenCode) menyiapkan scene sebagai job, user membuka link Render Bridge di Chrome HP dan klik Render, HP menggambar + encode WebCodecs H.264 1080x1920 frame-by-frame, hasil MP4 otomatis terupload balik ke VPS, lalu agent mux VO + QA di VPS. Use when user wants to render an episode/shot on the phone, asks for the render link, says "render di HP", "klik render", or when a scene is ready and only rendering remains. Never render in PRoot/headless Chromium on the server, never record canvas realtime.
---

# Render Bridge: VPS menyiapkan, HP me-render, VPS menerima hasil

## Pembagian kerja (jangan dibalik)

| Siapa | Kerja |
|---|---|
| Agent di VPS/InstaBox | Tulis scene, taruh sebagai job, siapkan VO, sesudah hasil masuk: mux VO, QA, lapor |
| HP user (Chrome Android) | Satu klik Render: menggambar semua frame + encode WebCodecs hardware |
| Server Render Bridge (di mesin yang sama) | Menyajikan halaman job, menerima upload MP4, ffprobe, simpan ke `results/` |
| User | Klik link, klik Render, jangan kunci layar, bilang "terkirim" |

Kenapa begini: CPU/RAM agent di server tidak kena bunuh Android; encoder H.264 hardware HP
(Infinix Note 50 terbukti 300 frame 1080×1920@30 ≈ 11 detik, 0 frame hilang) jauh lebih cepat
dari render CPU server dan dari GPU PC lama. iPhone/WebKit tidak bisa WebCodecs render —
iPhone hanya menulis scene, yang render HP Android.

## Larangan keras

- **Jangan render di server**: Chromium headless/PRoot di VPS tidak punya H.264 hardware,
  WebGL jatuh ke SwiftShader. Itu jalan buntu yang sudah terbukti gagal.
- **Jangan rekam kanvas real-time** (MediaRecorder / captureStream): ekspor selama durasi
  video, layar tidak boleh dikunci, HP tersendat = frame loncat = hasil rusak.
  Yang benar: WebCodecs `VideoEncoder` frame-by-frame, timestamp dari nomor frame,
  bukan dari jam dinding.
- **Jangan minta user download-upload manual.** Hasil harus balik sendiri lewat `POST /upload`.
- **Link render itu privat bertoken.** Jangan commit ke repo publik, jangan sebar,
  jangan publish port-nya jadi public.

## Pasang bridge-nya (sekali saja)

1. Salin repo `render-bridge` ke mesin agent (VPS/InstaBox), folder bebas,
   misalnya `~/code/render-bridge/`.
2. Jalankan server sebagai service biar nyala lagi sesudah reboot:
   `node server.js` (Node, tanpa dependency, port `8790`), atau `./start.sh`.
   Contoh systemd: `ExecStart=/usr/local/bin/node server.js`,
   `WorkingDirectory=<folder render-bridge>`, `Restart=always`.
3. Publish port 8790 sebagai **private** (InstaBox Ports / Cloudflare Tunnel +
   Access / reverse proxy ber-auth). Kasih link bertoken ke user satu kali;
   link tidak ditulis di skill/repo ini. Mesin yang tidur bangun begitu link dibuka.
4. Isi folder: `index.html` (halaman job + tombol Render), `jobs/<nama>/`
   (scene per episode), `results/` (MP4 hasil + `.json` ffprobe),
   `jobs/demo-tes/` (contoh kontrak yang terbukti jalan).
5. Cek hidup dari dalam mesin: `curl -s http://127.0.0.1:8790/api/jobs`
   dan `/api/results`. Kalau mati: restart service-nya, cek log-nya.

Satu mesin satu bridge cukup; jangan bikin link baru tiap episode.

## Kontrak job (yang agent tulis)

Satu episode/shot = satu folder:

```
jobs/<nama-episode>/
  index.html   scene, wajib expose window.__render
  job.json     {"title":"Nama yang tampil di HP","desc":"durasi, shot apa, catatan"}
```

`index.html` wajib memenuhi kontrak ini persis:

```js
window.__render = async function (onProgress) {
  // gambar frame demi frame ke canvas 1080x1920,
  // encode WebCodecs, kembalikan Blob MP4 (video saja, bisu)
  // onProgress(0..1) dipanggil berkala buat bar persen di HP
};
```

Aturan encode di dalam `__render`:

1. Cek `'VideoEncoder' in window`, kalau tidak ada lempar error yang jelas
   ("pakai Chrome Android terbaru"), jangan diam-diam fallback MediaRecorder.
2. Probe codec berurutan `avc1.64002a` → `avc1.640028` → `avc1.42E01E`
   pakai `VideoEncoder.isConfigSupported`, `hardwareAcceleration:'prefer-hardware'`,
   bitrate 12–16 Mbps di 1080×1920, `avc:{format:'avc'}`.
3. Timestamp frame = `Math.round(i*1e6/fps)`, duration sama; keyframe tiap 60 frame.
4. Tahan antrean: `while (encoder.encodeQueueSize > 4) await sleep(4)` —
   jangan tumpuk semua frame ke encoder (memori HP mati).
5. Gambar per shot/kalimat sampai habis baru lanjut, jangan simpan semua frame;
   yang disimpan hanya chunk ter-encode. Episode panjang (>2 menit) pecah jadi
   beberapa job per bagian, gabung di VPS pakai ffmpeg concat.
6. Mux MP4 di browser (muxer minimal fast-start, contoh utuh di
   `jobs/demo-tes/index.html` — tiru pola encoder+muxer-nya, jangan tulis ulang dari nol).
7. Kualitas: preview/Gate B `s=1`; final HP `s=1.5` tanpa/kecil motion blur.
   Jangan pakai setting final desktop `s=2` + motion blur besar di HP.

Timing scene dikunci ke VO final (durasi + timestamp kata dari Whisper di VPS),
bukan perkiraan. VO tidak ikut di-render HP; video dari HP selalu bisu.

## Alur satu episode, langkah demi langkah

1. **Agent**: scene selesai + still/Gate B lolos → buat folder job, isi `job.json`
   (judul + durasi + ini preview atau final), pastikan `__render` ada.
   Tes kontrak tanpa HP: buka `index.html` di browser desktop agent, panggil
   `__render` untuk potongan pendek, MP4 harus terbaca ffprobe.
2. **Agent → user**, laporan maksimal 10 baris: nama job, durasi, preview/final,
   dan kalimat persis: "Buka link Render Bridge, klik Render di job <nama>,
   jangan kunci layar, kabari saya kalau muncul Terkirim ke VPS."
   Jangan kirim ulang link bertoken kecuali user minta.
3. **User**: klik link → klik Render → tunggu bar 100% → muncul
   "✓ Terkirim ke VPS" + nama file + ukuran. User bilang ke agent.
4. **Agent**: cek `results/` — file `<nama>-<waktu>.mp4` + `.json`-nya.
   Wajib verifikasi, bukan percaya laporan: `probeOk:true`, codec h264,
   1080×1920, fps 30, durasi cocok VO ±0,5 detik, ukuran masuk akal
   (bukan file kosong/terpotong). Kalau belum masuk, jangan suruh render ulang
   sebelum cek log service: `journalctl -u render-bridge -n 50`.
5. **Agent**: mux VO (+ musik/SFX kalau ada) di VPS:

   ```bash
   ffmpeg -i results/<hasil>.mp4 -i vo-final.mp3 \
     -c:v copy -c:a aac -b:a 192k -shortest final-<nama>.mp4
   ```

   `-shortest` hanya kalau durasi video memang dikunci ke VO; kalau video
   sengaja lebih panjang (outro), potong eksplisit, jangan asal `-shortest`.
6. **Agent**: QA final — ffprobe durasi/resolusi/audio, ambil 3 frame
   (awal/tengah/akhir) buat dicek mata, loudness VO tidak clipping.
   Lapor ke user: file final di mana, durasi, ukuran, hasil QA.
   Upload/publish hanya sesudah user setuju file + judul + caption persis.

## Kalau gagal

| Gejala di HP | Sebab | Tindakan |
|---|---|---|
| Link tidak kebuka / 401 | Token salah atau port belum publish private | Minta link bertoken yang benar; cek Ports di dashboard InstaBox |
| Link kebuka, job kosong | Folder job belum ada / `index.html` hilang | Agent cek `jobs/`, `/api/jobs` dari dalam mesin |
| "scene tidak punya window.__render()" | Kontrak belum dipasang di scene | Agent perbaiki scene, user tidak usah utak-atik |
| "WebCodecs tidak ada" | Browser bukan Chrome Android / iPhone | Pindah ke Chrome HP Android |
| Render berhenti di tengah, HP panas | Episode kepanjangan sekali jalan | Pecah job per bagian, render bergantian, concat di VPS |
| "Terkirim" tapi file tidak ada di results/ | Upload putus / service mati | Cek journal service + `/api/results`; render ulang hanya sesudah sebab ketemu |
| ffprobe gagal / durasi meleset | Chunk hilang atau timing tidak kunci VO | Cek antrean encoder (aturan 4) dan timestamp kata VO; jangan mux dulu |
| Mesin lama bangun | InstaBox tidur 30 menit idle | Tunggu ±1 menit, refresh sekali; jangan klik Render berkali-kali |

## Batas scope

- Skill ini hanya jalur render + terima hasil + mux + QA. Naskah, look target,
  Gate A/B, dan gaya visual ikut skill cerita/visual yang dipakai produksi ini.
- Satu chat satu tahap: agent berhenti sesudah job siap dan lapor; render
  berikutnya tunggu user klik dan bilang terkirim.
- Hasil render lama di `results/` jangan dihapus tanpa perintah user;
  yang boleh dibersihkan hanya file tes yang agent buat sendiri.
