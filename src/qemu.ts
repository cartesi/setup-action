import * as core from "@actions/core";
import * as exec from "@actions/exec";
import { BINFMT_IMAGE, QEMU_ARCH } from "./constants.js";
import type { Platform } from "./platform.js";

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
}
