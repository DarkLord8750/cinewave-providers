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

test("netmirrorV2 built bundles export all handlers", () => {
  const cat = loadDist("dist/netmirrorV2/catalog.js");
  const posts = loadDist("dist/netmirrorV2/posts.js");
  const meta = loadDist("dist/netmirrorV2/meta.js");
  const stream = loadDist("dist/netmirrorV2/stream.js");
  assert.ok(Array.isArray(cat.catalog) && cat.catalog.length > 0);
  assert.equal(typeof posts.getPosts, "function");
  assert.equal(typeof posts.getSearchPosts, "function");
  assert.equal(typeof meta.getMeta, "function");
  assert.equal(typeof stream.getStream, "function");
});

test("netmirrorV2 getStream calls NewTV otp.php through providerContext.axios", async () => {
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
