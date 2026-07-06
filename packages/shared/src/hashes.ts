import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

export function sha256Hex(value: unknown): string {
  return bytesToHex(sha256(utf8ToBytes(typeof value === "string" ? value : canonicalJson(value))));
}

export function hashRecord(prefix: string, value: unknown): string {
  return `${prefix}:${sha256Hex(value)}`;
}

export function itemHash(value: unknown): string {
  return hashRecord("item", value);
}

export function saveHash(value: unknown): string {
  return hashRecord("save", value);
}

export function resultHash(value: unknown): string {
  return hashRecord("result", value);
}

export function atlasHash(value: unknown): string {
  return hashRecord("atlas", value);
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortValue);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, entry]) => entry !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, entry]) => [key, sortValue(entry)])
    );
  }
  return value;
}
