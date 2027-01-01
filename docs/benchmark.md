# Packaged CLI examples

These deterministic examples measure process output and retained bytes. They use
synthetic records and no coding agent. The baseline is the same command invoked
directly in the same directory. Each invocation ran once. Byte counts sum
stdout and stderr. Log sizes count the respective saved files.

## Recorded result

Measured January 1, 2027, on macOS arm64 with Node.js 24.22.3, using the locally
packed `@fabersep/output@0.0.0` CLI at
[`e4a0416`](https://github.com/fabersep/output/commit/e4a0416797c3647869f6d5fa88e5f77cffa71196).
Default limits, empty Output settings, a disposable prefix and home, and no
Atlas installation.

| Synthetic command | Direct output | CLI preview | Retained file | Exit status, both runs |
| --- | ---: | ---: | ---: | ---: |
| Print 280 query-style records | 6,720 bytes | 595 bytes | 6,720 bytes | 0 |
| Print 280 records with one error on line 140 | 6,060 bytes | 746 bytes | 6,060 bytes | 23 |

The failure included `L140: Error: demo request timed out` and an exact saved
path. Both retained files matched the direct output byte for byte in these
plain-text fixtures. Preview byte counts vary with elapsed time and path length.
Real captures are subject to cleanup, masking, caps, and storage availability.
The measurements cover these examples only.

## Reproduce

Install the built tarball into a clean prefix and use a disposable home and
project. In a shell, assign the tarball’s absolute path to `tarball` before
running the following block.

```sh
demo_dir=$(mktemp -d)
mkdir "$demo_dir/home" "$demo_dir/project"
export HOME="$demo_dir/home" FABER_USER_HOME="$demo_dir/home"
npm install --global --prefix "$demo_dir/install" "$tarball"
cli="$demo_dir/install/bin/faber-output"
cd "$demo_dir/project"

records="for (let n = 1; n <= 280; n++) console.log('record ' + String(n).padStart(3, '0') + ' status=ready')"
failure="for (let n = 1; n <= 280; n++) console.log(n === 140 ? 'Error: demo request timed out' : 'processing record ' + n); process.exitCode = 23"

node -e "$records" > records.direct 2>&1
"$cli" run -- node -e "$records" > records.preview 2>&1
status=0
node -e "$failure" > failure.direct 2>&1 || status=$?
test "$status" -eq 23 || exit 1
status=0
"$cli" run -- node -e "$failure" > failure.preview 2>&1 || status=$?
test "$status" -eq 23 || exit 1

wc -c records.direct records.preview failure.direct failure.preview
grep -E 'saved:|^L140:' records.preview failure.preview
```

Use the exact saved paths shown above with `wc -c` and `cmp` against the
corresponding direct output files. You can also read line 140 of the failed
capture with `sed -n '140p' <saved-path>`.

The [CI package smoke](https://github.com/fabersep/output/actions/workflows/ci.yml)
runs library and CLI tests on Linux and macOS with Node 22 and 24. It also
installs the actual pack and checks explicit runs, failures, signals, optional
setup, diagnostics, and Atlas coexistence with disposable inputs.

## README animation fixture

The animation illustrates a separate passing check. It shows 1,596 lines and
64.0 KB, which come from 65,536 bytes of synthetic output. Timing varies by
machine. The illustration abbreviates the exact saved path.

To reproduce it in a disposable project, save this as `demo.mjs` and define
`"test": "node demo.mjs"` in `package.json` under `scripts`.

```js
const labels = [
  'adds an item to the cart',
  'rejects an empty address',
  'applies the discount once',
  'sends the order email',
  'keeps the stock in sync',
];

for (let index = 0; index < 1596; index++) {
  const line = '✔ ' + (labels[index] ?? 'synthetic check passed');
  const bytes = index < 100 ? 42 : 41;
  process.stdout.write(line.padEnd(line.length + bytes - Buffer.byteLength(line) - 1) + '\n');
}
```

Run `npm_config_loglevel=silent faber-output run -- npm test` from that project.
The PASS line reports the exit status, line count, size, duration, and log path.
