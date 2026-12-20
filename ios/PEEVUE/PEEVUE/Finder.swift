import SwiftUI
import MapKit

struct FinderStatus: Decodable {
  let kind, label: String
  let avoid: [String]
  var symbol: String {
    switch kind {
    case "closed": "×"
    case "restricted": "!"
    case "available": "✓"
    default: "?"
    }
  }
  func allows(_ needs: Set<String>) -> Bool {
    kind != "closed" && needs.isDisjoint(with: avoid)
  }
}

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
