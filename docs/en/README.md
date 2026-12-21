# Errata

**Make Agent errors visible, correctable, and verifiable.**

Errata is a Web plugin for DeepSeek Harness. It combines a conversation map with human review of answers, saved reasoning and tool calls, Chinese summaries and translations, a reviewed error collection, and optional workspace rules for future tasks.

## Install

This repository is public. Use Node.js 24 (minimum 22.19.0). The integration has been verified with DSH 0.2.2-rc.5.

```sh
gh auth login
gh repo clone xiu35909-arch/errata
cd errata
npm run build
dsh plugin --profile desktop add "link:$(pwd)"
```

Restart DSH completely. Use the `web` profile for CLI Web sessions. Keep the linked checkout in place. This version is distributed through the repository, not npm. Version 0.6.0 renamed the plugin and its internal identifiers from TraceFix / `dsh-synapse` to `dsh-errata`. Data under `$DSH_HOME/synapse/` and `dsh-synapse:*` browser keys migrate automatically on first start; re-install the plugin under its new name.

## Review flow

Open a map card, inspect saved reasoning and external tool calls, then mark a source excerpt. Record the issue, evidence, expected behavior and a prevention rule. Confirm and enable rules explicitly. Corrections and retests use native DSH sessions; review the actual output before recording a verdict.

Chinese summaries and translations use the source conversation's model on request. Saved results are reused, and the original remains available for review. Persistent rules provide runtime context; they do not train model weights or guarantee future correctness.

See the [review guide](../human-review.md), [development guide](../development.md), [architecture](../architecture.md), and [MIT license](../../LICENSE).
