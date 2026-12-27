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

## What's in the map and the error collection

- Answer cards with a review record show a "质检 N" badge; confirmed errors without a passing retest show "待复测".
- The canvas toolbar filters by review state (all / flagged / unresolved), and the error collection has keyword search, a status filter, and a one-line summary (confirmed, rules enabled, retests passed, still open).
- New records can start from optional rule templates (unit/scope, tool/fact, missing constraint, format); every field stays editable.
- After a correction result arrives, "接着发起回归验证" moves straight into a retest for the same record.
- With a tool record expanded, "生成中文解读" explains that call (name, key arguments, result or error) through the source conversation's model, with an optional full Chinese rendering; the original text stays the evidence.
- The card inspector lists heuristic "可疑点" hints — a failed tool call the answer never mentions (or still claims success), claims of having searched or cited external material with no web/MCP tool call in the turn, and claims of having run or read local content with no local tool call. "以此标错" opens the review form prefilled with a candidate quote and issue; hints are suggestions to verify, never saved on their own.
- Export the collection as JSON for backup or sharing; import brings records back as drafts with rules disabled and skips duplicates. "导出复盘 Markdown" writes a readable report of the whole collection.
- The Chinese reading cache is stored next to the error collection in `<collection>.reasoning.json`; older in-file caches are migrated on the next save.

## Boundaries

- Rules are injected as runtime context: they do not train model weights, do not guarantee future correctness, and do consume context length.
- A retest is a single-turn check; it does not replay the original file environment, tool side effects or permissions, and one pass does not prove an overall accuracy gain.
- Only recorded answers, tool inputs/outputs and verifiable decisions are reviewed; internal model computation is not claimed to be revealed.
- Native forks created outside Errata are not linked to their parent thread; Windows is untested.

See the [review guide](../human-review.md), [development guide](../development.md), [architecture](../architecture.md), [Chinese guide](../zh-CN/README.md), and [MIT license](../../LICENSE).
