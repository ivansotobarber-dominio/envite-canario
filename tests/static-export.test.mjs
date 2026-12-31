import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { lstatSync, readFileSync } from "node:fs";
import test from "node:test";
import { inventory, verify, checkDomain, parseInventory } from "../scripts/pages.mjs";

const read = path => readFileSync(new URL("../out/" + path, import.meta.url), "utf8");
const html = route => read(route.slice(1) + "index.html");
const paths = Object.keys(inventory);
const pages = paths.filter(p => p.endsWith(".html"));
function contains(text, ...items) {
  for (const item of items) assert.ok(text.includes(item), "missing " + item);
}
function links(text, ...routes) {
  for (const route of routes) contains(text, 'href="' + route + '"');
}

test("reject inventory drift even with a recalculated sidecar", () => {
  const files = paths.map(path => ({ path, ...inventory[path] }));
  const encode = list => Buffer.from(JSON.stringify({ version: 1, files: list }) + "\n");
  const checksum = data => createHash("sha256").update(data).digest("hex");
  const raw = encode(files);
  assert.throws(() => parseInventory(raw, "0".repeat(64)));
  for (const list of [
    files.slice(1), [...files, files[0]], [files[0], ...files.slice(0, -1)],
    ...["../index.html", "/app/index.html", "betas/lucha/index.html", "images/source.map",
      "app/.hidden", "app\\index.html", "scripts/internal.js"].map(path =>
      [{ ...files[0], path }, ...files.slice(1)].sort((a, b) => a.path < b.path ? -1 : 1)),
    [{ ...files[0], extra: true }, ...files.slice(1)],
    [{ ...files[0], sha256: "invalid" }, ...files.slice(1)],
  ]) {
    const data = encode(list);
    assert.throws(() => parseInventory(data, checksum(data)));
  }
});

test("exact artifact including hidden files, no generated aliases or domain overrides", () => {
  verify("out");
  assert.equal(paths.length, 90);
  assert.equal(paths.filter(p => p.startsWith("app/")).length, 38);
  assert.equal(paths.filter(p => p.startsWith("avisos/")).length, 5);
  for (const p of paths) {
    assert.doesNotMatch(p, /(^|\/)(?:[.]|__next|betas?\/|demos?\/|torneos\/|clasificacion\/|noticias\/|CNAME$|robots\.txt$|sitemap\.xml$|llms\.txt$)|\.(?:map|tsx?|mjs|dart)$/i);
    if (p.startsWith("_next/")) assert.match(p, /^_next\/static\/chunks\/[\w-]+\.css$/);
  }
  checkDomain();
  checkDomain({ GITHUB_ACTIONS: "true", NEXT_PUBLIC_CUSTOM_DOMAIN: "envitecanario.es" });
  assert.throws(() => checkDomain({ NEXT_PUBLIC_SITE_URL: "https://wrong.example" }));
  assert.throws(() => checkDomain({ NEXT_PUBLIC_BASE_PATH: "/other" }));
  assert.throws(() => checkDomain({ NEXT_PUBLIC_CUSTOM_DOMAIN: "wrong.example" }));
  assert.throws(() => checkDomain({ GITHUB_ACTIONS: "true" }));
});

test("cinematic portal, only one playable destination and three previews", () => {
  const home = html("/");
  contains(home, "La cultura que no se practica se pierde, la que se adapta permanece",
    "Beta individual contra IA", "Jugar al Envite Canario", "Explorar",
    "portal-atlantico-teide-v1.webp", "portal-caldera-teide-v1.webp",
    "<picture", 'aria-label="Pausar animación"', 'src="/teide-3d.js"', 'src="/portada.js"');
  assert.match(home, /<h1><img[^>]+src="\/images\/juegos-canarios-logo\.png"[^>]+alt="Juegos Canarios"/);
  assert.match(home, /<canvas[^>]+aria-hidden="true"/);
  assert.doesNotMatch(home, /<header\b|class="site-header"/);
  links(home, "/app/", "/como-jugar/", "/explorar/");
  const previews = home.match(/<section aria-label="Próximos juegos">([\s\S]+?)<\/section>/)[1];
  contains(previews, "Lucha Canaria", "Bola Canaria", "Salto del Pastor");
  assert.equal(previews.match(/En desarrollo/g)?.length, 3);
  assert.doesNotMatch(previews, /<(?:a|button)\b|onclick|href=/i);
});

test("individual app and one-way legacy redirect", () => {
  const app = html("/app/");
  contains(app, '<base href="/app/">', 'src="flutter_bootstrap.js"', 'href="manifest.json"');
  links(app, "/como-jugar/", "/avisos/licencias.html", "/cookies/#borrado");
  assert.doesNotMatch(app, /\/webapp\//i);
  contains(read("app/flutter_bootstrap.js"), "main.dart.js");
  for (const path of ["app/canvaskit/canvaskit.wasm", "app/canvaskit/chromium/canvaskit.wasm"]) {
    assert.ok(paths.includes(path));
  }
  const manifest = JSON.parse(read("app/manifest.json"));
  assert.equal(manifest.name, "Envite Canario Beta");
  assert.equal(manifest.start_url, "/app/");
  assert.equal(manifest.scope, "/app/");
  assert.equal(manifest.icons.length, 4);
  for (const icon of manifest.icons) assert.ok(paths.includes("app/" + icon.src));
  assert.deepEqual(paths.filter(p => p.startsWith("webapp/")), ["webapp/index.html"]);
  const redirect = html("/webapp/");
  contains(redirect, "location.replace('/app/' + anchor)", 'content="0;url=/app/"', 'rel="canonical" href="/app/"');
  links(redirect, "/app/");
  assert.doesNotMatch(redirect, /location\.search|flutter|<script\s+src=/i);
  assert.deepEqual(paths.filter(p => p.endsWith("main.dart.js")), ["app/main.dart.js"]);
});

test("metadata matches this artifact, not a crawlability claim", () => {
  for (const route of ["/", "/app/"]) {
    const doc = html(route);
    const url = "https://envitecanario.es" + route;
    const title = route === "/" ? "Juegos Canarios | Envite Canario" : "Envite Canario | Beta individual contra IA";
    contains(doc, 'rel="canonical" href="' + url + '"', 'property="og:url" content="' + url + '"',
      'property="og:title" content="' + title + '"', 'name="twitter:title" content="' + title + '"',
      'name="twitter:card" content="summary"', 'name="robots" content="index,follow"');
    const description = doc.match(/property="og:description" content="([^"]+)"/)?.[1];
    assert.match(description, /beta individual contra IA/i);
    contains(doc, 'name="twitter:description" content="' + description + '"');
    if (route === "/") {
      const image = "https://envitecanario.es/images/juegos-canarios-logo.png";
      contains(doc, 'property="og:image" content="' + image + '"', 'name="twitter:image" content="' + image + '"');
    } else {
      assert.doesNotMatch(doc, /(?:property="og:image|name="twitter:image)/i);
      contains(doc, 'rel="apple-touch-icon" href="icons/Icon-192.png"');
    }
  }
});

test("guide, culture, shop, social and sources remain reachable", () => {
  for (const [route, text] of Object.entries({
    explorar: "La próxima mano es nuestra", tienda: "Baraja Envite Canario",
    "tienda/baraja-envite-canario": "Diseño y prototipo", "como-jugar": "Cómo jugar",
    "normas-y-variantes": "6 contra 6", glosario: "Glosario", historia: "procedencia exacta no está demostrada",
    juegos: "Wiki de Juegos Canarios", "juegos/envite-canario": "Fuentes y límites",
    "juegos-canarios": "Juegos Canarios", fuentes: "Fuentes", contacto: "Hablemos de Envite"
  })) {
    const doc = html("/" + route + "/");
    contains(doc, text);
    assert.ok(!/\.{3}|…/.test(doc.replace(/<[^>]*>/g, "")), route);
  }
  const explorer = html("/explorar/");
  contains(explorer, "/_next/", "envite-hero.webp");
  links(explorer, "/redes-sociales/");
  for (const slug of ["lucha-canaria", "bola-canaria"]) links(explorer, "/juegos/" + slug + "/");
  for (const social of [explorer, html("/redes-sociales/")]) {
    links(social, "https://www.instagram.com/juegos_canarios/", "https://www.youtube.com/@juegoscanarios",
      "https://www.linkedin.com/company/juegos-canarios/");
  }
  links(html("/como-jugar/"), "/app/");
  assert.match(html("/como-jugar/"), /variante de esta beta/i);
  for (const slug of ["lucha-canaria", "bola-canaria", "salto-del-pastor", "juego-del-palo-canario", "envite-canario"]) {
    const route = "/juegos/" + slug + "/";
    links(html("/juegos/"), route);
    contains(html(route), "Fuentes y límites");
    if (slug !== "envite-canario") assert.doesNotMatch(html(route), /Jugar a la beta/i);
  }
});

test("legal information, notices, attribution and deletion", () => {
  for (const route of ["/", "/app/"]) links(html(route), "/privacidad/", "/cookies/", "/informacion-legal/", "/avisos/");
  contains(html("/privacidad/"), "Privacidad", "Responsable:");
  contains(html("/informacion-legal/"), "Información legal", "Titular:");
  contains(html("/cookies/"), 'id="borrado"', "Cómo borrar los datos");
  links(html("/avisos/"), "/avisos/NOTICES.txt", "/avisos/licencias.html", "/avisos/remapeo.html", "/avisos/recursos.html");
  for (const path of ["avisos/NOTICES.txt", "app/assets/NOTICES"]) assert.ok(read(path).length > 1000);
});

test("static local links, resources and fragments resolve without Next routing", () => {
  const origin = "https://envitecanario.es";
  const anchors = new Map(pages.map(p => [p, new Set(Array.from(read(p).matchAll(/\sid="([^"]+)"/g), m => m[1]))]));
  const problems = new Set();
  for (const p of pages) {
    const doc = read(p);
    assert.ok(!/\/(?:betas|webapp|demos)\/|Jugar a la beta|(?:envite-(?:icon|hero|table|tournament-harbour-v01|community-guachinche-v01|shop-collection-v01)\.png)/i.test(doc), p);
    for (const [, attr, raw] of doc.matchAll(/\s(href|src|srcset)=["']([^"']+)["']/gi)) {
      const values = attr === "srcset" ? raw.split(",").map(v => v.trim().split(/\s+/)[0]) : [raw];
      for (const value of values) {
        const url = new URL(value, origin + "/" + p);
        if (url.origin !== origin) {
          assert.ok(attr === "href" && ["https:", "http:", "mailto:"].includes(url.protocol), p);
          continue;
        }
        const local = url.pathname.slice(1);
        const target = local + (url.pathname.endsWith("/") ? "index.html" : "");
        if (!paths.includes(target) || (url.hash && !anchors.get(target)?.has(decodeURIComponent(url.hash.slice(1))))) {
          problems.add(p + " -> unresolved resource or fragment");
        }
      }
    }
  }
  assert.deepEqual([...problems], []);
  for (const path of paths.filter(p => p.endsWith(".js") || p.endsWith(".html"))) {
    assert.ok(!/(?:[a-z]:[\\/]+users[\\/]|\/Users\/|BEGIN [A-Z ]*PRIVATE KEY|github_pat_|ghp_[A-Za-z0-9]{30})/i.test(read(path)), path);
  }
});

test("all distributed CSS assets are local and present", () => {
  for (const p of paths.filter(path => path.endsWith(".css"))) {
    const css = read(p);
    for (const [, value] of css.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/gi)) {
      if (/^(?:data:|#)/i.test(value)) continue;
      const url = new URL(value, "https://envitecanario.es/" + p);
      assert.ok(url.origin === "https://envitecanario.es" && paths.includes(url.pathname.slice(1)), p);
    }
  }
});

test("responsive navigation, social states and touch targets", () => {
  for (const css of [readFileSync(new URL("../app/globals.css", import.meta.url), "utf8"),
    paths.filter(p => p.endsWith(".css")).map(read).join("\n")]) {
    for (const name of ["nav-menu", "footer-directory", "social-network-grid", "skip-link"]) {
      assert.match(css, new RegExp("\\." + name + "\\s*\\{"));
    }
    assert.match(css, /min-height:\s*44px/i);
    assert.match(css, /envite-welcome\.webp/i);
    assert.doesNotMatch(css, /envite-(?:hero|welcome|community-guachinche-v01)\.png/i);
  }
});

test("only landing and app switch their existing robots directive; legacy remains noindex", () => {
  for (const [route, expected] of [["/", "index,follow"], ["/app/", "index,follow"], ["/webapp/", "noindex,nofollow"]]) {
    const directives = html(route).match(/<meta\b[^>]*\bname=["']robots["'][^>]*>/gi) ?? [];
    assert.deepEqual(directives, ['<meta name="robots" content="' + expected + '">']);
  }
  assert.ok(!paths.includes("robots.txt"));
  assert.ok(!html("/app/").includes("location.replace('/webapp/"));
});

for (const route of ["/betas/lucha-canaria/encuentro.html", "/betas/bola-canaria/",
  "/betas/bola-canaria/index.html", "/betas/lucha-canaria/", "/betas/salto-del-pastor/",
  "/betas/", "/webapp/main.dart.js", "/webapp/manifest.json", "/robots.txt"]) {
  test("physically excluded: " + route, () => {
    const target = new URL("../out" + route, import.meta.url);
    assert.throws(() => lstatSync(target), { code: "ENOENT" });
    assert.ok(!paths.includes(route.slice(1)));
  });
}
