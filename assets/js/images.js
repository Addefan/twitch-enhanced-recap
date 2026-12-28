/*
 * Twitch public-artwork fetcher (avatars + category box art).
 *
 * Uses Twitch's public web GraphQL endpoint with the same public Client-ID
 * that the Twitch website itself uses. Disable image loading before import
 * to avoid sending channel logins and category names to Twitch.
 *
 * Every request is best-effort: if the network is unavailable or the endpoint
 * changes, the recap falls back to generated gradient avatars and text tiles.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RecapImages = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GQL_URL = 'https://gql.twitch.tv/gql';
  var CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
  var CACHE_KEY = 'twitch-recap:art:v2';
  var CACHE_TTL = 14 * 24 * 60 * 60 * 1000;
  // Twitch GQL allows at most 15 root field aliases per request.
  var BATCH_SIZE = 12;

  function norm(s) {
    return String(s == null ? '' : s).trim().toLowerCase();
  }

  function isTwitchCdn(url) {
    return typeof url === 'string' && /^https:\/\/static-cdn\.jtvnw\.net\//.test(url);
  }

  function readCache() {
    try {
      if (typeof localStorage === 'undefined') return {};
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function writeCache(cache) {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch (e) {
      /* private mode / quota — ignore */
    }
  }

  function cachedEntry(cache, section, key) {
    var entry = cache[section] && cache[section][key];
    if (!entry) return null;
    if (Date.now() - (entry.ts || 0) > CACHE_TTL) return null;
    return entry;
  }

  function putCache(cache, section, key, value) {
    if (!cache[section]) cache[section] = {};
    cache[section][key] = {
      displayName: value.displayName || '',
      avatar: value.avatar || '',
      boxArt: value.boxArt || '',
      slug: value.slug || '',
      ts: Date.now()
    };
  }

  function buildQuery(items) {
    var lines = ['query RecapArtwork {'];
    items.forEach(function (item) {
      var alias = item.alias;
      if (item.type === 'user') {
        lines.push(
          '  ' + alias + ': user(login: ' + JSON.stringify(item.login) + ') {' +
          ' login displayName profileImageURL(width: 300) }'
        );
      } else {
        lines.push(
          '  ' + alias + ': game(name: ' + JSON.stringify(item.name) + ') {' +
          ' name displayName slug boxArtURL(width: 285, height: 380) }'
        );
      }
    });
    lines.push('}');
    return lines.join('\n');
  }

  function chunk(array, size) {
    var out = [];
    for (var i = 0; i < array.length; i += size) out.push(array.slice(i, i + size));
    return out;
  }

  function requestBatch(items, fetchImpl, timeout) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = null;
    var options = {
      method: 'POST',
      headers: {
        'Client-ID': CLIENT_ID,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ query: buildQuery(items) })
    };
    if (controller) {
      options.signal = controller.signal;
      timer = setTimeout(function () { controller.abort(); }, timeout || 9000);
    }

    return fetchImpl(GQL_URL, options)
      .then(function (response) {
        if (!response.ok) throw new Error('Twitch artwork request failed (' + response.status + ')');
        return response.json();
      })
      .then(function (json) {
        if (!json || !json.data) throw new Error('Twitch artwork response was empty');
        var result = { channels: {}, games: {} };
        items.forEach(function (item) {
          var node = json.data[item.alias];
          if (!node) return;
          if (item.type === 'user') {
            result.channels[item.key] = {
              login: norm(node.login) || item.key,
              displayName: node.displayName || item.key,
              avatar: isTwitchCdn(node.profileImageURL) ? node.profileImageURL : ''
            };
          } else {
            result.games[item.key] = {
              displayName: node.displayName || node.name || item.name,
              slug: node.slug || '',
              boxArt: isTwitchCdn(node.boxArtURL) ? node.boxArtURL : ''
            };
          }
        });
        return result;
      })
      .finally(function () {
        if (timer) clearTimeout(timer);
      });
  }

  function requestBatchWithRetry(items, fetchImpl, timeout, attempts) {
    return requestBatch(items, fetchImpl, timeout).catch(function (error) {
      if (attempts <= 1) throw error;
      return new Promise(function (resolve) {
        setTimeout(resolve, 600);
      }).then(function () {
        return requestBatchWithRetry(items, fetchImpl, timeout, attempts - 1);
      });
    });
  }

  /**
   * Fetch avatars and category art.
   *
   * @param {{
   *   channels?: Array<{key:string, login:string}>,
   *   games?: Array<{key:string, name:string}>,
   *   user?: string,
   *   cache?: boolean,
   *   timeout?: number,
   *   fetchImpl?: Function
   * }} options
   * @returns {Promise<{user:object, channels:object, games:object}>}
   */
  function fetchAll(options) {
    options = options || {};
    var fetchImpl = options.fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    var cacheEnabled = options.cache !== false;
    var cache = cacheEnabled ? readCache() : {};
    var out = { user: {}, channels: {}, games: {} };

    if (!fetchImpl) return Promise.resolve(out);

    var pending = [];
    var seen = {};

    function addUser(login, key) {
      var normalized = norm(login);
      if (!normalized) return;
      var cacheKey = 'u:' + normalized;
      if (seen[cacheKey]) return;
      seen[cacheKey] = true;
      var hit = cacheEnabled ? cachedEntry(cache, 'channels', normalized) : null;
      if (hit) {
        out.channels[normalized] = {
          login: normalized,
          displayName: hit.displayName || normalized,
          avatar: hit.avatar || ''
        };
        if (key === 'user') out.user = out.channels[normalized];
        return;
      }
      pending.push({ type: 'user', key: normalized, login: normalized, alias: 'u' + pending.length });
    }

    if (options.user) addUser(options.user, 'user');
    (options.channels || []).forEach(function (channel) {
      addUser(channel.login || channel.key, 'channel');
    });

    var games = [];
    (options.games || []).forEach(function (game) {
      var key = norm(game.key || game.name);
      if (!key) return;
      var cacheKey = 'g:' + key;
      if (seen[cacheKey]) return;
      seen[cacheKey] = true;
      var hit = cacheEnabled ? cachedEntry(cache, 'games', key) : null;
      if (hit) {
        out.games[key] = {
          displayName: hit.displayName || game.name || key,
          slug: hit.slug || '',
          boxArt: hit.boxArt || ''
        };
        return;
      }
      games.push({ type: 'game', key: key, name: game.name || game.key, alias: 'g' + games.length });
    });

    pending = pending.concat(games);
    if (!pending.length) return Promise.resolve(out);

    var batches = chunk(pending, BATCH_SIZE);
    return batches.reduce(function (promise, batch) {
      return promise.then(function () {
        return requestBatchWithRetry(batch, fetchImpl, options.timeout, options.retries || 2)
          .then(function (result) {
            Object.keys(result.channels).forEach(function (key) {
              out.channels[key] = result.channels[key];
              if (key === norm(options.user)) out.user = result.channels[key];
              if (cacheEnabled) putCache(cache, 'channels', key, result.channels[key]);
            });
            Object.keys(result.games).forEach(function (key) {
              out.games[key] = result.games[key];
              if (cacheEnabled) putCache(cache, 'games', key, result.games[key]);
            });
          })
          .catch(function (error) {
            if (typeof console !== 'undefined' && console.warn) {
              console.warn('[recap] Could not load Twitch artwork:', error.message);
            }
          });
      });
    }, Promise.resolve()).then(function () {
      if (cacheEnabled) writeCache(cache);
      return out;
    });
  }

  return {
    fetchAll: fetchAll,
    buildQuery: buildQuery,
    CLIENT_ID: CLIENT_ID,
    GQL_URL: GQL_URL
  };
});
