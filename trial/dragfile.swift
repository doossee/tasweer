import CoreGraphics
import Foundation

// Presses in one place, carries to the other and lets go there, slowly enough for a drag between programs.
let a = CommandLine.arguments.dropFirst().map { Double($0)! }
let from = CGPoint(x: a[0], y: a[1]), to = CGPoint(x: a[2], y: a[3])
func post(_ type: CGEventType, _ at: CGPoint, _ ms: UInt32) {
  let e = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: at, mouseButton: .left)!
  e.setIntegerValueField(.mouseEventClickState, value: type == .mouseMoved ? 0 : 1)
  e.post(tap: .cghidEventTap)
  usleep(ms * 1000)
}
post(.mouseMoved, from, 300)
post(.leftMouseDown, from, 350)
for i in 1...40 {
  let part = Double(i) / 40
  post(.leftMouseDragged, CGPoint(x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part), 25)
}
for i in 0..<16 { post(.leftMouseDragged, CGPoint(x: to.x + Double(i % 2) * 3, y: to.y), 60) }
post(.leftMouseUp, to, 200)
