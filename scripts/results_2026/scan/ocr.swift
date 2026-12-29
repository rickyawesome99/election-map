import Foundation
import Vision
import AppKit
// usage: ocr image.png ...  -> one line per recognised piece: file \t x \t y \t w \t h \t confidence \t text  (pixels, origin top left)
for path in CommandLine.arguments.dropFirst() {
    guard let img = NSImage(contentsOfFile: path), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { continue }
    let W = Double(cg.width), H = Double(cg.height)
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = false
    req.recognitionLanguages = ["en-US"]
    try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
    for o in req.results ?? [] {
        guard let c = o.topCandidates(1).first else { continue }
        let b = o.boundingBox
        print("\(path)\t\(Int(b.minX * W))\t\(Int((1 - b.maxY) * H))\t\(Int(b.width * W))\t\(Int(b.height * H))\t\(c.confidence)\t\(c.string)")
    }
}
