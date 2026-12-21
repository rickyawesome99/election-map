// Text recognition for scanned PDFs with macOS's own Vision framework (nothing to install).
// Each page is drawn at 300 dpi, read upright or turned (whichever gives the most confident text, words running left to right), and written as
// one JSON line: {"page", "turn", "w", "h", "words": [[text, x, y, width, height, confidence, line], ...], "side": the same with the page a further quarter turn}, y from the top.
//   swiftc -sdk /Library/Developer/CommandLineTools/SDKs/MacOSX15.sdk -O scripts/precincts/ocr_pdf.swift -o /tmp/ocr_pdf && /tmp/ocr_pdf in.pdf out.jsonl
import CoreGraphics
import Foundation
import Vision

let args = CommandLine.arguments
guard args.count >= 3 else { fatalError("usage: ocr_pdf in.pdf out.jsonl") }

func draw(_ page: CGPDFPage, turn: Int, dpi: CGFloat = 300) -> CGImage {
    let box = page.getBoxRect(.mediaBox), s: CGFloat = dpi / 72.0
    let rot = ((Int(page.rotationAngle) + turn) % 360 + 360) % 360
    let flat = rot % 180 == 0
    let w = Int((flat ? box.width : box.height) * s), h = Int((flat ? box.height : box.width) * s)
    let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
    c.setFillColor(gray: 1, alpha: 1); c.fill(CGRect(x: 0, y: 0, width: w, height: h)); c.interpolationQuality = .high
    c.translateBy(x: CGFloat(w) / 2, y: CGFloat(h) / 2); c.rotate(by: -CGFloat(rot) * .pi / 180); c.scaleBy(x: s, y: s)
    c.translateBy(x: -box.midX, y: -box.midY); c.drawPDFPage(page)
    return c.makeImage()!
}

func read(_ img: CGImage, scale: CGFloat = 1) -> [[Any]] {
    let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate
    r.usesLanguageCorrection = false; r.recognitionLanguages = ["en-US"]; r.minimumTextHeight = 0.004
    try? VNImageRequestHandler(cgImage: img, options: [:]).perform([r])
    var out: [[Any]] = []
    let W = CGFloat(img.width) * scale, H = CGFloat(img.height) * scale
    for (line, o) in (r.results ?? []).enumerated() {
        guard let t = o.topCandidates(1).first else { continue }
        var i = t.string.startIndex
        while i < t.string.endIndex {
            if t.string[i] == " " { i = t.string.index(after: i); continue }
            var j = i; while j < t.string.endIndex && t.string[j] != " " { j = t.string.index(after: j) }
            let b = (try? t.boundingBox(for: i..<j))??.boundingBox ?? o.boundingBox
            out.append([String(t.string[i..<j]), Int(b.minX * W), Int((1 - b.maxY) * H), Int(b.width * W), Int(b.height * H), Double(Int(t.confidence * 100)) / 100, line])
            i = j
        }
    }
    return out
}

// Single cells, cut out and enlarged: ocr_pdf cells jobs.json out.json, jobs = [{"pdf", "page", "turn", "cells": [[id, x, y, w, h], ...]}]
// in 300 dpi pixels of the turned page; out = {id: [readings]}, each cell read at three sizes.
if args[1] == "cells" {
    let jobs = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: args[2]))) as! [[String: Any]]
    var out: [String: [String]] = [:]
    let lock = NSLock()
    DispatchQueue.concurrentPerform(iterations: jobs.count) { k in
        let j = jobs[k]
        autoreleasepool {
            guard let d = CGPDFDocument(URL(fileURLWithPath: j["pdf"] as! String) as CFURL), let p = d.page(at: j["page"] as! Int) else { return }
            let im = draw(p, turn: j["turn"] as! Int, dpi: 600)
            for c in j["cells"] as! [[Any]] {
                let r = CGRect(x: 2 * (c[1] as! Int), y: 2 * (c[2] as! Int), width: 2 * (c[3] as! Int), height: 2 * (c[4] as! Int))
                guard let cut = im.cropping(to: r) else { continue }
                var got: [String] = []
                for z in [0.6, 1.0, 1.6] as [CGFloat] {
                    let w = Int(r.width * z) + 200, h = Int(r.height * z) + 120
                    let g = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
                    g.setFillColor(gray: 1, alpha: 1); g.fill(CGRect(x: 0, y: 0, width: w, height: h)); g.interpolationQuality = .high
                    g.draw(cut, in: CGRect(x: 100, y: 60, width: r.width * z, height: r.height * z))
                    let q = VNRecognizeTextRequest(); q.recognitionLevel = .accurate; q.usesLanguageCorrection = false
                    try? VNImageRequestHandler(cgImage: g.makeImage()!, options: [:]).perform([q])
                    let t = (q.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: " ")
                    if !t.isEmpty { got.append(t) }
                }
                lock.lock(); out[c[0] as! String] = got; lock.unlock()
            }
        }
    }
    try! JSONSerialization.data(withJSONObject: out).write(to: URL(fileURLWithPath: args[3]))
    exit(0)
}

guard let doc = CGPDFDocument(URL(fileURLWithPath: args[1]) as CFURL) else { fatalError("cannot open \(args[1])") }

// A further read at another resolution, with the page turns the first read settled on: ocr_pdf in.pdf out.jsonl DPI first.jsonl
if args.count >= 5, let dpi = Double(args[3]) {
    let turns = try! String(contentsOfFile: args[4], encoding: .utf8).split(separator: "\n").map { (try! JSONSerialization.jsonObject(with: $0.data(using: .utf8)!) as! [String: Any])["turn"] as! Int }
    FileManager.default.createFile(atPath: args[2], contents: nil)
    let fh = FileHandle(forWritingAtPath: args[2])!
    for n in 1...doc.numberOfPages {
        guard let p = doc.page(at: n) else { continue }
        autoreleasepool {
            let w = read(draw(p, turn: turns[n - 1], dpi: CGFloat(dpi)), scale: 300 / CGFloat(dpi))
            fh.write(try! JSONSerialization.data(withJSONObject: ["page": n, "words": w] as [String: Any])); fh.write("\n".data(using: .utf8)!)
        }
    }
    exit(0)
}
FileManager.default.createFile(atPath: args[2], contents: nil)
let fh = FileHandle(forWritingAtPath: args[2])!
for n in 1...doc.numberOfPages {
    guard let p = doc.page(at: n) else { continue }
    autoreleasepool {
        var best: (Double, Int, [[Any]], CGImage)? = nil
        for t in [0, 90] {
            let im = draw(p, turn: t), w = read(im)
            let score = w.reduce(0.0) { $0 + (($1[3] as! Int) >= ($1[4] as! Int) ? 1 : 0) * Double(($1[0] as! String).count) * ($1[5] as! Double) }
            if best == nil || score > best!.0 { best = (score, t, w, im) }
        }
        // Vision also reads upside-down lines; their words then run right to left. Turn the page and read it again.
        var fwd = 0, back = 0
        for (u, v) in zip(best!.2, best!.2.dropFirst()) where (u[6] as! Int) == (v[6] as! Int) {
            if (v[1] as! Int) > (u[1] as! Int) { fwd += 1 } else { back += 1 }
        }
        if back > fwd {
            let im = draw(p, turn: best!.1 + 180)
            best = (best!.0, best!.1 + 180, read(im), im)
        }
        let b = best!
        let side = read(draw(p, turn: b.1 + 90))  // labels printed sideways (Mississippi's precinct names)
        let d = try! JSONSerialization.data(withJSONObject: ["page": n, "turn": b.1, "w": b.3.width, "h": b.3.height, "words": b.2, "side": side] as [String: Any])
        fh.write(d); fh.write("\n".data(using: .utf8)!)
    }
}
