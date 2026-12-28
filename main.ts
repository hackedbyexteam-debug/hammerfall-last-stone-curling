// HAMMERFALL — entrypoint penyerahan (Node 22, hanya standard library).
//
// Game-nya sendiri hidup di folder game/ di samping file ini: halaman statis
// HD realistic curling (duel End 8 melawan Mara Vane, skor 6-7, hammer di
// tangan pemain) yang dibuka browser offline tanpa satu pun request jaringan.
// Tugas program ini sempit dan disengaja: menyalin game/ dan screenshots/ ke
// direktori output grader, lalu menulis dossier.json — ringkasan yang dibaca
// judge — memakai library make.fun yang ter-vendor di vendor/.
//
// Uji lokal di luar container grader:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Main lokal dengan `node serve.ts`, buka http://localhost:8080.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

/** Folder tempat main.ts ini berada; game/ dan screenshots/ dicari dari sini. */
const ENTRY_DIR = fileURLToPath(new URL('.', import.meta.url));

/** Tujuan penyerahan: /output di grader, MAKEFUN_OUTPUT_DIR saat uji lokal. */
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * Batas scorer (reference/gate.json). Hanya text_max_bytes yang membentuk isi
 * dossier; sisanya menolak entry yang memang akan ditolak scorer: screenshot
 * lebih dari 4 atau di atas 256 KiB, game/ lebih dari 993 entri atau 48 MiB,
 * atau path di bawah game/ lebih panjang dari 1000 byte.
 */
const SCORER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Salin satu folder entry ke output, membuat folder tujuannya lebih dulu. */
function stageFolder(name: 'game' | 'screenshots', required: boolean): void {
  const from = join(ENTRY_DIR, name);
  const to = join(OUTPUT_DIR, name);
  mkdirSync(to, { recursive: true });
  if (required || existsSync(from)) {
    cpSync(from, to, { recursive: true });
  }
}

/**
 * Tulis dossier.json dari pohon yang sudah ter-stage. buildDossier berhenti
 * di penolakan pertama; di sini semua penolakan dicetak sekaligus (path +
 * batas yang dilanggar) supaya satu run lokal cukup untuk memperbaikinya,
 * karena output run grader tidak pernah sampai ke kita.
 */
function writeDossier(): void {
  try {
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), buildDossier(OUTPUT_DIR, SCORER_CAPS));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(refusalReport(err));
    process.exitCode = 1;
  }
}

/**
 * Alur penyerahan HAMMERFALL, urut dan tanpa cabang tersembunyi:
 * siapkan output, stage game/ (wajib), stage screenshots/ (bila ada),
 * lalu dossier.json ditulis dari pohon hasil staging itu.
 */
function main(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  stageFolder('game', true);
  stageFolder('screenshots', false);
  writeDossier();
}

main();

// ---- laporan penolakan dossier: ditulis ulang untuk HAMMERFALL ----

/** Angka dengan pemisah ribuan, supaya laporan batas enak dibaca sekilas. */
const fmt = (value: number): string => value.toLocaleString('en-US');

/** True bila path ada dan berupa direktori; false untuk apa pun selain itu. */
function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Semua alasan buildDossier akan menolak pohon ter-stage di OUTPUT_DIR,
 * satu baris per alasan. Hanya membaca daftar direktori dan 8 byte pertama
 * tiap screenshot — tidak pernah isi file game.
 */
function collectRefusals(): string[] {
  const problems: string[] = [];
  const caps = SCORER_CAPS as unknown as Record<string, number | undefined>;
  const maxEntries = caps['game_max_files'] ?? Infinity;
  const maxTreeBytes = caps['game_max_bytes'] ?? Infinity;
  const maxPathBytes = caps['game_path_max_bytes'] ?? GAME_PATH_MAX_BYTES;

  const readDir = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      problems.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // Pohon game/: tiap file, direktori, dan link adalah satu entri.
  const gameDir = join(OUTPUT_DIR, 'game');
  if (!isDir(gameDir)) {
    problems.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  } else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    const underTop = new Map<string, number>();
    let entries = 0;
    const pending: string[] = [''];
    while (pending.length > 0) {
      const rel = pending.pop()!;
      const shown = rel === '' ? 'game/' : `game/${rel}/`;
      for (const entry of readDir(rel === '' ? gameDir : join(gameDir, rel), shown)) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) {
          longPaths.push(`dossier cap: game/${path} is a path of ${fmt(pathBytes)} bytes (max ${fmt(maxPathBytes)})`);
        }
        entries += 1;
        const stat = lstatSync(join(gameDir, path));
        if (stat.isDirectory()) {
          directories.push(path);
          pending.push(path);
        } else if (stat.isFile()) {
          files.push({ path, bytes: stat.size });
        } else {
          problems.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
        if (rel !== '') {
          const top = path.split('/')[0]!;
          underTop.set(top, (underTop.get(top) ?? 0) + 1);
        }
      }
    }
    problems.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) {
      problems.push(`dossier cap: ... and ${fmt(longPaths.length - 5)} more paths under game/ over ${fmt(maxPathBytes)} bytes`);
    }
    if (entries > maxEntries) {
      const busiest = [...underTop]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([top, count]) => `game/${top}/ (${fmt(count)})`);
      problems.push(
        `dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(maxEntries)})` +
          (busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : ''),
      );
    }
    const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
    if (totalBytes > maxTreeBytes) {
      const largest = [...files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((f) => `game/${f.path} (${fmt(f.bytes)} bytes)`);
      problems.push(`dossier cap: game/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) {
      problems.push('dossier: game/index.html is a directory, not the page');
    } else if (index === undefined) {
      problems.push("dossier: game/index.html is missing (the page a browser opens, at game's root)");
    } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      problems.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  // screenshots/: file biasa yang namanya tidak diawali '.', urut nama.
  const shotsDir = join(OUTPUT_DIR, 'screenshots');
  const maxShots = Math.min(SCORER_CAPS.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(SCORER_CAPS.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readDir(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) {
      problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        problems.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const looksPng = head.equals(pngMagic);
      const looksJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!looksPng && !looksJpeg) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return problems;
}

/** Teks stderr saat dossier ditolak: semua alasan, lalu kata-kata buildDossier sendiri. */
function refusalReport(err: Error): string {
  let problems: string[] = [];
  try {
    problems = collectRefusals();
  } catch {
    // File hilang di tengah jalan: kata-kata buildDossier di bawah tetap menyebut penolakannya.
  }
  if (problems.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const noun = problems.length === 1 ? '1 reason' : `${problems.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${noun}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
