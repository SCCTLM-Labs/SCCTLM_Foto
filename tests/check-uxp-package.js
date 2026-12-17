// Run: node tests/check-uxp-package.js
// Verifies the Apple Silicon Native UXP edition: manifest v5, WebView shim contract,
// XMP parser (no CrVe), clean-room retouch command coverage, dispatcher routing, and .ccx packaging.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');

// 1. UXP manifest v5 invariants
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'uxp', 'manifest.json'), 'utf8'));
assert.equal(manifest.manifestVersion, 5);
assert.equal(manifest.id, 'vn.scctlm.foto.uxp');
assert.equal(manifest.host[0].app, 'PS');
assert.equal(manifest.host[0].minVersion, '24.4.0');
assert.equal(manifest.requiredPermissions.webview.allow, 'yes');

// 2. Clean-room retouch command coverage (all 10 doa in index.html + 4 clean-room ext)
const html = fs.readFileSync(path.join(root, 'src/app/index.html'), 'utf8');
const htmlDoas = [...new Set([...html.matchAll(/doa\('([^']+)'\)/g)].map((m) => m[1]))].sort();
const retouchClean = require(path.join(root, 'uxp/ps/retouch-clean.js'));
assert.deepEqual(retouchClean.DOA_NAMES.slice().sort(), htmlDoas, 'all 10 doa commands ported');
assert.deepEqual(retouchClean.CLEAN_EXT_NAMES.slice().sort(), ['BTNPFSD2', 'DB', 'LS', 'WT']);

// 3. XMP parser produces valid ACR descriptor without hardcoding CrVe
const { parseXmpToAcrDescriptor } = require(path.join(root, 'uxp/ps/presets-color.js'));
const sampleXmp = fs.readFileSync(path.join(root, 'src/app/presets/MHK05451.xmp'), 'utf8');
const acr = parseXmpToAcrDescriptor(sampleXmp);
assert.equal(acr._obj, 'Adobe Camera Raw Filter');
assert.equal('CrVe' in acr, false, 'must never emit CrVe');
assert.ok(Object.keys(acr).length > 3, 'parsed numeric ACR settings from MHK05451.xmp');

// 4. WebView shim contract
const listeners = [];
const posted = [];
const shimCtx = {
  Object, Promise, JSON, String, Number, Array, RegExp, Error,
  uxpHost: { postMessage: (msg) => posted.push(msg) },
  addEventListener: (t, fn) => listeners.push({ t, fn }),
  document: { querySelectorAll: () => [], querySelector: () => null }
};
shimCtx.window = shimCtx;
vm.runInNewContext(fs.readFileSync(path.join(root, 'uxp/webview-shim.js'), 'utf8'), shimCtx);
assert.equal(shimCtx.scctlmFotoHost.isUxp, true);
assert.equal(typeof shimCtx.CSInterface, 'function');
assert.equal(typeof shimCtx.cep.fs.readFile, 'function');
const url = shimCtx.scctlmFotoHost.openCcxRelease();
assert.match(url, /SCCTLM\/SCCTLM_Foto\/releases\/latest\/download\/SCCTLM-Foto-AppleSilicon\.ccx$/);
assert.equal(posted[posted.length - 1].type, 'openExternal');
const csShim = new shimCtx.CSInterface();
csShim.requestOpenExtension('vn.scctlm.foto.perspective', '');
assert.equal(posted[posted.length - 1].type, 'openPerspectiveWindow');
csShim.closeExtension();
assert.equal(posted[posted.length - 1].type, 'closePerspectiveWindow');

// 5. Phase 3 settings + Dispatcher covers all 12 active ext commands (WM retired)
const retouchSkinDs = require(path.join(root, 'uxp/ps/retouch-skin-ds.js'));
const clamped = retouchSkinDs.setSettings({ radius: 999, detail: 0.1, highlightProtect: -5, opacity: 50 });
assert.deepEqual(clamped, { radius: 40, detail: 0.5, highlightProtect: 0, opacity: 50 });
retouchSkinDs.setSettings(retouchSkinDs.DEFAULT_SETTINGS);

const dispatcher = require(path.join(root, 'uxp/ps/dispatcher.js'));
const htmlExts = [...new Set([...html.matchAll(/onClickButton\('([^']+)'\)/g)].map((m) => m[1]))].filter((x) => x !== 'WM').sort();
assert.deepEqual(dispatcher.PORTED_EXT.slice().sort(), htmlExts, 'all active ext commands ported in UXP');

(async () => {
  const wmRes = await dispatcher.run('ext', 'WM');
  assert.match(wmRes, /tab Watermark/);
  const seRes = await dispatcher.run('ext', 'SE', { radius: 11, detail: 2.5, highlightProtect: 35, opacity: 80 });
  assert.equal(seRes, 'SCCTLM_OK');
  assert.equal(retouchSkinDs.getSettings().radius, 11);

  // 6. End-to-end .ccx packaging + verify no jsx/jsxbin/native binaries inside
  const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'scctlm-foto-uxp-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/package-uxp.mjs'), '0.5.0-beta.1'], {
      cwd: root,
      env: { ...process.env, FOTO_OUT_DIR: tmpDist },
      stdio: 'pipe'
    });
    const ccxPath = path.join(tmpDist, 'SCCTLM-Foto-AppleSilicon.ccx');
    assert.ok(fs.existsSync(ccxPath), 'SCCTLM-Foto-AppleSilicon.ccx created');
    assert.ok(fs.existsSync(ccxPath + '.sha256'), '.ccx.sha256 created');
    assert.equal(fs.existsSync(path.join(tmpDist, 'uxp/app/jsx')), false, 'no jsx/ in UXP build');
    assert.equal(fs.existsSync(path.join(tmpDist, 'uxp/app/loader.jsx')), false, 'no loader.jsx in UXP build');
    assert.equal(fs.existsSync(path.join(tmpDist, 'uxp/app/perspective.html')), true, 'standalone perspective.html in UXP build');
    assert.equal(fs.existsSync(path.join(tmpDist, 'uxp/app/js/perspective-window.js')), true, 'perspective-window.js in UXP build');
    assert.equal(fs.existsSync(path.join(tmpDist, 'uxp/app/css/perspective-window.css')), true, 'perspective-window.css in UXP build');
    const stampedManifest = JSON.parse(fs.readFileSync(path.join(tmpDist, 'uxp/manifest.json'), 'utf8'));
    assert.equal(stampedManifest.version, '0.5.0');
    const stampedAppVer = JSON.parse(fs.readFileSync(path.join(tmpDist, 'uxp/app/version.json'), 'utf8'));
    assert.equal(stampedAppVer.version, '0.5.0-beta.1');
    console.log('check-uxp-package: OK');
  } finally {
    fs.rmSync(tmpDist, { recursive: true, force: true });
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
