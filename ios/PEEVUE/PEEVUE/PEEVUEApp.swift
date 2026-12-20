import Combine
import SwiftUI

@main
struct PEEVUEApp: App {
  @UIApplicationDelegateAdaptor(NotificationDelegate.self) var notifications
  @StateObject private var account = Account()
  @StateObject private var personal = Personal()
  var body: some Scene {
    WindowGroup {
      ContentView().environmentObject(account).environmentObject(personal).environmentObject(notifications)
        .onChange(of:account.session?.user.id,initial:true) {
          account.notifications = notifications
          notifications.connect(account,personal)
        }
        .onChange(of:personal.saved) {
          if notifications.active && UserDefaults.standard.bool(forKey:"alertFavorites") { notifications.update(true, savedOnly: true) }
        }
    }
  }
}

import UserNotifications

@MainActor
final class NotificationDelegate: NSObject, UIApplicationDelegate, ObservableObject {
  @Published var message = ""
  @Published var active = false
  @Published var favorites = false
  private var device: String?
  private weak var account: Account?
  private weak var personal: Personal?
  private var owner: String?
  private var pending: Task<Void,Never>?
  private let defaults = UserDefaults.standard

  func connect(_ account: Account, _ personal: Personal) {
    self.account = account
    self.personal = personal
    let next = account.session?.user.id
    if owner != next {
      pending?.cancel()
      owner = next
      message = ""
      active = next != nil && defaults.string(forKey:"alertOwner") == next
      favorites = active && defaults.bool(forKey:"alertFavorites")
      if active { UIApplication.shared.registerForRemoteNotifications() }
    }
  }

  func enable() async {
    do {
      guard try await UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound]) else {
        message = "Allow notifications in iPhone Settings first."
        return
      }
      message = "Connecting…"
      UIApplication.shared.registerForRemoteNotifications()
    } catch { message = "Unable to request notifications." }
  }

  func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken data: Data) {
    device = data.map { String(format:"%02x",$0) }.joined()
    if active || message == "Connecting…" { update(true) }
  }

  func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
    message = "Notifications unavailable. Check your connection and retry."
  }

  static func request(_ token:String,_ enabled:Bool,_ ids:[String]) throws -> URLRequest {
    var req = MemberEndpoint.alerts.request()
    req.httpMethod = "POST"
    req.setValue("application/json",forHTTPHeaderField:"Content-Type")
    req.httpBody = try JSONSerialization.data(withJSONObject:["token":token,"enabled":enabled,"favorites":ids] as [String:Any])
    return req
  }

  func update(_ enabled: Bool, savedOnly: Bool = false) {
    guard let device, let account, let owner, owner == account.session?.user.id else {
      message = "Waiting for Apple registration. Please retry."
      UIApplication.shared.registerForRemoteNotifications()
      return
    }
    pending?.cancel()
    let include = savedOnly ? defaults.bool(forKey:"alertFavorites") : favorites
    let ids = enabled && include ? Array((personal?.saved ?? []).sorted().prefix(100)) : []
    pending = Task {
      do {
        try await account.saveMember(Self.request(device,enabled,ids))
        try Task.checkCancellation()
        guard self.owner == owner else { return }
        active = enabled
        defaults.set(enabled ? owner:nil,forKey:"alertOwner")
        defaults.set(enabled && include,forKey:"alertFavorites")
        if !enabled { UIApplication.shared.unregisterForRemoteNotifications() }
        message = enabled ? "Notifications on" : "Notifications off"
      } catch is CancellationError {} catch {
        if !Task.isCancelled { message = "Could not save. Check your connection and try again." }
      }
    }
  }

  func disconnect(_ session:Account.Session) {
    pending?.cancel()
    defaults.removeObject(forKey:"alertOwner")
    defaults.removeObject(forKey:"alertFavorites")
    UIApplication.shared.unregisterForRemoteNotifications()
    guard let device,var req = try? Self.request(device,false,[]) else { return }
    req.setValue("Bearer "+session.access_token,forHTTPHeaderField:"Authorization")
    Task { _ = try? await URLSession.shared.data(for:req) }
  }
}

struct AlertSettings: View {
  @EnvironmentObject var notifications: NotificationDelegate
  var body: some View {
    DisclosureGroup("Activity notifications") {
      Text("Receive generic alerts for reviews, replies, messages and moderation. This links your Apple notification token to your account.").font(.caption)
      Toggle("Include saved places",isOn:$notifications.favorites)
      Text("This also shares up to 100 saved facility IDs with PEEVUE when you save these settings.").font(.caption)
      Button(notifications.active ? "Save alert options" : "Enable alerts") {
        Task { await notifications.enable() }
      }.buttonStyle(.borderless)
      if notifications.active {
        Button("Disable alerts") { notifications.update(false) }.buttonStyle(.borderless)
      }
      Text(notifications.message).font(.caption)
    }
  }
}
