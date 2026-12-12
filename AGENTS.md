# PEEVUE master workspace

Use https://github.com/kaitehtao/peevue.git and its main branch as the shared release history across computers. The original ChatGPT Sites prototype is separate. Read docs/handoff.md before continuing a task.

- Check the remote, current branch and git status. Fetch origin when available. On a clean main with no local commits, fast-forward to origin/main before editing. Preserve local work, including untracked files. Report divergence or offline status.
- For work in progress, use a descriptive branch. When asked to sync unfinished work, publish that branch and record its name, checks and next step. Keep private chat content, credentials, user records and local environment files out of Git.
- Use Node 22.13 or later. For app changes run npm ci, npm run typecheck, npm test and npm run build. Use a separate development database for integration tests.
- Update docs/handoff.md when decisions or pending work change. Report which commit reached GitHub, what remains local and whether production was verified. A push to main can release to both production domains.
