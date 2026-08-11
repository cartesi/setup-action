import * as core from "@actions/core";
import { HttpClient } from "@actions/http-client";
import * as tc from "@actions/tool-cache";

export interface ReleaseAsset {
    name: string;
    /** API URL of the asset, usable with an authorization header. */
    url: string;
    /** Anonymous download URL, used when no token is available. */
    browser_download_url: string;
    /** `sha256:<hex>` digest published by GitHub, when available. */
    digest?: string | null;
}

export interface Release {
    tag_name: string;
    assets: ReleaseAsset[];
    draft?: boolean;
}

export interface Repo {
    owner: string;
    repo: string;
}

const USER_AGENT = "cartesi-setup-action";

/**
 * Minimal read-only GitHub REST client.
 *
 * The token, when provided, is only ever sent to the configured GitHub API
 * host and is never written to logs or passed to a subprocess.
 */
export class GitHubClient {
    private readonly http: HttpClient;
    private readonly token: string | undefined;

    /**
     * The Cartesi releases live on github.com, so the public API is always the
     * host to talk to. On GitHub Enterprise Server the job token belongs to the
     * enterprise instance, and sending it to github.com would leak it; it is
     * dropped instead, leaving anonymous requests.
     */
    private readonly apiUrl = "https://api.github.com";

    constructor(token?: string) {
        this.http = new HttpClient(USER_AGENT, [], {
            allowRetries: true,
            maxRetries: 3,
        });

        const apiHost = process.env.GITHUB_API_URL;
        if (token && apiHost && new URL(apiHost).host !== "api.github.com") {
            core.warning(
                `this job runs against ${new URL(apiHost).host}, so its token is not sent to ` +
                    "api.github.com; release lookups are performed anonymously and may hit rate limits.",
            );
            this.token = undefined;
        } else {
            this.token = token;
        }
    }

    private headers(accept: string): Record<string, string> {
        const headers: Record<string, string> = {
            accept,
            "x-github-api-version": "2022-11-28",
        };
        if (this.token) {
            headers.authorization = `Bearer ${this.token}`;
        }
        return headers;
    }

    private async getJson<T>(path: string, notFoundMessage: string): Promise<T> {
        const url = `${this.apiUrl}${path}`;
        const response = await this.http.get(url, this.headers("application/vnd.github+json"));
        const body = await response.readBody();
        const status = response.message.statusCode ?? 0;

        if (status === 404) {
            throw new Error(notFoundMessage);
        }
        if (status === 403 || status === 429) {
            throw new Error(
                `GitHub API rate limit reached while requesting ${path}. ` +
                    "Pass a token through the 'github-token' input to raise the limit.",
            );
        }
        if (status < 200 || status >= 300) {
            throw new Error(`GitHub API request to ${path} failed with status ${status}`);
        }
        return JSON.parse(body) as T;
    }

    async getLatestRelease({ owner, repo }: Repo): Promise<Release> {
        return this.getJson<Release>(
            `/repos/${owner}/${repo}/releases/latest`,
            `no published release found for ${owner}/${repo}`,
        );
    }

    /**
     * Most recent release of a repository, pre-releases included.
     *
     * `/releases/latest` skips pre-releases and answers 404 on a repository
     * that only publishes them, so the release list is used instead. The API
     * returns it newest first; drafts are skipped since they have no published
     * assets to download.
     */
    async getNewestRelease({ owner, repo }: Repo): Promise<Release> {
        const releases = await this.getJson<Release[]>(
            `/repos/${owner}/${repo}/releases?per_page=20`,
            `no releases found for ${owner}/${repo}`,
        );
        const release = releases.find((candidate) => !candidate.draft);
        if (!release) {
            throw new Error(`no published release found for ${owner}/${repo}`);
        }
        return release;
    }

    async getReleaseByTag({ owner, repo }: Repo, tag: string): Promise<Release> {
        return this.getJson<Release>(
            `/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(tag)}`,
            `release '${tag}' not found in ${owner}/${repo}`,
        );
    }

    /** Reads a text file from a repository at a given ref, or null when absent. */
    async getRawFile({ owner, repo }: Repo, ref: string, path: string): Promise<string | null> {
        const url = `${this.apiUrl}/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`;
        const response = await this.http.get(url, this.headers("application/vnd.github.raw"));
        const body = await response.readBody();
        const status = response.message.statusCode ?? 0;

        if (status === 404) return null;
        if (status < 200 || status >= 300) {
            throw new Error(
                `failed to read ${path} from ${owner}/${repo}@${ref}: status ${status}`,
            );
        }
        return body;
    }

    /** Downloads a release asset to `dest`, authenticating when a token is set. */
    async downloadAsset(asset: ReleaseAsset, dest: string): Promise<string> {
        core.info(`downloading ${asset.name}`);
        if (this.token) {
            return tc.downloadTool(asset.url, dest, `Bearer ${this.token}`, {
                accept: "application/octet-stream",
            });
        }
        return tc.downloadTool(asset.browser_download_url, dest);
    }
}

/** Finds an asset by exact name, listing what is available when it is missing. */
export function findAsset(release: Release, name: string): ReleaseAsset {
    const asset = release.assets.find((candidate) => candidate.name === name);
    if (!asset) {
        const available = release.assets.map((candidate) => candidate.name).join(", ");
        throw new Error(
            `release ${release.tag_name} has no asset named '${name}' (available: ${available || "none"})`,
        );
    }
    return asset;
}

/** Strips the leading `v` of a release tag. */
export function versionFromTag(tag: string): string {
    return tag.startsWith("v") ? tag.slice(1) : tag;
}
