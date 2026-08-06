import * as exec from "@actions/exec";

/** True when the action already runs as root, as in most container jobs. */
export function isRoot(): boolean {
    return typeof process.getuid === "function" && process.getuid() === 0;
}

/**
 * Runs a command with root privileges.
 *
 * `sudo -n` never prompts, so a runner without passwordless sudo fails fast
 * with a readable error instead of hanging on a password prompt. Arguments are
 * passed as an array and never interpolated into a shell string.
 */
export async function runPrivileged(
    command: string,
    args: string[],
    options: exec.ExecOptions = {},
): Promise<void> {
    if (isRoot()) {
        await exec.exec(command, args, options);
        return;
    }

    const exitCode = await exec.exec("sudo", ["-n", command, ...args], {
        ...options,
        ignoreReturnCode: true,
    });
    if (exitCode !== 0) {
        throw new Error(
            `command '${command}' failed with exit code ${exitCode}. ` +
                "Installing system packages requires root or passwordless sudo on the runner.",
        );
    }
}

/** Runs a command and returns its trimmed standard output. */
export async function output(
    command: string,
    args: string[],
    options: exec.ExecOptions = {},
): Promise<string> {
    const result = await exec.getExecOutput(command, args, { silent: true, ...options });
    return result.stdout.trim();
}
