---
name: ship
description: Finish a change in Family Game Box - run the checks, open the PR, wait for every CI check, check the preview at 375px, and merge. Use when a change is ready to go out, or when asked to make a PR or merge.
---

# Ship a change

Repo: `hiro2tdn/family-game-box`. In the cloud session only `gh api` (REST) works; `gh pr` and GraphQL are refused.

## 1. Local checks

```bash
npm test && npm run lint && npm run typecheck
npm run e2e        # also needed when looks or behavior change
```

Fix any failure before going on. If the change affects a spec, update the matching file in `docs/spec/` or `docs/games/` (English only).

## 2. Branch, commit, push

- Never push to `main`. Work on a branch (in a cloud session: the branch the session names).
- `git push -u origin <branch>`

## 3. Open the PR

```bash
gh api repos/hiro2tdn/family-game-box/pulls \
  -f title="<title>" -f head="<branch>" -f base=main -f body="<body>"
```

The body says what changes from the user's point of view. Note the PR number.

## 4. Wait for every check

```bash
sha=$(git rev-parse HEAD)
gh api "repos/hiro2tdn/family-game-box/commits/$sha/check-runs?per_page=100" \
  --jq '.check_runs[] | "\(.name) | \(.status) | \(.conclusion)"'
```

All of these must be `completed | success`: `test`, `lint`, `e2e` (and `e2e (1/4)`–`e2e (4/4)`), `Workers Builds: family-game-box`.

- Still running: wait (use the PR activity subscription or check again later; don't poll in a tight loop).
- Any failure: do not merge. Read the job log (`gh api repos/hiro2tdn/family-game-box/actions/jobs/<job_id>/logs`), fix, push again.
- Failure not caused by the code (settings, Cloudflare): tell the user and wait. A transient Workers Builds failure (e.g. a just-published npm version) may be retried once with an empty commit, only after the cause is gone.

## 5. Check the preview (when looks or behavior change)

- URL: `https://<branch with / replaced by ->-family-game-box.hiro2tdn.workers.dev/`
- Open it with Playwright at 375px width and use the changed screen. Make a test room of your own ("部屋を作る"), never join the family's room.
- Old cached HTML can 404 the JS right after a deploy: add `?v=<commit>`.

## 6. Merge

Only when every check passed (and the preview looked right):

```bash
gh api -X PUT repos/hiro2tdn/family-game-box/pulls/<number>/merge -f merge_method=merge
```

Then tell the user in Japanese, in plain words, what changed and that it is live on https://family-game-box.hiro2tdn.workers.dev/ once the main deploy finishes.
