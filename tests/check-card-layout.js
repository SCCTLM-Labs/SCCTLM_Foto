// Run: node tests/check-card-layout.js
// Bố cục kéo thả: mỗi card có tên, module đọc lại dữ liệu theo card (không theo tab), hai manifest cùng bề ngang.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const html = read('src/app/index.html');
const core = read('src/app/js/card-layout.js');
const ui = read('src/app/js/card-layout-ui.js');

const cards = Array.from(html.matchAll(/\bdata-card="([^"]+)"/g), (m) => m[1]);
assert.deepEqual(cards, ['retouch', 'brush', 'rim', 'color', 'ab-create', 'layout-grid', 'doc', 'box-grid', 'perspective', 'watermark', 'qr', 'align', 'super-icon', 'type', 'font-lab']);
const names = /var NAMES = \{([\s\S]*?)\};/.exec(core)[1];
for (const id of cards) assert.match(names, new RegExp("'" + id + "': '"), 'Card có tên: ' + id);

// Mục trong tab phải trỏ tới card, nếu không card sẽ không bao giờ hiện
for (const m of html.matchAll(/<section[^>]*data-sub-panel=[^>]*>/g)) assert.match(m[0], /data-card=/);

const at = (file) => { const i = html.indexOf(file); assert.ok(i > 0, file); return i; };
assert.ok(at('js/tab-motion.js') < at('js/card-layout.js') && at('js/tab-switcher.js') < at('js/card-layout.js'));
assert.ok(at('js/card-layout.js') < at('js/card-layout-ui.js'));
assert.ok(at('css/card-layout.css') < at('css/focus-ring.css'));

// Card có thể nằm ở tab bất kỳ: module không được chờ bấm đúng tab gốc
for (const file of ['artboard-tab', 'exif-frame-tab', 'wm-tab', 'perspective-tab', 'color-presets']) {
    const js = read('src/app/js/' + file + '.js');
    assert.match(js, /card-shown/, file);
    assert.doesNotMatch(js, /\.tab-(button|pane)\[data-tab=/, file);
}
// Chromium cũ của CEP 9
for (const js of [core, ui]) assert.doesNotMatch(js, /\?\.[a-zA-Z([]|=>|`/);

const cep = read('src/CSXS/manifest.xml'), uxp = JSON.parse(read('uxp/manifest.json')).entrypoints.find((e) => e.id === 'vn.scctlm.foto.panel');
assert.match(cep, /<Width>320<\/Width><\/Size>\s*<MaxSize><Height>2000<\/Height><Width>1200<\/Width><\/MaxSize>\s*<MinSize><Height>300<\/Height><Width>260</);
assert.deepEqual([uxp.minimumSize.width, uxp.preferredDockedSize.width, uxp.maximumSize.width], [260, 320, 1200]);
assert.match(read('src/app/js/panel.js'), /PANEL_MIN_WIDTH = 260/);
console.log('Card layout checks passed');
