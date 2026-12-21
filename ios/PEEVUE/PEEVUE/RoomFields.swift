import SwiftUI

struct RoomFields: View {
  let sections: [RoomSection]
  @Binding var draft: Draft

  func binding(_ field: RoomField) -> Binding<String> {
    Binding(get: { draft.roomFacts?[field.key] ?? "" }, set: { value in
      var facts = draft.roomFacts ?? [:]
      facts[field.key] = value.trimmingCharacters(in: .whitespaces).isEmpty ? nil : String(value.prefix(field.limit))
      if field.key == "Days" { facts["Custom days (1 Mon to 7 Sun)"] = nil }
      draft.roomFacts = facts
    })
  }

  var body: some View {
    if !sections.isEmpty {
      Section("Optional restroom details") {
        Text("Leave unknowns blank. Never include door codes.").font(.footnote)
        ForEach(sections, id: \.title) { section in
          DisclosureGroup(section.title) {
            if section.title == "Restroom hours" {
              Text("Use local 24-hour times. Enter 00:00 for both for all day. Enter 135 for Mon, Wed and Fri.").font(.footnote)
            }
            ForEach(section.fields, id: \.key) { field in
              if !field.key.hasPrefix("Custom") || draft.roomFacts?["Days"] == "Custom" {
                if field.options.isEmpty {
                  TextField(field.key, text: binding(field)).accessibilityLabel(field.key)
                } else {
                  Picker(field.key, selection: binding(field)) {
                    Text("Unknown").tag("")
                    ForEach(field.options, id: \.self) { Text($0) }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}

struct RoomCard: View {
  let room: Bathroom
  let reviews: [Review]
  var groups: [String:[String]] {
    var result = [String:[String]]()
    for review in reviews where review.bathroomId == room.id {
      for (path, label) in zip(review.photos, review.photoGroups ?? []) {
        result[label, default: []].append(path)
      }
    }
    return result
  }
  var body: some View {
    if let info = room.summary {
      VStack(alignment: .leading, spacing: 8) {
        Text(room.hoursLabel ?? "Restroom hours unknown").bold()
        Text("Last visit · " + (info.lastVisit ?? "Unknown"))
        if !info.lines.contains(where: { $0.hasPrefix("Last cleaned") }) { Text("Last cleaning unknown") }
        Text(info.ratings.joined(separator: " • "))
        ForEach(info.lines, id: \.self) { Text($0) }
        let photos = groups
        ForEach(photos.keys.sorted(), id: \.self) { label in
          DisclosureGroup(label) {
            ForEach(photos[label] ?? [], id: \.self) { path in
              Photo(path: path).frame(height: 230).accessibilityLabel(label)
            }
          }
        }
      }
    }
  }
}
