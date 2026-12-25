

(function (root) {
  'use strict';

  var DEFAULT_KEEP = ['VNĐ', 'VND', 'USD', 'TP.HCM', 'HCM', 'TP', 'SCCTLM', 'MHK', 'UBND', 'THPT', 'THCS', 'CEO', 'PDF', 'AI', 'SL', 'ĐT', 'KT', 'QR', 'COVID'];

  var LETTER = /[\p{L}\p{M}]/u;
  function isLetter(ch) { return LETTER.test(ch); }

  function diffSameLength(a, b) {
    var out = [], i = 0;
    if (a.length !== b.length) return [{ s: 0, e: a.length, to: b, from: a }];
    while (i < a.length) {
      if (a.charAt(i) === b.charAt(i)) { i++; continue; }
      var j = i;
      while (j < a.length && a.charAt(j) !== b.charAt(j)) j++;
      out.push({ s: i, e: j, to: b.substring(i, j), from: a.substring(i, j) });
      i = j;
    }
    return out;
  }

  function applyChanges(text, changes) {
    var out = '', at = 0;
    for (var i = 0; i < changes.length; i++) {
      out += text.substring(at, changes[i].s) + changes[i].to;
      at = changes[i].e;
    }
    return out + text.substring(at);
  }

  function up1(c) { var u = c.toUpperCase(); return u.length === c.length ? u : c; }
  function lo1(c) { var l = c.toLowerCase(); return l.length === c.length ? l : c; }
  function mapChars(s, f) { var o = ''; for (var i = 0; i < s.length; i++) o += f(s.charAt(i)); return o; }

  function keepMap(keep) {
    var m = {};
    (keep || DEFAULT_KEEP).forEach(function (w) { if (w) m[mapChars(String(w), lo1)] = String(w); });
    return m;
  }
  var WORD = /[\p{L}\p{M}\p{N}]+(?:[.'’][\p{L}\p{M}\p{N}]+)*/gu;

  function caseText(text, mode, keep) {
    var km = keepMap(keep), out;
    if (mode === 'upper') out = mapChars(text, up1);
    else if (mode === 'lower') out = mapChars(text, lo1);
    else if (mode === 'toggle') out = mapChars(text, function (c) { var u = up1(c); return u !== c ? u : lo1(c); });
    else if (mode === 'title') {
      out = text.replace(WORD, function (w) { return mapChars(w.charAt(0), up1) + mapChars(w.substring(1), lo1); });
    } else if (mode === 'sentence') {
      out = mapChars(text, lo1);
      var start = true, arr = out.split('');
      for (var i = 0; i < arr.length; i++) {
        var c = arr[i];
        if (start && isLetter(c)) { arr[i] = up1(c); start = false; }
        else if (/[.!?…\r\n]/.test(c)) start = true;
        else if (isLetter(c) || /\d/.test(c)) start = false;
      }
      out = arr.join('');
    } else return [];
    if (mode !== 'upper') {

      out = out.replace(WORD, function (w) { var k = km[mapChars(w, lo1)]; return k && k.length === w.length ? k : w; });
    } else {
      out = out.replace(WORD, function (w) { var k = km[mapChars(w, lo1)]; return k && k.length === w.length && /[a-zà-ỹ]/.test(k) ? k : w; });
    }
    return diffSameLength(text, out);
  }

  var NUM = /(\d[\d.,]*\d|\d)/g;
  function isDate(tok) { return /^\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}$/.test(tok); }
  function isPhone(tok) { var d = tok.replace(/\D/g, ''); return /^0/.test(d) && d.length >= 9 && d.length <= 11 && /[.,]/.test(tok) && !/^\d{1,3}(?:[.,]\d{3})+$/.test(tok.replace(/^0+/, '1')); }

  function readNum(tok) {
    var dots = (tok.match(/\./g) || []).length, commas = (tok.match(/,/g) || []).length;
    var dec = '';
    if (dots && commas) dec = tok.lastIndexOf('.') > tok.lastIndexOf(',') ? '.' : ',';
    else if (dots + commas === 1) {
      var sep = dots ? '.' : ',', parts = tok.split(sep);
      dec = parts[1].length === 3 ? '' : sep;
    }
    var intPart = tok, frac = '';
    if (dec) { var k = tok.lastIndexOf(dec); intPart = tok.substring(0, k); frac = tok.substring(k + 1); }
    var groups = intPart.split(/[.,]/), odd = false;
    if (groups.length > 1) {
      for (var g = 1; g < groups.length; g++) if (groups[g].length !== 3) odd = true;
      if (groups[0].length > 3 || groups[0].length === 0) odd = true;
    }
    if (frac && /[.,]/.test(frac)) return { ok: false };
    return { ok: true, int: groups.join(''), frac: frac, odd: odd, grouped: groups.length > 1 };
  }
  function group(intDigits, sep) {
    var s = intDigits.replace(/^0+(?=\d)/, ''), out = '';
    while (s.length > 3) { out = sep + s.substring(s.length - 3) + out; s = s.substring(0, s.length - 3); }
    return s + out;
  }
  var MONEY_NEAR = /^\s?(?:đ|₫|vnđ|vnd|đồng|k\b|tr\b|triệu|nghìn|ngàn|\$|usd)/i;

  function numbers(text, op, opts) {
    var out = [], m, style = (opts && opts.style) || 'vn';
    NUM.lastIndex = 0;
    while ((m = NUM.exec(text)) !== null) {
      var tok = m[0], s = m.index, e = s + tok.length;
      var prev = text.charAt(s - 1), next = text.charAt(e);
      if (/[\p{L}]/u.test(prev) && !/[\s]/.test(prev)) { if (!/[$₫]/.test(prev)) continue; }
      if (isDate(tok) || /^:/.test(next) || prev === ':') continue;
      if (isPhone(tok)) continue;
      var to = null, flag = '';
      if (op === 'swap') {
        if (!/[.,]/.test(tok)) continue;
        to = tok.replace(/[.,]/g, function (c) { return c === '.' ? ',' : '.'; });
      } else {
        var n = readNum(tok);
        if (!n.ok) continue;
        var near = MONEY_NEAR.test(text.substring(e)) || /[$₫]\s?$/.test(text.substring(Math.max(0, s - 2), s));
        if (op === 'vn' || op === 'en') {
          if (!/[.,]/.test(tok) && n.int.length < 5 && !near) continue;
          var ts = op === 'vn' ? '.' : ',', ds = op === 'vn' ? ',' : '.';
          to = (n.int.length >= 4 && (n.grouped || n.int.length >= 5 || near) ? group(n.int, ts) : n.int) + (n.frac ? ds + n.frac : '');
        } else if (op === 'group') {
          if (n.grouped && !n.odd) continue;
          if (n.int.length < 5 && !(near && n.int.length === 4)) continue;
          to = group(n.int, style === 'en' ? ',' : style === 'space' ? ' ' : '.') + (n.frac ? (style === 'en' ? '.' : ',') + n.frac : '');
        } else if (op === 'ungroup') {
          if (!n.grouped) continue;
          to = n.int + (n.frac ? (tok.charAt(tok.length - n.frac.length - 1)) + n.frac : '');
        } else return [];
        if (n.odd) flag = 'check';
      }
      if (to !== null && to !== tok) out.push({ s: s, e: e, to: to, from: tok, flag: flag });
    }
    return out;
  }

  var CUR = /(\d[\d.,]*)(\s?)(vnđ|vnd|đồng|đ|₫)(?![\p{L}])/giu;
  function money(text, opts) {
    var target = (opts && opts.currency) || 'VNĐ', space = opts && opts.space !== undefined ? !!opts.space : (target.length > 1);
    var out = [], m;
    CUR.lastIndex = 0;
    while ((m = CUR.exec(text)) !== null) {

      if (/^đồng$/i.test(m[3]) && m[1].replace(/\D/g, '').length < 3) continue;
      var s = m.index + m[1].length, e = m.index + m[0].length, from = m[2] + m[3], to = (space ? ' ' : '') + target;
      if (from !== to) out.push({ s: s, e: e, to: to, from: from });
    }
    return out;
  }

  var KTR = /(\d+(?:[.,]\d+)?)\s?(k|tr|triệu)(?![\p{L}])/giu;
  function kTr(text, opts) {
    var target = (opts && opts.currency) || 'đ', space = target.length > 1 ? ' ' : '';
    var out = [], m;
    KTR.lastIndex = 0;
    while ((m = KTR.exec(text)) !== null) {
      var v = parseFloat(m[1].replace(',', '.')), mul = /^k$/i.test(m[2]) ? 1e3 : 1e6;
      var n = Math.round(v * mul);
      if (!isFinite(n) || n <= 0) continue;
      out.push({ s: m.index, e: m.index + m[0].length, to: group(String(n), '.') + space + target, from: m[0] });
    }
    return out;
  }

  var CLUSTER = /\p{L}\p{M}+/gu;
  function nfc(text) {
    var out = [], m;
    if (!String.prototype.normalize) return out;
    CLUSTER.lastIndex = 0;
    while ((m = CLUSTER.exec(text)) !== null) {
      var to = m[0].normalize('NFC');
      if (to !== m[0]) out.push({ s: m.index, e: m.index + m[0].length, to: to, from: m[0] });
    }
    return out;
  }
  function spaces(text) {
    var out = [], m, re = /[ \t ]{2,}|[ \t]+(?=[,.;:!?%)\]])|(?:^|(?<=[\r\n]))[ \t]+|[ \t]+(?=[\r\n]|$)/g;
    while ((m = re.exec(text)) !== null) {
      if (!m[0]) { re.lastIndex++; continue; }
      var atEdge = m.index === 0 || /[\r\n]/.test(text.charAt(m.index - 1)) || /^[\r\n]?$/.test(text.charAt(m.index + m[0].length));
      var before = /[,.;:!?%)\]]/.test(text.charAt(m.index + m[0].length));
      var to = atEdge || before ? '' : ' ';
      if (to !== m[0]) out.push({ s: m.index, e: m.index + m[0].length, to: to, from: m[0] });
    }
    return out;
  }

  function swapAll(text, re, fn) {
    var out = [], m;
    while ((m = re.exec(text)) !== null) { var to = fn(m); if (to !== null && to !== m[0]) out.push({ s: m.index, e: m.index + m[0].length, to: to, from: m[0] }); }
    return out;
  }
  var FRAC = { '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾', '1/5': '⅕', '2/5': '⅖', '3/5': '⅗', '4/5': '⅘', '1/6': '⅙', '5/6': '⅚', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };
  // Bỏ qua ngày tháng: 1/6/2026, "ngày 1/6", "từ 1/6", "1/6 - 5/6"
  function frac(text) {
    return swapAll(text, /(?<![\d\/.,])\d\/\d(?![\d\/])/g, function (m) {
      var before = text.slice(0, m.index), after = text.slice(m.index + 3);
      if (/(?:ngày|sáng|trưa|chiều|tối|từ|đến|tới|hết|lễ|dịp|thứ\s+\S+|\d\s*[-–])\s*$/i.test(before) || /^\s*[-–]\s*\d/.test(after)) return null;
      return FRAC[m[0]] || null;
    });
  }
  function unit(text) { return swapAll(text, /(?<![A-Za-zÀ-ỹ])(?:km|hm|dam|dm|cm|mm|m)[23](?![\dA-Za-zÀ-ỹ])/g, function (m) { return m[0].slice(0, -1) + (m[0].slice(-1) === '2' ? '²' : '³'); }); }
  function dots(text) { return swapAll(text, /(?<!\.)\.{3}(?!\.)/g, function () { return '…'; }); }
  function quotes(text) {
    return swapAll(text, /["']/g, function (m) {
      var b = text.charAt(m.index - 1), a = text.charAt(m.index + 1), open = !b || /[\s(\[{“‘–-]/.test(b);
      if (m[0] === "'" && /\d/.test(b)) return null;
      if (/\d/.test(b) && !/[A-Za-zÀ-ỹ]/.test(a)) { // 24" là inch, trừ khi trước đó còn một dấu nháy đang mở
        var line = text.slice(0, m.index).split(/[\r\n]/).pop(); if (line.split(m[0]).length % 2) return null;
      }
      return m[0] === '"' ? (open ? '“' : '”') : (open ? '‘' : '’');
    });
  }

  var VN_UNI = /[ĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;
  var TCVN3 = {};
  (function () {
    var t = 'µàxa¶ảxa·ãxa¸áxa¹ạxa¨ăxa»ằxa¼ẳxa½ẵxa¾ắxaÆặxa©âxaÇầxaÈẩxaÉẫxaÊấxaËậxa®đxaÌèxaÎẻxaÏẽxaÐéxaÑẹxa' +
      'ªêxaÒềxaÓểxaÔễxaÕếxaÖệxa×ìxaØỉxaÜĩxaÝíxaÞịxaßòxaáỏxaâõxaãóxaäọxa«ôxaåồxaæổxaçỗxaèốxaéộxa¬ơxaêờxaëởxa' +
      'ìỡxaíớxaîợxaïùxañủxaòũxaóúxaôụxa­ưxaõừxaöửxa÷ữxaøứxaùựxaúỳxaûỷxaüỹxaýýxaþỵxa¡Ăxa¢Âxa£Êxa¤Ôxa¥Ơxa¦Ưxa§Đ';
    t.split('xa').forEach(function (p) { TCVN3[p.charAt(0)] = p.charAt(1); });
  }());
  var LATIN_VN = 'àáâãèéêìíòóôõùúýÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝ';
  function tcvn3(text) {
    if (VN_UNI.test(text)) return [];
    var evidence = false, out = [], i, c;
    for (i = 0; i < text.length; i++) { c = text.charAt(i); if (TCVN3[c] && LATIN_VN.indexOf(c) < 0) { evidence = true; break; } }
    if (!evidence) return [];
    for (i = 0; i < text.length; i++) {
      c = text.charAt(i);
      if (TCVN3[c]) out.push({ s: i, e: i + 1, to: TCVN3[c], from: c });
    }
    return out;
  }

  var VNI2 = {}, VNI1 = {};
  (function () {
    var tones = { 'ù': '́', 'ø': '̀', 'û': '̉', 'õ': '̃', 'ï': '̣' };
    var capT = { 'Ù': '́', 'Ø': '̀', 'Û': '̉', 'Õ': '̃', 'Ï': '̣' };
    var circ = { 'á': '́', 'à': '̀', 'å': '̉', 'ã': '̃', 'ä': '̣', 'â': '' };
    var circC = { 'Á': '́', 'À': '̀', 'Å': '̉', 'Ã': '̃', 'Ä': '̣', 'Â': '' };
    var breve = { 'é': '́', 'è': '̀', 'ú': '̉', 'ü': '̃', 'ë': '̣', 'ê': '' };
    var breveC = { 'É': '́', 'È': '̀', 'Ú': '̉', 'Ü': '̃', 'Ë': '̣', 'Ê': '' };
    function put(base, map, extra) { for (var k in map) VNI2[base + k] = (base + extra + map[k]).normalize('NFC'); }
    'aeouyAEOUY'.split('').forEach(function (b) { put(b, /[A-Z]/.test(b) ? capT : tones, ''); });
    'aeoAEO'.split('').forEach(function (b) { put(b, /[A-Z]/.test(b) ? circC : circ, '̂'); });
    put('a', breve, '̆'); put('A', breveC, '̆');

    [['ô', 'ơ', tones], ['ö', 'ư', tones], ['Ô', 'Ơ', capT], ['Ö', 'Ư', capT]].forEach(function (x) {
      for (var k in x[2]) VNI2[x[0] + k] = (x[1] + x[2][k]).normalize('NFC');
    });
    VNI1 = { 'ô': 'ơ', 'ö': 'ư', 'Ô': 'Ơ', 'Ö': 'Ư', 'ñ': 'đ', 'Ñ': 'Đ', 'í': 'í', 'ì': 'ì', 'æ': 'ỉ', 'ó': 'ĩ', 'ò': 'ị', 'î': 'ỵ',
      'Í': 'Í', 'Ì': 'Ì', 'Æ': 'Ỉ', 'Ó': 'Ĩ', 'Ò': 'Ị', 'Î': 'Ỵ' };
  }());
  var VNI_PAIR = /[aeouyAEOUYôöÔÖ][ùøûõïÙØÛÕÏáàåãäâÁÀÅÃÄÂéèúüëêÉÈÚÜËÊ]|[ñÑ]/;
  function vni(text) {
    if (VN_UNI.test(text) || !VNI_PAIR.test(text) || !String.prototype.normalize) return [];
    var out = [], i = 0;
    while (i < text.length) {
      var two = text.substr(i, 2), one = text.charAt(i);
      if (VNI2[two]) { out.push({ s: i, e: i + 2, to: VNI2[two], from: two }); i += 2; continue; }
      if (VNI1[one] && VNI1[one] !== one) out.push({ s: i, e: i + 1, to: VNI1[one], from: one });
      i++;
    }
    return out;
  }

  function run(text, op, opts) {
    text = String(text == null ? '' : text);
    opts = opts || {};
    switch (op) {
      case 'upper': case 'lower': case 'title': case 'sentence': case 'toggle': return caseText(text, op, opts.keep);
      case 'swap': case 'vn': case 'en': case 'group': case 'ungroup': return numbers(text, op, opts);
      case 'money': return money(text, opts);
      case 'kTr': return kTr(text, opts);
      case 'nfc': return nfc(text);
      case 'spaces': return spaces(text);
      case 'tcvn3': return tcvn3(text);
      case 'vni': return vni(text);
      case 'frac': return frac(text);
      case 'unit': return unit(text);
      case 'dots': return dots(text);
      case 'quotes': return quotes(text);
    }
    return [];
  }

  var api = { run: run, applyChanges: applyChanges, DEFAULT_KEEP: DEFAULT_KEEP, readNum: readNum };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TextSwap = api;
}(typeof window !== 'undefined' ? window : this));
