# Phase 2 finder · release candidate

Web and mobile changes are staged on `codex/phase-two-finder`. The proposed mobile versions are iOS 1.3 (10) and Android 1.3 (7). Existing store submissions remain separate.

## What to test

1. Start with location denied. Search by address, switch from list to map, select a marker and open its photos. Verify keyboard and screen reader labels as well as touch targets. The map legend distinguishes unverified access, restrictions, an available report today and unavailable facilities.
2. Allow precise location while parked. Use **I Need to Go!**, choose requirements and a minimum rating, then close and reopen the client. Requirements and walking or driving preference should persist without storing GPS fixes as preferences. Reset filters and repeat with approximate location.
3. Check that at most three matches appear. A known closure, outside-hours schedule or negative same-day availability report must override a positive rating. A reported barrier or required purchase must exclude the property when the corresponding requirement conflicts. Check overnight hours and midnight Pacific report expiry with test data.
4. On iPhone, use the Walk or Drive menu to opt into Apple Maps travel times. Compare routes to up to six candidates including a site across a barrier. Verify that a destination with no route is excluded. With the service unavailable, verify explicit straight-line fallback. On Android and web, check the destination and travel mode in Maps. These clients have no configured route matrix service. Their ordering uses distance and the maps provider supplies the route after selection.
5. Open each I-15 direction from the mobile guide menu or website. Change the starting town, inspect the next gap, save a dated text list and open it without connectivity. Verify a reported closure removes the directions button and widens the relevant gap. The downloaded file is a static planning aid. It excludes precise GPS coordinates, current user reports and navigation. With two separate location requests a mile or more apart, check that travel opposite the chosen direction prompts a manual correction. No background tracking.
6. Record time to navigation, including location prompt time separately. The five-second target remains unmeasured. Validate GPS behavior on physical iPhone and Android hardware before claiming completion.

## Release order

Deploy the website and Worker together first. The public reviews feed adds a per-venue `finder` object with a status, display label and conflicting requirements. Old clients can ignore it. New clients on an older backend cannot apply the new same-day checks. Recheck both hosts, updated privacy text and both route orders before distributing mobile updates. For iOS 1.3 (10), automatic release after approval was selected. US-only availability and the existing Google publishing settings remain in place. Do not replace pending submissions without a release decision.

Remaining work includes reliable exit and detour times, real-device verification, testing the map with assistive technology, and optional live web and Android travel-time ranking if a suitable service becomes available. Do not send user coordinates to a public routing demo or enable billing to fill that gap.

## Version 1.3 store materials

### iOS Build 10

I Need to Go! is easier to read. Save your restroom preferences, see up to three matches and preview photos from the map. Choose Walk or Drive and opt into Apple Maps travel times to compare nearby routes. Check the I-15 guide for gaps and save a stop list before you lose service.

### TestFlight checks

Check that the I Need to Go! label stays readable as the list loads. Try precise location, denied location and a manual search. Compare walking and driving, try the optional Apple Maps route times and check that filters survive relaunch. Open a map preview and both directions of the I-15 guide. Please include your device model and iOS version in feedback.

### Apple review notes

Version 1.3 (10). Guest browsing and guest photo reviews are available. Use the supplied review account under Account to access messaging. From Explore, open Filters, choose requirements, then tap I Need to Go! Allow location for nearby results or search manually if denied. Use the Walk or Drive menu to opt into route comparisons via Apple Maps. When routing is unavailable the app labels straight-line distances. Tap Map and select a marker for a preview. The I-15 and Las Vegas menu opens the web guide. Select a direction, expand Plan breaks and save the offline stop list. The browser uses a separate sign-in for member reports. No public submission is required.

### Android Build 7

I Need to Go! has a larger button with bold white text. Save your filters, see up to three matches by straight-line distance and open Google Maps for walking or driving directions. Preview locations on the map and save an offline stop list from the I-15 guide.
