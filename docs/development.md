# Errata development

## Requirements

Use Node.js 24, or at least 22.19.0. Integration checks require DeepSeek Harness; ordinary tests use fixtures.

```sh
npm run build
npm test
```

The build validates JavaScript syntax. There is no generated bundle and no runtime dependency installation step for this checkout.

## Verification

The automated suite covers map behavior, body limits, original-evidence validation, persistent rules, reasoning display and Chinese explanation caching. Optional browser and installed-runtime checks — and their environment variables (`DSH_SYSTEM_PROMPT_PACKAGE`, `DSH_LLM_PACKAGE`, `PLAYWRIGHT_MODULE`, `CHROME_PATH`, `REVIEW_ARTIFACTS`) — are documented in [the review guide](human-review.md).

## GitHub Actions

`main-tests.yml` runs the build and full tests on pushes to `main`. `pr-tests.yml` does the same for pull requests. `browser-tests.yml` runs the optional Playwright browser acceptance (`test/review-browser.mjs`) on pushes, pull requests and manual dispatch, uploading the screenshots as an artifact. This repository has no automatic npm publication workflow.

## Local plugin loading

```sh
dsh plugin --profile desktop add "link:$(pwd)"
```

Restart DSH after backend changes. Use `web` for CLI Web installations. Version 0.6.0 renamed the package and its internal identifiers from `dsh-synapse` to `dsh-errata`; legacy data under `$DSH_HOME/synapse/` and `dsh-synapse:*` browser keys migrate automatically on first start (see the migration section in the README). Re-install the plugin under its new name.
