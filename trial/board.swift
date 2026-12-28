import AppKit

// What is being carried right now, as other programs see it.
let board = NSPasteboard(name: .drag)
print("types:", (board.types ?? []).map(\.rawValue).joined(separator: ", "))
for item in board.pasteboardItems ?? [] {
  for type in item.types where type.rawValue.contains("url") || type.rawValue.contains("promise") {
    print(" ", type.rawValue, "=", item.string(forType: type) ?? "?")
  }
}
