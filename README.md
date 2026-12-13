# spanish-slides
## Instagram automation

Two GitHub Actions workflows reuse the same Spanish and English lesson
generators as TikTok, render the same 4:5 carousel slides, push the images to
this repository for GitHub Pages hosting, and publish directly to Instagram:

- `.github/workflows/daily-instagram.yml` — Spanish, daily at 16:30 UTC
  (17:30 Morocco time, UTC+1).
- `.github/workflows/daily-instagram-english.yml` — English, daily at
  18:30 UTC (19:30 Morocco time, UTC+1).

Unlike the TikTok workflows, which send drafts, Instagram publishing is
immediate and public. The schedule is therefore one Spanish and one English
carousel per day on the same Instagram account, rather than three of each.

### Required GitHub secret

Add this repository secret in **Settings > Secrets and variables > Actions**:

- `INSTAGRAM_ACCESS_TOKEN` — an Instagram API token for the professional
  account. Newer Meta apps use Unified Login, whose system-user token needs
  `instagram_basic` and `instagram_content_publish`; Instagram Login tokens
  need `instagram_business_basic` and
  `instagram_business_content_publish`. When generating a Unified Login
  token, share the content account (`@mr.spanish1229`), not a personal
  account, and do not grant an ad account.

Optional:

- `INSTAGRAM_USER_ID` secret — professional-account ID override. Normally
  resolved automatically: Instagram Login from `/me`, Unified/Facebook
  Login from `/me/assigned_instagram_accounts`, selecting
  `@mr.spanish1229` and failing safely if it was not shared.
- `INSTAGRAM_GRAPH_HOST` variable — normally auto-detected from the token
  (`IGAA` tokens use `graph.instagram.com`; Unified/Facebook Login tokens
  use `graph.facebook.com`).
- `INSTAGRAM_GRAPH_VERSION` variable — defaults to `v24.0`.

Until `INSTAGRAM_ACCESS_TOKEN` exists, scheduled Instagram runs skip safely:
they do not generate a lesson and do not publish anything. The Unified Login
template shown for this app issues a system-user token that does not expire;
Instagram Login long-lived tokens last about 60 days and must be renewed
before expiry.

### Manual test

Run either Instagram workflow from the **Actions** tab with `dry_run` enabled.
It generates and renders the slides and uploads them as a workflow artifact,
without pushing slides, updating history, or publishing to Instagram.
