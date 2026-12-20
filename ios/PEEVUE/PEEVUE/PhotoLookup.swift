import Combine
import CoreLocation
import Foundation
import MapKit

struct NearbyPlace: Identifiable, Equatable {
  let name: String
  let address: String
  let distance: CLLocationDistance
  let venueID: String
  var category: String? = nil
  var outsideVegas = false
  static func categoryFor(_ kind: MKPointOfInterestCategory?) -> String? {
    switch kind {
    case .park: return "Park or trailhead"
    case .publicTransport: return "Train or bus station"
    case .beach: return "Beach"
    case .stadium: return "Stadium or arena"
    case .restaurant: return "Restaurant"
    case .cafe: return "Café"
    case .hotel: return "Hotel & lounge"
    case .school, .university: return "School"
    case .store: return "Store"
    case .airport: return "Airport"
    case .gasStation: return "Gas station"
    case .bakery: return "Bakery"

    case .library: return "Library"
    case .museum: return "Museum"
    case .brewery: return "Brewery"
    case .hospital: return "Hospital"
    case .fitnessCenter: return "Gym"

    default: return nil
    }
  }
  var id: String { name.lowercased() + "|" + address.lowercased() }

  static func ranked(_ candidates: [Self]) -> [Self] {
    var result = [Self]()
    // Prefer a known PEEVUE record over creating a second listing for the same business.
    for place in candidates.filter({ $0.distance <= 200 }).sorted(by: { $0.distance < $1.distance })
    {
      if let index = result.firstIndex(where: { $0.id == place.id }) {
        if result[index].venueID.isEmpty && !place.venueID.isEmpty { result[index] = place }
      } else {
        result.append(place)
      }
    }
    return Array(result.sorted { $0.distance < $1.distance }.prefix(10))
  }

  static func automatic(_ options: [Self], accuracy: Double) -> Self? {
    guard accuracy >= 0, accuracy <= 65, let first = options.first,
      first.distance <= max(35, accuracy)
    else { return nil }
    return first
  }

  static func applePlace(_ item: MKMapItem, from origin: CLLocation) -> Self? {
    guard let name = item.name?.trimmingCharacters(in: .whitespacesAndNewlines),
      (2...120).contains(name.utf16.count)
    else { return nil }
    let address: String
    let location: CLLocation
    if #available(iOS 26, *) {
      guard let full = item.address?.fullAddress else { return nil }
      address = full
      location = item.location
    } else {
      let p = item.placemark
      guard let street = p.thoroughfare, let city = p.locality, let state = p.administrativeArea,
        let point = p.location
      else { return nil }
      address =
        [p.subThoroughfare, street].compactMap { $0 }.joined(separator: " ") + ", " + city + ", "
        + state
      location = point
    }
    let singleLine = address.components(separatedBy: .newlines).filter { !$0.isEmpty }.joined(
      separator: ", ")
    guard (8...250).contains(singleLine.utf16.count) else { return nil }
    return Self(
      name: name, address: singleLine, distance: location.distance(from: origin), venueID: "",
      category: categoryFor(item.pointOfInterestCategory),
      outsideVegas: location.distance(from: CLLocation(latitude: 36.17, longitude: -115.14)) > 50000
    )
  }
}

extension Draft {
  var needsPlace: Bool {
    venueID.isEmpty && property.isEmpty && address.isEmpty && !consent
  }

  mutating func usePlace(_ suggestion: NearbyPlace, automatic: Bool) {
    guard !automatic || needsPlace else { return }
    if venueID != suggestion.venueID { bathroomID = "" }
    venueID = suggestion.venueID
    property = venueID.isEmpty ? suggestion.name : ""
    address = venueID.isEmpty ? suggestion.address : ""
    if !automatic || category == "Public restroom" {
      category = suggestion.category ?? "Public restroom"
    }
    if !automatic || area == "Las Vegas area" {
      area = suggestion.outsideVegas ? "Outside Las Vegas" : "Las Vegas area"
    }
    consent = false
  }
}

final class PhotoLookup: NSObject, ObservableObject, CLLocationManagerDelegate {
  @Published private(set) var searching = false
  @Published private(set) var message: String?
  @Published private(set) var options: [NearbyPlace] = []
  @Published private(set) var suggestion: NearbyPlace?
  private let manager = CLLocationManager()
  private var venues: [Venue] = []
  private var search: MKLocalSearch?
  private var timeout: Task<Void, Never>?
  private var local: [NearbyPlace] = []

  override init() {
    super.init()
    manager.desiredAccuracy = kCLLocationAccuracyBest
    manager.delegate = self
  }

  func start(_ venues: [Venue]) {
    guard !searching else { return }
    self.venues = venues
    local = []
    options = []
    suggestion = nil
    message = nil
    searching = true
    if manager.authorizationStatus == .notDetermined {
      manager.requestWhenInUseAuthorization()
    } else {
      locationManagerDidChangeAuthorization(manager)
    }
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    guard searching else { return }
    switch manager.authorizationStatus {
    case .notDetermined: return
    case .authorizedAlways, .authorizedWhenInUse:
      guard timeout == nil else { return }
      timeout = Task { [weak self] in
        do { try await Task.sleep(for: .seconds(15)) } catch { return }
        self?.finish("Location search timed out. Choose a place or enter it manually.")
      }
      manager.requestLocation()
    default:
      finish("Location is off. Enter a place manually or allow location access in Settings.")
    }
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    guard searching else { return }
    finish("Couldn’t get your location. Try again or enter a place manually.")
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard searching, search == nil else { return }
    guard let here = locations.last, abs(here.timestamp.timeIntervalSinceNow) <= 30,
      (0...200).contains(here.horizontalAccuracy)
    else {
      finish("Location is too approximate. Enter a place or enable Precise Location and retry.")
      return
    }
    local = NearbyPlace.ranked(
      venues.compactMap { venue in
        guard let point = venue.position else { return nil }
        return NearbyPlace(
          name: venue.name, address: venue.address, distance: point.distance(from: here),
          venueID: venue.id)
      })
    let request = MKLocalPointsOfInterestRequest(center: here.coordinate, radius: 200)
    let lookup = MKLocalSearch(request: request)
    search = lookup
    Task { [weak self] in
      let response = try? await lookup.start()
      guard let self, self.search === lookup else { return }
      let businesses =
        response?.mapItems.compactMap { NearbyPlace.applePlace($0, from: here) } ?? []
      self.options = NearbyPlace.ranked(self.local + businesses)
      self.suggestion = NearbyPlace.automatic(self.options, accuracy: here.horizontalAccuracy)
      self.finish(
        self.options.isEmpty ? "No nearby businesses found. Enter the place manually." : nil)
    }
  }

  func finish(_ text: String? = nil) {
    searching = false
    timeout?.cancel()
    timeout = nil
    manager.stopUpdatingLocation()
    let pending = search
    search = nil
    pending?.cancel()
    message = text
    if options.isEmpty { options = local }
  }
}
