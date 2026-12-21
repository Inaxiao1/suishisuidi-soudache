// Encode a promo timeline: captured clips, still cards, caption overlays and
// fades, straight to H.264. Frames are picked by measured capture time, never
// interpolated.
import Foundation
import AVFoundation
import CoreVideo
import CoreGraphics
import ImageIO

struct Failure: Error, CustomStringConvertible {
    let description: String
    init(_ s: String) { description = s }
}
struct Timeline: Decodable {
    let fps: Int
    let width: Int
    let height: Int
    let segments: [Segment]
}
struct Segment: Decodable {
    let clip: String?
    let card: String?
    let start: Double?
    let end: Double?
    let speed: Double?
    let duration: Double?
    let fadeIn: Double?
    let fadeOut: Double?
    let overlay: String?
    let overlayIn: Double?
    let overlayOut: Double?
    let overlayFade: Double?
    let zoomFrom: Double?
    let zoomTo: Double?
}
struct Source {
    let folder: URL
    let samples: [(name: String, time: Double)]
    var pos = 0
    init(_ folder: URL) throws {
        self.folder = folder
        let text = try String(contentsOf: folder.appendingPathComponent("frames.csv"), encoding: .utf8)
        samples = try text.split(separator: "\n").compactMap { line in
            let fields = line.split(separator: ",")
            guard fields.count == 2, let stamp = Double(fields[1]) else { return nil }
            return (String(fields[0]), stamp)
        }
        guard !samples.isEmpty else { throw Failure("No frames in " + folder.path) }
    }
    mutating func at(_ seconds: Double) throws -> CGImage {
        while pos + 1 < samples.count && abs(samples[pos + 1].time - seconds) <= abs(samples[pos].time - seconds) {
            pos += 1
        }
        return try Source.image(folder.appendingPathComponent(samples[pos].name))
    }
    static func image(_ url: URL) throws -> CGImage {
        guard let data = CGImageSourceCreateWithURL(url as CFURL, nil),
              let output = CGImageSourceCreateImageAtIndex(data, 0, nil) else {
            throw Failure("Unreadable image " + url.path)
        }
        return output
    }
}

let args = CommandLine.arguments
guard args.count == 3 else { throw Failure("Pass the timeline JSON and the destination MP4.") }
let root = URL(fileURLWithPath: args[1], isDirectory: true).deletingLastPathComponent()
let output = URL(fileURLWithPath: args[2])
let timeline = try JSONDecoder().decode(Timeline.self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
let width = timeline.width, height = timeline.height, fps = timeline.fps
let full = CGRect(x: 0, y: 0, width: width, height: height)

let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoWidthKey: width,
    AVVideoHeightKey: height,
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoColorPropertiesKey: [
        AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
        AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
        AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
    ],
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: 20_000_000,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: 60,
        AVVideoExpectedSourceFrameRateKey: fps,
    ],
])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: width,
    kCVPixelBufferHeightKey as String: height,
    kCVPixelBufferCGImageCompatibilityKey as String: true,
    kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
])
guard writer.canAdd(input) else { throw Failure("Codec unavailable") }
writer.add(input)
guard writer.startWriting() else { throw Failure(writer.error?.localizedDescription ?? "Open writer") }
writer.startSession(atSourceTime: .zero)
guard let pool = adaptor.pixelBufferPool else { throw Failure("Pixel buffer pool") }
let color = CGColorSpace(name: CGColorSpace.sRGB)!
let bitmap = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue

func ramp(_ value: Double, _ edge: Double) -> Double {
    guard edge > 0 else { return value >= 0 ? 1 : 0 }
    return max(0, min(1, value / edge))
}
func zoomRect(_ scale: Double) -> CGRect {
    guard scale != 1 else { return full }
    let w = Double(width) * scale, h = Double(height) * scale
    return CGRect(x: (Double(width) - w) / 2, y: (Double(height) - h) / 2, width: w, height: h)
}

var offset = 0
var cache: [String: CGImage] = [:]
func overlayImage(_ name: String) throws -> CGImage {
    if let hit = cache[name] { return hit }
    let image = try Source.image(root.appendingPathComponent(name))
    cache[name] = image
    return image
}

for segment in timeline.segments {
    let speed = segment.speed ?? 1
    let seconds: Double
    var source: Source?
    var card: CGImage?
    if let clip = segment.clip {
        source = try Source(root.appendingPathComponent(clip))
        let start = segment.start ?? 0
        let end = segment.end ?? source!.samples.last!.time
        seconds = (end - start) / speed
    } else if let name = segment.card {
        card = try overlayImage(name)
        seconds = segment.duration ?? 3
    } else {
        throw Failure("Segment needs a clip or a card")
    }
    let frames = Int((seconds * Double(fps)).rounded())
    let fadeIn = segment.fadeIn ?? 0, fadeOut = segment.fadeOut ?? 0
    let overlayName = segment.overlay
    let overlayIn = segment.overlayIn ?? 0
    let overlayOut = segment.overlayOut ?? seconds
    let overlayFade = segment.overlayFade ?? 0.25
    let zoomFrom = segment.zoomFrom ?? 1, zoomTo = segment.zoomTo ?? 1
    for frame in 0..<frames {
        let t = Double(frame) / Double(fps)
        while !input.isReadyForMoreMediaData {
            guard writer.status == .writing else { throw Failure(writer.error?.localizedDescription ?? "Video stalled") }
            Thread.sleep(forTimeInterval: 0.0015)
        }
        try autoreleasepool {
            var raw: CVPixelBuffer?
            guard CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &raw) == kCVReturnSuccess, let buffer = raw else {
                throw Failure("Unable to create video buffer")
            }
            CVPixelBufferLockBaseAddress(buffer, [])
            do {
                defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
                guard let g = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height,
                                        bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
                                        space: color, bitmapInfo: bitmap) else {
                    throw Failure("Drawing context")
                }
                g.setBlendMode(.copy)
                g.setFillColor(red: 0, green: 0, blue: 0, alpha: 1)
                g.fill(full)
                g.interpolationQuality = .high
                g.setBlendMode(.normal)
                let progress = frames > 1 ? Double(frame) / Double(frames - 1) : 0
                let scale = zoomFrom + (zoomTo - zoomFrom) * progress
                if var source = source {
                    g.draw(try source.at((segment.start ?? 0) + t * speed), in: zoomRect(scale))
                } else if let card = card {
                    g.draw(card, in: zoomRect(scale))
                }
                if let overlayName = overlayName, t >= overlayIn - 0.001, t <= overlayOut + 0.001 {
                    let alpha = min(ramp(t - overlayIn, overlayFade), ramp(overlayOut - t, overlayFade))
                    if alpha > 0 {
                        g.setAlpha(alpha)
                        g.draw(try overlayImage(overlayName), in: full)
                        g.setAlpha(1)
                    }
                }
                let dark = 1 - min(ramp(t, fadeIn), ramp(seconds - t - 1.0 / Double(fps), fadeOut))
                if dark > 0 {
                    g.setFillColor(red: 0, green: 0, blue: 0, alpha: dark)
                    g.fill(full)
                }
            }
            let stamp = CMTime(value: CMTimeValue(offset + frame), timescale: CMTimeScale(fps))
            guard adaptor.append(buffer, withPresentationTime: stamp) else {
                throw Failure(writer.error?.localizedDescription ?? "Write frame")
            }
        }
    }
    offset += frames
    print("Encoded " + (segment.clip ?? segment.card ?? "?") + " — \(frames) frames")
    fflush(stdout)
}
writer.endSession(atSourceTime: CMTime(value: CMTimeValue(offset), timescale: CMTimeScale(fps)))
input.markAsFinished()
let latch = DispatchSemaphore(value: 0)
writer.finishWriting { latch.signal() }
latch.wait()
guard writer.status == .completed else { throw Failure(writer.error?.localizedDescription ?? "Finalize") }
let movie = AVURLAsset(url: output)
guard let track = movie.tracks(withMediaType: .video).first,
      abs(movie.duration.seconds - Double(offset) / Double(fps)) < 0.02 else {
    throw Failure("Unexpected output duration")
}
print("Verified output \(movie.duration.seconds) seconds at \(track.nominalFrameRate) fps, \(track.naturalSize)")
