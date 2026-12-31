import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(import.meta.url);
const root = dirname(dirname(here));
const site = join(root, "pages", "site");
const origin = "https://envitecanario.es";
const digest = data => createHash("sha256").update(data).digest("hex");
const templates = new Map([
  ["informacion-legal/index.html", ["Titular", "NIF", "Domicilio"]],
  ["privacidad/index.html", ["Titular", "NIF", "Domicilio"]],
  ["cookies/index.html", ["Titular"]],
]);

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

export function checkDomain(env = process.env) {
  requireThat(!env.NEXT_PUBLIC_BASE_PATH, "Pages requiere la raiz del dominio");
  const domain = env.NEXT_PUBLIC_CUSTOM_DOMAIN;
  requireThat((domain === "envitecanario.es" || (!domain && env.GITHUB_ACTIONS !== "true")) &&
    (!env.NEXT_PUBLIC_SITE_URL || env.NEXT_PUBLIC_SITE_URL === origin),
    "Dominio ausente en CI o distinto del aprobado");
}

function regular(path, directory = false) {
  const stat = lstatSync(path);
  requireThat(!stat.isSymbolicLink() && (directory ? stat.isDirectory() : stat.isFile() && stat.nlink === 1),
    "Se requiere un directorio o archivo regular sin enlaces");
  return stat;
}

function read(path) {
  regular(path);
  return readFileSync(path);
}

export function parseInventory(raw, checksum) {
  requireThat(/^[a-f0-9]{64}\n?$/.test(checksum) && digest(raw) === checksum.trim(),
    "Huella incorrecta del inventario de distribucion");
  const document = JSON.parse(raw.toString("utf8"));
  requireThat(document?.version === 1 && Array.isArray(document.files) && document.files.length === 90,
    "Inventario incompleto");
  const entries = Object.create(null);
  let previous = "";
  const lower = new Set();
  for (const { path, bytes, sha256 } of document.files) {
    requireThat(typeof path === "string" && path.length <= 240 && path > previous &&
      path.split("/").every(part => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(part) &&
        !part.endsWith(".") && !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part)) &&
      !lower.has(path.toLowerCase()), "Ruta no valida, desordenada o duplicada");
    requireThat(!/(?:^|\/)(?:betas?|demos?|__next[^/]*|node_modules|scripts|tests)(?:\/|$)/i.test(path) &&
      (/\.(?:html|css|js|json|wasm|bin|frag|png|webp|otf|ttf|woff2|txt)$/.test(path) ||
        path === "app/assets/NOTICES"), "Tipo o ruta fuera del contrato");
    requireThat(Number.isSafeInteger(bytes) && bytes > 0 && typeof sha256 === "string" &&
      /^[a-f0-9]{64}$/.test(sha256), "Tamano o huella no validos");
    lower.add(path.toLowerCase());
    previous = path;
    entries[path] = Object.freeze({ bytes, sha256 });
  }
  // Una unica serializacion excluye campos extra, claves duplicadas y metadatos de origen.
  const files = Object.entries(entries).map(([path, value]) => ({ path, ...value }));
  requireThat(raw.equals(Buffer.from(JSON.stringify({ version: 1, files }) + "\n")),
    "El inventario debe ser canonico y minimo");
  for (const [prefix, count] of [["app/", 38], ["avisos/", 5], ["webapp/", 1]]) {
    requireThat(files.filter(f => f.path.startsWith(prefix)).length === count, "Recuento de ruta incorrecto");
  }
  for (const path of ["index.html", "app/index.html", "app/main.dart.js", "webapp/index.html",
    "como-jugar/index.html", "avisos/index.html", ...templates.keys()]) {
    requireThat(Object.hasOwn(entries, path), "Falta una entrada obligatoria");
  }
  return Object.freeze(entries);
}

regular(join(root, "pages"), true);
export const inventory = parseInventory(read(join(root, "pages", "inventory.json")),
  read(join(root, "pages", "inventory.sha256")).toString("utf8"));
const paths = Object.keys(inventory);
const directories = new Set();
for (const path of paths) {
  const parts = path.split("/");
  for (let i = 1; i < parts.length; i++) directories.add(parts.slice(0, i).join("/"));
}

function checkTree(base, prefix = "") {
  regular(base, true);
  let count = 0;
  for (const name of readdirSync(base)) {
    const relative = prefix + name;
    const full = join(base, name);
    if (directories.has(relative)) {
      count += checkTree(full, relative + "/");
    } else {
      requireThat(Object.hasOwn(inventory, relative), "Entrada no permitida, incluso si esta oculta");
      regular(full);
      count++;
    }
  }
  if (!prefix) requireThat(count === paths.length, "Arbol incompleto");
  return count;
}

function publicFields() {
  const directory = join(root, "app", "informacion-legal");
  regular(join(root, "app"), true);
  regular(directory, true);
  const text = read(join(directory, "page.tsx")).toString("utf8");
  const fields = new Map();
  for (const [, key, value] of text.matchAll(/<strong>(Titular|NIF|Domicilio):<\/strong> ([^<>\r\n]+)\.<\/p>/g)) {
    requireThat(!fields.has(key) && value === value.trim(), "Campo legal ambiguo");
    fields.set(key, value);
  }
  requireThat(fields.size === 3, "Formato legal distinto: revisar sin imprimir valores");
  return fields;
}

function render(path, data, fields) {
  const expected = templates.get(path);
  if (!expected) return data;
  let html = data.toString("utf8");
  for (const [key, value] of fields) {
    const token = "{{PUBLIC_" + key.toUpperCase() + "}}";
    requireThat(!html.includes(value) && html.includes(token) === expected.includes(key),
      "Plantilla legal no minimizada o incompleta");
    html = html.replaceAll(token, () => value);
  }
  requireThat(!html.includes("{{PUBLIC_"), "Marcador legal sin resolver");
  return Buffer.from(html);
}

function checkBytes(path, data) {
  const expected = inventory[path];
  requireThat(data.length === expected.bytes && digest(data) === expected.sha256,
    "Diferencia de bytes en " + path);
}

function verifyDirectory(base) {
  checkTree(base);
  for (const path of paths) checkBytes(path, read(join(base, path)));
}

export function verify(target = "out") {
  requireThat(target === "out", "Solo se admite out");
  verifyDirectory(join(root, target));
}

function build() {
  checkDomain();
  checkTree(site);
  const fields = publicFields();
  const output = join(root, "out");
  const stage = join(root, ".pages-stage");
  const load = path => {
    const bytes = render(path, read(join(site, path)), fields);
    checkBytes(path, bytes);
    return bytes;
  };
  // No escribir nada hasta validar las 90 entradas, incluidas las tres plantillas.
  for (const path of paths) load(path);
  if (lstatSync(output, { throwIfNoEntry: false })) {
    verify();
    return;
  }
  mkdirSync(stage, { mode: 0o700 });
  for (const path of paths) {
    const destination = join(stage, path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, load(path), { flag: "wx" });
  }
  verifyDirectory(stage);
  requireThat(!lstatSync(output, { throwIfNoEntry: false }), "Destino ocupado");
  renameSync(stage, output);
  verify();
}

if (process.argv[1] && resolve(process.argv[1]) === here) {
  build();
  console.log("Pages: 90 archivos verificados");
}
