/**
 * diagnose.js
 * Diagnóstico: qué devuelve Airbnb exactamente cuando bloquea.
 * Ejecutar: node diagnose.js
 */

import fetch from "node-fetch";
import * as cheerio from "cheerio";
import { writeFileSync } from "fs";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const BASE_URL = "https://www.airbnb.com";

const url = `${BASE_URL}/s/Cartagena--Colombia/homes?checkin=2025-08-10&checkout=2025-08-15&adults=2`;

console.log("🔍 Inspeccionando respuesta de Airbnb...\n");

const res = await fetch(url, {
  headers: {
    "User-Agent": USER_AGENT,
    "Accept-Language": "en-US,en;q=0.9",
    "Accept": "text/html,application/xhtml+xml",
    "Cache-Control": "no-cache",
  },
});

console.log(`📡 HTTP Status    : ${res.status} ${res.statusText}`);
console.log(`📦 Content-Type   : ${res.headers.get("content-type")}`);
console.log(`📏 Content-Length : ${res.headers.get("content-length") || "(chunked)"}`);

const html = await res.text();
console.log(`📄 HTML recibido  : ${(html.length / 1024).toFixed(1)} KB`);

const $ = cheerio.load(html);

// Verificar elementos clave
const dataScript  = $("#data-deferred-state-0").length;
const captchaText = html.toLowerCase().includes("captcha");
const blockedText = html.toLowerCase().includes("blocked");
const sorryText   = html.toLowerCase().includes("something went wrong");
const titleTag    = $("title").text();
const h1          = $("h1").first().text();

console.log(`\n🔎 DIAGNÓSTICO:`);
console.log(`   <title>             : "${titleTag}"`);
console.log(`   <h1>                : "${h1}"`);
console.log(`   #data-deferred-state-0 existe: ${dataScript > 0 ? "✅ SÍ" : "❌ NO"}`);
console.log(`   Contiene "captcha"  : ${captchaText ? "⚠️  SÍ — bloqueado" : "✅ NO"}`);
console.log(`   Contiene "blocked"  : ${blockedText ? "⚠️  SÍ — bloqueado" : "✅ NO"}`);
console.log(`   Contiene error msg  : ${sorryText   ? "⚠️  SÍ" : "✅ NO"}`);

// Guardar primeros 3KB del HTML para inspeccion manual
writeFileSync("diagnose-output.html", html.slice(0, 4000), "utf-8");
console.log(`\n💾 Primeros 4KB del HTML guardados en: diagnose-output.html`);
