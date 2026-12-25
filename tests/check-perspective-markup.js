// Run: node tests/check-perspective-markup.js
// Keeps the Adaptive Wide Angle Perspective launcher tab + standalone large window (CEP Modeless & UXP Modal)
// in step: manifest entry, shell loader, markup classes, mode & border values, script load order, and UXP bridge.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('src/app/index.html');
const winHtml = read('src/app/perspective.html');
const tabSource = read('src/app/js/perspective-tab.js');
const winSource = read('src/app/js/perspective-window.js');
const manifestXml = read('src/CSXS/manifest.xml');
const perspLoader = read('src/perspective-loader.html');

const window = {};
vm.runInContext(read('src/app/js/perspective-geometry.js'), vm.createContext({ window }));
const plain = (value) => JSON.parse(JSON.stringify(value));
const P = window.scctlmFotoPerspective;

// 1. Main panel tab button & compact launcher pane exist without Beta veil
const tabs = [...html.matchAll(/<button class="tab-button[^"]*" role="tab" data-tab="([a-z]+)"/g)].map((m) => m[1]);
assert.deepEqual(tabs, ['retouch', 'artboard', 'perspective', 'frame', 'tools', 'font'], 'tab order');
assert.equal((html.match(/<div class="tab-pane" role="tabpanel" data-tab="perspective" hidden>/g) || []).length, 1, 'one hidden pane');
const pane = html.slice(html.indexOf('data-tab="perspective" hidden>'), html.indexOf('data-tab="frame" hidden>'));
assert.doesNotMatch(pane, /persp-beta-veil|is-beta/, 'Beta lock veil removed');
for (const cls of ['persp', 'persp-doc', 'persp-refresh', 'persp-open-window', 'persp-quick-btn']) {
    assert.ok(new RegExp('class="[^"]*\\b' + cls + '\\b').test(pane), 'launcher pane has .' + cls);
}
assert.match(tabSource, /vn\.scctlm\.foto\.perspective/, 'launcher targets standalone extension ID');
assert.match(tabSource, /requestOpenExtension/, 'launcher calls CSInterface.requestOpenExtension');
assert.match(read('src/app/js/panel.js'), /if \(window\.scctlmFotoInitPerspective\) window\.scctlmFotoInitPerspective\(\);/);
assert.match(tabSource, /window\.scctlmFotoInitPerspective = function/);

// 2. CEP manifest declares standalone Modeless extension vn.scctlm.foto.perspective + shell loader
assert.match(manifestXml, /<Extension Id="vn\.scctlm\.foto\.panel"/, 'manifest has main panel extension');
assert.match(manifestXml, /<Extension Id="vn\.scctlm\.foto\.perspective"/, 'manifest has standalone perspective extension');
const perspDispatch = manifestXml.slice(manifestXml.indexOf('<Extension Id="vn.scctlm.foto.perspective">'));
assert.match(perspDispatch, /<MainPath>\.\/perspective-loader\.html<\/MainPath>/, 'standalone MainPath');
assert.match(perspDispatch, /<Type>Modeless<\/Type>/, 'standalone Type is Modeless');
assert.match(perspDispatch, /<Size><Height>840<\/Height><Width>1360<\/Width><\/Size>/, 'standalone default size 1360x840');
assert.match(perspDispatch, /<MinSize><Height>640<\/Height><Width>960<\/Width><\/MinSize>/, 'standalone minSize 960x640');
assert.match(perspLoader, /data-entry="perspective\.html"/, 'perspective-loader loads perspective.html');

// 3. Standalone window markup has all controls queried by perspective-window.js
const queried = new Set([...winSource.matchAll(/'\.pw-([a-z0-9-]+)'/g)].map((m) => m[1]));
for (const name of ['tool-group', 'line-group', 'help-text', 'refresh-btn', 'canvas', 'loupe', 'ctx-menu', 'btn-ok', 'btn-cancel', 'mode-select', 'scale', 'scale-value', 'curvature', 'curvature-value', 'status', 'zoom-in', 'zoom-out', 'zoom-fit', 'zoom-100', 'zoom-readout', 'doc-info', 'count', 'del-line', 'toggle-preview', 'toggle-constraints', 'toggle-mesh', 'reset-btn']) {
    queried.add(name);
}
for (const name of queried) {
    assert.ok(new RegExp('class="[^"]*\\bpw-' + name + '\\b').test(winHtml), 'perspective.html has .pw-' + name);
}

// 4. Correction dropdown & border radios agree with perspective-geometry.js
const selectMatch = winHtml.match(/<select class="pw-select pw-mode-select"[^>]*>([\s\S]*?)<\/select>/);
assert.ok(selectMatch, 'Correction select exists');
const modeVals = [...selectMatch[1].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(modeVals, plain(P.MODES), 'Correction options match solver');

const borderVals = [...winHtml.matchAll(/<input type="radio" name="pw-border" value="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(borderVals, plain(P.BORDER_ACTIONS), 'Border actions match solver');

// 5. Slider ranges & Detail loupe 240x240
const scale = winHtml.match(/class="pw-slider pw-scale" min="(\d+)" max="(\d+)"/);
assert.deepEqual([Number(scale[1]), Number(scale[2])], [P.SCALE.min, P.SCALE.max], 'scale range');
const curv = winHtml.match(/class="pw-slider pw-curvature" min="(\d+)" max="(\d+)"/);
assert.deepEqual([Number(curv[1]), Number(curv[2])], [P.CURVATURE.min, P.CURVATURE.max], 'curvature range');
assert.match(winHtml, /<canvas class="pw-loupe" width="240" height="240"/, 'Detail loupe is 240x240');

// 6. Standalone window scripts in dependency order & stylesheets linked
const winOrder = ['CSInterface.js', 'perspective-geometry.js', 'perspective-preview.js', 'perspective-history.js', 'perspective-window.js'].map((name) => winHtml.indexOf('./js/' + name));
assert.ok(winOrder.every((i) => i > 0) && winOrder[0] < winOrder[1] && winOrder[1] < winOrder[2] && winOrder[2] < winOrder[3] && winOrder[3] < winOrder[4], 'standalone script order');
assert.ok(winHtml.includes('href="css/perspective-window.css"'), 'standalone stylesheet linked');

// 7. UXP dispatcher & modal dialog wiring
const dispatcherSrc = read('uxp/ps/dispatcher.js');
assert.match(dispatcherSrc, /require\('\.\/perspective\.js'\)/, 'UXP dispatcher loads perspective.js');
assert.match(dispatcherSrc, /perspective\.run\(name\)/, 'UXP dispatcher routes persp run');
assert.match(dispatcherSrc, /_ext_PERSPECTIVE\.info\(\)/, 'UXP dispatcher handles perspective info query');
assert.match(dispatcherSrc, /_ext_PERSPECTIVE\.exportFull\(\)/, 'UXP dispatcher handles perspective exportFull query');
const uxpMain = read('uxp/main.js');
assert.match(uxpMain, /openPerspectiveWindow/, 'UXP main handles openPerspectiveWindow');
assert.match(uxpMain, /uxpShowModal/, 'UXP main opens resizable modal dialog');
assert.match(uxpMain, /width:\s*1360,\s*height:\s*840/, 'UXP modal size 1360x840');

console.log('PASS: perspective standalone window (CEP Modeless + UXP Modal), launcher tab, manifest, and sliders are in step');
