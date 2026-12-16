/* Dateflow — calendar.js : real date data generation (independent from text & position) */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});

  const pad = (n, l = 2) => String(n).padStart(l, '0');
  const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const utc = (y, m, d) => new Date(Date.UTC(y, m, d));
  const dim = (y, m) => utc(y, m + 1, 0).getUTCDate();
  const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const dowOf = (y, m, d) => utc(y, m, d).getUTCDay();
  const DAY = 86400000;
  function parseISO(s) {
    const m = /^(-?\d{1,6})-(\d{1,2})-(\d{1,2})$/.exec(String(s || '').trim());
    if (!m) return null;
    const y = +m[1], mo = +m[2] - 1, d = +m[3];
    const dt = utc(y, mo, d);
    if (dt.getUTCMonth() !== ((mo % 12) + 12) % 12) return null;
    return { y, m: mo, d };
  }
  function doy(y, m, d) { return Math.round((utc(y, m, d) - utc(y, 0, 1)) / DAY) + 1; }
  function isoWeek(y, m, d) {
    const dt = utc(y, m, d);
    const day = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - day);
    const y0 = utc(dt.getUTCFullYear(), 0, 1);
    return { week: Math.ceil(((dt - y0) / DAY + 1) / 7), year: dt.getUTCFullYear() };
  }
  function yearWeek(y, m, d, ws) {
    const off = (dowOf(y, 0, 1) - ws + 7) % 7;
    return Math.floor((doy(y, m, d) - 1 + off) / 7) + 1;
  }

  /* Korean public holidays — fixed-date ones for any year; full list (incl. lunar & substitute) for 2027
     based on the 2027 월력요항 (우주항공청, 2026-06-29). */
  const KR_FIXED = [
    ['01-01', '신정'], ['03-01', '삼일절'], ['05-01', '노동절'], ['05-05', '어린이날'], ['06-06', '현충일'],
    ['07-17', '제헌절'], ['08-15', '광복절'], ['10-03', '개천절'], ['10-09', '한글날'], ['12-25', '성탄절'],
  ];
  const KR_TABLE = {
    2027: [
      ['02-06', '설날 연휴'], ['02-07', '설날'], ['02-08', '설날 연휴'], ['02-09', '대체공휴일(설날)'],
      ['05-03', '대체공휴일(노동절)'], ['05-13', '부처님오신날'], ['07-19', '대체공휴일(제헌절)'],
      ['08-16', '대체공휴일(광복절)'], ['09-14', '추석 연휴'], ['09-15', '추석'], ['09-16', '추석 연휴'],
      ['10-04', '대체공휴일(개천절)'], ['10-11', '대체공휴일(한글날)'], ['12-27', '대체공휴일(성탄절)'],
    ],
  };
  function krHolidays(y) {
    const list = KR_FIXED.filter(([md]) => !(y < 2026 && (md === '05-01' || md === '07-17'))).map(([md, n]) => ({ date: `${y}-${md}`, name: n }));
    (KR_TABLE[y] || []).forEach(([md, n]) => list.push({ date: `${y}-${md}`, name: n }));
    list.sort((a, b) => (a.date < b.date ? -1 : 1));
    return { list, complete: !!KR_TABLE[y] };
  }

  function splitCustom(text, mode) {
    const t = String(text || '');
    if (mode === 'word') return t.split(/\s+/).filter(Boolean);
    if (mode === 'line') return t.split(/\n/).map((s) => s.trim()).filter(Boolean);
    if (mode === 'comma') return t.split(/[,，、]/).map((s) => s.trim()).filter(Boolean);
    return Array.from(t.replace(/\s+/g, ''));
  }

  /**
   * Build pages of semantic elements.
   * returns { pages:[ {key, label, els:[], months:[{y,m,mi}], rows, continuous} ] }
   */
  function build(D) {
    const ws = D.weekStart === 1 ? 1 : 0;
    const col = (dow) => (dow - ws + 7) % 7;
    const hol = new Map((D.holidays || []).map((h) => [h.date, h.name || '']));
    const hidden = new Set(D.hidden || []);
    const hi = new Set(D.highlight || []);
    const pages = [];

    const weekNum = (y, m, d, rowInMonth) => {
      if (D.weekBasis === 'iso') return isoWeek(y, m, d).week;
      if (D.weekBasis === 'year') return yearWeek(y, m, d, ws);
      return rowInMonth + 1;
    };

    function dayEl(y, m, d, extra) {
      const date = iso(y, m, d), dow = dowOf(y, m, d);
      return Object.assign({
        id: 'd:' + date, kind: 'day', date, y, m, d, dow, col: col(dow), doy: doy(y, m, d), dim: dim(y, m),
        hol: hol.has(date), holName: hol.get(date) || '', hidden: hidden.has(date), hi: hi.has(date),
        sat: dow === 6, sun: dow === 0,
      }, extra);
    }

    // month page (with optional other-month days)
    function monthPage(y, m, mi, opts) {
      const els = [];
      const first = dowOf(y, m, 1), n = dim(y, m);
      const lead = col(first);
      const rows = Math.ceil((lead + n) / 7);
      const totalRows = D.showOther && D.fixedRows ? 6 : rows;
      let seq = 0;
      if (D.showOther) {
        const pm = m === 0 ? 11 : m - 1, py = m === 0 ? y - 1 : y, pn = dim(py, pm);
        for (let i = 0; i < lead; i++) {
          const d = pn - lead + 1 + i;
          els.push(dayEl(py, pm, d, { other: true, row: 0, seq: seq++, mi, rowG: 0, wk: weekNum(py, pm, d, 0) }));
        }
      }
      for (let d = 1; d <= n; d++) {
        const row = Math.floor((lead + d - 1) / 7);
        els.push(dayEl(y, m, d, { row, seq: seq++, mi, rowG: row, wk: weekNum(y, m, d, row) }));
      }
      if (D.showOther) {
        const nm = m === 11 ? 0 : m + 1, ny = m === 11 ? y + 1 : y;
        const used = lead + n; const target = totalRows * 7;
        for (let i = 0; used + i < target; i++) {
          const d = i + 1, row = Math.floor((used + i) / 7);
          els.push(dayEl(ny, nm, d, { other: true, row, seq: seq++, mi, rowG: row, wk: weekNum(ny, nm, d, row) }));
        }
      }
      const R = D.showOther ? totalRows : rows;
      for (let c = 0; c < 7; c++) els.push({ id: `wd:${mi}:${(c + ws) % 7}`, kind: 'weekday', dow: (c + ws) % 7, col: c, mi, y, m, sat: (c + ws) % 7 === 6, sun: (c + ws) % 7 === 0 });
      for (let r = 0; r < R; r++) {
        const dd = els.find((e) => e.kind === 'day' && e.row === r && !e.other) || els.find((e) => e.kind === 'day' && e.row === r);
        els.push({ id: `w:${mi}:${r}`, kind: 'week', row: r, rowG: r, mi, y, m, wk: dd ? dd.wk : r + 1 });
      }
      els.push({ id: `m:${y}-${pad(m + 1)}`, kind: 'month', y, m, mi });
      if (!opts || !opts.noYear) els.push({ id: `y:${y}`, kind: 'year', y });
      return { els, rows: R };
    }

    function continuousPage(start, end, label, key) {
      // start/end {y,m,d}
      const els = [];
      const t0 = utc(start.y, start.m, start.d), t1 = utc(end.y, end.m, end.d);
      const firstCol = col(t0.getUTCDay());
      const months = [];
      let seq = 0, mi = -1, lastKey = '', monthFirstRow = 0, monthLead = 0;
      for (let t = t0; t <= t1; t = new Date(+t + DAY)) {
        const y = t.getUTCFullYear(), m = t.getUTCMonth(), d = t.getUTCDate();
        const k = y + '-' + m;
        const rowG = Math.floor((firstCol + seq) / 7);
        if (k !== lastKey) { mi++; months.push({ y, m, mi, rowG }); lastKey = k; monthFirstRow = rowG; monthLead = col(dowOf(y, m, d)) ; }
        const row = Math.floor((monthLead + (seq - (months[mi].seq0 != null ? months[mi].seq0 : (months[mi].seq0 = seq)))) / 7);
        els.push(dayEl(y, m, d, { seq, mi, rowG, row, wk: weekNum(y, m, d, row) }));
        seq++;
        if (seq > 4000) break;
      }
      const rowsG = Math.floor((firstCol + seq - 1) / 7) + 1;
      const repeat = D.repeatHeaders;
      months.forEach((mo) => {
        if (repeat || mo.mi === 0) for (let c = 0; c < 7; c++) els.push({ id: `wd:${mo.mi}:${(c + ws) % 7}`, kind: 'weekday', dow: (c + ws) % 7, col: c, mi: mo.mi, y: mo.y, m: mo.m, sat: (c + ws) % 7 === 6, sun: (c + ws) % 7 === 0 });
        els.push({ id: `m:${mo.y}-${pad(mo.m + 1)}`, kind: 'month', y: mo.y, m: mo.m, mi: mo.mi, rowG: mo.rowG });
      });
      for (let r = 0; r < rowsG; r++) {
        const dd = els.find((e) => e.kind === 'day' && e.rowG === r);
        els.push({ id: `w:g:${r}`, kind: 'week', row: r, rowG: r, mi: dd ? dd.mi : 0, wk: dd ? (D.weekBasis === 'month' ? r + 1 : dd.wk) : r + 1 });
      }
      const years = [...new Set(months.map((m) => m.y))];
      years.forEach((y, i) => els.push({ id: `y:${y}`, kind: 'year', y, yi: i }));
      return { key, label, els, months, rows: rowsG, continuous: true };
    }

    const mode = D.mode;
    if (mode === 'month') {
      const p = monthPage(D.year, D.month, 0);
      pages.push({ key: 'm', label: `${D.year}.${pad(D.month + 1)}`, els: p.els, months: [{ y: D.year, m: D.month, mi: 0 }], rows: p.rows });
    } else if (mode === 'year') {
      if (D.yearArrange === 'separate') {
        for (let m = 0; m < 12; m++) {
          const p = monthPage(D.year, m, 0);
          pages.push({ key: 'm' + m, label: `${D.year}.${pad(m + 1)}`, els: p.els, months: [{ y: D.year, m, mi: 0 }], rows: p.rows });
        }
      } else if (D.yearCells === 'continuous') {
        pages.push(continuousPage({ y: D.year, m: 0, d: 1 }, { y: D.year, m: 11, d: 31 }, String(D.year), 'y'));
      } else {
        const els = []; const months = []; let maxRows = 0;
        for (let m = 0; m < 12; m++) {
          const p = monthPage(D.year, m, m, { noYear: true });
          p.els.forEach((e) => { if (e.kind === 'day') e.seqG = e.doy - 1; els.push(e); });
          months.push({ y: D.year, m, mi: m, rows: p.rows }); maxRows = Math.max(maxRows, p.rows);
        }
        els.push({ id: `y:${D.year}`, kind: 'year', y: D.year });
        pages.push({ key: 'y', label: String(D.year), els, months, rows: maxRows, cells: true });
      }
    } else if (mode === 'range') {
      let a = parseISO(D.rangeStart) || { y: D.year, m: 0, d: 1 };
      let b = parseISO(D.rangeEnd) || { y: D.year, m: 2, d: 31 };
      if (utc(a.y, a.m, a.d) > utc(b.y, b.m, b.d)) [a, b] = [b, a];
      pages.push(continuousPage(a, b, `${D.rangeStart} – ${D.rangeEnd}`, 'r'));
    } else if (mode === 'custom') {
      const toks = splitCustom(D.customText, D.customSplit).slice(0, 2000);
      const cols = Math.max(1, D.customCols | 0 || 7);
      const els = toks.map((t, i) => ({
        id: 'c:' + i, kind: 'day', custom: true, raw: t, seq: i, col: i % cols, row: Math.floor(i / cols), rowG: Math.floor(i / cols), mi: 0,
        dow: (i % cols) % 7, d: i + 1, dim: toks.length, sat: false, sun: false, hol: false, hidden: false, hi: false,
      }));
      const rows = Math.ceil(toks.length / cols);
      for (let c = 0; c < Math.min(cols, 7); c++) els.push({ id: `wd:0:${(c + ws) % 7}`, kind: 'weekday', dow: (c + ws) % 7, col: c, mi: 0, sat: (c + ws) % 7 === 6, sun: (c + ws) % 7 === 0 });
      for (let r = 0; r < rows; r++) els.push({ id: `w:0:${r}`, kind: 'week', row: r, rowG: r, mi: 0, wk: r + 1 });
      els.push({ id: `m:${D.year}-${pad(D.month + 1)}`, kind: 'month', y: D.year, m: D.month, mi: 0 });
      els.push({ id: `y:${D.year}`, kind: 'year', y: D.year });
      pages.push({ key: 'c', label: 'Custom', els, months: [{ y: D.year, m: D.month, mi: 0 }], rows, cols, custom: true });
    }

    // attached weekday tags (one per visible day)
    pages.forEach((pg) => {
      const tags = [];
      pg.els.forEach((e) => { if (e.kind === 'day') tags.push(Object.assign({}, e, { id: 't:' + (e.date || e.id), kind: 'wdtag', ref: e.id })); });
      pg.els.push(...tags);
      // per-page stats
      let maxRowG = 0, maxSeq = 0, maxCol = 0, maxRow = 0;
      pg.els.forEach((e) => {
        if (e.rowG > maxRowG) maxRowG = e.rowG; if (e.seq > maxSeq) maxSeq = e.seq;
        if (e.col > maxCol) maxCol = e.col; if (e.row > maxRow) maxRow = e.row;
      });
      pg.stats = { maxRowG, maxSeq, maxCol, maxRow, months: pg.months.length };
    });
    return { pages };
  }

  DF.Calendar = { build, iso, parseISO, dim, isLeap, dowOf, isoWeek, yearWeek, krHolidays, pad, doy };
})();
