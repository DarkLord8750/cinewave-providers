const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const vm = require("node:vm");
const cheerio = require("cheerio");

function loadModule(entryPoint) {
  const code = buildSync({
    entryPoints: [entryPoint],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "es2015",
    write: false,
  }).outputFiles[0].text;
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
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
    parseInt,
    encodeURIComponent,
    decodeURIComponent,
  });
  return module.exports;
}

test("eporner calcHash converts 32-char hex into four base36 chunks", () => {
  const { calcHash } = loadModule("provider-nsfw/eporner/stream.ts");
  assert.equal(calcHash("0000000a0000000b0000002300000024"), "abz10");
  assert.equal(calcHash("invalid"), "");
});

test("eporner getPosts and getSearchPosts parse API v2, deduplicate, and handle empty responses", async () => {
  const { getPosts, getSearchPosts } = loadModule("provider-nsfw/eporner/posts.ts");
  const seenUrls = [];
  const ctx = {
    commonHeaders: { "User-Agent": "TestUA/1.0" },
    axios: {
      get: async (url) => {
        seenUrls.push(url);
        if (url.includes("query=empty")) {
          return { status: 200, data: "<html>bad</html>" };
        }
        return {
          status: 200,
          data: {
            videos: [
              {
                id: "abc123",
                title: "Sample Video",
                url: "https://www.eporner.com/video-abc123/sample-video/",
                rate: "4.75",
                default_thumb: { src: "https://static.eporner.com/thumbs/1.jpg" },
              },
              {
                id: "abc123",
                title: "Duplicate Video",
                url: "https://www.eporner.com/video-abc123/sample-video/",
                default_thumb: { src: "https://static.eporner.com/thumbs/1.jpg" },
              },
              {
                id: "def456",
                title: "Second Video",
                url: "https://www.eporner.com/video-def456/second-video/",
                thumbs: [{ src: "//static.eporner.com/thumbs/2.jpg" }],
              },
            ],
          },
        };
      },
    },
  };

  const posts = await getPosts({
    filter: "api:order=top-weekly&query=4k",
    page: 2,
    providerContext: ctx,
  });
  assert.equal(posts.length, 2);
  assert.equal(posts[0].id, "abc123");
  assert.equal(posts[0].rating, 4.75);
  assert.equal(posts[1].image, "https://static.eporner.com/thumbs/2.jpg");
  assert.match(seenUrls[0], /\/api\/v2\/video\/search\//);
  assert.match(seenUrls[0], /order=top-weekly/);
  assert.match(seenUrls[0], /query=4k/);
  assert.match(seenUrls[0], /page=2/);

  const searchPosts = await getSearchPosts({
    searchQuery: "test query",
    page: 1,
    providerContext: ctx,
  });
  assert.equal(searchPosts.length, 2);
  assert.match(seenUrls[1], /query=test\+query/);

  assert.deepEqual(
    Array.from(await getSearchPosts({ searchQuery: "   ", page: 1, providerContext: ctx })),
    [],
  );

  assert.deepEqual(
    Array.from(await getPosts({ filter: "api:query=empty", page: 1, providerContext: ctx })),
    [],
  );
});

test("eporner getMeta uses API v2 id lookup and falls back to HTML meta tags", async () => {
  const { getMeta } = loadModule("provider-nsfw/eporner/meta.ts");
  const ctxApi = {
    cheerio,
    commonHeaders: { "User-Agent": "TestUA/1.0" },
    axios: {
      get: async (url) => {
        assert.match(url, /\/api\/v2\/video\/id\/\?id=abc123/);
        return {
          status: 200,
          data: {
            id: "abc123",
            title: "API Meta Title",
            url: "https://www.eporner.com/video-abc123/api-meta-title/",
            keywords: "hd, amateur, sample",
            rate: "4.50",
            default_thumb: { src: "https://static.eporner.com/thumbs/meta.jpg" },
          },
        };
      },
    },
  };

  const apiMeta = await getMeta({
    link: "https://www.eporner.com/video-abc123/api-meta-title/",
    providerContext: ctxApi,
  });
  assert.equal(apiMeta.title, "API Meta Title");
  assert.equal(apiMeta.type, "movie");
  assert.equal(apiMeta.imdbId, "");
  assert.equal(apiMeta.rating, "4.50");
  assert.deepEqual(Array.from(apiMeta.tags), ["hd", "amateur", "sample"]);
  assert.equal(
    apiMeta.linkList[0].directLinks[0].link,
    "https://www.eporner.com/video-abc123/api-meta-title/",
  );

  const ctxFallback = {
    cheerio,
    commonHeaders: { "User-Agent": "TestUA/1.0" },
    axios: {
      get: async (url) => {
        if (url.includes("/api/v2/")) {
          return { status: 200, data: {} };
        }
        return {
          status: 200,
          data: `<html><head>
            <meta property="og:title" content="Fallback HTML Title">
            <meta property="og:image" content="https://static.eporner.com/thumbs/fb.jpg">
            <meta property="og:description" content="Fallback desc">
            <meta name="keywords" content="tag1, tag2">
          </head></html>`,
        };
      },
    },
  };

  const fbMeta = await getMeta({
    link: "https://www.eporner.com/video-xyz999/fallback/",
    providerContext: ctxFallback,
  });
  assert.equal(fbMeta.title, "Fallback HTML Title");
  assert.equal(fbMeta.image, "https://static.eporner.com/thumbs/fb.jpg");
  assert.equal(fbMeta.synopsis, "Fallback desc");
  assert.deepEqual(Array.from(fbMeta.tags), ["tag1", "tag2"]);
});

test("eporner getStream resolves XHR sources, prefers H.264 over AV1, and honors isDownload", async () => {
  const { getStream, calcHash } = loadModule("provider-nsfw/eporner/stream.ts");
  const rawHash = "0000000a0000000b0000002300000024";
  const expectedHash = calcHash(rawHash);
  const seenUrls = [];

  const ctx = {
    commonHeaders: { "User-Agent": "TestUA/1.0" },
    axios: {
      get: async (url) => {
        seenUrls.push(url);
        if (url.includes("/xhr/video/")) {
          return {
            status: 200,
            data: {
              sources: {
                mp4: {
                  "1080p AV1": {
                    src: "https://cdn.eporner.com/vid/1080av1.mp4",
                    labelShort: "1080p",
                  },
                  "720p h264": {
                    src: "https://cdn.eporner.com/vid/720.mp4",
                    labelShort: "720p",
                  },
                  "1080p h264": {
                    src: "https://cdn.eporner.com/vid/1080.mp4",
                    labelShort: "1080p",
                  },
                  bad: {
                    src: "https://cdn.eporner.com/vid/page.html",
                  },
                },
                hls: {
                  auto: {
                    src: "https://cdn.eporner.com/vid/master.m3u8",
                    labelShort: "auto",
                  },
                },
              },
            },
          };
        }
        return {
          status: 200,
          data: `<script>EP.video.player.vid = 'abc123'; EP.video.player.hash = '${rawHash}'; EP.video.player.videoFID = 9215738;</script>
            <img src="https://static-eu-cdn.eporner.com/thumbs/static4/1/14/149/14926542/1_240.jpg">
            <img src="https://static-eu-cdn.eporner.com/thumbs/static4/9/92/921/9215738/12_360.jpg">`,
        };
      },
    },
  };

  const streaming = await getStream({
    link: "https://www.eporner.com/video-abc123/test/",
    isDownload: false,
    providerContext: ctx,
  });
  assert.match(seenUrls[1], new RegExp(`/xhr/video/abc123\\?hash=${expectedHash}`));
  assert.match(seenUrls[1], /supportedFormats=hls,mp4/);
  assert.equal(streaming.length, 4);
  assert.equal(streaming[0].type, "m3u8");
  assert.equal(streaming[0].subtitles, undefined);
  assert.equal(streaming[0].thumbnails.type, "vtt");
  assert.equal(streaming[0].thumbnails.url, "https://www.eporner.com/vtt/9215738/tiles.vtt");
  assert.equal(
    streaming[0].thumbnails.spriteUrl,
    "https://static-eu-cdn.eporner.com/thumbs/static4/9/92/921/9215738/tiles.jpg",
  );
  assert.equal(streaming[1].link, "https://cdn.eporner.com/vid/1080.mp4");
  assert.equal(streaming[2].link, "https://cdn.eporner.com/vid/720.mp4");
  assert.equal(streaming[3].link, "https://cdn.eporner.com/vid/1080av1.mp4");

  const downloads = await getStream({
    link: "https://www.eporner.com/video-abc123/test/",
    isDownload: true,
    providerContext: ctx,
  });
  assert.equal(downloads[0].type, "mp4");
  assert.equal(downloads[0].link, "https://cdn.eporner.com/vid/1080.mp4");
  assert.equal(downloads[3].type, "m3u8");
});

test("eporner getStream reports Cloudflare challenge without bypassing", async () => {
  const { getStream } = loadModule("provider-nsfw/eporner/stream.ts");
  const ctx = {
    commonHeaders: { "User-Agent": "TestUA/1.0" },
    axios: {
      get: async () => ({
        status: 403,
        headers: { server: "cloudflare" },
        data: "<title>Just a moment...</title>",
      }),
    },
  };

  await assert.rejects(
    () =>
      getStream({
        link: "https://www.eporner.com/video-abc123/test/",
        providerContext: ctx,
      }),
    /Cloudflare challenge/i,
  );
});
