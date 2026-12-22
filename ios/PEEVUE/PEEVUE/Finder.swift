import SwiftUI
import MapKit

extension Venue {
  var status: FinderStatus {
    finder ?? (facility?.closed == true
      ? FinderStatus(kind: "closed", label: "Closed", avoid: [])
      : FinderStatus(kind: "unknown", label: "Availability unverified", avoid: []))
  }
}

enum RouteResult: Equatable {
  case time(Double), unreachable, unknown
  var seconds: Double? {
    if case .time(let value) = self { return value }
    return nil
  }
}

struct TravelPlan {
  var key = ""
  var results: [String: RouteResult] = [:]

  func ranked(_ ids: [String]) -> [String] {
    let timed = ids.filter { results[$0]?.seconds != nil }
    if timed.isEmpty { return Array(ids.filter { results[$0] != .unreachable }.prefix(3)) }
    return Array(timed.sorted { results[$0]!.seconds! < results[$1]!.seconds! }.prefix(3))
  }

  static func calculate(from here: CLLocation, to places: [Venue], walking: Bool, key: String) async -> TravelPlan {
    var plan = TravelPlan(key:key)
    await withTaskGroup(of: (String, RouteResult).self) { group in
      for place in places.prefix(6) {
        guard let pin = place.position else { continue }
        group.addTask {
          let request = MKDirections.Request()
          request.source = MKMapItem(placemark: MKPlacemark(coordinate: here.coordinate))
          request.destination = MKMapItem(placemark: MKPlacemark(coordinate: pin.coordinate))
          request.transportType = walking ? .walking : .automobile
          let directions = MKDirections(request: request)
          do {
            let response = try await withTaskCancellationHandler {
              try await directions.calculate()
            } onCancel: { directions.cancel() }
            let time = response.routes.map(\.expectedTravelTime).min()
            return (place.id, time.map(RouteResult.time) ?? .unreachable)
          } catch let error as MKError where error.code == .directionsNotFound {
            return (place.id, .unreachable)
          } catch { return (place.id, .unknown) }
        }
      }
      for await (id,result) in group { plan.results[id] = result }
    }
    return plan
  }
}

struct FinderLink: View {
  let venue: Venue
  let walk: Bool
  let seconds: Double?
  var body: some View {
    if let pin = venue.position?.coordinate,
       let url = URL(string:"https://maps.apple.com/?daddr=\(pin.latitude),\(pin.longitude)&dirflg=\(walk ? "w" : "d")") {
      let duration = seconds.map { " · \(max(1,Int(ceil($0 / 60)))) min" } ?? ""
      Link(destination:url) {
        Label((walk ? "Walk" : "Drive") + duration + " · Apple Maps", systemImage:"arrow.triangle.turn.up.right.diamond.fill")
          .font(.subheadline.bold()).frame(maxWidth:.infinity,minHeight:44)
          .background(Color.lime,in:Capsule())
      }.accessibilityHint("Directions to " + venue.name)
    }
  }
}

enum NearbyFallback {
  static let radius: CLLocationDistance = 5 * 1609.344

  static func needed(_ distances: [CLLocationDistance]) -> Bool {
    !distances.contains { $0 >= 0 && $0 <= radius }
  }
}

// Only presented after an explicit tap. Map results never enter the review feed.
struct NearbySuggestions: View {
  let origin: CLLocation
  let walking: Bool
  @Environment(\.dismiss) private var dismiss
  @State private var items: [MKMapItem] = []
  @State private var loading = true
  @State private var failed = false
  @State private var requestID = 0

  var body: some View {
    NavigationStack {
      List {
        Section {
          Text("These Apple Maps suggestions are unverified. Check restroom access, hours and your requirements before going.")
          if loading {
            ProgressView("Searching nearby…")
          } else if items.isEmpty {
            Text(failed ? "Couldn’t reach Apple Maps." : "No nearby suggestions found.")
            Button("Try again") { requestID += 1 }
          }
        }
        ForEach(items.indices, id: \.self) { index in
          let item = items[index]
          VStack(alignment: .leading, spacing: 6) {
            Text(item.name ?? "Nearby place").font(.headline)
            if let address = item.placemark.title { Text(address).font(.subheadline) }
            if let pin = item.placemark.location {
              Text("\(pin.distance(from: origin) / 1609.344, specifier: "%.1f") mi straight line")
            }
            Button(walking ? "Walking directions" : "Driving directions") {
              item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey:
                walking ? MKLaunchOptionsDirectionsModeWalking : MKLaunchOptionsDirectionsModeDriving])
            }.accessibilityHint("Open Apple Maps for " + (item.name ?? "this place"))
          }
        }
      }
      .navigationTitle("Unverified places")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { Button("Done") { dismiss() } }
      .task(id: requestID) {
        loading = true
        failed = false
        let request = MKLocalPointsOfInterestRequest(center: origin.coordinate, radius: NearbyFallback.radius)
        request.pointOfInterestFilter = .init(including: [
          .restroom, .park, .library, .gasStation, .cafe, .store, .restaurant,
          .hotel, .museum, .hospital, .publicTransport
        ])
        let search = MKLocalSearch(request: request)
        do {
          let result = try await search.start()
          guard !Task.isCancelled else { return }
          let sorted = result.mapItems.compactMap { item -> (MKMapItem, Double)? in
            guard let point = item.placemark.location, item.name != nil else { return nil }
            let distance = point.distance(from: origin)
            return distance <= NearbyFallback.radius ? (item, distance) : nil
          }.sorted { $0.1 < $1.1 }
          items = sorted.prefix(5).map { $0.0 }
        } catch {
          guard !Task.isCancelled else { return }
          failed = true
        }
        loading = false
      }
    }
  }
}
