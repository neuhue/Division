#!/usr/bin/env node
// Send a fixture library through the bridge, as if the Figma plugin exported it.
// Handy for trying the panel without Figma, and used by the tests.
//
//   node scripts/load-fixture.mjs                         fixtures/library-basic → http://127.0.0.1:7777
//   node scripts/load-fixture.mjs fixtures/library-basic --bridge http://127.0.0.1:7777
//   node scripts/load-fixture.mjs fixtures/library-basic --print   print the request body instead
//
// Start the bridge first: node bridge/server.mjs
// The bridge token is read from the same file the bridge uses (or DIVISION_TOKEN, or --token).

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readToken } from "../bridge/token.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Builds the same { manifest, files } body the plugin UI POSTs to /export.
export async function fixtureExport(dir) {
  const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8"));
  const files = [];
  for (const c of manifest.components) {
    files.push({ path: c.svg, encoding: "utf8", data: await readFile(path.join(dir, c.svg), "utf8") });
    files.push({ path: c.thumb, encoding: "base64", data: (await readFile(path.join(dir, c.thumb))).toString("base64") });
  }
  return { manifest, files };
}

async function main(argv) {
  let dir = path.join(repo, "fixtures", "library-basic");
  let bridge = process.env.DIVISION_BRIDGE || "http://127.0.0.1:7777";
  let print = false;
  let token = process.env.DIVISION_TOKEN || null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--print") print = true;
    else if (argv[i] === "--bridge") bridge = argv[++i];
    else if (argv[i] === "--token") token = argv[++i];
    else if (argv[i] === "-h" || argv[i] === "--help") { console.log("Usage: node scripts/load-fixture.mjs [fixture-dir] [--bridge URL] [--token TOKEN] [--print]"); return; }
    else dir = path.resolve(argv[i]);
  }
  const body = await fixtureExport(dir);
  if (print) { console.log(JSON.stringify(body)); return; }

  token = token || (await readToken());
  if (!token) {
    console.error("No bridge token yet. Start the bridge once (node bridge/server.mjs); it creates one.");
    process.exitCode = 1;
    return;
  }

  let res;
  try {
    res = await fetch(`${bridge}/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Division-Token": token },
      body: JSON.stringify(body),
    });
  } catch (e) {
    console.error(`Couldn't reach the bridge at ${bridge}. Start it with: node bridge/server.mjs`);
    process.exitCode = 1;
    return;
  }
  const text = await res.text();
  if (!res.ok) { console.error(`Bridge answered ${res.status}: ${text}`); process.exitCode = 1; return; }
  console.log(`Loaded ${path.relative(repo, dir) || dir}: ${text}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main(process.argv.slice(2));
}
