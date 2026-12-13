// Helsinki. All artwork is drawn in a 1024-unit square, origin at top left.
import AppKit

var ctx: CGContext { NSGraphicsContext.current!.cgContext }
let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
func ink(_ hex: Int, _ alpha: CGFloat = 1) -> CGColor {
    CGColor(colorSpace: rgb, components: [CGFloat(hex >> 16)/255,
        CGFloat(hex >> 8 & 255)/255, CGFloat(hex & 255)/255, alpha])!
}

// Each segment lists any control points followed by the endpoint.
func path(_ x: CGFloat, _ y: CGFloat, _ segments: [CGFloat]...) -> CGPath {
    let p = CGMutablePath()
    p.move(to: CGPoint(x:x, y:y))
    for s in segments {
        let end = CGPoint(x:s[s.count-2], y:s[s.count-1])
        switch s.count {
        case 2: p.addLine(to:end)
        case 4: p.addQuadCurve(to:end, control:CGPoint(x:s[0], y:s[1]))
        case 6: p.addCurve(to:end, control1:CGPoint(x:s[0], y:s[1]), control2:CGPoint(x:s[2], y:s[3]))
        default: preconditionFailure("Invalid path segment")
        }
    }
    return p
}

func clipped(_ p: CGPath, _ draw: () -> Void) {
    ctx.saveGState()
    ctx.addPath(p)
    ctx.clip()
    draw()
    ctx.restoreGState()
}

func fill(_ p: CGPath, _ hex: Int, _ alpha: CGFloat = 1) {
    ctx.addPath(p)
    ctx.setFillColor(ink(hex, alpha))
    ctx.fillPath()
}

func stroke(_ p: CGPath, _ width: CGFloat, _ hex: Int, _ alpha: CGFloat = 1) {
    ctx.addPath(p)
    ctx.setStrokeColor(ink(hex, alpha))
    ctx.setLineWidth(width)
    ctx.setLineJoin(.round)
    ctx.setLineCap(.round)
    ctx.strokePath()
}

func wash(_ p: CGPath, _ stops: [Int], across: Bool = false) {
    let b = p.boundingBoxOfPath
    let gradient = CGGradient(colorsSpace:rgb, colors:stops.map { ink($0) } as CFArray, locations:nil)!
    clipped(p) {
        ctx.drawLinearGradient(gradient, start:b.origin,
            end:CGPoint(x:across ? b.maxX : b.minX, y:across ? b.minY : b.maxY), options:[])
    }
}

func disc(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat) -> CGPath {
    CGPath(ellipseIn:CGRect(x:x-r, y:y-r, width:2*r, height:2*r), transform:nil)
}

let night = 0x091f2a, pearl = 0xf6f3eb, gold = 0xffcd4c
let tile = path(357,100,[667,100],[752,100,815,113,863,162],[911,211,924,270,924,357],
    [924,667],[924,754,911,813,863,862],[815,911,752,924,667,924],
    [357,924],[272,924,209,911,161,862],[113,813,100,754,100,667],
    [100,357],[100,270,113,211,161,162],[209,113,272,100,357,100])

func glow(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ hex: Int, _ alpha: CGFloat) {
    let gradient = CGGradient(colorsSpace:rgb, colors:[ink(hex,alpha), ink(hex,0)] as CFArray, locations:nil)!
    let center = CGPoint(x:x,y:y)
    ctx.drawRadialGradient(gradient, startCenter:center, startRadius:0, endCenter:center, endRadius:r, options:[])
}

func coast(_ n: Int) {
    wash(tile,[0x10556b,0x74bebf,0xffd284,0xf09d64,0x143741])
    glow(261,368,326,0xffc15b,0.78)
    wash(disc(256,364,151),[0xfffbc3,0xffd24f,0xff9a38])
    fill(path(0,504,[210,489],[607,428],[1024,431],[1024,980],[0,980]),0x156469)
    wash(path(0,586,[1024,479],[1024,965],[0,965]),[0x16676b,0x083b43,0x071f2b])
    if n > 32 {
        fill(path(726,237,[935,211],[935,225]),pearl,0.58)
        fill(path(793,244,[972,229],[972,238]),pearl,0.44)
        fill(path(830,468,[919,462],[975,467]),0xffd785,0.72)
        fill(path(854,482,[931,477],[963,481]),0xffd785,0.46)
        for i in 0...7 {
            let t = CGFloat(i)
            stroke(path(284-t*4,186+t*17,[108-t*40,551]),2.5,pearl,0.85)
            stroke(path(284+t*4,186+t*17,[429+t*50,481]),2.5,pearl,0.85)
        }
        let tower = path(286,170,[247,336],[283,485],[323,336],[286,170])
        stroke(tower,16,0xbd8660)
        stroke(path(283,170,[242,336],[282,484],[319,336],[283,170]),13,0xfff7da)
    }
    fill(path(66,681,[384,839,689,881,965,878],[965,681],[55,618]),0x051b24)
    fill(path(82,670,[425,773,674,848,870,971],[781,971],[570,842,291,748,82,670]),gold)
    fill(path(123,638,[613,755,818,778,961,784],[961,806],[741,789,543,744,123,638]),0xffd473)
}
// The complete face shares one tilted frame. A unit on either side of the
// centreline projects to the same height before the camera roll is applied.
func cab(_ n: Int) {
    ctx.saveGState()
    defer { ctx.restoreGState() }
    ctx.concatenate(CGAffineTransform(a:1,b:-0.085,c:0.16,d:1,tx:582,ty:252))
    let body = path(0,0, [177,0,193,12,201,97], [216,249,221,391,218,460],
        [216,519,197,537,0,537], [-197,537,-216,519,-218,460],
        [-221,391,-216,249,-201,97], [-193,12,-177,0,0,0])
    wash(body,[0xb9ccc9,0xf6f3eb,0xfffff8,0xfff5e1,0xf1d6ac],across:true)
    clipped(body) {
        wash(path(-230,465,[0,527,230,465],[230,557],[-230,557]),[0x007055,0x003633])
        fill(path(-230,493,[0,552,230,493],[230,550],[-230,550]),night)
        fill(path(-230,361,[0,422,230,361],[230,429],[0,490,-230,429]),night)
    }
    stroke(body,5,night)
    let glass = path(0,32,[150,32,165,40,172,111],[185,267,186,310],
        [187,332,184,335,159,341],[66,357,-66,357,-159,341],[-184,335,-187,332,-186,310],[-185,267,-172,111],[-165,40,-150,32,0,32])
    wash(glass,[0x071b27,0x143642,0x215662,0x0b2630])
    clipped(glass) {
        wash(path(-200,151,[0,112,200,151],[200,312],[0,362,-200,312]),
             [0x20556a,0x65a3a6,0xffcf89])
        fill(path(-243,334,[-52,15],[53,15],[-143,334]),0xd7fff7,0.13)
        fill(path(-113,334,[84,15],[105,15],[-92,334]),pearl,0.11)
        if n >= 128 {
            fill(path(-202,261,[-143,264],[-142,249],[-120,237],[-99,245],[-99,255],[-83,254],
                      [-83,244],[-78,244],[-70,201],[-61,243],[-56,243],[-56,257],
                      [-39,258],[-33,268],[16,282],[80,265],[116,274],[143,250],[208,235],
                      [208,343],[-202,343]),0x103841,0.78)
            fill(path(-200,277,[-66,257,90,292,200,313],[200,361],[-200,361]),night,0.8)
        }
    }
    for sign: CGFloat in [-1,1] {
        ctx.saveGState()
        ctx.scaleBy(x:sign,y:1)
        ctx.translateBy(x:0,y:-6)
        let housing = path(75,434,[100,407,112,406],[187,395],[198,395,198,405],
                           [198,426],[198,432,190,433],[108,446],[66,452,75,434])
        fill(housing,0x2d4d56)
        if n >= 128 {
            fill(disc(127,423,10),0xfff6d8)
            fill(disc(100,427,6),gold)
        }
        let radius: CGFloat = n <= 32 ? 29 : 19
        glow(167,417,55,0xffb332,0.42)
        fill(disc(167,417,radius),gold)
        fill(disc(167,417,radius-4),0xfffee1)
        ctx.restoreGState()
    }
}
func draw(_ n: Int) {
    coast(n)
    // Roof collector and contact wire.
    if n > 32 { stroke(path(89,354,[949,97]),4,night) }
    stroke(path(402,261,[610,200]),n <= 32 ? 28 : 14,night)
    stroke(path(496,236,[373,347],[536,336]),n <= 32 ? 32 : 18,night)
    let side = path(54,556,[430,289],[474,264,537,275],[536,785],[55,646])
    wash(side,[0x007055,0x00916e,0x005345],across:true)
    clipped(side) {
        fill(path(50,534,[485,251],[486,335],[60,574]),gold)
        fill(path(59,566,[459,331],[480,651],[54,622]),night)
        let panes: [(CGFloat,CGFloat)] = n <= 32 ? [(92,180),(213,321)] :
            [(106,131),(139,164),(174,209),(222,265),(280,334)]
        for (start,stop) in panes {
            func top(_ x:CGFloat) -> CGFloat { 599 - 0.53*x }
            func bottom(_ x:CGFloat) -> CGFloat { 610 + 0.032*x }
            wash(path(start,top(start),[stop,top(stop)],[stop+7,bottom(stop)],[start+7,bottom(start)]),
                 [0x125065,0x43838a,0xe9ae69])
        }
        for x:CGFloat in n <= 32 ? [] : [165,266,335] {
            fill(path(x,549-0.58*x,[x+x*0.04,549-0.60*x],[x+10+x*0.04,656+x*0.29],[x+10,656+x*0.29]),night)
        }
        fill(path(338,411,[434,340],[516,786],[350,786]),night)
        wash(path(364,423,[412,392],[448,637],[378,626]),[0x1d5260,0x66aca8,0xffcc79])
        fill(path(360,640,[477,654],[513,793],[364,790]),0xc7d5c9)
    }
    cab(n)
}

for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let n = size * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,
            samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:bitmap)
        ctx.translateBy(x:0,y:CGFloat(n))
        ctx.scaleBy(x:CGFloat(n)/1024,y:-CGFloat(n)/1024)
        clipped(tile) { draw(n) }
        clipped(tile) { stroke(tile, 10, 0xffffff, 0.26) }
        NSGraphicsContext.current = nil
        let name = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try bitmap.representation(using:.png,properties:[:])!.write(to:
            URL(fileURLWithPath:CommandLine.arguments[1]).appendingPathComponent(name))
    }
}
