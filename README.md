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

- `INSTAGRAM_ACCESS_TOKEN` — a long-lived Instagram API token for the
  professional account, with `instagram_business_basic` and
  `instagram_business_content_publish` permissions (Instagram API with
  Instagram Login).

Optional:

- `INSTAGRAM_USER_ID` secret — normally resolved automatically from `/me`
  when using Instagram Login.
- `INSTAGRAM_GRAPH_HOST` variable — defaults to `graph.instagram.com`; use
  `graph.facebook.com` only for the Facebook Login route.
- `INSTAGRAM_GRAPH_VERSION` variable — defaults to `v24.0`.

Until `INSTAGRAM_ACCESS_TOKEN` exists, scheduled Instagram runs skip safely:
they do not generate a lesson and do not publish anything. Instagram Login
long-lived tokens last about 60 days, so the secret must be renewed before it
expires.

### Manual test

Run either Instagram workflow from the **Actions** tab with `dry_run` enabled.
It generates and renders the slides and uploads them as a workflow artifact,
without pushing slides, updating history, or publishing to Instagram.
