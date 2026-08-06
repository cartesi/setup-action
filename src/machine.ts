import * as path from "node:path";
import * as core from "@actions/core";
import * as exec from "@actions/exec";
import { parseAssetDigest, verifyChecksum } from "./checksum.js";
import {
    EMULATOR_REPO,
    HOMEBREW_FORMULA_EMULATOR,
    HOMEBREW_FORMULA_FULL,
    HOMEBREW_FORMULA_KERNEL_IMAGE,
    HOMEBREW_FORMULA_ROOTFS_IMAGE,
    HOMEBREW_TAP,
    LATEST,
    LINUX_IMAGES_PATH,
} from "./constants.js";
import { findAsset, type GitHubClient, versionFromTag } from "./github.js";
import { installImagesLinux } from "./images.js";
import type { Platform } from "./platform.js";
import { output, runPrivileged } from "./system.js";

export interface MachineOptions {
    /** `latest` or an exact version without the `v` prefix. */
    version: string;
    images: boolean;
    /** Optional pinned SHA-256 of the Debian package. */
    checksum?: string | undefined;
    tempDir: string;
}

export interface MachineInstallation {
    version: string;
    imagesPath: string;
}

/** Environment that keeps Homebrew quiet and non-interactive on CI. */
const BREW_ENV: Record<string, string> = {
    HOMEBREW_NO_ANALYTICS: "1",
    HOMEBREW_NO_ENV_HINTS: "1",
    HOMEBREW_NO_INSTALL_CLEANUP: "1",
    HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK: "1",
};

/** Reads the version reported by an installed `cartesi-machine`. */
export async function installedVersion(): Promise<string | undefined> {
    try {
        const json = await output("cartesi-machine", ["--version-json"]);
        const parsed = JSON.parse(json) as { version?: unknown };
        return typeof parsed.version === "string" ? parsed.version : undefined;
    } catch {
        return undefined;
    }
}

async function installLinux(
    gh: GitHubClient,
    platform: Platform,
    options: MachineOptions,
): Promise<MachineInstallation> {
    const release =
        options.version === LATEST
            ? await gh.getLatestRelease(EMULATOR_REPO)
            : await gh.getReleaseByTag(EMULATOR_REPO, `v${options.version}`);

    const tag = release.tag_name;
    const version = versionFromTag(tag);
    core.info(`installing Cartesi Machine emulator ${version} (${platform.arch})`);

    const assetName = `machine-emulator_${platform.arch}.deb`;
    const asset = findAsset(release, assetName);
    const debFile = await gh.downloadAsset(asset, path.join(options.tempDir, assetName));

    // A checksum supplied by the workflow wins over the one published by the
    // API, so a workflow can pin a package independently of the release data.
    const expected = options.checksum ?? parseAssetDigest(asset.digest);
    await verifyChecksum(debFile, expected, `${assetName} of ${tag}`);

    const env = { ...process.env, DEBIAN_FRONTEND: "noninteractive" } as Record<string, string>;
    await runPrivileged("apt-get", ["update"], { env });
    // `apt-get install` on a local file resolves the package dependencies
    // (lua5.4, lua-lpeg, libslirp0, libgomp1) that `dpkg -i` would leave broken.
    await runPrivileged("apt-get", ["install", "--yes", "--no-install-recommends", debFile], {
        env,
    });

    const imagesPath = options.images
        ? await installImagesLinux(gh, tag, options.tempDir)
        : LINUX_IMAGES_PATH;

    await assertInstalledVersion(version);
    return { version, imagesPath };
}

async function brewPrefix(): Promise<string> {
    return output("brew", ["--prefix"]);
}

/**
 * Marks a single formula of the tap as trusted.
 *
 * Homebrew refuses to load formulae from third-party taps until they are
 * trusted, and naming one on the install command line only covers that formula,
 * not the tap formulae it depends on. Trust is granted per formula rather than
 * for the whole tap, so it does not extend to formulae the tap may add later.
 *
 * Homebrew versions without the trust concept fail this command, which is
 * harmless: `brew install` stays the real gate either way.
 */
async function trustFormula(formula: string, env: Record<string, string>): Promise<void> {
    const exitCode = await exec.exec("brew", ["trust", "--formula", formula], {
        env,
        ignoreReturnCode: true,
    });
    if (exitCode !== 0) {
        core.debug(
            `'brew trust --formula ${formula}' exited with ${exitCode}; ` +
                "assuming this Homebrew does not require tap trust",
        );
    }
}

async function installDarwin(
    platform: Platform,
    options: MachineOptions,
): Promise<MachineInstallation> {
    if (platform.arch === "amd64") {
        core.warning(
            "the cartesi/tap formulae publish bottles for Apple Silicon only; " +
                "on an Intel macOS runner Homebrew builds the emulator from source, which is slow.",
        );
    }

    const formula = options.images ? HOMEBREW_FORMULA_FULL : HOMEBREW_FORMULA_EMULATOR;
    core.info(`installing Cartesi Machine emulator from Homebrew formula ${formula}`);

    const env = { ...process.env, ...BREW_ENV } as Record<string, string>;
    await exec.exec("brew", ["tap", HOMEBREW_TAP], { env });

    // `cartesi-machine` is a metapackage, so trusting it alone is not enough:
    // Homebrew refuses to load the tap formulae it depends on.
    const formulae = options.images
        ? [
              HOMEBREW_FORMULA_FULL,
              HOMEBREW_FORMULA_EMULATOR,
              HOMEBREW_FORMULA_KERNEL_IMAGE,
              HOMEBREW_FORMULA_ROOTFS_IMAGE,
          ]
        : [HOMEBREW_FORMULA_EMULATOR];
    for (const trusted of formulae) {
        await trustFormula(trusted, env);
    }

    await exec.exec("brew", ["install", formula], { env });

    const version = await installedVersion();
    if (!version) {
        throw new Error("'cartesi-machine' is not runnable after the Homebrew installation");
    }
    if (options.version !== LATEST && version !== options.version) {
        throw new Error(
            `Homebrew tap '${HOMEBREW_TAP}' currently provides Cartesi Machine ${version}, ` +
                `but 'machine-version: ${options.version}' was requested. ` +
                "Homebrew formulae are not versioned, so only the version in the tap can be " +
                "installed on macOS. Use 'machine-version: latest' or run this job on Linux.",
        );
    }

    return { version, imagesPath: path.join(await brewPrefix(), "etc", "cartesi", "images") };
}

/** Fails when the installed emulator does not match the resolved release. */
async function assertInstalledVersion(expected: string): Promise<void> {
    const actual = await installedVersion();
    if (!actual) {
        throw new Error("'cartesi-machine' is not runnable after the installation");
    }
    if (actual !== expected) {
        core.warning(
            `installed Cartesi Machine reports version ${actual}, expected ${expected} from the release tag`,
        );
    }
}

/** Installs the Cartesi Machine emulator, and optionally its images. */
export async function installMachine(
    gh: GitHubClient,
    platform: Platform,
    options: MachineOptions,
): Promise<MachineInstallation> {
    const installation =
        platform.os === "linux"
            ? await installLinux(gh, platform, options)
            : await installDarwin(platform, options);

    core.info(`Cartesi Machine ${installation.version} installed`);
    return installation;
}
