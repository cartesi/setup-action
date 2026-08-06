import { describe, expect, it } from "vitest";
import { detectPlatform } from "../src/platform.js";

describe("detectPlatform", () => {
    it("maps supported runners to Debian architectures", () => {
        expect(detectPlatform("linux", "x64")).toEqual({ os: "linux", arch: "amd64" });
        expect(detectPlatform("linux", "arm64")).toEqual({ os: "linux", arch: "arm64" });
        expect(detectPlatform("darwin", "arm64")).toEqual({ os: "darwin", arch: "arm64" });
    });

    it("rejects unsupported operating systems", () => {
        expect(() => detectPlatform("win32", "x64")).toThrow(/unsupported operating system/);
    });

    it("rejects unsupported architectures", () => {
        expect(() => detectPlatform("linux", "ia32")).toThrow(/unsupported architecture/);
    });
});
