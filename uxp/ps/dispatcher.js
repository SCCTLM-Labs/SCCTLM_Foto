// Central UXP command & query dispatcher for SCCTLM_Foto (Apple Silicon Native / UXP).
'use strict';

const beforeAfter = require('./before-after.js');
const artboard = require('./artboard.js');
const layoutGrid = require('./layout-grid.js');
const presetsColor = require('./presets-color.js');
const brushRim = require('./brush-rim.js');
const watermarkExif = require('./watermark-exif.js');
const retouchClean = require('./retouch-clean.js');
const retouchSkinDs = require('./retouch-skin-ds.js');
const retouchLegacy = require('./retouch-legacy.js');
const batchRunner = require('./batch-runner.js');
const perspective = require('./perspective.js');

const TRACKED_EXT = /^(DS|WT|RE|DB|LS|BTNPFSD2|TC|SH)$/;

function tracksLayers(kind, name) {
  return kind === 'doa' || kind === 'preset' || kind === 'colormix' || kind === 'play' || (kind === 'ext' && TRACKED_EXT.test(name));
}

function restoresHidden(kind, name) {
  return kind === 'frame' || kind === 'wm' || kind === 'artboard' || (kind === 'ext' && name === 'BA');
}

async function run(kind, name, arg) {
  try {
    if (restoresHidden(kind, name)) await beforeAfter.ensureShown();
    const snap = tracksLayers(kind, name) ? beforeAfter.snapshotBefore() : null;
    let res = 'SCCTLM_OK';

    if (kind === 'doa') {
      res = await retouchClean.runDoa(name);
    } else if (kind === 'ext') {
      if (name === 'BEFOREAFTER') res = await beforeAfter.toggle();
      else if (name === 'OPENRAW') res = await presetsColor.openRaw();
      else if (name === 'BPP' || name === 'BPPRESET') res = await brushRim.setupPenPressure();
      else if (name === 'RIMCOLOR') res = await brushRim.setRimLightColor(arg);
      else if (name === 'BUGFIX') res = 'SCCTLM_OK';
      else if (name === 'DS') res = await retouchSkinDs.runDS(arg);
      else if (name === 'SE') res = await retouchSkinDs.runSE(arg);
      else if (name === 'RE') res = await retouchLegacy.runRE();
      else if (name === 'TC') res = await retouchLegacy.runTC();
      else if (name === 'SH') res = await retouchLegacy.runSH();
      else if (name === 'BA') res = await batchRunner.runBA();
      else if (name === 'WM') return 'SCCTLM_ERROR#0: Chức năng Chữ/Logo cũ đã được thay thế bằng tab Watermark trên bản Apple Silicon Native.';
      else {
        const cleanRes = await retouchClean.runCleanExt(name);
        if (!cleanRes) return 'SCCTLM_ERROR#0: Missing command: ' + name;
        res = cleanRes;
      }
    } else if (kind === 'preset') {
      res = await presetsColor.applyXmpPreset(name);
    } else if (kind === 'colormix') {
      res = await presetsColor.applyColorMix(name);
    } else if (kind === 'ensure') {
      res = await brushRim.ensureAndPlayAction(name, false);
    } else if (kind === 'play') {
      res = await brushRim.ensureAndPlayAction(name, true);
    } else if (kind === 'artboard') {
      res = await artboard.run(name);
    } else if (kind === 'layoutgrid') {
      res = await layoutGrid.run(name, arg);
    } else if (kind === 'frame') {
      res = await watermarkExif.drawFrameOrWatermark(name, 'Khung EXIF');
    } else if (kind === 'wm') {
      res = await watermarkExif.drawFrameOrWatermark(name, 'Watermark');
    } else if (kind === 'shortcut') {
      return 'SCCTLM_ERROR#0: Phím tắt Action tự động chưa khả dụng trong sandbox UXP; bạn có thể gán phím trong Photoshop > Edit > Keyboard Shortcuts.';
    } else if (kind === 'persp') {
      res = await perspective.run(name);
    } else {
      return 'SCCTLM_ERROR#0: Missing command: ' + kind;
    }

    if (snap && res !== 'SCCTLM_EXISTS') beforeAfter.recordAfter(snap);
    return res;
  } catch (err) {
    if (err && err.code === 'SCCTLM_NO_DOCUMENT') return 'SCCTLM_NO_DOCUMENT';
    if (err && (err.number === 8007 || /cancel/i.test(String(err.message || '')))) return 'SCCTLM_CANCEL';
    return 'SCCTLM_ERROR#0: ' + (err && err.message ? err.message : String(err));
  }
}

// Handles lightweight evalScript queries from shared UI controls (brush sliders, EXIF read, diagnostics, before-after state).
async function query(expr) {
  const code = String(expr || '');
  if (code.includes('BEFOREAFTER')) return beforeAfter.state();
  if (code.includes('_ext_BRUSH.get()')) return await brushRim.getBrushSizeHardness();
  if (code.includes('_ext_BRUSH.getColor()')) return await brushRim.getForegroundHex();
  if (code.includes('_ext_BRUSH.getOpacity()')) return '100';
  let m;
  if ((m = /_ext_BRUSH\.set\((\d+),(\d+)\)/.exec(code))) return await brushRim.setBrushSizeHardness(m[1], m[2]);
  if ((m = /_ext_BRUSH\.setColor\("([^"]+)"\)/.exec(code))) return await brushRim.setForegroundHex(m[1]);
  if ((m = /_ext_BRUSH\.setOpacity\((\d+)\)/.exec(code))) return await brushRim.setBrushOpacity(m[1]);
  if (code.includes('_ext_BPP.state()')) return '1';
  if (code.includes('_ext_EYEDROPPER')) return await brushRim.selectEyedropper();
  if (code.includes('_ext_EXIFFRAME.read()')) return await watermarkExif.readExif();
  if (code.includes('_ext_EXIFFRAME.fonts()')) return watermarkExif.listFonts();
  if (code.includes('_ext_WMDRAW.existing()')) return watermarkExif.existingGroup();
  if (code.includes('_ext_WMDRAW.remove()')) return await watermarkExif.removeExisting();
  if (code.includes('_ext_RIMCOLOR.available()')) return '1';
  if (code.includes('_ext_RIMCOLOR.getOpacity()')) return '100';
  if (code.includes('_ext_PERSPECTIVE.info()')) return perspective.info();
  if ((m = /_ext_PERSPECTIVE\.thumbnail\((\d+)\)/.exec(code))) return await perspective.thumbnail(Number(m[1]));
  if (code.includes('_ext_PERSPECTIVE.exportFull()')) return await perspective.exportFull();
  if (code.includes('scctlmFotoReady')) {
    return JSON.stringify({ ready: true, runtime: 'UXP', errors: [], loadMs: 0 });
  }
  return '';
}

module.exports = {
  PORTED_EXT: ['DS', 'SE', 'RE', 'TC', 'SH', 'BA', 'WT', 'DB', 'LS', 'BTNPFSD2', 'BEFOREAFTER', 'OPENRAW'],
  run,
  query
};
