import AVFoundation
import PhotosUI
import SwiftUI

struct Camera: UIViewControllerRepresentable {
  let complete: (UIImage?) -> Void
  final class Delegate: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    let complete: (UIImage?) -> Void
    init(_ complete: @escaping (UIImage?) -> Void) { self.complete = complete }
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { complete(nil) }
    func imagePickerController(
      _ picker: UIImagePickerController,
      didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
      complete(info[.originalImage] as? UIImage)
    }
  }
  func makeCoordinator() -> Delegate { Delegate(complete) }
  func makeUIViewController(context: Context) -> UIImagePickerController {
    let camera = UIImagePickerController()
    camera.sourceType = .camera
    camera.delegate = context.coordinator
    return camera
  }
  func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}
}

enum JPEG {
  static func resize(_ image: UIImage) throws -> Data {
    let size = image.size
    let side = max(size.width, size.height)
    guard side > 0 else { throw API.Failure("Choose a different photo.") }
    let scale = min(1, 1600 / side)
    let frame = CGRect(
      x: 0, y: 0, width: max(1, round(size.width * scale)),
      height: max(1, round(size.height * scale)))
    let format = UIGraphicsImageRendererFormat()
    format.opaque = true
    format.scale = 1
    let result = UIGraphicsImageRenderer(size: frame.size, format: format).image { ctx in
      UIColor.white.setFill()
      ctx.fill(frame)
      image.draw(in: frame)
    }
    for quality in [0.84, 0.68, 0.5, 0.35] {
      if let data = result.jpegData(compressionQuality: quality), data.count <= 2_097_152 {
        return data
      }
    }
    throw API.Failure("This photo is too large. Choose another image.")
  }
}

struct Compose: View {
  @EnvironmentObject var account: Account
  let venues: [Venue]
  let sections: [RoomSection]
  let cameraFirst: Bool
  let success: () -> Void
  @State private var draft: Draft
  @State private var camera = false
  @State private var step = 1
  @State private var optionalDetails = false
  @StateObject private var lookup = PhotoLookup()
  @State private var locateAfterCapture = false
  @State private var began = false
  @State private var busy = false
  @State private var sending = false
  @State private var selection: [PhotosPickerItem] = []
  @State private var warning: String?
  @State private var discard = false
  @State private var autosave = false
  @State private var restored: Draft?
  @State private var draftOwner = "guest"
  @State private var submitted = false
  @Environment(\.dismiss) private var dismiss
  let labels = [
    "Choose a rating", "Needs attention", "Could be cleaner", "Mostly clean", "Very clean",
    "Spotless",
  ]
  init(venues: [Venue], sections: [RoomSection] = [], room: String = "", initial: String, cameraFirst: Bool, success: @escaping () -> Void) {
    self.sections = sections
    self.venues = venues
    self.cameraFirst = cameraFirst
    self.success = success
    var value = Draft()
    value.venueID = initial
    value.bathroomID = room
    _draft = State(initialValue: value)
  }
  var place: Venue? { venues.first { $0.id == draft.venueID } }
  var body: some View {
    NavigationStack {
      Form {
        Section {
          HStack {
            if step > 1 { Button("Back") { step -= 1 }.buttonStyle(.borderless) }
            Spacer()
            Text("Step \(step) of 3").bold()
          }
          ProgressView(value:Double(step),total:3)
        }
        if step == 1 {
          photos
          Button("Continue to place") { step=2 }.disabled(busy)
          draftControls
        } else if step == 2 {
          venueFields
          bathroomFields
          Button("Confirm location") { step=3 }
        } else {
        reviewFields
        Toggle("Optional restroom details",isOn:$optionalDetails)
        if optionalDetails { RoomFields(sections: sections, draft: $draft) }
        Section {
          DisclosureGroup("Display name and visit date") {
            TextField("Public display name", text: $draft.name)
            DatePicker(
              "Visited", selection: $draft.visited,
              in: Date(timeIntervalSince1970: 946_713_600)...Date(), displayedComponents: .date
            )
            .environment(\.timeZone, TimeZone(identifier: "America/Los_Angeles")!)
          }
          Text("Posting as " + draft.name).font(.subheadline)
          if draft.rating == 0 { Text("Choose a cleanliness rating.").font(.footnote) }
          if draft.bathroomID.isEmpty && !draft.valid(draft.location, 2...120) {
            Text("Choose or describe where the bathroom is.").font(.footnote)
          }
          if place == nil
            && (!draft.valid(draft.property, 2...120) || !draft.valid(draft.address, 8...250))
          {
            Text("Select a place or enter its name and address.").font(.footnote)
          }
          if draft.rating > 0 {
            Text(draft.captioned).font(.callout)
            if draft.captioned.utf16.count > 1500 {
              Text("Shorten the review to 1,500 characters.").foregroundStyle(.red)
            }
          }
        }
        Section {
          Toggle(
            "My photos show empty restrooms with no people or reflections of people. I visited this bathroom, verified the address and agree to publish my name, review, photos and the venue location after moderation.",
            isOn: $draft.consent)
          Link("PEEVUE privacy policy", destination: API.site.appending(path: "privacy"))
          Button {
            Task { await submit() }
          } label: {
            HStack {
              Spacer()
              if sending { ProgressView() }
              Text(sending ? "Submitting…" : "Submit for review").bold().foregroundStyle(.white)
              Spacer()
            }
          }.buttonStyle(.borderedProminent).controlSize(.large).disabled(!draft.ready || busy)
        } footer: {
          Text(
            account.session == nil
              ? "Posting as a guest. Only approved reviews appear publicly."
              : "Posting with your PEEVUE account. Your display name will be public after approval."
          )
        }
        }
      }.id(step)
      .disabled(sending)
      .scrollDismissesKeyboard(.interactively)
      .scrollContentBackground(.hidden).background(Color.paper)
      .navigationTitle("New review").navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button { discard = true } label: {
            Image(systemName: "xmark").font(.headline.bold())
              .foregroundStyle(Color.pine).frame(width: 44, height: 44)
              .background(.white, in: Circle())
          }.accessibilityLabel("Cancel").buttonStyle(.plain).disabled(sending)
        }
      }
      .interactiveDismissDisabled()
      .confirmationDialog("Discard this review?", isPresented: $discard, titleVisibility: .visible)
      {
        Button("Discard review", role: .destructive) { if autosave { clearDraft() };dismiss() }
        if autosave { Button("Save for later") { do {try draft.save(draftOwner);dismiss()}catch{warning="Could not save draft."} } }
      }
      .alert(
        "Check your review",
        isPresented: Binding(get: { warning != nil }, set: { if !$0 { warning = nil } })
      ) {
        Button("OK") { warning = nil }
      } message: {
        Text(warning ?? "")
      }
      .fullScreenCover(
        isPresented: $camera,
        onDismiss: {
          if locateAfterCapture && draft.needsPlace { lookup.start(venues) }
          locateAfterCapture = false
        }
      ) {
        Camera { image in
          camera = false
          guard let image else { return }
          do {
            draft.photos.append(try JPEG.resize(image))
            locateAfterCapture = draft.needsPlace
          } catch {
            warning = error.localizedDescription
          }
        }.ignoresSafeArea()
      }
      .task {
        draftOwner = account.session?.user.id ?? "guest"
        if !autosave { restored = Draft.resume(draftOwner) }
        if account.session != nil {
          Task {
            if let result: ProfileResponse = try? await account.fetchMember(.profile),
              let name = result.profile?.display_name, draft.name == "Guest", !draft.consent,
              !sending
            {
              draft.name = name
            }
          }
        }
        if cameraFirst && !began {
          began = true
          await takePhoto()
        }
      }
    }
    .onChange(of: lookup.suggestion) { _, place in
      if let place, !sending { draft.usePlace(place, automatic: true) }
    }
    .onDisappear {
      lookup.finish()
      if submitted { success() }
    }
  }

  func clearDraft() {
    autosave = false
    restored = nil
    try? FileManager.default.removeItem(at:Draft.file(draftOwner))
  }
  private var draftControls: some View {
    Section {
      if let saved = restored {
        Button("Resume saved review") { draft = saved; restored = nil; autosave = true }
        Button("Delete saved draft",role:.destructive) { clearDraft() }
      } else {
        Toggle("Auto-save this draft on device",isOn:$autosave)
          .onChange(of:autosave) { _, enabled in if !enabled {clearDraft()} }
        Text("Includes photos. Guest drafts can be opened by anyone using this app. Available for up to 7 days.").font(.caption)
      }
    }.task(id:draft) {
      guard autosave && !submitted else {return}
      try? await Task.sleep(for:.milliseconds(400))
      guard !Task.isCancelled && autosave && !submitted else {return}
      do {try draft.save(draftOwner)}catch{warning="Could not save draft."}
    }.onChange(of:autosave) { _,enabled in if enabled {try? draft.save(draftOwner)} }
  }
  private var photos: some View {
    Section {
      if !draft.photos.isEmpty {
        ScrollView(.horizontal) {
          HStack {
            ForEach(draft.photos.indices, id: \.self) { i in
              if let image = UIImage(data: draft.photos[i]) {
                Image(uiImage: image).resizable().scaledToFill().frame(width: 88, height: 96)
                  .clipped().clipShape(RoundedRectangle(cornerRadius: 12))
                  .overlay(alignment: .topTrailing) {
                    Button {
                      draft.categories?.remove(at:i); draft.categories?.append("Auto")
                      draft.captions.remove(at:i);draft.captions.append("")
                      draft.photos.remove(at: i)
                    } label: {
                      Image(systemName: "xmark.circle.fill").symbolRenderingMode(.palette)
                        .foregroundStyle(.white, .black.opacity(0.75)).font(.title2).padding(5)
                    }.buttonStyle(.plain).accessibilityLabel("Remove photo \(i+1)")
                  }
              }
            }
          }
        }
      }
      ForEach(draft.photos.indices,id:\.self) { i in
        if !sections.isEmpty {
          Picker("Photo "+String(i+1)+" group", selection: Binding(get: { draft.categories?[i] ?? "Auto" }, set: { value in
            var groups = draft.categories ?? Array(repeating: "Auto", count: 5)
            groups[i] = value
            draft.categories = groups
          })) {
            ForEach(["Auto","Entrance","Sinks","Stalls","Accessibility","Changing station","Other"], id: \.self) { Text($0) }
          }
        }
        TextField("Caption for photo "+String(i+1),text:$draft.captions[i])
      }
      if draft.photos.count < 5 {
        let layout = textSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(spacing: 24))
        layout { photoActions }.buttonStyle(.borderless).disabled(busy)
          .onChange(of: selection) { _, items in
            if !items.isEmpty {
              busy = true
              Task { await importPhotos(items) }
            }
          }
      }
    } header: {
      Text("Photos · \(draft.photos.count) of 5").foregroundStyle(Color.pine)
    } footer: {
      Text(
        "If no place is selected, taking a photo uses Apple Maps to find nearby facilities. Only photograph empty restrooms where allowed. Check mirrors and reflections. Don’t include people or personal information."
      ).foregroundStyle(Color.pine)
    }
  }
  @Environment(\.dynamicTypeSize) private var textSize
  @ViewBuilder private var photoActions: some View {
    Button {
      Task { await takePhoto() }
    } label: {
      ActionLabel("Camera", icon: "camera.fill").frame(minHeight: 44)
    }
    if busy { ProgressView() }
    PhotosPicker(
      selection: $selection, maxSelectionCount: 5 - draft.photos.count, matching: .images
    ) {
      ActionLabel("Library", icon: "photo.on.rectangle").frame(minHeight: 44)
    }
  }
  @ViewBuilder private var nearby: some View {
    if lookup.searching {
      HStack {
        ProgressView()
        Text("Finding nearby facilities…")
        Spacer()
        Button("Stop") { lookup.finish() }.buttonStyle(.borderless)
      }
    } else {
      if let message = lookup.message {
        Text(message).font(.footnote).foregroundStyle(.secondary)
      }
      if !lookup.options.isEmpty {
        Menu {
          ForEach(lookup.options) { option in
            Button {
              draft.usePlace(option, automatic: false)
            } label: {
              Text(option.name + " · " + String(Int(option.distance)) + " m")
              Text(option.address)
            }
          }
        } label: {
          Label("Choose a nearby place", systemImage: "location.fill")
        }
        Text("Check the facility and address. Several places may share a building.")
          .font(.footnote).foregroundStyle(.secondary)
      } else if draft.needsPlace {
        Button {
          lookup.start(venues)
        } label: {
          ActionLabel("Find nearby facilities", icon: "location").frame(minHeight: 44)
        }
      }
    }
  }

  private var existingPlaces: [Venue] {
    let name = draft.property.trimmingCharacters(in: .whitespacesAndNewlines)
    let street = draft.address.split(separator: ",").first.map(String.init) ?? ""
    return Array(venues.filter {
      (name.count >= 3 && $0.name.localizedCaseInsensitiveContains(name))
        || (street.count >= 6 && $0.address.localizedCaseInsensitiveContains(street))
    }.sorted { $0.address == draft.address && $1.address != draft.address }.prefix(4))
  }

  private var venueFields: some View {
    Section("Place") {
      nearby
      Picker("Facility", selection: $draft.venueID) {
        Text("Add a new place").tag("")
        ForEach(venues) { venue in Text(venue.name + " · " + venue.address).tag(venue.id) }
      }.pickerStyle(.navigationLink).onChange(of: draft.venueID) { _, _ in
        if place?.bathrooms.contains(where: { $0.id == draft.bathroomID }) == true { return }
        if !draft.bathroomID.isEmpty { draft.location = "" }
        draft.bathroomID = ""
        draft.consent = false
      }
      if let place {
        Text(place.name).bold()
        Text(place.address).font(.subheadline)
      } else {
        TextField("Facility or landmark name", text: $draft.property)
        TextField("Full street address, city and state", text: $draft.address, axis: .vertical)
        if !existingPlaces.isEmpty {
          Text("Is this your location? Check the address and suite.").font(.subheadline)
          ForEach(existingPlaces) { venue in
            Button {
              draft.venueID = venue.id
              draft.property = ""
              draft.address = ""
              draft.bathroomID = ""
              draft.consent = false
            } label: {
              VStack(alignment: .leading) {
                Text(venue.name + " · " + String(venue.count) + " reviews")
                Text(venue.address).font(.caption)
              }
            }.buttonStyle(.borderless)
          }
        }
        DisclosureGroup(draft.category + " · " + draft.access + " · " + draft.area) {
          Picker("Area", selection: $draft.area) {
            ForEach(
              [
                "The Strip", "Chinatown / Spring Mountain Corridor", "Arts District", "Downtown",
                "Summerlin", "Henderson", "North Las Vegas", "Las Vegas area", "Outside Las Vegas",
              ], id: \.self
            ) { Text($0) }
          }
          Menu("Choose a facility type") {
            ForEach(["Public restroom","Park or trailhead","Rest area","Gas station","Travel center","Office building","Casino resort","Hospital","Library","Community center","Shopping center","Grocery store","Retail store","Airport","Train or bus station","Hospital or clinic","Museum","Stadium or arena","Recreation center","Beach","Campground","Government office","University","Place of worship","Casino","Theater","Visitor center","Truck stop","Restaurant",
  "Café",
  "Hotel & lounge",
  "Condo",
  "Apartment",
  "Home",
  "School",
  "Public building",
  "Bathroom on the route to Las Vegas",
  "Other"], id: \.self) { kind in
              Button(kind) { draft.category = kind }
            }
          }
          TextField("Facility type or custom category", text: $draft.category)
          Picker("Access", selection: $draft.access) {
            ForEach(["Public access", "Customers only", "Ask staff"], id: \.self) { Text($0) }
          }
        }
      }
    }
  }
  private var bathroomFields: some View {
    Section("Bathroom") {
      if let place, !place.bathrooms.isEmpty {
        Picker("Which bathroom?", selection: $draft.bathroomID) {
          Text("Add a bathroom").tag("")
          ForEach(place.bathrooms) { room in Text("\(room.location) · \(room.gender)").tag(room.id)
          }
        }.pickerStyle(.navigationLink)
      }
      if draft.bathroomID.isEmpty {
        ScrollView(.horizontal, showsIndicators: false) {
          HStack {
            ForEach(["Lobby", "Main floor", "Near entrance", "Upstairs", "Downstairs"], id: \.self)
            { label in
              Button(label) { draft.location = label }.buttonStyle(.bordered).tint(.pine)
            }
          }
        }
        TextField("Where inside? e.g. by the lobby", text: $draft.location)
        Picker("Type", selection: $draft.gender) {
          ForEach(["Men’s", "Women’s", "Unisex", "Family", "Not specified"], id: \.self) {
            Text($0)
          }
        }
      }
    }
  }
  private var reviewFields: some View {
    Section("Cleanliness") {
      VStack(spacing: 10) {
        HStack {
          ForEach(1...5, id: \.self) { number in
            Button {
              draft.rating = number
            } label: {
              Image(systemName: number <= draft.rating ? "star.fill":"star").font(.title2).frame(
                maxWidth: .infinity, minHeight: 46
              )
              .background(
                number <= draft.rating ? Color.lime : Color.paper,
                in: RoundedRectangle(cornerRadius: 12))
            }.buttonStyle(.borderless).accessibilityLabel("\(number) of 5, \(labels[number])")
          }
        }
        Text(labels[draft.rating]).font(.subheadline.bold())
      }
      LazyVGrid(columns: [GridItem(.adaptive(minimum: 128))], spacing: 8) {
        ForEach(
          ["Well stocked", "Easy to find", "No soap", "Long line", "No paper", "Needs cleaning"],
          id: \.self
        ) { tag in
          let selected = draft.highlights.contains(tag)
          Button {
            if selected {
              draft.highlights.removeAll { $0 == tag }
            } else {
              draft.highlights.append(tag)
            }
          } label: {
            Text((selected ? "✓ " : "") + tag).font(.subheadline.weight(.medium)).frame(
              maxWidth: .infinity, minHeight: 40
            )
            .background(selected ? Color.lime : Color.paper, in: Capsule())
          }.buttonStyle(.borderless).accessibilityAddTraits(selected ? .isSelected : [])
        }
      }
      TextField("Facility description and entrance directions (optional)", text: $draft.facilityNote, axis: .vertical)
      TextField("Optional comment", text: $draft.notes, axis: .vertical).lineLimit(1...6)
    }
  }
  private func takePhoto() async {
    guard UIImagePickerController.isSourceTypeAvailable(.camera) else {
      warning = "The camera is unavailable on this device. Choose Library to add photos."
      return
    }
    if await AVCaptureDevice.requestAccess(for: .video) {
      camera = true
    } else {
      warning = "Allow camera access in Settings or choose Library."
    }
  }
  private func importPhotos(_ items: [PhotosPickerItem]) async {
    defer {
      selection = []
      busy = false
    }
    do {
      for item in items.prefix(5 - draft.photos.count) {
        guard let data = try await item.loadTransferable(type: Data.self),
          let image = UIImage(data: data)
        else { throw API.Failure("Couldn’t read that photo. Try a different one.") }
        draft.photos.append(try JPEG.resize(image))
      }
    } catch { warning = error.localizedDescription }
  }
  private func submit() async {
    guard !sending, !busy, draft.ready else { return }
    sending = true
    defer { sending = false }
    do {
      let token = try await account.token()
      try await API.send(draft, token: token)
      if autosave { clearDraft() }
      submitted = true
      dismiss()
    } catch { warning = error.localizedDescription }
  }
}
