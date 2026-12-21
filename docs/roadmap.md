# PEEVUE product roadmap · Phases 1–7

The goal is to help a person find a suitable restroom and start directions within five seconds. Measure that on real phones, including with location permission denied. This is a target, not a measured result.

Web, iPhone and Android use one directory and moderation system. A facility can contain several restrooms. Keep reviews, photos and accessibility observations attached to the correct restroom. Report web deployment, mobile submission, store approval and public availability separately in the [release handoff](handoff.md).

## Phase 1 — Las Vegas and the I-15 launch

**In progress.** Start in Las Vegas, Henderson and North Las Vegas. Cover both the [LA to Las Vegas trip](https://peevue.com/?trip=north) and [return trip](https://peevue.com/?trip=south), including the I-10 approach. Include casinos, hotels, truck stops, gas stations, hospitals, offices, parks, public buildings and transit facilities. Show entry restrictions before directions.

- The homepage and [valley guide](https://peevue.com/?trip=vegas) separate community reviews from map suggestions. The initial 2,448 suggestions overlap geographically across the two guides. They are leads for research. They do not establish restroom availability.
- Each full direction has 18 planning stops including 11 location-specific restroom listings used to calculate gaps. Keep the two highway sides separate. Show service hours, closure cautions and source links. Never infer overnight bathroom access from fuel hours.
- Guests can write moderated reviews. Signed-in members can select **Verify restroom today** on a venue or planner stop and report availability, cleanliness, accessibility and purchase requirements. Another moderator must approve. The latest approved report shows its submission time without the contributor's name and expires at midnight Pacific. It does not change long-term ratings or operating hours.
- iOS 1.2 (9) and Android 1.2 (6) open the hosted guide from their native menus. They need network access. Keep US distribution, Apple manual release and Google's existing publishing setting.

**Finish when** both production domains pass smoke checks, physical-device checks are recorded, both builds have review receipts and the open coverage checks below have documented outcomes. Keep unresolved gaps visible.

| Priority segment | Current estimated gap | Verification action |
|---|---:|---|
| Baker to Jean | 61 mi | Check Cima Road and Primm first. Check [Valley Wells construction](https://consmap.dot.ca.gov/consproject1.php?DISTEA=081J3304) and [Caltrans QuickMap](https://quickmap.dot.ca.gov/) independently for each direction. |
| Bear Valley to Lenwood | 30 mi | Check a public entrance north of Victorville near the Apple Valley exits. Exclude proposed facilities until operating. |
| Clyde V. Kane to Baker | 29 mi | Confirm access on both sides and investigate intermediate exits. Keep remote or unpaved detours out of urgent recommendations. |

Aim for 15–25 miles between documented options. For each candidate record the date, source, access direction, entrance, hours, purchase or key requirement and accessibility. Retain warnings where the distance target cannot be met. A member tip alone cannot establish permanent hours. See the [release checklist](phase-one-release.md).

## Phase 2 — Faster discovery and road trips

**[Release candidate in testing](phase-two-finder.md).** iOS 1.3 (10) adds optional Apple Maps routing. Web and Android 1.3 (7) offer straight-line matches and directions in Maps. A dated stop list is downloadable through the shared guide.

Target behavior across all platforms — improve I Need to Go from straight-line proximity to the three best reachable matches. Apply required filters before ranking, use walking or driving times, account for current closures and surface fresh reports. Preserve a labeled fallback when routing fails. Add one-tap Apple Maps or Google Maps navigation.

Add a searchable map with photo previews and distinct symbols and text for recently verified, unverified and closed locations. Add optional direction detection, manual override, exit and detour estimates, advance gap warnings and downloaded stop lists that show their age offline.

**Finish when** a test route in each direction, an inaccessible crossing, denied GPS, a closed facility and loss of service all produce understandable results on all three platforms. Record time to navigation and check screen reader labels.

## Phase 3 — Restroom details

**[Staged for 1.4](phase-three-restrooms.md).** Separate building and restroom hours. Capture access rules, keys, parking, entrance and floor, mobility barriers, changing tables, family and all-gender options. Show the last cleaning report separately from the last visit. Preserve unknown values.

**Finish when** two bathrooms at one property can have different schedules, accessibility and photo galleries without duplicate facility records. Test overnight schedules, time zones and merges with historical reviews.

## Phase 4 — Community participation

**Partly available.** Extend badges, opt-in local rankings, favorites and same-day reports with helpful votes, organized galleries and opt-in alerts for saved locations. Protect private profiles and discourage duplicate or incentivized reports.

**Finish when** votes are unique per member and review, notification opt-out and logout stop delivery, and account deletion removes linked contributions according to the privacy notice. Test on physical iPhone and Android devices.

## Phase 5 — Moderation and operations

**Partly available.** Extend existing moderator tools in the same apps. Prioritize conflicting status reports, duplicate suggestions, inappropriate images and overdue requests. Show coverage gaps, queue age and aggregate usage without exposing private submissions. Keep sensitive decisions reviewable by people.

**Finish when** non-admins cannot access private queues, moderators cannot approve their own checks, and merge, move, undo, revoke and account restrictions have been tested without losing reviews or photos.

## Phase 6 — Regional expansion

**Underway in Nevada and on I-15.** Start with the launch area, then expand to Los Angeles and Orange County, San Diego and Southern California, Phoenix and Scottsdale, the Bay Area and eventually nationwide. Use licensed data, local verification and a moderation plan in each market.

**Finish each market** by auditing duplicate rates, route gaps, verified public access, overnight coverage and stale reports. Publish the measured gaps before advertising coverage. Recheck the prior market before starting the next.

## Phase 7 — Reliability and long-term maintenance

**Proposed.** Keep the growing directory useful. Schedule rechecks for stale listings and disputed hours, support verified facility managers, monitor service availability and crash reports, and rehearse recovery from a bad deployment or lost data. Review privacy, accessibility, data licensing and operating costs before scaling.

**Finish the first cycle** with a documented restore test in an isolated environment, a release rollback exercise, a cross-platform accessibility review and an owner and review date for each recurring check. Track freshness, failed searches and time to directions by region using privacy-preserving aggregates.

## Proposed release sequence

| iPhone / Android build | Focus |
|---|---|
| 9 / 6 | Phase 1 rollout and shared guide |
| 10 / 7 | Phase 2 finder, travel time and interactive map |
| 11 / 8 | Room details, I-15 exits and Google Maps trip comparison, opt-in route ranking |
| 12 / 9 | Phases 4 and 5 community and admin tools |
| Later releases | Phases 6 and 7 regional rollout and ongoing reliability |

Build numbers after the initial release are planning assumptions. Adjust them for store requirements and testing results.
