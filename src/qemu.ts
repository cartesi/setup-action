import { access } from "node:fs/promises";
import * as core from "@actions/core";
import * as exec from "@actions/exec";
import { BINFMT_IMAGE, QEMU_ARCH } from "./constants.js";
import type { Platform } from "./platform.js";

/**
 * Where the kernel exposes a registered handler once `--install` succeeds.
 * Checked directly after running the installer, because that tool's process
 * exits 0 even when it fails to register anything (it only logs the error).
 */
const BINFMT_ENTRY = `/proc/sys/fs/binfmt_misc/qemu-${QEMU_ARCH}`;

async function binfmtRegistered(): Promise<boolean> {
    try {
        await access(BINFMT_ENTRY);
        return true;
    } catch {
        return false;
    }
}

/**
 * Registers the QEMU emulator for `QEMU_ARCH` with the kernel's binfmt_misc
 * via the same `tonistiigi/binfmt` image `docker/setup-qemu-action` uses,
 * enabling `docker buildx` / `cartesi build` to run RISC-V Cartesi Machine
 * images on the runner's native architecture.
 *
 * binfmt_misc is a Linux kernel facility, so there is nothing to register on
 * macOS.
 */
export async function setupQemu(platform: Platform): Promise<void> {
    if (platform.os !== "linux") {
        core.info(
            `skipping QEMU setup: only supported on Linux runners (this runner is ${platform.os})`,
        );
        return;
    }

    core.info(`registering the ${QEMU_ARCH} QEMU emulator via ${BINFMT_IMAGE}`);
    await exec.exec("docker", [
        "run",
        "--rm",
        "--privileged",
        BINFMT_IMAGE,
        "--install",
        QEMU_ARCH,
    ]);

    if (!(await binfmtRegistered())) {
        throw new Error(
            `the ${QEMU_ARCH} QEMU emulator was not registered: ${BINFMT_ENTRY} does not exist ` +
                "after running the installer. This runner's kernel may not support binfmt_misc " +
                "registration from a container. Set 'setup-qemu: false' to skip this step.",
        );
    }
    core.info(`${QEMU_ARCH} QEMU emulator registered`);
}
