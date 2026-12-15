import Foundation
import AVFoundation
enum Failure: Error { case unreadable, create, mux, incomplete }
let args=CommandLine.arguments
let video=AVURLAsset(url:URL(fileURLWithPath:args[1]))
let audio=AVURLAsset(url:URL(fileURLWithPath:args[2]))
let movie=AVMutableComposition()
let output=URL(fileURLWithPath:args[3])
func insert(_ input:AVAsset, _ type:AVMediaType) throws {
    guard let src=input.tracks(withMediaType:type).first, let dest=movie.addMutableTrack(withMediaType:type,preferredTrackID:kCMPersistentTrackID_Invalid) else{throw Failure.unreadable}
    let duration=CMTimeMinimum(input.duration,video.duration)
    try dest.insertTimeRange(CMTimeRange(start:.zero,duration:duration),of:src,at:.zero)
}
try insert(video,.video)
try insert(audio,.audio)
guard let export=AVAssetExportSession(asset:movie,presetName:AVAssetExportPresetPassthrough) else {throw Failure.create}
export.outputURL=output
export.outputFileType = .mp4
export.shouldOptimizeForNetworkUse=true
let done=DispatchSemaphore(value:0)
export.exportAsynchronously {done.signal()}
done.wait()
if let e=export.error {throw e}
guard export.status == .completed else {throw Failure.mux}
let file=AVURLAsset(url:output)
guard file.tracks(withMediaType:.audio).count==1, file.tracks(withMediaType:.video).count==1, abs(file.duration.seconds-video.duration.seconds)<0.1 else{throw Failure.incomplete}
print("Mux verified, duration",file.duration.seconds, "audio",file.tracks(withMediaType:.audio).first!.timeRange.duration.seconds)
