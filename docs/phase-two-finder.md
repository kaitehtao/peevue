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

Deploy the website and Worker together first. The public reviews feed adds a per-venue `finder` object with a status, display label and conflicting requirements. Old clients can ignore it. New clients on an older backend cannot apply the new same-day checks. Recheck both hosts, updated privacy text and both route orders before distributing mobile updates. Keep iOS manual release, US availability and the existing Google publishing settings. Do not replace pending submissions without a release decision.

Remaining work includes reliable exit and detour times, real-device verification, testing the map with assistive technology, and optional live web and Android travel-time ranking if a suitable service becomes available. Do not send user coordinates to a public routing demo or enable billing to fill that gap.
