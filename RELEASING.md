# Releasing

Releases of this action follow GitHub's
[immutable releases](https://docs.github.com/en/actions/how-tos/create-and-publish-actions/using-immutable-releases-and-tags-to-manage-your-actions-releases)
model: the exact version tag is frozen by a release, while the major and minor tags float.

| Tag      | Has a GitHub release | Moves            |
| -------- | -------------------- | ---------------- |
| `v1.2.3` | yes — immutable      | never            |
| `v1.2`   | no                   | to the newest `v1.2.x` |
| `v1`     | no                   | to the newest `v1.x.y` |

Consumers write `uses: cartesi/setup-action@v1` and follow the floating tag, or pin `v1.2.3` (or a
commit SHA) when they want an exact version.

## Cutting a release

1. Make sure `main` is green and `dist/` is committed and current.
2. Tag the commit and push the tag:

   ```sh
   git tag v1.2.3
   git push origin v1.2.3
   ```

That is the whole manual part. The [`Release`](.github/workflows/release.yml) workflow then:

1. rebuilds the bundle and fails if `dist/` does not match `src/` at that commit;
2. runs lint, typecheck and the unit tests;
3. creates the GitHub release for `v1.2.3`, which locks the tag to that commit and generates a
   release attestation;
4. force-moves `v1` and `v1.2` to the same commit, without attaching a release to them.

Pre-release tags such as `v1.2.3-rc.1` are published as pre-releases and do **not** move `v1` or
`v1.2`.

## Why a tag push rather than `release: published`

Events generated with the built-in `GITHUB_TOKEN` do not trigger further workflow runs. If a
workflow created the release itself, a second workflow listening on `release: published` would never
fire and the floating tags would quietly stop being updated. Pushing the tag by hand is a
human-authored event, so the workflow runs without needing a personal access token.

## Repository requirements

- **Immutable releases must be enabled** for the repository. See
  [Preventing changes to your releases](https://docs.github.com/en/repositories/releasing-projects-on-github/preventing-changes-to-your-releases).
- The workflow needs `contents: write`, which it requests for itself; no PAT and no repository
  secret is involved.

## Things immutability changes

- A published release's tag cannot be moved or deleted while the release exists.
- Deleting a release frees the tag name only in appearance: **it cannot be reused**. A botched
  `v1.2.3` is followed by `v1.2.4`, never by a re-cut `v1.2.3`.
- Tools that force-push release tags — such as `JasonEtco/build-and-tag-action`, which GitHub's
  older guidance recommends — are incompatible with this model. That is why `dist/` is committed to
  the repository and verified by CI instead of being built into the tag at release time.

## Publishing to the Marketplace

Marketplace publication is a checkbox on the release form; `action.yml` already carries the required
`name`, `description` and `branding` fields. It is optional and unrelated to the tagging flow.
