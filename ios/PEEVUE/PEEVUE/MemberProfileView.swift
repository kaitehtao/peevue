import PhotosUI
import SwiftUI

struct MemberProfileView: View {
  @EnvironmentObject var account: Account
  @Environment(\.dismiss) private var dismiss
  @State private var profile = MemberProfile()
  @State private var avatar: String?
  @State private var image: Data?
  @State private var selection: PhotosPickerItem?
  @State private var busy = false
  @State private var loaded = false
  @State private var problem: String?
  var body: some View {
    Form {
      if let problem { Text(problem).foregroundStyle(.red) }
      if loaded {
        Section("My profile") {
          HStack {
            if let image, let ui = UIImage(data: image) {
              Image(uiImage: ui).resizable().scaledToFill().frame(width: 66, height: 66).clipShape(
                Circle())
            } else if let avatar, profile.remove_photo != true {
              AsyncImage(url: URL(string: avatar)) {
                $0.resizable().scaledToFill()
              } placeholder: {
                ProgressView()
              }.frame(width: 66, height: 66).clipShape(Circle())
            }
            PhotosPicker("Choose photo", selection: $selection, matching: .images).buttonStyle(
              .borderless)
          }
          if image != nil || (avatar != nil && profile.remove_photo != true) {
            Button("Remove photo", role: .destructive) {
              profile.remove_photo = true
              image = nil
              selection = nil
            }
          }
          TextField("Display name", text: $profile.display_name)
          TextField("Short bio", text: $profile.bio, axis: .vertical).lineLimit(2...6)
        }
        Section {
          Toggle("Public profile", isOn: $profile.is_public).onChange(of: profile.is_public) {
            _, v in
            if !v {
              profile.allow_messages = false
              profile.share_email = false
            }
          }
          if profile.is_public {
            Toggle("Allow private messages", isOn: $profile.allow_messages)
            if profile.share_email { Toggle("Show my email publicly", isOn: $profile.share_email) }
          }
        } footer: {
          Text(
            "A public profile shows your photo, name, bio and approved review history on PEEVUE. Both members must enable messages. Verify your email before sending."
          )
        }
        Button("Save profile") { Task { await save() } }.disabled(
          !(2...50).contains(
            profile.display_name.trimmingCharacters(in: .whitespacesAndNewlines).utf16.count)
            || profile.bio.utf16.count > 500)
      } else if !busy {
        Button("Retry") { Task { await load() } }
      }
      if busy { ProgressView() }
    }.disabled(busy).navigationTitle("Edit profile").task { await load() }
      .onChange(of: selection) { _, picked in
        guard let picked else { return }
        busy = true
        Task {
          defer {
            busy = false
            selection = nil
          }
          do {
            guard let bytes = try await picked.loadTransferable(type: Data.self),
              let ui = UIImage(data: bytes)
            else { throw API.Failure("Choose another photo.") }
            image = try JPEG.resize(ui)
            profile.remove_photo = false
            problem = nil
          } catch { problem = error.localizedDescription }
        }
      }
  }
  func load() async {
    busy = true
    defer { busy = false }
    do {
      let result: ProfileResponse = try await account.fetchMember(.profile)
      profile = result.profile ?? MemberProfile()
      avatar = result.avatarUrl
      loaded = true
      problem = nil
    } catch { problem = error.localizedDescription }
  }
  func save() async {
    busy = true
    defer { busy = false }
    do {
      let request = try MemberEndpoint.profile.upload(
        JSONEncoder().encode(profile), images: image.map { [$0] } ?? [])
      try await account.saveMember(request)
      dismiss()
    } catch { problem = error.localizedDescription }
  }
}
