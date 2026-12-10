/**
 * Direct2Hub's own customer delivery videos: edit each into a short highlight
 * clip with music (scripts/lib/delivery-edit.mjs) and publish it.
 *
 *   node --env-file=.env scripts/upload-delivery-videos.ts "C:\path\to\videos"
 *   node --env-file=.env scripts/upload-delivery-videos.ts "C:\path\to\videos" --dry   # edit only, no upload
 *
 * Uploads <name>.mp4 + <name>.jpg to the public `delivery_videos` bucket (same
 * name replaces) and records it in public.delivery_videos with no company.
 * Needs ffmpeg on PATH, NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 * Supplier uploads go through the dashboard and scripts/delivery-video-worker.mjs.
 */
import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { editDeliveryVideo } from "./lib/delivery-edit.mjs";

const BUCKET = "delivery_videos";
const VIDEO_EXT = new Set([".mp4", ".mov", ".m4v", ".webm", ".mkv", ".3gp"]);

const folder = process.argv[2];
const dry = process.argv.includes("--dry");
if (!folder) throw new Error('Pass the folder: node --env-file=.env scripts/upload-delivery-videos.ts "C:\\videos"');

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!dry && (!url || !key)) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (run with --env-file=.env).");
const db = dry ? null : createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });

const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;
/** Safe storage name: lowercase letters, digits and dashes. */
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "video";

const work = mkdtempSync(join(tmpdir(), "d2h-videos-"));
const files = readdirSync(folder).filter((f) => VIDEO_EXT.has(extname(f).toLowerCase())).sort();
if (files.length === 0) throw new Error(`No videos in ${folder}`);

for (const file of files) {
  const src = join(folder, file);
  const name = slug(basename(file, extname(file)));
  const mp4 = join(work, `${name}.mp4`);
  const jpg = join(work, `${name}.jpg`);
  const { duration, length, clips } = editDeliveryVideo({ src, out: mp4, poster: jpg });

  if (db) {
    for (const [path, type] of [[mp4, "video/mp4"], [jpg, "image/jpeg"]] as const) {
      const { error } = await db.storage.from(BUCKET).upload(basename(path), readFileSync(path), {
        contentType: type,
        upsert: true,
        cacheControl: "31536000",
      });
      if (error) throw new Error(`Upload of ${basename(path)} failed: ${error.message}`);
    }
    // One row per clip (re-running replaces the files, never duplicates the row).
    const { data: existing } = await db.from("delivery_videos").select("id").is("company_id", null).eq("video_path", `${name}.mp4`);
    if (!existing?.length) {
      const { error } = await db.from("delivery_videos").insert({ status: "ready", video_path: `${name}.mp4`, poster_path: `${name}.jpg` });
      if (error) throw new Error(`Recording ${name} failed: ${error.message}`);
    }
  }
  console.log(
    `${file}: ${Math.round(duration)} s, ${mb(statSync(src).size)} -> ${Math.round(length)} s${clips ? ` (${clips} highlights)` : ""}, ${mb(statSync(mp4).size)}  ${dry ? mp4 : `${name}.mp4`}`,
  );
}
console.log(dry ? `Edited only (not uploaded): ${work}` : `Done: ${files.length} video(s). They show on the site within an hour.`);
