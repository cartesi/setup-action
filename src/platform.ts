export type OsName = "linux" | "darwin";

/** Architecture naming used by the emulator Debian packages. */
export type DebArch = "amd64" | "arm64";

export interface Platform {
    os: OsName;
    arch: DebArch;
}

/**
 * Detects the runner platform, failing loudly on anything this action cannot
 * install onto (Windows, 32-bit, and other exotic architectures).
 */
export function detectPlatform(
    platform: NodeJS.Platform = process.platform,
    arch: string = process.arch,
): Platform {
    if (platform !== "linux" && platform !== "darwin") {
        throw new Error(
            `unsupported operating system '${platform}': this action supports Linux and macOS runners`,
        );
    }

    const debArch = arch === "x64" ? "amd64" : arch === "arm64" ? "arm64" : undefined;
    if (!debArch) {
        throw new Error(
            `unsupported architecture '${arch}': this action supports x64 (amd64) and arm64`,
        );
    }

    return { os: platform, arch: debArch };
}
