// Run: node tests/check-panel-fit-subtabs.js
// Verifies Retouch vertical stacked collapsible sections, Artboard subtabs, .panel overflow fix,
// segment-motion .subtabs registration, .support-grid markup, and PanelFit height expansion.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

// 1. Markup & CSS invariants
const html = read('src/app/index.html');
const layoutCss = read('src/app/css/layout.css');
const segJs = read('src/app/js/segment-motion.js');

assert.doesNotMatch(html, /data-subtabs="retouch"/, 'Retouch does not use a subtabs bar');
for (const cls of ['group-retouch', 'group-brush', 'group-rim', 'group-color']) {
    const tag = new RegExp('<section[^>]*class="[^"]*\\b' + cls + '\\b[^"]*"[^>]*>').exec(html);
    assert.ok(tag, 'Retouch vertical section exists: ' + cls);
    assert.doesNotMatch(tag[0], /\bdata-sub-panel=/, cls + ' is not gated by a subtab');
    assert.doesNotMatch(tag[0], /\bhidden\b/, cls + ' is visible by default');
}
assert.match(html, /class="subtabs"[^>]*data-subtabs="artboard"/, 'Artboard has subtabs bar');
for (const sub of ['create', 'grid', 'doc']) {
    assert.match(html, new RegExp('data-sub="' + sub + '"'), 'Artboard subtab button ' + sub);
    assert.match(html, new RegExp('data-sub-panel="' + sub + '"'), 'Artboard subtab panel ' + sub);
}
assert.match(read('src/app/js/app-settings.js'), /open\('give', giveBtn\)/, 'The heart opens the Support page in Settings');
assert.match(read('src/app/js/app-settings-config.js'), /n: 'Mạc Họa Kỳ'[^\n]*own: 'TRAN THI THUONG', bank: 'TPBank'/, 'The TPBank QR names Mạc Họa Kỳ');
assert.doesNotMatch(read('src/app/css/app-settings.css').split('prefers-reduced-motion').pop(), /display: none/, 'Settings stays visible when Windows animations are off');
assert.match(html, /id="lg-auto-apply"/, 'Auto-layout has Áp vào artboard button');
assert.match(layoutCss, /\.panel\s*\{[\s\S]*?overflow:\s*visible;/, '.panel overrides legacy overflow: hidden');
assert.match(layoutCss, /\[data-sub-panel\]\[hidden\]\s*\{\s*display:\s*none\s*!important;/, '[data-sub-panel][hidden] forces display: none over .ab2-card flex');
assert.match(segJs, /'\.subtabs'/, 'segment-motion wires .subtabs');

// 2. subtabs.js runtime behavior & localStorage persistence
const store = {};
const events = [];
function makeBtn(sub, active) {
    const cls = new Set(active ? ['is-active'] : []);
    const attrs = { 'data-sub': sub, 'aria-selected': active ? 'true' : 'false' };
    return {
        getAttribute: (k) => attrs[k] || null,
        setAttribute: (k, v) => { attrs[k] = String(v); },
        classList: {
            toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)),
            contains: (c) => cls.has(c)
        },
        attrs
    };
}
function makePanel(sub, hidden) {
    return { hidden: !!hidden, getAttribute: (k) => (k === 'data-sub-panel' ? sub : null) };
}

const btns = [makeBtn('create', true), makeBtn('grid', false), makeBtn('doc', false)];
const panels = [makePanel('create', false), makePanel('grid', true), makePanel('doc', true)];
const pane = { querySelectorAll: () => panels };
const bar = {
    getAttribute: (k) => (k === 'data-subtabs' ? 'artboard' : null),
    closest: () => pane,
    querySelectorAll: () => btns,
    querySelector: () => btns[0]
};

let refitCount = 0;
const subCtx = {
    Array,
    CustomEvent: function (name, opts) { this.type = name; this.detail = opts && opts.detail; },
    document: {
        querySelectorAll: () => [bar],
        addEventListener: () => {},
        dispatchEvent: (e) => events.push(e)
    },
    localStorage: {
        getItem: (k) => (k in store ? store[k] : null),
        setItem: (k, v) => { store[k] = String(v); }
    },
    PanelFit: { refit: () => { refitCount += 1; } }
};
subCtx.window = subCtx;
vm.runInNewContext(read('src/app/js/subtabs.js'), subCtx);

subCtx.scctlmFotoSubtabs.init();
assert.equal(panels[0].hidden, false, 'create panel visible initially');
assert.equal(panels[2].hidden, true, 'doc panel hidden initially');

subCtx.scctlmFotoSubtabs.select(bar, 'doc', false);
assert.equal(panels[0].hidden, true, 'create panel hidden after switching to doc');
assert.equal(panels[2].hidden, false, 'doc panel visible after switching to doc');
assert.equal(btns[2].classList.contains('is-active'), true, 'doc button active');
assert.equal(store['scctlm.foto.subtab.artboard'], 'doc', 'persisted to localStorage');
assert.ok(events.some((e) => e.type === 'subtab-changed' && e.detail.sub === 'doc'), 'subtab-changed emitted');
assert.ok(refitCount >= 2, 'PanelFit.refit called');

// 3. PanelFit (fill-height.js) expands visible [data-fill="height"] within cap
const stage = {
    offsetParent: {},
    style: {},
    getAttribute: (k) => ({ 'data-fill': 'height', 'data-fill-max': '240' }[k] || null),
    getBoundingClientRect: () => ({ height: 132 })
};
const panelEl = { getBoundingClientRect: () => ({ bottom: 500, height: 500 }) };
const fitCtx = {
    Array, Math, parseFloat,
    innerHeight: 680,
    pageYOffset: 0,
    getComputedStyle: (el) => (el === stage ? { height: '132px' } : { paddingBottom: '0px' }),
    requestAnimationFrame: (fn) => fn(),
    setTimeout,
    document: {
        body: {},
        querySelector: (sel) => (sel === '.panel' ? panelEl : null),
        querySelectorAll: () => [stage],
        addEventListener: () => {}
    },
    addEventListener: () => {}
};
fitCtx.window = fitCtx;
vm.runInNewContext(read('src/app/js/fill-height.js'), fitCtx);
fitCtx.PanelFit.fit();
assert.equal(stage.style.height, '240px', 'PanelFit expands stage up to data-fill-max cap (240px)');

console.log('check-panel-fit-subtabs: OK');
