# Phase 1 release checklist

[Roadmap](roadmap.md) · [Handoff](handoff.md) · [Deployment run](https://github.com/kaitehtao/peevue/actions/runs/50653121691)

## Release record · December 20, 2026

| Area | Evidence | Next check |
|---|---|---|
| Web and Worker | Source [278fa85](https://github.com/kaitehtao/peevue/commit/278fa85) deployed. Both domains served the reporting controls, updated privacy notice and public feed. Both returned 401 for the signed-out facility queue. | Check an authentic report after independent moderation. Use development data for test submissions. |
| Android 1.2 (6) | US production change submitted. Play Console showed **Changes in review** and recognized the ReTrace mapping file. Managed publishing is off. | The [US listing](https://play.google.com/store/apps/details?id=com.peevue.android&gl=US&hl=en) now displays the I-15 guide release notes. Confirm rollout percentage and version code in Play Console. |
| iOS 1.1 (8) | Released to the US only. App Store Connect showed Ready for Distribution. | Confirmed [US App Store](https://apps.apple.com/us/app/peevue/id6846604238) version 1.1 after propagation. |
| iOS 1.2 (9) | Confirmed saved Build 9, release notes, reviewer fields and manual release. Apple confirmed 1 Item Submitted and Waiting for Review. | Monitor [App Review](https://appstoreconnect.apple.com/apps/6846604238/distribution/reviewsubmissions). Obtain approval before public release. |
| On-device testing | No available physical phones at the last connection check. | Complete the field checklist on an iPhone and an Android phone. |
| Coverage | Three estimated gaps over 25 miles in each direction. | Confirm access in person or obtain location-specific confirmation from the operator. Keep warnings until supported. |

### Engineering checks

- Node 22.16 clean install, typecheck, 63 passing tests and production build. The isolated SQLite check covered pending submission, moderator independence, approval, revocation, expiry and account erasure with mock authentication.
- The live feed returned 39 locations, 43 reviews and 161 photos on both hosts at verification. Subsequent real submissions may change these counts.
- Android passed five release tests, release lint with four nonblocking warnings, and an Android 13 emulator walkthrough of filters, map, list, guest review, camera control, draft saving and discard. The warnings concern the backup setting, launcher icon and two Kotlin convenience APIs.
- Signed and emulator-tested Android code matched byte for byte. The upload certificate matches Build 5. The embedded R8 map matches the saved file and there are no native libraries requiring separate symbols. Preserve the signed bundle and its exact mapping together outside Git.
- Build 9 passed 16 iPhone simulator unit tests and one UI walkthrough covering browsing, map and list switching, favorites, review controls and discarding a draft.
- Preserve the iOS archive, symbols and distribution export outside Git. Do not upload the same build number again after successful processing.

### Apple review preparation

Check the current version in [App Store Connect](https://appstoreconnect.apple.com/apps). An upload and an App Review submission are separate actions. If Apple blocks a new version while an earlier submission is pending, preserve its review position and record the blocking status. Recheck review access and privacy disclosures before submitting. Keep credentials in the private review fields.

Submitted release notes for version 1.2

> Plan restroom breaks on I-15 between Los Angeles and Las Vegas in either direction. Open the guide to see stops, coverage gaps and Las Vegas Valley options. Signed-in members can report conditions for moderator review. Guest reviews remain available. New facility choices include office buildings, hospitals and casino resorts.

Reviewer walkthrough

1. Open the I-15 and Las Vegas menu. Select a direction and expand **Plan breaks** in the web guide. Choose a starting town if location is unavailable.
2. Inspect sources, customer restrictions and directions. An advertised 24-hour business may restrict overnight restroom access.
3. Open **Verify restroom today**. The guide uses a separate browser session. Sign in on the website for reports. Guest photo reviews remain available in the native app.
4. Reports are public only after independent approval. No submission is needed to inspect the controls.

## Physical-device record

On each device record the model, OS, build, result and date. Keep personal data and private screenshots outside Git. Use test accounts and a separate development database for write tests.

- [ ] iPhone 1.2 (9) installed and launched on hardware.
- [ ] Android 1.2 (6) installed and launched on hardware.
- [ ] Check camera permission, capture an empty scene, import from photos, recover a draft, and discard without sending.
- [ ] Compare nearby matches with precise and approximate location. Deny permission and check manual address entry.
- [ ] Test both I-15 directions, links to Maps, browser return, GPS denial, no service and reconnection while parked.
- [ ] Check guest and member flows, including report approval by a different moderator, revocation and expiration at midnight Pacific.
- [ ] Check opt-in notification delivery and sign-out where configured. The push entitlement alone does not verify delivery.

## Field research

- **Bear Valley–Lenwood.** The [Apple Valley travel center project](https://ceqanet.lci.ca.gov/2021120062/4) describes planned facilities. Confirm it has opened and serves the public before counting it.
- **Clyde V. Kane–Baker.** [BLM lists vault toilets at Afton Canyon](https://www.blm.gov/visit/afton-canyon). The approach includes three miles of graded dirt road. Exclude it from routine freeway options until access and suitability are checked.
- **Baker–Jean.** [Cima Road Shell](https://find.shell.com/us/fuel/10052314-65845-cima-rd/en_US) and [Flying J in Primm](https://pilotcompany.com/locations/us/nv/jean/115-west-primm-blvd) remain leads. Check restroom hours and purchase rules at each. Community reviews near Primm do not confirm overnight availability. Check [Valley Wells construction](https://consmap.dot.ca.gov/consproject1.php?DISTEA=081J3304) before restoring directions.

For a confirmed change, update the appropriate listing and the northbound and southbound assertions in `tests/road-stops.test.mjs`. Compare both route orders and keep the existing stop identifier stable so same-day reports remain attached.

### Follow-up verification · December 20, 2026

Both production hosts served the north, south and valley guide entry pages. Each public feed returned 39 locations, 43 reviews and 161 photos. The US Apple listing advanced from 1.0.1 to 1.1 during verification. Store receipts remain recorded above.

- **Baker–Jean, both directions.** [Shell](https://find.shell.com/us/fuel/10052314-65845-cima-rd/en_US) identifies 24-hour fuel service at Cima Road. [Pilot](https://pilotcompany.com/locations/us/nv/jean/115-west-primm-blvd) identifies the Primm travel center. Neither confirms unrestricted restroom hours or purchase rules. [Caltrans project 08-1J3304](https://consmap.dot.ca.gov/consproject1.php?DISTEA=081J3304) was listed at 88% with estimated completion January 26, 2027. Construction progress does not establish reopening on either side.
- **Bear Valley–Lenwood.** [California’s project record](https://ceqanet.lci.ca.gov/2021120062/4) describes a proposed travel center. No verified public entrance or operating restroom found.
- **Kane–Baker.** [BLM’s route to Afton Canyon](https://www.blm.gov/visit/afton-canyon) includes three miles of graded dirt road. It remains excluded from urgent freeway recommendations.

Keep all three warnings in both directions. Record dated operator confirmation or field observations before reducing any gap. The connected-device check found a previously recognized iPhone 15 Pro Max unavailable to Xcode and no authorized Android phone. Simulator results do not satisfy the hardware checklist.

### December 21, 2026

Both production hosts passed HTTP checks for the three guide entry points and the reviews endpoint. A separate non-posting PEEVUE Test 1.4 (11) launched on a registered iPhone 15 Pro Max. The Xcode interaction service offered only simulators for UI automation. No Android handset was attached. The camera, location permission variants, offline access, screen readers and navigation timing still need field checks. The [Phase 3 notes](phase-three-restrooms.md) record exit sources, detour comparison and unchanged gaps.
