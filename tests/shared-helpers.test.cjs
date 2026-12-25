const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");

function loadTs(relPath) {
  const file = path.join(__dirname, "..", relPath);
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    loader: "ts",
    format: "cjs",
  }).code;
  const mod = { exports: {} };
  new Function("module", "exports", "require", code)(mod, mod.exports, (key) => {
    throw new Error("Unexpected import: " + key);
  });
  return mod.exports;
}

const http = loadTs("providers/http.ts");
const html = loadTs("providers/html.ts");

test("http helpers strip BOM, safely parse JSON, redact URLs, and bound concurrency", async () => {
  assert.deepEqual(http.safeJsonParse('\uFEFF{"ok":true}'), { ok: true });
  assert.equal(http.safeJsonParse("<html>blocked</html>"), null);
  assert.equal(
    http.redactUrl("https://user:pass@cdn.example/video.m3u8?token=secret123"),
    "https://cdn.example/video.m3u8?[redacted]",
  );
  assert.equal(http.isCloudflareChallenge({ status: 403, headers: { server: "cloudflare" }, data: "" }), true);
  assert.equal(http.isCloudflareChallenge({ status: 200, headers: {}, data: "<html>ok</html>" }), false);

  let active = 0;
  let peak = 0;
  const out = await http.mapWithConcurrency([1, 2, 3, 4, 5], 2, async (n) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 15));
    active--;
    return n * 2;
  });
  assert.deepEqual(out, [2, 4, 6, 8, 10]);
  assert.ok(peak <= 2);
});

test("html helpers normalize URLs, parse years/IMDb IDs, and dedupe posts", () => {
  assert.equal(html.toAbsoluteUrl("/watch/tt1234567", "https://hdplay4u.net"), "https://hdplay4u.net/watch/tt1234567");
  assert.equal(html.toAbsoluteUrl("javascript:alert(1)", "https://hdplay4u.net"), "");
  assert.equal(html.parseYear("Released 2024 • 1080p"), 2024);
  assert.equal(html.extractImdbId("/series/tt5753856/s-01/ep-01"), "tt5753856");
  const deduped = html.dedupePosts([
    { id: "tt1", title: "A", link: "https://a/1", image: "https://a/1.jpg" },
    { id: "tt1", title: "A dup", link: "https://a/2", image: "https://a/2.jpg" },
    { id: "tt2", title: "B", link: "https://a/3", image: "https://a/3.jpg" },
  ]);
  assert.equal(deduped.length, 2);
});
