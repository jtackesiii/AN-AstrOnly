# Plan: Automatic audio → Opus conversion on upload (Astro + Sveltia CMS)

## 0. Instructions for the implementing agent

- Work through the phases **in order**. Do not skip Phase 0; every path constant in this
  plan is a default that must be verified against the real repository.
- Use only Node.js built-ins in the conversion script. **Do not add npm dependencies.**
- `ffmpeg`/`ffprobe` are provided by the CI runner. Do not vendor binaries.
- After each phase, run the stated verification before moving on.
- If reality contradicts this plan (different media folder, editorial workflow enabled,
  monorepo layout), **stop and report the discrepancy** rather than guessing.

---

## 1. Goal

When an editor uploads an audio file through Sveltia CMS, a GitHub Actions workflow
transcodes it to `.opus`, deletes the original, and rewrites all content references so
the site only ships Opus.

### Non-goals
- No client-side/browser conversion, no custom CMS widget.
- No Astro config changes, no build-time transcoding.
- No Git history rewriting (originals remain in history; that is accepted).
- No `.opus`-only upload restriction — **do not add a `pattern` rule** to audio fields
  (it would block saving during the window before the bot finishes).
- No AAC/Safari fallback in the core implementation (see §12).

---

## 2. Assumed stack

| Item | Default | Verify in Phase 0 |
|---|---|---|
| Framework | Astro, content in `src/content` | yes |
| CMS | Sveltia CMS, config at `public/admin/config.yml` | yes |
| Media folder | `public/uploads` → served at `/uploads` | yes |
| Default branch | `main` | yes |
| Node | 22 in CI | yes |
| Host | GitHub | yes |

---

## 3. Phase 0 — Discovery (blocking)

Produce a short `DISCOVERY.md` (or a PR description section) recording:

1. **CMS config location and contents.** Find `config.yml` / `config.yaml` / `config.json`
   under `public/admin/` (or wherever Sveltia is mounted). Record:
   - `media_folder` and `public_folder` (top level **and** any per-collection overrides)
   - `publish_mode` (if `editorial_workflow`, see §10.3)
   - every collection's `path` or `files` entries → these define the content directories
2. **Actual stored path format.** Inspect a recent commit that added a media file, or make
   one test upload through the CMS. Record the exact string written into content
   (e.g. `/uploads/lecture.mp3` vs `../../public/uploads/lecture.mp3` vs a full URL).
   The rewrite logic depends on this.
3. **Default branch name** and whether the repo is public or private.
4. **Existing audio inventory:** `find <media_folder> -type f | sed 's/.*\.//' | sort | uniq -c`
5. **Existing `.opus`-only validation:** grep the CMS config for `pattern` on audio fields.
   If present, it must be removed in Phase 3.
6. **Deploy host** (Netlify / Vercel / Cloudflare Pages / GitHub Pages) and whether it
   ignores bot commits or `[skip ci]`.

**Exit condition:** the constants block in §4 can be filled in with verified values.

---

## 4. Phase 1 — Conversion script

Create `scripts/audio-to-opus.mjs`.

### Required behaviour
- Scan the whole upload folder (idempotent; catches pre-existing files), not a git diff.
- Skip anything already `.opus`.
- If a source file's audio codec is **already Opus** (e.g. Opus-in-`.ogg`), **remux**
  with `-c:a copy` instead of re-encoding; fall back to re-encoding if remux fails.
- Never delete an original unless its `.opus` was produced successfully.
- Resolve output-name collisions with `-1`, `-2`, … suffixes.
- Rewrite references in content files; report any that could not be rewritten.
- Continue past individual failures; record them in a JSON report; **always exit 0**
  (the workflow decides whether to fail, so partial progress still gets committed).
- Support `--dry-run` / `DRY_RUN=1`: no writes, no deletes, no ffmpeg calls.

```js
#!/usr/bin/env node
/**
 * Transcode uploaded audio to Opus and repoint content references.
 * Usage: node scripts/audio-to-opus.mjs [--dry-run]
 * Requires: ffmpeg + ffprobe on PATH. Node 18+. No dependencies.
 */
import { readdir, readFile, writeFile, unlink, access, appendFile } from 'node:fs/promises';
import { join, extname, basename, relative, sep } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';

const run = promisify(execFile);

// ---- CONFIG: replace with values verified in Phase 0 -------------------------
const UPLOAD_DIR    = 'public/uploads';   // = media_folder
const PUBLIC_PREFIX = '/uploads';         // = public_folder (normalised, no trailing slash)
const CONTENT_DIRS  = ['src/content'];    // all collection paths + `files` parents
// -----------------------------------------------------------------------------

const CONTENT_EXT = /\.(md|mdx|markdown|json|ya?ml)$/i;
const SCAN_EXT    = /\.(md|mdx|markdown|json|ya?ml|astro|ts|js|html)$/i;
// Audio-only extensions. Do NOT add .mp4/.webm unless this project uses them for
// audio: -vn would silently strip the video track.
const SOURCE_EXT  = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg', '.oga', '.aif', '.aiff', '.wma']);

const BITRATE  = process.env.AUDIO_BITRATE  || '48k';
const CHANNELS = process.env.AUDIO_CHANNELS || '1';
const DRY = process.argv.includes('--dry-run') || process.env.DRY_RUN === '1';
const REPORT_PATH = process.env.REPORT_PATH || join(tmpdir(), 'audio-report.json');

const report = { converted: [], remuxed: [], failed: [], rewritten: [], dangling: [] };

async function* walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}
const exists = (p) => access(p).then(() => true, () => false);
const toUrl  = (f) => `${PUBLIC_PREFIX}/${relative(UPLOAD_DIR, f).split(sep).join('/')}`;

async function probeCodec(file) {
  try {
    const { stdout } = await run('ffprobe', [
      '-v', 'error', '-select_streams', 'a:0',
      '-show_entries', 'stream=codec_name', '-of', 'default=nw=1:nk=1', file,
    ]);
    return stdout.trim();
  } catch { return 'unknown'; }
}

const renames = [];

for await (const file of walk(UPLOAD_DIR)) {
  const ext = extname(file).toLowerCase();
  if (!SOURCE_EXT.has(ext)) continue;            // .opus and non-audio fall through

  const base = file.slice(0, -ext.length);
  let out = `${base}.opus`, n = 1;
  while (await exists(out)) out = `${base}-${n++}.opus`;

  const codec  = await probeCodec(file);
  const common = ['-y', '-hide_banner', '-loglevel', 'error', '-i', file, '-vn', '-sn', '-dn'];
  const encode = ['-c:a', 'libopus', '-b:a', BITRATE, '-vbr', 'on', '-application', 'audio', '-ac', CHANNELS];

  try {
    if (!DRY) {
      if (codec === 'opus') {
        try {
          await run('ffmpeg', [...common, '-c:a', 'copy', out]);
          report.remuxed.push({ from: file, to: out });
        } catch {
          await run('ffmpeg', [...common, ...encode, out]);
          report.converted.push({ from: file, to: out });
        }
      } else {
        await run('ffmpeg', [...common, ...encode, out]);
        report.converted.push({ from: file, to: out });
      }
      await unlink(file);
    }
    renames.push({ fromFile: file, toFile: out, fromUrl: toUrl(file), toUrl: toUrl(out) });
    console.log(`${DRY ? '[dry] ' : ''}${toUrl(file)} -> ${toUrl(out)}`);
  } catch (err) {
    report.failed.push({ file, error: String(err?.message || err).slice(0, 500) });
    if (!DRY) await unlink(out).catch(() => {});  // discard partial output
  }
}

// Basename replacement is only safe when the basename is unique across this batch.
const baseCount = new Map();
for (const r of renames) {
  const b = basename(r.fromFile);
  baseCount.set(b, (baseCount.get(b) || 0) + 1);
}

if (renames.length) {
  for (const dir of CONTENT_DIRS) {
    for await (const f of walk(dir)) {
      if (!CONTENT_EXT.test(f)) continue;
      const before = await readFile(f, 'utf8');
      let after = before;
      for (const r of renames) {
        after = after.split(r.fromUrl).join(r.toUrl);
        const enc = encodeURI(r.fromUrl);
        if (enc !== r.fromUrl) after = after.split(enc).join(encodeURI(r.toUrl));
        const fb = basename(r.fromFile);
        if (baseCount.get(fb) === 1) after = after.split(fb).join(basename(r.toFile));
      }
      if (after !== before) {
        if (!DRY) await writeFile(f, after);
        report.rewritten.push(f);
        console.log(`${DRY ? '[dry] ' : ''}rewrote ${f}`);
      }
    }
  }
}

// Anything still pointing at an old path needs a human (e.g. hardcoded in a component).
if (!DRY && renames.length) {
  for await (const f of walk('src')) {
    if (!SCAN_EXT.test(f)) continue;
    const text = await readFile(f, 'utf8').catch(() => '');
    for (const r of renames) {
      if (text.includes(r.fromUrl) || text.includes(basename(r.fromFile))) {
        report.dangling.push({ file: f, ref: r.fromUrl });
      }
    }
  }
}

await writeFile(REPORT_PATH, JSON.stringify(report, null, 2));
const summary = `### Audio -> Opus${DRY ? ' (dry run)' : ''}
- converted: ${report.converted.length}
- remuxed (already Opus): ${report.remuxed.length}
- failed: ${report.failed.length}
- content files rewritten: ${report.rewritten.length}
- dangling references: ${report.dangling.length}
`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
}
// Intentionally exit 0 — the workflow fails the job after committing partial progress.
```

**Verify:** `node scripts/audio-to-opus.mjs --dry-run` runs without throwing on the real repo.

---

## 5. Phase 2 — GitHub Actions workflow

Create `.github/workflows/audio-to-opus.yml`. Adjust `branches` and the `paths` globs to
the verified media folder; the glob list must mirror `SOURCE_EXT`.

```yaml
name: Audio to Opus

on:
  push:
    branches: [main]
    paths:
      - 'public/uploads/**/*.mp3'
      - 'public/uploads/**/*.wav'
      - 'public/uploads/**/*.m4a'
      - 'public/uploads/**/*.aac'
      - 'public/uploads/**/*.flac'
      - 'public/uploads/**/*.ogg'
      - 'public/uploads/**/*.oga'
      - 'public/uploads/**/*.aif'
      - 'public/uploads/**/*.aiff'
      - 'public/uploads/**/*.wma'
  workflow_dispatch:
    inputs:
      dry_run:
        description: 'Preview only (no commit)'
        type: boolean
        default: false

permissions:
  contents: write

concurrency:
  group: audio-to-opus
  cancel-in-progress: false

jobs:
  transcode:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      REPORT_PATH: ${{ runner.temp }}/audio-report.json
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.ref_name }}
          fetch-depth: 0

      - uses: actions/setup-node@v4
        with:
          node-version: 22

      - name: Install ffmpeg
        run: sudo apt-get update && sudo apt-get install -y ffmpeg

      - name: Transcode
        env:
          DRY_RUN: ${{ inputs.dry_run && '1' || '0' }}
        run: node scripts/audio-to-opus.mjs

      - name: Commit and push
        if: ${{ !inputs.dry_run }}
        run: |
          git config user.name  "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add -A
          if git diff --cached --quiet; then echo "Nothing to commit"; exit 0; fi
          git commit -m "chore(audio): transcode uploads to Opus"
          for i in 1 2 3; do
            git pull --rebase origin "${{ github.ref_name }}" && git push && break
            echo "push attempt $i failed; retrying"; sleep 5
          done

      - name: Fail if any file could not be processed
        if: always()
        run: |
          if [ ! -f "$REPORT_PATH" ]; then echo "no report"; exit 1; fi
          jq -r '.failed[]? | "::error::\(.file): \(.error)"' "$REPORT_PATH"
          jq -r '.dangling[]? | "::warning::stale reference in \(.file): \(.ref)"' "$REPORT_PATH"
          [ "$(jq '.failed | length' "$REPORT_PATH")" -eq 0 ]
```

### Loop-prevention rationale (do not "simplify" these away)
- `paths` lists **only source extensions**; the bot's commit adds `.opus` and edits
  `.md`/`.json`, so it cannot retrigger.
- Pushes authenticated with `GITHUB_TOKEN` do not trigger new workflow runs anyway.
- `concurrency` serialises runs so two quick uploads cannot race each other.
- **No `[skip ci]`** in the commit message: the host must rebuild so the `.opus` files and
  rewritten references actually reach production. Only add it if the host's free build
  quota becomes a problem, and document that trade-off.

**Verify:** `actionlint` (or careful review) passes; trigger via `workflow_dispatch` with
`dry_run: true` and confirm the summary appears and nothing is committed.

---

## 6. Phase 3 — CMS config + editor docs

1. **Remove** any `pattern: ['\.opus$', ...]` on audio file widgets (conflicts with this flow).
2. **Update the `hint`** on every audio file widget:
   ```yaml
   - label: 'Audio clip'
     name: 'audio'
     widget: 'file'
     hint: 'MP3, M4A, WAV or FLAC. Converted to .opus automatically about a minute after upload.'
   ```
3. Create `docs/audio-workflow.md` (≤ 20 lines) covering: upload any common format →
   wait ~1 minute → reload the entry before previewing → the player may look stale until then.

**Verify:** load the CMS locally, confirm the hint renders and the audio field still saves.

---

## 7. Phase 4 — Local verification with fixtures

```bash
mkdir -p /tmp/opus-fixtures
ffmpeg -f lavfi -i "sine=frequency=440:duration=5" -c:a libmp3lame public/uploads/zz-test.mp3
ffmpeg -f lavfi -i "sine=frequency=880:duration=5" -c:a libopus   public/uploads/zz-test-ogg.ogg
```

Create a throwaway content entry referencing `/uploads/zz-test.mp3` and
`/uploads/zz-test-ogg.ogg`, then:

```bash
node scripts/audio-to-opus.mjs --dry-run   # plan only, nothing changes
node scripts/audio-to-opus.mjs             # real run
npm run build
```

Assert:
- [ ] `zz-test.opus` exists; `zz-test.mp3` is gone
- [ ] the `.ogg` was **remuxed**, not re-encoded (`report.remuxed` contains it)
- [ ] the test entry now references `.opus`
- [ ] `dist/uploads/` contains `.opus` and no `.mp3`
- [ ] `report.dangling` is empty
- [ ] running the script a second time is a no-op (idempotent)
- [ ] a corrupt file (`echo hi > public/uploads/zz-bad.mp3`) lands in `report.failed`,
      its original is **retained**, and other files still convert

**Clean up all fixtures and the test entry before committing.**

---

## 8. Phase 5 — Live end-to-end verification

1. Merge to the default branch.
2. Upload a real `.mp3` through the CMS media library and save an entry using it.
3. Confirm: workflow runs → bot commit appears → original gone, `.opus` present →
   entry frontmatter updated → host redeploys → live page plays the `.opus`.
4. Upload two files in quick succession; confirm the runs queue and both succeed.
5. Confirm no workflow loop (exactly one bot commit per upload batch).

---

## 9. Edge-case checklist

- [ ] Already-`.opus` uploads untouched
- [ ] Opus-in-`.ogg` remuxed, not re-encoded
- [ ] Filename collision → `-1` suffix, references still correct
- [ ] Duplicate basenames in different subfolders → URL-only rewrite + warning
- [ ] Spaces/URL-encoded paths handled (`encodeURI` variant)
- [ ] Failed encode leaves the original in place and is surfaced as a CI error
- [ ] Non-audio files (images, PDFs) never touched
- [ ] References inside `files` collections (JSON/YAML) rewritten, not just Markdown
- [ ] Hardcoded references in `.astro` components reported as dangling, not silently broken

---

## 10. Troubleshooting

1. **`403` on push** → Settings → Actions → General → Workflow permissions →
   "Read and write permissions" (or the org policy overrides the `permissions:` block).
2. **Workflow never fires** → `paths` globs don't match the real `media_folder`; or the
   upload landed on a non-default branch; or the file extension isn't listed.
3. **`publish_mode: editorial_workflow`** → uploads land on PR branches. Default policy:
   convert only after merge to the default branch; PR previews serve the original format.
   Document this rather than silently enabling runs on all branches.
4. **Site still serves MP3** → host skipped the bot commit (`[skip ci]`, bot-ignore setting),
   or the deploy failed. Check the host's build log.
5. **`ffmpeg: not found` locally** → install it (`brew install ffmpeg` / `apt install ffmpeg`).
   CI installs it explicitly.
6. **Slow runs** → `apt-get install ffmpeg` is ~30–60 s of the ~1 min job. Acceptable;
   optimise only if volume grows.

---

## 11. Rollback

```bash
gh workflow disable audio-to-opus.yml
git revert <implementation-commit>
# recover an original if needed:
git show <pre-conversion-sha>:public/uploads/lecture.mp3 > lecture.mp3
```
Originals are never truly lost — they remain in Git history.

---

## 12. Optional extensions (only if explicitly requested)

- **Safari/iOS fallback:** also emit `.m4a` (AAC) and render two `<source>` elements.
  Doubles encode time and storage; decide deliberately.
- **Loudness normalisation** for consistent classroom playback:
  add `-af loudnorm=I=-16:TP=-1.5:LRA=11` to the encode args.
- **Bitrate tuning:** `AUDIO_BITRATE=32k AUDIO_CHANNELS=1` for speech-only;
  48k mono is the default and suits melodic recitation.
- **Failure notifications:** open a GitHub issue when `report.failed` is non-empty.

---

## 13. Definition of done

- [ ] `scripts/audio-to-opus.mjs` and `.github/workflows/audio-to-opus.yml` committed
- [ ] Constants match the verified `media_folder` / `public_folder` / content dirs
- [ ] Audio widget hints updated; no `.opus`-only `pattern` remains
- [ ] `docs/audio-workflow.md` written
- [ ] All Phase 4 assertions pass; fixtures removed
- [ ] Phase 5 end-to-end run succeeds on the live site
- [ ] `npm run build` clean; no `.mp3` in `dist/`