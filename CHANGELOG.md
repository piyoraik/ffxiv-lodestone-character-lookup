# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `LICENSE` file (MIT) and npm package metadata (keywords, bugs URL,
  `publishConfig.access: public`).
- GitHub Actions CI (Node.js 22 / 24: typecheck, unit tests, `npm pack --dry-run`).
- Tag-driven release workflow using npm Trusted Publishing (OIDC) with
  staged publish (`npm stage publish`); no long-lived npm token.
- Dependabot configuration for npm and GitHub Actions.

### Changed

- `npm test` now runs only the unit tests. The interactive live-Lodestone
  check moved to `npm run test:integration`.
- `prepack` cleans `dist/` before building, so stale build artifacts cannot
  leak into the published tarball.
- Published artifact no longer includes source/declaration maps (the `src/`
  tree they referenced was not part of the tarball).
- User-Agent no longer carries a stale hardcoded version.
