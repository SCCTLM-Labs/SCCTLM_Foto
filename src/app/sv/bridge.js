// Single gateway to the ExtendScript engine. All calls return Promises of parsed JSON.
(function (global) {
  'use strict';

  // The app runs inside the loader's iframe; CSInterface expects the bridge on this window.
  try {
    if (!global.__adobe_cep__ && global.parent && global.parent.__adobe_cep__) {
      global.__adobe_cep__ = global.parent.__adobe_cep__;
    }
  } catch (ignore) { /* parent not reachable: bridge stays unavailable */ }

  var cs = global.__adobe_cep__ && typeof CSInterface !== 'undefined' ? new CSInterface() : null;

  // JSON text is a valid ExtendScript expression. U+2028/2029 are legal in JSON but are line
  // terminators in ExtendScript, so they are escaped explicitly.
  function jsonText(value) {
    return JSON.stringify(value)
      .split(String.fromCharCode(0x2028)).join('\\u2028')
      .split(String.fromCharCode(0x2029)).join('\\u2029');
  }

  function literal(value) {
    return jsonText(String(value));
  }

  function rawEval(code) {
    return new Promise(function (resolve) {
      if (!cs) { resolve('EvalScript error.'); return; }
      cs.evalScript(code, resolve);
    });
  }

  // The engine lives in app/jsx so updates replace it with the rest of the app (the manifest
  // cannot name it, because the manifest never changes after install). Loaded once, before any call.
  var engineLoaded = null;
  function loadEngine() {
    if (!engineLoaded) {
      var base = global.location.href.replace(/[?#].*$/, '').replace(/[^\/]*$/, '').replace(/^file:\/\/\/?/, '');
      base = decodeURIComponent(base);
      if (!/^[A-Za-z]:/.test(base)) base = '/' + base;
      var evalExpr = 'try{$.evalFile(File(' + jsonText(base + 'jsx/engine.jsx') + '));"ok";}catch(e){"LOAD_ERR:"+(e&&e.message?e.message:String(e));}';
      engineLoaded = rawEval(evalExpr).then(function (r) {
        if (r !== 'ok') { engineLoaded = null; throw new Error('Không tải được engine: ' + r); }
      });
    }
    return engineLoaded;
  }

  function evalScript(code, retried) {
    return new Promise(function (resolve, reject) {
      if (!cs) { reject(new Error('Không có kết nối CEP')); return; }
      loadEngine().then(function () { return rawEval(code); }).then(function (result) {
        if (!retried && typeof result === 'string' && /is not a function/i.test(result)) {
          engineLoaded = null;
          evalScript(code, true).then(resolve, reject);
          return;
        }
        if (result === 'EvalScript error.') { reject(new Error('Lỗi script Photoshop')); return; }
        try { resolve(JSON.parse(result)); }
        catch (e) { reject(new Error('Engine trả về kết quả không hợp lệ: ' + result)); }
      }).catch(reject);
    });
  }

  // Deduplicate concurrent calls to passive read-only ExtendScript queries so Illustrator's
  // single-threaded main loop never queues overlapping inspections.
  var inFlightReads = {};
  function dedupeRead(key, code) {
    if (inFlightReads[key]) return inFlightReads[key];
    var p = evalScript(code);
    var clear = function () { if (inFlightReads[key] === p) inFlightReads[key] = null; };
    p.then(clear, clear);
    inFlightReads[key] = p;
    return p;
  }

  global.Bridge = {
    available: !!cs,
    cs: cs,
    loadEngine: loadEngine,
    literal: literal,
    listArtboards: function () { return dedupeRead('listArtboards', 'listArtboards()'); },
    selectionSize: function () { return evalScript('engineSelectionSize()'); },

    layoutGridCall: function (script) {
      if (script === 'SCCTLMLayout.info()') return dedupeRead('layoutGridInfo', script);
      if (!/^SCCTLMLayout\.(apply|clear)\("/.test(script)) return Promise.reject(new Error('Lệnh lưới không hợp lệ'));
      return evalScript(script);
    },
    layoutGridApplyLayout: function (job) { return evalScript('layoutGridApplyLayout(' + literal(JSON.stringify(job)) + ')'); },
    layoutGridReadText: function (job) { return evalScript('layoutGridReadText(' + literal(JSON.stringify(job || {})) + ')'); },
    setColorSpace: function (space) { return evalScript('engineSetDocumentColorSpace(' + literal(space) + ')'); },
    resizeArtboards: function (job) { return evalScript('engineResizeArtboards(' + literal(JSON.stringify(job)) + ')'); },
    createArtboards: function (spec) { return evalScript('engineCreateArtboards(' + literal(JSON.stringify(spec)) + ')'); },
    runJob: function (job) { return evalScript('runExport(' + literal(JSON.stringify(job)) + ')'); },
    runPdfJob: function (job) { return evalScript('runPdfExport(' + literal(JSON.stringify(job)) + ')'); },
    estimatePdf: function (job) { return evalScript('estimatePdf(' + literal(JSON.stringify(job)) + ')'); },
    profilePdfDoc: function () { return dedupeRead('profilePdfDoc', 'profilePdfDoc()'); },
    gridInspect: function (job) { return evalScript('gridInspect(' + literal(JSON.stringify(job || {})) + ')'); },
    gridGenerate: function (job) { return evalScript('gridGenerate(' + literal(JSON.stringify(job)) + ')'); },
    gridRestyle: function (job) { return evalScript('gridRestyle(' + literal(JSON.stringify(job || {})) + ')'); },
    gridClear: function () { return evalScript('gridClear()'); },
    colorContext: function () { return evalScript('colorPickerContext()'); },
    colorConvert: function (job) { return evalScript('colorConvert(' + literal(JSON.stringify(job)) + ')'); },
    colorApply: function (job) { return evalScript('colorApply(' + literal(JSON.stringify(job)) + ')'); },
    offsetShape: function () { return evalScript('offsetShapeFromSelection()'); },
    offsetCreate: function (job) { return evalScript('engineOffsetPath(' + literal(JSON.stringify(job)) + ')'); },
    offsetDetect: function () { return evalScript('offsetDetectExisting()'); },
    offsetUpdate: function (job) { return evalScript('offsetUpdateExisting(' + literal(JSON.stringify(job)) + ')'); },
    offsetInspect: function () { return dedupeRead('offsetInspect', 'offsetInspectSelection()'); },
    typeLabPeek: function () { return dedupeRead('typeLabPeek', 'typeLabPeek()'); },
    typeLabGet: function () { return dedupeRead('typeLabGet', 'typeLabGet()'); },
    typeLabInsert: function (job) { return evalScript('typeLabInsert(' + literal(JSON.stringify(job)) + ')'); },
    alignObjects: function (job) { return evalScript('engineAlignObjects(' + literal(JSON.stringify(job || {})) + ')'); },
    superellipseInspect: function () { return dedupeRead('superellipseInspect', 'superellipseInspect()'); },
    superellipseApply: function (job) { return evalScript('superellipseApply(' + literal(JSON.stringify(job)) + ')'); },
    superellipseRestore: function () { return evalScript('superellipseRestore()'); },
    superellipseCreate: function (job) { return evalScript('superellipseCreate(' + literal(JSON.stringify(job)) + ')'); },
    relinkPeek: function () { return dedupeRead('relinkPeek', 'relinkPeek()'); },
    relinkScan: function (job) { return evalScript('relinkScan(' + literal(JSON.stringify(job || {})) + ')'); },
    relinkApply: function (job) { return evalScript('relinkApply(' + literal(JSON.stringify(job)) + ')'); },
    relinkEmbed: function (job) { return evalScript('relinkEmbed(' + literal(JSON.stringify(job || {})) + ')'); },
    relinkSelect: function (index) { return evalScript('relinkSelect(' + Number(index) + ')'); },
    colorSafeInfo: function () { return evalScript('colorSafeInfo()'); },
    pdfUnpackClean: function (job) { return evalScript('pdfUnpackClean(' + literal(JSON.stringify(job)) + ')'); },
    colorSafeVivid: function (job) { return evalScript('colorSafeVivid(' + literal(JSON.stringify(job)) + ')'); },
    colorSafeConvert: function (job) { return evalScript('colorSafeConvert(' + literal(JSON.stringify(job)) + ')'); },
    textSwapRead: function (job) { return evalScript('textSwapRead(' + literal(JSON.stringify(job || {})) + ')'); },
    textSwapApply: function (job) { return evalScript('textSwapApply(' + literal(JSON.stringify(job)) + ')'); },
    typeRead: function () { return dedupeRead('typeRead', 'typeRead()'); },
    typeText: function () { return evalScript('typeText()'); },
    typeApply: function (job) { return evalScript('typeApply(' + literal(JSON.stringify(job)) + ')'); },
    typeVariant: function (job) { return evalScript('typeVariant(' + literal(JSON.stringify(job)) + ')'); },
    typeInsert: function (job) { return evalScript('typeInsert(' + literal(JSON.stringify(job)) + ')'); },
    typeOutline: function (job) { return evalScript('typeOutline(' + literal(JSON.stringify(job)) + ')'); },
    typePara: function (job) { return evalScript('typePara(' + literal(JSON.stringify(job)) + ')'); },
    typeWrapRead: function () { return dedupeRead('typeWrapRead', 'typeWrapRead()'); },
    typeWrapKeep: function (job) { return evalScript('typeWrapKeep(' + literal(JSON.stringify(job)) + ')'); },
    typeWrapLines: function (job) { return evalScript('typeWrapLines(' + literal(JSON.stringify(job)) + ')'); },
    typeBulletCapture: function () { return evalScript('typeBulletCapture()'); },
    typeBulletSet: function (job) { return evalScript('typeBulletSet(' + literal(JSON.stringify(job)) + ')'); },
    typeBulletOff: function () { return evalScript('typeBulletOff()'); },
    typeSnap: function (job) { return evalScript('typeSnap(' + literal(JSON.stringify(job)) + ')'); },
    typeEnvelope: function (job) { return evalScript('typeEnvelope(' + literal(JSON.stringify(job)) + ')'); },
    typeAlignInk: function (job) { return evalScript('typeAlignInk(' + literal(JSON.stringify(job)) + ')'); },
    qrInspect: function () { return dedupeRead('qrInspect', 'qrInspect()'); },
    qrCaptureSelection: function () { return evalScript('qrCaptureSelection()'); },
    qrClearPinned: function () { return evalScript('qrClearPinned()'); },
    qrCreate: function (job) { return evalScript('qrCreate(' + literal(JSON.stringify(job)) + ')'); },
    // names: every artboard name in index order, so de-duplication matches the engine.
    previewName: function (template, ctx, names, index, isRaster, scaleCount) {
      return evalScript('(function(){var c=' + jsonText(ctx) + ';c.artboard=uniqueArtboardNames(' +
        jsonText(names) + ')[' + Number(index) + '];return JSON.stringify({name:buildFileBaseName(' +
        'templateForScales(' + literal(template) + ',' + (isRaster ? 'true' : 'false') + ',' + Number(scaleCount) +
        '),c)});})()');
    }
  };
}(window));
