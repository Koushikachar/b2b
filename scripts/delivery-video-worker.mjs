// Delivery video worker (runs on the app server under pm2, see deploy.yml).
//
//   node --env-file=.env scripts/delivery-video-worker.mjs
//
// Every 30 s: takes the oldest queued supplier upload from public.delivery_videos,
// downloads the original from the private `delivery_video_inbox` bucket, edits it
// into a highlight clip with music (lib/delivery-edit.mjs), publishes the clip
// and poster to the public `delivery_videos` bucket, and deletes the original.
// One video at a time, so the site keeps its CPU.
import { createWriteStream, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createClient } from "@supabase/supabase-js";
import ffmpegStatic from "ffmpeg-static";
import { editDeliveryVideo } from "./lib/delivery-edit.mjs";

const INBOX = "delivery_video_inbox";
const PUBLIC = "delivery_videos";
const POLL_MS = 30_000;
// A video "processing" this long means the worker died mid-edit: try it again.
const STALE_MS = 60 * 60_000;
const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic || "ffmpeg";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (run with --env-file=.env).");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const log = (msg, extra = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), msg, ...extra }));

async function requeueStale() {
  await db
    .from("delivery_videos")
    .update({ status: "queued", updated_at: new Date().toISOString() })
    .eq("status", "processing")
    .lt("updated_at", new Date(Date.now() - STALE_MS).toISOString());
}

/** Claims the oldest queued video, or null. The status check makes the claim safe if two workers ever run. */
async function claim() {
  const { data: next } = await db
    .from("delivery_videos")
    .select("id")
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!next) return null;
  const { data } = await db
    .from("delivery_videos")
    .update({ status: "processing", updated_at: new Date().toISOString() })
    .eq("id", next.id)
    .eq("status", "queued")
    .select("id, company_id, source_path")
    .maybeSingle();
  return data;
}

async function processOne(row) {
  const work = mkdtempSync(join(tmpdir(), "d2h-dv-"));
  try {
    // Stream the original to disk (up to 1 GB; never held in memory).
    const { data: signed, error: signError } = await db.storage.from(INBOX).createSignedUrl(row.source_path, 600);
    if (signError || !signed) throw new Error(`Original not found: ${signError?.message ?? "no URL"}`);
    const res = await fetch(signed.signedUrl);
    if (!res.ok || !res.body) throw new Error(`Download failed: ${res.status}`);
    const src = join(work, "source");
    await pipeline(Readable.fromWeb(res.body), createWriteStream(src));

    const out = join(work, "clip.mp4");
    const poster = join(work, "clip.jpg");
    const { duration, length } = editDeliveryVideo({ src, out, poster, ffmpeg: FFMPEG });

    const base = `${row.company_id}/${row.id}`;
    for (const [file, path, type] of [[out, `${base}.mp4`, "video/mp4"], [poster, `${base}.jpg`, "image/jpeg"]]) {
      const { error } = await db.storage.from(PUBLIC).upload(path, readFileSync(file), { contentType: type, upsert: true, cacheControl: "31536000" });
      if (error) throw new Error(`Publishing failed: ${error.message}`);
    }
    await db
      .from("delivery_videos")
      .update({ status: "ready", video_path: `${base}.mp4`, poster_path: `${base}.jpg`, source_path: null, error: null, updated_at: new Date().toISOString() })
      .eq("id", row.id);
    log("ready", { id: row.id, duration: Math.round(duration), length: Math.round(length) });
  } catch (err) {
    const message = String(err?.message ?? err).slice(0, 300);
    await db.from("delivery_videos").update({ status: "failed", error: message, source_path: null, updated_at: new Date().toISOString() }).eq("id", row.id);
    log("failed", { id: row.id, error: message });
  } finally {
    // The original is removed either way: a failed file is not retried.
    if (row.source_path) await db.storage.from(INBOX).remove([row.source_path]);
    rmSync(work, { recursive: true, force: true });
  }
}

log("delivery video worker started", { ffmpeg: FFMPEG === "ffmpeg" ? "system" : "bundled" });
for (;;) {
  try {
    await requeueStale();
    for (let row = await claim(); row; row = await claim()) await processOne(row);
  } catch (err) {
    log("poll error", { error: String(err?.message ?? err).slice(0, 300) });
  }
  await new Promise((r) => setTimeout(r, POLL_MS));
}
