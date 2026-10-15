import * as path from "node:path";
import * as core from "@actions/core";
import { verifyChecksum } from "./checksum.js";
import {
    DEPENDENCIES_LOCK,
    EMULATOR_REPO,
    GUEST_TOOLS_REPO,
    KERNEL_IMAGE_NAME,
    LINUX_IMAGE_REPO,
    LINUX_IMAGES_PATH,
    LINUX_REPO,
    ROOTFS_ASSET,
    ROOTFS_IMAGE_NAME,
} from "./constants.js";
import { findAsset, type GitHubClient } from "./github.js";
import { runPrivileged } from "./system.js";

/**
 * Kernel and rootfs images pinned by an emulator release, as declared in its
 * `dependencies.lock` file.
 */
export interface ImageSpec {
    kernelRepo: { owner: string; repo: string };
    kernelTag: string;
    kernelFilename: string;
    kernelSha256: string;
    rootfsTag: string;
    rootfsSha256: string;
}

const TAG = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/;
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/;
const FILENAME = /^[0-9A-Za-z][0-9A-Za-z._-]*$/;
const SHA256 = /^[0-9a-f]{64}$/;

/** Reads `KEY?=value` / `KEY=value` pairs, ignoring comments and blank lines. */
function parseLockEntries(contents: string): Map<string, string> {
    const entries = new Map<string, string>();
    for (const line of contents.split("\n")) {
        const trimmed = line.trim();
        if (trimmed === "" || trimmed.startsWith("#")) continue;
        const match = /^([A-Z0-9_]+)\??=(.*)$/.exec(trimmed);
        if (match?.[1] !== undefined && match[2] !== undefined) {
            entries.set(match[1], match[2].trim());
        }
    }
    return entries;
}

function required(entries: Map<string, string>, key: string, pattern: RegExp): string {
    const value = entries.get(key);
    if (value === undefined) {
        throw new Error(`${DEPENDENCIES_LOCK} is missing the '${key}' entry`);
    }
    if (!pattern.test(value)) {
        throw new Error(`${DEPENDENCIES_LOCK} has a malformed '${key}' entry: '${value}'`);
    }
    return value;
}

/**
 * Reads the kernel pin. Emulator 0.22 moved the kernel from
 * cartesi/machine-linux-image to cartesi/linux and renamed its entries, so
 * both layouts are recognized to keep older emulator versions installable.
 */
function parseKernel(
    entries: Map<string, string>,
): Pick<ImageSpec, "kernelRepo" | "kernelTag" | "kernelFilename" | "kernelSha256"> {
    if (entries.has("LINUX_TAG")) {
        return {
            kernelRepo: LINUX_REPO,
            kernelTag: required(entries, "LINUX_TAG", TAG),
            kernelFilename: `linux-${required(entries, "LINUX_VERSION", VERSION)}.bin`,
            kernelSha256: required(entries, "LINUX_SHA256", SHA256),
        };
    }
    return {
        kernelRepo: LINUX_IMAGE_REPO,
        kernelTag: required(entries, "MACHINE_LINUX_IMAGE_TAG", TAG),
        kernelFilename: required(entries, "MACHINE_LINUX_IMAGE_FILENAME", FILENAME),
        kernelSha256: required(entries, "MACHINE_LINUX_IMAGE_SHA256", SHA256),
    };
}

/**
 * Extracts the image pins from a `dependencies.lock` file. Every value is
 * validated, since it is later used to build URLs and filesystem paths.
 */
export function parseDependenciesLock(contents: string): ImageSpec {
    const entries = parseLockEntries(contents);
    return {
        ...parseKernel(entries),
        rootfsTag: required(entries, "MACHINE_GUEST_TOOLS_TAG", TAG),
        rootfsSha256: required(entries, "MACHINE_GUEST_TOOLS_ROOTFS_SHA256", SHA256),
    };
}

/** Resolves which images belong to an emulator release. */
export async function resolveImageSpec(gh: GitHubClient, emulatorTag: string): Promise<ImageSpec> {
    const contents = await gh.getRawFile(EMULATOR_REPO, emulatorTag, DEPENDENCIES_LOCK);
    if (contents === null) {
        throw new Error(
            `emulator release ${emulatorTag} does not publish a '${DEPENDENCIES_LOCK}' file, ` +
                "so the matching kernel and rootfs images cannot be determined. " +
                "Use a newer 'machine-version', or set 'machine-images: false'.",
        );
    }
    return parseDependenciesLock(contents);
}

async function fetchImage(
    gh: GitHubClient,
    repo: { owner: string; repo: string },
    tag: string,
    assetName: string,
    expectedSha256: string,
    tempDir: string,
): Promise<string> {
    const release = await gh.getReleaseByTag(repo, tag);
    const asset = findAsset(release, assetName);
    const file = await gh.downloadAsset(asset, path.join(tempDir, assetName));
    await verifyChecksum(file, expectedSha256, `${repo.repo} ${tag} ${assetName}`);
    return file;
}

/**
 * Installs the kernel and rootfs images where the Debian package expects them.
 *
 * On macOS the images come from the Homebrew formulae instead, so this is
 * Linux only.
 */
export async function installImagesLinux(
    gh: GitHubClient,
    emulatorTag: string,
    tempDir: string,
): Promise<string> {
    const spec = await resolveImageSpec(gh, emulatorTag);
    core.info(
        `installing Cartesi Machine images: kernel ${spec.kernelRepo.repo} ${spec.kernelTag} (${spec.kernelFilename}), rootfs ${spec.rootfsTag}`,
    );

    const kernel = await fetchImage(
        gh,
        spec.kernelRepo,
        spec.kernelTag,
        spec.kernelFilename,
        spec.kernelSha256,
        tempDir,
    );
    const rootfs = await fetchImage(
        gh,
        GUEST_TOOLS_REPO,
        spec.rootfsTag,
        ROOTFS_ASSET,
        spec.rootfsSha256,
        tempDir,
    );

    await runPrivileged("mkdir", ["-p", LINUX_IMAGES_PATH]);
    await runPrivileged("install", [
        "-m",
        "0644",
        kernel,
        path.join(LINUX_IMAGES_PATH, KERNEL_IMAGE_NAME),
    ]);
    await runPrivileged("install", [
        "-m",
        "0644",
        rootfs,
        path.join(LINUX_IMAGES_PATH, ROOTFS_IMAGE_NAME),
    ]);

    return LINUX_IMAGES_PATH;
}
