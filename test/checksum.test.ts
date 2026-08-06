import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseAssetDigest, sha256File, verifyChecksum } from "../src/checksum.js";

const WRONG_DIGEST = "0000000000000000000000000000000000000000000000000000000000000000";

async function fileWith(contents: string): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "cartesi-setup-test-"));
    const file = join(dir, "artifact.bin");
    await writeFile(file, contents);
    return file;
}

describe("parseAssetDigest", () => {
    it("accepts the sha256 digests published by GitHub", () => {
        const hex = "5c900060da2db2bfa84cd39cd9cd722988c83c42225f3cac55f2d3157e48f32f";
        expect(parseAssetDigest(`sha256:${hex}`)).toBe(hex);
        expect(parseAssetDigest(`sha256:${hex.toUpperCase()}`)).toBe(hex);
    });

    it("ignores missing or unknown digests", () => {
        expect(parseAssetDigest(null)).toBeUndefined();
        expect(parseAssetDigest(undefined)).toBeUndefined();
        expect(parseAssetDigest("md5:d41d8cd98f00b204e9800998ecf8427e")).toBeUndefined();
        expect(parseAssetDigest("sha256:short")).toBeUndefined();
    });
});

describe("verifyChecksum", () => {
    it("accepts a matching digest", async () => {
        const file = await fileWith("cartesi");
        const digest = await sha256File(file);
        await expect(verifyChecksum(file, digest, "test artifact")).resolves.toBe(digest);
        await expect(verifyChecksum(file, digest.toUpperCase(), "test artifact")).resolves.toBe(
            digest,
        );
    });

    it("fails on a mismatch", async () => {
        const file = await fileWith("cartesi");
        await expect(verifyChecksum(file, WRONG_DIGEST, "test artifact")).rejects.toThrow(
            /checksum mismatch/,
        );
    });

    it("returns the computed digest when nothing is published", async () => {
        const file = await fileWith("cartesi");
        await expect(verifyChecksum(file, undefined, "test artifact")).resolves.toMatch(
            /^[0-9a-f]{64}$/,
        );
    });
});
