// Ngắt dòng theo nghĩa cho tiếng Việt: tìm những tiếng phải đi cùng nhau, và chia dòng cho đều.
// Không đụng tới giao diện hay Illustrator, nên thử được bằng Node.
(function (global) {
  'use strict';
  var HARD = 3, LEAD = 2, SOFT = 1; // 3: một từ, cấm cắt · 2: từ dẫn đi với tiếng sau · 1: nên đi cùng
  var MAXRUN = 5;                   // cụm khoá dài nhất, tính theo tiếng
  function set(s) { var o = Object.create(null); s.split(' ').forEach(function (x) { o[x] = 1; }); return o; }
  // Từ dẫn: đứng cuối dòng thì câu bị treo
  var LEADS = set('và với của cho vào ở tại từ đến trong ngoài trên dưới là những các mỗi mọi một để bằng về theo do vì nếu mà hay hoặc nhưng không chưa đã đang sẽ rất chỉ còn cùng khi như bởi qua sang được bị tới lúc & + x ×');
  var UNITS = set('% k đ đ. vnđ vnd đồng nghìn ngàn triệu tr tỷ tỉ ly cốc vé kg g gr ml l lít m m2 m² cm mm km giờ h phút giây ngày đêm tuần tháng người khách suất phần món bộ cái chiếc đôi cặp hộp gói chai lon túi con cây căn phòng tầng tuổi lần điểm năm sao trang ảnh video sản');
  var BEFORE = set('ngày tháng năm số quận phường tầng lầu phòng khoá khóa lớp thứ mùng hotline zalo top tập kỳ kì đợt lô size cỡ quý ca');
  var COUNT = set('một hai ba bốn năm sáu bảy tám chín mười trăm nghìn ngàn vài mấy mỗi'); // số viết bằng chữ
  var CALL = set('anh chị cô chú bác em thầy ông bà bé');
  var NAMES = set('nguyễn trần lê phạm huỳnh hoàng phan vũ võ đặng bùi đỗ hồ ngô dương lý đinh trịnh đoàn');
  var DIGIT = /^[(“"']?[\d][\d.,:\/\-–]*(?:[a-zđ%²³]{0,3})[)”"'.,!?;:]*$/i;

  var OLD = { 'oà': 'òa', 'oá': 'óa', 'oả': 'ỏa', 'oã': 'õa', 'oạ': 'ọa', 'oè': 'òe', 'oé': 'óe', 'oẻ': 'ỏe', 'oẽ': 'õe', 'oẹ': 'ọe', 'uỳ': 'ùy', 'uý': 'úy', 'uỷ': 'ủy', 'uỹ': 'ũy', 'uỵ': 'ụy' };
  var YI = { y: 'i', 'ý': 'í', 'ỳ': 'ì', 'ỷ': 'ỉ', 'ỹ': 'ĩ', 'ỵ': 'ị' };
  // hoà và hòa, kỹ và kĩ là một
  function canon(s) {
    s = s.toLowerCase().normalize('NFC');
    if (s.charAt(0) !== 'q') s = s.replace(/(o[àáảãạèéẻẽẹ]|u[ỳýỷỹỵ])$/, function (m) { return OLD[m]; });
    return s.replace(/^([hklmst])([yýỳỷỹỵ])$/, function (m, a, b) { return a + YI[b]; });
  }
  function bare(s) { return s.normalize('NFC').replace(/^[^\p{L}\p{N}%&+×]+|[^\p{L}\p{N}%²³]+$/gu, ''); }

  function create(words) {
    var dict = Object.create(null);
    function add(s, v) { s.split('|').forEach(function (w) { if (w) dict[w.split(' ').map(canon).join(' ')] = v; }); }
    if (words) { add(words.base || '', 1); add(words.own || '', 2); }

    // Tách một đoạn (không có dấu xuống đoạn) thành từng tiếng: { t, s, e, k, c, sep }
    function split(text) {
      var out = [], re = /[^\s\u0003]+/g, m, i;
      while ((m = re.exec(text))) { var b = bare(m[0]); out.push({ t: m[0], s: m.index, e: m.index + m[0].length, k: canon(b), up: /^\p{Lu}/u.test(b), all: b.length > 1 && b === b.toUpperCase() && b !== b.toLowerCase(), num: DIGIT.test(m[0]), stop: /[.,!?:;…)”]$/.test(m[0]) && !/^\p{L}{1,2}\.$/u.test(m[0]), open: /^[(“"']/.test(m[0]) }); }
      for (i = 0; i < out.length - 1; i++) out[i].sep = text.slice(out[i].e, out[i + 1].s);
      return out;
    }
    // Chọn cách tách cả câu ít mảnh nhất, ưu tiên từ tự soạn
    function words1(w) {
      var n = w.length, best = [{ c: 0, p: 0 }], i, j, k, key, c;
      for (i = 1; i <= n; i++) {
        best[i] = null;
        for (j = i - 1; j >= Math.max(0, i - 4); j--) {
          if (i - j === 1) c = LEADS[w[j].k] || w[j].num ? 0.8 : 1;
          else {
            for (k = j, key = ''; k < i; k++) { key += (k > j ? ' ' : '') + w[k].k; if (k < i - 1 && (w[k].stop || w[k + 1].open)) break; }
            if (k < i || !dict[key]) continue;
            c = dict[key] === 2 ? 0.9 : 1; if (i - j > 2) c += 0.05;
          }
          if (!best[i] || best[j].c + c < best[i].c - 1e-9) best[i] = { c: best[j].c + c, p: j };
        }
      }
      var cut = []; for (i = n; i > 0; i = best[i].p) cut.unshift([best[i].p, i]); return cut;
    }

    // own: { 'khách hàng': 1 (luôn đi cùng), 'a b': 0 (được tách) }. Trả từng tiếng kèm j = mức dính với tiếng sau.
    function mark(text, own) {
      var w = split(text), n = w.length, i, j, k, a, b, title, run; own = own || {};
      for (i = 0; i < n; i++) w[i].j = 0; if (n < 2) return w;
      title = w.filter(function (x) { return x.up; }).length > n * 0.6;
      function has(a, b) { var k = '', i; for (i = a; i < b; i++) k += (i > a ? ' ' : '') + w[i].k; return !!dict[k]; }
      // "quốc tế thiếu nhi" gồm hai từ: giữ liền khi đủ chỗ, khung hẹp thì còn tách được ở giữa
      words1(w).forEach(function (c) {
        var a = c[0], b = c[1]; for (var i = a; i < b - 1; i++) w[i].j = HARD;
        if (b - a === 4 && has(a, a + 2) && has(a + 2, b)) w[a + 1].j = LEAD;
        else if (b - a === 3 && has(a, a + 2) !== has(a + 1, b)) w[has(a, a + 2) ? a + 1 : a].j = LEAD;
      });
      for (i = 0; i < n - 1; i++) {
        a = w[i]; b = w[i + 1]; if (a.stop || b.open) continue;
        if ((a.num || COUNT[a.k]) && UNITS[b.k]) { if (b.k !== 'năm') a.j = HARD; else if (a.num) a.j = LEAD; }
        else if (b.num && BEFORE[a.k] && !(i > 0 && w[i - 1].num && w[i + 2] && UNITS[w[i + 2].k] && w[i + 2].k !== 'tháng' && w[i + 2].k !== 'năm')) a.j = HARD; // "3 ngày 2 đêm": ngày không đi với 2
        else if (!title && CALL[a.k] && b.up && !b.num) a.j = HARD;
        else if (/^(size|cỡ|quận|loại|hạng|nhóm|khối|khu|lô)$/.test(a.k) && /^[A-Z]{1,3}$/.test(bare(b.t))) a.j = HARD;
        else if (/^[-–—]$/.test(b.t)) a.j = Math.max(a.j, LEAD);
      }
      if (!title) for (i = 0; i < n; i++) if (w[i].up && NAMES[w[i].k] && !w[i].stop && w[i + 1] && w[i + 1].up) for (j = i; j < i + 3 && w[j + 1] && w[j + 1].up && !w[j].stop; j++) w[j].j = HARD;
      if (!title) for (i = 1; i < n - 1; i++) if (!w[i].j && w[i].up && w[i + 1].up && !w[i].stop) w[i].j = SOFT;
      for (i = 0; i < n - 1; i++) { k = own[w[i].k + ' ' + w[i + 1].k]; if (k !== undefined) { w[i].j = k ? HARD : 0; w[i].own = true; } }
      function len(i) { var a = i, b = i + 1; while (a > 0 && w[a - 1].j >= LEAD) a--; while (b < n - 1 && w[b].j >= LEAD) b++; return b - a + 1; }
      // từ dẫn, làm từ phải sang để "và cho khách hàng" dính đủ
      for (i = n - 2; i >= 0; i--) if (!w[i].own && w[i].j < LEAD && !w[i].stop && LEADS[w[i].k] && !(i > 0 && w[i - 1].j >= LEAD && !LEADS[w[i - 1].k]) && len(i) <= MAXRUN) w[i].j = LEAD;
      // dòng cuối không còn một tiếng lẻ
      if (n > 3 && w[n - 2].j < LEAD && !w[n - 2].own && len(n - 2) <= MAXRUN) w[n - 2].j = LEAD;
      return w;
    }
    // Các cụm khoá, kèm vị trí trong đoạn: [{ a, b, s, e }], a và b là số thứ tự tiếng đầu, tiếng cuối
    function runs(w, level) { var o = [], i = 0, j; while (i < w.length) { j = i; while (j < w.length - 1 && w[j].j >= (level || LEAD)) j++; o.push({ a: i, b: j, s: w[i].s, e: w[j].e }); i = j + 1; } return o; }

    // Vị trí dấu cách cần khoá trong cả khung chữ. fits(chữ) = false thì cụm rộng hơn khung: bỏ từ dẫn trước, còn rộng thì không khoá.
    function joins(text, own, fits) {
      var out = [], at = 0, wide = [];
      text.split(/[\r\n]/).forEach(function (p) {
        var w = mark(p, own);
        function put(r) { for (var i = r.a; i < r.b; i++) if (w[i].sep === ' ') out.push(at + w[i].e); }
        runs(w).forEach(function (r) {
          if (r.a === r.b) return; if (!fits || fits(p.slice(r.s, r.e))) { put(r); return; }
          runs(w, HARD).forEach(function (h) { if (h.a < r.a || h.b > r.b || h.a === h.b) return; if (fits(p.slice(h.s, h.e))) put(h); else wide.push(p.slice(h.s, h.e)); });
        });
        at += p.length + 1;
      });
      return { at: out, wide: wide };
    }

    /* Chia một đoạn thành các dòng đều nhau. width(chữ) trả bề rộng, W = bề rộng khung (0 nếu chữ gõ tự do), want = số dòng (0 = tự động).
       Trả vị trí các dấu cách đổi thành xuống dòng. */
    function balance(text, width, W, want, own) {
      var w = mark(text, own), n = w.length, i, k, need = 1, line = '', best = null; if (n < 2) return [];
      var memo = {}, full = width(text.replace(/\u0003/g, ' '));
      function wd(a, b) { var k = a + '_' + b; return memo[k] === undefined ? (memo[k] = width(text.slice(w[a].s, w[b].e).replace(/\u0003/g, ' '))) : memo[k]; }
      if (W) for (i = 0; i < n; i++) { if (line !== '' && wd(line, i) > W) { need++; line = i; } else if (line === '') line = i; }
      // Chỉ được cắt giữa từ khi chính từ đó rộng hơn khung
      var cuttable = {}; if (W) runs(w, HARD).forEach(function (r) { if (wd(r.a, r.b) > W) for (var i = r.a; i < r.b; i++) cuttable[i] = 1; });
      function run(k) {
        var T = Math.min(W || 1e9, full / k), f = {};
        function go(i, k) {
          if (i === n) return k === 0 ? { c: 0, b: [] } : null; if (k === 0 || n - i < k) return null;
          var key = i + '_' + k, r = null, j, x, t, c; if (key in f) return f[key];
          for (j = i; j < n; j++) {
            x = wd(i, j); if (W && x > W && j > i) break;
            if (j < n - 1 && w[j].j === HARD && !cuttable[j]) continue;
            t = go(j + 1, k - 1); if (!t) continue;
            c = Math.pow((x - T) / T, 2) * 100 + (W && x > W ? 5000 : 0);
            if (j < n - 1) c += w[j].stop ? -12 : w[j].j === HARD ? 1000 : w[j].j === LEAD ? 90 : w[j].j === SOFT ? 35 : LEADS[w[j + 1].k] ? -8 : 0;
            if (i === j && n > 2) c += 40;
            if (!r || c + t.c < r.c) r = { c: c + t.c, b: j < n - 1 ? [w[j].e].concat(t.b) : t.b };
          }
          return (f[key] = r);
        }
        return go(0, k);
      }
      if (want) { for (k = Math.min(want, n); k > 0 && !best; k--) best = run(k); return best ? best.b : []; }
      if (!W) need = n > 3 ? 2 : 1;
      for (k = need; k <= n && (k <= need + 1 || !best); k++) { var r = run(k); if (r && (!best || r.c < best.c - 60)) best = r; if (!W) break; }
      return best ? best.b : [];
    }
    return { mark: mark, runs: runs, joins: joins, balance: balance };
  }
  global.VietWrap = { create: create, canon: canon, bare: bare, HARD: HARD, LEAD: LEAD };
}(typeof window === 'undefined' ? globalThis : window));
