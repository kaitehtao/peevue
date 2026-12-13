import SwiftUI

@main
struct PEEVUEApp: App {
  @StateObject private var account = Account()
  @StateObject private var personal = Personal()
  var body: some Scene {
    WindowGroup {
      ContentView().environmentObject(account).environmentObject(personal)
    }
  }
}
