# Scheduling, webhooks, email and search

Work that happens without someone clicking.

## Scheduled jobs

On an ordinary server, one timer finds the next job and sleeps until it is due, for a minute at most. It wakes just after each minute begins, so something planned for 9:00 goes out at 9:00 and not at 9:00:40. Serverless hosts use the platform's own scheduler to call the app.

- Jobs are in the database. Restarting loses nothing.
- A worker claims a job before running it. If the app crashes, the claim expires and another run picks it up.
- One failing job never stops the others.
- A job that runs once and fails is tried again after 1, 2, 4, 8 and 16 minutes, then dropped.
- Scheduled publishing clears the planned time as part of publishing, so running twice does nothing the second time.
- Clean-up of expired links, unfinished uploads, old history and old logs runs alongside. Each kind is separate, so one can fail alone.

If the app is off at the planned time, the item is published when it comes back, however late.

## Webhooks

Webhooks aren't in the core. An optional plugin sends a message when content or files change. It tries three times within about a second, with a 10-second limit, then gives up. Messages aren't signed or saved, so a receiver that is down for a minute misses them for good. Private addresses are blocked.

## Email

Email is optional, and one provider is active at a time. An SMTP sender is built in, and needs an encrypted connection. During development, messages are shown on screen instead of being sent. There is a button to send a test. Without email, everything still works through links that can be copied.

## Search

Search uses SQLite's full-text index, kept current by the database itself. Each type can choose which fields count and how much. Results show the matching passage. Rich text is reduced to plain words first, including image descriptions and code. Drafts and trashed entries stay out of public results.

It doesn't work on PostgreSQL. Other languages need a different word-splitting setting per type.

## For PocketOrganizer

**Same idea**

- Jobs in the database, checked at the start of each minute.
- Email is optional.

**Different on purpose**

- **Webhooks are central for us.** They are signed, saved with the change, retried for about a day and visible in settings. The reference app offers nothing to learn from here except what to avoid.
- **Late jobs.** `release.due` is not sent when more than an hour late. The release shows as overdue, and a person decides.
- **Search** works on both engines and ignores accents and capitals.

**Worth adding**

- **Claim jobs with an expiry**, using the database's clock. Then a crash can't leave a job stuck, or run it twice.
- **Set how long to keep things.** Suggested: webhook deliveries 30 days, sign-in records 90 days, other activity for good.
- **Include image descriptions in search.**
- **Set size and time limits on webhook responses**, and save only the first part of each.
