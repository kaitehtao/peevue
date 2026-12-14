import Combine
import SwiftUI

@MainActor final class Inbox: ObservableObject {
  @Published var box: Mailbox?
  @Published var blocked = [Member]()
  @Published var directory = [Member]()
  @Published var error: String?
  @Published var banner = false
  private var generation = 0
  private var known = Set<String>()
  var exclusions: Set<String> { Set(blocked.map(\.id)) }
  var visible: [Letter] { box?.visible(excluding: exclusions) ?? [] }
  var unread: [Letter] { box?.unread(excluding: exclusions) ?? [] }
  var people: [Member] {
    guard let box else { return [] }
    var seen = Set<String>()
    return (directory + box.profiles).filter {
      $0.id != box.userId && !exclusions.contains($0.id) && seen.insert($0.id).inserted
    }
  }
  func reset() {
    generation += 1
    box = nil
    blocked = []
    directory = []
    known = []
    error = nil
    banner = false
  }
  func refresh(_ account: Account, contacts: Bool = false) async {
    guard let owner = account.session?.user.id else {
      reset()
      return
    }
    generation += 1
    let revision = generation
    do {
      let restrictions: Blocks = try await account.fetchMember(.social)
      let result: Mailbox = try await account.fetchMember(.messages)
      guard revision == generation, owner == account.session?.user.id, result.userId == owner else {
        return
      }
      blocked = restrictions.blocked
      let ids = Set(result.unread(excluding: exclusions).map(\.id))
      if box != nil && !ids.subtracting(known).isEmpty { banner = true }
      if ids.isEmpty { banner = false }
      known = ids
      box = result
      error = nil
      if contacts {
        let data: Directory = try await account.fetchMember(.members)
        if revision == generation && owner == account.session?.user.id { directory = data.members }
      }
    } catch {
      if revision == generation && !Task.isCancelled { self.error = error.localizedDescription }
    }
  }
}
struct InboxList: View {
  @EnvironmentObject var account: Account
  @EnvironmentObject var inbox: Inbox
  @State private var query = ""
  @State private var busy = false
  var body: some View {
    List {
      if let error = inbox.error { Text(error).foregroundStyle(.red) }
      Section {
        NavigationLink("Profile and message permissions") { MemberProfileView() }
      } footer: {
        Text(
          "For verified members with public profiles and messaging enabled. New message alerts appear while PEEVUE is open."
        )
      }
      if inbox.box == nil && inbox.error == nil {
        ProgressView()
      } else {
        let chats = inbox.people.filter { p in
          inbox.visible.contains { $0.sender == p.id || $0.recipient == p.id }
        }
        Section("Conversations") {
          if chats.isEmpty {
            Text("No conversations yet. Choose a member below.").foregroundStyle(.secondary)
          }
          ForEach(chats.filter(matches)) { person in row(person) }
        }
        Section("Community") {
          ForEach(inbox.people.filter(matches)) { person in row(person) }
        }
        if !inbox.blocked.isEmpty {
          Section("Blocked members") {
            ForEach(inbox.blocked) { p in
              Button("Unblock " + p.display_name) {
                busy = true
                Task {
                  defer { busy = false }
                  do {
                    try await account.action(.social, ["action": "unblock", "target": p.id])
                    await inbox.refresh(account, contacts: true)
                  } catch { inbox.error = error.localizedDescription }
                }
              }.disabled(busy)
            }
          }
        }
      }
    }.navigationTitle("Messages").searchable(text: $query, prompt: "Find a member").task {
      inbox.banner = false
      await inbox.refresh(account, contacts: true)
    }.refreshable { await inbox.refresh(account, contacts: true) }
  }
  func matches(_ person: Member) -> Bool {
    query.isEmpty || person.display_name.localizedCaseInsensitiveContains(query)
  }
  func row(_ person: Member) -> some View {
    NavigationLink {
      Conversation(person: person)
    } label: {
      HStack {
        if person.hasAvatar == true {
          AsyncImage(url: API.site.appending(path: "api/members/" + person.id + "/avatar")) {
            $0.resizable().scaledToFill()
          } placeholder: {
            Image(systemName: "person.circle")
          }.frame(width: 42, height: 42).clipShape(Circle())
        }
        VStack(alignment: .leading) {
          Text(person.display_name).bold()
          if let bio = person.bio, !bio.isEmpty { Text(bio).font(.caption).lineLimit(2) }
        }
        Spacer()
        let count = inbox.unread.filter { $0.sender == person.id }.count
        if count > 0 {
          Text(String(count)).padding(7).background(Color.lime, in: Circle()).accessibilityLabel(
            "\(count) unread")
        }
      }
    }
  }
}

struct Conversation: View {
  let person: Member
  @EnvironmentObject var account: Account
  @EnvironmentObject var inbox: Inbox
  @Environment(\.dismiss) private var dismiss
  @State private var text = ""
  @State private var reporting: String?
  @State private var reason = ""
  @State private var confirmBlock = false
  @State private var busy = false
  @State private var message: String?
  var letters: [Letter] {
    inbox.visible.filter { $0.sender == person.id || $0.recipient == person.id }.reversed()
  }
  var body: some View {
    VStack(spacing: 8) {
      if let message { Text(message).font(.callout).padding(.horizontal) }
      if let error = inbox.error { Text(error).foregroundStyle(.red) }
      if let bio = person.bio, !bio.isEmpty { Text(bio).font(.callout).padding(.horizontal) }
      if person.hasAvatar != nil {
        Link("View public profile", destination: API.site.appending(path: "members/" + person.id))
          .font(.caption)
      }
      ScrollView {
        LazyVStack(spacing: 10) {
          ForEach(letters) { letter in
            let incoming = letter.sender == person.id
            VStack(alignment: incoming ? .leading : .trailing, spacing: 4) {
              Text(verbatim: letter.body).padding(12).background(
                incoming ? Color.white : Color.lime, in: RoundedRectangle(cornerRadius: 16))
              HStack {
                Text(
                  String(letter.created_at.prefix(16)).replacingOccurrences(of: "T", with: " ")
                    + " UTC"
                ).font(.caption2).foregroundStyle(.secondary)
                if incoming { Button("Report") { reporting = letter.id }.font(.caption) }
              }
            }.frame(maxWidth: .infinity, alignment: incoming ? .leading : .trailing)
              .task(id: letter.read_at) {
                if incoming && letter.read_at == nil {
                  do {
                    try await account.action(.messages, ["action": "read", "id": letter.id])
                    if let i = inbox.box?.messages.firstIndex(where: { $0.id == letter.id }) {
                      inbox.box?.messages[i].read_at = "read"
                    }
                  } catch { if !Task.isCancelled { message = error.localizedDescription } }
                }
              }
          }
        }.padding()
      }.defaultScrollAnchor(.bottom).background(Color.paper).refreshable {
        await inbox.refresh(account)
      }
      if person.allow_messages != false && !inbox.exclusions.contains(person.id) {
        HStack {
          TextField("Private message", text: $text, axis: .vertical).lineLimit(1...5)
            .textFieldStyle(.roundedBorder).disabled(busy)
          Button("Send", systemImage: "arrow.up.circle.fill") {
            perform(.messages, ["action": "send", "recipient": person.id, "body": text])
          }.labelStyle(.iconOnly).font(.title).disabled(
            busy
              || !(1...2000).contains(
                text.trimmingCharacters(in: .whitespacesAndNewlines).utf16.count)
          )
        }.padding(.horizontal)
      } else {
        Text("Messaging unavailable").foregroundStyle(.secondary)
      }
    }.navigationTitle(person.display_name).navigationBarTitleDisplayMode(.inline)
      .toolbar { Button("Block", role: .destructive) { confirmBlock = true }.disabled(busy) }
      .confirmationDialog(
        "Block this member on PEEVUE? This stops new messages and removes follows.",
        isPresented: $confirmBlock, titleVisibility: .visible
      ) {
        Button("Block member", role: .destructive) {
          perform(.social, ["action": "block", "target": person.id])
        }
      }
      .alert(
        "Report this message",
        isPresented: Binding(get: { reporting != nil }, set: { if !$0 { reporting = nil } })
      ) {
        TextField("Reason (5–500 characters)", text: $reason)
        Button("Cancel", role: .cancel) { reason = "" }
        Button("Send report") {
          if let id = reporting {
            perform(.messages, ["action": "report", "id": id, "reason": reason])
          }
        }.disabled(
          busy
            || !(5...500).contains(
              reason.trimmingCharacters(in: .whitespacesAndNewlines).utf16.count)
        )
      } message: {
        Text("PEEVUE moderators can read reported messages.")
      }
  }
  func perform(_ endpoint: MemberEndpoint, _ fields: [String: String]) {
    guard !busy else { return }
    busy = true
    message = nil
    Task {
      defer { busy = false }
      do {
        try await account.action(endpoint, fields)
        if fields["action"] == "send" { text = "" }
        if fields["action"] == "report" {
          reason = ""
          message = "Report sent for moderation."
        }
        if fields["action"] == "block" {
          inbox.blocked.append(person)
          dismiss()
        }
        await inbox.refresh(account, contacts: true)
      } catch { message = error.localizedDescription }
    }
  }
}
