import assert from "node:assert/strict";
import test from "node:test";
import { resolveAssetExtension } from "../pipeline/asset-reader/internals/asset-format.mjs";

test("prefers the downloaded file signature over the metadata type", () => {
  assert.equal(resolveAssetExtension(Buffer.from("OggS" + "x".repeat(8)), 3), "ogg");
  assert.equal(resolveAssetExtension(Buffer.from("<roblox!" + "x".repeat(8)), 24), "rbxm");
  assert.equal(resolveAssetExtension(Buffer.from("<roblox version" + "x".repeat(8)), 24), "rbxmx");
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 16]), Buffer.from("ftypisomxxxx")]);
  assert.equal(resolveAssetExtension(mp4, 62), "mp4");
});

test("uses the recognized metadata type when the downloaded format is unknown", () => {
  const unknown = Buffer.from("unrecognized file bytes");

  assert.equal(resolveAssetExtension(unknown, 1), "png");
  assert.equal(resolveAssetExtension(unknown, 3), "mp3");
  assert.equal(resolveAssetExtension(unknown, 10), "rbxm");
  assert.equal(resolveAssetExtension(unknown, 24), "rbxm");
  assert.equal(resolveAssetExtension(unknown, 62), "mp4");
  assert.equal(resolveAssetExtension(unknown, null), "bin");
});
