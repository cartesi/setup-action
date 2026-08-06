/**
 * Every remote location this action is allowed to talk to is hard-coded here.
 *
 * None of these are configurable through action inputs on purpose: a workflow
 * input must never be able to redirect an installation to a third-party host.
 */

/** Repository publishing the Cartesi Machine emulator Debian packages. */
export const EMULATOR_REPO = { owner: "cartesi", repo: "machine-emulator" } as const;

/** Repository publishing the Cartesi Machine kernel image. */
export const LINUX_IMAGE_REPO = { owner: "cartesi", repo: "machine-linux-image" } as const;

/** Repository publishing the Cartesi Machine rootfs image. */
export const GUEST_TOOLS_REPO = { owner: "cartesi", repo: "machine-guest-tools" } as const;

/** Homebrew tap holding the macOS formulae. */
export const HOMEBREW_TAP = "cartesi/tap";

/** Formula installing the emulator together with the kernel and rootfs images. */
export const HOMEBREW_FORMULA_FULL = "cartesi/tap/cartesi-machine";

/** Formula installing only the emulator. */
export const HOMEBREW_FORMULA_EMULATOR = "cartesi/tap/cartesi-machine-emulator";

/** Image formulae the `cartesi-machine` formula pulls in. */
export const HOMEBREW_FORMULA_KERNEL_IMAGE = "cartesi/tap/cartesi-machine-linux-image";
export const HOMEBREW_FORMULA_ROOTFS_IMAGE = "cartesi/tap/cartesi-machine-rootfs-image";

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
