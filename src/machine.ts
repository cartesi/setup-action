import * as path from "node:path";
import * as core from "@actions/core";
import { aptInstall } from "./apt.js";
import { brewPrefix, installFormula } from "./brew.js";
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
import { output } from "./system.js";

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
    await verifyChecksum(debFile, expected, `${assetName} of ${tag}`, "machine-checksum");

    // The package depends on lua5.4, lua-lpeg, libslirp0 and libgomp1, which
    // `apt-get` pulls in.
    await aptInstall([debFile]);

    const imagesPath = options.images
        ? await installImagesLinux(gh, tag, options.tempDir)
        : LINUX_IMAGES_PATH;

    await assertInstalledVersion(version);
    return { version, imagesPath };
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

    // `cartesi-machine` is a metapackage, so trusting it alone is not enough:
    // Homebrew refuses to load the tap formulae it depends on.
    const trusted = options.images
        ? [
              HOMEBREW_FORMULA_FULL,
              HOMEBREW_FORMULA_EMULATOR,
              HOMEBREW_FORMULA_KERNEL_IMAGE,
              HOMEBREW_FORMULA_ROOTFS_IMAGE,
          ]
        : [HOMEBREW_FORMULA_EMULATOR];
    await installFormula(formula, trusted);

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
