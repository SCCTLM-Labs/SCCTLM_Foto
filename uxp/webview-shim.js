// UXP WebView compatibility shim: replaces js/CSInterface.js inside the UXP .ccx build.
// Exposes window.scctlmFotoHost (direct structured bridge) AND shims CSInterface / CSEvent /
// SystemPath / window.cep.fs so all shared UI modules in src/app/js/ run unchanged on Apple Silicon native.
(function (root) {
  'use strict';

  var seq = 0;
  var pending = {};
  var readyQueue = [];
  var initialized = false;
  var staticAssets = { files: {}, dirs: {}, version: '0.5.0' };
  var hostMeta = { version: '0.5.0', photoshop: '', os: 'macOS arm64 (UXP)', runtime: 'UXP', repo: 'SCCTLM/SCCTLM_Foto', ccxAsset: 'SCCTLM-Foto-AppleSilicon.ccx' };
  var RETIRED_UXP_EXT = { WM: true };

  function postToUxp(payload) {
    return new Promise(function (resolve) {
      var id = ++seq;
      pending[id] = resolve;
      try {
        if (root.uxpHost && typeof root.uxpHost.postMessage === 'function') {
          root.uxpHost.postMessage(Object.assign({ id: id }, payload));
        } else if (root.parent && root.parent !== root) {
          root.parent.postMessage(Object.assign({ id: id }, payload), '*');
        } else {
          delete pending[id];
          resolve({ ok: false, result: 'SCCTLM_ERROR: UXP bridge unavailable' });
        }
      } catch (e) {
        delete pending[id];
        resolve({ ok: false, result: 'SCCTLM_ERROR: ' + e });
      }
    });
  }

  root.addEventListener('message', function (ev) {
    var msg = ev && ev.data ? ev.data : null;
    if (!msg || typeof msg !== 'object' || !msg.id) return;
    var resolve = pending[msg.id];
    if (!resolve) return;
    delete pending[msg.id];
    resolve(msg);
  });

  function ensureInit(cb) {
    if (initialized) { if (cb) cb(); return; }
    if (cb) readyQueue.push(cb);
    if (readyQueue.length > 1) return;
    postToUxp({ type: 'init' }).then(function (res) {
      if (res && res.ok) {
        if (res.assets) staticAssets = res.assets;
        if (res.host) hostMeta = Object.assign(hostMeta, res.host);
      }
      initialized = true;
      var q = readyQueue.slice();
      readyQueue.length = 0;
      q.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
    });
  }

  // Hide legacy WM button (retired in UXP; replaced by the dedicated Watermark tab).
  root.addEventListener('DOMContentLoaded', function () {
    ensureInit(function () {
      var buttons = document.querySelectorAll('button[onclick]');
      for (var i = 0; i < buttons.length; i += 1) {
        var attr = buttons[i].getAttribute('onclick') || '';
        var m = /^onClickButton\('([^']+)'\)$/.exec(attr);
        if (m && RETIRED_UXP_EXT[m[1]]) buttons[i].hidden = true;
      }
      var verEl = document.querySelector('.panel-version');
      if (verEl && hostMeta.version) verEl.textContent = 'v' + hostMeta.version + ' · UXP';
    });
  });

  var SE_STORAGE_KEY = 'scctlm.foto.uxp.se';
  var DEFAULT_SE = { radius: 9, detail: 3, highlightProtect: 40, opacity: 75 };

  function loadSeSettings() {
    try {
      var raw = root.localStorage && root.localStorage.getItem(SE_STORAGE_KEY);
      return raw ? Object.assign({}, DEFAULT_SE, JSON.parse(raw)) : Object.assign({}, DEFAULT_SE);
    } catch (e) { return Object.assign({}, DEFAULT_SE); }
  }

  function saveSeSettings(cfg) {
    try { if (root.localStorage) root.localStorage.setItem(SE_STORAGE_KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ }
  }

  function openSeSettingsModal(cb) {
    if (!root.document || !root.document.body) {
      postToUxp({ type: 'run', kind: 'ext', name: 'SE', arg: loadSeSettings() }).then(function (r) { if (cb) cb(r.result || 'SCCTLM_OK'); });
      return;
    }
    var cfg = loadSeSettings();
    var overlay = root.document.createElement('div');
    overlay.className = 'scctlm-foto-dialog-backdrop';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;';
    overlay.innerHTML =
      '<div style="background:#262626;color:#e4e4e2;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:14px;width:100%;max-width:270px;font:12px/1.4 var(--font-ui,sans-serif)">' +
        '<div style="font-weight:600;margin-bottom:10px">Tùy chỉnh Làm da</div>' +
        '<label style="display:flex;justify-content:space-between;margin:6px 0"><span>Bán kính mịn</span><input data-k="radius" type="number" min="1" max="40" value="' + cfg.radius + '" style="width:60px"></label>' +
        '<label style="display:flex;justify-content:space-between;margin:6px 0"><span>Giữ chi tiết</span><input data-k="detail" type="number" min="0.5" max="10" step="0.5" value="' + cfg.detail + '" style="width:60px"></label>' +
        '<label style="display:flex;justify-content:space-between;margin:6px 0"><span>Bảo vệ sáng (%)</span><input data-k="highlightProtect" type="number" min="0" max="100" value="' + cfg.highlightProtect + '" style="width:60px"></label>' +
        '<label style="display:flex;justify-content:space-between;margin:6px 0"><span>Độ mờ (%)</span><input data-k="opacity" type="number" min="10" max="100" value="' + cfg.opacity + '" style="width:60px"></label>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">' +
          '<button type="button" data-act="cancel" style="padding:5px 10px;border-radius:8px;background:#3a3a3a;color:#e4e4e2;border:0;cursor:pointer">Hủy</button>' +
          '<button type="button" data-act="save" style="padding:5px 10px;border-radius:8px;background:#44ba76;color:#0e2618;font-weight:600;border:0;cursor:pointer">Lưu</button>' +
        '</div>' +
      '</div>';
    function close(result) {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (cb) cb(result);
    }
    overlay.addEventListener('click', function (ev) {
      var act = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-act');
      if (act === 'cancel') { close('SCCTLM_CANCEL'); return; }
      if (act === 'save') {
        var next = Object.assign({}, cfg);
        var inputs = overlay.querySelectorAll('input[data-k]');
        for (var i = 0; i < inputs.length; i += 1) next[inputs[i].getAttribute('data-k')] = Number(inputs[i].value);
        saveSeSettings(next);
        postToUxp({ type: 'run', kind: 'ext', name: 'SE', arg: next }).then(function (res) {
          close(res && res.result !== undefined ? String(res.result) : 'SCCTLM_OK');
        });
      }
    });
    root.document.body.appendChild(overlay);
  }

  // --- Shared host contract (preferred by panel.js) ---
  root.scctlmFotoHost = {
    isUxp: true,
    runtime: 'UXP',
    ready: ensureInit,
    getInfo: function () { return hostMeta; },
    run: function (kind, name, arg, cb) {
      if (kind === 'ext' && name === 'SE') {
        openSeSettingsModal(cb);
        return;
      }
      var finalArg = (kind === 'ext' && name === 'DS' && arg === undefined) ? loadSeSettings() : arg;
      postToUxp({ type: 'run', kind: kind, name: name, arg: finalArg }).then(function (res) {
        if (cb) cb(res && res.result !== undefined ? String(res.result) : 'SCCTLM_ERROR: No response from UXP host');
      });
    },
    query: function (expr, cb) {
      postToUxp({ type: 'query', expr: String(expr || '') }).then(function (res) {
        if (cb) cb(res && res.result !== undefined ? String(res.result) : '');
      });
    },
    openExternal: function (url) {
      postToUxp({ type: 'openExternal', url: String(url || '') });
    },
    openCcxRelease: function () {
      var url = 'https://github.com/' + hostMeta.repo + '/releases/latest/download/' + hostMeta.ccxAsset;
      postToUxp({ type: 'openExternal', url: url });
      return url;
    },
    openPerspectiveWindow: function (cb) {
      postToUxp({ type: 'openPerspectiveWindow' }).then(function (res) {
        if (cb) cb(res);
      });
    },
    closePerspectiveWindow: function (cb) {
      postToUxp({ type: 'closePerspectiveWindow' }).then(function (res) {
        if (cb) cb(res);
      });
    }
  };

  // --- CEP compatibility shims for shared UI modules ---
  function SystemPath() {}
  SystemPath.EXTENSION = 'extension';
  SystemPath.USER_DATA = 'userData';
  SystemPath.COMMON_FILES = 'commonFiles';
  SystemPath.MY_DOCUMENTS = 'myDocuments';
  SystemPath.APPLICATION = 'application';
  SystemPath.HOST_APPLICATION = 'hostApplication';
  root.SystemPath = SystemPath;

  function CSEvent(type, scope, appId, extensionId) {
    this.type = type;
    this.scope = scope || 'APPLICATION';
    this.appId = appId || '';
    this.extensionId = extensionId || 'vn.scctlm.foto.uxp';
    this.data = '';
  }
  root.CSEvent = CSEvent;

  function CSInterface() {}
  CSInterface.prototype.getHostEnvironment = function () {
    return JSON.stringify({ appVersion: hostMeta.photoshop || '24.4.0', appName: 'PHXS' });
  };
  CSInterface.prototype.getOSInformation = function () {
    return hostMeta.os || 'macOS arm64 (UXP)';
  };
  CSInterface.prototype.getSystemPath = function () { return '/uxp-plugin'; };
  CSInterface.prototype.getExtensionID = function () { return 'vn.scctlm.foto.uxp'; };
  CSInterface.prototype.resizeContent = function () {};
  CSInterface.prototype.addEventListener = function () {};
  CSInterface.prototype.removeEventListener = function () {};
  CSInterface.prototype.dispatchEvent = function () {};
  CSInterface.prototype.openURLInDefaultBrowser = function (url) { root.scctlmFotoHost.openExternal(url); };
  CSInterface.prototype.requestOpenExtension = function (extId) {
    if (extId === 'vn.scctlm.foto.perspective') root.scctlmFotoHost.openPerspectiveWindow();
  };
  CSInterface.prototype.closeExtension = function () {
    root.scctlmFotoHost.closePerspectiveWindow();
  };
  CSInterface.prototype.evalScript = function (script, callback) {
    root.scctlmFotoHost.query(script, callback);
  };
  root.CSInterface = CSInterface;

  function normalizeRel(p) {
    return String(p || '').replace(/\\/g, '/').replace(/^\/?uxp-plugin\/(app\/)?/i, '').replace(/^\/+/, '');
  }

  root.cep = {
    encoding: { UTF8: 'UTF-8', Base64: 'Base64' },
    fs: {
      readFile: function (p) {
        var rel = normalizeRel(p);
        if (Object.prototype.hasOwnProperty.call(staticAssets.files, rel)) {
          return { err: 0, data: staticAssets.files[rel] };
        }
        return { err: 3, data: '' };
      },
      readdir: function (p) {
        var rel = normalizeRel(p).replace(/\/+$/, '');
        if (Object.prototype.hasOwnProperty.call(staticAssets.dirs, rel)) {
          return { err: 0, data: staticAssets.dirs[rel].slice() };
        }
        return { err: 3, data: [] };
      },
      stat: function (p) {
        var rel = normalizeRel(p);
        if (Object.prototype.hasOwnProperty.call(staticAssets.files, rel)) {
          return { err: 0, data: { mtime: 0, isDirectory: function () { return false; } } };
        }
        if (Object.prototype.hasOwnProperty.call(staticAssets.dirs, rel)) {
          return { err: 0, data: { mtime: 0, isDirectory: function () { return true; } } };
        }
        return { err: 3 };
      }
    }
  };
}(window));
