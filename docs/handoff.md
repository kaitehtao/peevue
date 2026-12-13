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

Continue on `feature/ios-camera-reviews`. Open [the iOS guide](../ios/README.md) and `ios/PEEVUE.xcworkspace`. Version 1.0 build 4 uses the website API. Use main for releases. Publishing only the feature branch does not deploy the website.

Seven iOS unit tests, a simulator UI test, three offline contract cases and an in-memory photo submission and moderation test passed. Website typecheck, 34 tests and build passed. Distribution signing and export succeeded locally. No live test review was posted.

App Store Connect received PEEVUE 1.0 builds 2, 3 and 4 under com.peevue.ios. An empty internal group and an invitation-only external group exist. The requested testers are in the private group with no build assigned. External testing is separate from App Store review. Verify the beta contact and notes, then assign the build and request external beta review. Verify camera and location on hardware and check email sign-in against the correct backend. See the draft listing and privacy checklist under ios/Store. Keep tester details and signed artifacts outside Git.

## App Store review draft

Version 1.0 last showed build 2 attached, manual release selected and the review contact saved privately in App Store Connect. Listing text, Travel category, rights, privacy URL and free pricing were configured. Availability is United States only, with automatic expansion to future storefronts disabled. Apple showed the other 174 storefronts processing removal. No public submission or release has occurred.

After the US-only change, Apple validation flagged the medium Dynamic Island iPhone screenshot, age ratings and App Privacy answers. The local 6.3-inch capture set uses 1206 × 2622 opaque PNGs. Use build 4 for review. Build 3 added shared account deletion and build 4 improves the contrast of the review buttons. See ios/README.md for retry behavior and provider limitations. Keep contact details and screenshots out of Git.

## December 13 release

The website changes use the existing Supabase schema and service binding. No live user deletion is required for verification. The isolated tests exercise recent login, origin, identity, confirmation, cleanup retries and preservation of unrelated accounts. GitHub Actions deployed dd2454e to Cloudflare. Both domains served the mobile privacy policy and rejected an unauthenticated deletion request with HTTP 401. Keep distribution US only and manual. Sign in to App Store Connect to finish the calculated rating, publish the approved privacy answers and add medium screenshots. Verify that build 4 finished processing, attach it instead of build 2 and update the review notes before submission.
