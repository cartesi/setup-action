import * as os from "node:os";
import * as path from "node:path";
import * as core from "@actions/core";
import * as io from "@actions/io";
import { installCli } from "./cli.js";
import { GitHubClient } from "./github.js";
import {
    parseBoolean,
    parseChecksum,
    parseCliVersion,
    parseMachineVersion,
    parseXgenext2fsVersion,
} from "./inputs.js";
import { installMachine } from "./machine.js";
import { detectPlatform } from "./platform.js";
import { setupQemu } from "./qemu.js";
import { installXgenext2fs } from "./xgenext2fs.js";

/** Directory for downloads, cleaned up by the runner at the end of the job. */
async function makeTempDir(): Promise<string> {
    const base = process.env.RUNNER_TEMP || os.tmpdir();
    const dir = path.join(base, "cartesi-setup-action");
    await io.mkdirP(dir);
    return dir;
}

export async function run(): Promise<void> {
    const platform = detectPlatform();
    core.info(`runner platform: ${platform.os}/${platform.arch}`);

    const machineVersion = parseMachineVersion(core.getInput("machine-version"));
    const xgenext2fsVersion = parseXgenext2fsVersion(core.getInput("xgenext2fs-version"));
    const cliVersion = parseCliVersion(core.getInput("cli-version"));
    const machineImages = parseBoolean("machine-images", core.getInput("machine-images"), true);
    const checksum = parseChecksum(core.getInput("machine-checksum"));
    const setupQemuFlag = parseBoolean("setup-qemu", core.getInput("setup-qemu"), true);
    const token = core.getInput("github-token");

    if (token) {
        core.setSecret(token);
    }
    if (checksum && platform.os !== "linux") {
        core.warning(
            "'machine-checksum' only applies to the Debian package installed on Linux; ignoring it on macOS",
        );
    }

    const tempDir = await makeTempDir();
    const github = new GitHubClient(token || undefined);

    if (setupQemuFlag) {
        await core.group("Set up QEMU", async () => {
            await setupQemu(platform);
        });
    } else {
        core.info("skipping QEMU setup ('setup-qemu: false')");
    }

    if (machineVersion) {
        await core.group("Install Cartesi Machine", async () => {
            const installation = await installMachine(github, platform, {
                version: machineVersion,
                images: machineImages,
                checksum,
                tempDir,
            });
            core.setOutput("machine-version", installation.version);
            core.setOutput("images-path", installation.imagesPath);
            core.exportVariable("CARTESI_IMAGES_PATH", installation.imagesPath);
        });
    } else {
        core.info("skipping the Cartesi Machine installation ('machine-version: none')");
        core.setOutput("machine-version", "");
        core.setOutput("images-path", "");
    }

    if (xgenext2fsVersion) {
        await core.group("Install xgenext2fs", async () => {
            const version = await installXgenext2fs(github, platform, {
                version: xgenext2fsVersion,
                tempDir,
            });
            core.setOutput("xgenext2fs-version", version);
        });
    } else {
        core.info("skipping the xgenext2fs installation ('xgenext2fs-version: none')");
        core.setOutput("xgenext2fs-version", "");
    }

    if (cliVersion) {
        await core.group("Install Cartesi CLI", async () => {
            core.setOutput("cli-version", await installCli(cliVersion, tempDir));
        });
    } else {
        core.info("skipping the Cartesi CLI installation ('cli-version: none')");
        core.setOutput("cli-version", "");
    }
}

async function main(): Promise<void> {
    try {
        await run();
    } catch (error) {
        core.setFailed(error instanceof Error ? error.message : String(error));
    }
}

void main();
