import SwiftUI
import HealthKit

struct Reading: Encodable {
    let id: UUID
    let kind: String
    let value: Double
    let taken_at: Date
}

struct Pairing {
    let endpoint: URL
    let token: String

    init?(_ text: String) {
        guard var parts = URLComponents(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
              parts.scheme == "https", parts.host != nil, parts.user == nil, parts.password == nil,
              parts.query == nil, let secret = parts.fragment, secret.count == 32,
              parts.path.range(of: #"^/watch-api/sessions/[A-Za-z0-9_-]{32}$"#, options: .regularExpression) != nil
        else { return nil }
        parts.fragment = nil
        guard let url = parts.url else { return nil }
        endpoint = url
        token = secret
    }
}

// Keep the pairing credential at the host the patient selected.
final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor
final class WatchShare: ObservableObject {
    @Published var link = ""
    @Published var status = "Paste a pairing link from the bedside browser."
    @Published var running = false
    @Published var shareBreathing = false
    private let health = HKHealthStore()
    private let network = URLSession(configuration: .ephemeral, delegate: NoRedirect(), delegateQueue: nil)
    private var job: Task<Void, Never>?
    private var pairing: Pairing?
    private var generation = 0

    func start() {
        guard !running, let pair = Pairing(link), HKHealthStore.isHealthDataAvailable(),
              let heart = HKQuantityType.quantityType(forIdentifier: .heartRate) else {
            status = "Use an available HealthKit device and an HTTPS pairing link."
            return
        }
        var types = [(heart, "heart_rate")]
        if shareBreathing, let breathing = HKQuantityType.quantityType(forIdentifier: .respiratoryRate) {
            types.append((breathing, "respiratory_rate"))
        }
        running = true
        pairing = pair
        status = "Requesting Health access…"
        generation += 1
        let run = generation
        job = Task {
            do {
                try await health.requestAuthorization(toShare: [], read: Set<HKObjectType>(types.map { $0.0 }))
                let start = Date()
                while !Task.isCancelled {
                    var records = [Reading]()
                    for (type, name) in types {
                        records += try await samples(type, name: name, since: start)
                    }
                    try Task.checkCancellation()
                    var request = URLRequest(url: pair.endpoint.appendingPathComponent("samples"))
                    request.httpMethod = "POST"
                    request.timeoutInterval = 12
                    request.setValue("Bearer " + pair.token, forHTTPHeaderField: "Authorization")
                    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
                    let encoder = JSONEncoder()
                    encoder.dateEncodingStrategy = .custom { date, encoder in
                        let formatter = ISO8601DateFormatter()
                        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
                        var value = encoder.singleValueContainer()
                        try value.encode(formatter.string(from: date))
                    }
                    request.httpBody = try encoder.encode(["readings": records])
                    let (_, response) = try await network.data(for: request)
                    guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
                        throw URLError(.badServerResponse)
                    }
                    guard generation == run else { return }
                    status = records.isEmpty ? "Session reached. No readable new Watch samples yet." :
                        "Shared " + String(records.count) + " Watch samples in this session."
                    try await Task.sleep(nanoseconds: 15_000_000_000)
                }
            } catch {
                guard generation == run else { return }
                stop(message: "Sharing stopped. Check Health permissions, the network and pairing expiry.")
            }
        }
    }

    private func samples(_ type: HKQuantityType, name: String, since start: Date) async throws -> [Reading] {
        try await withCheckedThrowingContinuation { continuation in
            let window = HKQuery.predicateForSamples(withStart: start, end: Date(), options: .strictStartDate)
            let query = HKSampleQuery(sampleType: type, predicate: window, limit: HKObjectQueryNoLimit,
                                      sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)]) {
                _, result, error in
                if let error = error { continuation.resume(throwing: error); return }
                let unit = HKUnit.count().unitDivided(by: .minute())
                let values = (result as? [HKQuantitySample] ?? []).filter {
                    $0.sourceRevision.productType?.hasPrefix("Watch") == true
                }.prefix(120).map { Reading(id: $0.uuid, kind: name, value: $0.quantity.doubleValue(for: unit), taken_at: $0.startDate) }
                continuation.resume(returning: Array(values))
            }
            health.execute(query)
        }
    }

    func stop(message: String = "Sharing stopped.") {
        generation += 1
        job?.cancel()
        job = nil
        running = false
        status = message
        guard let pair = pairing else { return }
        pairing = nil
        link = ""
        Task {
            var request = URLRequest(url: pair.endpoint)
            request.httpMethod = "DELETE"
            request.setValue("Bearer " + pair.token, forHTTPHeaderField: "Authorization")
            _ = try? await network.data(for: request)
        }
    }
}

@main
struct DilWatchBridge: App {
    @StateObject private var share = WatchShare()
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            NavigationStack {
                Form {
                    Section("Bedside session") {
                        SecureField("HTTPS pairing link", text: $share.link)
                            .textInputAutocapitalization(.never).autocorrectionDisabled().disabled(share.running)
                        if let pair = Pairing(share.link) { Text("Destination: " + (pair.endpoint.host ?? "")) }
                    }
                    Section("Measurements") {
                        Text("Apple Watch heart rate")
                        Toggle("Include respiratory rate", isOn: $share.shareBreathing).disabled(share.running)
                        Text("Only available samples collected after you start are shared. Keep this app open.")
                            .font(.footnote)
                    }
                    Section {
                        if share.running { Button("Stop sharing", role: .destructive) { share.stop() } }
                        else { Button("Allow Health access and start") { share.start() }.disabled(Pairing(share.link) == nil) }
                        Text(share.status).font(.footnote)
                    }
                }.navigationTitle("Dil Watch")
            }.onChange(of: phase) { next in
                if next == .background && share.running { share.stop(message: "Sharing stopped when the app left the foreground.") }
            }
        }
    }
}
