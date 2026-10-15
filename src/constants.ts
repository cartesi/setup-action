/**
 * Every remote location this action is allowed to talk to is hard-coded here.
 *
 * None of these are configurable through action inputs on purpose: a workflow
 * input must never be able to redirect an installation to a third-party host.
 */

/** Repository publishing the Cartesi Machine emulator Debian packages. */
export const EMULATOR_REPO = { owner: "cartesi", repo: "machine-emulator" } as const;

/** Repository publishing the Cartesi Machine kernel image up to emulator 0.21. */
export const LINUX_IMAGE_REPO = { owner: "cartesi", repo: "machine-linux-image" } as const;

/** Repository publishing the Cartesi Machine kernel image from emulator 0.22 on. */
export const LINUX_REPO = { owner: "cartesi", repo: "linux" } as const;

/** Repository publishing the Cartesi Machine rootfs image. */
export const GUEST_TOOLS_REPO = { owner: "cartesi", repo: "machine-guest-tools" } as const;

/** Repository publishing the `xgenext2fs` Debian packages. */
export const GENEXT2FS_REPO = { owner: "cartesi", repo: "genext2fs" } as const;

/** Homebrew tap holding the macOS formulae. */
export const HOMEBREW_TAP = "cartesi/tap";

/** Formula installing the emulator together with the kernel and rootfs images. */
export const HOMEBREW_FORMULA_FULL = "cartesi/tap/cartesi-machine";

/** Formula installing only the emulator. */
export const HOMEBREW_FORMULA_EMULATOR = "cartesi/tap/cartesi-machine-emulator";

/** Image formulae the `cartesi-machine` formula pulls in. */
export const HOMEBREW_FORMULA_KERNEL_IMAGE = "cartesi/tap/cartesi-machine-linux-image";
export const HOMEBREW_FORMULA_ROOTFS_IMAGE = "cartesi/tap/cartesi-machine-rootfs-image";

/** Formula installing `xgenext2fs`. */
export const HOMEBREW_FORMULA_XGENEXT2FS = "cartesi/tap/xgenext2fs";

/**
 * Image used to register QEMU emulators with the kernel's binfmt_misc, the
 * same image `docker/setup-qemu-action` uses.
 *
 * Pinned to a known stable release tag and its digest, rather than `:latest`,
 * so the image `docker run` pulls is reproducible and verified the same way
 * every other download in this action is. Update deliberately by resolving
 * the new tag's digest (e.g. `docker buildx imagetools inspect
 * tonistiigi/binfmt:<tag>`) rather than by re-pointing at `:latest`.
 */
export const BINFMT_IMAGE =
    "docker.io/tonistiigi/binfmt:qemu-v10.2.3@sha256:400a4873b838d1b89194d982c45e5fb3cda4593fbfd7e08a02e76b03b21166f0";

/**
 * Architecture registered by the QEMU setup step. The Cartesi Machine is a
 * RISC-V guest, so riscv64 is the only foreign architecture `cartesi build`
 * or `docker buildx` ever need emulated; registering the rest of what
 * `binfmt_misc --install all` offers would just cost startup time for no
 * benefit.
 */
export const QEMU_ARCH = "riscv64";

/** npm package distributing the Cartesi CLI. */
export const CLI_PACKAGE = "@cartesi/cli";

/** npm registry used to resolve dist-tags. Overridable only by npm's own config. */
export const NPM_REGISTRY = "https://registry.npmjs.org";

/** Name under which the CLI is stored in the runner tool cache. */
export const CLI_TOOL_NAME = "cartesi-cli";

/** File in the emulator repository pinning the image versions of a release. */
export const DEPENDENCIES_LOCK = "dependencies.lock";

/** Rootfs asset name inside a machine-guest-tools release. */
export const ROOTFS_ASSET = "rootfs-tools.ext2";

/** Filenames the emulator looks for inside CARTESI_IMAGES_PATH. */
export const KERNEL_IMAGE_NAME = "linux.bin";
export const ROOTFS_IMAGE_NAME = "rootfs.ext2";

/** Where the Debian package expects the images to live. */
export const LINUX_IMAGES_PATH = "/usr/share/cartesi-machine/images";

/** Sentinel input value meaning "do not install this tool". */
export const SKIP = "none";

/** Input value meaning "resolve the most recent release". */
export const LATEST = "latest";
