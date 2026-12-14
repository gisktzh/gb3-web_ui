import {readdirSync, readFileSync, statSync, utimesSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';

// Compress only public JS/CSS build artifacts. Keep originals for clients without gzip support.
function compress(dir) {
  for (const entry of readdirSync(dir, {withFileTypes: true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      compress(path);
    } else if (/\.(?:js|mjs|css)$/.test(entry.name)) {
      const info = statSync(path);
      if (info.size < 1024) continue;
      const compressed = gzipSync(readFileSync(path), {level: 6});
      if (compressed.length < info.size) {
        writeFileSync(path + '.gz', compressed);
        utimesSync(path + '.gz', info.atime, info.mtime);
      }
    }
  }
}

compress(process.argv[2] ?? 'dist/browser');
