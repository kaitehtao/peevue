# Continue PEEVUE on another computer

Open [kaitehtao/peevue](https://github.com/kaitehtao/peevue) with GitHub access in a coding session. Ask the assistant to read AGENTS.md and this file, check the current GitHub branch and resume the latest task. A ChatGPT login alone does not transfer local files.

For a new checkout, run `git clone https://github.com/kaitehtao/peevue.git`. For an existing checkout, check `git status -sb` and `git remote -v` first. On a clean main tracking this repository, run `git pull --ff-only`. If another computer has unpublished changes, preserve them on a separate branch and compare before merging. To continue a published task branch, fetch origin and switch to that branch.

Before switching computers, push the intended commits and confirm the remote branch matches the local commit. Keep unfinished changes off main. Use the latest branch history and Actions results to check what has actually shipped.

## Project history and open work

- The community accounts, moderation and Google login work in feat/community-accounts was incorporated in 4f30c62. The runbook records Google sign-in verification. Preserve the existing Supabase project and Cloudflare Worker.
- As of ef826b5, main includes member profiles, messaging, address lookup, driving routes and map results outside Las Vegas. Check newer commits before relying on this snapshot.
- Confirm email delivery and submission, photo and moderation flows in a suitable test environment before marking them verified. See [community setup](community-setup.md) for release history and separate database migration steps.

## Production deployment

Use one deployment path for the peevue Worker. Check for an existing Cloudflare Workers Builds integration before enabling GitHub deployment. With Workers Builds disabled, configure the GitHub Actions repository secret CLOUDFLARE_API_TOKEN for the Worker account in wrangler.jsonc, limited to the necessary deployment permissions. Keep application secrets in Worker bindings.

After activation, a push to main runs validation and deploys the built Worker if the commit is still current. Pull requests only validate. To release the current main without a new commit, run Validate PEEVUE manually on main. Inspect the deployment step and Worker version, then verify https://peevue.com and https://www.peevue.com. Database migrations are separate. To roll back code, revert the release commit through main and verify the new deployment.

## Native iPhone work

Continue on `feature/ios-camera-reviews`. Open [the iOS guide](../ios/README.md) and `ios/PEEVUE.xcworkspace`. Version 1.0 build 1 reads production data and supports guest photo reviews. The site still runs from main. The mobile branch does not update the website.

The first iOS build passed four unit tests, one simulator UI test, three offline API contract cases and a local App Store distribution export. The website typecheck, 31 tests and build passed. No upload to Apple or live review submission was performed. Next, exercise capture on hardware and test the full submission and moderation flow with a separate development backend.
