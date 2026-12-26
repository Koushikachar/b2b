// Package stock worker (runs on the app server under pm2, see deploy.yml).
//
//   node --env-file=.env scripts/package-stock-worker.mjs          every hour
//   node --env-file=.env scripts/package-stock-worker.mjs --once   one check, then stop
//
// Reads which packs the packaging partner can supply from its public product
// feed and marks the same options in the Package shop as in stock or sold out.
// Prices are never changed. The feed address and the option links are in the
// private storage file package_stock/links.json, not in this repository.
import { createClient } from "@supabase/supabase-js";
import { planStock } from "./lib/package-stock.mjs";

const BUCKET = "package_stock";
const FILE = "links.json";
const EVERY_MS = 60 * 60_000;
/** Any number above 0 means "in stock": the partner does not publish counts. */
const IN_STOCK = 100;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (run with --env-file=.env).");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const log = (msg, extra = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), msg, ...extra }));

async function readFeed(address) {
  const available = new Map();
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(`${address}?limit=250&page=${page}`, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`Feed answered ${res.status}`);
    const { products } = await res.json();
    for (const product of products) for (const v of product.variants) available.set(v.id, v.available === true);
    if (products.length < 250) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return available;
}

async function update(table, values, ids) {
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await db.from(table).update(values).in("id", ids.slice(i, i + 100));
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

async function syncOnce() {
  const { data, error } = await db.storage.from(BUCKET).download(FILE);
  if (error) throw new Error(`Links not readable: ${error.message}`);
  const state = JSON.parse(await data.text());
  const plan = planStock(state.links, await readFeed(state.feed));
  if (plan.skip) return log("skipped", { reason: plan.skip });
  await update("product_variants", { stock_qty: IN_STOCK }, plan.variantsIn);
  await update("product_variants", { stock_qty: 0 }, plan.variantsOut);
  await update("products", { is_out_of_stock: false }, plan.productsIn);
  await update("products", { is_out_of_stock: true }, plan.productsOut);
  if (plan.changed > 0) {
    // Saved last: if a step above failed, the next check repeats it.
    const body = JSON.stringify({ ...state, links: plan.links });
    const saved = await db.storage.from(BUCKET).upload(FILE, body, { contentType: "application/json", upsert: true, cacheControl: "0" });
    if (saved.error) throw new Error(`Links not saved: ${saved.error.message}`);
  }
  log("checked", {
    options: plan.links.length,
    backInStock: plan.variantsIn.length + plan.productsIn.length,
    soldOut: plan.variantsOut.length + plan.productsOut.length,
  });
}

const once = process.argv.includes("--once");
for (;;) {
  try {
    await syncOnce();
  } catch (error) {
    log("failed", { error: error instanceof Error ? error.message : String(error) });
    if (once) process.exitCode = 1;
  }
  if (once) break;
  await new Promise((r) => setTimeout(r, EVERY_MS));
}
