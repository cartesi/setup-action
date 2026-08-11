import * as core from "@actions/core";
import * as exec from "@actions/exec";
import { HOMEBREW_TAP } from "./constants.js";
import { output } from "./system.js";

/** Environment that keeps Homebrew quiet and non-interactive on CI. */
const BREW_ENV: Record<string, string> = {
    HOMEBREW_NO_ANALYTICS: "1",
    HOMEBREW_NO_ENV_HINTS: "1",
    HOMEBREW_NO_INSTALL_CLEANUP: "1",
    HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK: "1",
};

export function brewEnv(): Record<string, string> {
    return { ...process.env, ...BREW_ENV } as Record<string, string>;
}

export async function brewPrefix(): Promise<string> {
    return output("brew", ["--prefix"]);
}

/**
 * Marks a single formula of the tap as trusted.
 *
 * Homebrew refuses to load formulae from third-party taps until they are
 * trusted, and naming one on the install command line only covers that formula,
 * not the tap formulae it depends on. Trust is granted per formula rather than
 * for the whole tap, so it does not extend to formulae the tap may add later.
 *
 * Homebrew versions without the trust concept fail this command, which is
 * harmless: `brew install` stays the real gate either way.
 */
async function trustFormula(formula: string, env: Record<string, string>): Promise<void> {
    const exitCode = await exec.exec("brew", ["trust", "--formula", formula], {
        env,
        ignoreReturnCode: true,
    });
    if (exitCode !== 0) {
        core.debug(
            `'brew trust --formula ${formula}' exited with ${exitCode}; ` +
                "assuming this Homebrew does not require tap trust",
        );
    }
}

/**
 * Installs a formula of the Cartesi tap.
 *
 * `trusted` lists every tap formula that has to be loaded, which is more than
 * the installed one whenever that formula is a metapackage: Homebrew refuses to
 * load the tap formulae a trusted formula depends on unless they are trusted
 * too. It defaults to the installed formula alone.
 */
export async function installFormula(
    formula: string,
    trusted: string[] = [formula],
): Promise<void> {
    const env = brewEnv();
    await exec.exec("brew", ["tap", HOMEBREW_TAP], { env });
    for (const dependency of trusted) {
        await trustFormula(dependency, env);
    }
    await exec.exec("brew", ["install", formula], { env });
}
