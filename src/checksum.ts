import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import * as core from "@actions/core";

/** Computes the SHA-256 of a file without loading it into memory. */
export async function sha256File(file: string): Promise<string> {
    const hash = createHash("sha256");
    await pipeline(createReadStream(file), hash);
    return hash.digest("hex");
}

/**
 * Normalizes the `digest` field returned by the GitHub releases API
 * (`sha256:<hex>`) into a bare hex digest, ignoring other algorithms.
 */
export function parseAssetDigest(digest: string | null | undefined): string | undefined {
    if (!digest) return undefined;
    const match = /^sha256:([0-9a-f]{64})$/i.exec(digest.trim());
    return match?.[1]?.toLowerCase();
}

/**
 * Verifies a downloaded file against an expected digest.
 *
 * When no digest is known the file is not silently accepted: the computed
 * digest is printed instead, so it can be pinned through `pinInput` when the
 * download has an input for it.
 */
export async function verifyChecksum(
    file: string,
    expected: string | undefined,
    description: string,
    pinInput?: string,
): Promise<string> {
    const actual = await sha256File(file);
    if (!expected) {
        core.warning(
            `no published checksum available for ${description}; downloaded file has SHA-256 ${actual}.` +
                (pinInput
                    ? ` Pin it with the '${pinInput}' input to make future runs verifiable.`
                    : ""),
        );
        return actual;
    }
    if (actual !== expected.toLowerCase()) {
        throw new Error(
            `checksum mismatch for ${description}: expected ${expected.toLowerCase()}, got ${actual}`,
        );
    }
    core.info(`verified SHA-256 of ${description}: ${actual}`);
    return actual;
}
