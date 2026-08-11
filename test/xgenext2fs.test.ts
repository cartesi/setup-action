import { describe, expect, it } from "vitest";
import { parseVersionOutput } from "../src/xgenext2fs.js";

describe("parseVersionOutput", () => {
    it("reads the version out of the banner", () => {
        expect(parseVersionOutput("xgenext2fs 1.5.6")).toBe("1.5.6");
        expect(parseVersionOutput("xgenext2fs 1.5.6\n")).toBe("1.5.6");
    });

    it("ignores output that is not the banner", () => {
        expect(parseVersionOutput("")).toBeUndefined();
        expect(parseVersionOutput("genext2fs 1.5.6")).toBeUndefined();
    });
});
