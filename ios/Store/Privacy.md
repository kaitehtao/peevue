# PEEVUE iPhone privacy disclosure worksheet

App Privacy was published for build 4. Verify the Apple Maps lookup disclosure before distributing build 5. Match disclosures to the actual build and deployed services.

## App Privacy answers to review

| Data | How the app uses it | Suggested disclosure |
| --- | --- | --- |
| Name and email | Optional sign-in, public review display name and moderator email replies | Contact info, linked, app functionality |
| User ID | Supabase account, provider identifiers and review ownership | Identifiers, linked, app functionality |
| Photos | Up to five optional images, redrawn as JPEG and sanitized by the server before private storage | Photos or videos, linked, app functionality |
| Review text, venue and rating | Publication after moderation and administration of pending posts | Other user content, linked, app functionality |
| Reports and support | Email sent by the user with the review ID, reason and optional text | Customer support, linked if identifiable, app functionality |
| Location | Near me sorts locally. Build 5 uses location with Apple Maps for nearby business suggestions. A submitted venue address may disclose where the author visited. The service may geocode a venue. | Precise location for submitted venues, linked, app functionality. The device position used for sorting stays local. |
| Technical data | Cloudflare handles requests. The service uses a keyed IP hash for abuse limits. | Other data for abuse prevention, app functionality. The quota key is a keyed hash of the network address. |

No advertising or cross-app tracking SDK is integrated. No background location access is requested. Favorites, blocked profile IDs, blocked display names and hidden review IDs stay in local preferences until restored or the app is removed. Authentication tokens are kept in the device Keychain. App credentials and photo drafts are never included in the Git repository.

## Mobile policy summary

When you use the PEEVUE iPhone app, you can browse or contribute as a guest. Optional sign-in uses Supabase with the providers enabled for your account. The app stores session credentials in the iPhone Keychain. Signing out removes the local session. If you use Apple’s private relay, we may receive a relay email address.

Near me uses your position on this iPhone to sort places. It does not add your current coordinates to a review. With permission, taking a camera photo with a blank place or tapping Find nearby businesses uses your location with Apple Maps to suggest places. Opening directions shares the selected venue address with Apple Maps. Submitted venue addresses may be geocoded and published. Your visit date and review may reveal where you have been.

The app opens the camera only at your request. The photo picker gives PEEVUE access to the images you choose. Images are resized and converted to JPEG. Drafts remain in memory until you submit, dismiss or close the app. Do not include people, faces, identifying details or private material in photos. Approved reviews and selected photos are public. Unapproved content is retained for moderation as described in the main policy.

Favorites and hidden items apply to this iPhone. Blocking a public profile filters its reviews and photos in this app. Email reports are sent only when you send the message in your email app. They include your sender address, the review ID, the selected reason and any text you add. Open Account → Delete account on either platform to permanently remove the shared account and its linked content. Guest reviews remain separate.

## Public release checks

- The mobile policy and support contact are live at https://peevue.com/privacy.
- Verify the shared deletion flow with an isolated account. Build 3 supports in-app deletion and email sign-in. Add provider revocation before enabling Sign in with Apple.
- Verify the reporting inbox, response coverage, blocking semantics, safety rules and timely moderation. Complete the user-generated content and age-rating questions with the account holder.
- Review Apple’s [privacy definitions](https://developer.apple.com/app-store/app-privacy-details/), [account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/) and [review guidelines](https://developer.apple.com/app-store/review/guidelines/).

## Build 6 changes

Disclose Emails or Text Messages for private member conversations, linked to identity for app functionality without tracking. Existing name, user ID, photo, email, support and user content disclosures also cover member profiles, avatars and reports. Check Messaging and Chat in the age rating questionnaire. Public profiles and direct messaging both require opt-in. Do not put review credentials in the repository.
