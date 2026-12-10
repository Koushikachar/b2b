// Edit one customer delivery video into a short highlight clip with music.
// Shared by scripts/upload-delivery-videos.ts (Direct2Hub's own videos, run
// locally) and scripts/delivery-video-worker.mjs (supplier uploads, on the app
// server). Plain JavaScript so the server runs it without a build.
//
// - Longer than 66 s: six 10 s highlights spread across the whole video (60 s).
//   Shorter: kept whole.
// - Portrait 720x1280; landscape footage sits on a blurred copy of itself.
// - Background music (assets/delivery-music.m4a, an original 120 BPM track: every
//   10 s cut lands on a bar line) over the buyer's own sound at low volume.
// - "Real customer delivery" caption for the first 4 s (when a font exists).
// - H.264 CRF 25 capped at 2 Mbit/s, AAC 128k, faststart; JPEG poster.
import { execFileSync, spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const CLIPS = 6;
const CLIP_SECONDS = 10;
const MUSIC = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "delivery-music.m4a");
const FONTS = [
  "C:/Windows/Fonts/arialbd.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
];

/** Start times of the highlights: evenly spread, skipping the first 3 s. */
export function clipStarts(duration) {
  if (!(duration > CLIPS * CLIP_SECONDS + 6)) return [];
  const first = 3;
  const last = duration - CLIP_SECONDS - 1;
  return Array.from({ length: CLIPS }, (_, i) => Math.round((first + ((last - first) * i) / (CLIPS - 1)) * 100) / 100);
}

/** Length in seconds and whether there is sound, read from ffmpeg's own report. */
export function probeVideo(ffmpeg, src) {
  const { stderr } = spawnSync(ffmpeg, ["-hide_banner", "-i", src], { encoding: "utf8" });
  const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr ?? "");
  if (!m) throw new Error("Not a readable video");
  return {
    duration: Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]),
    hasAudio: /Stream #\S+.*Audio:/.test(stderr),
  };
}

const exists = (f) => {
  try {
    return statSync(f).isFile();
  } catch {
    return false;
  }
};

/** Writes the edited clip to `out` and its poster to `poster`. */
export function editDeliveryVideo({ src, out, poster, ffmpeg = "ffmpeg" }) {
  const { duration, hasAudio } = probeVideo(ffmpeg, src);
  const starts = clipStarts(duration);
  const length = starts.length ? starts.length * CLIP_SECONDS : Math.floor(duration * 100) / 100;
  if (!(length > 1)) throw new Error("Video is too short");
  const font = FONTS.find(exists);

  const parts = [];
  if (starts.length) {
    starts.forEach((s, i) => parts.push(`[0:v]trim=start=${s}:duration=${CLIP_SECONDS},setpts=PTS-STARTPTS,fps=30[v${i}]`));
    parts.push(`${starts.map((_, i) => `[v${i}]`).join("")}concat=n=${starts.length}:v=1:a=0[cut]`);
  } else {
    parts.push(`[0:v]fps=30,setpts=PTS-STARTPTS[cut]`);
  }
  parts.push(
    `[cut]split[a][b]`,
    `[a]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,boxblur=24:2,eq=brightness=-0.12[bg]`,
    `[b]scale=720:1280:force_original_aspect_ratio=decrease[fg]`,
  );
  const caption = font
    ? `,drawtext=fontfile='${font.replace(/:/g, "\\:")}':text='Real customer delivery':fontsize=34:fontcolor=white:box=1:boxcolor=black@0.45:boxborderw=14:x=(w-tw)/2:y=h-170:alpha='if(lt(t,3.5),1,if(lt(t,4),(4-t)/0.5,0))':enable='lt(t,4)'`
    : "";
  parts.push(
    `[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st=${Math.max(0, length - 0.6)}:d=0.6${caption}[vout]`,
    `[1:a]atrim=0:${length},asetpts=PTS-STARTPTS,afade=t=in:d=0.5,afade=t=out:st=${Math.max(0, length - 2)}:d=2[music]`,
  );
  if (hasAudio) {
    if (starts.length) {
      starts.forEach((s, i) => parts.push(`[0:a]atrim=start=${s}:duration=${CLIP_SECONDS},asetpts=PTS-STARTPTS[a${i}]`));
      parts.push(`${starts.map((_, i) => `[a${i}]`).join("")}concat=n=${starts.length}:v=0:a=1,volume=0.3[orig]`);
    } else {
      parts.push(`[0:a]asetpts=PTS-STARTPTS,volume=0.3[orig]`);
    }
    parts.push(`[music][orig]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[aout]`);
  } else {
    parts.push(`[music]anull[aout]`);
  }

  execFileSync(ffmpeg, [
    "-y", "-loglevel", "error", "-i", src, "-stream_loop", "-1", "-i", MUSIC,
    "-filter_complex", parts.join(";"), "-map", "[vout]", "-map", "[aout]", "-t", String(length),
    "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-maxrate", "2000k", "-bufsize", "4000k",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out,
  ]);
  execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-ss", String(Math.min(5, length / 2)), "-i", out, "-frames:v", "1", "-q:v", "4", poster]);
  return { duration, length, clips: starts.length };
}
