import { describe, expect, it } from "vitest";
import { type Release, findAsset, versionFromTag } from "../src/github.js";

const release: Release = {
    tag_name: "v0.21.0",
    assets: [
        {
            name: "machine-emulator_amd64.deb",
            url: "https://api.github.com/repos/cartesi/machine-emulator/releases/assets/1",
            browser_download_url:
                "https://github.com/cartesi/machine-emulator/releases/download/v0.21.0/machine-emulator_amd64.deb",
            digest: "sha256:5c900060da2db2bfa84cd39cd9cd722988c83c42225f3cac55f2d3157e48f32f",
        },
    ],
};

describe("findAsset", () => {
    it("finds an asset by exact name", () => {
        expect(findAsset(release, "machine-emulator_amd64.deb").url).toContain("/assets/1");
    });

    it("reports what is available when the asset is missing", () => {
        expect(() => findAsset(release, "machine-emulator_arm64.deb")).toThrow(
            /has no asset named 'machine-emulator_arm64.deb'.*machine-emulator_amd64.deb/s,
        );
    });
});

describe("versionFromTag", () => {
    it("drops the v prefix", () => {
        expect(versionFromTag("v0.21.0")).toBe("0.21.0");
        expect(versionFromTag("0.21.0")).toBe("0.21.0");
    });
});
