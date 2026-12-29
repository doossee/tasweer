import Foundation
import ImageIO
import UniformTypeIdentifiers

// heic <from.jpg> <to.heic> <orientation>: a photo the way an iPhone writes it, lying on its side and with the place where it was taken.
// heic say <file>: its size, how it is turned, and whether it knows the place.
let a = Array(CommandLine.arguments.dropFirst())
if a[0] == "say" {
  let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, nil)!
  let about = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as! [CFString: Any]
  let gps = about[kCGImagePropertyGPSDictionary] != nil
  print("\(CGImageSourceGetType(source)! as String) \(about[kCGImagePropertyPixelWidth]!)x\(about[kCGImagePropertyPixelHeight]!) turned \(about[kCGImagePropertyOrientation] ?? 1) place \(gps)")
  exit(0)
}
let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[0]) as CFURL, nil)!
let image = CGImageSourceCreateImageAtIndex(source, 0, nil)!
guard let out = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, UTType.heic.identifier as CFString, 1, nil) else { print("no encoder"); exit(3) }
let about: [CFString: Any] = [
  kCGImagePropertyOrientation: Int(a[2])!,
  kCGImagePropertyGPSDictionary: [kCGImagePropertyGPSLatitude: 41.31, kCGImagePropertyGPSLatitudeRef: "N", kCGImagePropertyGPSLongitude: 69.28, kCGImagePropertyGPSLongitudeRef: "E"],
  kCGImagePropertyTIFFDictionary: [kCGImagePropertyTIFFMake: "Apple", kCGImagePropertyTIFFModel: "iPhone"],
]
CGImageDestinationAddImage(out, image, about as CFDictionary)
print(CGImageDestinationFinalize(out) ? "written" : "not written")
