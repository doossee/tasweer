import AVFoundation
import Speech

@main struct Check {
  static func main() async throws {
    let ru = Locale(identifier: "ru_RU")
    print("SpeechTranscriber ru:", await SpeechTranscriber.supportedLocale(equivalentTo: ru) as Any)
    let locale = await SpeechTranscriber.supportedLocale(equivalentTo: ru)
    print("DictationTranscriber ru:", locale as Any)
    print("SFSpeechRecognizer on device:", SFSpeechRecognizer(locale: ru)?.supportsOnDeviceRecognition as Any, "auth", SFSpeechRecognizer.authorizationStatus().rawValue)
    guard let locale else { return }
    let module = SpeechTranscriber(locale: locale, preset: .transcription)
    for l in await AssetInventory.reservedLocales { _ = await AssetInventory.release(reservedLocale: l) }
    print("reserved", try await AssetInventory.reserve(locale: locale), "status", await AssetInventory.status(forModules: [module]))
    if let request = try await AssetInventory.assetInstallationRequest(supporting: [module]) { try await request.downloadAndInstall() }
    let context = AnalysisContext()
    context.contextualStrings[.general] = ["Button", "Card", "Badge", "outline", "primary"]
    let analyzer = SpeechAnalyzer(modules: [module])
    try await analyzer.setContext(context)
    let start = Date()
    async let text = module.results.reduce("") { $1.isFinal ? $0 + String($1.text.characters) : $0 }
    let file = try AVAudioFile(forReading: URL(fileURLWithPath: CommandLine.arguments[1]))
    if let last = try await analyzer.analyzeSequence(from: file) { try await analyzer.finalizeAndFinish(through: last) }
    print("APPLE:", try await text, String(format: "%.1f s", Date().timeIntervalSince(start)))
  }
}
