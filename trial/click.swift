import CoreGraphics
import Foundation

let a = CommandLine.arguments
let p = CGPoint(x: Double(a[1])!, y: Double(a[2])!)
let how = a[3]
if how == "altdown" || how == "altup" {
  let e = CGEvent(keyboardEventSource: CGEventSource(stateID: .hidSystemState), virtualKey: 58, keyDown: how == "altdown")!
  e.flags = how == "altdown" ? .maskAlternate : []
  e.post(tap: .cghidEventTap)
  usleep(100_000)
  exit(0)
}
func post(_ type: CGEventType, _ button: CGMouseButton, _ count: Int64, _ at: CGPoint = p) {
  let e = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: at, mouseButton: button)!
  e.setIntegerValueField(.mouseEventClickState, value: count)
  if how == "alt" { e.flags = .maskAlternate }
  if how == "control" { e.flags = .maskControl }
  if how == "command" { e.flags = .maskCommand }
  if how == "dragalt" { e.flags = .maskAlternate }
  e.post(tap: .cghidEventTap)
  usleep(60_000)
}
post(.mouseMoved, .left, 0)
usleep(120_000)
if how == "move" { exit(0) }
if how == "release" { post(.leftMouseUp, .left, 1); exit(0) }
if how.hasPrefix("drag") || how == "hold" {
  let to = CGPoint(x: Double(a[4])!, y: Double(a[5])!)
  post(.leftMouseDown, .left, 1)
  for i in 1...16 {
    let part = Double(i) / 16
    post(.leftMouseDragged, .left, 1, CGPoint(x: p.x + (to.x - p.x) * part, y: p.y + (to.y - p.y) * part))
  }
  usleep(300_000)
  if how == "hold" { exit(0) }
  post(.leftMouseUp, .left, 1, to)
  exit(0)
}
for i in 1...(how == "double" ? 2 : 1) {
  post(how == "right" ? .rightMouseDown : .leftMouseDown, how == "right" ? .right : .left, Int64(i))
  post(how == "right" ? .rightMouseUp : .leftMouseUp, how == "right" ? .right : .left, Int64(i))
}
