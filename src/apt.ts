import { runPrivileged } from "./system.js";

/** Whether `apt-get update` already ran in this job. */
let updated = false;

function aptEnv(): Record<string, string> {
    return { ...process.env, DEBIAN_FRONTEND: "noninteractive" } as Record<string, string>;
}

/**
 * Installs Debian packages, given either as package names or as paths to local
 * `.deb` files.
 *
 * `apt-get install` on a local file resolves the package dependencies that
 * `dpkg -i` would leave broken. The package lists are refreshed once per job:
 * the action installs several packages, and repeating `apt-get update` for each
 * of them would only cost time.
 */
export async function aptInstall(packages: string[]): Promise<void> {
    const env = aptEnv();
    if (!updated) {
        await runPrivileged("apt-get", ["update"], { env });
        updated = true;
    }
    await runPrivileged("apt-get", ["install", "--yes", "--no-install-recommends", ...packages], {
        env,
    });
}
