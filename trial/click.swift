import CoreGraphics
import Foundation

let a = CommandLine.arguments
let p = CGPoint(x: Double(a[1])!, y: Double(a[2])!)
let how = a[3]
func post(_ type: CGEventType, _ button: CGMouseButton, _ count: Int64) {
  let e = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: p, mouseButton: button)!
  e.setIntegerValueField(.mouseEventClickState, value: count)
  if how == "alt" { e.flags = .maskAlternate }
  if how == "control" { e.flags = .maskControl }
  e.post(tap: .cghidEventTap)
  usleep(60_000)
}
post(.mouseMoved, .left, 0)
usleep(120_000)
for i in 1...(how == "double" ? 2 : 1) {
  post(how == "right" ? .rightMouseDown : .leftMouseDown, how == "right" ? .right : .left, Int64(i))
  post(how == "right" ? .rightMouseUp : .leftMouseUp, how == "right" ? .right : .left, Int64(i))
}
