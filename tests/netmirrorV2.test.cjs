const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { buildSync } = require("esbuild");

function makeSandbox(mod) {
  return {
    module: mod,
    exports: mod.exports,
    require,
    console: { log() {}, warn() {}, error() {} },
    URL,
    URLSearchParams,
    Promise,
    Error,
    Object,
    String,
    Boolean,
    Number,
    Array,
    Map,
    Set,
    JSON,
    RegExp,
    Math,
    Date,
    Uint8Array,
    Uint32Array,
    ArrayBuffer,
    TextEncoder,
    TextDecoder,
    setTimeout,
    clearTimeout,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    atob: (s) => Buffer.from(s, "base64").toString("utf8"),
    btoa: (s) => Buffer.from(s, "utf8").toString("base64"),
  };
}

function loadTs(entryPoint) {
  const code = buildSync({
    entryPoints: [entryPoint],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "es2015",
    write: false,
  }).outputFiles[0].text;
  const mod = { exports: {} };
  vm.runInNewContext(code, makeSandbox(mod));
  return mod.exports;
}

function loadDist(file) {
  const code = fs.readFileSync(file, "utf8");
  const mod = { exports: {} };
  vm.runInNewContext(code, makeSandbox(mod));
  return mod.exports;
}

function makeMockNewTvAxios() {
  let tokenCount = 0;
  let playerCalls = 0;
  const urls = [];

  const get = async (url, cfg = {}) => {
    urls.push({ url, ott: cfg.headers?.ott, token: cfg.headers?.usertoken });
    if (url.includes("/otp.php")) {
      tokenCount++;
      return { status: 200, data: { status: "ok", usertoken: `tok_${tokenCount}` } };
    }
    if (url.includes("/main.php")) {
      const ott = cfg.headers?.ott;
      if (ott === "pv") {
        return {
          status: 200,
          data: {
            status: "ok",
            imgcdn_v: "https://imgcdn.kim/poster/v/------------------.jpg",
            imgcdn_h: "https://imgcdn.kim/pv/341/------------------.jpg",
            post: [
              { cate: "Drama Movies", ids: "PV1,PV2" },
              { cate: "Top 10 Movies in Prime", ids: "PV3" },
            ],
          },
        };
      }
      return {
        status: 200,
        data: {
          status: "ok",
          imgcdn_v: "https://imgcdn.kim/poster/v/------------------.jpg",
          imgcdn_h: "https://imgcdn.kim/poster/341/------------------.jpg",
          post: [
            { cate: "Horror Movies", ids: "101,102" },
            { cate: "Top 10 Movies in Netflix Today", ids: "201" },
            { cate: "Anime", ids: "301" },
          ],
        },
      };
    }
    if (url.includes("/post.php")) {
      const id = new URL(url).searchParams.get("id");
      if (id === "800") {
        return {
          status: 200,
          data: {
            status: "ok",
            title: "Series Alpha",
            t: "https://whos.amung.us/widget/ignore.png",
            type: "t",
            year: "2025",
            desc: "A test series",
            ua: "U/A 16+",
            main_poster: "https://imgcdn.kim/poster/h/------------------.jpg",
            season: [{ id: "S1", s: "Season 1 (2 EP)" }],
          },
        };
      }
      return {
        status: 200,
        data: {
          status: "ok",
          title: `Movie ${id}`,
          t: "https://whos.amung.us/widget/ignore.png",
          type: "m",
          year: "2026",
          desc: `Desc ${id}`,
          main_poster: "https://imgcdn.kim/poster/h/------------------.jpg",
        },
      };
    }
    if (url.includes("/episodes.php")) {
      const page = Number(new URL(url).searchParams.get("page") || "1");
      if (page === 1) {
        return {
          status: 200,
          data: {
            episodes: [{ id: "E1", ep: "1", t: "Pilot", ep_desc: "First" }],
            nextPageShow: 1,
            nextPage: 2,
          },
        };
      }
      return {
        status: 200,
        data: {
          episodes: [{ id: "E2", ep: "2", t: "Second" }],
          nextPageShow: 0,
          nextPage: 0,
        },
      };
    }
    if (url.includes("/search.php")) {
      const ott = cfg.headers?.ott;
      return {
        status: 200,
        data: {
          searchResult: [{ id: `${ott}_s1`, t: `${ott.toUpperCase()} Hit` }],
        },
      };
    }
    if (url.includes("/player.php")) {
      playerCalls++;
      if (playerCalls === 1) {
        return { status: 200, data: { status: "otp" } };
      }
      return {
        status: 200,
        data: {
          status: "ok",
          video_link: "https://tv.imgcdn.kim/stream/master.m3u8?in=validtoken123",
          referer: "https://net90.cc",
        },
      };
    }
    if (url.includes("master.m3u8")) {
      return {
        status: 200,
        data: "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=1000000,RESOLUTION=1280x720\nhttps://s22.example/720p/720p.m3u8?in=ip::tok\n",
      };
    }
    if (url.includes("720p.m3u8")) {
      return {
        status: 200,
        data: "#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:5.0,\nseg0.jpg\n",
      };
    }
    return { status: 404, data: "" };
  };

  return { urls, get, request: async (cfg) => get(cfg.url, cfg) };
}

test("eclipsiaBridge normalizes streams, strips zero-width sort tags, rejects HTML, and maps subtitles", () => {
  const { normalizeEclipsiaStreams } = loadTs("providers/eclipsiaBridge.ts");
  const streams = normalizeEclipsiaStreams(
    [
      {
        name: "\u200B\uFEFFNetMirror \u2022 Netflix \u2022 1080p",
        url: "https://cdn.example/master.m3u8",
        quality: "1080p",
        headers: { Referer: "https://net52.cc/" },
        subtitles: [{ label: "English", lang: "en", file: "https://cdn.example/en.vtt" }],
      },
      { name: "Bad HTML", url: "https://cdn.example/page.html" },
      { name: "Duplicate", url: "https://cdn.example/master.m3u8" },
      { name: "MP4 4K", url: "https://cdn.example/movie.mp4", quality: "4K" },
    ],
    "NetmirrorV2",
  );

  assert.equal(streams.length, 2);
  assert.equal(streams[0].server, "NetMirror \u2022 Netflix \u2022 1080p");
  assert.equal(streams[0].type, "m3u8");
  assert.equal(streams[0].quality, "1080");
  assert.equal(streams[0].subtitles[0].type, "text/vtt");
  assert.equal(streams[1].type, "mp4");
  assert.equal(streams[1].quality, "2160");
});

test("netmirrorV2 built bundles export all handlers and multi-OTT catalog", () => {
  const cat = loadDist("dist/netmirrorV2/catalog.js");
  const posts = loadDist("dist/netmirrorV2/posts.js");
  const meta = loadDist("dist/netmirrorV2/meta.js");
  const episodes = loadDist("dist/netmirrorV2/episodes.js");
  const stream = loadDist("dist/netmirrorV2/stream.js");
  assert.ok(Array.isArray(cat.catalog) && cat.catalog.length >= 16);
  assert.ok(Array.isArray(cat.genres) && cat.genres.length >= 16);
  assert.equal(typeof posts.getPosts, "function");
  assert.equal(typeof posts.getSearchPosts, "function");
  assert.equal(typeof meta.getMeta, "function");
  assert.equal(typeof episodes.getEpisodes, "function");
  assert.equal(typeof stream.getStream, "function");
});

test("netmirrorV2 getPosts paginates trays, orders Top 10 first, uses PV landscape posters, and avoids tracking t URLs", async () => {
  const postsMod = loadDist("dist/netmirrorV2/posts.js");
  const axios = makeMockNewTvAxios();
  const ctx = { axios };

  const page1 = await postsMod.getPosts({ filter: "nmv2:nf:all", page: 1, providerContext: ctx });
  assert.equal(page1.length, 3);
  assert.equal(page1[0].title, "Movie 201");
  assert.equal(page1[0].link, "nmv2|nf|201");
  assert.equal(page1[0].image, "https://imgcdn.kim/poster/v/201.jpg");

  const page2 = await postsMod.getPosts({ filter: "nmv2:nf:all", page: 2, providerContext: ctx });
  assert.equal(page2.length, 1);
  assert.equal(page2[0].title, "Movie 301");

  const pvPosts = await postsMod.getPosts({ filter: "nmv2:pv:all", page: 1, providerContext: ctx });
  assert.equal(pvPosts[0].image, "https://imgcdn.kim/pv/341/PV3.jpg");
  assert.equal(pvPosts[0].aspectRatio, 16 / 9);

  const genrePosts = await postsMod.getPosts({ filter: "nmv2:search:action", page: 1, providerContext: ctx });
  assert.equal(genrePosts.length, 3);
  assert.deepEqual(
    Array.from(genrePosts.map((p) => p.title)),
    ["NF Hit", "PV Hit", "HS Hit"],
  );
});

test("netmirrorV2 getMeta, getEpisodes, and getStream handle native nmv2 links with token refresh", async () => {
  const metaMod = loadDist("dist/netmirrorV2/meta.js");
  const episodesMod = loadDist("dist/netmirrorV2/episodes.js");
  const streamMod = loadDist("dist/netmirrorV2/stream.js");
  const axios = makeMockNewTvAxios();
  const ctx = { axios };

  const info = await metaMod.getMeta({ link: "nmv2|nf|800", providerContext: ctx });
  assert.equal(info.title, "Series Alpha");
  assert.equal(info.type, "series");
  assert.equal(info.poster, "https://imgcdn.kim/poster/v/800.jpg");
  assert.equal(info.image, "https://imgcdn.kim/poster/h/800.jpg");
  assert.deepEqual(Array.from(info.tags), ["2025"]);
  assert.equal(info.linkList[0].episodesLink, "nmv2|nf|S1|season|1|Series%20Alpha");

  const eps = await episodesMod.getEpisodes({ url: info.linkList[0].episodesLink, providerContext: ctx });
  assert.equal(eps.length, 2);
  assert.equal(eps[0].title, "Episode 1: Pilot");
  assert.equal(eps[0].image, "https://imgcdn.kim/epimg/150/E1.jpg");
  assert.equal(eps[1].link, "nmv2|nf|E2|ep|1|2");

  const streams = await streamMod.getStream({ link: eps[1].link, type: "series", providerContext: ctx });
  assert.ok(streams.length >= 1);
  assert.ok(streams[0].server.startsWith("NetMirror • Netflix"));
  assert.equal(streams[0].type, "m3u8");
  assert.equal(streams[0].headers.Referer, "https://net90.cc/");
  assert.equal(streams[0].headers.Origin, "https://net90.cc");
});

test("netmirrorV2 getStream expands muxed-audio masters to direct variants + VTT subs, keeps multi-audio master intact", async () => {
  const streamMod = loadDist("dist/netmirrorV2/stream.js");
  const makeCtx = (masterBody) => ({
    axios: {
      get: async (url) => {
        if (url.includes("/otp.php")) return { status: 200, data: { status: "ok", usertoken: "t1" } };
        if (url.includes("/player.php")) {
          return {
            status: 200,
            data: { status: "ok", video_link: "https://tv.imgcdn.kim/hls/10.m3u8?in=tok123", referer: "https://net90.cc" },
          };
        }
        if (url.includes("/hls/10.m3u8")) return { status: 200, data: masterBody };
        return { status: 404, data: "" };
      },
      request: async () => ({ status: 404, data: "" }),
    },
  });

  const muxed = await streamMod.getStream({
    link: "nmv2|nf|10",
    type: "movie",
    providerContext: makeCtx(
      [
        "#EXTM3U",
        "#EXT-X-VERSION:3",
        '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="Hindi [CC]",LANGUAGE="hi.[CC]",URI="https://subscdn.top/subs/10/hi.[CC].m3u8"',
        "#EXT-X-STREAM-INF:BANDWIDTH=1000000,RESOLUTION=1920x1080",
        "https://freecdn210.top/files/10/1080p/1080p.m3u8?in=1.2.3.4::abc",
        "#EXT-X-STREAM-INF:BANDWIDTH=600000,RESOLUTION=1280x720",
        "https://freecdn210.top/files/10/720p/720p.m3u8?in=1.2.3.4::abc",
      ].join("\n"),
    ),
  });
  assert.equal(muxed.length, 3);
  assert.equal(muxed[0].quality, "1080");
  assert.ok(muxed[0].link.startsWith("https://freecdn210.top/"));
  assert.equal(muxed[0].subtitles[0].uri, "https://subscdn.top/subs/10/hi.%5BCC%5D.vtt");
  assert.equal(muxed[0].subtitles[0].language, "hi");
  assert.equal(muxed[2].quality, "auto");

  const multiAudio = await streamMod.getStream({
    link: "nmv2|nf|11",
    type: "movie",
    providerContext: makeCtx(
      [
        "#EXTM3U",
        "#EXT-X-VERSION:3",
        '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aac",LANGUAGE="hin",NAME="1. Hindi",URI="https://s88.example/a/0/0.m3u8"',
        "#EXT-X-STREAM-INF:BANDWIDTH=1000000,AUDIO=\"aac\",RESOLUTION=1920x1080",
        "https://s88.example/files/11/1080p/1080p.m3u8?in=1.2.3.4::abc",
      ].join("\n"),
    ),
  });
  assert.equal(multiAudio.length, 1);
  assert.equal(multiAudio[0].quality, "auto");
  assert.ok(multiAudio[0].link.startsWith("https://tv.imgcdn.kim/"));
});

test("netmirrorV2 getStream rejects confirmed bad masters (220884, empty) but keeps stream on probe error", async () => {
  const streamMod = loadDist("dist/netmirrorV2/stream.js");
  const makeCtx = (masterHandler) => ({
    axios: {
      get: async (url) => {
        if (url.includes("/otp.php")) return { status: 200, data: { status: "ok", usertoken: "t1" } };
        if (url.includes("/player.php")) {
          return {
            status: 200,
            data: { status: "ok", video_link: "https://tv.imgcdn.kim/hls/1.m3u8?in=tok123", referer: "https://net90.cc" },
          };
        }
        if (url.includes("/hls/1.m3u8")) return masterHandler();
        return { status: 404, data: "" };
      },
      request: async () => ({ status: 404, data: "" }),
    },
  });

  const empty = await streamMod.getStream({
    link: "nmv2|hs|1",
    type: "movie",
    providerContext: makeCtx(() => ({ status: 200, data: "#EXTM3U\n#EXT-X-VERSION:3\n" })),
  });
  assert.equal(empty.length, 0);

  const teaser = await streamMod.getStream({
    link: "nmv2|nf|2",
    type: "movie",
    providerContext: makeCtx(() => ({
      status: 200,
      data: "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\nhttps://cdn/files/220884/1080p.m3u8?in=unknown::ni::t\n",
    })),
  });
  assert.equal(teaser.length, 0);

  const probeErr = await streamMod.getStream({
    link: "nmv2|nf|3",
    type: "movie",
    providerContext: makeCtx(() => {
      throw new Error("timeout");
    }),
  });
  assert.equal(probeErr.length, 1);
  assert.equal(probeErr[0].headers.Referer, "https://net90.cc/");
  assert.equal(probeErr[0].headers.Origin, "https://net90.cc");
});

test("netmirrorV2 getStream refreshes token when player.php returns in=unknown", async () => {
  const streamMod = loadDist("dist/netmirrorV2/stream.js");
  let calls = 0;
  const ctx = {
    axios: {
      get: async (url) => {
        if (url.includes("/otp.php")) return { status: 200, data: { status: "ok", usertoken: `tok_${++calls}` } };
        if (url.includes("/player.php")) {
          const isFirst = calls <= 1;
          return {
            status: 200,
            data: {
              status: "ok",
              video_link: isFirst
                ? "https://tv.imgcdn.kim/hls/9.m3u8?in=unknown::ni::t"
                : "https://tv.imgcdn.kim/hls/9.m3u8?in=valid123",
              referer: "https://net90.cc",
            },
          };
        }
        if (url.includes("/hls/9.m3u8")) {
          return {
            status: 200,
            data: "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\nhttps://s22.example/720p.m3u8?in=ok\n",
          };
        }
        return { status: 200, data: "#EXTM3U\n#EXTINF:5,\nseg.jpg\n" };
      },
      request: async () => ({ status: 404, data: "" }),
    },
  };
  const streams = await streamMod.getStream({
    link: "nmv2|nf|9",
    type: "movie",
    providerContext: ctx,
  });
  assert.equal(streams.length, 2);
  assert.ok(calls >= 2);
  assert.ok(streams.some((s) => s.link.includes("in=valid123")));
});

test("netmirrorV2 strips BOM/CRLF in master playlists and discovers rotated API base via checknewtv.php", async () => {
  const streamMod = loadDist("dist/netmirrorV2/stream.js");
  const ctx = {
    axios: {
      get: async (url) => {
        if (url.startsWith("https://tv.imgcdn.kim/")) {
          throw new Error("ENOTFOUND tv.imgcdn.kim");
        }
        if (url.includes("/checknewtv.php")) {
          return {
            status: 200,
            data: { token_hash: Buffer.from("https://mirror-new.example").toString("base64") },
          };
        }
        if (url.startsWith("https://mirror-new.example/newtv/otp.php")) {
          return { status: 200, data: { status: "ok", usertoken: "newtok" } };
        }
        if (url.startsWith("https://mirror-new.example/newtv/player.php")) {
          return {
            status: 200,
            data: {
              status: "ok",
              video_link: "https://mirror-new.example/newtv/hls/nf/77.m3u8?in=valid77",
              referer: "https://net90.cc",
            },
          };
        }
        if (url.includes("/hls/nf/77.m3u8")) {
          return {
            status: 200,
            data: "\uFEFF#EXTM3U\r\n#EXT-X-VERSION:3\r\n#EXT-X-STREAM-INF:BANDWIDTH=1000000,RESOLUTION=1920x1080\r\nhttps://cdn.example/files/77/1080p.m3u8?in=ok\r\n",
          };
        }
        return { status: 404, data: "" };
      },
      request: async () => ({ status: 404, data: "" }),
    },
  };

  const streams = await streamMod.getStream({
    link: "nmv2|nf|77",
    type: "movie",
    providerContext: ctx,
  });
  assert.equal(streams.length, 2);
  assert.equal(streams[0].quality, "1080");
  assert.equal(streams[0].link, "https://cdn.example/files/77/1080p.m3u8?in=ok");
});

test("netmirrorV2 getStream falls back to Soryn NewTV lookup for legacy TMDB payloads", async () => {
  const streamMod = loadDist("dist/netmirrorV2/stream.js");
  const requested = [];
  const ctx = {
    axios: {
      request: async (cfg) => {
        requested.push(cfg.url);
        if (cfg.url.includes("api.themoviedb.org")) {
          return {
            status: 200,
            headers: {},
            data: JSON.stringify({ title: "Fight Club", release_date: "1999-10-15" }),
          };
        }
        if (cfg.url.includes("otp.php")) {
          return {
            status: 200,
            headers: {},
            data: JSON.stringify({ status: "ok", usertoken: "tok123" }),
          };
        }
        if (cfg.url.includes("search.php")) {
          return { status: 200, headers: {}, data: JSON.stringify({ searchResult: [] }) };
        }
        return { status: 404, headers: {}, data: "" };
      },
      get: async () => ({ status: 200, headers: {}, data: "" }),
    },
  };
  const streams = await streamMod.getStream({
    link: JSON.stringify({ tmdbId: "550", imdbId: "tt0137523", type: "movie", title: "Fight Club" }),
    type: "movie",
    providerContext: ctx,
  });
  assert.ok(Array.isArray(streams));
  assert.ok(requested.some((u) => u.includes("otp.php")));
});
