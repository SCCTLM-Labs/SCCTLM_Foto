// Run: node tests/check-packaging-and-installers.js
// Verifies the Vector-style shell, manifest, installers, packaging, signing, and Rosetta native-code guard.
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');

// 1. Shell & manifest invariants
assert.equal(fs.existsSync(path.join(root, 'src', '.debug')), false, 'src/ must not contain .debug');
assert.ok(fs.existsSync(path.join(root, 'src', 'loader.html')), 'src/loader.html exists');
assert.ok(fs.existsSync(path.join(root, 'src', 'loader.js')), 'src/loader.js exists');
assert.ok(fs.existsSync(path.join(root, 'src', 'loader-core.js')), 'src/loader-core.js exists');
assert.ok(fs.existsSync(path.join(root, 'src', 'update-pubkey.pem')), 'src/update-pubkey.pem exists');
assert.ok(fs.existsSync(path.join(root, 'src', 'icons', 'icon.png')), 'src/icons/icon.png exists');

const manifest = fs.readFileSync(path.join(root, 'src', 'CSXS', 'manifest.xml'), 'utf8');
assert.match(manifest, /ExtensionBundleId="vn\.scctlm\.foto"/);
assert.match(manifest, /<MainPath>\.\/loader\.html<\/MainPath>/);
assert.match(manifest, /--enable-nodejs/);
assert.match(manifest, /--mixed-context/);

// 2. Installers clean legacy folders and target vn.scctlm.foto
const iss = fs.readFileSync(path.join(root, 'installer', 'windows', 'setup.iss'), 'utf8');
assert.match(iss, /PrivilegesRequired=lowest/);
assert.match(iss, /vn\.scctlm\.foto/);
assert.match(iss, /SCCTLM-Foto-Setup/);
assert.match(iss, /extensions\\SCCTLM_Foto/);
assert.match(iss, /extensions\\DR7/);
assert.ok(fs.existsSync(path.join(root, 'installer', 'windows', 'logo.ico')), 'logo.ico exists');

const mac = fs.readFileSync(path.join(root, 'installer', 'macos', 'install-mac.sh'), 'utf8');
assert.match(mac, /EXT_ID="vn\.scctlm\.foto"/);
assert.match(mac, /SCCTLM\/SCCTLM_Foto/);
assert.match(mac, /foto-extension\.zip/);

// 3. End-to-end package + native scan + sign
const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'scctlm-foto-pkg-'));
try {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'package-app.mjs'), '0.4.0'], {
    cwd: root,
    env: { ...process.env, FOTO_OUT_DIR: tmpDist },
    stdio: 'pipe'
  });
  for (const name of ['app-v0.4.0.zip', 'app-v0.4.0.zip.sha256', 'foto-extension.zip', 'foto-extension.zip.sha256']) {
    assert.ok(fs.existsSync(path.join(tmpDist, name)), `missing artifact: ${name}`);
  }
  const stamped = JSON.parse(fs.readFileSync(path.join(tmpDist, 'ext', 'app', 'version.json'), 'utf8'));
  assert.equal(stamped.version, '0.4.0');

  // The font scanner is the only program allowed in the package: exact bytes, exact place
  const scanner = path.join(tmpDist, 'ext', 'app', 'sv', 'font-lab', 'bin', 'font-scan.exe');
  const exe = fs.readFileSync(scanner);
  const scan = (rel, bytes) => {
    const dir = path.join(tmpDist, 'scan'), file = path.join(dir, rel);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes);
    execFileSync(process.execPath, [path.join(root, 'scripts', 'scan-native.mjs'), dir], { stdio: 'pipe' });
  };
  scan('app/sv/font-lab/bin/font-scan.exe', exe);
  assert.throws(() => scan('app/sv/font-lab/bin/font-scan.exe', Buffer.concat([exe, Buffer.from([0])])));
  assert.throws(() => scan('app/other.exe', exe));

  // Test sign-release.mjs with an ephemeral key
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const zipPath = path.join(tmpDist, 'app-v0.4.0.zip');
  execFileSync(process.execPath, [path.join(root, 'scripts', 'sign-release.mjs'), zipPath], {
    cwd: root,
    env: { ...process.env, FOTO_SIGNING_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }) },
    stdio: 'pipe'
  });
  const sig = fs.readFileSync(zipPath + '.sig');
  assert.equal(crypto.verify(null, fs.readFileSync(zipPath), publicKey, sig), true);

  console.log('check-packaging-and-installers: OK');
} finally {
  fs.rmSync(tmpDist, { recursive: true, force: true });
}
