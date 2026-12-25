// Run: node tests/check-sv-cards.js
// Card chép từ SCCTLM_Vector (src/app/sv): trang nào cũng đủ file, không còn chữ "Illustrator" trong lời hiện, iframe trỏ đúng trang.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = path.join(__dirname, '..', 'src', 'app');
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const pages = [...html.matchAll(/class="sv-frame"[^>]*data-src="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(pages, ['sv/qr.html', 'sv/align.html', 'sv/icon.html', 'sv/type.html', 'sv/font-lab/panel.html']);
for (const page of pages) {
    const file = path.join(app, page);
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:<link rel="stylesheet" href|<script src)="([\w./-]+)"/g)) assert.ok(fs.existsSync(path.join(path.dirname(file), m[1])), page + ' thiếu ' + m[1]);
    if (page.includes('font-lab')) continue;
    assert.doesNotMatch(text, /Illustrator/, page);
    assert.ok(text.indexOf('frame.js') < text.indexOf('lib/CSInterface.js'), page + ': frame.js phải chạy trước CSInterface.js');
    assert.match(text, /<body class="std-v2" data-tab="\w+">/, page + ': thiếu data-tab thì card bị CSS ẩn');
}
console.log('SV cards checks passed');
