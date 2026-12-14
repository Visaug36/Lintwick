# Lintwick 2.0: what you need to do

Short version: **merge five pull requests in order. No dashboard settings need to change.**

## 1. Merge the backend (any time)

- [code-sandbox #1](https://github.com/Visaug36/code-sandbox/pull/1): Express security update, Node 22 base image, Ruby 3.3+ error fix.
- Render redeploys it by itself when it lands on `main` (auto-deploy is on). This rebuild also covers Render's Ruby security notice from Nov 20.
- After the deploy, the first Python, C++, Java or Ruby check may take about a minute while the new server starts.

## 2. Merge the frontend, in this order

Each pull request is built on the one before it:

1. [Lintwick #1](https://github.com/Visaug36/Lintwick/pull/1): Phase 1, cold-start fix and warm-up screen
2. [Lintwick #2](https://github.com/Visaug36/Lintwick/pull/2): Phase 2, day and night restyle
3. [Lintwick #3](https://github.com/Visaug36/Lintwick/pull/3): Phase 3, beginner features
4. [Lintwick #4](https://github.com/Visaug36/Lintwick/pull/4): Phase 4, polish and new README

**Important:** after merging #1, press **Delete branch** on its page. GitHub then points #2 at `main` by itself. If you keep the branch, open #2, press **Edit** next to its title and change the base to `main` before merging it. Do the same for #3 and #4. Otherwise a merge lands on the old phase branch and never reaches the live site.

Cloudflare Pages rebuilds lintwick.pages.dev after each merge into `main`. You can also merge only #4 into `main` at the end: it holds all four phases. Merging them one by one keeps a cleaner history.

## 3. Dashboards

| Where | Change needed? |
|---|---|
| Cloudflare Pages, `VITE_SANDBOX_URL` | No. Keep `https://syntax-checker-backend-mhpo.onrender.com` |
| Render, environment variables | No |
| Render, Health Check Path | Optional: set it to `/health` (Settings → Health Checks). Render then only switches to a new deploy once it answers. Free |
| code-sandbox CORS allowlist | No. The live site already reaches it. Pull-request preview sites (`*.lintwick.pages.dev`) are not, so Python, C++, Java and Ruby only work on the live site |

## 4. Quick check after merging

1. Open [lintwick.pages.dev](https://lintwick.pages.dev) in a private window.
2. Pick Python and press **Load broken Python sample** (it may say the server is waking up).
3. You should see two cards with plain-English help, then try **Fix it for me** on a Classic mistake.

## Costs

Still free: Cloudflare Pages free plan, Render free plan (750 hours a month covers one always-on service), no paid APIs, no new services.
