import Foundation

struct JamendoResponse: Decodable {
    let headers: JamendoHeaders?
    let results: [JamendoTrack]
}

struct JamendoHeaders: Decodable {
    let status: String?
    let error_message: String?
}

struct JamendoTrack: Decodable, Identifiable {
    let id: String
    let name: String
    let artist_name: String
    let duration: Int
    let audio: String?
    let album_image: String?
    let shareurl: String?
    let license_ccurl: String?
}

enum JamendoService {
    // Public application identifier. Never place the Client Secret in the iOS app.
    private static let clientID = "7b9b4e4e"

    static func search(_ query: String) async throws -> [JamendoTrack] {
        var components = URLComponents(string: "https://api.jamendo.com/v3.0/tracks/")!
        components.queryItems = [
            URLQueryItem(name: "client_id", value: clientID),
            URLQueryItem(name: "format", value: "json"),
            URLQueryItem(name: "limit", value: "30"),
            URLQueryItem(name: "search", value: query),
            URLQueryItem(name: "audioformat", value: "mp32"),
            URLQueryItem(name: "include", value: "licenses"),
            URLQueryItem(name: "type", value: "single albumtrack")
        ]

        let (data, response) = try await URLSession.shared.data(from: components.url!)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }

        let decoded = try JSONDecoder().decode(JamendoResponse.self, from: data)
        guard decoded.headers?.status == "success" else {
            throw NSError(domain: "Jamendo", code: 1, userInfo: [
                NSLocalizedDescriptionKey: decoded.headers?.error_message ?? "Jamendo API error"
            ])
        }
        return decoded.results.filter { $0.audio != nil }
    }
}
