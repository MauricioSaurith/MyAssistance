/**
 * test-live.js
 * Script de prueba para obtener datos reales de Airbnb.
 * Ejecutar: node test-live.js
 * Resultados guardados en: resultados-airbnb.json
 */

import fetch from "node-fetch";
import * as cheerio from "cheerio";
import { writeFileSync } from "fs";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const BASE_URL = "https://www.airbnb.com";

// ── CONFIGURACIÓN DE BÚSQUEDA ──────────────────────────────────────────────
const SEARCH_CONFIG = {
  location: "Cartagena, Colombia",
  checkin:  "2025-08-10",
  checkout: "2025-08-15",
  adults:   2,
};
// ──────────────────────────────────────────────────────────────────────────

async function geocodeLocation(location) {
  console.log(`\n📍 Geocodificando: "${location}"...`);
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(location)}&limit=5`;
    const res = await fetch(url, {
      headers: { "User-Agent": "mcp-server-airbnb/test" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const feature = data?.features?.[0];
    if (!feature?.properties?.extent) return null;
    const [sw_lng, ne_lat, ne_lng, sw_lat] = feature.properties.extent;
    const pad = (n) => (n * 1.25).toFixed(7);
    return {
      ne_lat: ne_lat.toFixed(7),
      ne_lng: ne_lng.toFixed(7),
      sw_lat: sw_lat.toFixed(7),
      sw_lng: sw_lng.toFixed(7),
    };
  } catch (e) {
    console.warn("  ⚠️  Geocoding falló:", e.message);
    return null;
  }
}

function cleanNulls(obj) {
  if (Array.isArray(obj)) return obj.map(cleanNulls).filter((v) => v != null);
  if (obj && typeof obj === "object") {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v != null)
        .map(([k, v]) => [k, cleanNulls(v)])
    );
  }
  return obj;
}

async function searchListings(config) {
  const { location, checkin, checkout, adults } = config;

  // Construir URL
  const slug = location.replace(/,\s*/g, "--").replace(/\s+/g, "-");
  const url = new URL(`${BASE_URL}/s/${encodeURIComponent(slug)}/homes`);

  // Añadir geocoding
  const coords = await geocodeLocation(location);
  if (coords) {
    url.searchParams.set("ne_lat", coords.ne_lat);
    url.searchParams.set("ne_lng", coords.ne_lng);
    url.searchParams.set("sw_lat", coords.sw_lat);
    url.searchParams.set("sw_lng", coords.sw_lng);
    console.log("  ✅ Bounding box obtenido");
  }

  if (checkin)  url.searchParams.set("checkin", checkin);
  if (checkout) url.searchParams.set("checkout", checkout);
  if (adults)   url.searchParams.set("adults", adults.toString());

  console.log(`\n🔎 Buscando en Airbnb...`);
  console.log(`   URL: ${url.toString()}\n`);

  const res = await fetch(url.toString(), {
    headers: {
      "User-Agent": USER_AGENT,
      "Accept-Language": "en-US,en;q=0.9",
      Accept: "text/html,application/xhtml+xml",
      "Cache-Control": "no-cache",
    },
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);

  const html = await res.text();
  const $ = cheerio.load(html);
  const scriptEl = $("#data-deferred-state-0").first();
  if (!scriptEl.length) throw new Error("No se encontró el elemento de datos en la página");

  const raw = JSON.parse(scriptEl.text());
  const results =
    raw.niobeClientData[0][1].data.presentation.staysSearch.results;

  // Mapear resultados a formato limpio
  const listings = results.searchResults.map((r) => {
    const id = atob(r.listing?.id || r.demandStayListing?.id || "").split(":")[1] || "?";
    const nameRaw = r.listing?.name || r.demandStayListing?.description?.name;
    const name = nameRaw?.localizedStringWithTranslationPreference
      || (typeof nameRaw === "string" ? nameRaw : "Sin nombre");
    const city = r.listing?.city || "";
    const roomType = r.listing?.roomType || "";
    const price =
      r.pricingQuote?.structuredStayDisplayPrice?.primaryLine?.price ||
      r.structuredDisplayPrice?.primaryLine?.accessibilityLabel ||
      "Precio no disponible";
    const rating = r.avgRatingA11yLabel || r.listing?.avgRatingLocalized || "";
    const url = `${BASE_URL}/rooms/${id}`;

    return cleanNulls({ id, name, city, roomType, price, rating, url });
  });

  return {
    meta: {
      busqueda: location,
      checkin,
      checkout,
      adultos: adults,
      fechaConsulta: new Date().toISOString(),
      searchUrl: url.toString(),
    },
    totalResultados: listings.length,
    paginacion: results.paginationInfo,
    listings,
  };
}

// ── MAIN ───────────────────────────────────────────────────────────────────
console.log("=".repeat(60));
console.log("  🏠 TEST DE CONEXIÓN — mcp-server-airbnb");
console.log("=".repeat(60));

try {
  const data = await searchListings(SEARCH_CONFIG);

  // Guardar JSON
  const outputFile = "resultados-airbnb.json";
  writeFileSync(outputFile, JSON.stringify(data, null, 2), "utf-8");

  // Mostrar resumen en consola
  console.log("\n" + "=".repeat(60));
  console.log(`✅ ÉXITO — Se obtuvieron ${data.totalResultados} listings`);
  console.log("=".repeat(60));
  console.log(`\n📄 Resultados guardados en: ${outputFile}\n`);
  console.log("📋 PRIMEROS 5 LISTINGS:");
  console.log("-".repeat(60));

  data.listings.slice(0, 5).forEach((l, i) => {
    console.log(`\n[${i + 1}] ${l.name}`);
    if (l.city)     console.log(`    📌 Ciudad:  ${l.city}`);
    if (l.roomType) console.log(`    🏠 Tipo:    ${l.roomType}`);
    if (l.price)    console.log(`    💰 Precio:  ${l.price}`);
    if (l.rating)   console.log(`    ⭐ Rating:  ${l.rating}`);
    console.log(`    🔗 URL:     ${l.url}`);
  });

  console.log("\n" + "=".repeat(60));
  console.log(`📁 Archivo JSON completo: resultados-airbnb.json`);
  console.log("=".repeat(60) + "\n");

} catch (err) {
  console.error("\n❌ ERROR:", err.message);
  process.exit(1);
}
