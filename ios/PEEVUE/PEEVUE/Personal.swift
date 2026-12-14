import AuthenticationServices
import Combine
import SwiftUI

@MainActor final class Personal: ObservableObject {
  @Published var saved: Set<String> { didSet { defaults.set(Array(saved), forKey: "saved") } }
  @Published var hidden: Set<String> { didSet { defaults.set(Array(hidden), forKey: "hidden") } }
  @Published var blocked: [String: String] { didSet { defaults.set(blocked, forKey: "blocked") } }
  private let defaults: UserDefaults
  init(defaults: UserDefaults = .standard) {
    self.defaults = defaults
    saved = Set(defaults.stringArray(forKey: "saved") ?? [])
    hidden = Set(defaults.stringArray(forKey: "hidden") ?? [])
    blocked = defaults.dictionary(forKey: "blocked") as? [String: String] ?? [:]
  }
  func toggle(_ id: String) {
    if !saved.insert(id).inserted { saved.remove(id) }
  }
  func visible(_ review: Review) -> Bool {
    !hidden.contains(review.id) && review.profileId.flatMap { blocked[$0] } == nil
  }
  func cover(for venue: Venue, in reviews: [Review]) -> String? {
    if blocked.isEmpty && hidden.isEmpty { return venue.photos.first }
    return reviews.first { $0.venueId == venue.id && visible($0) && !$0.photos.isEmpty }?.photos
      .first
  }
}

enum Support {
  static let address = "kaitehtao@gmail.com"
  static func mail(_ subject: String, body: String = "") -> URL {
    var parts = URLComponents()
    parts.scheme = "mailto"
    parts.path = address
    parts.queryItems = [.init(name: "subject", value: subject), .init(name: "body", value: body)]
    return parts.url ?? URL(string: "mailto:kaitehtao@gmail.com")!
  }
}

struct MemberSettings: View {
  @EnvironmentObject var inbox: Inbox
  var onDeleted: () -> Void
  @State private var confirming = false
  @State private var deleted = false
  @State private var email = ""
  @State private var password = ""
  @EnvironmentObject var account: Account
  @EnvironmentObject var personal: Personal
  @Environment(\.dismiss) private var dismiss
  var body: some View {
    NavigationStack {
      Form {
        Section {
          if let session = account.session {
            Label(session.user.email ?? "Signed in", systemImage: "person.crop.circle.fill")
            NavigationLink("My profile") { MemberProfileView() }
            NavigationLink {
              InboxList()
            } label: {
              Label("Messages", systemImage: "bubble.left.and.bubble.right")
            }.badge(inbox.unread.count)
            NavigationLink("My reviews and photos") { ReviewHistory() }
            ReviewActivity().id(session.user.id)
            Button("Sign out") { account.signOut() }
            Button("Delete account", role: .destructive) { confirming = true }
              .confirmationDialog(
                "Permanently delete your PEEVUE account?", isPresented: $confirming,
                titleVisibility: .visible
              ) {
                Button("Delete my account permanently", role: .destructive) {
                  Task {
                    if await account.deleteAccount(id: session.user.id) {
                      personal.saved = []
                      personal.hidden = []
                      personal.blocked = [:]
                      email = ""
                      password = ""
                      deleted = true
                      onDeleted()
                    }
                  }
                }
                Button("Cancel", role: .cancel) {}
              } message: {
                Text(
                  "This removes your shared account from the app and peevue.com, including your profile, linked reviews, photos and conversations. Saved places and filters on this iPhone will be cleared. Guest submissions remain. This cannot be undone."
                )
              }
          } else {
            if deleted { Text("Your PEEVUE account has been deleted.") }
            if account.emailEnabled {
              TextField("Email", text: $email).keyboardType(.emailAddress).textContentType(
                .username
              ).textInputAutocapitalization(.never).autocorrectionDisabled()
              SecureField("Password", text: $password).textContentType(.password)
              Button("Sign in with email") {
                Task {
                  await account.passwordLogin(email, password: password)
                  password = ""
                  deleted = false
                }
              }.disabled(email.isEmpty || password.isEmpty)
            }
            if account.appleEnabled {
              SignInWithAppleButton(
                .signIn, onRequest: account.prepare,
                onCompletion: { result in Task { await account.finish(result) } }
              )
              .frame(height: 48).disabled(account.busy)
            }
            Link("Create a PEEVUE account", destination: API.site.appending(path:"account").appending(queryItems:[URLQueryItem(name:"mode",value:"signup")]))
            if account.googleEnabled {
              Button("Continue with Google") { account.google() }.frame(maxWidth: .infinity)
                .buttonStyle(.bordered).controlSize(.large).disabled(account.busy)
            }
            if !account.appleEnabled && !account.googleEnabled && !account.emailEnabled {
              Button("Refresh sign-in options") { Task { await account.configure() } }
            }
          }
          if let error = account.error { Text(error).font(.footnote).foregroundStyle(.red) }
        } header: {
          Text("PEEVUE account")
        } footer: {
          Text(
            "Sign in to link reviews with your peevue.com account. You can also review as a guest.")
        }
        Section {
          ForEach(personal.blocked.keys.sorted(), id: \.self) { id in
            HStack {
              Text(personal.blocked[id] ?? "Member")
              Spacer()
              Button("Unblock") { personal.blocked[id] = nil }
            }
          }
          if !personal.hidden.isEmpty {
            Button("Restore hidden reviews (\(personal.hidden.count))") { personal.hidden = [] }
          }
          if personal.hidden.isEmpty && personal.blocked.isEmpty {
            Text("No reviews or members hidden.").foregroundStyle(.secondary)
          }
        } header: {
          Text("Hidden on this iPhone")
        } footer: {
          Text(
            "Blocking hides reviews and photos from public profiles in this app. For private or guest posts you can hide each review."
          )
        }
        Section("Help and privacy") {
          Link("Privacy policy", destination: API.site.appending(path: "privacy"))
          Link("Contact support", destination: Support.mail("PEEVUE for iPhone"))
          Text(Support.address).font(.caption).textSelection(.enabled)
          Text(
            "Saved places and hidden reviews stay on this iPhone. Near me sorts on this device. Camera suggestions use your location with Apple Maps. Submitted venue addresses and approved reviews are public."
          ).font(.footnote)
        }
      }.disabled(account.busy).interactiveDismissDisabled(account.busy).navigationTitle("Account")
        .toolbar { Button("Done") { dismiss() }.disabled(account.busy) }
        .task {
          account.error = nil
          await account.configure()
        }
    }.tint(.pine).preferredColorScheme(.light)
  }
}

struct ReviewControls: View {
  let review: Review
  @EnvironmentObject var personal: Personal
  @EnvironmentObject var account: Account
  @State private var reporting = false
  @State private var category = "Privacy or safety"
  @State private var details = ""
  var body: some View {
    Menu {
      Button("Report review", systemImage: "flag") { reporting = true }
      Button("Hide review", systemImage: "eye.slash") { personal.hidden.insert(review.id) }
      if let author = review.profileId, author != account.session?.user.id {
        Button(
          "Block member on this iPhone", systemImage: "person.crop.circle.badge.minus",
          role: .destructive
        ) {
          personal.blocked[author] = review.name
        }
      }
    } label: {
      Label("Review options", systemImage: "ellipsis.circle").font(.subheadline)
    }
    .sheet(isPresented: $reporting) {
      NavigationStack {
        Form {
          Picker("Reason", selection: $category) {
            ForEach(
              ["Privacy or safety", "Abusive content", "Misleading information", "Spam", "Other"],
              id: \.self
            ) { Text($0) }
          }
          TextField("Details (optional)", text: $details, axis: .vertical).lineLimit(3...6)
          Section {
            Link(
              "Open email to moderators",
              destination: Support.mail(
                "PEEVUE report · \(category)",
                body: "Review ID: \(review.id)\nReason: \(category)\n\(details.prefix(750))"))
            Text(
              "Send the message in your email app to file this report. Your email address is visible to the moderator."
            ).font(.footnote)
            Text("\(Support.address)\nReview ID: \(review.id)").font(.caption).textSelection(
              .enabled)
          }
        }.navigationTitle("Report review").toolbar { Button("Done") { reporting = false } }
      }
    }
  }
}
