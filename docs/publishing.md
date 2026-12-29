# Publishing Huzkar Grid

For maintainers: how to put the project on GitHub, publish it to npm, and release new versions.

## Before the first publish

Put your name in `LICENSE` and in the `author` field of `package.json`.

Check that everything passes:

```bash
npm install
npm run typecheck
npm test
npm run build
```

## 1. Put it on GitHub

Create an empty repository named `huzkar-grid-opensource` on https://github.com/new
(no README, no licence: the project already has them). Then, in the project folder:

```bash
git init
git add .
git commit -m "Huzkar Grid 0.1.0"
git branch -M main
git remote add origin https://github.com/alihuzaifa2112006/huzkar-grid-opensource.git
git push -u origin main
```

The workflow in `.github/workflows/ci.yml` now runs the type check, the tests and the build
on every push and pull request.

### The demo site on GitHub Pages

In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
The workflow `.github/workflows/pages.yml` then publishes the demo to
`https://alihuzaifa2112006.github.io/huzkar-grid-opensource/` on every push to `main`.

## 2. Publish to npm

Create an account on https://www.npmjs.com/signup if you do not have one, then:

```bash
npm login
npm publish --access public
```

`npm publish` first runs the type check, the tests and the build (`prepublishOnly`), then
uploads only `dist/`, `README.md`, `LICENSE` and `CHANGELOG.md`.

To see what would be uploaded without publishing:

```bash
npm pack --dry-run
```

Turn on two-factor authentication for your npm account (**Account → Two-factor
authentication**) before you publish. npm then asks you to confirm each publish with a
one-time code or in the browser.

A published version is permanent: `0.1.0` can never be uploaded again with different
contents. If something is wrong, fix it and publish `0.1.1`.

## 3. Release a new version

1. Describe the changes in `CHANGELOG.md`.
2. Update `VERSION` in `src/index.ts` to the new number.
3. Bump the version, which also makes a commit and a tag:

   ```bash
   npm version patch   # 0.1.0 -> 0.1.1  (fixes)
   npm version minor   # 0.1.0 -> 0.2.0  (new features)
   npm version major   # 0.1.0 -> 1.0.0  (breaking changes)
   ```

4. Push and publish:

   ```bash
   git push --follow-tags
   npm publish
   ```

### Publishing from GitHub instead

`.github/workflows/publish.yml` publishes to npm when you create a GitHub release. It uses
npm **trusted publishing**: npm checks that the publish comes from this repository's workflow,
so no npm token is created or stored. (npm is ending direct publishing with tokens that skip
two-factor authentication, so a token in a repository secret is no longer the way to do this.)

The package has to exist on npm before you can set this up, so the first version is always
published from your computer (step 2).

One-time setup on npmjs.com:

1. Open the package, then **Settings → Trusted Publisher** and choose **GitHub Actions**.
2. Fill in:

   | Field | Value |
   |---|---|
   | Organization or user | `alihuzaifa2112006` |
   | Repository | `huzkar-grid-opensource` |
   | Workflow filename | `publish.yml` |
   | Environment name | leave empty |

3. Under **Allowed actions**, also allow `npm publish`. Staged publishing is always allowed;
   without this the workflow's `npm publish` is refused.
4. Do this when you are about to release: a new trusted publisher must complete its first
   successful publish within 2 days, otherwise it expires and has to be created again.
5. Recommended once it works: **Settings → Publishing access →
   Require two-factor authentication and disallow tokens**.

For each release after that:

1. `npm version patch` (or `minor` / `major`), then `git push --follow-tags`.
2. On GitHub, create a release for the new tag.

The workflow runs the type check, the tests and the build, then publishes. npm adds a
provenance statement to the package automatically, which shows it was built from this repository.

If the workflow fails with "Unable to authenticate", check that the workflow filename on
npmjs.com is exactly `publish.yml` and that the repository and user names match.

## Checklist for a release

- [ ] `npm run typecheck`, `npm test` and `npm run build` pass
- [ ] The demo (`npm run dev`) works in light and dark theme
- [ ] `CHANGELOG.md` is updated
- [ ] `VERSION` in `src/index.ts` matches `package.json`
