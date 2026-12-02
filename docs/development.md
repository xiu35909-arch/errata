# TraceFix development

## Requirements

Use Node.js 24, or at least 22.19.0. Integration checks require DeepSeek Harness; ordinary tests use fixtures.

```sh
npm run build
npm test
```

The build validates JavaScript syntax. There is no generated bundle and no runtime dependency installation step for this checkout.

## Verification

The automated suite covers map behavior, body limits, original-evidence validation, persistent rules, reasoning display and Chinese explanation caching. Optional browser and installed-runtime checks are documented in [the review guide](human-review.md).

## GitHub Actions

`main-tests.yml` runs the build and full tests on pushes to `main`. `pr-tests.yml` does the same for pull requests. This private repository has no automatic npm publication workflow.

## Local plugin loading

```sh
dsh plugin --profile desktop add "link:$(pwd)"
```

Restart DSH after backend changes. Use `web` for CLI Web installations. Internal package IDs, routes and storage keys remain stable to preserve existing installations.
