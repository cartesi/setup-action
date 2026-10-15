import { describe, expect, it } from "vitest";
import { LINUX_IMAGE_REPO, LINUX_REPO } from "../src/constants.js";
import { parseDependenciesLock } from "../src/images.js";

// Layout used up to emulator 0.21.
const LOCK = `# External artifacts used by tests and documentation.
# Values are literal release tags and SHA-256 checksums.

MACHINE_GUEST_TOOLS_TAG?=v0.18.0
MACHINE_GUEST_TOOLS_ROOTFS_SHA256?=6c159937485c99f695021c4f2ea2a57bdadcf4e4bce8e71af5bee3bb9552802e
MACHINE_GUEST_TOOLS_DEB_SHA256?=204d4260defd68e11b957ae1f1b511b6c2c74345c918748be06f592733b72dcd

MACHINE_LINUX_IMAGE_TAG?=v0.21.0
MACHINE_LINUX_IMAGE_FILENAME?=linux-6.5.13-ctsi-2-v0.21.0.bin
MACHINE_LINUX_IMAGE_SHA256?=5c900060da2db2bfa84cd39cd9cd722988c83c42225f3cac55f2d3157e48f32f
`;

// Layout used from emulator 0.22 on, with the kernel published by cartesi/linux.
const LOCK_0_22 = `# External artifacts used by tests and documentation.
# Values are literal release tags and SHA-256 checksums. Make command-line
# assignments override these defaults.

MACHINE_GUEST_TOOLS_TAG?=v0.18.0
MACHINE_GUEST_TOOLS_ROOTFS_SHA256?=6c159937485c99f695021c4f2ea2a57bdadcf4e4bce8e71af5bee3bb9552802e
MACHINE_GUEST_TOOLS_DEB_SHA256?=204d4260defd68e11b957ae1f1b511b6c2c74345c918748be06f592733b72dcd
MACHINE_GUEST_TOOLS_TARBALL_SHA256?=fec7fad82c21e5831f2f6871686f776b0e4981af9131dcb9620f2607a0084405

LINUX_TAG?=v6.18.56-ctsi-1
LINUX_VERSION?=6.18.56-ctsi-1
LINUX_SHA256?=ad12ad141e639fb7b8ce0477dfbb7aa7a4d178222b06e0ce9b335a1c5230f0e1
`;

describe("parseDependenciesLock", () => {
    it("extracts the pinned image versions", () => {
        expect(parseDependenciesLock(LOCK)).toEqual({
            kernelRepo: LINUX_IMAGE_REPO,
            kernelTag: "v0.21.0",
            kernelFilename: "linux-6.5.13-ctsi-2-v0.21.0.bin",
            kernelSha256: "5c900060da2db2bfa84cd39cd9cd722988c83c42225f3cac55f2d3157e48f32f",
            rootfsTag: "v0.18.0",
            rootfsSha256: "6c159937485c99f695021c4f2ea2a57bdadcf4e4bce8e71af5bee3bb9552802e",
        });
    });

    it("reads the cartesi/linux kernel pin of emulator 0.22", () => {
        expect(parseDependenciesLock(LOCK_0_22)).toEqual({
            kernelRepo: LINUX_REPO,
            kernelTag: "v6.18.56-ctsi-1",
            kernelFilename: "linux-6.18.56-ctsi-1.bin",
            kernelSha256: "ad12ad141e639fb7b8ce0477dfbb7aa7a4d178222b06e0ce9b335a1c5230f0e1",
            rootfsTag: "v0.18.0",
            rootfsSha256: "6c159937485c99f695021c4f2ea2a57bdadcf4e4bce8e71af5bee3bb9552802e",
        });
    });

    it("fails when an entry of the cartesi/linux kernel pin is missing", () => {
        const withoutVersion = LOCK_0_22.split("\n")
            .filter((line) => !line.startsWith("LINUX_VERSION"))
            .join("\n");
        expect(() => parseDependenciesLock(withoutVersion)).toThrow(
            /missing the 'LINUX_VERSION' entry/,
        );
    });

    it("rejects a kernel version that could escape the images directory", () => {
        const tampered = LOCK_0_22.replace(
            "LINUX_VERSION?=6.18.56-ctsi-1",
            "LINUX_VERSION?=../../../etc/cron.d/payload",
        );
        expect(() => parseDependenciesLock(tampered)).toThrow(/malformed/);
    });

    it("fails when an entry is missing", () => {
        const withoutKernel = LOCK.split("\n")
            .filter((line) => !line.startsWith("MACHINE_LINUX_IMAGE_SHA256"))
            .join("\n");
        expect(() => parseDependenciesLock(withoutKernel)).toThrow(
            /missing the 'MACHINE_LINUX_IMAGE_SHA256' entry/,
        );
    });

    it("rejects a filename that could escape the images directory", () => {
        const tampered = LOCK.replace(
            "linux-6.5.13-ctsi-2-v0.21.0.bin",
            "../../../etc/cron.d/payload",
        );
        expect(() => parseDependenciesLock(tampered)).toThrow(/malformed/);
    });

    it("rejects a checksum that is not a SHA-256", () => {
        const tampered = LOCK.replace(
            "5c900060da2db2bfa84cd39cd9cd722988c83c42225f3cac55f2d3157e48f32f",
            "not-a-checksum",
        );
        expect(() => parseDependenciesLock(tampered)).toThrow(/malformed/);
    });
});
