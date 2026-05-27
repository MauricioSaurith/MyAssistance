/**
 * stress-test.js
 * Prueba de volumen: cuántos listings puede obtener Airbnb antes de bloquear.
 * Itera todas las páginas disponibles con delay entre peticiones.
 * Ejecutar: node stress-test.js
 * Resultados: stress-results.json
 */

import fetch from "node-fetch";
import * as cheerio from "cheerio";
import { writeFileSync, readFileSync } from "fs";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const BASE_URL = "https://www.airbnb.com";

// ── CONFIGURACIÓN ──────────────────────────────────────────────────────────
const LOCATION   = "Cartagena, Colombia";
const CHECKIN    = "2025-08-10";
const CHECKOUT   = "2025-08-15";
const ADULTS     = 2;
const DELAY_MS   = 2000;   // espera entre páginas (ms) — respeta rate-limit
const MAX_PAGES  = 15;     // cuántas páginas intentar como máximo
// ──────────────────────────────────────────────────────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function bar(current, total, width = 30) {
  const filled = Math.round((current / total) * width);
  return "[" + "█".repeat(filled) + "░".repeat(width - filled) + "]";
}

async function geocodeLocation(location) {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(location)}&limit=5`;
  const res = await fetch(url, { headers: { "User-Agent": "stress-test/1.0" } });
  if (!res.ok) return null;
  const data = await res.json();
  const feature = data?.features?.[0];
  if (!feature?.properties?.extent) return null;
  const [sw_lng, ne_lat, ne_lng, sw_lat] = feature.properties.extent;
  return {
    ne_lat: ne_lat.toFixed(7), ne_lng: ne_lng.toFixed(7),
    sw_lat: sw_lat.toFixed(7), sw_lng: sw_lng.toFixed(7),
  };
}

async function fetchPage(baseUrl, cursor = null) {
  const url = new URL(baseUrl);
  if (cursor) url.searchParams.set("cursor", cursor);

  const res = await fetch(url.toString(), {
    headers: {
      "User-Agent": USER_AGENT,
      "Accept-Language": "en-US,en;q=0.9",
      "Accept": "text/html,application/xhtml+xml",
      "Cache-Control": "no-cache",
    },
  });

  const status = res.status;
  if (!res.ok) return { status, blocked: true, reason: `HTTP_${status}`, listings: [], cursors: [] };

  const html = await res.text();
  const $ = cheerio.load(html);
  const scriptEl = $("#data-deferred-state-0").first();
  if (!scriptEl.length) {
    return { status, blocked: true, reason: "no_data_element", listings: [], cursors: [] };
  }

  let raw;
  try {
    raw = JSON.parse(scriptEl.text());
  } catch {
    return { status, blocked: true, reason: "json_parse_error", listings: [], cursors: [] };
  }

  const results = raw?.niobeClientData?.[0]?.[1]?.data?.presentation?.staysSearch?.results;
  if (!results) {
    return { status, blocked: true, reason: "path_not_found", listings: [], cursors: [] };
  }

  const listings = (results.searchResults || []).map((r) => {
    const id = atob(r.listing?.id || r.demandStayListing?.id || "").split(":")[1] || "?";
    const nameRaw = r.listing?.name || r.demandStayListing?.description?.name;
    const name = nameRaw?.localizedStringWithTranslationPreference
      || (typeof nameRaw === "string" ? nameRaw : "?");
    const price =
      r.pricingQuote?.structuredStayDisplayPrice?.primaryLine?.price ||
      r.structuredDisplayPrice?.primaryLine?.accessibilityLabel || "";
    const rating = r.avgRatingA11yLabel || "";
    return { id, name, price, rating, url: `${BASE_URL}/rooms/${id}` };
  });

  const cursors = results.paginationInfo?.pageCursors || [];

  return { status, blocked: false, listings, cursors, htmlSize: html.length };
}

// ── MAIN ───────────────────────────────────────────────────────────────────
console.log("=".repeat(65));
console.log("  📊 STRESS TEST — Límites de volumen de Airbnb Scraping");
console.log("=".repeat(65));
console.log(`  📍 Ubicación : ${LOCATION}`);
console.log(`  📅 Fechas    : ${CHECKIN} → ${CHECKOUT}`);
console.log(`  ⏱️  Delay      : ${DELAY_MS}ms entre páginas`);
console.log(`  📄 Max páginas: ${MAX_PAGES}`);
console.log("=".repeat(65));

// Paso 1: Geocodificar
process.stdout.write("\n📍 Geocodificando... ");
const coords = await geocodeLocation(LOCATION);
console.log(coords ? "✅ OK" : "⚠️  sin bounding box (continuamos igual)");

// Paso 2: Construir URL base
const slug = LOCATION.replace(/,\s*/g, "--").replace(/\s+/g, "-");
const baseUrl = new URL(`${BASE_URL}/s/${encodeURIComponent(slug)}/homes`);
if (coords) {
  baseUrl.searchParams.set("ne_lat", coords.ne_lat);
  baseUrl.searchParams.set("ne_lng", coords.ne_lng);
  baseUrl.searchParams.set("sw_lat", coords.sw_lat);
  baseUrl.searchParams.set("sw_lng", coords.sw_lng);
}
baseUrl.searchParams.set("checkin",  CHECKIN);
baseUrl.searchParams.set("checkout", CHECKOUT);
baseUrl.searchParams.set("adults",   ADULTS.toString());

// Paso 3: Iterar páginas
const allListings = [];
const pageLog = [];
let cursors = [];
let pagesAttempted = 0;
let pagesSuccessful = 0;
let blocked = false;

const startTime = Date.now();

for (let page = 0; page < MAX_PAGES; page++) {
  const cursor = page === 0 ? null : cursors[page];
  if (page > 0 && !cursor) {
    console.log(`\n  ℹ️  No hay cursor para página ${page + 1}. Fin de paginación.`);
    break;
  }

  process.stdout.write(`\n  Página ${String(page + 1).padStart(2)} ${bar(page, MAX_PAGES)} `);
  pagesAttempted++;

  const t0 = Date.now();
  const result = await fetchPage(baseUrl.toString(), cursor);
  const elapsed = Date.now() - t0;

  if (result.blocked) {
    console.log(`❌ BLOQUEADO — ${result.reason || `HTTP ${result.status}`}`);
    blocked = true;
    pageLog.push({ page: page + 1, blocked: true, reason: result.reason || result.status });
    break;
  }

  allListings.push(...result.listings);
  if (page === 0) cursors = result.cursors;

  console.log(`✅ ${result.listings.length} listings | ${elapsed}ms | HTML: ${(result.htmlSize / 1024).toFixed(0)}KB`);
  pageLog.push({
    page: page + 1,
    listings: result.listings.length,
    elapsedMs: elapsed,
    htmlSizeKB: Math.round(result.htmlSize / 1024),
    blocked: false,
  });
  pagesSuccessful++;

  if (page < MAX_PAGES - 1 && cursors[page + 1]) {
    process.stdout.write(`  ⏳ Esperando ${DELAY_MS}ms...`);
    await sleep(DELAY_MS);
  }
}

const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);

// Paso 4: Resumen
const uniqueIds = new Set(allListings.map((l) => l.id));
const duplicates = allListings.length - uniqueIds.size;

console.log("\n\n" + "=".repeat(65));
console.log("  📊 RESULTADOS DEL STRESS TEST");
console.log("=".repeat(65));
console.log(`  ✅ Páginas exitosas    : ${pagesSuccessful} / ${pagesAttempted}`);
console.log(`  🏠 Listings totales    : ${allListings.length}`);
console.log(`  🔑 Listings únicos     : ${uniqueIds.size}`);
console.log(`  🔁 Duplicados          : ${duplicates}`);
console.log(`  🚧 ¿Bloqueado?         : ${blocked ? "SÍ ❌" : "NO ✅"}`);
console.log(`  ⏱️  Tiempo total        : ${totalTime}s`);
console.log(`  📏 Cursores disponibles: ${cursors.length}`);
console.log(`  📈 Proyección total*   : ~${cursors.length * (allListings.length / Math.max(pagesSuccessful, 1))} listings`);
console.log(`     *Si todas las páginas restantes devuelven el mismo volumen`);

// Guardar resultados
const output = {
  config: { location: LOCATION, checkin: CHECKIN, checkout: CHECKOUT, adults: ADULTS, delayMs: DELAY_MS },
  summary: {
    pagesAttempted, pagesSuccessful, totalListings: allListings.length,
    uniqueListings: uniqueIds.size, duplicates, blocked, totalTimeSeconds: parseFloat(totalTime),
    availableCursors: cursors.length,
    projectedTotal: Math.round(cursors.length * (allListings.length / Math.max(pagesSuccessful, 1))),
  },
  pageLog,
  listings: [...uniqueIds].map((id) => allListings.find((l) => l.id === id)),
};

writeFileSync("stress-results.json", JSON.stringify(output, null, 2), "utf-8");
console.log(`\n  💾 Guardado en: stress-results.json`);
console.log("=".repeat(65) + "\n");
