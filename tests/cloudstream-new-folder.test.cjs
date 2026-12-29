const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const cheerio = require("cheerio");

const loadDist = (id) => path.join(__dirname, "..", "dist", id);

function makeCtx(responder) {
  const store = new Map();
  return {
    axios: {
      get: async (url, cfg) => responder("GET", url, undefined, cfg),
      post: async (url, body, cfg) => responder("POST", url, body, cfg),
    },
    cheerio,
    kvStore: {
      get: async (k) => store.get(k),
      set: async (k, v) => store.set(k, v),
      delete: async (k) => store.delete(k),
      keys: async () => [...store.keys()],
      clear: async () => store.clear(),
    },
    commonHeaders: {},
  };
}

test("all 3 remaining providers export expected handlers", () => {
  for (const id of [
    "cncverseV3",
    "pikashowV1",
    "sonylivV1",
  ]) {
    const dir = loadDist(id);
    const cat = require(path.join(dir, "catalog.js"));
    const posts = require(path.join(dir, "posts.js"));
    const meta = require(path.join(dir, "meta.js"));
    const stream = require(path.join(dir, "stream.js"));
    assert.ok(Array.isArray(cat.catalog) && cat.catalog.length > 0, id);
    assert.equal(typeof posts.getPosts, "function", id);
    assert.equal(typeof posts.getSearchPosts, "function", id);
    assert.equal(typeof meta.getMeta, "function", id);
    assert.equal(typeof stream.getStream, "function", id);
  }
});

test("sonylivV1 parses trays, ClearKey DRM, and omits DRM when isDownload=true", async () => {
  const dir = loadDist("sonylivV1");
  const { getPosts } = require(path.join(dir, "posts.js"));
  const { getStream } = require(path.join(dir, "stream.js"));
  const kid = "00112233445566778899aabbccddeeff";
  const key = "ffeeddccbbaa99887766554433221100";

  const ctx = makeCtx((_m, url) => {
    if (url.includes("GETTOKEN")) {
      return { status: 200, data: { resultObj: "jwt-token" } };
    }
    if (url.includes("/PAGE/35223")) {
      return {
        status: 200,
        data: {
          resultObj: {
            containers: [
              {
                id: "t1",
                assets: {
                  containers: [
                    {
                      id: 123,
                      metadata: {
                        contentId: 123,
                        title: "Show One",
                        objectSubtype: "SHOW",
                        emfAttributes: { portrait_thumb: "https://img/123.jpg" },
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
    if (url.includes("sxcce.dpdns.org/sl/123")) {
      return {
        status: 200,
        data: {
          mpd: "https://cdn.example/live.mpd",
          clearkey: `${kid}:${key}`,
        },
      };
    }
    return { status: 502, data: "" };
  });

  const rows = await getPosts({
    filter: "tray|35223|t1",
    page: 1,
    providerContext: ctx,
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].type, "series");
  assert.equal(rows[0].link, "slv1|show|123");

  const streams = await getStream({
    link: "slv1|play|123",
    isDownload: false,
    providerContext: ctx,
  });
  assert.equal(streams.length, 1);
  assert.equal(streams[0].type, "dash");
  assert.deepEqual(streams[0].drm, {
    type: "clearkey",
    clearKeys: { [kid]: key },
  });

  const dlStreams = await getStream({
    link: "slv1|play|123",
    isDownload: true,
    providerContext: ctx,
  });
  assert.equal(dlStreams.length, 0);
});

test("pikashowV1 parses catalog and videoUrl/headerStr cleanly", async () => {
  const dir = loadDist("pikashowV1");
  const { getPosts } = require(path.join(dir, "posts.js"));
  const { getStream } = require(path.join(dir, "stream.js"));

  const ctx = makeCtx((_m, url) => {
    if (url.includes("/v1/api/videos")) {
      return {
        status: 200,
        data: {
          data: [
            {
              id: "99",
              title: "Sample Film",
              poster: "https://img/99.jpg",
              type: "movie",
            },
          ],
        },
      };
    }
    return { status: 404, data: {} };
  });

  const posts = await getPosts({
    filter: "bollywood",
    page: 1,
    providerContext: ctx,
  });
  assert.equal(posts.length, 1);
  assert.equal(posts[0].link, "pika|movie|99");

  const streams = await getStream({
    link: JSON.stringify({
      videoUrl: "https://cdn.example/video.m3u8",
      headerStr: JSON.stringify({ Referer: "https://ref.example/" }),
      uaStr: "TestUA/1.0",
    }),
    providerContext: ctx,
  });
  assert.equal(streams.length, 1);
  assert.equal(streams[0].type, "m3u8");
  assert.equal(streams[0].headers.Referer, "https://ref.example/");
  assert.equal(streams[0].headers["User-Agent"], "TestUA/1.0");
});

test("cncverseV3 never opens WebView dialog on Cloudflare challenge (matches CloudStream silent mode)", async () => {
  const dir = loadDist("cncverseV3");
  const { getMeta } = require(path.join(dir, "meta.js"));
  const settings = require(path.join(dir, "settings.js"));
  assert.equal(typeof settings.getSettingsSchema, "function");
  assert.equal(typeof settings.onSettingsAction, "function");

  let webViewCalls = 0;
  const ctx = makeCtx(() => ({
    status: 403,
    headers: {},
    data: "<html><title>Just a moment...</title>__cf_chl</html>",
  }));
  ctx.openWebView = async () => {
    webViewCalls++;
    throw new Error("Should not call openWebView");
  };

  await assert.rejects(() =>
    getMeta({ link: "cncv3|nf|12345", providerContext: ctx }),
  );
  assert.equal(webViewCalls, 0);
});
