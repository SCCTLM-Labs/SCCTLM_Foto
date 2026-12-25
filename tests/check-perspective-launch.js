// Run: node tests/check-perspective-launch.js
// The Perspective window lives in the fixed shell (manifest + perspective-loader.html), which self-update never replaces.
// Checks that the launcher reports a missing window instead of claiming success, and that updates needing a newer shell are refused.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const ID = 'vn.scctlm.foto.perspective';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scctlm-foto-launch-'));

function launch(getExtensions, extDir) {
    const opened = [], shown = [], clicks = {};
    const node = (name) => ({
        addEventListener: (_type, fn) => { clicks[name] = fn; },
        classList: { toggle() {} }
    });
    const persp = Object.assign(node('root'), { querySelector: node, querySelectorAll: () => [] });
    const window = {
        __adobe_cep__: {}, addEventListener() {}, scctlmFotoExtDir: extDir,
        scctlmFotoStatus: (text, isError) => shown.push({ text, isError: !!isError }),
        CSInterface: function () {
            this.getExtensions = getExtensions;
            this.requestOpenExtension = (id) => opened.push(id);
        }
    };
    const document = { addEventListener() {}, querySelector: (sel) => (sel === '.persp' ? persp : null) };
    vm.runInNewContext(read('src/app/js/perspective-tab.js'), { window, document, require, Array, setTimeout() {} });
    window.scctlmFotoInitPerspective();
    clicks['.persp-open-window']();
    return { opened, last: shown[shown.length - 1] };
}

function installWith(name, manifest) {
    const dir = path.join(tmp, name);
    fs.mkdirSync(path.join(dir, 'CSXS'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'CSXS', 'manifest.xml'), manifest);
    return dir;
}

(async () => {
    const current = installWith('current', read('src/CSXS/manifest.xml'));
    const old = installWith('old', '<Extension Id="vn.scctlm.foto.panel" Version="0.4.1" />');

    // 1. Registered: opens. Lookup failing: still tries.
    let r = launch((ids) => ids.map((id) => ({ id })), current);
    assert.deepEqual(r.opened, [ID]);
    assert.equal(r.last.isError, false);
    assert.deepEqual(launch(() => { throw new Error('x'); }, current).opened, [ID]);

    // 2. Old manifest after an app-only update: asks for a reinstall, never claims success.
    r = launch(() => [], old);
    assert.deepEqual(r.opened, []);
    assert.equal(r.last.isError, true);
    assert.match(r.last.text, /cài lại/i);

    // 3. New manifest on disk but Photoshop not restarted yet.
    r = launch(() => [], current);
    assert.deepEqual(r.opened, []);
    assert.match(r.last.text, /khởi động lại Photoshop/i);

    // 4. This app requires the shell shipped with it, and the updater refuses it on shell version 1.
    const meta = JSON.parse(read('src/app/version.json'));
    const { LOADER_VERSION } = require(path.join(root, 'src/loader-core.js'));
    assert.ok(meta.minLoaderVersion >= 2, 'the Perspective window needs shell version 2');
    assert.ok(meta.minLoaderVersion <= LOADER_VERSION, 'the shipped shell satisfies its own app');

    const { zipDirectory } = await import('../scripts/zip-writer.mjs');
    const app = path.join(tmp, 'app-src');
    fs.mkdirSync(app);
    fs.writeFileSync(path.join(app, 'index.html'), '<html></html>');
    fs.writeFileSync(path.join(app, 'version.json'), JSON.stringify(meta));
    const zip = zipDirectory(app);
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const files = {
        '/zip': zip,
        '/sha': Buffer.from(crypto.createHash('sha256').update(zip).digest('hex')),
        '/sig': crypto.sign(null, zip, privateKey)
    };
    const server = http.createServer((req, res) => res.end(files[req.url]));
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    try {
        const sandbox = { require, process, Buffer, URL };
        sandbox.window = sandbox;
        vm.runInNewContext(read('src/app/js/updater.js'), sandbox);
        const url = 'http://127.0.0.1:' + server.address().port;
        const info = { version: meta.version, zipUrl: url + '/zip', shaUrl: url + '/sha', sigUrl: url + '/sig' };
        const stage = (loaderVersion) => sandbox.scctlmFotoUpdater.stageUpdate(info, {
            extDir: old, publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }), loaderVersion, allowInsecure: true
        });
        await assert.rejects(stage(1), (e) => e.needsInstaller === true);
        assert.equal(fs.existsSync(path.join(old, 'app.staging')), false, 'refused update leaves nothing staged');
        await stage(LOADER_VERSION);
        assert.ok(fs.existsSync(path.join(old, 'app.staging', '.ready')));
    } finally {
        server.closeAllConnections();
        server.close();
    }
    console.log('check-perspective-launch: OK');
})().catch((err) => {
    console.error(err);
    process.exitCode = 1;
}).finally(() => fs.rmSync(tmp, { recursive: true, force: true }));
