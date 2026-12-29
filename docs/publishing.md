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

Create an empty repository named `huzkar-grid-opensource-` on https://github.com/new
(no README, no licence: the project already has them). Then, in the project folder:

```bash
git init
git add .
git commit -m "Huzkar Grid 0.1.0"
git branch -M main
git remote add origin https://github.com/alihuzaifa2112006/huzkar-grid-opensource-.git
git push -u origin main
```

The workflow in `.github/workflows/ci.yml` now runs the type check, the tests and the build
on every push and pull request.

### The demo site on GitHub Pages

In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
The workflow `.github/workflows/pages.yml` then publishes the demo to
`https://alihuzaifa2112006.github.io/huzkar-grid-opensource-/` on every push to `main`.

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

npm will ask for a one-time code if your account uses two-factor authentication
(recommended).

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

`.github/workflows/publish.yml` publishes to npm when you create a GitHub release.
To use it:

1. On npmjs.com: **Access Tokens → Generate New Token → Granular Access Token** with
   read and write access to the `huzkar-grid` package.
2. On GitHub: **Settings → Secrets and variables → Actions → New repository secret**,
   name `NPM_TOKEN`, value the token.
3. After `npm version ...` and `git push --follow-tags`, create a release for the new tag on
   GitHub. The workflow builds, tests and publishes.

## Checklist for a release

- [ ] `npm run typecheck`, `npm test` and `npm run build` pass
- [ ] The demo (`npm run dev`) works in light and dark theme
- [ ] `CHANGELOG.md` is updated
- [ ] `VERSION` in `src/index.ts` matches `package.json`
