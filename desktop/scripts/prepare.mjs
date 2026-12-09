// Builds desktop/resources/ for electron-builder:
//   web/     standalone Next server (+ .next/static and public)
//   engine/  Python worker, config.py, requirements.txt and the YOLO weights
//   bin/     uv for the platform (installs the engine's Python on the first run)
//   licenses/  the license of the app and of what ships with it (THIRD-PARTY-NOTICES.md)
//
// Next is built in a clean copy of web/ (no data/ or .next/): besides being
// reproducible, Turbopack does not scan the videos in data/ (tens of GB).

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DESKTOP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(DESKTOP, "..");
const STAGING = path.join(DESKTOP, ".staging");
const RESOURCES = path.join(DESKTOP, "resources");
const WIN = process.platform === "win32";

// --web-only: only the Next server (used by `npm run production` in web/)
const WEB_ONLY = process.argv.includes("--web-only");

// uv version downloaded when there is none on the PATH (CI)
const UV_VERSION = "0.12.1";

function run(cmd, args, cwd) {
  console.log(`$ ${cmd} ${args.join(" ")}`);
  execFileSync(cmd, args, { cwd, stdio: "inherit", shell: WIN });
}

function copy(from, to, filter) {
  fs.cpSync(from, to, { recursive: true, filter, dereference: true });
}

// 1. Next server
const staging = path.join(STAGING, "web");
fs.rmSync(STAGING, { recursive: true, force: true });
const skip = new Set(["data", ".next", "node_modules", "tsconfig.tsbuildinfo", "evals"]);
copy(path.join(ROOT, "web"), staging, (src) => !skip.has(path.basename(src)) || path.dirname(src) !== path.join(ROOT, "web"));
run("npm", ["ci", "--no-audit", "--no-fund", "--prefer-offline"], staging);
run("npx", ["next", "build"], staging);

const web = path.join(RESOURCES, "web");
fs.rmSync(WEB_ONLY ? web : RESOURCES, { recursive: true, force: true });
copy(path.join(staging, ".next", "standalone"), web);
copy(path.join(staging, ".next", "static"), path.join(web, ".next", "static"));
if (fs.existsSync(path.join(staging, "public"))) copy(path.join(staging, "public"), path.join(web, "public"));

if (WEB_ONLY) {
  console.log(`\nserver ready in ${web}`);
  process.exit(0);
}

// 2. engine (what worker/ uses at run time). The bicycle fine-tune (best.pt,
// 6 MB) is in git; yolov8n.pt comes from Ultralytics when there is no copy at
// the root (BICYCLE_WEIGHTS_URL is still an alternative to the file)
const WEIGHTS = {
  "yolov8n.pt": "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n.pt",
  [path.join("runs", "ft_blur", "weights", "best.pt")]: process.env.BICYCLE_WEIGHTS_URL ?? process.env.PESOS_BICICLETAS_URL, // the old name keeps working
};
const engine = path.join(RESOURCES, "engine");
copy(path.join(ROOT, "worker"), path.join(engine, "worker"), (src) => !src.includes("__pycache__"));
// LICENSE and the notices go with the engine too: it is where the app reads
// them from (TRAFFIC_COUNTER_ROOT) to show in Settings → About
for (const f of ["config.py", "requirements.txt", "LICENSE", "THIRD-PARTY-NOTICES.md", ...Object.keys(WEIGHTS)]) {
  const from = path.join(ROOT, f);
  const to = path.join(engine, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (fs.existsSync(from)) fs.copyFileSync(from, to);
  else if (WEIGHTS[f]) {
    console.log(`downloading ${f}`);
    const r = await fetch(WEIGHTS[f]);
    if (!r.ok) throw new Error(`Could not download ${f}: HTTP ${r.status}`);
    fs.writeFileSync(to, Buffer.from(await r.arrayBuffer()));
  } else throw new Error(`${f} is missing at the repository root (or set BICYCLE_WEIGHTS_URL).`);
}

// 3. uv
const bin = path.join(RESOURCES, "bin");
fs.mkdirSync(bin, { recursive: true });
const uvName = WIN ? "uv.exe" : "uv";
let local = null;
try {
  local = execFileSync(WIN ? "where" : "which", ["uv"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split(/\r?\n/)[0].trim();
} catch {
  // no uv on the PATH: downloaded below
}
if (local && fs.existsSync(local) && !process.env.CI) {
  fs.copyFileSync(local, path.join(bin, uvName));
} else {
  const target = {
    "linux-x64": "x86_64-unknown-linux-gnu",
    "linux-arm64": "aarch64-unknown-linux-gnu",
    "darwin-x64": "x86_64-apple-darwin",
    "darwin-arm64": "aarch64-apple-darwin",
    "win32-x64": "x86_64-pc-windows-msvc",
  }[`${process.platform}-${process.arch}`];
  const ext = WIN ? "zip" : "tar.gz";
  const url = `https://github.com/astral-sh/uv/releases/download/${UV_VERSION}/uv-${target}.${ext}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "uv-"));
  const archive = path.join(tmp, `uv.${ext}`);
  console.log(`downloading ${url}`);
  fs.writeFileSync(archive, Buffer.from(await (await fetch(url)).arrayBuffer()));
  run("tar", ["-xf", archive, "-C", tmp], tmp);
  const found = fs.readdirSync(tmp, { recursive: true }).find((f) => path.basename(String(f)) === uvName);
  fs.copyFileSync(path.join(tmp, String(found)), path.join(bin, uvName));
}
if (!WIN) fs.chmodSync(path.join(bin, uvName), 0o755);

// 4. licenses: the installer hands other people's software to the user, and
// their licenses (MIT, Apache…) ask for the text to go along. Next's standalone
// output leaves the LICENSE files out of node_modules, so they come from the
// full install in the staging copy, for every production dependency. Electron's own come from electron-builder.
const licenses = path.join(RESOURCES, "licenses");
fs.mkdirSync(path.join(licenses, "npm"), { recursive: true });
for (const f of ["LICENSE", "THIRD-PARTY-NOTICES.md"]) fs.copyFileSync(path.join(ROOT, f), path.join(licenses, f));
copy(path.join(DESKTOP, "licenses", "uv"), path.join(licenses, "uv"));

/** Packages inside a node_modules folder, nested ones included (path relative to `base`). */
function packages(base, rel = "node_modules") {
  const dir = path.join(base, rel);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).flatMap((name) => {
    if (name.startsWith(".")) return [];
    const sub = path.join(rel, name);
    if (name.startsWith("@")) return fs.readdirSync(path.join(base, sub)).flatMap((n) => onePackage(base, path.join(sub, n)));
    return onePackage(base, sub);
  });
}
function onePackage(base, rel) {
  return [...(fs.existsSync(path.join(base, rel, "package.json")) ? [rel] : []), ...packages(base, path.join(rel, "node_modules"))];
}
const LICENSE_FILE = /^(licen[sc]e|copying|notice)([.-].*)?$/i;
const index = [];
const missing = [];
// every production dependency, not only what is left in the server's
// node_modules: next-intl and its own dependencies end up inside the bundles
let production = "";
try {
  production = execFileSync("npm", ["ls", "--omit=dev", "--all", "--parseable"], { cwd: staging, encoding: "utf8", shell: WIN, stdio: ["ignore", "pipe", "ignore"] });
} catch (e) {
  production = String(e.stdout ?? ""); // npm ls exits with 1 on a peer warning and still lists
}
const rels = new Set([
  ...packages(web),
  ...production.split(/\r?\n/).map((l) => path.relative(staging, l.trim())).filter((r) => r.startsWith("node_modules")),
]);
for (const rel of rels) {
  const from = fs.existsSync(path.join(staging, rel, "package.json")) ? path.join(staging, rel) : path.join(web, rel);
  if (!fs.existsSync(path.join(from, "package.json"))) continue;
  const pkg = JSON.parse(fs.readFileSync(path.join(from, "package.json"), "utf8"));
  const license = typeof pkg.license === "string" ? pkg.license : (pkg.license?.type ?? "see the package");
  const id = rel.split(path.sep).filter((p) => p !== "node_modules").join("__");
  const files = fs.readdirSync(from).filter((f) => LICENSE_FILE.test(f) && fs.statSync(path.join(from, f)).isFile());
  for (const f of files) fs.copyFileSync(path.join(from, f), path.join(licenses, "npm", `${id}.${f}`.replace(/\.(md|txt)$/i, "") + ".txt"));
  if (!files.length) missing.push(`${pkg.name}@${pkg.version}`);
  index.push(`${pkg.name}@${pkg.version} — ${license}${files.length ? "" : " (no license file in the package)"}`);
}
fs.writeFileSync(path.join(licenses, "npm", "INDEX.txt"), [...new Set(index)].sort().join("\n") + "\n");
console.log(`licenses: ${index.length} npm packages${missing.length ? `, without a license file: ${missing.join(", ")}` : ""}`);

console.log(`\nresources ready in ${RESOURCES}`);
