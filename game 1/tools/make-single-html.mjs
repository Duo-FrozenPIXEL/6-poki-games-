// Packt den Vite-Build (dist/) in EINE selbstständige HTML-Datei:
// JS, CSS, Favicon, alle Modelle (public/models) und UI-Grafiken (public/ui) werden eingebettet.
// Aufruf: npm run build:single  ->  dist-single/lawnmower-simulator.html
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, extname, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const MIME = {
  '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
};
const dataUri = (file) => `data:${MIME[extname(file)] ?? 'application/octet-stream'};base64,${readFileSync(file).toString('base64')}`;

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// Laufzeit-Assets (werden über assetUrl() aufgelöst)
const assets = {};
for (const dir of ['models', 'ui', 'audio']) {
  try {
    for (const f of walk(join(dist, dir))) {
      if (f.endsWith('.DS_Store')) continue;
      assets[relative(dist, f).split('\\').join('/')] = dataUri(f);
    }
  } catch { /* Ordner existiert nicht */ }
}

let html = readFileSync(join(dist, 'index.html'), 'utf8');
const cssLinks = [...html.matchAll(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/g)];
const jsTags = [...html.matchAll(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/g)];
if (jsTags.length !== 1) throw new Error(`Erwarte genau 1 Modul-Script, gefunden: ${jsTags.length}`);

for (const m of cssLinks) html = html.replace(m[0], () => `<style>${readFileSync(join(dist, m[1]), 'utf8')}</style>`);
html = html.replace(/<link rel="modulepreload"[^>]*>/g, '');
html = html.replace(/<link rel="(icon|apple-touch-icon)"([^>]*)href="\.\/([^"]+)"/g, (_, rel, mid, f) => `<link rel="${rel}"${mid}href="${dataUri(join(dist, f))}"`);

const js = readFileSync(join(dist, jsTags[0][1]), 'utf8').replace(/<\/script/gi, '<\\/script');
const table = `<script>window.__INLINE_ASSETS=${JSON.stringify(assets)};</script>`;
html = html.replace(jsTags[0][0], () => '');
html = html.replace('</body>', () => `${table}\n<script type="module">${js}</script>\n</body>`);

mkdirSync(join(root, 'dist-single'), { recursive: true });
const out = join(root, 'dist-single', 'lawnmower-simulator.html');
writeFileSync(out, html);
console.log(`${relative(root, out)}: ${(html.length / 1048576).toFixed(1)} MB, ${Object.keys(assets).length} Assets eingebettet`);
