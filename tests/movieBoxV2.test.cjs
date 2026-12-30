const { test } = require("node:test");
const assert = require("node:assert/strict");
const nodeCrypto = require("node:crypto");
const fs = require("node:fs");
const vm = require("node:vm");
const { buildSync } = require("esbuild");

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

test("movieBoxV2 pure-JS MD5 and HMAC-MD5 match Node crypto", () => {
  const c = loadTs("providers/movieBoxV2/crypto.ts");
  assert.equal(
    c.md5Hex("moviebox-v2"),
    nodeCrypto.createHash("md5").update("moviebox-v2").digest("hex"),
  );
  const key = Buffer.from(
    Buffer.from("NzZpUmwwN3MweFNOOWpxbUVXQXQ3OUVCSlp1bElRSXNWNjRGWnIyTw==", "base64").toString("utf8"),
    "base64",
  );
  const url =
    "https://apig.inmoviebox.com/wefeed-mobile-bff/tab/ranking-list?tabId=0&categoryType=4516404531735022304&page=1&perPage=1";
  const sig = c.generateXTrSignature({
    method: "GET",
    accept: "application/json",
    contentType: "application/json",
    url,
    timestamp: 1700000000000,
  });
  const canonical =
    "GET\napplication/json\napplication/json\n\n1700000000000\n\n/wefeed-mobile-bff/tab/ranking-list?categoryType=4516404531735022304&page=1&perPage=1&tabId=0";
  const expected = `1700000000000|2|${nodeCrypto.createHmac("md5", key).update(canonical).digest("base64")}`;
  assert.equal(sig, expected);
});

test("movieBoxV2 built bundles load in strict sandbox and export contract", () => {
  const cat = loadDist("dist/movieBoxV2/catalog.js");
  const posts = loadDist("dist/movieBoxV2/posts.js");
  const meta = loadDist("dist/movieBoxV2/meta.js");
  const stream = loadDist("dist/movieBoxV2/stream.js");
  assert.ok(Array.isArray(cat.catalog) && cat.catalog.length >= 25);
  assert.ok(Array.isArray(cat.genres) && cat.genres.length >= 5);
  assert.equal(typeof posts.getPosts, "function");
  assert.equal(typeof posts.getSearchPosts, "function");
  assert.equal(typeof meta.getMeta, "function");
  assert.equal(typeof stream.getStream, "function");
});

test("movieBoxV2 getPosts, getSearchPosts, getMeta, and getStream handle ranking/list/multi-dub", async () => {
  const postsMod = loadDist("dist/movieBoxV2/posts.js");
  const metaMod = loadDist("dist/movieBoxV2/meta.js");
  const streamMod = loadDist("dist/movieBoxV2/stream.js");

  const axios = {
    get: async (url) => {
      if (url.includes("apig.inmoviebox.com")) {
        return { status: 200, headers: { "x-user": JSON.stringify({ token: "guest_tok" }) }, data: {} };
      }
      if (url.includes("/tab/ranking-list")) {
        return {
          status: 200,
          headers: {},
          data: {
            data: {
              subjects: [
                {
                  subjectId: "100",
                  subjectType: 1,
                  title: "Rank Hit",
                  cover: { url: "https://pbcdn.aoneroom.com/100.jpg" },
                  releaseDate: "2026-01-01",
                  imdbRatingValue: "8.2",
                },
              ],
            },
          },
        };
      }
      if (url.includes("/subject-api/get?subjectId=200")) {
        return {
          status: 200,
          headers: {},
          data: {
            data: {
              subjectId: "200",
              subjectType: 2,
              title: "Series X",
              description: "Plot X",
              cover: { url: "https://pbcdn.aoneroom.com/200.jpg" },
              genre: "Drama, Crime",
              staffList: [{ name: "Actor A" }],
              dubs: [
                { subjectId: "200", lanName: "Original Audio" },
                { subjectId: "201", lanName: "Hindi dub" },
              ],
            },
          },
        };
      }
      if (url.includes("/subject-api/season-info")) {
        return {
          status: 200,
          headers: {},
          data: { data: { seasons: [{ se: 1, maxEp: 3 }] } },
        };
      }
      if (url.includes("/subject-api/play-info")) {
        const isHindi = url.includes("subjectId=201");
        return {
          status: 200,
          headers: {},
          data: {
            data: {
              streams: [
                {
                  url: isHindi ? "https://cdn.example/hi_1080.mp4" : "https://cdn.example/en_720.mp4",
                  resolutions: isHindi ? "1080" : "720",
                  format: "MP4",
                  signCookie: "CloudFront-Policy=abc;",
                },
              ],
            },
          },
        };
      }
      return { status: 404, headers: {}, data: {} };
    },
    post: async (url) => {
      if (url.includes("/subject-api/list")) {
        return {
          status: 200,
          headers: {},
          data: {
            data: {
              items: [
                { subjectId: "101", subjectType: 1, title: "List Hit", cover: { url: "https://pbcdn.aoneroom.com/101.jpg" } },
              ],
            },
          },
        };
      }
      if (url.includes("/subject-api/search/v2")) {
        return {
          status: 200,
          headers: {},
          data: {
            data: {
              results: [
                {
                  subjects: [
                    { subjectId: "200", subjectType: 2, title: "Series X", cover: { url: "https://pbcdn.aoneroom.com/200.jpg" } },
                  ],
                },
              ],
            },
          },
        };
      }
      return { status: 404, headers: {}, data: {} };
    },
  };
  const ctx = { axios };

  const rank = await postsMod.getPosts({ filter: "4516404531735022304", page: 1, providerContext: ctx });
  assert.equal(rank.length, 1);
  assert.equal(rank[0].title, "Rank Hit");
  assert.equal(rank[0].link, "mbv2|100");

  const list = await postsMod.getPosts({ filter: "1|1;country=India", page: 1, providerContext: ctx });
  assert.equal(list.length, 1);
  assert.equal(list[0].title, "List Hit");

  const search = await postsMod.getSearchPosts({ searchQuery: "Series X", page: 1, providerContext: ctx });
  assert.equal(search.length, 1);
  assert.equal(search[0].type, "series");

  const info = await metaMod.getMeta({ link: "mbv2|200", providerContext: ctx });
  assert.equal(info.title, "Series X");
  assert.equal(info.type, "series");
  assert.equal(info.linkList[0].directLinks.length, 3);
  assert.deepEqual(Array.from(info.cast), ["Actor A"]);

  const origStreams = await streamMod.getStream({
    link: info.linkList[0].directLinks[0].link,
    type: "series",
    providerContext: ctx,
  });
  assert.equal(origStreams.length, 1);
  assert.equal(origStreams[0].quality, "720");
  assert.ok(origStreams[0].server.includes("Original Audio"));

  const hindiStreams = await streamMod.getStream({
    link: info.linkList[1].directLinks[0].link,
    type: "series",
    providerContext: ctx,
  });
  assert.equal(hindiStreams.length, 1);
  assert.equal(hindiStreams[0].quality, "1080");
  assert.ok(hindiStreams[0].server.includes("Hindi dub"));
  assert.equal(hindiStreams[0].headers.Cookie, "CloudFront-Policy=abc;");
});

test("movieBoxV2 merged tab-operating parses BANNER, SUBJECTS_MOVIE, CUSTOM, caches, and paginates", async () => {
  const postsMod = loadDist("dist/movieBoxV2/posts.js");
  let operatingCalls = 0;
  const ctx = {
    axios: {
      get: async (url) => {
        if (url.includes("apig.inmoviebox.com")) {
          return {
            status: 200,
            headers: { "x-user": JSON.stringify({ token: "guest_tok" }) },
            data: {},
          };
        }
        if (url.includes("/tab-operating")) {
          operatingCalls++;
          return {
            status: 200,
            headers: {},
            data: {
              data: {
                items: [
                  {
                    opId: "100",
                    type: "BANNER",
                    banner: {
                      banners: [
                        {
                          subject: {
                            subjectId: "111",
                            subjectType: 2,
                            title: "Banner Show",
                            cover: { url: "https://img.example/111.jpg" },
                          },
                        },
                      ],
                    },
                  },
                  {
                    opId: "200",
                    type: "SUBJECTS_MOVIE",
                    deepLink: "oneroom://com.community.oneroom?type=/home/category&categoryType=999",
                    subjects: [
                      {
                        subjectId: "222",
                        subjectType: 1,
                        title: "Movie Two",
                        cover: { url: "https://img.example/222.jpg" },
                      },
                    ],
                  },
                  {
                    opId: "300",
                    type: "CUSTOM",
                    customData: {
                      items: [
                        {
                          subject: {
                            subjectId: "333",
                            subjectType: 1,
                            title: "Custom Movie",
                            cover: { url: "https://img.example/333.jpg" },
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          };
        }
        if (url.includes("/tab/ranking-list") && url.includes("categoryType=999")) {
          return {
            status: 200,
            headers: {},
            data: {
              data: {
                subjects: [
                  {
                    subjectId: "444",
                    subjectType: 1,
                    title: "Page 2 Movie",
                    cover: { url: "https://img.example/444.jpg" },
                  },
                ],
              },
            },
          };
        }
        return { status: 404, headers: {}, data: {} };
      },
      post: async () => ({ status: 404, headers: {}, data: {} }),
    },
  };

  const banner = await postsMod.getPosts({ filter: "op|0|100", page: 1, providerContext: ctx });
  assert.equal(banner.length, 1);
  assert.equal(banner[0].link, "mbv2|111");

  const custom = await postsMod.getPosts({ filter: "op|0|300", page: 1, providerContext: ctx });
  assert.equal(custom.length, 1);
  assert.equal(custom[0].link, "mbv2|333");

  const merged = await postsMod.getPosts({ filter: "tab|0", page: 1, providerContext: ctx });
  assert.equal(merged.length, 3);
  assert.equal(operatingCalls, 1);

  const page2 = await postsMod.getPosts({ filter: "op|0|200", page: 2, providerContext: ctx });
  assert.equal(page2.length, 1);
  assert.equal(page2[0].link, "mbv2|444");
});

test("movieBoxV2 drops 23s placeholder clip and honors signHeaderKey", async () => {
  const streamMod = loadDist("dist/movieBoxV2/stream.js");
  const ctx = {
    axios: {
      get: async (url) => {
        if (url.includes("apig.inmoviebox.com")) {
          return {
            status: 200,
            headers: { "x-user": JSON.stringify({ token: "guest_tok" }) },
            data: {},
          };
        }
        if (url.includes("/subject-api/play-info")) {
          return {
            status: 200,
            headers: {},
            data: {
              data: {
                streams: [
                  {
                    url: "https://macdn.aoneroom.com/other/2026/10/10/80da52722ee7de7a4303290af6783424.mp4",
                    resolutions: "1080,720,480",
                    size: "824720",
                    duration: 23,
                    format: "MP4",
                  },
                ],
              },
            },
          };
        }
        if (url.includes("/wefeed-h5api-bff/subject/play")) {
          return {
            status: 200,
            headers: {},
            data: {
              data: {
                streams: [
                  {
                    url: "https://cdn.example/real_movie.mp4",
                    resolutions: "1080",
                    size: "1200000000",
                    duration: 7200,
                    format: "MP4",
                    signHeaderKey: "X-MB-Token",
                    signCookie: "sig123",
                  },
                ],
              },
            },
          };
        }
        return { status: 404, headers: {}, data: {} };
      },
      post: async () => ({ status: 404, headers: {}, data: {} }),
    },
  };

  const streams = await streamMod.getStream({
    link: JSON.stringify({ subjectId: "123", season: 0, episode: 0, detailPath: "", dubs: [{ id: "123", label: "Original" }] }),
    type: "movie",
    providerContext: ctx,
  });
  assert.equal(streams.length, 1);
  assert.equal(streams[0].link, "https://cdn.example/real_movie.mp4");
  assert.equal(streams[0].headers["X-MB-Token"], "sig123");
});

test("movieBoxV2 exposes every dub in linkList and resolves selected dub via H5 detail (never unrelated searchHits[0])", async () => {
  const metaMod = loadDist("dist/movieBoxV2/meta.js");
  const streamMod = loadDist("dist/movieBoxV2/stream.js");

  const ctx = {
    axios: {
      get: async (url) => {
        if (url.includes("apig.inmoviebox.com")) {
          return { status: 200, headers: { "x-user": JSON.stringify({ token: "guest_tok" }) }, data: {} };
        }
        if (url.includes("/subject-api/get?subjectId=300")) {
          return {
            status: 200,
            headers: {},
            data: {
              data: {
                subjectId: "300",
                subjectType: 1,
                title: "Multi Dub Movie",
                dubs: [
                  { subjectId: "300", lanName: "Original Audio" },
                  { subjectId: "301", lanName: "Hindi dub" },
                  { subjectId: "302", lanName: "Tamil dub" },
                ],
              },
            },
          };
        }
        if (url.includes("/subject-api/get?subjectId=400")) {
          return {
            status: 200,
            headers: {},
            data: {
              data: {
                subjectId: "400",
                subjectType: 2,
                title: "VIP Series",
                vipInfo: { requireMemberType: 1, previewSeconds: 300 },
                dubs: [
                  { subjectId: "400", lanName: "Original Audio" },
                  { subjectId: "401", lanName: "Hindi dub" },
                ],
              },
            },
          };
        }
        if (url.includes("/subject-api/season-info?subjectId=400")) {
          return { status: 200, headers: {}, data: { data: { seasons: [{ se: 1, maxEp: 2 }] } } };
        }
        if (url.includes("/subject-api/play-info")) {
          return {
            status: 200,
            headers: {},
            data: {
              data: {
                streams: [
                  {
                    url: "https://macdn.aoneroom.com/other/2026/10/10/80da52722ee7de7a4303290af6783424.mp4",
                    duration: 23,
                    size: "824720",
                  },
                ],
              },
            },
          };
        }
        if (url.includes("officialmoviebox.com/wefeed-h5api-bff/detail?subjectId=301")) {
          return {
            status: 200,
            headers: {},
            data: { data: { subject: { detailPath: "multi-dub-hindi", hasResource: true } } },
          };
        }
        if (url.includes("officialmoviebox.com/wefeed-h5api-bff/detail?subjectId=")) {
          return { status: 404, headers: {}, data: {} };
        }
        if (url.includes("/web/searchResult")) {
          return {
            status: 200,
            headers: {},
            data: '<html><body><a href="/detail/unrelated-show"><h2>Percy Jackson</h2></a></body></html>',
          };
        }
        if (url.includes("officialmoviebox.com/wefeed-h5api-bff/subject/play/v2")) {
          return { status: 200, headers: {}, data: { code: 0, data: { hasResource: false, streams: [] } } };
        }
        if (url.includes("/wefeed-h5api-bff/subject/play?subjectId=301") && url.includes("detailPath=multi-dub-hindi")) {
          return {
            status: 200,
            headers: {},
            data: {
              data: {
                streams: [{ url: "https://cdn.example/hindi.mp4", resolutions: "1080", format: "MP4" }],
              },
            },
          };
        }
        return { status: 404, headers: {}, data: {} };
      },
      post: async () => ({ status: 404, headers: {}, data: {} }),
    },
  };

  const movieInfo = await metaMod.getMeta({ link: "mbv2|300", providerContext: ctx });
  assert.deepEqual(Array.from(movieInfo.linkList.map((g) => g.title)), ["Original Audio", "Hindi dub", "Tamil dub"]);
  const hindiPayload = JSON.parse(movieInfo.linkList[1].directLinks[0].link);
  assert.equal(hindiPayload.selectedDubId, "301");
  assert.equal(hindiPayload.dubs[0].id, "301");

  const seriesInfo = await metaMod.getMeta({ link: "mbv2|400", providerContext: ctx });
  assert.deepEqual(Array.from(seriesInfo.linkList.map((g) => g.title)), [
    "Season 1 • Original Audio",
    "Season 1 • Hindi dub",
  ]);
  const vipPayload = JSON.parse(seriesInfo.linkList[0].directLinks[0].link);
  assert.equal(vipPayload.vipLocked, true);
  await assert.rejects(
    streamMod.getStream({ link: seriesInfo.linkList[0].directLinks[0].link, type: "series", providerContext: ctx }),
    /VIP-locked/,
  );
});
