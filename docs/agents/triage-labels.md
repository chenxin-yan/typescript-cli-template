# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

CI creates these labels: `ci.yml`'s `labels` job creates or resets each one, with its colour and description, on every push to `main`, never on a pull request, using `GITHUB_TOKEN` with `issues: write` only. The list in the job is the single source of truth: a colour or description edited by hand is reset on the next push. Labels not on the list are never changed or deleted. To change the vocabulary, edit the "Label in our tracker" column and the job's list together.
