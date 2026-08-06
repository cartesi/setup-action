# setup-action

GitHub Action that installs the [Cartesi Machine](https://github.com/cartesi/machine-emulator)
emulator and the [Cartesi CLI](https://github.com/cartesi/cli) on CI runners, so workflows can
build, run and test Cartesi applications.

Works on Linux and macOS runners, on both x86_64 and arm64.

## Usage

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: cartesi/setup-action@v1
      - run: cartesi-machine --version
      - run: cartesi --version
```

By default this installs:

- the latest Cartesi Machine emulator release, together with the kernel and rootfs images pinned
  by that release, so `cartesi-machine` can boot a machine right away;
- the Cartesi CLI from the `alpha` npm dist-tag.

### Pinning versions

```yaml
- uses: cartesi/setup-action@v1
  with:
    machine-version: 0.21.0
    cli-version: 2.0.0-alpha.35
```

### Installing only one of the tools

```yaml
- uses: cartesi/setup-action@v1
  with:
    machine-version: none # only the CLI
```

### Skipping the machine images

The images are around 100 MB. If the job only needs the emulator binary and libraries — to build
against `libcartesi`, or to run a machine from a snapshot the job provides itself — they can be
skipped:

```yaml
- uses: cartesi/setup-action@v1
  with:
    machine-images: false
```

## Inputs

| Input              | Default          | Description                                                                                                            |
| ------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `machine-version`  | `latest`         | Emulator version: `latest`, an exact version such as `0.21.0` (a leading `v` is accepted), or `none` to skip.           |
| `machine-images`   | `true`           | Also install the kernel (`linux.bin`) and rootfs (`rootfs.ext2`) images pinned by the emulator release.                 |
| `machine-checksum` | —                | Expected SHA-256 of the emulator Debian package. When set, the download must match it. Linux only.                      |
| `cli-version`      | `alpha`          | CLI version: an npm dist-tag such as `alpha` or `latest`, an exact version such as `2.0.0-alpha.35`, or `none` to skip. |
| `github-token`     | `${{ github.token }}` | Token used for GitHub API reads (release lookup and asset download). Only needs `contents: read`.                  |

## Outputs

| Output            | Description                                                                |
| ----------------- | -------------------------------------------------------------------------- |
| `machine-version` | Resolved emulator version, for example `0.21.0`. Empty when not installed.  |
| `cli-version`     | Resolved CLI version, for example `2.0.0-alpha.35`. Empty when not installed. |
| `images-path`     | Directory holding the machine images.                                       |

The action also exports `CARTESI_IMAGES_PATH` to the job environment, pointing at the directory
where the images live.

## How each tool is installed

| | Linux | macOS |
| --- | --- | --- |
| Emulator | `machine-emulator_<arch>.deb` from the [machine-emulator releases](https://github.com/cartesi/machine-emulator/releases), installed with `apt-get` so its runtime dependencies (`lua5.4`, `lua-lpeg`, `libslirp0`, `libgomp1`) are resolved | `brew install cartesi/tap/cartesi-machine` from the [`cartesi/tap`](https://github.com/cartesi/homebrew-tap) Homebrew tap |
| Images | Downloaded from the `machine-linux-image` and `machine-guest-tools` releases pinned in the emulator release's `dependencies.lock`, installed into `/usr/share/cartesi-machine/images` | Pulled in by the `cartesi-machine` formula |
| CLI | `@cartesi/cli` from npm, installed into the runner tool cache and added to the `PATH` | same |

### macOS and pinned emulator versions

Homebrew formulae are not versioned: the tap always provides one version of the Cartesi Machine.
On macOS, `machine-version` is therefore verified rather than selected — if the tap does not
provide the requested version, the action fails with an explanatory message. Use
`machine-version: latest` on macOS, or pin versions in a Linux job.

The `cartesi/tap` formulae currently ship bottles for Apple Silicon only. On an Intel macOS runner
Homebrew falls back to building the emulator from source, which is slow; the action warns when it
detects that case.

### Docker

The Cartesi CLI drives Docker for most of its commands (`cartesi build`, `cartesi run`). This
action does not install or configure Docker — GitHub-hosted Linux runners already provide it, and
macOS runners do not. Add a Docker setup step to the job if the workflow needs one.

## Security

- The action only ever downloads from a fixed set of hardcoded sources: the `cartesi/machine-emulator`,
  `cartesi/machine-linux-image` and `cartesi/machine-guest-tools` GitHub releases, the `cartesi/tap`
  Homebrew tap, and the npm registry. No input can redirect an installation to another host.
- Every downloaded file is checked against a SHA-256 digest: the digest published by the GitHub
  releases API for the Debian package, and the digests pinned in the emulator release's
  `dependencies.lock` for the images. A workflow can pin the Debian package itself with
  `machine-checksum`. When no digest is available, the action logs the digest it computed and warns
  instead of accepting the file silently.
- Every input is validated against a strict pattern before use, and external commands are invoked
  with argument arrays, never through a shell.
- The CLI is installed into a private prefix with `--ignore-scripts`, so npm lifecycle scripts from
  the dependency tree do not run on the runner, and no elevated privileges are needed.
- Root is used only for `apt-get` and for copying the images into `/usr/share/cartesi-machine/images`.

See [SECURITY.md](SECURITY.md) for how to report a vulnerability.

## Development

```sh
npm ci
npm test        # unit tests
npm run all     # format, typecheck, test and bundle
```

`dist/index.js` is the bundle the runner executes and is committed to the repository. Rebuild it
with `npm run build` and commit the result; CI fails when it is out of date.

See [RELEASING.md](RELEASING.md) for how versions are tagged and published.

## License

Apache-2.0. See [LICENSE](LICENSE).
