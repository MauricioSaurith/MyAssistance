import fetch from "node-fetch";
import * as cheerio from "cheerio";
import { writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const BASE_URL = "https://www.airbnb.com";

// ── CONFIGURACIÓN ──────────────────────────────────────────────────────────
const CITIES = [
  "Medellín, Colombia",
  "Cartagena, Colombia",
  "Santa Marta, Colombia",
  "Bogotá, Colombia",
  "Barranquilla, Colombia"
];
const CHECKIN    = "2025-08-10";
const CHECKOUT   = "2025-08-15";
const ADULTS     = 2;
const DELAY_MS   = 2000;   // espera entre páginas (ms)
const MAX_PAGES  = 15;     // cuántas páginas intentar como máximo
const OUTPUT_DIR = join("..", "data", "airbnb");
// ──────────────────────────────────────────────────────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function geocodeLocation(location) {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(location)}&limit=5`;
  const res = await fetch(url, { headers: { "User-Agent": "airbnb-scraper/1.0" } });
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

async function processCity(location) {
  console.log(`\n======================================================`);
  console.log(`📍 Procesando: ${location}`);
  console.log(`======================================================`);

  const coords = await geocodeLocation(location);
  console.log(coords ? "  ✅ Geocodificación OK" : "  ⚠️  Sin bounding box");

  const slug = location.replace(/,\s*/g, "--").replace(/\s+/g, "-");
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

  const allListings = [];
  let cursors = [];
  let blocked = false;

  for (let page = 0; page < MAX_PAGES; page++) {
    const cursor = page === 0 ? null : cursors[page];
    if (page > 0 && !cursor) {
      console.log(`  ℹ️  Fin de paginación en página ${page + 1}.`);
      break;
    }

    process.stdout.write(`  📄 Obteniendo página ${page + 1}... `);
    const result = await fetchPage(baseUrl.toString(), cursor);

    if (result.blocked) {
      console.log(`❌ BLOQUEADO (${result.reason})`);
      blocked = true;
      break;
    }

    allListings.push(...result.listings);
    if (page === 0) cursors = result.cursors;

    console.log(`✅ ${result.listings.length} listings`);

    if (page < MAX_PAGES - 1 && cursors[page + 1]) {
      await sleep(DELAY_MS);
    }
  }

  const uniqueIds = new Set(allListings.map((l) => l.id));
  const uniqueListings = [...uniqueIds].map((id) => allListings.find((l) => l.id === id));

  console.log(`\n  📊 Resultados para ${location}:`);
  console.log(`  🏠 Listings únicos: ${uniqueListings.length}`);
  console.log(`  🚧 Bloqueado: ${blocked ? "SÍ" : "NO"}`);

  // Guardar archivo
  if (!existsSync(OUTPUT_DIR)) {
    mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const fileName = slug.toLowerCase() + ".json";
  const filePath = join(OUTPUT_DIR, fileName);
  
  const output = {
    location,
    metadata: { checkin: CHECKIN, checkout: CHECKOUT, adults: ADULTS, total: uniqueListings.length, blocked },
    listings: uniqueListings
  };

  writeFileSync(filePath, JSON.stringify(output, null, 2), "utf-8");
  console.log(`  💾 Guardado en: ${filePath}\n`);
  
  return uniqueListings.length;
}

async function main() {
  console.log("Iniciando extracción masiva de Airbnb...");
  let totalListings = 0;
  
  for (const city of CITIES) {
    const count = await processCity(city);
    totalListings += count;
    // Esperar un poco más entre ciudades para evitar bloqueo
    console.log(`Esperando 5 segundos antes de la siguiente ciudad...`);
    await sleep(5000);
  }
  
  console.log(`\n🎉 Extracción finalizada. Total de listings obtenidos: ${totalListings}`);
}

main().catch(console.error);
