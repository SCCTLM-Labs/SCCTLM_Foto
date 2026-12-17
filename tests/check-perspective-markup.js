// Run: node tests/check-perspective-markup.js
// Keeps the Adaptive Wide Angle Perspective tab pieces in step: markup classes, mode & border values,
// script load order, no Beta lock veil, panel.js init, and UXP dispatcher wiring.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('src/app/index.html');
const tabSource = read('src/app/js/perspective-tab.js');

const window = {};
vm.runInContext(read('src/app/js/perspective-geometry.js'), vm.createContext({ window }));
const plain = (value) => JSON.parse(JSON.stringify(value));
const P = window.scctlmFotoPerspective;

// 1. Tab button and pane exist once, in the right place (right after Artboard), without Beta veil
const tabs = [...html.matchAll(/<button class="tab-button[^"]*" role="tab" data-tab="([a-z]+)"/g)].map((m) => m[1]);
assert.deepEqual(tabs, ['retouch', 'artboard', 'perspective', 'frame', 'explore'], 'tab order');
assert.equal((html.match(/<div class="tab-pane" role="tabpanel" data-tab="perspective" hidden>/g) || []).length, 1, 'one hidden pane');
const pane = html.slice(html.indexOf('data-tab="perspective" hidden>'), html.indexOf('data-tab="frame" hidden>'));
assert.doesNotMatch(pane, /persp-beta-veil|is-beta/, 'Beta lock veil removed');

// 2. Classes queried by perspective-tab.js exist in the pane
const queried = new Set([...tabSource.matchAll(/'\.persp-([a-z-]+)'/g)].map((m) => m[1]));
for (const name of ['doc', 'refresh', 'expand', 'reset', 'canvas', 'loupe', 'ctx-menu', 'line-modes', 'count', 'del-line', 'toggle-preview', 'toggle-constraints', 'toggle-mesh', 'scale', 'scale-value', 'curvature', 'curvature-value', 'border-grid', 'create']) {
    queried.add(name);
}
for (const name of queried) {
    assert.ok(new RegExp('class="[^"]*\\bpersp-' + name + '\\b').test(pane), 'pane has .persp-' + name);
}
assert.ok(/class="persp\b/.test(pane), 'root .persp');

// 3. Correction mode segment & border options agree with perspective-geometry.js
const modeSeg = pane.match(/<div class="persp-segment"[^>]*data-key="mode">([\s\S]*?)<\/div>/);
assert.ok(modeSeg, 'mode segment exists');
const modeVals = [...modeSeg[1].matchAll(/data-value="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(modeVals, plain(P.MODES), 'mode values match solver');

const borderGroup = pane.match(/<div class="persp-border-grid"[^>]*data-key="border">([\s\S]*?)<\/div>/);
assert.ok(borderGroup, 'border action grid exists');
const borderVals = [...borderGroup[1].matchAll(/data-value="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(borderVals, plain(P.BORDER_ACTIONS), 'border actions match solver');

// 4. Slider ranges agree with solver
const scale = pane.match(/class="persp-scale" min="(\d+)" max="(\d+)"/);
assert.deepEqual([Number(scale[1]), Number(scale[2])], [P.SCALE.min, P.SCALE.max], 'scale range');
const curv = pane.match(/class="persp-curvature" min="(\d+)" max="(\d+)"/);
assert.deepEqual([Number(curv[1]), Number(curv[2])], [P.CURVATURE.min, P.CURVATURE.max], 'curvature range');

// 5. Scripts in dependency order, stylesheet linked, panel.js starts the tab
const order = ['perspective-geometry.js', 'perspective-preview.js', 'perspective-tab.js'].map((name) => html.indexOf('./js/' + name));
assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], 'script order');
assert.ok(order[2] < html.indexOf('./js/panel.js'), 'tab script loads before panel.js');
assert.ok(html.includes('href="css/perspective.css"'), 'stylesheet linked');
assert.match(read('src/app/js/panel.js'), /if \(window\.scctlmFotoInitPerspective\) window\.scctlmFotoInitPerspective\(\);/);
assert.match(tabSource, /window\.scctlmFotoInitPerspective = function/);

// 6. UXP dispatcher routes persp and _ext_PERSPECTIVE queries
const dispatcherSrc = read('uxp/ps/dispatcher.js');
assert.match(dispatcherSrc, /require\('\.\/perspective\.js'\)/, 'UXP dispatcher loads perspective.js');
assert.match(dispatcherSrc, /perspective\.run\(name\)/, 'UXP dispatcher routes persp run');
assert.match(dispatcherSrc, /_ext_PERSPECTIVE\.info\(\)/, 'UXP dispatcher handles perspective info query');
assert.match(dispatcherSrc, /_ext_PERSPECTIVE\.exportFull\(\)/, 'UXP dispatcher handles perspective exportFull query');

console.log('PASS: perspective AWA markup, scripts, sliders and UXP routing are in step');
