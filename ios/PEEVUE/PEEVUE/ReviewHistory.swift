import PhotosUI
import SwiftUI

struct HistoryResponse: Decodable {
  let reviews: [OwnedReview]
  let isAdmin: Bool
}
struct OwnedReview: Decodable, Identifiable {
  struct Property: Decodable { let name: String }
  let id, updated_at, visited, status: String
  let photo_keys, photos: [String]
  let proposed_venue, venues: Property?
  let passcode, moderation_note: String?
  var display_name, body: String
  var rating: Int
  var title: String {
    (status == "approved" ? venues?.name : proposed_venue?.name) ?? venues?.name
      ?? "Bathroom review"
  }
  func edit(keeping: Set<String>, adding: [Data]) throws -> URLRequest {
    let keys = photo_keys.filter { keeping.contains($0) }
    guard keys.count == keeping.count, keys.count + adding.count <= 5, (1...5).contains(rating)
    else { throw API.Failure("Check your rating and photos.") }
    let fields: [String: Any] = [
      "id": id, "updatedAt": updated_at, "name": display_name,
      "body": Draft.summary(rating: rating, notes: body), "rating": rating, "visited": visited,
      "passcode": passcode ?? "", "keepPhotos": keys,
    ]
    return try MemberEndpoint.edit.upload(
      JSONSerialization.data(withJSONObject: fields), images: adding)
  }
}
struct ReviewHistory: View {
  @EnvironmentObject var account: Account
  @State private var data: HistoryResponse?
  @State private var issue: String?
  var body: some View {
    List {
      if let issue {
        Text(issue).foregroundStyle(.red)
        Button("Retry") { Task { await load() } }
      }
      if let data {
        if data.reviews.isEmpty { Text("Reviews you submit while signed in will appear here.") }
        ForEach(data.reviews) { review in
          NavigationLink {
            EditReview(review: review, admin: data.isAdmin)
          } label: {
            VStack(alignment: .leading, spacing: 6) {
              Text(review.title).font(.headline)
              Text(review.body).lineLimit(2)
              Text(
                review.visited + " · " + review.status.capitalized + " · " + String(review.rating)
                  + "/5"
              ).font(.caption).foregroundStyle(.secondary)
            }
          }
        }
      } else if issue == nil {
        ProgressView()
      }
    }.navigationTitle("My reviews").task { await load() }.refreshable { await load() }
  }
  func load() async {
    do {
      data = try await account.fetchMember(.me)
      issue = nil
    } catch { if !Task.isCancelled { issue = error.localizedDescription } }
  }
}
struct EditReview: View {
  @EnvironmentObject var account: Account
  @Environment(\.dismiss) private var dismiss
  @State private var entry: OwnedReview
  let admin: Bool
  @State private var keep: Set<String>
  @State private var added: [Data] = []
  @State private var selection: [PhotosPickerItem] = []
  @State private var camera = false
  @State private var consent = false
  @State private var busy = false
  @State private var errorText: String?
  init(review: OwnedReview, admin: Bool) {
    var initial = review
    let prefix = "Cleanliness: " + String(review.rating) + "/5"
    if initial.body == prefix {
      initial.body = ""
    } else if initial.body.hasPrefix(prefix + " · ") {
      initial.body = String(initial.body.dropFirst(prefix.count + 3))
    }
    _entry = State(initialValue: initial)
    _keep = State(initialValue: Set(review.photo_keys))
    self.admin = admin
  }
  var body: some View {
    Form {
      Section(entry.title) {
        if let note = entry.moderation_note, !note.isEmpty { Text(note) }
        TextField("Display name", text: $entry.display_name)
        Picker("Cleanliness", selection: $entry.rating) {
          ForEach(1...5, id: \.self) { Text("\($0)/5").tag($0) }
        }
        TextField("Optional comment", text: $entry.body, axis: .vertical)
        if entry.body.trimmingCharacters(in: .whitespacesAndNewlines).utf16.count < 10 {
          Text(Draft.summary(rating: entry.rating, notes: entry.body)).font(.footnote)
        }
      }
      Section("Photos · \(keep.count+added.count) of 5") {
        ForEach(entry.photo_keys.indices, id: \.self) { index in
          let key = entry.photo_keys[index]
          HStack {
            if index < entry.photos.count {
              AsyncImage(url: URL(string: entry.photos[index])) {
                $0.resizable().scaledToFill()
              } placeholder: {
                Image(systemName: "photo")
              }.frame(width: 64, height: 64).clipped()
            }
            Toggle(
              "Keep photo \(index+1)",
              isOn: Binding(
                get: { keep.contains(key) },
                set: { if $0 { keep.insert(key) } else { keep.remove(key) } })
            ).disabled(!keep.contains(key) && keep.count + added.count >= 5)
          }
        }
        ForEach(added.indices, id: \.self) { index in
          HStack {
            if let photo = UIImage(data: added[index]) {
              Image(uiImage: photo).resizable().scaledToFill().frame(width: 64, height: 64)
                .clipped()
            }
            Button("Remove new photo", role: .destructive) { added.remove(at: index) }
          }
        }
        if keep.count + added.count < 5 {
          PhotosPicker(
            "Choose photos", selection: $selection, maxSelectionCount: 5 - keep.count - added.count,
            matching: .images)
          if UIImagePickerController.isSourceTypeAvailable(.camera) {
            Button("Take a photo") { camera = true }
          }
        }
        Text("Only empty restrooms. No people or private information.").font(.footnote)
      }
      Section {
        Toggle("I confirm these changes and agree to publication.", isOn: $consent)
        Text(
          admin
            ? "Admin edits can update a published review immediately."
            : "Editing an approved review hides it until moderation is complete."
        ).font(.footnote)
        if let errorText { Text(errorText).foregroundStyle(.red) }
        if busy { ProgressView() }
        Button("Save changes") { Task { await save() } }.disabled(!consent)
      }
    }.disabled(busy).navigationTitle("Edit review").navigationBarTitleDisplayMode(.inline)
      .onChange(of: selection) { _, items in
        guard !items.isEmpty else { return }
        busy = true
        Task {
          defer {
            busy = false
            selection = []
          }
          do {
            for item in items {
              guard let bytes = try await item.loadTransferable(type: Data.self),
                let image = UIImage(data: bytes)
              else { throw API.Failure("Choose another photo.") }
              added.append(try JPEG.resize(image))
            }
          } catch { errorText = error.localizedDescription }
        }
      }
      .fullScreenCover(isPresented: $camera) {
        Camera { image in
          camera = false
          if let image {
            do { added.append(try JPEG.resize(image)) } catch {
              errorText = error.localizedDescription
            }
          }
        }.ignoresSafeArea()
      }
  }
  func save() async {
    busy = true
    defer { busy = false }
    do {
      try await account.saveMember(entry.edit(keeping: keep, adding: added))
      dismiss()
    } catch { errorText = error.localizedDescription }
  }
}
