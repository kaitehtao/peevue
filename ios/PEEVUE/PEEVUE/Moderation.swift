import SwiftUI

private struct ActivitySummary: Decodable {
  struct Result: Decodable { let status, updated_at: String }
  let standing: String?
  let isAdmin: Bool
  let pending: Int
  let latest: Result?
}

struct ReviewActivity: View {
  @EnvironmentObject private var account: Account
  @State private var summary: ActivitySummary?
  @State private var failed = false
  @State private var refresh = 0
  var body: some View {
    VStack(alignment:.leading, spacing:8) {
      if summary?.standing == "trusted" { Label("Trusted contributor",systemImage:"star.fill") }
      if summary?.standing == "paused" { Text("Contributions paused. Contact PEEVUE support.") }
      if let latest = summary?.latest {
        Label("Latest review decision · " + latest.status.capitalized, systemImage: "bell")
          .font(.subheadline)
      }
      if let summary, summary.isAdmin {
        NavigationLink {
          ModerationQueue().onDisappear { refresh += 1 }
        } label: {
          Label("Admin · Pending reviews", systemImage: "checkmark.shield")
        }.badge(summary.pending)
      }
      if failed { Button("Retry review updates") { refresh += 1 } }
    }.task(id: refresh) {
      do {
        summary = try await account.fetchMember(.activity)
        failed = false
      } catch is CancellationError {} catch { summary = nil; failed = true }
    }
  }
}

private struct Queue: Decodable {
  let total: Int
  let reviews: [Submission]
}
private struct Submission: Decodable, Identifiable {
  let id, updated_at, display_name, visited, body: String
  let place, address, location, gender, yelp, passcode: String?
  let rating: Int
  let photos, photo_keys: [String]
}

private struct ModerationQueue: View {
  @EnvironmentObject var account: Account
  @State private var queue: Queue?
  @State private var error: String?
  @State private var saved: String?
  var body: some View {
    List {
      if let saved { Text(saved).foregroundStyle(Color.pine) }
      if let error { Text(error).foregroundStyle(.red) }
      if let queue {
        Section("Pending · \(queue.total) · Oldest first") {
          if queue.reviews.isEmpty { Text("All caught up.") }
          ForEach(queue.reviews) { item in
            NavigationLink {
              InspectReview(item: item) { result in
                saved = result
                Task { await load() }
              }
            } label: {
              VStack(alignment:.leading, spacing:5) {
                Text(item.place ?? "Review on website").font(.headline)
                Text(item.address ?? "").font(.subheadline)
                Text("\(item.rating)/5 · \(item.photos.count) photos · \(item.visited)").font(.caption)
              }
            }
          }
        }
      } else if error == nil { ProgressView() }
      Button("Refresh queue") { Task { await load() } }
      Link("Community reports · Web sign-in",destination:API.site.appending(path:"account"))
      Link("Full moderation tools · Web sign-in",destination:API.site.appending(path:"admin"))
    }.navigationTitle("Admin").task { await load() }.refreshable { await load() }
  }
  func load() async {
    do {
      let result: Queue = try await account.fetchMember(.admin)
      queue = result
      error = nil
    } catch is CancellationError {} catch {
      queue = nil
      self.error = error.localizedDescription
    }
  }
}

private struct InspectReview: View {
  @EnvironmentObject var account: Account
  @Environment(\.dismiss) var dismiss
  let item: Submission
  let finished: (String) -> Void
  @State private var name = ""
  @State private var address = ""
  @State private var room = ""
  @State private var note = ""
  @State private var keep = Set<String>()
  @State private var keepCode = false
  @State private var checked = false
  @State private var busy = false
  @State private var decision: String?
  @State private var error: String?
  var body: some View {
    Form {
      Section("Review · \(item.rating)/5") {
        Text(item.body)
        Text(item.display_name + " · " + item.visited).font(.caption)
      }
      Section("Shared place and bathroom") {
        TextField("Business",text:$name)
        TextField("Full address",text:$address,axis:.vertical)
        TextField("Bathroom location",text:$room)
        Text(item.gender ?? "")
        if let yelp = item.yelp, !yelp.isEmpty { Text(yelp).font(.caption) }
        if let code = item.passcode, !code.isEmpty { Toggle("Publish door code: " + code,isOn:$keepCode) }
        Text("Corrections affect this shared listing. A changed address gets a new map lookup.").font(.caption)
      }
      Section("Include only photos you have checked") {
        ForEach(item.photo_keys.indices,id: \.self) { index in
          let key = item.photo_keys[index]
          if item.photos.indices.contains(index), let url = URL(string:item.photos[index]) {
            AsyncImage(url:url) { phase in
              if let image = phase.image {
                image.resizable().scaledToFit()
                Toggle("Include photo \(index + 1)",isOn:Binding(get:{ keep.contains(key) },set:{ on in
                  if on { keep.insert(key) } else { keep.remove(key) }
                }))
              } else if phase.error != nil { Text("Photo unavailable. Refresh the queue.") }
              else { ProgressView() }
            }
          }
        }
      }
      Section {
        TextField("Note for the reviewer",text:$note,axis:.vertical)
        Toggle("I checked the text, place and selected photos for privacy and accuracy.",isOn:$checked)
        if let error { Text(error).foregroundStyle(.red) }
        Button("Approve · \(keep.count) photos") { decision = "approved" }.disabled(!checked)
        Button("Reject",role:.destructive) { decision = "rejected" }.disabled(!checked)
      }
    }.navigationTitle("Check submission").disabled(busy)
      .onAppear { name = item.place ?? ""; address = item.address ?? ""; room = item.location ?? "" }
      .alert("Confirm decision",isPresented:Binding(get:{decision != nil},set:{ if !$0 {decision = nil} }),presenting:decision) { status in
        Button(status == "approved" ? "Publish" : "Reject") { Task { await send(status) } }
        Button("Cancel",role:.cancel) {}
      } message: { status in
        Text(status == "approved" ? "Publish with \(keep.count) of \(item.photo_keys.count) photos across PEEVUE? Unchecked photos will be excluded." : "Keep this submission off PEEVUE?")
      }
  }
  func send(_ status:String) async {
    guard !busy,checked else { return }
    busy = true
    defer { busy = false }
    do {
      var req = MemberEndpoint.admin.request()
      req.httpMethod = "POST"
      req.setValue("application/json",forHTTPHeaderField:"Content-Type")
      let payload:[String:Any] = ["id":item.id,"updatedAt":item.updated_at,"status":status,
        "name":name,"address":address,"location":room,"note":note,"photos":Array(keep),
        "checked":checked,"keepPasscode":keepCode]
      req.httpBody = try JSONSerialization.data(withJSONObject:payload)
      try await account.saveMember(req)
      dismiss()
      finished(status == "approved" ? "Review published." : "Review rejected.")
    } catch { self.error = error.localizedDescription }
  }
}
