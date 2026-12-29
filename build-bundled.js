const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");
const { minify } = require("terser");
const {createProviderHeader, extractManifestProviders} = require("./provider-build-metadata");

const SKIP_MINIFY = process.env.SKIP_MINIFY === "true";

// Optional CLI filter: `node build-bundled.js hdplay4u autoEmbed` builds only those providers.
const requestedProviders = new Set(process.argv.slice(2).filter(Boolean));
const providersDir = path.join(__dirname, "providers");
const nsfwProvidersDir = path.join(__dirname, "provider-nsfw");
const readProviderEntries = (baseDir) =>
  fs.existsSync(baseDir)
    ? fs
        .readdirSync(baseDir, { withFileTypes: true })
        .filter(
          (dirent) =>
            dirent.isDirectory() &&
            !dirent.name.startsWith(".") &&
            dirent.name !== "extractors" &&
            (requestedProviders.size === 0 || requestedProviders.has(dirent.name)),
        )
        .map((dirent) => ({ name: dirent.name, dir: baseDir }))
    : [];
const providerEntries = [
  ...readProviderEntries(providersDir),
  ...readProviderEntries(nsfwProvidersDir),
];
const seenNames = new Set();
for (const entry of providerEntries) {
  if (seenNames.has(entry.name)) {
    throw new Error(`Duplicate provider folder in providers/ and provider-nsfw/: ${entry.name}`);
  }
  seenNames.add(entry.name);
}
const providerDirs = providerEntries.map((entry) => entry.name);
const providerDirMap = new Map(providerEntries.map((entry) => [entry.name, entry.dir]));
if (requestedProviders.size > 0 && providerDirs.length === 0) {
  throw new Error(`No matching providers found for: ${[...requestedProviders].join(", ")}`);
}

// Validate all stamps before clearing dist; never publish files with guessed versions.
const loadManifest = (fileName) => {
  const filePath = path.join(__dirname, fileName);
  return fs.existsSync(filePath)
    ? extractManifestProviders(JSON.parse(fs.readFileSync(filePath, "utf8")))
    : [];
};
const manifest = [
  ...loadManifest("manifest.json"),
  ...loadManifest("manifest-nsfw.json"),
];
const providerHeaders = new Map(providerDirs.map(name => [
  name, createProviderHeader(manifest.find(entry => entry.value === name)),
]));

console.log(`Found ${providerDirs.length} providers to build`);

async function buildProvider(providerName) {
  const providerPath = path.join(providerDirMap.get(providerName) || providersDir, providerName);
  const distPath = path.join(__dirname, "dist", providerName);

  // Create dist directory
  if (!fs.existsSync(distPath)) {
    fs.mkdirSync(distPath, { recursive: true });
  }

  const modules = ["catalog", "posts", "meta", "stream", "episodes", "settings"];
  const results = [];

  for (const moduleName of modules) {
    const modulePath = path.join(providerPath, `${moduleName}.ts`);

    if (!fs.existsSync(modulePath)) {
      continue;
    }

    try {
      // Use esbuild to bundle the module
      const result = await esbuild.build({
        entryPoints: [modulePath],
        bundle: true,
        platform: "node",
        format: "cjs",
        target: "es2015",
        write: false,
        external: [],
        minify: false,
        keepNames: true,
        treeShaking: true,
        outfile: `${moduleName}.js`,
      });

      let code = result.outputFiles[0].text;

      // Post-process the code for React Native compatibility
      // Remove require statements for built-in modules that aren't available
      code = code.replace(/require\(['"]node:.*?['"]\)/g, "{}");

      const exportMatch = code.match(/__export\((\w+),\s*\{([^}]+)\}\);/);

      if (exportMatch) {
        const exportsVar = exportMatch[1];
        const exportsContent = exportMatch[2];

        // Parse the export entries like "funcName: () => funcName"
        const exportEntries = exportsContent
          .split(",")
          .map((entry) => {
            const match = entry.trim().match(/(\w+):\s*\(\)\s*=>\s*(\w+)/);
            return match
              ? { exportName: match[1], localName: match[2] }
              : null;
          })
          .filter(Boolean);

        // Replace module.exports pattern
        code = code.replace(
          /module\.exports\s*=\s*__toCommonJS\((\w+)\);/g,
          "",
        );

        // Add direct exports assignments at the end
        const directExports = exportEntries
          .map(
            ({ exportName, localName }) =>
              `exports.${exportName} = ${localName};`,
          )
          .join("\n");

        // Add the exports before the final comment
        code = code.replace(
          /\/\/ Annotate the CommonJS export names for ESM import in node:/,
          `${directExports}\n// Annotate the CommonJS export names for ESM import in node:`,
        );
      }

      // Also handle the "0 && (module.exports = {...})" pattern at the end
      code = code.replace(
        /0\s*&&\s*\(module\.exports\s*=\s*\{[^}]*\}\);?/g,
        "",
      );

      // Minify if not skipped
      if (!SKIP_MINIFY) {
        const minified = await minify(code, {
          compress: {
            drop_console: false,
            pure_funcs: ["console.log"],
            passes: 2,
            unsafe: false,
            unsafe_arrows: false,
            unsafe_comps: false,
            unsafe_Function: false,
            unsafe_math: false,
            unsafe_symbols: false,
            unsafe_methods: false,
            unsafe_proto: false,
            unsafe_regexp: false,
            unsafe_undefined: false,
          },
          mangle: false, // Disable mangling completely for React Native compatibility
          format: {
            comments: false,
          },
        });

        if (minified.code) {
          code = minified.code;
        }
      }

      // Stamp after minification so the compatibility comment is always retained.
      code = providerHeaders.get(providerName) + code;

      // Write the output
      const outputPath = path.join(distPath, `${moduleName}.js`);
      fs.writeFileSync(outputPath, code);

      results.push({
        moduleName,
        size: code.length,
      });

      console.log(
        `✓ ${providerName}/${moduleName}.js (${(code.length / 1024).toFixed(1)}kb)`,
      );
    } catch (error) {
      console.error(
        `✗ Error building ${providerName}/${moduleName}:`,
        error.message,
      );
      throw error;
    }
  }

  return { providerName, modules: results };
}

async function buildUtilityFiles() {
  const utilityFiles = ["headers", "providerContext"];

  for (const utilityName of utilityFiles) {
    const utilityPath = path.join(providersDir, `${utilityName}.ts`);

    if (!fs.existsSync(utilityPath)) {
      continue;
    }

    try {
      const result = await esbuild.build({
        entryPoints: [utilityPath],
        bundle: true,
        platform: "node",
        format: "cjs",
        target: "es2015",
        write: false,
        external: [],
        minify: false,
        keepNames: true,
        treeShaking: true,
        outfile: `${utilityName}.js`,
      });

      let code = result.outputFiles[0].text;
      code = code.replace(/require\(['"]node:.*?['"]\)/g, "{}");

      const outputPath = path.join(__dirname, "dist", `${utilityName}.js`);
      fs.writeFileSync(outputPath, code);

      console.log(`✓ ${utilityName}.js (${(code.length / 1024).toFixed(1)}kb)`);
    } catch (error) {
      console.error(`✗ Error building ${utilityName}:`, error.message);
    }
  }
}

async function buildAll() {
  const startTime = Date.now();
  console.log(
    `Building providers${SKIP_MINIFY ? " (without minification)" : ""}...\n`,
  );

  // Clear dist directory only on full builds so targeted rebuilds preserve other providers
  const distDir = path.join(__dirname, "dist");
  if (requestedProviders.size === 0) {
    if (fs.existsSync(distDir)) {
      fs.rmSync(distDir, { recursive: true, force: true });
    }
    fs.mkdirSync(distDir, { recursive: true });
    await buildUtilityFiles();
  } else if (!fs.existsSync(distDir)) {
    fs.mkdirSync(distDir, { recursive: true });
  }

  // Build all providers
  const results = await Promise.all(providerDirs.map(buildProvider));

  const totalModules = results.reduce((sum, r) => sum + r.modules.length, 0);
  const totalSize = results.reduce(
    (sum, r) => sum + r.modules.reduce((s, m) => s + m.size, 0),
    0,
  );

  const endTime = Date.now();
  console.log(
    `\n✓ Built ${totalModules} modules from ${providerDirs.length} providers in ${((endTime - startTime) / 1000).toFixed(2)}s`,
  );
  console.log(`  Total size: ${(totalSize / 1024).toFixed(1)}kb`);
}

buildAll().catch((error) => {
  console.error("Build failed:", error);
  process.exit(1);
});
