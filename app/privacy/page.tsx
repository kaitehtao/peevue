import type {Metadata} from "next";
export const metadata:Metadata={title:"Privacy Policy | PEEVUE",alternates:{canonical:"https://peevue.com/privacy"}};
import { Header, Footer } from "@/components/community/header";

export default function Privacy() {
  return <><Header /><main style={{ maxWidth: 800, margin: "60px auto", padding: "0 24px", lineHeight: 1.8 }}>
    <p className="eyebrow">YOUR PRIVACY</p>
    <h1>PEEVUE privacy policy</h1>
    <p>Updated December 13, 2026. This page describes how peevue.com and the PEEVUE iPhone app handle information when you browse bathrooms, create an account, or contribute reviews and photos.</p>
    <h2>Account information</h2>
    <p>Google sign-in shares your Google account identifier, email address, and basic profile information with PEEVUE and our authentication provider, Supabase. We use this information to authenticate you, associate submissions with your account, and verify administrator access where authorized. PEEVUE does not receive your Google password or request access to Gmail. Email and password accounts are also managed by Supabase. Your browser stores a sign-in session so you can stay signed in.</p>
    <h2>PEEVUE on iPhone</h2>
    <p>You can browse and contribute as a guest. If you sign in, the app stores your session in the iPhone Keychain. Signing out removes it. Saved places, hidden reviews and blocked members are local to the device. Near me uses your location on the device to sort venues. Your current coordinates are not attached to reviews. Opening directions shares the destination with Apple Maps. A venue address and visit date you submit may reveal where you have been.</p>
    <p>The app uses the camera or selected library images only when you request it. It resizes images and converts them to JPEG. Unsubmitted drafts stay in memory until discarded or the app closes. Reports sent through your email app include your sender address, the review identifier and the information you choose to send. We use these details to respond to reports. The app does not track you across other companies’ apps or websites.</p>
    <h2>Reviews and photos</h2>
    <p>We store the display name, cleanliness rating, review text, visit details, bathroom access code if supplied, venue information, and photos you submit. Approved contributions are public, including the submitted display name and bathroom location. Your account email is not included in public review responses. Pending and rejected submissions are available to administrators for moderation; signed-in contributors can view their own submissions. Guest submissions do not require an account.</p>
    <p>Photos are processed to remove embedded metadata before storage. Approved photos are publicly viewable; unapproved photos remain in private storage. Please avoid uploading people, personal information, or private access codes you are not authorized to share.</p>
    <h2>Community profiles and messages</h2>
    <p>Community profiles are private by default. Publishing a profile makes its display name, bio, chosen photo, and approved review history public. Email is hidden unless you explicitly enable the public email contact link. Turning off your public profile hides it and disables new incoming messages. Messages are visible to their sender and recipient; administrators can review reported messages. Blocking prevents new messages and follows but does not delete existing conversations. Profile photos have embedded metadata removed. Private messages are not end-to-end encrypted. Profiles, follows, messages, and reports are stored in Supabase; email notifications are not sent.</p>
    <h2>Location</h2>
    <p>Using your current location is optional and requires browser permission. Location is requested when you choose that feature, rather than tracked in the background. You can enter an address manually. Saved property addresses are automatically geocoded to place approximate map pins using the U.S. Census geocoder or OpenStreetMap Nominatim. Address searches or rounded coordinates may also be sent to OpenStreetMap Nominatim to identify the property. Submitted venue addresses and coordinates may be published after moderation. Account emails, names, and review text are not sent to the geocoder.</p>
    <h2>Service providers and security</h2>
    <p>Cloudflare hosts the website and processes requests. Supabase provides authentication, database services, and photo storage. Google processes Google sign-in. These providers process information needed to operate their services. Requests include technical information such as an IP address; PEEVUE uses a keyed hash of the IP address for submission and location-search limits. Administrators can access submissions and moderation records to maintain the service.</p>
    <h2>Retention and your choices</h2>
    <p>Accounts, contributions, and moderation records are retained to operate the service. Rejected or excluded photos are not automatically deleted. You can update your account display name on the account page; this does not rewrite previously submitted review names. For access, correction or help with individual contributions, use the support email below.</p>
    <h2>Delete your PEEVUE account</h2>
    <p>Sign in and open <a href="/account#delete-account">Account → Delete account</a> on the website or in the iPhone app. Confirm deletion within 15 minutes of signing in. If prompted, sign out and sign in again. This permanently removes your shared account, profile, linked reviews and photos, conversations, follows and blocks. The app clears favorites and filters on the iPhone you use for deletion. On other devices, local preferences remain until you clear them or remove the app.</p>
    <p>Guest contributions are not linked to an account. Shared place listings remain in the directory. If deletion is interrupted, some records may already be removed. Retry to finish. Signing out alone does not delete your account.</p>
    <h2>Contact and updates</h2>
    <p>For privacy questions, email <a href="mailto:kaitehtao@gmail.com">kaitehtao@gmail.com</a>. Changes to this policy will be posted here with an updated date.</p>
  </main><Footer /></>;
}
