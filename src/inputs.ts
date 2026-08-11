import { LATEST, SKIP } from "./constants.js";

/**
 * Semantic version of an emulator release, with an optional `v` prefix and an
 * optional pre-release label (`0.21.0`, `v0.21.0`, `0.22.0-rc.1`).
 */
const RELEASE_VERSION = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/;

/** An exact npm version or an npm dist-tag such as `alpha` or `latest`. */
const NPM_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?(?:\+[0-9A-Za-z.-]+)?$/;
const NPM_DIST_TAG = /^[a-z][a-z0-9-]{0,63}$/;

/** Lowercase hexadecimal SHA-256 digest. */
const SHA256 = /^[0-9a-f]{64}$/;

/**
 * Inputs come from workflow files that may themselves interpolate untrusted
 * data (pull request titles, branch names, ...). Everything is validated
 * against a strict allowlist before it reaches a command line, a URL or the
 * filesystem.
 */

/** Shared shape of the inputs selecting a GitHub release of a Cartesi tool. */
function parseReleaseVersion(name: string, raw: string, example: string): string | null {
    const value = raw.trim();
    if (value === "" || value.toLowerCase() === SKIP) return null;
    if (value.toLowerCase() === LATEST) return LATEST;
    if (!RELEASE_VERSION.test(value)) {
        throw new Error(
            `invalid '${name}' input '${raw}': expected 'latest', 'none', or a version such as '${example}'`,
        );
    }
    return value.startsWith("v") ? value.slice(1) : value;
}

export function parseMachineVersion(raw: string): string | null {
    return parseReleaseVersion("machine-version", raw, "0.21.0");
}

export function parseXgenext2fsVersion(raw: string): string | null {
    return parseReleaseVersion("xgenext2fs-version", raw, "1.5.6");
}

export function parseCliVersion(raw: string): string | null {
    const value = raw.trim();
    if (value === "" || value.toLowerCase() === SKIP) return null;
    if (!NPM_VERSION.test(value) && !NPM_DIST_TAG.test(value)) {
        throw new Error(
            `invalid 'cli-version' input '${raw}': expected 'none', an npm dist-tag such as 'alpha', or an exact version such as '2.0.0-alpha.35'`,
        );
    }
    return value;
}

export function parseChecksum(raw: string): string | undefined {
    const value = raw.trim().toLowerCase();
    if (value === "") return undefined;
    if (!SHA256.test(value)) {
        throw new Error(
            `invalid 'machine-checksum' input: expected 64 hexadecimal characters (SHA-256)`,
        );
    }
    return value;
}

export function parseBoolean(name: string, raw: string, fallback: boolean): boolean {
    const value = raw.trim().toLowerCase();
    if (value === "") return fallback;
    if (value === "true" || value === "yes" || value === "1") return true;
    if (value === "false" || value === "no" || value === "0") return false;
    throw new Error(`invalid '${name}' input '${raw}': expected 'true' or 'false'`);
}
