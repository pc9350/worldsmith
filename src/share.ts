// Worlds travel in the URL hash: deflated, then base32 so the hash is only
// letters and digits (some hosts pass nothing else through).
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

function toBase32(bytes: Uint8Array) {
  let out = "", bits = 0, value = 0;
  for (const b of bytes) {
    value = ((value << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function fromBase32(str: string) {
  const out: number[] = [];
  let bits = 0, value = 0;
  for (const ch of str) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error("bad character");
    value = ((value << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

export async function encodeText(text: string) {
  return "w" + toBase32(await pipe(new TextEncoder().encode(text), new CompressionStream("deflate-raw")));
}

export async function decodeText(hash: string): Promise<string | null> {
  const code = hash.replace(/^#/, "");
  if (!code.startsWith("w") || code.length < 8) return null;
  try {
    return new TextDecoder().decode(await pipe(fromBase32(code.slice(1)), new DecompressionStream("deflate-raw")));
  } catch {
    return null;
  }
}
