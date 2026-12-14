# PEEVUE for iPhone

Open `ios/PEEVUE.xcworkspace` in Xcode 27.2 or later. Select the PEEVUE scheme and an iPhone simulator. The app targets iOS 17 and later. Automatic signing uses Lifetopia Corp and bundle ID `com.peevue.ios`. Apple account access, certificates and profiles stay outside Git.

## Shared website data

The native app reads public venues, bathroom details, photos and reviews from https://peevue.com/api/reviews. Pull down to refresh the list. Near me sorts on the device. It does not include the device coordinates in a submission. New addresses follow the website’s address lookup process. A venue links to its permanent website page.

Camera and PhotosPicker images are redrawn as JPEGs with a maximum long edge of 1,600 pixels and a maximum of 2 MiB each. The guest form uses the live multipart endpoint only after consent and an explicit tap on Submit. Retries in the same form reuse the submission ID and receipt. Photos and draft text are held in memory. Closing a draft discards it.

## Photo suggestions in build 5

Accept a new camera photo with an empty place or tap Find nearby businesses. The app requests a one-time foreground location and searches Apple Maps within 200 meters alongside the PEEVUE feed. It rejects positions older than 30 seconds and requires accuracy within 65 meters for autofill. The closest result must be within 35 meters or the reported accuracy radius, whichever is larger. Matching names and addresses prefer an existing PEEVUE record. The user can switch places, edit a new venue or enter it manually. Review the Area, Category and Access defaults separately. Library imports never start location search.

Check on an iPhone at a business with a known address and at a multi-tenant building. Use a blank sheet of paper. Confirm the suggested name and address, switch to another result, then take another photo and verify your choice survives. Repeat with location denied and with approximate location. Verify library-only selection and a canceled camera leave a blank place alone. Discard drafts without posting.

## Validation

Run the PEEVUE scheme’s tests in Xcode. Unit tests cover photo encoding, limits, form structure and retry identity. The UI test needs a working public feed with contributions enabled. It switches views and cancels a draft without posting.

After npm ci, run `bash ios/ContractTests/run.sh` from the repository root on a Mac with Xcode and Node 22.13+. This verifies multipart forms from Swift against the website schema and JPEG sanitizer entirely in memory.

## Release boundaries

A GitHub push does not distribute iOS builds. Archive the PEEVUE scheme for a generic iOS device, then use an App Store Connect export for signing validation. Keep exports under ignored outputs/ios. Check the distribution signature and provisioning profile before any upload.

Build 3 stores favorites, hidden reviews and member blocks locally. Reporting opens an email draft that the tester must send. Existing website members can sign in with email and password. Google appears on iPhone only if both Apple and Google are enabled. Apple sign-in requires the backend to accept com.peevue.ios. Google sign-in uses PKCE and requires com.peevue.ios://auth/callback on the allowed redirect list. Verify both on hardware before advertising sign-in.

The contract suite also tests upload, retry, approval and rejection against an isolated in-memory database and object store. Before public release, test camera, location and photo permissions on an actual iPhone, verify moderation and account deletion, and review the drafts in Store.

## Shared account deletion

Sign in within the last 15 minutes and use Account → Delete account. Both clients post an explicit confirmation and matching account ID to /api/me/delete. The Worker checks origin and the verified Supabase session. It marks the account for deletion to block new member writes, removes current and historical photos, owned reviews, related messages and reports, then deletes the Auth user. Profile, follow and block records cascade. Shared venue listings and unlinked guest reviews remain.

The storage and database operations are not a single transaction. On interruption, retry from the same account. Never test deletion on a real user. Run npm test to exercise the isolated database, cross-account protections and retry behavior. Keep Apple sign-in disabled until provider token revocation is implemented and tested.

## Build 6

Camera suggestions include category and a regional default. Verify the selected place, category, access and area before sharing. A guest can select a cleanliness rating, choose optional highlights and a bathroom location, confirm publication and submit without typing a comment. The form previews the exact text. Short or empty comments include a factual rating summary for compatibility with the existing review schema.

Under Account, signed-in members can change their profile and photo, open Messages or edit their own reviews and photos. Profiles and messages start private and disabled. Publishing exposes the profile and approved history. Messaging requires both members to opt in and the sender to verify their email. Messages use the same server and moderation tools as the website. The foreground inbox polls every 30 seconds and shows a count and new-message banner without message text. There is no background push or email notification. The current endpoints return up to 100 recent messages, 100 public profiles and 100 of the member’s reviews.

Test with two isolated verified members. Check the default privacy settings, avatar replacement, message opt-in, sending both ways, unread count, marking read, reporting and server blocking. Confirm sign-out clears the inbox. Edit a previously approved fixture, replace a photo and confirm that it returns to moderation. Avoid sending tests to real members. Guest submissions cannot be reclaimed by signing in later.
