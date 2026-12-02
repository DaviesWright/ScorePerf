# ScoReview Roadmap

Status: skeleton. Created while the configurability audit was held at its prerequisite check.
Placeholders in [brackets] are to be completed by the owner before the audit can run.

## Objective and scope
- Objective: [to be confirmed by sponsor]
- In scope (current stripped-down edition): Leave Management and Performance. [to be confirmed]
- Drift from original brief: [to be recorded]

## Status vs. plan
| Item | Plan | Status (verified against code, not labels) | Evidence (commit / file) |
|---|---|---|---|
| [item] | [date] | [complete / in progress / not started] | [commit hash, path] |

## Decisions made
| Decision | Made by | Date | Options rejected | Rationale |
|---|---|---|---|---|
| [decision] | [name] | [date] | [options] | [rationale] |

## Changes since last update
- [date]: [change]

## Open actions
| Action | Owner | Deadline | Status |
|---|---|---|---|
| [action] | [owner] | [date] | [open / done] |

## Risks, blockers and dependencies
| Item | Type (risk / blocker / dependency / pending approval) | Owner | Impact | Mitigation |
|---|---|---|---|---|
| [item] | [type] | [owner] | [impact] | [mitigation] |

## Stakeholders
| Role | Name | Expectations still unresolved |
|---|---|---|
| Sponsor | [name] | [expectation] |
| Product / HR owner | [name] | [expectation] |
| Engineering owner | [name] | [expectation] |

## Gaps and contradictions
- [gap or conflict between sources, with both sources named]

## Recommended first five actions
1. [action, ranked by urgency and impact]

## Questions for the previous team
1. [specific question]

## Configurability audit
Status: on hold. Prerequisite check result is recorded below.

| Prerequisite | Result | Note |
|---|---|---|
| Source code / repository access | PROVIDED | Repository ScorePerf, branch main-custom |
| Configuration files, templates, UI text, scripts | PROVIDED | Repository access covers them; full scan not yet run |
| Build, deployment targets, target users | MISSING | Partly described in BUILD.md and HANDOVER.md. Not confirmed: deployment targets beyond staging, and which users are end users versus administrators for the stripped-down edition |
| Architecture and dependency documentation | PROVIDED | BUILD.md, docs/HANDOVER.md, docs/STREAMLINED-LEAVE-PERFORMANCE.md, ADRs |

Next step: confirm the MISSING item in writing. Then the audit runs.
