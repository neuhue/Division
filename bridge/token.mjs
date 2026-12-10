// Per-install bridge token. Created on the bridge's first run, kept outside
// the repo, and pasted once into the Division Exporter in Figma. A web page
// in your browser can reach 127.0.0.1 too, but it can't know this token.

import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, chmod } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export function defaultTokenFile() {
  if (process.env.DIVISION_TOKEN_FILE) return path.resolve(process.env.DIVISION_TOKEN_FILE);
  const home = os.homedir();
  if (process.platform === "darwin") return path.join(home, "Library", "Application Support", "Division", "bridge-token");
  if (process.platform === "win32") return path.join(process.env.APPDATA || home, "Division", "bridge-token");
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, ".config"), "division", "bridge-token");
}

export function newToken() {
  return randomBytes(24).toString("base64url"); // 32 characters, easy to copy
}

// Returns the token from the file, or null if there isn't one yet.
export async function readToken(file = defaultTokenFile()) {
  try {
    const t = (await readFile(file, "utf8")).trim();
    return t || null;
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}

// Returns { token, created }. Only the current user can read the file.
export async function loadOrCreateToken(file = defaultTokenFile()) {
  const existing = await readToken(file);
  if (existing) return { token: existing, created: false };
  const token = newToken();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, token + "\n", { mode: 0o600 });
  await chmod(file, 0o600);
  return { token, created: true };
}
