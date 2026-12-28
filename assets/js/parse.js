/*
 * Twitch Recap parser & statistics engine.
 *
 * Runs in the browser (window.RecapParse) and in Node (module.exports).
 * No DOM access, no network access, no dependencies beyond JSZip + PapaParse
 * which are passed in by the caller.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RecapParse = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Small date / number helpers
   * ------------------------------------------------------------------ */

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function dateKey(d) {
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function parseKey(key) {
    var parts = String(key).split('-').map(Number);
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  }

  function addDays(key, n) {
    var d = parseKey(key);
    d.setUTCDate(d.getUTCDate() + n);
    return dateKey(d);
  }

  function diffDays(a, b) {
    return Math.round((parseKey(b) - parseKey(a)) / 86400000);
  }

  // Many events share a date. Validate each distinct calendar date once.
  var validDates = new Set();
  function isDateKey(s) {
    if (validDates.has(s)) return true;
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || dateKey(parseKey(s)) !== s) return false;
    if (validDates.size < 10000) validDates.add(s);
    return true;
  }

  function datePart(s) {
    return typeof s === 'string' ? s.slice(0, 10) : '';
  }

  function num(v) {
    var n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function norm(s) {
    return String(s == null ? '' : s).trim().toLowerCase();
  }

  function minKey(a, b) {
    if (!a) return b;
    if (!b) return a;
    return a < b ? a : b;
  }

  function maxKey(a, b) {
    if (!a) return b;
    if (!b) return a;
    return a > b ? a : b;
  }

  /* ------------------------------------------------------------------ *
   * Text helpers
   * ------------------------------------------------------------------ */

  var SMALL_WORDS = {
    a: 1, an: 1, and: 1, as: 1, at: 1, but: 1, by: 1, for: 1, from: 1,
    in: 1, into: 1, nor: 1, of: 1, on: 1, onto: 1, or: 1, over: 1, per: 1,
    the: 1, to: 1, up: 1, via: 1, vs: 1, with: 1
  };

  // Twitch exports category names lower-cased ("just chatting"). The pageview
  // and video_play exports usually carry the proper casing, but if they don't
  // we can at least make the label look human.
  function titleCaseGame(value) {
    var s = String(value == null ? '' : value).trim();
    if (!s) return 'Unknown category';
    return s
      .split(/\s+/)
      .map(function (word, i) {
        var lower = word.toLowerCase();
        if (i > 0 && SMALL_WORDS[lower]) return lower;
        // Keep already-cased acronyms / CamelCase words intact.
        if (/[A-Z]/.test(word.slice(1))) return word;
        return lower.charAt(0).toUpperCase() + lower.slice(1);
      })
      .join(' ');
  }

  /* ------------------------------------------------------------------ *
   * CSV / archive reading
   * ------------------------------------------------------------------ */

  function findEntry(entries, re) {
    for (var i = 0; i < entries.length; i++) {
      if (re.test(entries[i].name)) return entries[i];
    }
    return null;
  }

  function stripBom(text) {
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  }

  function readCsv(file, Papa, label, onProgress) {
    if (!file) return Promise.resolve([]);
    return file.async('string').then(function (text) {
      if (onProgress) onProgress(label);
      var parsed = Papa.parse(stripBom(text), {
        header: true,
        skipEmptyLines: 'greedy',
        dynamicTyping: false
      });
      if (parsed.errors && parsed.errors.length) {
        // PapaParse reports recoverable issues (e.g. a stray quote). We keep
        // going: a handful of broken rows should not kill the whole recap.
        var fatal = parsed.errors.filter(function (e) { return e.type === 'Quotes'; });
        if (fatal.length > 40) {
          throw new Error('Could not parse ' + label + '.csv — the file looks malformed.');
        }
      }
      // Keep just the columns used by the calculator. In particular do not
      // retain addresses, device identifiers, searches or referrer URLs.
      var columns = {
        chat_messages: ['time','time_utc','channel','body','body_full','msg_id','filtered_tags'],
        minute_watched: ['day','minutes_watched_unadjusted','channel_name','game_name','content_mode','platform'],
        pageview: ['time','time_utc','game'],
        video_play: ['game'],
        minute_broadcast: ['time','time_utc','game','game_name','minutes_broadcast']
      }[label];
      return (parsed.data || []).map(function (row) {
        var kept = {};
        for (var key of columns) kept[key] = row[key];
        return kept;
      });
    });
  }

  /**
   * Read a Twitch "Download a Copy of Your Personal Data" zip.
   *
   * @param {ArrayBuffer|Uint8Array} buffer
   * @param {{JSZip:any, Papa:any}} deps
   * @param {(progress:{step:string, pct:number})=>void} [onProgress]
   * @returns {Promise<{metadata:object, minuteWatched:Array, chatMessages:Array,
   *   pageview:Array, videoPlay:Array, minuteBroadcast:Array,
   *   files:object}>}
   */
  function parseZip(buffer, deps, onProgress) {
    var JSZip = deps && deps.JSZip;
    var Papa = deps && deps.Papa;
    if (!JSZip || !Papa) {
      return Promise.reject(new Error('Parser dependencies are missing.'));
    }

    function report(step, pct) {
      if (onProgress) onProgress({ step: step, pct: pct });
    }

    report('Unpacking your archive…', 4);

    return JSZip.loadAsync(buffer).then(async function (zip) {
      var entries = Object.keys(zip.files)
        .map(function (name) { return zip.files[name]; })
        .filter(function (f) { return !f.dir; });

      var metaFile = findEntry(entries, /(^|\/)metadata\.json$/i);
      var files = {
        minute_watched: findEntry(entries, /minute_watched\.csv$/i),
        chat_messages: findEntry(entries, /chat_messages\.csv$/i),
        pageview: findEntry(entries, /pageview\.csv$/i),
        video_play: findEntry(entries, /video_play\.csv$/i),
        minute_broadcast: findEntry(entries, /minute_broadcast\.csv$/i)
      };

      if (!files.minute_watched && !files.chat_messages && !files.minute_broadcast) {
        throw new Error(
          'This zip does not look like a Twitch data export. ' +
          'Expected minute_watched.csv, chat_messages.csv or minute_broadcast.csv.'
        );
      }

      var metadata = {};
      if (metaFile) {
        try {
          metadata = JSON.parse(stripBom(await metaFile.async('string'))) || {};
        } catch { /* Older exports can be read without metadata. */ }
      }
      async function read(key, label, pct, next) {
        report(label, pct);
        return readCsv(files[key], Papa, key, function () { report(label, next); });
      }
      var minuteWatched = await read('minute_watched', 'Reading watch time…', 12, 24);
      var chatMessages = await read('chat_messages', 'Counting chat messages…', 34, 58);
      var pageview = await read('pageview', 'Reading browsing history…', 64, 72);
      var videoPlay = await read('video_play', 'Reading player events…', 76, 84);
      var minuteBroadcast = await read('minute_broadcast', 'Reading broadcasts…', 86, 88);
      report('Crunching the numbers…', 90);
      return {
        metadata, minuteWatched, chatMessages, pageview, videoPlay, minuteBroadcast,
        files: Object.fromEntries(Object.keys(files).map(key => [key, !!files[key]]))
      };
    });
  }

  /* ------------------------------------------------------------------ *
   * Window detection
   * ------------------------------------------------------------------ */

  var FULL_YEAR_MIN_SPAN = 300;

  function officialWindowFor(year) {
    return {
      start: String(year - 1) + '-11-01',
      end: String(year) + '-10-31',
      year: year,
      mode: 'official'
    };
  }

  function detectRange(data) {
    var start = '';
    var end = '';
    var years = new Set();

    function see(key) {
      if (!isDateKey(key)) return;
      // The first event on November 1 belongs to the following Recap.
      years.add(Number(key.slice(0,4)) + (key.slice(5,7) >= '11' ? 1 : 0));
      start = minKey(start, key);
      end = maxKey(end, key);
    }

    (data.minuteWatched || []).forEach(function (r) { see(r.day); });
    (data.chatMessages || []).forEach(function (r) {
      see(datePart(r.time) || datePart(r.time_utc));
    });
    (data.pageview || []).forEach(function (r) {
      see(datePart(r.time) || datePart(r.time_utc));
    });

    (data.minuteBroadcast || []).forEach(function (r) {
      see(datePart(r.time) || datePart(r.time_utc));
    });
    if (!start || !end) {
      var metaStart = datePart(data.metadata && data.metadata.StartTime);
      var metaEnd = datePart(data.metadata && data.metadata.EndTime);
      if (isDateKey(metaStart) && isDateKey(metaEnd)) {
        start = metaStart;
        end = metaEnd;
      }
    }

    return {
      start: start || '',
      end: end || '',
      span: start && end ? diffDays(start, end) + 1 : 0,
      years: Array.from(years).sort(function (a,b) { return b-a; })
    };
  }

  function overlapDays(aStart, aEnd, bStart, bEnd) {
    var start = aStart > bStart ? aStart : bStart;
    var end = aEnd < bEnd ? aEnd : bEnd;
    if (start > end) return 0;
    return diffDays(start, end) + 1;
  }

  /**
   * Pick the most likely annual recap window for the export.
   *
   * We model Recap as a rolling 12-month window that ends on October 31
   * (Nov 1 of the previous year → Oct 31 of the recap year). When the export
   * covers at least ~10 months we default to that window, otherwise we show
   * the export as a "preview" range.
   */
  function detectWindow(data) {
    var range = detectRange(data);
    var candidates = range.years.map(officialWindowFor);
    // Prefer the latest complete year, even when an older one has a leap day.
    // Missing years between two distant events are never offered.
    var best = null, bestCoverage = 0;
    candidates.forEach(function (win) {
      win.overlap = overlapDays(range.start, range.end, win.start, win.end);
      var coverage = win.overlap / (diffDays(win.start,win.end) + 1);
      if (coverage > bestCoverage) {
        best = win;
        bestCoverage = coverage;
      }
    });
    var isFull = range.span >= FULL_YEAR_MIN_SPAN && best && best.overlap > 0;
    var chosen = isFull ? best : {
      start: range.start,
      end: range.end,
      year: range.end ? parseKey(range.end).getUTCFullYear() : new Date().getUTCFullYear(),
      mode: 'preview'
    };

    return {
      start: chosen.start,
      end: chosen.end,
      year: chosen.year,
      mode: chosen.mode,
      official: best,
      presets: candidates,
      dataStart: range.start,
      dataEnd: range.end,
      dataSpan: range.span,
      isFullYear: !!isFull
    };
  }

  /* ------------------------------------------------------------------ *
   * Emote parsing
   * ------------------------------------------------------------------ */

  function extractEmoteIds(tags) {
    if (!tags) return [];
    var match = /(?:^|;)emotes=([^;]*)/.exec(tags);
    if (!match || !match[1]) return [];
    var ids = [];
    var parts = match[1].split('/');
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      var colon = part.indexOf(':');
      var id = colon === -1 ? part : part.slice(0, colon);
      if (!id || !/^[A-Za-z0-9_]+$/.test(id)) continue;
      var ranges = colon === -1 ? '' : part.slice(colon + 1);
      var count = ranges ? ranges.split(',').length : 1;
      for (var j = 0; j < count; j++) ids.push(id);
    }
    return ids;
  }

  function tagValue(tags, key) {
    if (!tags) return '';
    var parts = String(tags).split(';');
    var prefix = key + '=';
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].indexOf(prefix) === 0) return parts[i].slice(prefix.length);
    }
    return '';
  }

  // Include live streams and archived broadcasts in watch time.
  // Accept the short forms used in older exports.
  function watchModeKind(mode) {
    var m = norm(mode);
    if (m === 'live stream' || m === 'live') return 'live';
    if (m === 'vod archive' || m === 'vod') return 'vod';
    return '';
  }

  function chatText(r) {
    if (r.body == null && r.body_full == null) return null;
    var body = r.body == null ? '' : String(r.body).trim();
    if (body) return body;
    return r.body_full == null ? '' : String(r.body_full).trim();
  }

  /**
   * Build the unique message list for a window.
   *
   * Twitch's chat export can repeat the same message on several rows and may
   * repeat it under the wrong channel. Counting is by msg_id; when copies
   * disagree, the original row is identifiable because its filtered_tags
   * `id=` equals msg_id. Blank/ID-less rows are export artefacts and are
   * ignored. If an older export has no msg_id column at all, fall back to
   * counting every non-empty row.
   */
  function prepareChatRows(rows, start, end) {
    var inWindow = [];
    var hasMsgId = false;
    (rows || []).forEach(function (r) {
      var d = datePart(r.time) || datePart(r.time_utc);
      if (!isDateKey(d) || d < start || d > end) return;
      inWindow.push(r);
      if (String(r.msg_id == null ? '' : r.msg_id).trim()) hasMsgId = true;
    });

    if (!hasMsgId) {
      return inWindow.filter(function (r) {
        var text = chatText(r);
        return text === null || text !== '';
      });
    }

    var groups = new Map();
    inWindow.forEach(function (r) {
      var id = String(r.msg_id == null ? '' : r.msg_id).trim();
      if (!id || chatText(r) === '') return;
      var first = groups.get(id);
      // Only inspect IRC tags when the ID actually occurs twice.
      if (!first || (tagValue(first.filtered_tags,'id') !== id && tagValue(r.filtered_tags,'id') === id)) {
        groups.set(id, r);
      }
    });
    return Array.from(groups.values());
  }

  function emoteUrl(id) {
    return 'https://static-cdn.jtvnw.net/emoticons/v2/' + id + '/default/dark/3.0';
  }

  /* ------------------------------------------------------------------ *
   * Main computation
   * ------------------------------------------------------------------ */

  function emptyChannel(key, display) {
    return {
      key: key,
      login: key,
      display: display || key,
      minutes: 0,
      liveMinutes: 0,
      vodMinutes: 0,
      chats: 0,
      days: new Set(),
      chatDays: new Set(),
      games: new Map(),
      first: '',
      last: ''
    };
  }

  function bump(map, key, amount) {
    map.set(key, (map.get(key) || 0) + amount);
  }

  function topEntry(map) {
    var bestKey = '';
    var bestValue = -1;
    map.forEach(function (value, key) {
      if (value > bestValue) {
        bestValue = value;
        bestKey = key;
      }
    });
    return { key: bestKey, value: bestValue < 0 ? 0 : bestValue };
  }

  function longestRun(days) {
    var best = { days: 0, start: '', end: '' };
    var start, last, length = 0;
    Array.from(days).sort().forEach(function (day) {
      if (!last || diffDays(last, day) !== 1) {
        start = day;
        length = 0;
      }
      length++;
      if (length > best.days) best = { days: length, start: start, end: day };
      last = day;
    });
    return best;
  }

  // Filter and deduplicate by the original export dates first. Only the chat
  // clock uses local time, never the annual totals or channel streaks.
  function chatActivity(rows) {
    var stamp = /^(\d{4}-\d{2}-\d{2})[ T]([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+]00:?00)?$/;
    var local = rows.some(function (r) { return stamp.test(r.time_utc); });
    var slots = Array.from({length:168},function () { return {count:0,channels:new Map()}; });
    var hours = new Array(24).fill(0);
    var buckets = new Map(), total = 0;
    rows.forEach(function (row) {
      var m = stamp.exec(local ? row.time_utc : row.time);
      if (!m || !isDateKey(m[1])) return;
      var utc = Date.parse(m[1]+'T'+m[2]+':'+m[3]+':00Z');
      var offset = local ? new Date(utc).getTimezoneOffset() : 0;
      var clock = new Date(utc - offset * 60000);
      var weekday = (clock.getUTCDay()+6)%7, hour = clock.getUTCHours();
      var cell = slots[weekday*24+hour];
      cell.count++;
      if (norm(row.channel)) bump(cell.channels,norm(row.channel),1);
      hours[hour]++;
      total++;
      // Separate repeated clock hours when daylight saving time ends.
      var key = clock.toISOString().slice(0,13)+'/'+offset;
      bump(buckets,key,1);
    });
    if (!total) return null;
    var best = topEntry(buckets);
    var cells = slots.map(function (slot) {
      return {count:slot.count,leader:topEntry(slot.channels)};
    });
    var peak = cells.reduce(function (a,c,i) { return c.count>cells[a].count?i:a; },0);
    // Compare the same three clock hours across all dates, including midnight.
    var prime = {hour:0,count:0};
    hours.forEach(function (n,i) {
      var count = n + hours[(i+1)%24] + hours[(i+2)%24];
      if (count > prime.count) prime = {hour:i,count:count};
    });
    return {
      total:total, cells:cells, peak:peak, prime:prime,
      zone:local ? Intl.DateTimeFormat().resolvedOptions().timeZone : null,
      record:{day:best.key.slice(0,10),hour:Number(best.key.slice(11,13)),count:best.value}
    };
  }

  // A broadcast counter is cumulative. Attribute each increment to the
  // category reported at that sample. Do not count elapsed time twice.
  function broadcasts(rows, start, end, gameDisplay) {
    var samples = rows.map(function (row) {
      var time = row.time || row.time_utc || '';
      return {
        day: datePart(time),
        ts: Date.parse(time.replace(' ', 'T').replace(/Z?$/, 'Z')),
        value: num(row.minutes_broadcast),
        game: norm(row.game || row.game_name)
      };
    }).filter(function (r) {
      return isDateKey(r.day) && isFinite(r.ts) && r.value > 0;
    }).sort(function (a,b) { return a.ts - b.ts; });
    var prev, current, total = 0;
    var days = new Set(), games = new Map(), sessions = [];
    samples.forEach(function (r) {
      var gap = prev ? (r.ts - prev.ts) / 60000 : 0;
      if (prev && gap === 0 && prev.value === r.value) return;
      var reset = !prev || r.value < prev.value || gap > Math.max(5, r.value - prev.value + 3);
      var delta = reset ? r.value : r.value - prev.value;
      if (reset) current = null;
      prev = r;
      if (r.day < start || r.day > end || !delta) return;
      // The first sample may belong to a stream already in progress.
      delta = Math.min(delta, (r.ts - parseKey(start).getTime()) / 60000 + 1);
      if (!current) {
        current = { day: r.day, minutes: 0 };
        sessions.push(current);
      }
      days.add(r.day);
      total += delta;
      current.minutes += delta;
      bump(games, r.game, delta);
    });
    if (!total) return null;
    return {
      minutes: total, days: days.size, sessions: sessions,
      categories: Array.from(games, function (entry) {
        return { key: entry[0], display: entry[0] ? gameDisplay(entry[0]) : '', minutes: entry[1] };
      }).sort(function (a,b) {return b.minutes - a.minutes;})
    };
  }

  /**
   * Compute everything the recap page needs.
   *
   * @param {object} data result of parseZip()
   * @param {{start:string,end:string,includeVods?:boolean,mode?:string}} options
   */
  function computeRecap(data, options) {
    options = options || {};
    var start = options.start;
    var end = options.end;
    if (!isDateKey(start) || !isDateKey(end) || start > end || diffDays(start, end) > 36525) {
      throw new Error('Invalid recap window.');
    }
    var includeVods = options.includeVods !== false;

    var watchRows = (data.minuteWatched || []).filter(function (r) {
      if (!isDateKey(r.day) || r.day < start || r.day > end) return false;
      if (num(r.minutes_watched_unadjusted) <= 0) return false;
      var kind = watchModeKind(r.content_mode);
      if (!kind) return false;
      if (kind === 'vod' && !includeVods) return false;
      return true;
    });

    var chatRows = prepareChatRows(data.chatMessages || [], start, end);

    var pageviewRows = (data.pageview || []).filter(function (r) {
      var d = datePart(r.time) || datePart(r.time_utc);
      return isDateKey(d) && d >= start && d <= end;
    });

    /* ---- canonical category names from pageview / video_play ---- */
    var gameNames = new Map();
    function rememberGame(name) {
      var key = norm(name);
      if (!key) return;
      var raw = String(name).trim();
      // Watch rows are lower-cased by Twitch ("just chatting"); only use
      // properly-cased names from pageview / video_play as canonical.
      if (!/[A-Z]/.test(raw)) return;
      if (!gameNames.has(key)) gameNames.set(key, raw);
    }
    pageviewRows.forEach(function (r) { rememberGame(r.game); });
    (data.videoPlay || []).forEach(function (r) { rememberGame(r.game); });
    watchRows.forEach(function (r) { rememberGame(r.game_name); });

    function gameDisplay(key) {
      return gameNames.get(key) || titleCaseGame(key);
    }

    /* ---- channels ---- */
    var channels = new Map();

    watchRows.forEach(function (r) {
      var key = norm(r.channel_name);
      if (!key) return;
      var c = channels.get(key);
      if (!c) {
        c = emptyChannel(key, r.channel_name);
        channels.set(key, c);
      }
      var minutes = num(r.minutes_watched_unadjusted);
      c.minutes += minutes;
      c.days.add(r.day);
      c.first = minKey(c.first, r.day);
      c.last = maxKey(c.last, r.day);
      var mode = watchModeKind(r.content_mode);
      if (mode === 'vod') c.vodMinutes += minutes;
      else c.liveMinutes += minutes;
      var game = norm(r.game_name);
      if (game) bump(c.games, game, minutes);
    });

    var emoteCounts = new Map();
    var emoteNames = new Map();
    var emoteMessages = 0;
    var chatDaySet = new Set();

    chatRows.forEach(function (r) {
      var key = norm(r.channel);
      if (!key) return;
      var c = channels.get(key);
      if (!c) {
        c = emptyChannel(key, r.channel);
        channels.set(key, c);
      }
      c.chats += 1;
      var day = datePart(r.time) || datePart(r.time_utc);
      c.chatDays.add(day);
      chatDaySet.add(day);

      var ids = extractEmoteIds(r.filtered_tags);
      if (ids.length && r.body) {
        var positions = tagValue(r.filtered_tags, 'emotes');
        positions.split('/').forEach(function (tag) {
          var match = /^([a-zA-Z0-9_]+):(\d+)-(\d+)/.exec(tag);
          if (!match || emoteNames.has(match[1])) return;
          var name = Array.from(r.body).slice(+match[2], +match[3]+1).join('');
          if (/^(?:[a-zA-Z0-9_:+-]{2,40}|<3|[:;]-?[()])$/.test(name)) emoteNames.set(match[1], name);
        });
      }
      if (ids.length) emoteMessages += 1;
      for (var i = 0; i < ids.length; i++) bump(emoteCounts, ids[i], 1);
    });

    /* ---- totals ---- */
    var totalMinutes = 0;
    var liveMinutes = 0;
    var vodMinutes = 0;
    var watchDaySet = new Set();

    watchRows.forEach(function (r) {
      var minutes = num(r.minutes_watched_unadjusted);
      totalMinutes += minutes;
      var mode = watchModeKind(r.content_mode);
      if (mode === 'vod') vodMinutes += minutes;
      else liveMinutes += minutes;
      watchDaySet.add(r.day);
    });

    var pageviewDaySet = new Set();
    pageviewRows.forEach(function (r) {
      var d = datePart(r.time) || datePart(r.time_utc);
      if (isDateKey(d)) pageviewDaySet.add(d);
    });

    var visitedDays = new Set();
    watchDaySet.forEach(function (d) { visitedDays.add(d); });
    chatDaySet.forEach(function (d) { visitedDays.add(d); });
    pageviewDaySet.forEach(function (d) { visitedDays.add(d); });

    var windowDays = diffDays(start, end) + 1;

    /* ---- daily / monthly series ---- */
    var byDay = new Map();
    for (var i = 0; i < windowDays; i++) {
      byDay.set(addDays(start, i), { date: addDays(start, i), minutes: 0, chats: 0 });
    }
    watchRows.forEach(function (r) {
      var entry = byDay.get(r.day);
      if (entry) entry.minutes += num(r.minutes_watched_unadjusted);
    });
    chatRows.forEach(function (r) {
      var d = datePart(r.time) || datePart(r.time_utc);
      var entry = byDay.get(d);
      if (entry) entry.chats += 1;
    });

    var byMonth = new Map();
    byDay.forEach(function (entry) {
      var key = entry.date.slice(0, 7);
      if (!byMonth.has(key)) byMonth.set(key, { key: key, minutes: 0, chats: 0 });
      var m = byMonth.get(key);
      m.minutes += entry.minutes;
      m.chats += entry.chats;
    });

    /* ---- weekday chat rhythm (Mon-first) ---- */
    var monthChannels = new Map();
    watchRows.forEach(function (row) {
      var key = row.day.slice(0, 7);
      if (!monthChannels.has(key)) monthChannels.set(key, new Map());
      if (norm(row.channel_name)) bump(monthChannels.get(key), norm(row.channel_name), num(row.minutes_watched_unadjusted));
    });
    monthChannels.forEach(function (items, month) {
      var best = topEntry(items);
      byMonth.get(month).leader = best.key;
      byMonth.get(month).leaderMinutes = best.value;
    });

    var weekdayChats = [0, 0, 0, 0, 0, 0, 0];
    chatRows.forEach(function (r) {
      var d = datePart(r.time) || datePart(r.time_utc);
      if (!isDateKey(d)) return;
      var jsDay = parseKey(d).getUTCDay(); // 0 = Sunday
      var mondayFirst = (jsDay + 6) % 7; // 0 = Monday
      weekdayChats[mondayFirst] += 1;
    });

    /* ---- platforms ---- */
    var platformMinutes = new Map();
    watchRows.forEach(function (r) {
      var p = norm(r.platform) || 'unknown';
      bump(platformMinutes, p, num(r.minutes_watched_unadjusted));
    });
    var platformLabels = {
      web: 'Web',
      android: 'Android',
      ios: 'iOS',
      'android tv': 'Android TV',
      'fire tv': 'Fire TV',
      'apple tv': 'Apple TV',
      'samsung tv': 'Samsung TV',
      'lg tv': 'LG TV',
      playstation: 'PlayStation',
      xbox: 'Xbox',
      switch: 'Switch',
      chromecast: 'Chromecast',
      unknown: 'Unknown'
    };
    var platforms = Array.from(platformMinutes.entries())
      .map(function (entry) {
        return {
          key: entry[0],
          label: platformLabels[entry[0]] || titleCaseGame(entry[0]),
          minutes: entry[1],
          share: totalMinutes ? entry[1] / totalMinutes : 0
        };
      })
      .sort(function (a, b) { return b.minutes - a.minutes; });

    /* ---- top streamers ---- */
    var channelList = Array.from(channels.values())
      .filter(function (c) { return c.minutes > 0; })
      .sort(function (a, b) {
        return b.minutes - a.minutes || b.chats - a.chats || a.key.localeCompare(b.key);
      });

    var allChannels = channelList.concat(Array.from(channels.values()).filter(function (c) { return !c.minutes; })).map(function (c, index) {
      var game = topEntry(c.games);
      return {
        rank: index + 1,
        key: c.key,
        login: c.login,
        display: c.display,
        minutes: c.minutes,
        hours: c.minutes / 60,
        liveMinutes: c.liveMinutes,
        vodMinutes: c.vodMinutes,
        chats: c.chats,
        days: c.days.size,
        watchStreak: longestRun(c.days),
        chatDays: c.chatDays.size,
        first: c.first,
        last: c.last,
        share: totalMinutes ? c.minutes / totalMinutes : 0,
        topGame: game.key ? gameDisplay(game.key) : '',
        topGameKey: game.key,
        topGameMinutes: game.value
      };
    });

    /* ---- top chat channels ---- */
    var chatChannels = Array.from(channels.values())
      .filter(function (c) { return c.chats > 0; })
      .sort(function (a, b) { return b.chats - a.chats || b.minutes - a.minutes; });
    var topChatChannel = chatChannels.length
      ? {
          key: chatChannels[0].key,
          display: chatChannels[0].display,
          chats: chatChannels[0].chats
        }
      : null;

    /* ---- categories ---- */
    var categoryMinutes = new Map();
    watchRows.forEach(function (r) {
      var key = norm(r.game_name);
      if (!key) return;
      bump(categoryMinutes, key, num(r.minutes_watched_unadjusted));
    });
    var topCategories = Array.from(categoryMinutes.entries())
      .map(function (entry) {
        return {
          key: entry[0],
          display: gameDisplay(entry[0]),
          minutes: entry[1],
          hours: entry[1] / 60,
          share: totalMinutes ? entry[1] / totalMinutes : 0
        };
      })
      .sort(function (a, b) { return b.minutes - a.minutes || a.key.localeCompare(b.key); })
      .slice(0, 5);

    /* ---- emotes ---- */
    var topEmotes = Array.from(emoteCounts.entries())
      .map(function (entry) {
        return { id: entry[0], name: emoteNames.get(entry[0]) || (data.emoteNames || {})[entry[0]] || '', count: entry[1], url: emoteUrl(entry[0]) };
      })
      .sort(function (a, b) { return b.count - a.count || a.id.localeCompare(b.id); })
      .slice(0, 8);

    /* ---- busiest day ---- */
    var busiestDay = null;
    byDay.forEach(function (entry) {
      if (!busiestDay || entry.minutes > busiestDay.minutes ||
          (entry.minutes === busiestDay.minutes && entry.chats > busiestDay.chats)) {
        busiestDay = entry;
      }
    });

    var streakLeader = allChannels.reduce(function (best,channel) {
      if (!channel.days) return best;
      return !best || channel.watchStreak.days>best.watchStreak.days ? channel : best;
    },null);

    /* ---- misc ---- */
    var channelsWatched = channelList.length;
    var categoriesWatched = categoryMinutes.size;
    var avgMinutesPerActiveDay = visitedDays.size
      ? totalMinutes / visitedDays.size
      : 0;

    var recap = {
      username: String((data.metadata && data.metadata.Username) || ''),
      userId: (data.metadata && data.metadata.UserID) || '',
      exportStart: (data.metadata && data.metadata.StartTime) || '',
      exportEnd: (data.metadata && data.metadata.EndTime) || '',
      dataCategories: (data.metadata && data.metadata.DataCategories) || [],
      window: { start: start, end: end, days: windowDays, mode: options.mode || 'custom' },
      dataRange: { start: '', end: '' },
      isPreview: options.mode === 'preview',
      recapYear: parseKey(end).getUTCFullYear(),
      minutesWatched: totalMinutes,
      hoursWatched: totalMinutes / 60,
      liveMinutes: liveMinutes,
      vodMinutes: vodMinutes,
      chatsSent: chatRows.length,
      daysVisited: visitedDays.size,
      windowDays: windowDays,
      coverage: visitedDays.size / windowDays,
      channelsWatched: channelsWatched,
      categoriesWatched: categoriesWatched,
      avgMinutesPerActiveDay: avgMinutesPerActiveDay,
      emoteMessages: emoteMessages,
      topStreamers: allChannels.slice(0, Math.min(10, channelList.length)),
      allChannels: allChannels,
      broadcaster: broadcasts(data.minuteBroadcast || [], start, end, gameDisplay),
      available: {
        watch: !data.files || !!data.files.minute_watched,
        chat: !data.files || !!data.files.chat_messages
      },
      topCategories: topCategories,
      topEmotes: topEmotes,
      topChatChannel: topChatChannel,
      busiestDay: busiestDay,
      longestStreak: longestRun(visitedDays),
      streakLeader: streakLeader,
      chatActivity: chatActivity(chatRows),
      daily: Array.from(byDay.values()),
      monthly: Array.from(byMonth.values()),
      weekdayChats: weekdayChats,
      platforms: platforms
    };

    recap.dataRange = detectRange(data);


    return recap;
  }

  return {
    prepareChatRows: prepareChatRows,
    parseZip: parseZip,
    computeRecap: computeRecap,
    detectWindow: detectWindow,
    detectRange: detectRange,
    officialWindowFor: officialWindowFor,
    extractEmoteIds: extractEmoteIds,
    emoteUrl: emoteUrl,
    titleCaseGame: titleCaseGame,
    dateKey: dateKey,
    addDays: addDays,
    diffDays: diffDays,
    isDateKey: isDateKey
  };
});
