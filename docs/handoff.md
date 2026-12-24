# Continue PEEVUE on another computer

Start with the [Phase 1 release record](phase-one-release.md) and the [seven-phase product roadmap](roadmap.md). Older entries below describe prior releases.

Open [kaitehtao/peevue](https://github.com/kaitehtao/peevue) with GitHub access in a coding session. Ask the assistant to read AGENTS.md and this file, check the current GitHub branch and resume the latest task. A ChatGPT login alone does not transfer local files.

For a new checkout, run `git clone https://github.com/kaitehtao/peevue.git`. For an existing checkout, check `git status -sb` and `git remote -v` first. On a clean main tracking this repository, run `git pull --ff-only`. If another computer has unpublished changes, preserve them on a separate branch and compare before merging. To continue a published task branch, fetch origin and switch to that branch.

Before switching computers, push the intended commits and confirm the remote branch matches the local commit. Keep unfinished changes off main. Use the latest branch history and Actions results to check what has actually shipped.

## December 23, 2026 · iOS 1.6 public release and TestFlight

App Store Connect showed 1.6 (13) Ready for Distribution and Apple's US lookup returned [PEEVUE 1.6](https://apps.apple.com/us/app/peevue/id6846604238). Apple declined the external TestFlight submission because beta review for this version and earlier versions is closed. Automatic notification was checked but no new build was added to the three-tester PEEVUE Private Beta group. Build 12 showed Testing. Do not retry 13. External beta testing requires a newer version and build. Google Play Console subsequently confirmed that [Android 1.6 Build 10](https://play.google.com/store/apps/details?id=com.peevue.android) is the active production release and marked it Available on Google Play. Both platforms now have public 1.6 releases.

## December 22, 2026 · Map-first 1.6 release

Version 1.6 moves the map, search, directions and saved places to the front and splits guest reviews into photos, place and rating. No schema changes. Website bookmarks stay in the current browser. Route comparisons still require opt-in. Existing permissions, receipt validation and moderation remain in place.

Node 22.16 npm ci, typecheck, 76 web tests and production build passed. Desktop and mobile-width browser checks used a synthetic venue and guest config without submitting. Android Build 10 passed 9 unit tests and two emulator tests. Release lint initially reported four warnings and no errors. iOS Build 13 passed 20 tests and the iPhone 17 simulator guest walkthrough. No physical device tests for this build.

Main reached e7e30b7. [Deployment 51231815767](https://github.com/kaitehtao/peevue/actions/runs/51231815767) passed including Cloudflare deployment. Both domains returned the new map layout and 39 facilities, 43 reviews, 161 photos and four form sections. Desktop and phone-width Chrome each rendered 39 cards and 39 pins and opened a detail view on www.peevue.com.

App Store Connect confirmed the withdrawal of pending 1.5 (12) and submission of the single replacement 1.6 (13) item. Status was Waiting for Review. Verified automatic release and immediate rollout to all eligible users with US availability unchanged. Version 1.4 remained ready for distribution. No change to TestFlight groups or beta review.

Android 1.6 (10) signed locally at `outputs/android/1.6-10/PEEVUE.aab`. The signature verified and the upload certificate matched Build 9. R8 mapping was embedded, no native libraries needed symbols and release lint reported 0 errors and 4 warnings. Google showed 9 (1.5) Available on Google Play in the US, so no withdrawal was needed. Google confirmed the ReTrace mapping attachment for 10 (1.6). Submitted one production change at 100% in the US. Publishing overview showed Changes in review, Start full rollout and Managed publishing off. Google quick checks were running. Check both reviews and confirm availability separately before announcing release. Do not upload or submit these builds again.

**Submitted store notes** — Explore reviewed restrooms on the map, save places and start directions from a location card. Tap I Need to Go! for nearby matches. Guest reviews now take three steps. Add photos if you like, confirm the place and restroom, then rate cleanliness.

**Review walkthrough** — Explore and Saved are available to guests. Tap Review, continue without photos, select a property and restroom, then check the rating screen. Back and cancel allow testing without publishing. Sign in under Profile using the existing review account for member features. Account and message access remain in Profile.

## December 22, 2026 · PEEVUE 1.5 release

GitHub main reached b28e765. [Deployment 51087047241](https://github.com/kaitehtao/peevue/actions/runs/51087047241) succeeded. Both production domains served the new finder bundle, map link, privacy notice, three trip guides and sample venue page. Each feed returned 39 venues, 43 reviews, 161 photos, four form sections and the expected Maps configuration. No database migration was needed.

- Node 22.16 clean install, typecheck, 76 tests, production build and isolated Swift multipart moderation checks passed. iOS 20 tests and simulator fallback and accessibility walkthroughs passed with three contrast near-misses on Place, Cleanliness and Facility. Android 9 tests passed and release lint reported 0 errors and 4 warnings. No physical handsets were available for this revision.
- App Store Connect showed 1.4 Ready for Distribution. Apple confirmed one item submitted for 1.5 (12), Waiting for Review. Automatic release and immediate rollout to all users were selected with existing US availability unchanged. TestFlight separately showed Build 1.5 (12) Waiting for Review in PEEVUE Private Beta with three testers and automatic notifications enabled. Check both reviews before announcing availability. Do not resubmit.
- Google Play showed 8 (1.4) live in the United States. Uploaded the signed bundle from `outputs/android/1.5-9/PEEVUE.aab`. Play confirmed the ReTrace mapping attachment. No native libraries need symbols. Submitted the single production change for 9 (1.5) at 100% of the existing US market. Publishing overview confirmed Changes in review, Start full rollout and Managed publishing off. Quick checks were running. Monitor for issues and confirm public availability after approval.

### Prepared release notes

**iPhone** — When there’s no reviewed match within five miles, you can search Apple Maps for nearby places. Unverified suggestions are shown separately. We also improved text readability, screen reader labels and the camera and photo library controls.

**TestFlight** — Try I Need to Go! outside the reviewed area or narrow the filters. Tap the Apple Maps search, check the unverified label and close the results. Try large text, VoiceOver and the Camera and Library controls. Discard any test review.

**Android** — When there’s no reviewed match within five miles, you can search Google Maps for nearby restrooms. Your filters and more distant reviewed matches stay available in PEEVUE. Check access before visiting unverified places.

## December 21, 2026 · Phase 3 follow-up on codex/phase-three-restrooms

The [nearby fallback and accessibility improvements](phase-three-restrooms.md) are staged for the next release. No main push, app upload or replacement of the submitted builds. Publish the updated location disclosure with the web finder before distributing new binaries. Assign new store build numbers when packaging.

- Five miles is the fallback threshold. The iPhone searches Apple Maps only after a tap. Web and Android offer a coordinate-free Google Maps search. Neither path publishes suggestions or promises that requirements are met.
- Node 22.16 clean install, typecheck, all 76 tests and web build passed. Android release unit tests passed (9), debug APK assembled and release lint reported zero errors and four existing warnings. All 20 iOS unit tests passed. A local simulator probe used a simulated San Francisco point, opened unverified suggestions, found a directions action and closed the sheet successfully.
- The iPhone 15 Pro Max simulator audit of Explore and New Review no longer reported text clipping, a non-readable wordmark or a failed Cancel contrast check. Three unnamed New Review elements still returned contrast near-misses. Inspect them on hardware with large type, VoiceOver and light backgrounds. The previous physical phone was unavailable for this revision. Simulator probes are local to the build Mac. Earlier release findings below describe the original 1.4 binaries.

## December 21, 2026 · Phase 3 release

The [1.4 release checklist](phase-three-restrooms.md) tracks remaining checks. GitHub main advanced to a4d4bd3 from 62a06b5. [Deployment 50957500444](https://github.com/kaitehtao/peevue/actions/runs/50957500444) succeeded. Applied the additive room_details migration through the correct production Supabase dashboard before deployment. Both domains returned 39 venues, 43 approved reviews, 161 photos, the four room form sections and the matching domain-restricted Maps configuration. All 39 permanent venue pages on each host, all 161 public photo links on the apex host and five sampled photos on www returned HTTP 200 with the expected content types. No live test submission was made.

- Apple 1.3 (10) reached Ready for Distribution. App Store Connect and the three-tester private TestFlight group both showed **Waiting for Review** for 1.4 (11). Automatic release to all users immediately after approval and automatic tester notifications were selected. Check review decisions and US availability before claiming distribution.
- Google Play production 1.4 (8) was submitted for US-only distribution with 100% rollout. Publishing overview showed Changes in review, Start full rollout, managed publishing off and quick checks running. Play recognized the ReTrace mapping file. Previous active release was 7 (1.3). Check approval and public availability before claiming 1.4 is live. Apple US lookup still returned 1.3 after Android submission.
- On `codex/phase-three-restrooms`, Node 22.16 clean install, typecheck, build and all 75 tests passed. The added isolated PGlite test verifies guest and member reviews at one address, separate hours and access, approval, in-place room correction, photo removal and rejection with the other room intact. It uses photo keys and database rows, so real uploads and client rendering still need staging verification.
- The physical iPhone 15 Pro Max loaded 39 live locations in PEEVUE Test. The native TravelPlan code returned 27 min walking and 5 min driving from a fixed Las Vegas origin to the same reviewed venue. These are example estimates. The separate local development build opens the phone check with the launch argument `--hardware-check`. Normal launch opens the walkthrough. Keep device diagnostics, photos and location data out of Git. No store binary or production data changed.
- Generated both offline I-15 text lists from the production status feed and reopened the files locally. Each contained 18 stops with direction and address checks, a UTC timestamp and gap warnings for approximately 29, 30 and 61 miles. Confirm saving and reopening on phones separately.
- Physical phone check passed for a foreground location fix within 100 metres and a camera capture resized and decoded as a JPEG within 2 MiB. No image or coordinates were collected by the test report. The first GPS comparison found no reviewed pin in its test radius. The test-only retry uses a clearly marked Apple Maps result or test point if the directory has no nearby pin. This fallback does not create a verified restroom or change store builds.
- The extended Swift contract test passed with real multipart JPEG bytes, guest and mock member submissions, isolated PostgreSQL and in-memory storage. Both rooms resolved to one venue, with distinct hours and photos. Pending media returned 404. Rejecting the guest review preserved the member photo byte for byte. Run `bash ios/ContractTests/run.sh` after the Node 22 clean install. Typecheck, 75 tests and production build passed.
- A diagnostic iPhone 15 Pro Max simulator audit on iOS 27.2 flagged possible clipping on Explore (including I Need to Go!, Near me, Filters, guide and place labels) and New Review (Camera, Library, Find nearby facilities). It flagged the wordmark as non-readable, Cancel for contrast and several review labels as near the contrast threshold. The two runs recorded issues without failing the runner. Check visually at different text sizes and with VoiceOver before closing these findings. No release UI changes were made.
- Still verify the two-room flow against hosted staging with real sign-in, storage and all three clients. Check approximate and denied permissions, both web origins, mobile offline access, screen readers and time to navigation. Verify I-15 gaps on site or with operators. The [Caltrans project](https://consmap.dot.ca.gov/consproject1.php?DISTEA=081J3304) lists January 26, 2027 as estimated completion at Valley Wells. Do not infer restroom availability from a construction schedule.

### Pre-release validation

- Node 22.16, clean npm install, typecheck, 74 tests and production build passed. PGlite covered migration replay on existing data, invalid input, moderation and retained details. The iPhone multipart contract also passed through the Worker handlers with local PostgreSQL and mock transport.
- iOS 1.4 (11) passed 19 unit tests plus a separate simulator UI walkthrough. The local exported IPA signature was verified as Lifetopia Corp Apple Distribution. Android 1.4 (8) passed eight release unit tests, release lint with four warnings and no errors, and the bundle checks. R8 mapping is embedded. No native libraries require symbols. The signed AAB matches the tested code and prior signer. Outputs and credentials stay out of Git.
- A separate local development copy named PEEVUE Test (com.peevue.ios.walkthrough) was signed after registering an iPhone 15 Pro Max, installed and launched on that phone. It reads the public directory, includes the proposed form locally, disables account entry and rejects review uploads. The development profile includes the registered phone and expires December 21, 2027. Both the existing public bundle and PEEVUE Test were verified side by side. The test fixture is excluded from Git and store packages. Device UI automation listed only simulators. Camera, GPS and accessibility verification on hardware remain open.
- The two domain-restricted Apple MapKit JS tokens exist in the Lifetopia developer dashboard. The Apple CSV export was checked for the exact issuer, browser scope and both allowed origins, then staged in an owner-only ignored file on the build Mac. The production Worker now has the PEEVUE_MAPKIT_WEB binding. Retrieve the same domain-restricted public tokens from the dashboard if working elsewhere.
- The final Android APK passed the release emulator walkthrough for finder, filters, map, review, camera entry, auto-save and discard. The harness handles the emulator System UI timeout separately. Application failures still fail the check. The APK code matched the signed AAB.
- The current Supabase connector cannot access the project listed in docs/community-setup.md. Verify the correct project and authenticated session before any migration. Never substitute a different account’s default project.


## Project history and open work

- December 14, 2026. The PEEVUE Supabase project is connected to kaitehtao/peevue through Project Settings → Integrations → GitHub. The working directory is the repository root. Deploy to production and automatic branching are off. Database migrations require a separate deployment. GitHub Actions still deploys website code from main to Cloudflare.

- The community accounts, moderation and Google login work in feat/community-accounts was incorporated in 4f30c62. The runbook records Google sign-in verification. Preserve the existing Supabase project and Cloudflare Worker.
- As of ef826b5, main includes member profiles, messaging, address lookup, driving routes and map results outside Las Vegas. Check newer commits before relying on this snapshot.
- Confirm email delivery and submission, photo and moderation flows in a suitable test environment before marking them verified. See [community setup](community-setup.md) for release history and separate database migration steps.

## Production deployment

Use one deployment path for the peevue Worker. Check for an existing Cloudflare Workers Builds integration before enabling GitHub deployment. With Workers Builds disabled, configure the GitHub Actions repository secret CLOUDFLARE_API_TOKEN for the Worker account in wrangler.jsonc, limited to the necessary deployment permissions. Keep application secrets in Worker bindings.

After activation, a push to main runs validation and deploys the built Worker if the commit is still current. Pull requests only validate. To release the current main without a new commit, run Validate PEEVUE manually on main. Inspect the deployment step and Worker version, then verify https://peevue.com and https://www.peevue.com. Database migrations are separate. To roll back code, revert the release commit through main and verify the new deployment.

## Native iPhone work

Continue on `feature/ios-camera-reviews`. Open [the iOS guide](../ios/README.md) and `ios/PEEVUE.xcworkspace`. Version 1.0 builds 4 through 6 use the website API. Use main for releases. Publishing only the feature branch does not deploy the website.

Seven iOS unit tests, a simulator UI test, three offline contract cases and an in-memory photo submission and moderation test passed. Website typecheck, 34 tests and build passed. Distribution signing and export succeeded locally. No live test review was posted.

On December 13, 2026 PEEVUE Private Beta showed three external testers and iOS 1.0 (6) Waiting for Review in TestFlight. Automatic tester notifications were selected. Builds 4 and 5 were withdrawn. Do not resubmit earlier builds. Check invitation status after approval. External testing is separate from App Store review. Verify camera and Near me on hardware and check email sign-in against the correct backend. Build 4 requires manual entry of new venue addresses. Keep tester details and signed artifacts outside Git.

## App Store review

On December 13, 2026 App Store Connect confirmed submission of iOS 1.0 (6) after withdrawal of build 5 and showed Waiting for Review. The app is free, United States only, with manual release and no automatic storefront expansion. Watch for Apple messages. Do not resubmit or release without checking the current status and obtaining release authorization.

Apple accepted four medium Dynamic Island screenshots (Explore, Map, Details, Review). The calculated rating was 13+ and the nine App Privacy categories were published. Review notes cover guest access, camera testing, moderation and shared account deletion. Build 3 added deletion and build 4 improved review button contrast. Keep contact details, screenshots and signed artifacts out of Git.

## December 13 release

The website changes use the existing Supabase schema and service binding. No live user deletion is required for verification. The isolated tests exercise recent login, origin, identity, confirmation, cleanup retries and preservation of unrelated accounts. GitHub Actions deployed dd2454e to Cloudflare. Both domains served the mobile privacy policy and rejected an unauthenticated deletion request with HTTP 401. Keep distribution US only and manual.

## Build 5 photo suggestions

Version 1.0 (5) adds one-shot location after accepting a new camera photo with a blank place, plus Find nearby businesses. The closest eligible Apple Maps or PEEVUE result fills the draft. Users can switch places or enter the details manually. Camera suggestions do not add device coordinates to the submission. See ios/README.md for matching limits and hardware tests.

The local archive and Apple Distribution export are in ignored outputs/ios/1.0-5. Xcode uploaded build 5 and Apple confirmed both review submissions. Manual release remains selected. App Privacy shows Precise Location linked for app functionality. GitHub Actions run 49222580948 deployed 50708d6 and both production privacy pages served the Apple Maps disclosure. Verify indoor camera and location behavior on a physical iPhone before public release. A live MapKit check with a fixed Las Vegas test location on macOS returned ten candidates and selected a business 30 meters away. Website typecheck, 34 tests, build and offline Swift submission checks passed.

Build 5 passed 11 iOS unit tests and one simulator UI walkthrough. The exported IPA passed codesign verification for Lifetopia Corp.

## Build 6 member features

Build 6 adds rating-only guest submissions, quick descriptions, business category suggestions, profiles and photos, review history and photo edits, and opt-in messages with blocking, reports and foreground unread notifications. It uses the existing database. The public directory returns bio and avatar availability for public profiles only. See ios/README.md for testing and limits. Node 22.16 npm ci, typecheck, 34 tests, build and isolated submission checks passed, including short and empty comments. Xcode ran 16 unit tests successfully and exported a verified Lifetopia Corp distribution build. Keep all reviewer credentials out of Git. The simulator walkthrough passed. GitHub Actions run 49228649785 deployed eddc1bd and both live domains served the updated privacy copy. The public member directory response was checked.

Apple confirmed 1 Item Submitted for iOS 1.0 (6) on December 13. Both review queues showed Waiting for Review. Automatic notifications were selected for the existing three external testers. Apple retained 13+ with Messaging and Chat enabled. The published message disclosure is linked, for functionality, with no tracking. Private review fields include a dedicated member whose website login was verified. Check review messages and invitations, then verify physical iPhone camera and GPS, signed-in photo edits, and two-member messaging before authorizing manual release. No public iOS release yet.

## Android 1.0 development

Branch `codex/android-play` adds a native Compose client, Play listing draft and proposed Android privacy copy. See android/README.md and android/PLAY.md. The client shares the existing live APIs. No server migration, production release or change to Apple review is part of this branch.

Node 22.16 npm ci, typecheck, 34 tests and production build passed. Gradle resolved the app and instrumentation dependency graphs. Five review logic tests ran in an isolated desktop JVM harness using the Kotlin model functions. New venue, existing bathroom and edit fixtures passed the local website schemas. No production writes were tested.

Still pending Android SDK license approval and installation, compilation, lint, Android unit and device tests, physical camera/GPS and staging member workflows. Confirm the package ID and signing setup before generating a private upload key. Play Console opened enrollment for the current account. Confirm the organization account, review the policy changes, finish Play assets and declarations, and test a signed bundle internally before release. No Android upload yet.

## Android 1.0 (1) local release candidate

On December 14, Android SDK 36, the emulator and the approved upload key were set up locally. The package is com.peevue.android. Release APK and AAB in ignored outputs/android/1.0-1 passed apksigner and jarsigner checks and have matching Lifetopia Corp upload certificates. Signing material remains outside Git, with the password in macOS Keychain. Arrange secure backup before distribution. No Play upload or Google app signing enrollment confirmed.

The Android app targets the features of iOS 1.0 (6). Android uses system address lookup and PEEVUE venues, in-memory sessions, and foreground inbox updates. Five Android unit tests passed. Lint reported zero errors and 12 warnings. Both guest UI tests passed on a Pixel API 36 emulator after initial startup and feed timeouts. The emulator displayed a System UI warning. The public feed returned 42 venues. No production posts were made. Node 22.16 npm ci, typecheck, 34 tests and build passed. Still test camera, GPS, photo editing, accounts and messaging on physical hardware with staging data. Verify company Play Console access, prepare the listing, review disclosures and publish the pending privacy update before distributing. No change to live domains or Apple submissions.

## Google Play enrollment follow-up

Lifetopia Corp organization access was confirmed on December 14. A fresh account details page shows Trader saved. Play Console disables Create app until the organization website and phone numbers are verified. The website request was initiated, but Google only confirms delivery if an owner is registered in Search Console. Check ownership and approval before requesting again. Phone verification is locked until the other tasks clear. The listing icon, feature graphic, two emulator screenshots and draft listing are packaged locally in ignored outputs/android/PEEVUE-Play-assets.zip. No Google Play app or release created, no live site change.

## Play Console verification complete

On December 14 Google Search Console verified the organization website using a single additional Cloudflare TXT record. Retain the record for ongoing verification. Play Console confirmed the website and both phone numbers, enabled Create app and reported com.peevue.android available.

PEEVUE was created in the Lifetopia Corp Google Play account as a free en-US app. The authorized policy, Play App Signing terms and export declarations were saved. Production shows Inactive with only the United States targeted. No release was uploaded or submitted. Before release, review explicit community standards acceptance and in-app reporting of public reviews and authors. The current review report opens email. The signed files and Play assets remain local. No live PEEVUE deployment in this step.

## Android 1.0 (2) production preparation

Build 2 adds explicit community rules before posting reviews, profile edits or messages, and in-app reports for public reviews and authors and public profiles. The web service queues these reports in Cloudflare D1 and shows them to admins under Account. The Android privacy disclosure and reporting update are approved for both domains. Node 22.16 npm ci, typecheck, 36 tests including an isolated report queue, build, Android lint (0 errors), 5 unit and 2 emulator UI tests passed. Signed APK and AAB verified in ignored outputs/android/1.0-2. Public release requested for the existing US-only listing. Verify Play Console status before any additional release. Do not disclose reviewer credentials.

## Android production submission, December 14, 2026

GitHub Actions deployed 37915b9 on main. Both domains served the Android privacy notice and rejected empty reports with HTTP 400. The test did not create a production report.

Google Play accepted the signed com.peevue.android 1.0 (2) bundle. The full US-only production rollout and listing were queued under Changes in review with quick checks running and managed publishing off. Check Publishing overview for any issues and verify public availability after approval before announcing. The US rating is Teen with Users Interact. Keep the dedicated reviewer login private. No Apple submission changes.

Physical device testing remains pending. For the next release align the in-app support link with Play's support address and check availability of native debug symbols and any applicable obfuscation mapping. Google warned about both missing diagnostic files.

## Mobile moderation and guest reviews · December 14, 2026

Branch `codex/mobile-moderation` starts from the Android release notes and integration handoff. Android 1.0 (3) and iOS 1.0 (7) are development builds. No new store submissions, production deploy, user role grants or schema migrations were included.

- Roll out the web service before distributing the new apps. Admins open Account → Admin on iOS and Android. The mobile queue presents the oldest 25 pending entries, approval and rejection, explicit photo and passcode selection, and property, address and bathroom corrections. Corrected addresses are geocoded on approval. Use the full web dashboard for pin adjustments, additional pages, reports, contributor controls and batch decisions. A web session is required for linked web tools.
- The website accepts a cleanliness rating without a comment. Guest reviews remain separate after registration. Latest decisions display in Account. On web the activity panel refreshes while visible. Mobile checks on opening Account. No push notification service is configured.
- Trusted status is recognition only. A pause limits signed-in submissions, edits, profile changes and outgoing messages. The member can still read, report, block or delete their account. Guest traffic is separate. Never give public clients administrator credentials.
- Optional browser FaceDetector checks are local, browser dependent and fallible. Inspect every photo manually. Only checked text submissions without photos, codes, new properties, bathroom proposals or proposed Yelp links qualify for batch selection.
- Queue email is disabled unless the Worker has PEEVUE_ALERT_FROM, PEEVUE_ALERT_TO (one to four comma-separated approved addresses, each sent separately) and PEEVUE_ALERT_RESEND_KEY. Only configure after approving the provider, recipient and sender domain. The generic notice contains no review content. The same idempotency key is used for each 15-minute UTC interval. Check delivery on staging. No retry queue is configured.
- Checks on Node 22.16 include npm ci, typecheck, 44 tests and production build. The offline Swift contract exercises approval, invalid photo keys, stale decisions, rejection and visibility against disposable Postgres. Android unit tests and guest emulator flows passed, lint had 0 errors and 12 warnings. Android release builds request native symbols when available. Verify release artifacts separately.
- Next test a signed-in moderator and a regular member on staging, including simultaneous approvals, errors, photo expiry, account switching and restricted contributions. Verify camera and GPS on physical phones. Keep private account reservations and release artifacts outside Git.
- Simulator checks passed on iPhone (16 unit tests and one guest walkthrough) and Android (five unit tests and two guest tests, run directly on the emulator before the final signup link and badge tweaks). The final Android debug build, unit tests and lint passed.

## December 14, 2026 production rollout

- GitHub main reached 0cb5904 including abbbb77. Both domains served /admin and rejected anonymous requests for mobile moderation, contributors and account activity with HTTP 401 after configuration. Node 22.16 install, typecheck, 45 tests and production build passed.
- Three moderation roles are active. One reservation awaits registration and verified sign-in. Resend verified the sender domain. All three production Worker settings above are encrypted and four recipients are configured. Check delivery after the next real submission. Tests used a simulated provider.
- Google Play showed 1.0 (2) in review. Recheck iOS 1.0 (6) after App Store Connect authentication. Native moderation in iOS (7) and Android (3) remains unsubmitted. Continue device and staging checks before distribution.

## Unified locations · December 14, 2026

- Branch `codex/unified-locations` adds one shared listing per business across the public feed, map, directory and permanent pages. Website, iOS 1.0 (7) and Android 1.0 (3) suggest existing properties during submission. The signed native exports stay outside Git. Store review changes require a separate check.
- Supabase remains the source for reviews, photos and original foreign keys. The Worker DB binding stores the append-only directory_changes ledger. Keep it with the Worker on every deployment and back it up with production data. The first read imports three individually verified public pairs by fingerprint. Exact normalized business and numbered postal address matches are linked automatically with a distance guard. Other candidates require review. Undo is recorded and suppresses repeat automatic linking.
- Admin → Manage locations and duplicates → Scan approved listings provides comparison, bathroom merges, review moves and undo. Review the Roadhouse pair manually because ZIP codes differ. Use the existing bathroom owner for writes to preserve the composite foreign key. No review or photo deletes are part of a merge.
- Local checks include 48 web tests, isolated SQLite replay with stale-write rejection and undo, iOS simulator tests and Android unit tests. Verify the feed against the private pre-deployment inventory and check both hosts after rollout.
- Release 2476755 reached main through GitHub Actions run 49387554363. Both hosts verified 39 public businesses, 43 original reviews, unchanged bathroom IDs, working aliases and protected admin endpoints. All 161 photo URLs served complete JPEGs on the apex host.
- Apple accepted Build 7 for processing via Xcode. Check App Store Connect after login for processing, Build 6 status and any review messages. Android Build 3 saved as a production draft while Build 2 was in review. Neither review was withdrawn. The Android upload certificate matched Build 2. Store distribution and physical-device tests of the new suggestion flows remain pending.

## US App Store release · December 14, 2026

- Released iOS 1.0 (6) in the United States only. Apple showed Ready for Distribution and the public product page https://apps.apple.com/us/app/peevue/id6846604238 displayed PEEVUE, Lifetopia and Free.
- Re-archived unchanged iOS source from main 2476755 with Xcode overrides MARKETING_VERSION=1.0.1 CURRENT_PROJECT_VERSION=7. Apple processed 1.0.1 (7) and confirmed one submission, Waiting for Review. Manual release remains selected. The separate TestFlight build 1.0 (7) is not the submitted update. Check App Review before release. Bump the project version and build before the next archive.

## Unified public facility release, December 19, 2026

Work began on codex/public-facility-finder from d1c7ba9. The website, iOS 1.1 (8) and Android 1.1 (4) share /api/reviews and the existing Supabase directory and Cloudflare Worker. The Worker creates its additional D1 tables on first use. No production review or image migration is needed. The prior iOS 1.0.1 was Ready for Distribution and Google Play showed release 3 in Production.

- The finder uses foreground location and straight-line distance. Estimates do not account for road conditions or barriers. Opening hours depend on independently approved facility profiles. Unknown details do not qualify for a required filter. Closing hours, amenities and temporary closures require contributions over time.
- Review captions and facility directions are included in moderated review text. Optional drafts are local to the device, expire on retrieval after seven days and may disappear when storage is cleared. Test recovery and camera on physical devices before claiming device coverage.
- Claims require external verification by another moderator. Corrected pins and manager responses can be revoked in the web queue. Use the linked web forms for facility updates, claims and opt-in ranking. Native directory tools support merges, moving reviews, undo and contributor checks. Use separate development data for end-to-end mutation tests.
- Run npm ci on Node 22.13+, npm run typecheck, npm test and npm run build. The 53 tests include overnight hours, proximity filtering, contradictory access, custom categories and badges. Android debug tests and assembly passed. Check the latest submission status directly in each console. Apple release stays manual and Google uses existing automatic publication in the US.
- In-app activity is separate from background notifications. Firebase currently requires Workspace two-step enrollment. Do not enable token collection or claim background delivery until sender credentials, disclosures, opt-in, logout and real device delivery have all been checked.

### Notification and store follow-up

Main 7dc4bb2 passed GitHub Actions run 50565697408. Both production hosts returned the finder, 39 facilities, 43 reviews and 161 photos and rejected unauthenticated queue and directory tools access. Google Play accepted Android 1.1 (4) for automatic checks and review with the existing production targeting. Preserve the signed bundle separately from any new diagnostic test builds.

The iOS 1.1 manual release draft is prepared. The previous finder simulator test passed. An APNs production key scoped to com.peevue.ios is registered, stored as the PEEVUE_APNS encrypted Worker secret and backed up outside Git in owner-only Application Support. App Store Connect shows Device ID and Product Interaction as linked for functionality with no tracking. Xcode needs renewed Lifetopia sign-in and a refreshed push provisioning profile before archiving and submitting. Never upload the earlier non-push archive. Verify real APNs delivery in TestFlight. Current sending is best effort, capped at 40 registrations per event, and uses generic alerts. Android push awaits Workspace MFA for Firebase.

### Android diagnostics follow-up

Main 6fdff9d passed Actions 50569502881 and production verification on both domains (published alerts notice, 39 places, 43 reviews, 161 photos and 401 for unauthenticated alert registration). The Apple app identifier has Push Notifications enabled. The refreshed iOS simulator suite passed 16 unit tests and one UI test. Xcode rejected the expired account session when refreshing provisioning. Android 1.1 (4) passed Google quick checks and is in review.

Branch codex/android-release-diagnostics stages Android 1.1 (5) only. Five release unit tests, release lint, bundleRelease and android/check-diagnostics.py passed. Local unsigned test AAB embeds the matching R8 map and contains no native binaries or remaining graphics-path loader references. Keep downloaded and generated files out of Git. Smoke-test the optimized app on Android including API 28–33, then sign the final build and verify its own embedded mapping before any future upload. Do not attach Build 5 diagnostics to Build 4. Firebase access still requires Workspace MFA.

### Android Build 5 emulator verification, December 19

Google Play reports Android 1.1 (4) available on Google Play as of December 19 at 6:36 PM, with the United States as the sole target. Version 1.1 (5) on codex/android-release-diagnostics passed optimized ARM64 emulator walkthroughs on Android 13 and 16. The new android/release-check script passed again on API 33 and compared every DEX file to the unsigned AAB. This covers opening the finder filters, map, list, camera and auto-save controls and discarding a guest review. It does not test physical camera capture, geolocation accuracy, authentication, posting or push delivery. Release signing needs local Keychain access. Check the signed bundle against the tested code and prior upload certificate before submitting. No Build 5 upload yet.

The shared site on main 6fdff9d passed clean Node 22.16 installation, type check, 53 tests and production build. Both hosts served 39 locations, 43 reviews and 161 photos, with 401 for anonymous moderator access. Apple 1.0.1 is Ready for Distribution. The 1.1 manual draft now describes the facility finder and Build 8 reviewer flow. Automatic signing still rejects the saved Xcode login. Refresh the Lifetopia Apple Accounts session on the Mac. Workspace MFA is still blocking Firebase.

### December 19 signing verification

The Android 1.1 (5) release finished signing. The local outputs/android/1.1-5/PEEVUE.aab passed jarsigner verification and check-diagnostics.py. Its upload certificate matches Build 4, DEX files match the emulator-tested bundle, and the embedded R8 map matches the archived mapping.txt. Do not commit local artifacts. Play Console still lists Build 4. Confirm the Build 5 rollout decision before submission.

App Store Connect opened the 1.1 draft, but Xcode's separate sign-in still failed during archive. The Lifetopia admin account shows Sign In in Xcode and must refresh its provisioning profile for Push Notifications. Firebase still reports that the Workspace administrator must allow MFA enrollment.

### Apple authentication restored December 19

Xcode sign-in succeeded after correcting the account email in the sign-in sheet. Lifetopia Corp automatic provisioning, archive, App Store distribution export and upload succeeded for com.peevue.ios 1.1 (8). The export includes the production APNs entitlement. App Store Connect confirmed receipt at 22:47 local time and showed Processing. Use this uploaded build and preserve manual release. Do not re-upload the same build number. Local signed outputs remain outside Git. Check notification delivery on a physical device.

Apple completed processing. App Store Connect confirmed 1 Item Submitted for iOS 1.1 (8) on December 19 and the version status changed to Waiting for Review. Manual release remains selected. No public release, TestFlight invitations or Google Play changes were made during this login retry.

### Phase 1 · Las Vegas and I-15

Use /?trip=north (LA to Vegas via the I-10 approach), /?trip=south (return) or /?trip=vegas. GPS is optional and computed locally. The guide uses approximate progress along a simplified line. No live exit, traffic, opening or public access guarantees. Verify stop entrances in both directions, especially desert gaps, before claiming roadside coverage.

Keep the ODbL map suggestions separate from community records, rankings and I Need to Go. © OpenStreetMap contributors (https://www.openstreetmap.org/copyright). To refresh, run scripts/phase-one.overpass in Overpass, save the JSON outside Git and run `node --experimental-strip-types scripts/phase-one.mjs <file>`. Inspect exclusions, counts and changes before release. This snapshot has 2,448 candidates with 947 near the route and 2,096 in the valley, overlapping. No production database import. Node 22.16 npm ci, typecheck, 56 tests and production build passed.

### I-15 break planning · codex/corridor-coverage

Plan breaks uses a separate source-linked list in lib/road-stops.ts for each direction. The 18 stops per full trip include 11 location-specific listings counted toward spacing, 4 chain listings, 2 directory tips and a construction warning. Service hours do not establish restroom hours. Check Caltrans QuickMap before relying on Clyde V. Kane or Valley Wells. Recheck the Valley Wells project before changing its warning. Caltrans pins use TRAFFIC_DIRECTION in the Rest_Areas layer, including N/S where the map labels say Eb/Wb.

Check access, hours, fees, directions and last entry on site before recording firsthand verification. Priorities are Bear Valley to Lenwood (~30 mi), Kane to Baker (~29 mi) and Baker to Jean (~61 mi, confirm Cima and Primm first). Record separate access policies for each direction. No database, account or store changes. npm ci, typecheck, 59 tests and production build passed. The mobile branch opens the hosted guide.

### Same-day reports · codex/restroom-today

Staged from 0da3308. Signed-in members can report a venue or directional I-15 planning stop using the existing facility queue. Independent approval is required. Only the latest approved submission for the Pacific day is shown, without author identifiers. Midnight ends public display. Account deletion removes member records. No database migration or change to guest reviews, ratings, opening hours, or store builds. Road IDs use stop names and direction, so preserve those when renaming stops.

npm ci, typecheck, 63 tests and production build passed. Isolated SQLite checks with mock authentication covered submission, approval, revocation, expiry and account deletion. Use separate member and moderator accounts for device testing.

Website release 188794f deployed via GitHub Actions 50595271507. Confirmed both production domains serve all three modes and identical map data. Checked the browser direction switch and 22 reviewed corridor listings at release. The current store submissions are unchanged.

Staged on codex/las-vegas-phase-one, iOS 1.2 (9) passed 16 simulator unit tests and Android 1.2 (6) passed 5 unit tests and debug assembly. Their menus open the shared web guide. Test on real phones including precise GPS, denied access and browser return before submitting. Prioritize verifying public stops between the LA approach and Lenwood, then Yermo through Baker and Primm.

### Phase 1 release integration

Combined 7d9e8d9 and 5617ad4 on codex/phase-one-release, including the I-15 planner, member reports, iOS 1.2 (9) and Android 1.2 (6). The staged apps link to the shared web guide. Existing app versions can continue using the reviews API. Clean install, typecheck, 63 tests and production build passed. Publishing main deploys web and Worker only. Track device tests, coverage and store submissions separately.

### Phase 1 deployment and submissions · December 20, 2026

Release 278fa85 passed Actions 50653121691. Verified the guide, reporting controls, updated privacy page, anonymous queue denial and public API on both hosts. Opened a live northbound report form without sending any test data. No change to the existing 39 locations, 43 reviews and 161 photos was observed.

Play Console showed Android 1.2 (6) under Changes in review for US production with managed publishing off. Do not upload Build 5. Xcode distribution export and upload of iOS 1.2 (9) succeeded. App Store Connect showed only the United States enabled. Released 1.1 (8) and confirmed Ready for Distribution. Submitted 1.2 (9) with manual release and confirmed “1 Item Submitted” and “Waiting for Review”. Monitor App Review and obtain release approval before publishing 1.2. Signed binaries and symbols remain local under outputs/ios/1.2-9 and outputs/android/1.2-6 outside Git.

See the [release checklist](phase-one-release.md) for outstanding physical phone and I-15 field checks. Record actual results separately from simulated tests. Phase 7 in the [roadmap](roadmap.md) is a proposal for reliability and maintenance.

### Phase 2 finder candidates · December 20, 2026

Resume on `codex/phase-two-finder` from the [finder checklist](phase-two-finder.md). This branch includes both Phase 1 receipt commits on top of main at a996da3. No Phase 2 deployment or store upload yet. Publish the shared feed and privacy notice before distributing the candidates. The US Apple listing now shows 1.1 and the US Google Play release notes describe the Phase 1 guide. Recheck Play Console for exact rollout and App Store Connect for 1.2 (9) before any new submission.

Node 22.16 clean install, typecheck, 67 tests and production build passed. iOS 1.3 (10) passed 18 simulator unit tests and one UI walkthrough. Xcode exported the signed IPA locally. Android 1.3 (7) passed six release tests, lint with four nonblocking warnings, and an API 33 emulator walkthrough of the minified release. Verified its signature, signer continuity, identical DEX files and matching embedded R8 map. No native symbols required. Preserve outputs/ios/1.3-10 and outputs/android/1.3-7 privately on this Mac.

The finder now uses the same closure and conflict rules across clients. Apple route comparisons are opt-in. Web and Android retain distance sorting with Maps links because no existing route matrix service was configured. No new billing. The Phase 1 hardware and three corridor checks remain open. Recheck USB trust and run the [physical-device checklist](phase-one-release.md) when phones are available. Do not use store-signed exports as device test installs.

### iOS 1.3 (10) contrast correction · December 21, 2026

Use the corrected local export at outputs/ios/1.3-10-contrast/export/PEEVUE.ipa for the next upload. It supersedes outputs/ios/1.3-10. The iPhone 18 Pro simulator reproduced the dark-on-dark I Need to Go button. Confirmed white text and icon during loading and with the feed displayed. Clean install, typecheck, 67 web tests, production build, simulator build, iOS archive and local distribution export passed. No store upload or production change. Check the button on hardware before release.

### Mobile contrast release · December 21, 2026

Xcode uploaded the corrected 1.3 (10) archive from outputs/ios/1.3-10-contrast and Apple acknowledged processing. Do not upload this number again. App Store Connect requires login to verify processing and 1.2 (9) status, add Build 10 to the existing private beta and submit 1.3 for manual US release. No App Review or TestFlight review receipt yet.

Use outputs/android/1.3-7-contrast/PEEVUE.aab instead of the older local 1.3-7 package. Android now uses explicit white bold text on pine and a minimum 48 dp target. Verified the label in the API 33 emulator. Six release tests, lint (four warnings, no errors), release walkthrough, signing verification, DEX comparison and embedded R8 mapping check passed. No native libraries. Clean npm install, typecheck, 67 tests and web production build passed. The Android package is local. No Google upload or website release in this step. Confirm deployment and rollout scope before proceeding. Review copy is in [the release checklist](phase-two-finder.md).

### Phase 2 production and store receipts · December 21, 2026

Main advanced to 62a06b5. [GitHub Actions 50882515172](https://github.com/kaitehtao/peevue/actions/runs/50882515172) succeeded. Both production hosts served the new finder and opt-in routing disclosure. The north and south guide URLs responded on each host. Each feed returned 39 locations with finder status, 43 reviews and 161 photos.

- Apple processed iOS 1.3 (10). PEEVUE Private Beta showed Build 1.3 (10) Waiting for Review after submission, with automatic notifications selected for the existing three testers. No public beta link created.
- Google Play accepted the corrected Android 1.3 (7) bundle with ReTrace mapping. Publishing overview showed Changes in review, 7 (1.3) Start full rollout, managed publishing off. Only the US is targeted. Quick checks were running at submission.
- Released 1.2 (9) to the United States, the only available region. App Store Connect showed Ready for Distribution and the public US listing displayed version 1.2.
- Submitted iOS 1.3 (10) for App Review on December 21, 2026. Apple confirmed 1 Item Submitted and Waiting for Review. Verified automatic release after approval selected and manual release off after submission. This supersedes earlier manual release plans for this version. Check the US listing after approval. Do not re-upload either mobile build number.
