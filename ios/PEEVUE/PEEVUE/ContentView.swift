import Combine
import CoreLocation
import MapKit
import SwiftUI

extension Color {
  static let pine = Color(red: 0.07, green: 0.30, blue: 0.24)
  static let lime = Color(red: 0.86, green: 0.94, blue: 0.53)
  static let paper = Color(red: 0.96, green: 0.97, blue: 0.94)
}

final class Locator: NSObject, ObservableObject, CLLocationManagerDelegate {
  private let manager = CLLocationManager()
  @Published var here: CLLocation?
  @Published var message: String?
  @Published var waiting = false
  override init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
  }
  func locate() {
    message = nil
    waiting = true
    switch manager.authorizationStatus {
    case .notDetermined: manager.requestWhenInUseAuthorization()
    case .authorizedAlways, .authorizedWhenInUse: manager.requestLocation()
    default:
      waiting = false
      message = "Allow location in Settings or search by place."
    }
  }
  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    if waiting && manager.authorizationStatus != .notDetermined { locate() }
  }
  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let fix = locations.last, fix.horizontalAccuracy >= 0, fix.horizontalAccuracy <= 1000, abs(fix.timestamp.timeIntervalSinceNow) < 60 else {
      message = "Location too approximate. Try again or search by address."
      waiting = false
      here = nil
      return
    }
    here = fix
    waiting = false
  }
  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    waiting = false
    message = "Couldn’t get your location. Try searching instead."
  }
}

struct ActionLabel: View {
  let title: String
  let icon: String

  init(_ title: String, icon: String) {
    self.title = title
    self.icon = icon
  }

  var body: some View {
    HStack(spacing: 6) {
      Image(systemName: icon).accessibilityHidden(true)
      Text(title).fixedSize(horizontal: false, vertical: true)
    }
  }
}

struct ContentView: View {
  @EnvironmentObject var account: Account
  @StateObject private var inbox = Inbox()
  @EnvironmentObject var personal: Personal
  @State private var settings = false
  @State private var favorites = false
  @StateObject private var locator = Locator()
  @State private var feed: Feed?
  @State private var error: String?
  @State private var query = ""
  @State private var selected: Venue?
  @State private var composing = false
  @State private var startRoom = ""
  @State private var startVenue = ""
  @State private var mapMode = true
  @State private var receipt = false
  @State private var urgent = false
  @State private var showSuggestions = false
  @Environment(\.dynamicTypeSize) private var textSize
  @State private var needs = Set(UserDefaults.standard.stringArray(forKey:"finder.needs") ?? [])
  @AppStorage("finder.minimum") private var minimum = 0
  @AppStorage("finder.walk") private var walk = true
  @State private var routing = false
  @State private var plan = TravelPlan()
  @State private var preview: String?
  @State private var cameraFirst = false
  @Environment(\.scenePhase) private var phase

  private func tab(_ text:String,_ icon:String,_ active:Bool,action:@escaping ()->Void) -> some View {
    Button(action:action) {
      VStack(spacing:4) {
        Image(systemName: icon).font(.title3)
        Text(text).font(.caption.bold())
      }.frame(maxWidth:.infinity,minHeight:48)
        .foregroundStyle(active ? Color.pine : Color.secondary)
    }
  }
  private var filters: some View {

            Menu {
              ForEach(["Open now","Public access","Free","No purchase","Accessible","Changing table","Family","All-gender","No code"], id: \.self) { item in
                Toggle(item, isOn: Binding(get: { needs.contains(item) }, set: { yes in
                  if yes { needs.insert(item) } else { needs.remove(item) }
                }))
              }
              Picker("Minimum cleanliness",selection:$minimum) {
                Text("Any rating").tag(0)
                ForEach(2...5,id:\.self) { n in Text("At least \(n)/5").tag(n) }
              }
              Button("Clear filters") { needs.removeAll(); minimum = 0; urgent = false }
            } label: {
              Image(systemName:"slider.horizontal.3").frame(width:44,height:44)
                .accessibilityLabel("Filters")
                .foregroundStyle(needs.isEmpty && minimum==0 ? Color.pine : Color.blue)
            }
  }
  var venues: [Venue] {
    let all = feed?.venues ?? []
    guard let here = locator.here else { return all }
    return all.sorted {
      ($0.position?.distance(from: here) ?? .infinity)
        < ($1.position?.distance(from: here) ?? .infinity)
    }
  }
  func refresh() async {
    do {
      feed = try await API.feed()
      error = nil
    } catch is CancellationError {} catch {
      self.error = "Couldn’t refresh PEEVUE. Check your connection."
    }
  }
  func compose(_ venue: String = "", room: String = "", camera: Bool = false) {
    startRoom = room
    startVenue = venue
    cameraFirst = camera
    composing = true
  }
  func routeLabel(_ key: String, _ active: TravelPlan) -> String {
    if locator.waiting { return "Locating…" }
    if !routing { return "Straight line · Tap mode for route times" }
    if key != active.key { return "Checking routes · straight line for now" }
    if active.results.values.contains(where: { $0.seconds != nil }) { return "Fastest routes among 6 nearest or fewer" }
    return "No route times · straight line only"
  }
  var body: some View {
    let candidates = venues.filter {
      $0.matches(query) && (!favorites || personal.saved.contains($0.id))
        && $0.matchingRoom(needs, minimum, urgent: urgent) != nil
        && (!urgent || (locator.here != nil && $0.position != nil && $0.facility?.closed != true && $0.status.allows(needs)))
    }
    let key = urgent && routing && locator.here != nil && !candidates.isEmpty
      ? String(locator.here!.timestamp.timeIntervalSince1970) + String(walk) + candidates.prefix(6).map(\.id).joined()
      : ""
    let activePlan = key == plan.key ? plan : TravelPlan()
    let top = activePlan.ranked(candidates.map(\.id))
    let places = urgent ? top.compactMap { id in candidates.first { $0.id == id } } : candidates
    NavigationStack {
      VStack(spacing: 0) {
        VStack(spacing: 10) {
          HStack {
            Image("Seat").resizable().scaledToFit().frame(width: 35, height: 42)
              .accessibilityHidden(true)
            Text("peevue.").font(.system(size: 34, weight: .black, design: .rounded)).tracking(-1.7)
              .accessibilityLabel("Pee View").fixedSize()
            Spacer()
            Button {
              locator.locate()
            } label: {
              Label(locator.waiting ? "Finding…" : "Near me", systemImage: "location.fill")
                .font(.subheadline.bold()).padding(.horizontal, 15).frame(minHeight: 44).fixedSize(horizontal: false, vertical: true)
                .background(Color.lime, in: Capsule())
            }.disabled(locator.waiting)
            Menu {
              Link("I-15 North · LA to Las Vegas", destination: API.site.appending(queryItems: [URLQueryItem(name: "trip", value: "north")]))
              Link("I-15 South · Las Vegas to LA", destination: API.site.appending(queryItems: [URLQueryItem(name: "trip", value: "south")]))
              Link("Las Vegas Valley", destination: API.site.appending(queryItems: [URLQueryItem(name: "trip", value: "vegas")]))
            } label: {
              Image(systemName:"car.fill").frame(width:44,height:44).accessibilityLabel("Trip guides")
            }
          }
          if !urgent {
          HStack {
            Image(systemName: "magnifyingglass")
            TextField("Search", text: $query)
              .accessibilityHint("Enter a place or neighborhood")
              .frame(minHeight: 44)
              .autocorrectionDisabled().submitLabel(.search)
            if !query.isEmpty {
              Button("Clear", systemImage: "xmark.circle.fill") { query = "" }.labelStyle(.iconOnly)
            }
            filters
            Button(mapMode ? "List" : "Map") { mapMode.toggle() }.frame(minWidth:44,minHeight:44)
          }.padding(.horizontal,12).background(.white,in:RoundedRectangle(cornerRadius:16))
            Button {
              favorites = false
              mapMode = false
              query = ""
              urgent = true
              locator.here = nil
              locator.locate()
              Task { await refresh() }
            } label: {
              Label("I Need to Go!", systemImage: "location.fill")
                .font(.headline)
                .foregroundStyle(.white)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, minHeight: 40)
            }
            .buttonStyle(.borderedProminent)
            .tint(Color.pine)
            .disabled(locator.waiting)
          }
          if urgent {
            HStack {
              Menu(walk ? "Walk ▾" : "Drive ▾") {
                Button("Walk") { walk = true }
                Button("Drive") { walk = false }
                Toggle("Share origin and stops with Apple Maps for route times", isOn:$routing)
              }
              Text(routeLabel(key, activePlan)).font(.caption)
              filters
              Button("Exit") { urgent = false; mapMode = true }
            }
          }
        }.padding(.horizontal, 20).padding(.bottom, 12).padding(.top, 8)
        if let message = locator.message { Text(message).font(.footnote).padding(8) }
        if let error {
          Button("\(error) Retry") { Task { await refresh() } }.padding()
        }
        if urgent, !favorites, query.isEmpty, !locator.waiting, let here = locator.here,
          NearbyFallback.needed(candidates.compactMap { activePlan.results[$0.id] == .unreachable ? nil : $0.position?.distance(from: here) }) {
          VStack(spacing: 4) {
            Text("No reviewed match within 5 miles").font(.subheadline.bold())
            Button("Search unverified places in Apple Maps") { showSuggestions = true }
              .font(.subheadline.bold()).buttonStyle(.bordered)
            Text("Shares your location with Apple. Access and filters aren’t verified.")
              .font(.caption).multilineTextAlignment(.center)
          }.padding(.horizontal).padding(.vertical, 6)
        }
        if feed == nil {
          Spacer()
          if error == nil { ProgressView("Loading bathrooms…") }
          Spacer()
        } else if places.isEmpty {
          ContentUnavailableView(
            favorites ? "No saved matches" : "No matching places", systemImage: "magnifyingglass",
            description: Text(
              favorites
                ? "Tap the heart on a place to save it."
                : "Try another name or add a place in a review."))
        } else if mapMode {
          Map {
            ForEach(places) { venue in
              if let pin = venue.position {
                Annotation(venue.name, coordinate: pin.coordinate) {
                  Button {
                    preview = venue.id
                  } label: {
                    Text(venue.status.kind == "closed" || venue.status.kind == "restricted" ? venue.status.symbol : String(format:"★ %.1f",venue.score)).font(.caption.bold()).frame(minWidth:44,minHeight:36)
                      .background(venue.status.kind == "closed" ? Color.red : venue.status.kind == "available" ? Color.pine : venue.status.kind == "restricted" ? Color.orange : Color.pine, in: Capsule())
                      .foregroundStyle(.white).accessibilityLabel(venue.name + ", " + venue.status.label)
                  }
                }
              }
            }
          }.id(places.map(\.id))
          if let venue = places.first(where: { $0.id == preview }) ?? places.first(where: { $0.position != nil }) {
            VStack(spacing:8) {
              Button { selected = venue } label: {
                HStack {
                  Photo(path: personal.cover(for:venue,in:feed?.reviews ?? []))
                    .frame(width:72,height:72).clipShape(RoundedRectangle(cornerRadius:14))
                  VStack(alignment:.leading,spacing:5) {
                    HStack { Text(venue.name).font(.headline).lineLimit(2); Spacer()
                      Text("★ \(venue.score,specifier:"%.1f")").bold() }
                    Text(venue.status.label + " · " + venue.access).font(.caption).lineLimit(2)
                  }
                }
              }.buttonStyle(.plain)
              HStack {
                FinderLink(venue:venue,walk:walk,seconds:nil)
                Button { personal.toggle(venue.id) } label: {
                  Image(systemName:personal.saved.contains(venue.id) ? "bookmark.fill":"bookmark")
                    .frame(width:44,height:44)
                }.accessibilityLabel(personal.saved.contains(venue.id) ? "Remove saved place":"Save place")
              }
            }.padding(.horizontal,18).padding(.vertical,10).background(.white)
          } else { Button("No pins available · Show list") { mapMode=false } }
        } else {
          ScrollView {
            LazyVStack(spacing: 14) {
              ForEach(places) { venue in
                Button {
                  selected = venue
                } label: {
                  VenueRow(
                    venue: venue, here: locator.here,
                    cover: personal.cover(for: venue, in: feed?.reviews ?? []))
                }.buttonStyle(.plain)
                if urgent {
                  if let match = venue.matchingRoom(needs, minimum, urgent: true) {
                    Text(match.location + " · " + (match.hoursLabel ?? "Restroom hours unknown")).font(.callout)
                  }
                  FinderLink(venue:venue,walk:walk,seconds:activePlan.results[venue.id]?.seconds)
                }
              }
            }.padding(.horizontal, 18).padding(.bottom, 14)
          }.refreshable { await refresh() }.scrollDismissesKeyboard(.immediately)
        }
        Divider()
        HStack(spacing:0) {
          tab("Explore","safari",!favorites) { favorites=false; urgent=false; query=""; mapMode=true }
          tab("Saved","bookmark",favorites) { favorites=true; urgent=false; query=""; mapMode=false }
          if feed?.contributionsEnabled == true { tab("Review","plus.circle",false) { compose() } }
          tab("Profile","person.crop.circle",false) { settings=true }
            .badge(inbox.unread.count)
        }.padding(.vertical,6).background(.white)
      }
      .background(Color.paper.ignoresSafeArea())
      .navigationDestination(item: $selected) { venue in
        VenueDetail(
          venue: venue, here:locator.here, reviews: feed?.reviews.filter { $0.venueId == venue.id } ?? [],
          initialRoom: urgent ? venue.matchingRoom(needs, minimum, urgent: true)?.id : nil,
          enabled: feed?.contributionsEnabled == true
        ) { compose(venue.id, room: $0) }
      }
    }
    .foregroundStyle(Color.pine).tint(.pine).preferredColorScheme(.light)
    .overlay(alignment: .top) {
      if inbox.banner && !inbox.unread.isEmpty {
        Button {
          inbox.banner = false
          settings = true
        } label: {
          Label("New message · Open account", systemImage: "bubble.left.fill").padding().background(
            Color.pine, in: Capsule()
          ).foregroundStyle(.white)
        }.task {
          try? await Task.sleep(for: .seconds(5))
          inbox.banner = false
        }
      }
    }
    .onChange(of: needs) { _, value in UserDefaults.standard.set(Array(value),forKey:"finder.needs") }
    .onChange(of: locator.message) { _, message in if message != nil && locator.here == nil { urgent = false } }
    .task(id:key) {
      guard !key.isEmpty, let here = locator.here else { plan = TravelPlan(); return }
      try? await Task.sleep(for:.milliseconds(300))
      guard !Task.isCancelled else { return }
      let updated = await TravelPlan.calculate(from:here,to:candidates,walking:walk,key:key)
      if !Task.isCancelled { plan = updated }
    }
    .task(id:urgent) {
      while urgent && !Task.isCancelled {
        do { try await Task.sleep(for:.seconds(60)) } catch { return }
        if phase == .active { await refresh() }
      }
    }
    .onChange(of: account.session?.user.id) { _, _ in inbox.reset() }
    .task(id: phase == .active ? account.session?.user.id : nil) {
      guard phase == .active, account.session != nil else { return }
      while !Task.isCancelled {
        await inbox.refresh(account)
        do { try await Task.sleep(for: .seconds(30)) } catch { return }
      }
    }
    .task { await refresh() }
    .onChange(of: phase) { _, next in if next == .active && !composing { Task { await refresh() } }
    }
    .sheet(isPresented: $showSuggestions) {
      if let here = locator.here { NearbySuggestions(origin: here, walking: walk) }
    }
    .sheet(isPresented: $settings) {
      MemberSettings {
        selected = nil
        feed = nil
        favorites = false
        Task { await refresh() }
      }.environmentObject(inbox)
    }
    .sheet(isPresented: $composing) {
      Compose(venues: venues, sections: feed?.roomForm ?? [], room: startRoom, initial: startVenue, cameraFirst: cameraFirst) { receipt = true }
        .tint(.pine).preferredColorScheme(.light)
    }
    .alert("Review received", isPresented: $receipt) {
      if account.session == nil { Button("Create account for future reviews") { settings = true } }
      Button("Done") {}
    } message: {
      Text(account.session == nil ? "Your guest review is awaiting approval. It stays separate from any account you create." : "See approval updates in Account → My reviews and photos.")
    }
  }
}

extension Venue: Hashable {
  static func == (lhs: Venue, rhs: Venue) -> Bool { lhs.id == rhs.id }
  func hash(into hasher: inout Hasher) { hasher.combine(id) }
}
struct Score: View {
  let value: Double
  var body: some View {
    HStack(spacing: 4) {
      Image(systemName: "toilet.fill").font(.caption)
      Text(value, format: .number.precision(.fractionLength(1))).font(.subheadline.bold())
    }.padding(.horizontal, 10).padding(.vertical, 6).background(Color.lime, in: Capsule())
      .foregroundStyle(Color.pine)
      .accessibilityElement(children: .ignore).accessibilityLabel(
        "\(value, specifier:"%.1f") out of 5")
  }
}
struct Photo: View {
  let path: String?
  var body: some View {
    GeometryReader { geo in
      AsyncImage(
        url: path.flatMap {
          $0.hasPrefix("/api/photos/") ? URL(string: $0, relativeTo: API.site)?.absoluteURL : nil
        }
      ) { phase in
        if let image = phase.image {
          image.resizable().scaledToFill()
        } else {
          ZStack {
            Color.pine.opacity(0.09)
            Image(systemName: "building.2").font(.title).foregroundStyle(Color.pine.opacity(0.8))
          }
        }
      }.frame(width: geo.size.width, height: geo.size.height).clipped()
    }
  }
}
struct VenueRow: View {
  let venue: Venue
  let here: CLLocation?
  let cover: String?
  var body: some View {
    HStack(spacing: 14) {
      Photo(path: cover).frame(width: 104, height: 115).clipShape(
        RoundedRectangle(cornerRadius: 15))
      VStack(alignment: .leading, spacing: 6) {
        HStack {
          Text(venue.area.uppercased()).font(.caption2.bold()).tracking(0.6).fixedSize(horizontal: false, vertical: true)
          Spacer()
          if let here, let pos = venue.position {
            Text("\(pos.distance(from:here)/1609.344,specifier:"%.1f") mi").font(.caption.bold())
          }
        }.foregroundStyle(Color.pine.opacity(0.82))
        Text(venue.name).font(.system(.headline, design: .rounded, weight: .bold)).fixedSize(horizontal: false, vertical: true)
        Text(venue.status.label).font(.caption.bold())
        Text(venue.access).font(.caption).foregroundStyle(Color.pine.opacity(0.82))
        HStack {
          Score(value: venue.score)
          Text(venue.count == 1 ? "1 review" : "\(venue.count) reviews").font(.caption)
          Spacer()
          Image(systemName: "chevron.right").font(.caption.bold())
        }
      }
    }.padding(10).background(.white, in: RoundedRectangle(cornerRadius: 23))
  }
}

struct VenueDetail: View {
  @EnvironmentObject var personal: Personal
  let venue: Venue
  let here: CLLocation?
  @State private var sort = "Newest"
  let reviews: [Review]
  let initialRoom: String?
  let enabled: Bool
  @State private var chosen: String?
  var roomID: String { chosen ?? initialRoom ?? "" }
  let compose: (String) -> Void
  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 18) {
        HStack {
          Text(venue.name).font(.title.bold())
          Button(
            personal.saved.contains(venue.id) ? "Remove favorite" : "Save favorite",
            systemImage: personal.saved.contains(venue.id) ? "heart.fill" : "heart"
          ) { personal.toggle(venue.id) }.labelStyle(.iconOnly).font(.title2).frame(
            width: 44, height: 44)
          Spacer()
          Score(value: venue.score)
        }
        Text("\(venue.type) · \(venue.access)").font(.subheadline.bold())
        if let info = venue.facility {
          Text(info.description)
          if info.closed { Text("Reported closed").bold() }
        }
        Text(venue.hoursLabel ?? "Hours unknown").font(.caption)
        Text((venue.features ?? []).joined(separator:" · ")).font(.caption)
        if let date=venue.lastVisit { Text("Last visit " + date).font(.caption) }
        if let date=venue.cleaned { Text("Manager reported cleaning " + date).font(.caption) }
        ShareLink(item: API.site.appending(path:"bathrooms/"+venue.id))
        Link("Update details or claim facility", destination: URL(string:"https://peevue.com/?place="+venue.id)!)
        if let location=venue.position, let here=here {
          RouteLinks(location:location,here:here)
        }
        Link(
          destination: URL(string: "https://maps.apple.com/")!.appending(queryItems: [
            URLQueryItem(name: "q", value: venue.address)
          ])
        ) {
          Label(venue.address, systemImage: "arrow.triangle.turn.up.right.diamond.fill")
        }
        if enabled {
          Button(action: { compose(roomID) }) {
            Label("Review this place", systemImage: "camera.fill")
              .foregroundStyle(.white).frame(maxWidth: .infinity)
          }.buttonStyle(.borderedProminent).controlSize(.large)
        }
        Picker("Restroom", selection: Binding(get: { roomID }, set: { chosen = $0 })) {
          Text("All restrooms").tag("")
          ForEach(venue.bathrooms) { room in Text(room.location + " · " + room.gender).tag(room.id) }
        }
        if let room = venue.bathrooms.first(where: { $0.id == roomID }) {
          RoomCard(room: room, reviews: reviews.filter { personal.visible($0) })
        }
        Picker("Review order", selection:$sort) {
          ForEach(["Newest","Highest","Lowest"],id:\.self) { Text($0) }
        }.pickerStyle(.segmented)
        ForEach(reviews.filter { personal.visible($0) && (roomID.isEmpty || roomID == $0.bathroomId) }.sorted { a,b in
          if sort == "Newest" { return a.visited > b.visited }
          return sort == "Highest" ? a.rating > b.rating : a.rating < b.rating
        }) { review in
          VStack(alignment: .leading, spacing: 10) {
            HStack {
              Text(review.name).bold()
              Spacer()
              Text(review.visited).font(.caption)
              Score(value: Double(review.rating))
            }
            if let room = venue.bathrooms.first(where: { $0.id == review.bathroomId }) {
              Text("\(room.location) · \(room.gender)").font(.subheadline.bold())
            }
            Text(review.body)
            ForEach(review.observations ?? [], id: \.self) { Text($0).font(.callout) }
            if let reply=review.response { Text("Facility manager · "+reply).font(.callout) }
            ReviewControls(review: review)
            if !review.photos.isEmpty {
              TabView {
                ForEach(review.photos, id: \.self) { Photo(path: $0) }
              }.tabViewStyle(.page).frame(height: 260).clipShape(RoundedRectangle(cornerRadius: 15))
            }
          }.padding().background(.white, in: RoundedRectangle(cornerRadius: 20))
        }
        Link("Open on peevue.com", destination: API.site.appending(path: "bathrooms/\(venue.id)"))
      }.padding(20)
    }.background(Color.paper).navigationBarTitleDisplayMode(.inline)
  }
}

struct RouteLinks: View {
  let location: CLLocation
  let here: CLLocation
  var body: some View {
    let miles = here.distance(from:location)/1609.344
    let destination = String(location.coordinate.latitude)+","+String(location.coordinate.longitude)
    VStack(alignment:.leading) {
      Text("Straight-line estimates · check actual time in Maps").font(.caption)
      HStack {
        ForEach(["Walk","Drive"],id:\.self) { mode in
          let minutes = max(1,Int(ceil(miles*60/(mode=="Walk" ? 3 : 22))))
          let flag = mode=="Walk" ? "w" : "d"
          Link(mode+" ~"+String(minutes)+" min", destination:URL(string:"https://maps.apple.com/?daddr="+destination+"&dirflg="+flag)!)
        }
      }
    }
  }
}
