import * as path from "node:path";
import * as core from "@actions/core";
import * as exec from "@actions/exec";
import { HttpClient } from "@actions/http-client";
import * as io from "@actions/io";
import * as tc from "@actions/tool-cache";
import { CLI_PACKAGE, CLI_TOOL_NAME, NPM_REGISTRY } from "./constants.js";

export interface ResolvedPackage {
    version: string;
    /** Subresource integrity string published by the registry. */
    integrity?: string;
}

interface PackageManifest {
    version?: unknown;
    dist?: { integrity?: unknown; tarball?: unknown };
}

const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Resolves an npm dist-tag (or exact version) into the concrete version that
 * will be installed, so the run is reproducible and reported in the logs.
 */
export async function resolveCliVersion(spec: string): Promise<ResolvedPackage> {
    const http = new HttpClient("cartesi-setup-action", [], { allowRetries: true, maxRetries: 3 });
    const url = `${NPM_REGISTRY}/${CLI_PACKAGE}/${encodeURIComponent(spec)}`;
    const response = await http.get(url, { accept: "application/json" });
    const body = await response.readBody();
    const status = response.message.statusCode ?? 0;

    if (status === 404) {
        throw new Error(`'${CLI_PACKAGE}' has no version or dist-tag matching '${spec}'`);
    }
    if (status < 200 || status >= 300) {
        throw new Error(
            `npm registry request for '${CLI_PACKAGE}@${spec}' failed with status ${status}`,
        );
    }

    const manifest = JSON.parse(body) as PackageManifest;
    const version = manifest.version;
    if (typeof version !== "string" || !EXACT_VERSION.test(version)) {
        throw new Error(`npm registry returned an unexpected version for '${CLI_PACKAGE}@${spec}'`);
    }

    const integrity = manifest.dist?.integrity;
    return {
        version,
        ...(typeof integrity === "string" ? { integrity } : {}),
    };
}

/**
 * Installs the Cartesi CLI into the runner tool cache and puts it on the PATH.
 *
 * The install is scoped to a private prefix instead of a global one, so it
 * needs no elevated privileges and cannot clash with other packages, and
 * lifecycle scripts are disabled to keep dependency install scripts from
 * running arbitrary code on the runner.
 */
export async function installCli(spec: string, tempDir: string): Promise<string> {
    const resolved = await resolveCliVersion(spec);
    core.info(
        `installing ${CLI_PACKAGE}@${resolved.version}${spec === resolved.version ? "" : ` (from '${spec}')`}`,
    );
    if (resolved.integrity) {
        core.info(`npm registry integrity: ${resolved.integrity}`);
    }

    let toolPath = tc.find(CLI_TOOL_NAME, resolved.version);
    if (toolPath) {
        core.info(`found ${CLI_PACKAGE}@${resolved.version} in the tool cache`);
    } else {
        const prefix = path.join(tempDir, "cartesi-cli");
        await io.mkdirP(prefix);
        await exec.exec("npm", [
            "install",
            "--prefix",
            prefix,
            "--no-audit",
            "--no-fund",
            "--omit=dev",
            "--ignore-scripts",
            `${CLI_PACKAGE}@${resolved.version}`,
        ]);
        toolPath = await tc.cacheDir(prefix, CLI_TOOL_NAME, resolved.version);
    }

    const binPath = path.join(toolPath, "node_modules", ".bin");
    core.addPath(binPath);

    // Different CLI generations format `--version` differently (a bare version
    // or `@cartesi/cli/<version> <platform> <node>`), so look for the version
    // inside the output rather than comparing the whole string.
    const reported = await verifyCli(binPath);
    if (!reported.includes(resolved.version)) {
        throw new Error(
            `installed Cartesi CLI reports '${reported}', which does not match the expected version '${resolved.version}'`,
        );
    }

    core.info(`Cartesi CLI ${resolved.version} installed`);
    return resolved.version;
}

async function verifyCli(binPath: string): Promise<string> {
    const result = await exec.getExecOutput(path.join(binPath, "cartesi"), ["--version"], {
        silent: true,
    });
    return result.stdout.trim();
}
