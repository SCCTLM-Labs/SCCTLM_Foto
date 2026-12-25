

(function (root) {
  var HALF = Math.PI / 2;
  var N_MIN = 0.2, N_MAX = 20;

  var TOL = { low: 0.004, std: 0.001, high: 0.0002 };
  var TOL_FLOOR_PT = 0.005;
  var MAX_DEPTH = 9;
  var TAG = "SCCTLM_SUPERELLIPSE:";
  var MAX_ORIG_POINTS = 1500;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function clampN(n) {
    n = Number(n);
    if (!(n > 0) || !isFinite(n)) n = 2;
    return clamp(n, N_MIN, N_MAX);
  }

  function parseN(s) {
    s = String(s).replace(/,/g, ".").replace(/\s+/g, "");
    var m = /^(\d*\.?\d+)\/(\d*\.?\d+)$/.exec(s);
    var v = m ? parseFloat(m[1]) / parseFloat(m[2]) : (/^\d*\.?\d+$/.test(s) ? parseFloat(s) : NaN);
    return (isFinite(v) && v > 0) ? clampN(v) : NaN;
  }

  function isOne(n) { return Math.abs(n - 1) < 1e-9; }

  function norm(v) {
    var l = Math.sqrt(v[0] * v[0] + v[1] * v[1]);
    return l > 0 ? [v[0] / l, v[1] / l] : [1, 0];
  }

  function radiusAt(a, b, n, th) {
    var u = Math.abs(Math.cos(th)) / a, v = Math.abs(Math.sin(th)) / b;
    var m = u > v ? u : v;
    if (!(m > 0)) return 0;
    u /= m; v /= m;
    return (1 / m) * Math.pow(Math.pow(u, n) + Math.pow(v, n), -1 / n);
  }

  function qpoint(a, b, n, t) {
    if (t <= 0) return [a, 0];
    if (t >= HALF) return [0, b];
    var e = 2 / n;
    return [a * Math.pow(Math.cos(t), e), b * Math.pow(Math.sin(t), e)];
  }

  function tangent(a, b, n, th, p) {
    if (isOne(n)) return norm([-a, b]);
    if (th <= 0 || p[1] <= 0) return n > 1 ? [0, 1] : [-1, 0];
    if (th >= HALF || p[0] <= 0) return n > 1 ? [-1, 0] : [0, 1];
    var lx = (n - 1) * Math.log(p[0] / a) - Math.log(a);
    var ly = (n - 1) * Math.log(p[1] / b) - Math.log(b);
    var m = lx > ly ? lx : ly;
    return norm([-Math.exp(ly - m), Math.exp(lx - m)]);
  }

  function arcSeg(p0, t0, p1, t1) {
    var dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    var d = Math.sqrt(dx * dx + dy * dy);
    var phi = Math.acos(clamp(t0[0] * t1[0] + t0[1] * t1[1], -1, 1));
    var L = phi < 1e-6 ? d / 3 : d * (4 / 3) * Math.tan(phi / 4) / (2 * Math.sin(phi / 2));
    if (L > d) L = d;
    return [p0, [p0[0] + t0[0] * L, p0[1] + t0[1] * L], [p1[0] - t1[0] * L, p1[1] - t1[1] * L], p1];
  }

  function bez(S, t) {
    var u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return [a * S[0][0] + b * S[1][0] + c * S[2][0] + d * S[3][0],
            a * S[0][1] + b * S[1][1] + c * S[2][1] + d * S[3][1]];
  }

  function dist2(P, Q) { var dx = P[0] - Q[0], dy = P[1] - Q[1]; return dx * dx + dy * dy; }

  function nearest(f, lo, hi, P) {
    var K = 16, i, best = 0, bd = Infinity, d, u;
    for (i = 0; i <= K; i++) {
      d = dist2(P, f(lo + (hi - lo) * i / K));
      if (d < bd) { bd = d; best = i; }
    }
    var x0 = lo + (hi - lo) * Math.max(0, best - 1) / K, x1 = lo + (hi - lo) * Math.min(K, best + 1) / K;
    var g = 0.6180339887, c = x1 - g * (x1 - x0), e = x0 + g * (x1 - x0);
    var fc = dist2(P, f(c)), fe = dist2(P, f(e));
    for (i = 0; i < 14; i++) {
      if (fc < fe) { x1 = e; e = c; fe = fc; c = x1 - g * (x1 - x0); fc = dist2(P, f(c)); }
      else { x0 = c; c = e; fc = fe; e = x0 + g * (x1 - x0); fe = dist2(P, f(e)); }
    }
    u = fc < fe ? fc : fe;
    return Math.sqrt(u < bd ? u : bd);
  }

  function segErr(a, b, n, S, t0, t1) {
    var worst = 0, i, e;
    var curve = function (t) { return qpoint(a, b, n, t); };
    var cubic = function (s) { return bez(S, s); };
    for (i = 1; i < 8; i++) {
      e = nearest(curve, t0, t1, bez(S, i / 8));
      if (e > worst) worst = e;
      e = nearest(cubic, 0, 1, qpoint(a, b, n, t0 + (t1 - t0) * i / 8));
      if (e > worst) worst = e;
    }
    return worst;
  }

  function tolerance(a, b, prec) {
    var rel = TOL[prec] || TOL.std;
    var t = rel * (a < b ? a : b);
    return t > TOL_FLOOR_PT ? t : TOL_FLOOR_PT;
  }

  function quadrant(a, b, n, prec, tolRef) {
    var out = [], tol = tolRef ? tolerance(tolRef, tolRef, prec) : tolerance(a, b, prec);
    function node(th) {
      var p = qpoint(a, b, n, th);
      return { th: th, p: p, t: tangent(a, b, n, th, p) };
    }
    function rec(A, B, depth) {
      var S = arcSeg(A.p, A.t, B.p, B.t);

      S[1] = [clamp(S[1][0], 0, a), clamp(S[1][1], 0, b)];
      S[2] = [clamp(S[2][0], 0, a), clamp(S[2][1], 0, b)];
      if (depth < MAX_DEPTH && segErr(a, b, n, S, A.th, B.th) > tol) {
        var M = node((A.th + B.th) / 2);
        rec(A, M, depth + 1);
        rec(M, B, depth + 1);
      } else {
        out.push(S);
      }
    }
    rec(node(0), node(HALF), 0);
    return out;
  }

  function mapSeg(S, sx, sy, dx, dy, rev) {
    var o = [], i, P;
    for (i = 0; i < 4; i++) {
      P = S[rev ? 3 - i : i];
      o.push([P[0] * sx + dx, P[1] * sy + dy]);
    }
    return o;
  }

  function pushQuadrant(list, q, sx, sy, dx, dy) {
    var i;
    if (sx * sy < 0) { for (i = q.length - 1; i >= 0; i--) list.push(mapSeg(q[i], sx, sy, dx, dy, true)); }
    else { for (i = 0; i < q.length; i++) list.push(mapSeg(q[i], sx, sy, dx, dy, false)); }
  }

  function line(list, p0, p1) {
    var dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    if (dx * dx + dy * dy > 1e-12) list.push([p0, p0, p1, p1]);
  }

  function kind(l, p, r) {
    var lx = p[0] - l[0], ly = p[1] - l[1], rx = r[0] - p[0], ry = r[1] - p[1];
    var ll = Math.sqrt(lx * lx + ly * ly), rl = Math.sqrt(rx * rx + ry * ry);
    if (ll < 1e-9 || rl < 1e-9) return "c";
    var cross = (lx * ry - ly * rx) / (ll * rl), dot = (lx * rx + ly * ry) / (ll * rl);
    return (Math.abs(cross) < 1e-4 && dot > 0) ? "s" : "c";
  }

  function r4(v) { return Math.round(v * 10000) / 10000; }
  function rp(p) { return [r4(p[0]), r4(p[1])]; }

  function toNodes(segs) {
    var n = segs.length, out = [], i, S, prev;
    for (i = 0; i < n; i++) {
      S = segs[i]; prev = segs[(i + n - 1) % n];
      out.push({ a: rp(S[0]), l: rp(prev[2]), r: rp(S[1]), k: kind(prev[2], S[0], S[1]) });
    }
    return out;
  }

  function build(o) {
    var w = Number(o.w), h = Number(o.h);
    if (!(w > 0) || !(h > 0)) return [];
    var a = w / 2, b = h / 2, n = clampN(o.n), prec = o.prec || "std", segs = [], q;
    if (o.mode !== "corner") {
      q = quadrant(a, b, n, prec);
      pushQuadrant(segs, q, 1, 1, 0, 0);
      pushQuadrant(segs, q, -1, 1, 0, 0);
      pushQuadrant(segs, q, -1, -1, 0, 0);
      pushQuadrant(segs, q, 1, -1, 0, 0);
      return toNodes(segs);
    }
    var R = clamp(Number(o.r) || 0, 0, 50) / 100 * (w < h ? w : h);
    if (R > a) R = a;
    if (R > b) R = b;
    var cx = a - R, cy = b - R;
    if (R < 1e-6) {
      line(segs, [a, -b], [a, b]); line(segs, [a, b], [-a, b]);
      line(segs, [-a, b], [-a, -b]); line(segs, [-a, -b], [a, -b]);
      return toNodes(segs);
    }
    q = quadrant(R, R, n, prec, a < b ? a : b);
    pushQuadrant(segs, q, 1, 1, cx, cy);
    line(segs, [cx, b], [-cx, b]);
    pushQuadrant(segs, q, -1, 1, -cx, cy);
    line(segs, [-a, cy], [-a, -cy]);
    pushQuadrant(segs, q, -1, -1, -cx, -cy);
    line(segs, [-cx, -b], [cx, -b]);
    pushQuadrant(segs, q, 1, -1, cx, -cy);
    line(segs, [a, -cy], [a, cy]);
    return toNodes(segs);
  }

  function encodeTag(meta) {
    return TAG + JSON.stringify(meta);
  }

  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }

  function decodeTag(note) {
    var s = String(note || "");
    if (s.indexOf(TAG) !== 0) return null;
    var m;
    try { m = JSON.parse(s.substring(TAG.length)); } catch (e) { return null; }
    if (!m || typeof m !== "object") return null;
    var out = {
      v: 1,
      mode: m.mode === "corner" ? "corner" : "whole",
      n: clampN(m.n),
      r: clamp(num(m.r, 50), 0, 50),
      prec: TOL[m.prec] ? m.prec : "std",
      orig: null,
      pn: typeof m.pn === "string" ? m.pn : ""
    };
    var o = m.orig, i, p, ok = true, pts = [];
    if (o && o.p && o.p.length >= 2 && o.p.length <= MAX_ORIG_POINTS) {
      for (i = 0; i < o.p.length && ok; i++) {
        p = o.p[i];
        if (!p || p.length !== 7) { ok = false; break; }
        pts.push([num(p[0], NaN), num(p[1], NaN), num(p[2], NaN), num(p[3], NaN), num(p[4], NaN), num(p[5], NaN), p[6] ? 1 : 0]);
        if (pts[i][0] !== pts[i][0] || pts[i][1] !== pts[i][1] || pts[i][2] !== pts[i][2] ||
            pts[i][3] !== pts[i][3] || pts[i][4] !== pts[i][4] || pts[i][5] !== pts[i][5]) ok = false;
      }
      if (ok) out.orig = { c: o.c ? 1 : 0, p: pts };
    }
    return out;
  }

  function normalisePoints(pts, L, T, R, B) {
    var w = R - L, h = T - B, out = [], i, p;
    if (!(w > 0) || !(h > 0) || pts.length > MAX_ORIG_POINTS) return null;
    function nx(x) { return Math.round((x - L) / w * 1e6) / 1e6; }
    function ny(y) { return Math.round((y - B) / h * 1e6) / 1e6; }
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      out.push([nx(p[0]), ny(p[1]), nx(p[2]), ny(p[3]), nx(p[4]), ny(p[5]), p[6] ? 1 : 0]);
    }
    return out;
  }

  function denormalisePoints(pts, L, T, R, B) {
    var w = R - L, h = T - B, out = [], i, p;
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      out.push([L + p[0] * w, B + p[1] * h, L + p[2] * w, B + p[3] * h, L + p[4] * w, B + p[5] * h, p[6]]);
    }
    return out;
  }

  var api = {
    N_MIN: N_MIN, N_MAX: N_MAX, TAG: TAG, MAX_ORIG_POINTS: MAX_ORIG_POINTS,
    PRESETS: [2, 2.5, 3, 3.5, 4, 5, 8],
    clampN: clampN, parseN: parseN, radiusAt: radiusAt, build: build, bez: bez,
    encodeTag: encodeTag, decodeTag: decodeTag,
    normalisePoints: normalisePoints, denormalisePoints: denormalisePoints
  };

  // Always publish on the global too: CEP runs with Node enabled, so `module` exists in the panel as well.
  if (typeof module === "object" && module && module.exports) module.exports = api;
  root.Superellipse = api;
}(typeof window !== "undefined" ? window : this));
