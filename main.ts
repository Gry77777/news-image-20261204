// Entry program for the "Sum up 4 December's world news in one image" contest.
//
// The picture itself sits next to this file as entry.png. At run time the
// program copies it, byte for byte, to entry.png inside the output
// directory ($MAKEFUN_OUTPUT_DIR, or /output when that is not set). The
// program touches no network and reads nothing else, so two runs always
// produce identical output.
//
// After copying, it checks the picture against the contest gate's limits
// (at most 1 MiB, at most 1024 x 1024 pixels) and prints what it found;
// an over-limit picture is reported on stderr but still copied, mirroring
// the gate, which is the side that refuses it.

import { copyFileSync, readFileSync } from 'node:fs';
import { closeSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 1048576;
const MAX_WIDTH = 1024;
const MAX_HEIGHT = 1024;

const sourcePath = fileURLToPath(new URL('./entry.png', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const outPath = join(outDir, 'entry.png');

copyFileSync(sourcePath, outPath);

// Read the copy back and confirm it is byte-identical to the source, so a
// truncated or altered write is caught here rather than at the gate.
const sourceBytes = readFileSync(sourcePath);
const writtenBytes = readFileSync(outPath);
if (!sourceBytes.equals(writtenBytes)) {
  console.error('warning: written file differs from the source picture');
} else {
  console.log(`verified: ${outPath} is byte-identical to the source`);
}

const byteCount = sourceBytes.length;
const dims = pictureDimensions(sourcePath);
console.log(`entry.png: ${byteCount} bytes, ${dims ? `${dims.width}x${dims.height} pixels` : 'dimensions unreadable'}`);
if (byteCount > MAX_BYTES) console.error(`warning: picture is over the ${MAX_BYTES}-byte cap`);
if (dims && (dims.width > MAX_WIDTH || dims.height > MAX_HEIGHT)) {
  console.error(`warning: picture is over the ${MAX_WIDTH}x${MAX_HEIGHT} pixel cap`);
}

/** Read a picture's width and height from its header bytes (PNG or JPEG). */
function pictureDimensions(path: string): { width: number; height: number } | null {
  const fd = openSync(path, 'r');
  try {
    const head = Buffer.alloc(65536);
    const got = readSync(fd, head, 0, head.length, 0);
    const b = head.subarray(0, got);
    const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (b.length >= 24 && pngSig.every((v, i) => b[i] === v) && b.toString('ascii', 12, 16) === 'IHDR') {
      return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    }
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
      // Walk JPEG segments to the first start-of-frame header.
      let at = 2;
      while (at + 9 <= b.length && b[at] === 0xff) {
        const marker = b[at + 1];
        if (marker === 0xff) at += 1;
        else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) at += 2;
        else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { width: b.readUInt16BE(at + 7), height: b.readUInt16BE(at + 5) };
        } else if (marker === 0xd9 || marker === 0xda) return null;
        else at += 2 + b.readUInt16BE(at + 2);
      }
    }
    return null;
  } finally {
    closeSync(fd);
  }
}
