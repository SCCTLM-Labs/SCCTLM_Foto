// UXP port of jsx/preset-lut.jsx, jsx/color-mix.jsx, and jsx/raw-open.jsx.
// Parses .xmp Camera Raw tags (without hardcoding CrVe) and applies via Adobe Camera Raw Filter batchPlay.
'use strict';

const { getPs, getStorage, batchPlay, requireRgbDocument, runModal, readAppText, stampVisible } = require('./ps-utils.js');

// Core numeric ACR tags mapped from XMP crs:* attributes to Camera Raw Filter descriptor keys.
const ACR_NUMERIC_MAP = {
  Temperature: 'Temp', Tint: 'Tint', Exposure2012: 'Ex12', Contrast2012: 'Cr12',
  Highlights2012: 'Hi12', Shadows2012: 'Sh12', Whites2012: 'Wh12', Blacks2012: 'Bk12',
  Texture: 'Txtr', Clarity2012: 'Cl12', Dehaze: 'Dhze', Vibrance: 'Vibr', Saturation: 'Strt',
  HueAdjustmentRed: 'HSRd', HueAdjustmentOrange: 'HSOr', HueAdjustmentYellow: 'HSYl',
  HueAdjustmentGreen: 'HSGr', HueAdjustmentAqua: 'HSAq', HueAdjustmentBlue: 'HSBl',
  HueAdjustmentPurple: 'HSPr', HueAdjustmentMagenta: 'HSMg',
  SaturationAdjustmentRed: 'SSRd', SaturationAdjustmentOrange: 'SSOr', SaturationAdjustmentYellow: 'SSYl',
  SaturationAdjustmentGreen: 'SSGr', SaturationAdjustmentAqua: 'SSAq', SaturationAdjustmentBlue: 'SSBl',
  SaturationAdjustmentPurple: 'SSPr', SaturationAdjustmentMagenta: 'SSMg',
  LuminanceAdjustmentRed: 'LSRd', LuminanceAdjustmentOrange: 'LSOr', LuminanceAdjustmentYellow: 'LSYl',
  LuminanceAdjustmentGreen: 'LSGr', LuminanceAdjustmentAqua: 'LSAq', LuminanceAdjustmentBlue: 'LSBl',
  LuminanceAdjustmentPurple: 'LSPr', LuminanceAdjustmentMagenta: 'LSMg',
  GrainAmount: 'GrnA', GrainSize: 'GrnS', GrainFrequency: 'GrnF',
  PostCropVignetteAmount: 'PCVA', ShadowTint: 'ShdT',
  RedHue: 'RdHu', RedSaturation: 'RdSt', GreenHue: 'GrHu', GreenSaturation: 'GrSt',
  BlueHue: 'BlHu', BlueSaturation: 'BlSt'
};

function parseXmpToAcrDescriptor(xmpText) {
  const desc = { _obj: 'Adobe Camera Raw Filter' };
  const attrRe = /crs:([A-Za-z0-9_]+)="([^"]+)"/g;
  let m;
  while ((m = attrRe.exec(xmpText)) !== null) {
    const [, key, rawVal] = m;
    const mapped = ACR_NUMERIC_MAP[key];
    if (!mapped) continue;
    const num = Number(rawVal);
    if (!Number.isNaN(num)) desc[mapped] = num;
  }
  return desc;
}

async function applyXmpPreset(fileName) {
  requireRgbDocument();
  const xmp = await readAppText('presets/' + fileName);
  const acrDesc = parseXmpToAcrDescriptor(xmp);
  const label = String(fileName).replace(/\.xmp$/i, '');
  await runModal('SCCTLM_Foto: Preset ' + label, async () => {
    await stampVisible('Preset: ' + label);
    await batchPlay([acrDesc]);
  });
  return 'SCCTLM_OK';
}

async function applyColorMix(spec) {
  requireRgbDocument();
  const parts = String(spec || '').split(',').filter(Boolean);
  if (!parts.length) throw new Error('Chưa chọn màu để áp dụng');

  await runModal('SCCTLM_Foto: Mix màu', async () => {
    for (const part of parts) {
      const [id, opStr] = part.split(':');
      const opacity = Math.max(0, Math.min(100, Number(opStr || 100)));
      const xmp = await readAppText('presets/colors/' + id + '.xmp');
      const acrDesc = parseXmpToAcrDescriptor(xmp);
      await stampVisible('Màu ' + id);
      await batchPlay([
        acrDesc,
        {
          _obj: 'set',
          _target: [{ _ref: 'layer', _enum: 'ordinal', _value: 'targetEnum' }],
          to: { _obj: 'layer', opacity: { _unit: 'percentUnit', _value: opacity } }
        }
      ]);
    }
  });
  return 'SCCTLM_OK';
}

async function openRaw() {
  const fs = getStorage();
  const { app } = getPs();
  const file = await fs.getFileForOpening({
    types: ['cr2', 'cr3', 'nef', 'arw', 'dng', 'raf', 'orf', 'rw2', 'jpg', 'jpeg', 'png', 'tif', 'tiff', 'psd']
  });
  if (!file) return 'SCCTLM_CANCEL';
  await runModal('SCCTLM_Foto: Mở RAW', async () => {
    await app.open(file);
  }, { suspendHistory: false });
  return 'SCCTLM_OK';
}

function getDocInfo() {
  const { app } = getPs();
  if (!app.documents || !app.documents.length) return '';
  const doc = app.activeDocument;
  return [doc.id, Math.round(doc.width), Math.round(doc.height), String(doc.mode || 'RGB')].join('|');
}

async function getDocThumbnail(maxSide) {
  const { app, imaging } = getPs();
  if (!app.documents || !app.documents.length) return 'SCCTLM_NO_DOCUMENT';
  if (!imaging || typeof imaging.getPixels !== 'function') return '';
  const doc = app.activeDocument;
  const w = Math.round(doc.width);
  const h = Math.round(doc.height);
  const cap = Math.max(64, Math.min(320, Number(maxSide) || 180));
  const scale = Math.min(1, cap / Math.max(w, h, 1));
  const tw = Math.max(1, Math.round(w * scale));
  const th = Math.max(1, Math.round(h * scale));
  let b64 = '';
  await runModal('SCCTLM_Foto: Thumbnail', async () => {
    const res = await imaging.getPixels({ documentID: doc.id, targetSize: { width: tw, height: th }, colorSpace: 'RGB' });
    try {
      b64 = await imaging.encodeImageData({ imageData: res.imageData, base64: true });
    } finally {
      if (res && res.imageData && typeof res.imageData.dispose === 'function') res.imageData.dispose();
    }
  }, { suspendHistory: false });
  return b64 ? ('data:image/jpeg;base64,' + b64 + '|' + w + '|' + h + '|' + doc.id) : '';
}

module.exports = { parseXmpToAcrDescriptor, applyXmpPreset, applyColorMix, openRaw, getDocInfo, getDocThumbnail };
