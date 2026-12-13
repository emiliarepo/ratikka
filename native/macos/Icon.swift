// Original line 12 badge. Coordinates are in a 1024 pt, y-up drawing.
import AppKit

func color(_ hex: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16) / 255, green: CGFloat(hex >> 8 & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: 1)
}

func box(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ radius: CGFloat,
         _ bottom: Int, _ top: Int? = nil) {
    let path = NSBezierPath(roundedRect: NSRect(x:x, y:y, width:w, height:h),
                            xRadius:radius, yRadius:radius)
    NSGradient(starting:color(bottom), ending:color(top ?? bottom))!.draw(in:path, angle:90)
}

func line(_ ink: Int, _ width: CGFloat, _ points: NSPoint...) {
    let path = NSBezierPath()
    path.move(to:points[0])
    for point in points.dropFirst() { path.line(to:point) }
    path.lineWidth = width
    path.lineJoinStyle = .round
    path.lineCapStyle = .round
    color(ink).setStroke()
    path.stroke()
}

func draw() {
    let pine = 0x003633, night = 0x06262e, cream = 0xfff3cf, sun = 0xffbf22
    box(100,100,824,824,188,0x003338,0x009475)
    box(108,108,808,808,181,0x00403c,0x00795e)
    for sign: CGFloat in [-1,1] {
        line(0x27a27d, 15, .init(x:512+sign*390,y:584), .init(x:512,y:867))
        line(sun, 27, .init(x:512+sign*223,y:148), .init(x:512+sign*85,y:322))
    }
    line(cream,19,.init(x:512,y:713),.init(x:412,y:786),.init(x:512,y:855),
         .init(x:612,y:786),.init(x:512,y:713))
    box(365,846,294,19,9,cream)
    box(310,229,404,120,52,night)
    box(249,262,526,473,98,pine)
    box(249,282,526,473,98,0xe59909,0xffdc57)
    box(249,363,526,392,98,0xf5ebca,0xffffef)
    box(249,343,526,109,0,cream)
    box(273,409,478,323,78,night,0x144753)
    box(295,432,434,195,30,0x174455,0x5ca8af)
    let glass = NSBezierPath(roundedRect:NSRect(x:295,y:432,width:434,height:195),xRadius:30,yRadius:30)
    NSGraphicsContext.saveGraphicsState()
    glass.addClip()
    line(0x88c3bc,46,.init(x:312,y:413),.init(x:466,y:639))
    line(0x88c3bc,15,.init(x:376,y:413),.init(x:530,y:639))
    NSGraphicsContext.restoreGraphicsState()
    box(502,425,20,211,0,night)
    let text = NSAttributedString(string:"12", attributes:[.font:NSFont.systemFont(ofSize:85,weight:.heavy),
                                                          .foregroundColor:color(sun)])
    text.draw(at:NSPoint(x:512-text.size().width/2,y:682-text.size().height/2))
    box(249,323,526,75,31,0x00614c,0x008965)
    for x: CGFloat in [325,699] {
        box(x-35,325,70,70,35,pine)
        box(x-26,334,52,52,26,0xffdb71,0xfffff2)
    }
    box(446,353,132,15,7,sun)
}

for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let n = size * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,
            samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:bitmap)
        let factor = CGFloat(n)/1024
        NSGraphicsContext.current!.cgContext.scaleBy(x:factor,y:factor)
        draw()
        NSGraphicsContext.current = nil
        let name = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try bitmap.representation(using:.png,properties:[:])!.write(to:
            URL(fileURLWithPath:CommandLine.arguments[1]).appendingPathComponent(name))
    }
}
