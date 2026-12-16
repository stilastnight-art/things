/* Dateflow — notation.js : text notation system (date data → display characters) */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const pad = (n, l) => String(n).padStart(l, '0');

  const CN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  function cnNum(n) {
    if (n <= 10) return CN[n];
    if (n < 20) return '十' + (n % 10 ? CN[n % 10] : '');
    if (n < 100) return CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '');
    return String(n).split('').map((c) => CN[+c]).join('');
  }
  const FIN = ['零', '壹', '貳', '參', '肆', '伍', '陸', '柒', '捌', '玖', '拾'];
  function finNum(n) {
    if (n <= 10) return FIN[n];
    if (n < 20) return '拾' + (n % 10 ? FIN[n % 10] : '');
    if (n < 100) return FIN[Math.floor(n / 10)] + '拾' + (n % 10 ? FIN[n % 10] : '');
    return String(n).split('').map((c) => FIN[+c]).join('');
  }
  function roman(n) {
    const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let s = ''; for (const [v, r] of t) while (n >= v) { s += r; n -= v; } return s;
  }
  const UROMAN = { I: 'Ⅰ', V: 'Ⅴ', X: 'Ⅹ', L: 'Ⅼ', C: 'Ⅽ', D: 'Ⅾ', M: 'Ⅿ' };
  function uroman(n) {
    if (n >= 1 && n <= 12) return String.fromCodePoint(0x2160 + n - 1);
    const u = n % 10, rest = n - u;
    return roman(rest).split('').map((c) => UROMAN[c] || c).join('') + (u ? String.fromCodePoint(0x2160 + u - 1) : '');
  }
  function circled(n) {
    if (n === 0) return '⓪';
    if (n <= 20) return String.fromCodePoint(0x2460 + n - 1);
    if (n <= 35) return String.fromCodePoint(0x3251 + n - 21);
    if (n <= 50) return String.fromCodePoint(0x32b1 + n - 36);
    return String(n);
  }
  function ordinal(n) {
    const teen = n % 100 >= 11 && n % 100 <= 13;
    return n + (teen ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  }
  const fullwidth = (s) => String(s).replace(/[0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));

  const W = {
    'en-full': ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    'en-abbr': ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    'en-upper': ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
    'en-lower': ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
    'en-2': ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'],
    'en-1': ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
    'en-1-lower': ['s', 'm', 't', 'w', 't', 'f', 's'],
    'ko-full': ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
    'ko-1': ['일', '월', '화', '수', '목', '금', '토'],
    'hanja': ['日', '月', '火', '水', '木', '金', '土'],
    'ja-full': ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'],
    'zh-full': ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'],
    'fr-full': ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
    'fr-abbr': ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
    'de-full': ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
    'de-abbr': ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
    'it-full': ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'],
    'es-full': ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
    'ru-full': ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'],
    'ru-abbr': ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    'num-0': ['0', '1', '2', '3', '4', '5', '6'],
    'num-iso': ['7', '1', '2', '3', '4', '5', '6'],
    'sym-geo': ['●', '○', '◐', '◑', '◒', '◓', '◆'],
    'sym-bar': ['▮', '▯', '▯', '▯', '▯', '▯', '▮'],
    'sym-dot': ['•', '·', '·', '·', '·', '·', '•'],
  };
  const WEEKDAY_PRESETS = [
    ['en-full', '영문 전체 Sunday'], ['en-abbr', '영문 약어 Sun'], ['en-upper', '영문 대문자 SUN'], ['en-lower', '영문 소문자 sun'],
    ['en-2', '영문 2자 SU'], ['en-1', '영문 1자 S'], ['en-1-lower', '영문 1자 소문자 s'], ['ko-full', '한글 전체 일요일'], ['ko-1', '한글 1자 일'],
    ['hanja', '한자 日'], ['ja-full', '일본어 日曜日'], ['zh-full', '중국어 星期日'], ['fr-full', '프랑스어 dimanche'], ['fr-abbr', '프랑스어 약어 dim.'],
    ['de-full', '독일어 Sonntag'], ['de-abbr', '독일어 약어 So'], ['it-full', '이탈리아어 domenica'], ['es-full', '스페인어 domingo'],
    ['ru-full', '러시아어 воскресенье'], ['ru-abbr', '러시아어 약어 Вс'], ['num-0', '숫자 0–6 (일=0)'], ['num-iso', '숫자 ISO (월=1, 일=7)'],
    ['sym-geo', '기호 ● ○ ◐'], ['sym-bar', '기호 ▮ ▯'], ['sym-dot', '기호 • ·'], ['custom', '사용자 지정'],
  ];

  const M = {
    'en-full': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    'en-upper': ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
    'en-abbr': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    'en-lower': ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
    'fr-full': ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    'de-full': ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    'it-full': ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
    'es-full': ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    'ru-full': ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
    'ru-upper': ['ЯНВ', 'ФЕВ', 'МАР', 'АПР', 'МАЙ', 'ИЮН', 'ИЮЛ', 'АВГ', 'СЕН', 'ОКТ', 'НОЯ', 'ДЕК'],
  };
  const MONTH_PRESETS = [
    ['num', '1, 2, 3'], ['num2', '01, 02, 03'], ['en-full', 'January'], ['en-upper', 'JAN'], ['en-abbr', 'Jan'], ['en-lower', 'jan'],
    ['ko', '1월'], ['cn', '一月'], ['ja', '1月'], ['roman', 'Ⅰ, Ⅱ, Ⅲ'], ['roman-ascii', 'I, II, III'],
    ['fr-full', '프랑스어 janvier'], ['de-full', '독일어 Januar'], ['it-full', '이탈리아어 gennaio'], ['es-full', '스페인어 enero'],
    ['ru-full', '러시아어 январь'], ['ru-upper', '러시아어 ЯНВ'], ['custom', '사용자 지정'],
  ];
  const DAY_PRESETS = [
    ['num', '1, 2, 3'], ['num2', '01, 02, 03'], ['num3', '001, 002, 003'], ['ord', '1st, 2nd, 3rd'], ['cn', '一, 二, 三'],
    ['fin', '壹, 貳, 參'], ['roman', 'Ⅰ, Ⅱ, Ⅲ'], ['roman-ascii', 'I, II, III'], ['circled', '①, ②, ③'], ['fullwidth', '１, ２, ３ (전각)'],
    ['doy', '연중 일수 001–365'], ['bin', '이진수 1, 10, 11'], ['hex', '16진수 01–1F'], ['custom', '사용자 지정 (날짜별)'],
  ];
  const YEAR_PRESETS = [['full', '2027'], ['short', '27'], ['apos', '’27'], ['roman', 'MMXXVII'], ['cn', '二〇二七'], ['cn-nian', '二〇二七年'], ['ko', '2027년'], ['custom', '사용자 지정']];
  const WEEK_PRESETS = [
    ['num', '1, 2, 3'], ['num2', '01, 02, 03'], ['W', 'W01, W02'], ['WK', 'WK01, WK02'], ['Week', 'Week 1'], ['KW', 'KW 01'],
    ['ko', '1주차'], ['cn', '第一週'], ['roman', 'Ⅰ, Ⅱ'], ['custom', '사용자 지정'],
  ];

  function dayValue(n, preset, el) {
    switch (preset) {
      case 'num2': return pad(n, 2);
      case 'num3': return pad(n, 3);
      case 'ord': return ordinal(n);
      case 'cn': return cnNum(n);
      case 'fin': return finNum(n);
      case 'roman': return uroman(n);
      case 'roman-ascii': return roman(n);
      case 'circled': return circled(n);
      case 'fullwidth': return fullwidth(n);
      case 'doy': return el && el.doy ? pad(el.doy, 3) : String(n);
      case 'bin': return n.toString(2);
      case 'hex': return pad(n.toString(16).toUpperCase(), 2);
      default: return String(n);
    }
  }
  function monthValue(m, preset, cfg) {
    const n = m + 1;
    if (preset === 'custom') return (cfg.custom && cfg.custom[m] != null && cfg.custom[m] !== '') ? cfg.custom[m] : String(n);
    if (M[preset]) return M[preset][m];
    switch (preset) {
      case 'num2': return pad(n, 2);
      case 'ko': return n + '월';
      case 'cn': return cnNum(n) + '月';
      case 'ja': return n + '月';
      case 'roman': return uroman(n);
      case 'roman-ascii': return roman(n);
      default: return String(n);
    }
  }
  function yearValue(y, preset, cfg) {
    switch (preset) {
      case 'short': return pad(Math.abs(y) % 100, 2);
      case 'apos': return '’' + pad(Math.abs(y) % 100, 2);
      case 'roman': return roman(y);
      case 'cn': return String(y).split('').map((c) => CN[+c] || c).join('');
      case 'cn-nian': return String(y).split('').map((c) => CN[+c] || c).join('') + '年';
      case 'ko': return y + '년';
      case 'custom': return cfg.customText ? String(cfg.customText).replace(/\{y\}/g, y) : String(y);
      default: return String(y);
    }
  }
  function weekValue(n, preset, cfg) {
    switch (preset) {
      case 'num2': return pad(n, 2);
      case 'W': return 'W' + pad(n, 2);
      case 'WK': return 'WK' + pad(n, 2);
      case 'Week': return 'Week ' + n;
      case 'KW': return 'KW ' + pad(n, 2);
      case 'ko': return n + '주차';
      case 'cn': return '第' + cnNum(n) + '週';
      case 'roman': return uroman(n);
      case 'custom': return cfg.customText ? String(cfg.customText).replace(/\{n\}/g, n).replace(/\{nn\}/g, pad(n, 2)) : String(n);
      default: return String(n);
    }
  }
  function weekdayValue(dow, cfg) {
    const base = cfg.preset === 'custom' ? W['en-abbr'] : W[cfg.preset] || W['en-abbr'];
    const c = cfg.custom && cfg.custom[dow];
    return c != null && c !== '' ? c : base[dow];
  }

  function applyCase(s, mode) {
    if (mode === 'upper') return s.toUpperCase();
    if (mode === 'lower') return s.toLowerCase();
    if (mode === 'title') return s.replace(/(^|\s)(\S)/g, (a, b, c) => b + c.toUpperCase());
    return s;
  }

  /** full text for an element */
  function text(el, N, D) {
    if (!N) return '';
    let cfgKey = el.kind;
    const cfg = N[cfgKey] || {};
    let v;
    const ctx = {};
    if (el.kind === 'day') {
      if (el.custom) v = el.raw;
      else if (cfg.preset === 'custom') {
        const c = cfg.custom && cfg.custom[el.d - 1];
        v = c != null && c !== '' ? c : String(el.d);
      } else v = dayValue(el.d, cfg.preset, el);
      if (!el.custom) {
        ctx.m = monthValue(el.m, N.month.preset, N.month);
        ctx.y = yearValue(el.y, N.year.preset, N.year);
        ctx.w = weekdayValue(el.dow, N.weekday);
        ctx.wk = weekValue(el.wk || 1, N.week.preset, N.week);
      }
    } else if (el.kind === 'weekday' || el.kind === 'wdtag') {
      v = weekdayValue(el.dow, cfg.useWeekday && el.kind === 'wdtag' ? N.weekday : cfg);
    } else if (el.kind === 'month') {
      v = monthValue(el.m, cfg.preset, cfg); ctx.y = yearValue(el.y, N.year.preset, N.year);
    } else if (el.kind === 'year') v = yearValue(el.y, cfg.preset, cfg);
    else if (el.kind === 'week') v = weekValue(el.wk || el.row + 1, cfg.preset, cfg);
    v = String(v == null ? '' : v);
    if (cfg.charSep) v = Array.from(v).join(cfg.charSep);
    let out = v;
    if (cfg.template && cfg.template.indexOf('{v}') >= 0) {
      out = cfg.template.replace(/\{v\}/g, v).replace(/\{m\}/g, ctx.m || '').replace(/\{y\}/g, ctx.y || '').replace(/\{w\}/g, ctx.w || '').replace(/\{wk\}/g, ctx.wk || '').replace(/\\n/g, '\n');
    }
    out = (cfg.prefix || '') + out + (cfg.suffix || '');
    return applyCase(out, cfg.case);
  }

  DF.Notation = {
    text, W, M, WEEKDAY_PRESETS, MONTH_PRESETS, DAY_PRESETS, YEAR_PRESETS, WEEK_PRESETS,
    dayValue, monthValue, yearValue, weekValue, weekdayValue, roman, cnNum, circled,
    defaults() {
      const base = { prefix: '', suffix: '', template: '{v}', case: 'none', charSep: '' };
      return {
        day: Object.assign({}, base, { preset: 'num', custom: [] }),
        weekday: Object.assign({}, base, { preset: 'en-1-lower', custom: ['', '', '', '', '', '', ''] }),
        wdtag: Object.assign({}, base, { preset: 'en-abbr', custom: ['', '', '', '', '', '', ''] }),
        month: Object.assign({}, base, { preset: 'en-full', custom: [] }),
        year: Object.assign({}, base, { preset: 'full', customText: '{y}' }),
        week: Object.assign({}, base, { preset: 'W', customText: 'W{nn}' }),
      };
    },
  };
})();
