// Colour manifest must match the bundled files, and every id must be accepted by the mix validator.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/app/presets/colors/manifest.json'), 'utf8'));
const entry = /^[a-z]+\/\d{3}$/;
assert.strictEqual(manifest.groups.length, 6, 'six colour groups');
let total = 0;
manifest.groups.forEach((group) => {
    assert.ok(fs.existsSync(path.join(root, 'src/app', group.icon)), 'icon exists: ' + group.icon);
    assert.ok(group.items.length > 0, 'group has colours: ' + group.id);
    group.items.forEach((item) => {
        assert.match(item.id, entry, 'ASCII id: ' + item.id);
        assert.ok(item.id.startsWith(group.id + '/'), 'id belongs to group: ' + item.id);
        assert.ok(item.name.length > 0, 'name: ' + item.id);
        assert.ok(fs.existsSync(path.join(root, 'src/app/presets/colors', item.id + '.xmp')), 'xmp exists: ' + item.id);
        total += 1;
    });
});
const panel = fs.readFileSync(path.join(root, 'src/app/js/panel.js'), 'utf8');
const validator = new RegExp(/var COLOR_MIX = \/(.*)\/;/.exec(panel)[1]);
assert.ok(validator.test('fuji/001:60,dazz/003:40'), 'valid mix accepted');
['', '../x/001:50', 'fuji/001', 'fuji/001:101x', 'a/001:1,a/002:1,a/003:1,a/004:1,a/005:1'].forEach((bad) => {
    assert.ok(!validator.test(bad), 'rejected: ' + bad);
});
console.log('color presets: OK (' + total + ' colours)');

const mixJsx = fs.readFileSync(path.join(root, 'src/app/jsx/color-mix.jsx'), 'utf8');
assert.match(mixJsx, /items\.length === 1 && items\[0\]\.opacity === 100/, 'single 100% colour replaces the previous one');
assert.ok(mixJsx.indexOf('removePreviousSingle(app.activeDocument)') < mixJsx.indexOf('applyOne(items[i].id)'), 'old colour removed before the new one is stamped');
console.log('color presets: single-colour replace OK');

const presetsJs = fs.readFileSync(path.join(root, 'src/app/js/color-presets.js'), 'utf8');
assert.match(presetsJs, /toggle\('is-active', applied\.indexOf\(id\) >= 0\)/, 'applied colours get is-active');
assert.match(presetsJs, /res === 'SCCTLM_OK'\) setApplied\(\[item\.id\]\)/, 'single click marks active only after success');
console.log('color presets: applied state OK');
const legacy = fs.readFileSync(path.join(root, 'src/app/style.css'), 'utf8');
assert.match(legacy, /float\s*:\s*none\s*;/, 'legacy button rule keeps float: none terminated');
const mixCss = fs.readFileSync(path.join(root, 'src/app/css/color-presets.css'), 'utf8');
assert.match(mixCss, /\.cp-mix-apply:hover\s*\{[^}]*background:\s*var\(--(?:primary|commit-hover)\)/, 'Mix apply hover keeps primary/commit background');
assert.match(mixCss, /\.cp-mix-apply\[disabled\]:hover/, 'Mix apply disabled hover is pinned');
assert.match(mixCss, /\.cp-thumb\s*\{/, 'LUT card thumbnail container styled');
assert.match(mixCss, /\.cp-chip-label\s*\{/, 'LUT card label bar styled');

// LUT preview engine: parse real bundled .icc & .xmp files and verify pixel rendering
const vm = require('node:vm');
const indexHtml = fs.readFileSync(path.join(root, 'src/app/index.html'), 'utf8');
assert.ok(indexHtml.indexOf('src="./js/color-lut-preview.js"') !== -1 &&
    indexHtml.indexOf('src="./js/color-lut-preview.js"') < indexHtml.indexOf('src="./js/color-presets.js"'),
    'color-lut-preview.js must load before color-presets.js');

const sandbox = { window: {}, Uint8Array, Uint8ClampedArray, Buffer, Math, RegExp, parseFloat, isNaN, String };
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/app/js/color-lut-preview.js'), 'utf8'), sandbox);
const eng = sandbox.window.scctlmFotoLutPreview;
assert.ok(eng, 'scctlmFotoLutPreview exported');

const iccRaw = fs.readFileSync(path.join(root, 'src/app/presets/colors/fuji/004.icc'));
const lut = eng.parseIccLut(eng.base64ToBytes(iccRaw.toString('base64')));
assert.ok(lut && lut.n >= 2 && lut.data.length === lut.n * lut.n * lut.n * 3, 'real ICC DeviceLink parsed');

const sampleSrc = { width: 2, height: 1, data: new Uint8ClampedArray([180, 120, 70, 255, 40, 160, 210, 255]) };
const iccOut = eng.renderPreview(sampleSrc, lut, null);
assert.strictEqual(iccOut.data.length, sampleSrc.data.length, 'ICC output length matches');
assert.strictEqual(iccOut.data[3], 255, 'ICC preserves alpha');
assert.ok(iccOut.data[0] !== sampleSrc.data[0] || iccOut.data[1] !== sampleSrc.data[1] || iccOut.data[2] !== sampleSrc.data[2],
    'ICC 3D LUT transforms pixel colour');

const xmpText = fs.readFileSync(path.join(root, 'src/app/presets/colors/fuji/001.xmp'), 'utf8');
const xmpParams = eng.parseXmpParams(xmpText);
assert.ok(xmpParams, 'real XMP preset parsed');
const xmpOut = eng.renderPreview(sampleSrc, null, xmpParams);
assert.ok(xmpOut.data[0] !== sampleSrc.data[0] || xmpOut.data[1] !== sampleSrc.data[1] || xmpOut.data[2] !== sampleSrc.data[2],
    'XMP parameters transform pixel colour');

const grayParams = eng.parseXmpParams('<rdf:Description crs:ConvertToGrayscale="True"/>');
const grayOut = eng.renderPreview(sampleSrc, null, grayParams);
assert.strictEqual(grayOut.data[0], grayOut.data[1], 'grayscale R === G');
assert.strictEqual(grayOut.data[1], grayOut.data[2], 'grayscale G === B');
console.log('color presets: LUT preview engine OK');
