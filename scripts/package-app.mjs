// Build release artifacts into dist/ for a version.
// Usage: node scripts/package-app.mjs <X.Y.Z | X.Y.Z-beta.N>
// Produces: dist/ext/ (full extension), app-vX.Y.Z.zip (+ .sha256) for the updater,
//           foto-extension.zip (+ .sha256) for the installers.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { zipDirectory } from './zip-writer.mjs';
import { scanDir } from './scan-native.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = (process.argv[2] || '').replace(/^v/, '');
if (!/^\d+\.\d+\.\d+(-beta\.\d+)?$/.test(version)) { console.error('Usage: package-app.mjs <X.Y.Z | X.Y.Z-beta.N>'); process.exit(2); }
// The CEP manifest only takes a numeric version; the full string goes into version.json.
const manifestVersion = version.replace(/-beta\.\d+$/, '');

const dist = process.env.FOTO_OUT_DIR ? path.resolve(process.env.FOTO_OUT_DIR) : path.join(root, 'dist');
const ext = path.join(dist, 'ext');
fs.mkdirSync(dist, { recursive: true });
fs.rmSync(ext, { recursive: true, force: true });
fs.cpSync(path.join(root, 'src'), ext, { recursive: true });

// Stamp the version into version.json and the manifest.
const versionFile = path.join(ext, 'app', 'version.json');
const meta = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
meta.version = version;
// Optional build stamp, shown next to the version in the panel. Tells a hand-made build from the official one.
if (process.env.FOTO_BUILD) meta.build = process.env.FOTO_BUILD;
fs.writeFileSync(versionFile, JSON.stringify(meta, null, 2) + '\n');

const manifestFile = path.join(ext, 'CSXS', 'manifest.xml');
const manifest = fs.readFileSync(manifestFile, 'utf8')
  .replace(/(ExtensionBundleVersion=")[^"]*"/, `$1${manifestVersion}"`)
  .replace(/(<Extension Id="[^"]*" Version=")[^"]*"/g, `$1${manifestVersion}"`);
fs.writeFileSync(manifestFile, manifest);

const offenders = scanDir(ext);
if (offenders.length) { console.error('Native code found (Rosetta guard):\n' + offenders.join('\n')); process.exit(1); }

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
function emit(name, buf) {
  fs.writeFileSync(path.join(dist, name), buf);
  fs.writeFileSync(path.join(dist, name + '.sha256'), `${sha(buf)}  ${name}\n`);
  console.log(`${name}  ${buf.length} bytes`);
}

emit(`app-v${version}.zip`, zipDirectory(path.join(ext, 'app')));
emit('foto-extension.zip', zipDirectory(ext));
