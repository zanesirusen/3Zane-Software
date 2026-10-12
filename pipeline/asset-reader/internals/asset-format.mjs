const METADATA_EXTENSION_FALLBACKS = new Map([
  [1, "png"],
  [3, "mp3"],
  [4, "mesh"],
  [9, "rbxl"],
  [10, "rbxm"],
  [13, "png"],
  [24, "rbxm"],
  [40, "mesh"],
  [62, "mp4"],
]);

export function sniffExtension(buffer) {
  if (buffer.length >= 8) {
    const magic = buffer.toString("latin1", 0, 8);
    if (magic === "<roblox!") return "rbxm";
    if (magic.startsWith("<roblox")) return "rbxmx";
  }
  if (buffer.length < 12) return "bin";

  const tag = (start, end) => buffer.toString("latin1", start, end);
  const be32 = (offset) => buffer.readUInt32BE(offset);
  const be16 = (offset) => buffer.readUInt16BE(offset);

  if (be32(0) === 0x89504e47) return "png";
  if (be16(0) === 0xffd8) return "jpg";
  if (tag(0, 4) === "GIF8") return "gif";
  if (tag(0, 4) === "OggS") return "ogg";
  if (tag(0, 4) === "fLaC") return "flac";
  if (tag(0, 4) === "RIFF" && tag(8, 12) === "WAVE") return "wav";
  if (tag(0, 4) === "RIFF" && tag(8, 12) === "WEBP") return "webp";
  if (tag(0, 2) === "BM") return "bmp";
  if (tag(0, 4) === "II*\0" || tag(0, 4) === "MM\0*") return "tif";
  if (be32(0) === 0x1a45dfa3) return "webm";
  if (tag(0, 3) === "ID3") return "mp3";
  if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return "mp3";
  if (tag(0, 2) === "AD" && (buffer[2] & 0xf6) === 0xf0) return "aac";
  if (tag(4, 8) === "ftyp") {
    const brand = tag(8, 12);
    if (brand.startsWith("M4A")) return "m4a";
    if (brand.startsWith("qt")) return "mov";
    if (brand.startsWith("avif")) return "avif";
    if (brand.startsWith("heic")) return "heic";
    if (brand.startsWith("webp")) return "webp";
    return "mp4";
  }
  return "bin";
}

export function resolveAssetExtension(buffer, assetTypeId) {
  const detected = sniffExtension(buffer);
  if (detected !== "bin") return detected;
  return METADATA_EXTENSION_FALLBACKS.get(assetTypeId) || "bin";
}
