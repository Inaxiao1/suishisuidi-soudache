// Check decoded programme frames against both native browser captures.
// This is only a sample of the final encode, independent of the UI seek test.
import Foundation
import AVFoundation
import ImageIO
import CoreGraphics

enum CheckError: Error {
    case invalidSource, invalidFrame, pixelRead, largeError(Double), invalidTime
}
func small(_ image: CGImage) throws -> [UInt8] {
    let width = 312, height = 176
    var data = [UInt8](repeating:0,count:width*height*4)
    try data.withUnsafeMutableBytes { mem in
        guard let context = CGContext(data:mem.baseAddress, width:width, height:height,
            bitsPerComponent:8, bytesPerRow:width*4,
            space:CGColorSpace(name:CGColorSpace.sRGB)!, bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue) else {
            throw CheckError.pixelRead
        }
        context.interpolationQuality = .high
        context.draw(image,in:CGRect(x:0,y:0,width:width,height:height))
    }
    return data
}
func expected(_ folder: URL, _ frame: Int) throws -> CGImage {
    let text = try String(contentsOf:folder.appendingPathComponent("frames.csv"),encoding:.utf8)
    let time = 1000.0 * Double(frame) / 60.0
    let rows = text.split(separator:"\n").map { $0.split(separator:",") }
    let row = rows.min { abs(Double($0[1])!-time) < abs(Double($1[1])!-time) }!
    let url = folder.appendingPathComponent(String(row[0]))
    guard let source = CGImageSourceCreateWithURL(url as CFURL,nil),
          let image = CGImageSourceCreateImageAtIndex(source,0,nil) else { throw CheckError.invalidSource }
    return image
}
let root = URL(fileURLWithPath:CommandLine.arguments[1],isDirectory:true)
let movie = AVURLAsset(url:URL(fileURLWithPath:CommandLine.arguments[2]))
let reader = AVAssetImageGenerator(asset:movie)
reader.requestedTimeToleranceBefore = .zero
reader.requestedTimeToleranceAfter = .zero
var stats = [Double]()
for id in 0..<24 {
    for frame in [76,153,211] {
        try autoreleasepool {
            let stamp = CMTime(value:CMTimeValue(id*300+frame),timescale:60)
            var actual = CMTime.invalid
            let image = try reader.copyCGImage(at:stamp,actualTime:&actual)
            guard abs(stamp.seconds-actual.seconds)<0.001 else {throw CheckError.invalidTime}
            for (side,x) in [("before",24),("after",1288)] {
                guard let decoded = image.cropping(to:CGRect(x:x,y:125,width:1248,height:702)) else {
                    throw CheckError.invalidFrame
                }
                let folder = root.appendingPathComponent(side).appendingPathComponent(String(id))
                let a = try small(try expected(folder,frame)), b = try small(decoded)
                var total = 0
                for i in 0..<a.count where (i&3) != 3 { total += abs(Int(a[i])-Int(b[i])) }
                let error = Double(total) / Double(a.count/4*3)
                guard error < 7 else {throw CheckError.largeError(error)}
                stats.append(error)
            }
        }
    }
}
print("Decoded \(stats.count) sample panels on exact timestamps, mean RGB difference \(stats.reduce(0,+)/Double(stats.count)), worst \(stats.max()!)")
