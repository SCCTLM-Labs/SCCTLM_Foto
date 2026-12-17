// Adaptive Wide Angle ("Phối cảnh") UXP host bridge for Photoshop (Apple Silicon & Windows native).
'use strict';

const { getPs, getStorage, batchPlay, requireDocument, requireRgbDocument, runModal } = require('./ps-utils.js');

const LAYER_NAME = 'Phối cảnh (AWA)';
const BORDER_EXPAND_PX = 3;

function bytesToBase64(uint8) {
  if (typeof Buffer !== 'undefined') return Buffer.from(uint8).toString('base64');
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < uint8.length; i += chunk) {
    bin += String.fromCharCode.apply(null, uint8.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64) {
  const clean = String(b64 || '').replace(/^data:image\/[a-z]+;base64,/i, '');
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(clean, 'base64'));
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function info() {
  const { app } = getPs();
  if (!app.documents || !app.documents.length) return '';
  const doc = app.activeDocument;
  const w = Math.round(Number(doc.width || 0));
  const h = Math.round(Number(doc.height || 0));
  const mode = String(doc.mode || '').replace(/^DocumentMode\./, '').toUpperCase().replace('COLOR', '');
  const normMode = mode.includes('RGB') ? 'RGB' : (mode || 'RGB');
  return [doc.id, w, h, normMode].join('|');
}

async function exportSnapshot(maxSide, isFull) {
  const { app } = getPs();
  if (!app.documents || !app.documents.length) return 'SCCTLM_NO_DOCUMENT';
  const fs = getStorage();
  const { formats } = require('uxp').storage;

  return await runModal(isFull ? 'Xuất ảnh gốc (Phối cảnh)' : 'Xem trước Phối cảnh', async () => {
    const doc = requireDocument();
    const origId = doc.id;
    const w = Math.round(Number(doc.width || 0));
    const h = Math.round(Number(doc.height || 0));
    const tempFolder = await fs.getTemporaryFolder();
    const ext = isFull ? 'png' : 'jpg';
    const fileName = `scctlm-persp-${isFull ? 'full' : 'thumb'}-${origId}.${ext}`;
    const entry = await tempFolder.createFile(fileName, { overwrite: true });
    const token = fs.createSessionToken(entry);

    // Duplicate flattened non-destructively
    await batchPlay([
      {
        _obj: 'duplicate',
        _target: [{ _ref: 'document', _enum: 'ordinal', _value: 'first' }],
        name: 'scctlm-persp-tmp',
        merged: true
      }
    ]);
    try {
      const scale = isFull ? 1 : Math.min(1, Number(maxSide || 1024) / Math.max(1, w, h));
      if (scale < 1) {
        await batchPlay([
          {
            _obj: 'imageSize',
            width: { _unit: 'pixelsUnit', _value: Math.max(1, Math.round(w * scale)) },
            height: { _unit: 'pixelsUnit', _value: Math.max(1, Math.round(h * scale)) },
            interfaceIconFrameDimmed: { _enum: 'interpolationType', _value: 'bicubicSharper' }
          }
        ]);
      }
      const saveAs = isFull
        ? { _obj: 'PNGFormat', method: { _enum: 'PNGMethod', _value: 'quick' }, PNGInterlaceType: { _enum: 'PNGInterlaceType', _value: 'PNGInterlaceNone' } }
        : { _obj: 'JPEG', extendedQuality: 8, matteColor: { _enum: 'matteColor', _value: 'none' } };
      await batchPlay([
        { _obj: 'save', as: saveAs, in: { _path: token, _kind: 'local' }, copy: true, lowerCase: true }
      ]);
    } finally {
      await batchPlay([{ _obj: 'close', saving: { _enum: 'yesNo', _value: 'no' } }]);
    }

    const buf = await entry.read({ format: formats.binary });
    const b64 = bytesToBase64(new Uint8Array(buf));
    const mime = isFull ? 'image/png' : 'image/jpeg';
    return JSON.stringify({ dataUrl: `data:${mime};base64,${b64}`, width: w, height: h, id: origId });
  }, { suspendHistory: false });
}

async function applyBorderAction(action, crop) {
  if (!action || action === 'none') return;
  if (action === 'autoCrop') {
    if (crop && crop.right > crop.left && crop.bottom > crop.top) {
      await batchPlay([
        {
          _obj: 'crop',
          to: {
            _obj: 'rectangle',
            top: { _unit: 'pixelsUnit', _value: crop.top },
            left: { _unit: 'pixelsUnit', _value: crop.left },
            bottom: { _unit: 'pixelsUnit', _value: crop.bottom },
            right: { _unit: 'pixelsUnit', _value: crop.right }
          },
          angle: { _unit: 'angleUnit', _value: 0 },
          delete: true
        }
      ]);
    } else {
      await batchPlay([{ _obj: 'trim', trimBasedOn: { _enum: 'trimBasedOn', _value: 'transparency' }, top: true, bottom: true, left: true, right: true }]);
    }
    return;
  }

  // Select active layer transparency -> invert -> expand 3px
  await batchPlay([
    {
      _obj: 'set',
      _target: [{ _ref: 'channel', _property: 'selection' }],
      to: { _ref: 'channel', _enum: 'channel', _value: 'transparencyEnum' }
    },
    { _obj: 'inverse' },
    { _obj: 'expand', by: { _unit: 'pixelsUnit', _value: BORDER_EXPAND_PX }, selectionModifyEffectAtCanvasBounds: false }
  ]);

  if (action === 'contentAware') {
    await batchPlay([
      {
        _obj: 'fill',
        using: { _enum: 'fillContents', _value: 'contentAware' },
        opacity: { _unit: 'percentUnit', _value: 100 },
        mode: { _enum: 'blendMode', _value: 'normal' }
      },
      { _obj: 'set', _target: [{ _ref: 'channel', _property: 'selection' }], to: { _enum: 'ordinal', _value: 'none' } }
    ]);
  }
}

async function run(spec) {
  if (!spec || typeof spec !== 'object') return 'SCCTLM_ERROR#0: Invalid perspective spec';
  const fs = getStorage();
  const { formats } = require('uxp').storage;

  if (spec.action === 'border') {
    requireRgbDocument();
    await runModal('Xử lý viền phối cảnh', async () => {
      await applyBorderAction(spec.borderAction, spec.crop);
    });
    return 'SCCTLM_OK';
  }

  const doc = requireRgbDocument();
  if (Math.round(Number(doc.width)) !== spec.width || Math.round(Number(doc.height)) !== spec.height) {
    throw new Error('Ảnh đã đổi kích thước, hãy làm mới và áp dụng lại.');
  }
  if (typeof spec.pngBase64 !== 'string' || !spec.pngBase64) {
    throw new Error('Thiếu dữ liệu ảnh sau khi uốn phối cảnh.');
  }

  const tempFolder = await fs.getTemporaryFolder();
  const outEntry = await tempFolder.createFile(`scctlm-persp-out-${Date.now()}.png`, { overwrite: true });
  await outEntry.write(base64ToBytes(spec.pngBase64), { format: formats.binary });
  const token = fs.createSessionToken(outEntry);

  await runModal(LAYER_NAME, async () => {
    await batchPlay([
      {
        _obj: 'placeEvent',
        null: { _path: token, _kind: 'local' },
        freeTransformCenterState: { _enum: 'quadCenterState', _value: 'QCSAverage' },
        offset: {
          _obj: 'offset',
          horizontal: { _unit: 'pixelsUnit', _value: 0 },
          vertical: { _unit: 'pixelsUnit', _value: 0 }
        }
      },
      { _obj: 'rasterizeLayer', _target: [{ _ref: 'layer', _enum: 'ordinal', _value: 'targetEnum' }] },
      { _obj: 'set', _target: [{ _ref: 'layer', _enum: 'ordinal', _value: 'targetEnum' }], to: { _obj: 'layer', name: LAYER_NAME } }
    ]);
    if (spec.borderAction && spec.borderAction !== 'none') {
      await applyBorderAction(spec.borderAction, spec.crop);
    }
  });

  try { await outEntry.delete(); } catch (e) { /* ignore */ }
  return 'SCCTLM_OK';
}

module.exports = {
  info,
  thumbnail: (maxSide) => exportSnapshot(maxSide, false),
  exportFull: () => exportSnapshot(0, true),
  run
};
