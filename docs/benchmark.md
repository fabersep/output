# Benchmarks

This page has two kinds of results:

- **With an AI agent:** how often Claude Code runs the same command, with and without the method Output uses. These runs used Output Hygiene in FaberSEP Atlas, the feature Output was made from.
- **The package itself:** how many bytes the published CLI returns and saves. You can reproduce these results without an agent.

## How often Claude Code runs the same command

![Average number of runs per task, as listed in the table below.](assets/agent-runs.svg)

When an agent cannot see the part it needs, it often runs the command again. We counted how many times it started the long command in each session.

- **Date and versions:** 28 and 29 December 2026, Claude Code with Claude Opus 5.5 at medium effort.
- **Sessions:** eight jobs, two tries each, in two setups. That is 32 sessions.
- **Result:** 47 runs on its own and 26 with the method. Every job was solved in both setups.

| Job | On its own, try 1 and 2 | With Output's method, try 1 and 2 |
| --- | ---: | ---: |
| Fix failing tests, project A | 6, 4 | 2, 2 |
| Fix failing tests, project B | 3, 3 | 2, 2 |
| Fix failing tests, project C | 3, 5 | 2, 2 |
| Fix failing tests, project D (Vitest, two faults) | 4, 4 | 3, 3 |
| Find errors in a synthetic linter's output | 2, 2 | 1, 1 |
| Find errors in real ESLint output | 1, 1 | 1, 1 |
| Answer questions about a JSON export | 2, 5 | 1, 1 |
| Answer questions about a service log | 1, 1 | 1, 1 |
| **Total** | **47** | **26** |

Fixing a test needs at least two runs: one to find the fault and one to check the fix.

### Limits

- The test is small: one agent, one model and two tries per job. Results vary between tries.
- The agent runs have not been repeated with the standalone package. Its instruction text and short result differ in some details.
- There is no cost claim. The bill went up in some jobs and down in others.
- The agent did not always read less text. In the Vitest project it read more with the method, because it searched the saved log.
- A ninth job asked questions about a `git diff`. Claude Code called `git diff` 4 and 6 times on its own, and once in each try with the method. We left it out of the chart and the total, because those calls were quick and each asked for a different part.


## Claude Code and an error in the middle

This is the synthetic linter job from the table above, in detail. It shows what an AI agent does when a long command fails and the errors are in the middle.

- **Date and versions:** 28 December 2026, Claude Code 2.1.353 with Claude Opus 5.5 at medium effort.
- **Command:** a synthetic linter, `npm run lint`, that takes 6 seconds, prints about 146,000 characters and exits 1. It reports 1,897 warnings and 3 errors, at lines 616, 939 and 1382.
- **Task:** name the files with errors, the rule each one breaks, and the number of warnings.
- **Runs:** two for each setup.

| | Claude Code on its own | With Output's method |
| --- | ---: | ---: |
| First result | about 10,000 characters, the start and the end | about 1,400 characters, with all three errors |
| Errors visible in the first result | 0 of 3 | 3 of 3 |
| Path to the full output | no | yes |
| Times the command ran, each try | 2 and 2 | 1 and 1 |
| Errors found in the end | all | all |

The second setup used Output Hygiene in FaberSEP Atlas, the feature Output was made from, before Output became its own package. On 2 January 2027 the published `@fabersep/output@0.1.1` ran the same linter without an agent. It returned 1,468 characters, including the path, and showed the same three error lines. The agent runs have not been repeated with the standalone package.

This is one small example with one agent and one model. Both setups reached the right answer, and the test does not show a lower bill. When a long command succeeds, this version of Claude Code already saves the output to a file, so the gain there is smaller. Other versions can behave differently.

## Standalone package evidence

Measured with the published [`@fabersep/output@0.1.1`](https://www.npmjs.com/package/@fabersep/output/v/0.1.1) from [release commit `1a348cb`](https://github.com/fabersep/output/commit/1a348cbf821514d44adbb905c9540c6f54b80ff5), on macOS 27.3.1 arm64 with Node.js 22.14.0. The install used a disposable home and prefix, default settings, and no agent.

Registry tarball integrity:

```text
sha512-kRz11FickfJm9pSbLtDMt6/te1W/aOaobwTvnjsNyRZEAwX6CfMEJyzmcldr9YJJ4CUpDTDAhVCR/0nBx/j6RQ==
```

## Recorded results

Direct and returned output count stdout plus stderr. Retained bytes count the saved file for each wrapper invocation. The two plain-text fixtures were each run directly and through Output. The retained fixtures matched their direct output byte for byte.

| Invocation | Direct output | Returned output | Retained file | Child exit |
| --- | ---: | ---: | ---: | ---: |
| 280 synthetic records | 6,720 bytes | 601 bytes | 6,720 bytes | 0 |
| 280 lines with an error at line 140 | 6,060 bytes | 752 bytes | 6,060 bytes | 23 |
| Output's own `npm test` at the release commit | — | 200 bytes | 19,323 bytes | 0 |
| Synthetic passing npm check | — | 203 bytes | 65,536 bytes | 0 |

The failed card showed `L140: Error: demo request timed out`. The standalone `npm test` invocation returned a PASS line and saved 423 lines containing 81 passing tests. It ran once through Output. The synthetic check returned a PASS line with 1,596 lines and 64.0 KB.

These are individual observations. Duration and path length can change returned bytes. Real captures can be cleaned, masked, capped, or unavailable. The examples measure CLI and file bytes.

## Reproduce the two text fixtures

Run in a disposable directory with Node.js 22 or 24 and npm. Keep the quoted paths in the same shell session.

```sh
demo_dir=$(mktemp -d)
mkdir "$demo_dir/home" "$demo_dir/project"
export HOME="$demo_dir/home" FABER_USER_HOME="$demo_dir/home"
npm install --global --prefix "$demo_dir/install" @fabersep/output@0.1.1
cli="$demo_dir/install/bin/faber-output"
cd "$demo_dir/project"

records="for (let n = 1; n <= 280; n++) console.log('record ' + String(n).padStart(3, '0') + ' status=ready')"
failure="for (let n = 1; n <= 280; n++) console.log(n === 140 ? 'Error: demo request timed out' : 'processing record ' + n); process.exitCode = 23"

node -e "$records" > records.direct 2>&1
"$cli" run -- node -e "$records" > records.preview 2>&1
exit_code=0
node -e "$failure" > failure.direct 2>&1 || exit_code=$?
test "$exit_code" -eq 23 || exit 1
exit_code=0
"$cli" run -- node -e "$failure" > failure.preview 2>&1 || exit_code=$?
test "$exit_code" -eq 23 || exit 1

records_log=$(sed -n '1s/.*saved: //p' records.preview)
failure_log=$(sed -n '1s/.*saved: //p' failure.preview)
wc -c records.direct records.preview "$records_log" failure.direct failure.preview "$failure_log"
cmp records.direct "$records_log"
cmp failure.direct "$failure_log"
grep -F 'L140: Error: demo request timed out' failure.preview
sed -n '140p' "$failure_log"
```

## Run Output's own tests once

Use the same installed CLI and disposable home. The recorded run used the release source at `v0.1.1`.

```sh
git clone --depth 1 --branch v0.1.1 https://github.com/fabersep/output "$demo_dir/source"
cd "$demo_dir/source"
npm ci
"$cli" run -- npm test > "$demo_dir/test.preview" 2>&1
test_log=$(sed -n '1s/.*log: //p' "$demo_dir/test.preview")
cat "$demo_dir/test.preview"
wc -lc "$test_log"
grep -F '# pass 81' "$test_log"
```

The [CI package smoke workflow](https://github.com/fabersep/output/actions/workflows/ci.yml) tests Linux and macOS with Node.js 22 and 24, including installation of the packed executable.

## Reproduce the synthetic PASS result

![A passing test run prints one PASS line with a path to its saved local output.](assets/output-flow.svg)

The animation shows this synthetic check with an abbreviated path.

In the disposable project, save this as `demo.mjs` and define `"test": "node demo.mjs"` in `package.json` under `scripts`.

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

Run `npm_config_loglevel=silent "$cli" run -- npm test`. The PASS line reports the exit status, line count, size, duration, and log path. The 65,536 retained bytes are from the synthetic script.
