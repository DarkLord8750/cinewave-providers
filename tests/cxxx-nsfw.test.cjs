const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { buildSync } = require("esbuild");

const EXISTING_NSFW = new Set(["missav", "xhamster", "pornhub", "eporner"]);

function getNewNsfwIds() {
  const nsfw = JSON.parse(fs.readFileSync("manifest-nsfw.json", "utf8"));
  return nsfw.filter((x) => x.value && !EXISTING_NSFW.has(x.value)).map((x) => x.value);
}

function makeSandbox(mod) {
  return {
    module: mod,
    exports: mod.exports,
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

test("manifest-nsfw.json has 87 new unique adult providers with no collisions against manifest.json", () => {
  const main = JSON.parse(fs.readFileSync("manifest.json", "utf8")).filter((x) => x.value);
  const nsfw = JSON.parse(fs.readFileSync("manifest-nsfw.json", "utf8")).filter((x) => x.value);
  const seen = new Set();
  for (const entry of [...main, ...nsfw]) {
    assert.ok(!seen.has(entry.value), `Duplicate manifest value: ${entry.value}`);
    seen.add(entry.value);
  }
  const added = nsfw.filter((x) => !EXISTING_NSFW.has(x.value));
  assert.equal(added.length, 87);
  for (const e of added) {
    assert.equal(e.adult, true, `${e.value} missing adult: true`);
    assert.equal(e.moduleVersionHeader, true, `${e.value} missing moduleVersionHeader: true`);
    assert.equal(e.version, "1.0", `${e.value} version`);
  }
});

test("all 87 built CXXX NSFW providers load in strict sandbox without Node globals and export contract", () => {
  const ids = getNewNsfwIds();
  assert.equal(ids.length, 87);
  for (const id of ids) {
    const cat = loadDist(`dist/${id}/catalog.js`);
    const posts = loadDist(`dist/${id}/posts.js`);
    const meta = loadDist(`dist/${id}/meta.js`);
    const stream = loadDist(`dist/${id}/stream.js`);

    assert.ok(Array.isArray(cat.catalog) && cat.catalog.length >= 1, `${id}: empty catalog`);
    for (const row of cat.catalog) {
      assert.ok(typeof row.title === "string" && row.title.length > 0, `${id}: catalog row title`);
      assert.ok(typeof row.filter === "string", `${id}: catalog row filter`);
    }
    assert.equal(typeof posts.getPosts, "function", `${id}: getPosts`);
    assert.equal(typeof posts.getSearchPosts, "function", `${id}: getSearchPosts`);
    assert.equal(typeof meta.getMeta, "function", `${id}: getMeta`);
    assert.equal(typeof stream.getStream, "function", `${id}: getStream`);
  }
});

test("cxxxCommon helpers resolve URLs, detect Cloudflare, unpack p,a,c,k,e,d, and dedupe streams", () => {
  const common = loadTs("provider-nsfw/cxxxCommon.ts");
  assert.equal(common.absUrl("//cdn.example/a.jpg", "https://site.test/x"), "https://cdn.example/a.jpg");
  assert.equal(common.absUrl("/v/1", "https://site.test/a/b"), "https://site.test/v/1");
  assert.equal(common.absUrl("javascript:alert(1)", "https://site.test/"), "");
  assert.equal(common.isCloudflareBlock(403, "<title>Just a moment...</title>"), true);
  assert.equal(common.isCloudflareBlock(200, "<html>ok</html>"), false);

  const packed =
    "eval(function(p,a,c,k,e,d){return p}('0=\"1://2/3.4\"',5,5,'var|https|cdn.example|vid|m3u8'.split('|'),0,{}))";
  const unpacked = common.unpackAllPackedJs(packed);
  assert.ok(unpacked.includes("https://cdn.example/vid.m3u8"), `got: ${unpacked}`);

  const streams = common.extractDirectMediaFromText(packed, "https://site.test/watch", "Srv");
  assert.equal(streams.length, 1);
  assert.equal(streams[0].link, "https://cdn.example/vid.m3u8");
  assert.equal(streams[0].type, "m3u8");
});

test("cxxxEmbeds extracts direct, Mixdrop, and Streamtape streams with injected axios", async () => {
  const embeds = loadTs("provider-nsfw/extractors/cxxxEmbeds.ts");
  const ctx = {
    cheerio: require("cheerio"),
    axios: {
      get: async (url) => {
        if (url.includes("mixdrop")) {
          return {
            status: 200,
            headers: {},
            data: '<script>MDCore.wurl = "//s1.mxcontent.net/v/abc.mp4?s=1";</script>',
          };
        }
        if (url.includes("streamtape")) {
          return {
            status: 200,
            headers: {},
            data: `<script>document.getElementById('robotlink').innerHTML = '//streamtape.com/get_video?id=1' + ('xxx&token=abc').substring(3);</script>`,
          };
        }
        return { status: 404, headers: {}, data: "" };
      },
    },
  };

  const direct = await embeds.resolveCxxxEmbed("https://cdn.example/a.m3u8", ctx, "https://site.test/");
  assert.equal(direct.length, 1);
  assert.equal(direct[0].type, "m3u8");

  const mx = await embeds.resolveCxxxEmbed("https://mixdrop.ag/f/abc", ctx);
  assert.equal(mx.length, 1);
  assert.equal(mx[0].link, "https://s1.mxcontent.net/v/abc.mp4?s=1");

  const st = await embeds.resolveCxxxEmbed("https://streamtape.com/v/abc", ctx);
  assert.equal(st.length, 1);
  assert.ok(st[0].link.startsWith("https://streamtape.com/get_video?id=1&token=abc"));
});

test("epornerV2 converts 32-char hex hash to base36 and resolves /xhr/video/ MP4 streams", async () => {
  const streamMod = loadDist("dist/epornerV2/stream.js");
  let xhrUrl = "";
  const ctx = {
    cheerio: require("cheerio"),
    axios: {
      get: async (url) => {
        if (url.includes("/video-TESTID/")) {
          return {
            status: 200,
            headers: {},
            data: `<script>EP.video.player.vid = 'TESTID'; EP.video.player.hash = '0000000a0000000b0000000c0000000d';</script>`,
          };
        }
        if (url.includes("/xhr/video/")) {
          xhrUrl = url;
          return {
            status: 200,
            headers: {},
            data: JSON.stringify({
              sources: {
                mp4: {
                  "720p": { src: "https://cdn.eporner.com/720.mp4", labelShort: "720p" },
                  "1080p": { src: "https://cdn.eporner.com/1080.mp4", labelShort: "1080p" },
                },
              },
            }),
          };
        }
        return { status: 404, headers: {}, data: "" };
      },
    },
  };
  const streams = await streamMod.getStream({
    link: "https://www.eporner.com/video-TESTID/sample/",
    providerContext: ctx,
  });
  assert.ok(xhrUrl.includes("hash=abcd"), `got: ${xhrUrl}`);
  assert.equal(streams.length, 2);
  assert.equal(streams[0].quality, "1080");
});

test("missavV2 unpacks surrit UUID and picks working #EXTM3U host", async () => {
  const streamMod = loadDist("dist/missavV2/stream.js");
  const uuid = "11111111-2222-3333-4444-555555555555";
  const packed = `eval(function(p,a,c,k,e,d){return p}('0=\\'1://2.3/${uuid}/4.5\\';',6,6,'source|https|b|surrit.com|playlist|m3u8'.split('|'),0,{}))`;
  const ctx = {
    cheerio: require("cheerio"),
    axios: {
      get: async (url) => {
        if (url.includes("missav.ws")) {
          return { status: 200, headers: {}, data: `<script>${packed}</script>` };
        }
        if (url.includes("b.surrit.com")) return { status: 403, headers: {}, data: "" };
        if (url.includes("c.surrit.com")) return { status: 200, headers: {}, data: "#EXTM3U\n#EXT-X-VERSION:3\n" };
        return { status: 404, headers: {}, data: "" };
      },
    },
  };
  const streams = await streamMod.getStream({
    link: "https://missav.ws/en/abc-123",
    providerContext: ctx,
  });
  assert.equal(streams.length, 1);
  assert.equal(streams[0].link, `https://c.surrit.com/${uuid}/playlist.m3u8`);
});
