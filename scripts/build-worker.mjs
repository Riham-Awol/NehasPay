#!/usr/bin/env node
/** Bundles the background worker (resolves "@/..." aliases; node_modules stay external). */
import { build } from "esbuild";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
await build({
  entryPoints: [path.join(root, "workers/receipt-worker.js")],
  outfile: path.join(root, "dist/worker.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  packages: "external",
  banner: { js: "process.env.PAYSURE_WORKER_ENTRY ??= '1';" },
  plugins: [
    {
      name: "paysure-aliases",
      setup(b) {
        b.onResolve({ filter: /^server-only$/ }, () => ({
          path: path.join(root, "workers/server-only-stub.js"),
        }));
        b.onResolve({ filter: /^@\// }, async (args) =>
          b.resolve(`./${args.path.slice(2)}`, { resolveDir: root, kind: args.kind }),
        );
      },
    },
  ],
  logLevel: "warning",
});
console.log("✓ built dist/worker.mjs");
