// Build Apple Silicon Native UXP plugin (.ccx) into dist/ for a version.
// Usage: node scripts/package-uxp.mjs <X.Y.Z | X.Y.Z-beta.N>
// Produces: dist/uxp/ (unpacked plugin for UXP Developer Tool),
//           dist/SCCTLM-Foto-AppleSilicon.ccx (+ .sha256).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { zipDirectory } from './zip-writer.mjs';
import { scanDir } from './scan-native.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = (process.argv[2] || '').replace(/^v/, '');
if (!/^\d+\.\d+\.\d+(-beta\.\d+)?$/.test(version)) {
  console.error('Usage: package-uxp.mjs <X.Y.Z | X.Y.Z-beta.N>');
  process.exit(2);
}
const manifestVersion = version.replace(/-beta\.\d+$/, '');

const dist = process.env.FOTO_OUT_DIR ? path.resolve(process.env.FOTO_OUT_DIR) : path.join(root, 'dist');
const uxpOut = path.join(dist, 'uxp');
fs.mkdirSync(dist, { recursive: true });
fs.rmSync(uxpOut, { recursive: true, force: true });

// 1. Copy UXP shell + ps/ batchPlay modules + icons
fs.cpSync(path.join(root, 'uxp'), uxpOut, { recursive: true });
fs.cpSync(path.join(root, 'src', 'icons'), path.join(uxpOut, 'icons'), { recursive: true });

// 2. Copy shared UI/assets from src/app/ (excluding CEP-only jsx/, loader.jsx and the Windows font scanner)
const appOut = path.join(uxpOut, 'app');
fs.cpSync(path.join(root, 'src', 'app'), appOut, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(path.join(root, 'src', 'app'), src).split(path.sep).join('/');
    if (rel === 'jsx' || rel.startsWith('jsx/') || rel === 'loader.jsx' || /\.exe$/i.test(rel)) return false;
    return true;
  }
});

// 3. Replace CSInterface.js inside the UXP WebView bundle with the UXP compatibility shim
fs.copyFileSync(path.join(root, 'uxp', 'webview-shim.js'), path.join(appOut, 'js', 'CSInterface.js'));
fs.rmSync(path.join(uxpOut, 'webview-shim.js'), { force: true });

// 4. Stamp version into uxp/manifest.json and app/version.json
const manifestFile = path.join(uxpOut, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
manifest.version = manifestVersion;
fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');

const versionFile = path.join(appOut, 'version.json');
const meta = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
meta.version = version;
fs.writeFileSync(versionFile, JSON.stringify(meta, null, 2) + '\n');

// 5. Rosetta guard: zero native binaries allowed
const offenders = scanDir(uxpOut);
if (offenders.length) {
  console.error('Native code found (Rosetta guard):\n' + offenders.join('\n'));
  process.exit(1);
}

const ccxName = 'SCCTLM-Foto-AppleSilicon.ccx';
const buf = zipDirectory(uxpOut);
const sha = crypto.createHash('sha256').update(buf).digest('hex');
fs.writeFileSync(path.join(dist, ccxName), buf);
fs.writeFileSync(path.join(dist, ccxName + '.sha256'), `${sha}  ${ccxName}\n`);
console.log(`${ccxName}  ${buf.length} bytes`);
