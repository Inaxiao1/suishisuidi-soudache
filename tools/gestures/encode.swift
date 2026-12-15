// Encode measured timestamps from the client, without interpolation.
// The paired version adds labels outside the two original camera views.
import Foundation
import AVFoundation
import CoreVideo
import CoreGraphics
import ImageIO

struct ReviewFailure: Error, CustomStringConvertible {
    let description: String
    init(_ s: String) { description = s }
}
struct Source {
    let folder: URL
    let samples: [(name: String, time: Double)]
    var pos = 0
    init(_ base: URL, _ label: String, _ id: String, _ duration: Int) throws {
        folder = base.appendingPathComponent(label, isDirectory: true).appendingPathComponent("capture", isDirectory: true).appendingPathComponent(id, isDirectory: true)
        let text = try String(contentsOf: folder.appendingPathComponent("frames.csv"), encoding: .utf8)
        samples = try text.split(separator: "\n").map { line in
            let fields = line.split(separator: ",")
            guard fields.count == 2, let stamp = Double(fields[1]) else { throw ReviewFailure("Bad timestamp") }
            return (String(fields[0]), stamp)
        }
        guard samples.count > duration / 18, samples[0].time <= 0, samples.last!.time >= Double(duration) else {
            throw ReviewFailure("Missing frames at " + folder.path)
        }
    }
    mutating func at(_ ms: Double) throws -> CGImage {
        while pos + 1 < samples.count && abs(samples[pos+1].time-ms) <= abs(samples[pos].time-ms) { pos += 1 }
        guard abs(samples[pos].time-ms) < 26 else { throw ReviewFailure("Capture gap at \(ms), " + folder.path) }
        return try image(folder.appendingPathComponent(samples[pos].name), 1600, 900)
    }
}

func image(_ url: URL, _ w:Int, _ h:Int) throws -> CGImage {
    guard let data = CGImageSourceCreateWithURL(url as CFURL, nil),
          let output = CGImageSourceCreateImageAtIndex(data, 0, nil),
          output.width == w, output.height == h else { throw ReviewFailure("Invalid image " + url.path) }
    return output
}
let args = CommandLine.arguments
guard args.count == 4 else { throw ReviewFailure("Pass input folder and destination MP4.") }
let root = URL(fileURLWithPath: args[1], isDirectory: true)
let output = URL(fileURLWithPath: args[2])
struct Clip:Decodable {
    let id:String
    let duration:Int
}
let ids = try JSONDecoder().decode([Clip].self, from: Data(contentsOf:root.appendingPathComponent("timeline.json")))
let mode = args[3]
let paired = mode == "pair"
let width = paired ? 2560 : 1600, height = 900, fps = 60
let plateBox = CGRect(x: 0, y: 0, width: width, height: height)
let leftBox = CGRect(x: 24, y: 73, width: 1248, height: 702)
let rightBox = CGRect(x: 1288, y: 73, width: 1248, height: 702)
let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoWidthKey: width, AVVideoHeightKey: height, AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoColorPropertiesKey: [
        AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
        AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
        AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2
    ],
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: paired ? 21800000 : 15400000,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: 30,
        AVVideoExpectedSourceFrameRateKey: fps
    ]
])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String:width, kCVPixelBufferHeightKey as String:height,
    kCVPixelBufferCGImageCompatibilityKey as String:true,
    kCVPixelBufferCGBitmapContextCompatibilityKey as String:true
])
let color = CGColorSpace(name: CGColorSpace.sRGB)!
let bitmap = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
guard writer.canAdd(input) else { throw ReviewFailure("Codec unavailable") }
writer.add(input)
guard writer.startWriting() else { throw ReviewFailure(writer.error?.localizedDescription ?? "Open writer") }
writer.startSession(atSourceTime: .zero)
guard let pool = adaptor.pixelBufferPool else { throw ReviewFailure("Pixel buffer pool") }
func stamp(_ i:Int) -> CMTime {
    CMTime(value: CMTimeValue(i), timescale: CMTimeScale(fps))
}
var offset = 0
for part in ids {
    let id = part.id, frames = part.duration * fps / 1000
    let plate = paired ? try image(root.appendingPathComponent("plate-\(id).png"),width,height) : nil
    var before = paired ? try Source(root, "before", id, part.duration) : nil
    var after = try Source(root, paired ? "after" : mode, id, part.duration)
    for frame in 0..<frames {
        let time = Double(frame) * 1000.0 / Double(fps)
        while !input.isReadyForMoreMediaData {
            guard writer.status == .writing else { throw ReviewFailure(writer.error?.localizedDescription ?? "Video stalled") }
            Thread.sleep(forTimeInterval:0.0015)
        }
        try autoreleasepool {
            var raw: CVPixelBuffer?
            guard CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault,pool,&raw) == kCVReturnSuccess, let buf = raw else {
                throw ReviewFailure("Unable to create video buffer")
            }
            let a = try before?.at(time), b = try after.at(time)
            CVPixelBufferLockBaseAddress(buf, [])
            do {
                defer { CVPixelBufferUnlockBaseAddress(buf, []) }
                guard let g = CGContext(data:CVPixelBufferGetBaseAddress(buf),width:width,height:height,bitsPerComponent:8,
                                        bytesPerRow:CVPixelBufferGetBytesPerRow(buf),space:color,bitmapInfo:bitmap) else {
                    throw ReviewFailure("Drawing context")
                }
                g.setBlendMode(.copy)
                if let a = a, let plate = plate {
                    g.interpolationQuality = .high
                    g.draw(plate,in:plateBox)
                    g.draw(a,in:leftBox)
                    g.draw(b,in:rightBox)
                    g.setFillColor(red:0.42,green:0.93,blue:0.79,alpha:1)
                    g.fill(CGRect(x:0,y:0,width:((frame+1)*width/frames),height:4))
                } else {
                    g.interpolationQuality = .none
                    g.draw(b,in:plateBox)
                }
            }
            guard adaptor.append(buf,withPresentationTime:stamp(offset+frame)) else {
                throw ReviewFailure(writer.error?.localizedDescription ?? "Write frame")
            }
        }
    }
    offset += frames
    print("Encoded \(id) — \(frames) frames")
    fflush(stdout)
}
writer.endSession(atSourceTime:stamp(offset))
input.markAsFinished()
let latch = DispatchSemaphore(value:0)
writer.finishWriting {latch.signal()}
latch.wait()
guard writer.status == .completed else { throw ReviewFailure(writer.error?.localizedDescription ?? "Finalize") }
let movie = AVURLAsset(url: output)
guard let track = movie.tracks(withMediaType:.video).first, track.naturalSize == plateBox.size,
      abs(movie.duration.seconds - Double(offset)/Double(fps)) < 0.001, abs(track.nominalFrameRate - 60.0) < 0.01 else {
    throw ReviewFailure("Invalid video duration or dimensions")
}
print("Verified output \(movie.duration.seconds) seconds at \(track.nominalFrameRate) fps, \(track.naturalSize)")
