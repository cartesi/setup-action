#!/usr/bin/env node
// Bundles the action into a single file that the runner executes directly.
// The bundle is committed to the repository, so CI checks that it is in sync
// with src/ on every pull request.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outdir = join(root, "dist");

await mkdir(outdir, { recursive: true });

const result = await esbuild.build({
    entryPoints: [join(root, "src", "main.ts")],
    outfile: join(outdir, "index.js"),
    bundle: true,
    platform: "node",
    target: "node24",
    format: "esm",
    legalComments: "none",
    metafile: true,
    // Some transitive dependencies are CommonJS and call require() at runtime.
    banner: {
        js: [
            "import { createRequire as __createRequire } from 'node:module';",
            "const require = __createRequire(import.meta.url);",
        ].join("\n"),
    },
});

// Makes the bundle self-describing as ESM, independently of the root package.json.
await writeFile(join(outdir, "package.json"), `${JSON.stringify({ type: "module" }, null, 4)}\n`);

const bytes = Object.values(result.metafile.outputs).reduce((total, o) => total + o.bytes, 0);
console.log(`bundled dist/index.js (${(bytes / 1024).toFixed(1)} kB)`);
