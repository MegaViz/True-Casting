# Admin panel audit

Date: 2026-11-29. Covers the mobile app, the company and talent web dashboards, the API, and the admin panel used by founders and CEOs. Every statement was checked against the code, not the older docs.

## Summary

The panel was a good **operations** tool (verify, moderate, refund, price) and a poor **leadership** tool. It could answer "what is in my queue?" but not "are people coming back?", "where do we lose them?", "which features matter?", "is the platform working?" or "who on my staff did what?".

Three root causes explained most of the gaps:

1. **Usage was never recorded.** The only trace of activity was `lastSeenAt`, overwritten on every visit. DAU, MAU, retention and cohorts were impossible to compute.
2. **Controls existed without a screen.** Commit `fe37576` removed six working admin pages (audit log, job queues, app config, banners, catalog, offensive terms). Their APIs kept running, so maintenance mode or a forced app update could only be changed with a hand-written API call.
3. **Failures were invisible.** Server errors, failed jobs and staff sign-ins went to process logs only.

All items marked **Done** below are implemented in this change. The rest are ranked in "What is left".

## Before you deploy

| Step | Why |
| --- | --- |
| Run the two new migrations (`20261209000100`, `20261209000200`) before the new API and worker start | They add `member_activity_days`, `error_events` and one index. They only add; nothing is changed or dropped. They have **not** been run on the shared database |
| Confirm the database runs in UTC | Prisma sends and reads times as UTC. Any other server time zone shifts every timestamp by its offset. System health now shows a critical alert if it is not UTC |
| Expect empty engagement and retention at first | Measuring starts on deploy day. Earlier usage was not recorded, and the screens say so instead of showing 0% |
| Review the privacy policy | One row per member, day and client (web, mobile) is now stored for 400 days and deleted with the account. The policy lists device and log information but not this history |

## Priority 1: blocks decisions or hides risk

| # | Gap | Business impact | What exists now | Status |
| --- | --- | --- | --- | --- |
| 1 | No usage or engagement data | Cannot tell growth from churn | Daily activity per member and client; DAU, WAU, MAU, stickiness, lapsed members, last-seen split, web against mobile, app versions and push opt-in | Done |
| 2 | No retention | Cannot judge product-market fit or what marketing spend is worth | 12 weekly sign-up cohorts for talent and for companies; weeks that cannot be measured stay blank | Done |
| 3 | No real funnels. The existing "application funnel" mixes events of different people | Cannot see where sign-ups are lost | Talent: signed up → onboarded → verified → applied → shortlisted → selected. Company: signed up → verified → posted → unlocked → paid. Plus the onboarding step people stop at, and sign-in code success | Done |
| 4 | Revenue was one gross figure (GST included) | Growth, margin and cash risk could not be read | Net revenue, MRR, churn, refunds, checkout success and failure reasons, first-time and repeat payers, paid conversion, top companies, unspent credits owed to companies | Done |
| 5 | No marketplace health | Cannot balance supply and demand | Fill rate, posts with applicants, time to first applicant, company response rate, chat reply and refund rate, invitation and negotiation acceptance, agreed deal value, supply and demand per category, live posts nobody applied to | Done |
| 6 | Audit log had an API but no screen | No accountability for refunds, credits, pricing or personal data access | Audit & events: filter by person, action, date, record or request; before and after values; CSV export | Done |
| 7 | Staff sign-ins were not recorded | An account takeover would leave no trace | Sign-ins, failed sign-ins and replayed session tokens are in the append-only audit log, with IP and device | Done |
| 8 | Server errors and failed jobs invisible | Outages were found by customers | Errors grouped by cause with counts, first and last seen and request id; resolve, and automatic reopen. Personal data is removed before storage | Done |
| 9 | No system health | A stopped worker silently stops emails, refunds and expiry | Database, Redis, worker heartbeat, outbox delay, stuck uploads, delivery results and cost, providers, schedules, queues with retry | Done |
| 10 | No controls for maintenance, forced update or feature switches | Slow or impossible response in an incident | App controls for web and mobile | Done |
| 11 | Nothing told leadership what needs attention | Problems were found by looking | Leadership alerts on the dashboard: 17 rules (worker stopped, payments failing, minor-safety reports, overdue reviews, failed staff sign-ins and others), most severe first | Done |

## Priority 2: blind spots and missing detail

| # | Gap | What exists now | Status |
| --- | --- | --- | --- |
| 12 | No feature adoption | 25 features with users, share of active accounts and change; unused ones are marked | Done |
| 13 | No view of one member's behaviour. The record showed the last 20 rows of a few tables | Activity tab on every member: visits, applications, posts, chats (counts only), credits, payments, reports, verification, support, consents. Filterable, paged, audited | Done |
| 14 | No staff performance | Operations: backlog, oldest item, median and slowest 10% per queue, on-time rate, decisions and personal data views per staff member | Done |
| 15 | No view of what the platform did by itself | Platform events of the last 7 days, without payloads | Done |
| 16 | Post performance hidden from staff | Views, applications, shortlists, selections, auditions, unlocks and invitations on each post | Done |
| 17 | Drafts and completed posts unreachable | Two more tabs in Listings | Done |
| 18 | Accounts waiting for deletion unreachable (legal deadline) | Filters for scheduled and completed deletions, plus an alert | Done |
| 19 | Banners, catalog, disclosure texts, rate benchmarks and offensive terms had no screen | Screens restored | Done |
| 20 | Sign-in code cost and success unmeasured | Requested, verified and wrong codes per day | Done |

## Defects found and fixed on the way

| Defect | Effect |
| --- | --- |
| Dashboard revenue counted orders by creation date, analytics and billing by payment date | The same month showed different revenue on two screens. Payment date is now used everywhere |
| Dashboard printed revenue in paise when last month had none | "24,73,044 new" instead of ₹24,730 |
| Clearing a setting in app config wrote a null into a required column | Removing a minimum app version would have failed |
| The restored app config form stored every switch, not only the changed one | Saving once would have frozen environment defaults, for example purchases off for good |
| Banner images could not be opened by staff | The preview in the banner editor would always have failed |
| Analytics said "computed overnight" | It is computed every 15 minutes |

## What already existed and works

| Area | Coverage |
| --- | --- |
| Dashboard | Totals, month against month, queues, latest sign-ups, revenue target |
| Verifications | Companies, talent identity, minors and guardians, representative ID, 24-hour target, audited documents |
| Listings | Approve, reject, remove, complimentary feature |
| Reports | Priority queue, decrypted context (audited), warn, suspend, block |
| Users | Search, filters, full record, suspend, block, reactivate, sign out everywhere, CSV |
| Payments | Orders, refunds with credit notes, invoices, credit log, adjustments, CSV |
| Pricing | Packs, plans, promotions, unlock tiers, monthly target |
| Support | Inbox, assignment, appeals, priority for paid plans |
| Team | Invitations, custom roles by section, forced two-factor sign-in, deactivation |
| Analytics | Sign-up, campaign and revenue trends, selection rate by city, metric explorer |
| Security | Append-only audit log enforced by the database, 30-minute idle sign-out, permissions checked by the API |

## Visibility by feature

Where a feature is used (M mobile, W web) and what leadership could see before and can see now.

| Feature | Used on | Before | Now |
| --- | --- | --- | --- |
| Sign-up, onboarding | M, W | Counts | Counts, funnel, step drop-off |
| Phone codes, Google sign-in | M, W | None | Code funnel; switch on or off. Google share is not shown |
| Identity and guardian verification | M, W | Queue | Queue, speed, rejection rate |
| Posts (collab and casting) | M, W | Queue | Queue, fill rate, time to applicant, per-post performance |
| Feed, search, listing views | M, W | None | Views. Search terms are not recorded |
| Applications, auditions, negotiation | M, W | Counts | Response times, outcomes, adoption |
| Invitations | M, W | None | Sent, accepted, adoption |
| Shortlists | M, W | None | Adoption |
| Chat and agreed terms | M, W | Reported threads only | Reply and refund rate, deal value, contact sharing. Contents stay private |
| Credits, packs, promotions | W (M opens web) | Orders | Net revenue, adoption, unspent credits |
| Subscriptions | W | Active count | MRR, churn, past due, cancelling |
| Company teams | M, W | Membership on a record | Adoption |
| Notifications | M, W | None | Delivery results and cost for 24 hours. Open rate is not measured |
| Support, appeals | M, W | Inbox | Inbox, speed, adoption |
| Blocks, reports | M, W | Reports | Reports, reasons, blocks, resolution speed |
| Account deletion | M, W | None | Requests, pending list, alert |
| Data export request | M, W | None | Platform event |
| Devices, versions, push | M | Sessions on a record | Version split, push opt-in, forced update |
| Banners | M (collab and casting feeds) | None | Editor. Three of five placements are stored but no client renders them |

## What is left, by business impact

None of these block decisions today. Each needs a product decision, a mobile release or a paid service.

| # | Gap | Impact | Why it is not in this change | Size |
| --- | --- | --- | --- | --- |
| 1 | Acquisition source (campaign, referrer, install source) | High: cannot compute cost per sign-up or compare channels | Needs consent wording and capture in web and mobile sign-up | M |
| 2 | Crash and error reports from the apps and browsers. The mobile config has a Sentry setting that nothing uses | High: a broken release is invisible unless the API fails too | Needs a vendor or an ingest endpoint, and a mobile release | M |
| 3 | Screen and search events (what people look for and do not find) | High: the best signal for supply gaps | New data collection: needs a privacy decision | L |
| 4 | Alerts by email or push | High: alerts are only seen when someone opens the panel | The 09:00 summary is the natural place; needs an owner per alert | S |
| 5 | Contact form messages are only emailed | Medium: lost if email is off or fails, never counted | Needs a table and an inbox tab | S |
| 6 | Member sign-in history. Only live sessions are kept; ended ones are deleted after a day | Medium: limits fraud investigation | Retention and privacy decision | M |
| 7 | Failed payment webhooks are deleted so the provider can retry | Medium: the error is now visible, the event body is not | Money path: needs its own change and tests | S |
| 8 | Notification open and click rate | Medium: cannot tell which messages work | Needs client events | M |
| 9 | Satisfaction (rating after support or a completed deal) | Medium: no voice-of-customer number | New member-facing screens; not in Figma | M |
| 10 | Experiments and gradual rollout. Switches are on or off for everyone | Medium | Not needed before traffic justifies it | L |
| 11 | Forecast, lifetime value, cost per acquisition | Medium: needs several months of data and item 1 | Data does not exist yet | M |
| 12 | Banner placements other than the two mobile feeds, and banner clicks | Low | Client work on web and mobile | M |
| 13 | Scheduled CSV or PDF report for the board | Low: dashboard, audit, users and payments export today | Wait for a requested format | S |
| 14 | Application-level search for staff | Low: reachable from the member and the post | Wait for a real need | M |

## Access

| Screen | Who |
| --- | --- |
| Analytics (every tab) | Super Admin, or a role with the Analytics section |
| System health, Audit & events, leadership alerts | Super Admin only |
| App controls, Banners, Catalog & rates | Super Admin only |
| Offensive terms | Super Admin, or a role with the Reports section |
| Member activity | Anyone who may open member records; every opening is audited |

## How the figures are defined

- Days and weeks are IST; weeks start on Monday. Analytics refresh every 5 minutes, alerts every 30 seconds.
- **Active** means at least one signed-in request that day. Staff are excluded.
- **Net revenue** excludes GST and refunds and counts on the day the money arrived.
- **MRR** is the monthly price, before GST, of active subscriptions.
- **Churn** is subscriptions that ended in the period, against those active when it began.
- **Adoption** is accounts that used a feature at least once, out of accounts seen in the period.
- **Funnel** percentages are shares of sign-ups. Steps can be skipped, so a later step can exceed an earlier one.

## Verified

Type checks, lint, formatting and production builds of the API and the web app pass. 360 API unit tests, 194 API end-to-end tests (12 new, against real PostgreSQL and Redis) and 112 web tests pass. Migrations match the schema with no drift. All new screens were opened in a browser against seeded data, in light mode, and a sample in dark mode and at phone width.

Not verified: behaviour at production data volume (queries are cached and indexed but were tested on small data), and real payment, SMS, push and WhatsApp providers.
