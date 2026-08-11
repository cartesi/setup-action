import * as path from "node:path";
import * as core from "@actions/core";
import { aptInstall } from "./apt.js";
import { installFormula } from "./brew.js";
import { parseAssetDigest, verifyChecksum } from "./checksum.js";
import { GENEXT2FS_REPO, HOMEBREW_FORMULA_XGENEXT2FS, HOMEBREW_TAP, LATEST } from "./constants.js";
import { findAsset, type GitHubClient, versionFromTag } from "./github.js";
import type { Platform } from "./platform.js";
import { output } from "./system.js";

export interface Xgenext2fsOptions {
    /** `latest` or an exact version without the `v` prefix. */
    version: string;
    tempDir: string;
}

/** Extracts the version from the `xgenext2fs <version>` line `--version` prints. */
export function parseVersionOutput(reported: string): string | undefined {
    return /^xgenext2fs\s+(\S+)$/.exec(reported.trim())?.[1];
}

/** Reads the version reported by an installed `xgenext2fs`. */
export async function installedVersion(): Promise<string | undefined> {
    try {
        return parseVersionOutput(await output("xgenext2fs", ["--version"]));
    } catch {
        return undefined;
    }
}

async function installLinux(
    gh: GitHubClient,
    platform: Platform,
    options: Xgenext2fsOptions,
): Promise<string> {
    // The genext2fs releases are published as pre-releases, so the newest one
    // has to be looked up in the release list rather than through
    // `/releases/latest`.
    const release =
        options.version === LATEST
            ? await gh.getNewestRelease(GENEXT2FS_REPO)
            : await gh.getReleaseByTag(GENEXT2FS_REPO, `v${options.version}`);

    const tag = release.tag_name;
    const version = versionFromTag(tag);
    core.info(`installing xgenext2fs ${version} (${platform.arch})`);

    const assetName = `xgenext2fs_${platform.arch}.deb`;
    const asset = findAsset(release, assetName);
    const debFile = await gh.downloadAsset(asset, path.join(options.tempDir, assetName));
    await verifyChecksum(debFile, parseAssetDigest(asset.digest), `${assetName} of ${tag}`);

    // The package depends on libarchive13, which `apt-get` pulls in.
    await aptInstall([debFile]);

    const actual = await installedVersion();
    if (!actual) {
        throw new Error("'xgenext2fs' is not runnable after the installation");
    }
    if (actual !== version) {
        core.warning(
            `installed xgenext2fs reports version ${actual}, expected ${version} from the release tag`,
        );
    }
    return version;
}

async function installDarwin(platform: Platform, options: Xgenext2fsOptions): Promise<string> {
    if (platform.arch === "amd64") {
        core.warning(
            "the cartesi/tap formulae publish bottles for Apple Silicon only; " +
                "on an Intel macOS runner Homebrew builds xgenext2fs from source, which is slow.",
        );
    }

    core.info(`installing xgenext2fs from Homebrew formula ${HOMEBREW_FORMULA_XGENEXT2FS}`);
    await installFormula(HOMEBREW_FORMULA_XGENEXT2FS);

    const version = await installedVersion();
    if (!version) {
        throw new Error("'xgenext2fs' is not runnable after the Homebrew installation");
    }
    if (options.version !== LATEST && version !== options.version) {
        throw new Error(
            `Homebrew tap '${HOMEBREW_TAP}' currently provides xgenext2fs ${version}, ` +
                `but 'xgenext2fs-version: ${options.version}' was requested. ` +
                "Homebrew formulae are not versioned, so only the version in the tap can be " +
                "installed on macOS. Use 'xgenext2fs-version: latest' or run this job on Linux.",
        );
    }
    return version;
}

/**
 * Installs `xgenext2fs`, the ext2 filesystem generator used to build the
 * rootfs images a Cartesi Machine boots from.
 */
export async function installXgenext2fs(
    gh: GitHubClient,
    platform: Platform,
    options: Xgenext2fsOptions,
): Promise<string> {
    const version =
        platform.os === "linux"
            ? await installLinux(gh, platform, options)
            : await installDarwin(platform, options);

    core.info(`xgenext2fs ${version} installed`);
    return version;
}
