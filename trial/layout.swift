import Carbon
import Foundation

let filter = [kTISPropertyInputSourceID as String: CommandLine.arguments[1]] as CFDictionary
let found = TISCreateInputSourceList(filter, true).takeRetainedValue() as! [TISInputSource]
guard let source = found.first else { print("нет такой раскладки"); exit(1) }
print("включена \(TISEnableInputSource(source)), выбрана \(TISSelectInputSource(source))")
