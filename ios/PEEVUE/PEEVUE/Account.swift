import AuthenticationServices
import Combine
import CryptoKit
import Security
import SwiftUI

enum LoginFlow {
  static let callback = "com.peevue.ios://auth/callback"
  static func random() throws -> String {
    var bytes = [UInt8](repeating: 0, count: 32)
    guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else {
      throw API.Failure("Could not start a secure sign-in. Please retry.")
    }
    return bytes.map { String(format: "%02x", $0) }.joined()
  }
  static func challenge(_ verifier: String) -> String {
    Data(SHA256.hash(data: Data(verifier.utf8))).base64EncodedString()
      .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
  }
  static func code(_ url: URL?) throws -> String {
    guard let url, let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
      parts.scheme == "com.peevue.ios", parts.host == "auth", parts.path == "/callback",
      parts.user == nil, parts.password == nil, parts.port == nil, parts.fragment == nil,
      let codes = parts.queryItems?.filter({ $0.name == "code" }), codes.count == 1,
      let code = codes.first?.value, !code.isEmpty
    else {
      throw API.Failure("Google did not return a sign-in code. Try again.")
    }
    return code
  }
}

@MainActor
final class Account: NSObject, ObservableObject, ASWebAuthenticationPresentationContextProviding {
  struct Config: Decodable {
    let enabled: Bool
    let url, key: String
  }
  struct Settings: Decodable { let external: [String: Bool] }
  struct Session: Codable {
    struct User: Codable {
      let id: String
      let email: String?
    }
    let access_token, refresh_token: String
    let expires_at: Double
    let user: User
  }
  @Published private(set) var session: Session?
  @Published private(set) var appleEnabled = false
  @Published private(set) var emailEnabled = false
  @Published private(set) var googleEnabled = false
  @Published var error: String?
  @Published private(set) var busy = false
  private var browser: ASWebAuthenticationSession?
  private var nonce: String?
  private var key: String?
  private let auth = URL(string: "https://tiadxpijawiiljzybydl.supabase.co/auth/v1")!
  private var item: [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.peevue.ios",
      kSecAttrAccount as String: "session",
    ]
  }
  override init() {
    super.init()
    var query = item
    query[kSecReturnData as String] = true
    var result: CFTypeRef?
    if SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
      let bytes = result as? Data
    {
      session = try? JSONDecoder().decode(Session.self, from: bytes)
    }
  }
  func configure() async {
    do {
      let (data, _) = try await URLSession.shared.data(from: API.site.appending(path: "api/config"))
      let config = try JSONDecoder().decode(Config.self, from: data)
      guard config.enabled, URL(string: config.url)?.host == auth.host, !config.key.isEmpty else {
        throw API.Failure("Account service unavailable.")
      }
      key = config.key
      var req = URLRequest(url: auth.appending(path: "settings"))
      req.setValue(config.key, forHTTPHeaderField: "apikey")
      let (bytes, _) = try await URLSession.shared.data(for: req)
      let flags = try JSONDecoder().decode(Settings.self, from: bytes).external
      appleEnabled = flags["apple"] == true
      emailEnabled = flags["email"] == true
      googleEnabled = appleEnabled && flags["google"] == true
    } catch { self.error = "Couldn’t check sign-in options. Please retry." }
  }
  private var refreshTask: Task<Void, Error>?
  private func exchange(_ grant: String, _ payload: [String: String]) async throws {
    guard let key else { throw API.Failure("Please reconnect and retry sign-in.") }
    var request = URLRequest(
      url: auth.appending(path: "token").appending(queryItems: [
        .init(name: "grant_type", value: grant)
      ]))
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue(key, forHTTPHeaderField: "apikey")
    request.httpBody = try JSONEncoder().encode(payload)
    let (data, response) = try await URLSession.shared.data(for: request)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else {
      throw API.Failure("PEEVUE couldn’t verify this session. Sign in again.")
    }
    let next = try JSONDecoder().decode(Session.self, from: data)
    if grant == "refresh_token" {
      try Task.checkCancellation()
      guard let previous = session, previous.user.id == next.user.id,
        previous.refresh_token == payload["refresh_token"]
      else { throw CancellationError() }
    }
    var record = item
    record[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
    record[kSecValueData as String] = try JSONEncoder().encode(next)
    SecItemDelete(item as CFDictionary)
    guard SecItemAdd(record as CFDictionary, nil) == errSecSuccess else {
      throw API.Failure("Could not save the session securely.")
    }
    session = next
  }
  func token() async throws -> String? {
    guard let current = session else { return nil }
    if current.expires_at < Date.now.timeIntervalSince1970 + 90 {
      if let refreshTask {
        try await refreshTask.value
      } else {
        let task = Task {
          if key == nil { await configure() }
          try Task.checkCancellation()
          try await exchange("refresh_token", ["refresh_token": current.refresh_token])
        }
        refreshTask = task
        defer { refreshTask = nil }
        try await task.value
      }
    }
    guard session?.user.id == current.user.id, let bearer = session?.access_token else {
      throw API.Failure("Sign in again before submitting.")
    }
    return bearer
  }
  func passwordLogin(_ email: String, password: String) async {
    guard !busy else { return }
    busy = true
    error = nil
    defer { busy = false }
    do {
      try await exchange(
        "password",
        ["email": email.trimmingCharacters(in: .whitespacesAndNewlines), "password": password])
    } catch { self.error = "Couldn’t sign in. Check your PEEVUE email and password." }
  }

  static func deletionRequest(id: String, token: String) throws -> URLRequest {
    var req = URLRequest(url: API.site.appending(path: "api/me/delete"), timeoutInterval: 60)
    req.httpMethod = "POST"
    req.httpShouldHandleCookies = false
    req.setValue(API.site.absoluteString, forHTTPHeaderField: "Origin")
    req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.httpBody = try JSONEncoder().encode(["account": id, "confirmation": "DELETE"])
    return req
  }

  func deleteAccount(id: String) async -> Bool {
    guard !busy, session?.user.id == id else { return false }
    busy = true
    defer { busy = false }
    error = nil
    do {
      guard let token = try await token(), session?.user.id == id else {
        throw API.Failure("Sign in again before deleting your account.")
      }
      let (data, response) = try await URLSession.shared.data(
        for: Self.deletionRequest(id: id, token: token))
      struct Result: Decodable {
        let deleted: Bool?
        let error: String?
      }
      let result = try JSONDecoder().decode(Result.self, from: data)
      guard (response as? HTTPURLResponse)?.statusCode == 200, result.deleted == true else {
        throw API.Failure(result.error ?? "Deletion could not be confirmed. Retry to finish.")
      }
      SecItemDelete(item as CFDictionary)
      session = nil
      return true
    } catch {
      self.error =
        (error as? API.Failure)?.errorDescription
        ?? "Couldn’t confirm deletion. Check your connection and retry."
      return false
    }
  }

  weak var notifications: NotificationDelegate?
  func signOut() {
    if let session { notifications?.disconnect(session) }
    refreshTask?.cancel()
    let current = session
    SecItemDelete(item as CFDictionary)
    session = nil
    guard let current, let key else { return }
    Task {
      var req = URLRequest(
        url: auth.appending(path: "logout").appending(queryItems: [
          .init(name: "scope", value: "local")
        ]))
      req.httpMethod = "POST"
      req.setValue(key, forHTTPHeaderField: "apikey")
      req.setValue("Bearer " + current.access_token, forHTTPHeaderField: "Authorization")
      _ = try? await URLSession.shared.data(for: req)
    }
  }
  func prepare(_ request: ASAuthorizationAppleIDRequest) {
    do {
      let raw = try LoginFlow.random()
      nonce = raw
      request.nonce = SHA256.hash(data: Data(raw.utf8)).map { String(format: "%02x", $0) }.joined()
      request.requestedScopes = [.email]
    } catch { self.error = error.localizedDescription }
  }
  func finish(_ result: Result<ASAuthorization, Error>) async {
    defer {
      nonce = nil
      busy = false
    }
    busy = true
    do {
      guard let nonce, let c = try result.get().credential as? ASAuthorizationAppleIDCredential,
        let data = c.identityToken, let jwt = String(data: data, encoding: .utf8)
      else {
        throw API.Failure("Apple sign-in was not completed.")
      }
      try await exchange("id_token", ["provider": "apple", "id_token": jwt, "nonce": nonce])
    } catch { self.error = error.localizedDescription }
  }
  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
    UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
      ?? ASPresentationAnchor()
  }
  func google() {
    guard !busy else { return }
    do {
      let verifier = try LoginFlow.random()
      let url = auth.appending(path: "authorize").appending(queryItems: [
        .init(name: "provider", value: "google"),
        .init(name: "redirect_to", value: LoginFlow.callback),
        .init(name: "code_challenge", value: LoginFlow.challenge(verifier)),
        .init(name: "code_challenge_method", value: "s256"),
      ])
      busy = true
      let web = ASWebAuthenticationSession(url: url, callbackURLScheme: "com.peevue.ios") {
        [weak self] callback, error in
        Task { @MainActor in
          guard let self else { return }
          defer {
            self.busy = false
            self.browser = nil
          }
          if error != nil { return }
          do {
            try await self.exchange(
              "pkce", ["auth_code": try LoginFlow.code(callback), "code_verifier": verifier])
          } catch { self.error = error.localizedDescription }
        }
      }
      browser = web
      web.presentationContextProvider = self
      if !web.start() {
        busy = false
        browser = nil
        error = "Couldn’t open the sign-in window."
      }
    } catch { self.error = error.localizedDescription }
  }
}
