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
    fill(path(82,670,[425,800,674,866,870,971],[770,971],[570,860,291,760,82,670]),gold)
    fill(path(123,638,[613,755,818,778,961,784],[961,806],[741,789,543,744,123,638]),0xffd473)
}
// Project the roof, glazing, lamps and apron towards the same vanishing point.
// The far (right) corner is smaller. Uprights stay vertical throughout.
func cab(_ n: Int) {
    let body = path(388,354,[391,272,406,240,489,242],
        [626,244,722,260,790,277],[838,289,847,315,851,369],
        [860,496,865,611,861,709],[859,749,847,759,808,770],
        [716,796,541,813,421,783],[388,775,379,757,378,709],
        [376,603,380,480,388,354])
    wash(body,[0xb7ccc9,0xf6f3eb,0xfffff8,0xfff5e1,0xefd4a7],across:true)
    clipped(body) {
        wash(path(370,731,[524,781,721,764,868,718],[868,823],[370,823]),[0x007055,0x003633])
        fill(path(370,761,[524,810,721,793,868,741],[868,829],[370,829]),night)
        fill(path(370,614,[520,645,723,645,868,611],[868,673],
                  [722,714,520,722,370,689]),night)
    }
    stroke(body,5,night)
    let glass = path(421,358,[424,286,433,274,495,276],
        [609,279,721,293,782,307],[815,315,821,329,824,379],
        [830,453,833,522,833,563],[833,579,829,583,813,586],
        [703,606,554,608,438,588],[416,584,412,580,412,562],
        [412,491,417,416,421,358])
    wash(glass,[0x071b27,0x143642,0x215662,0x0b2630])
    clipped(glass) {
        wash(path(399,397,[576,372,729,391,853,412],[853,550],[619,606,399,555]),
             [0x20556a,0x65a3a6,0xffcf89])
        fill(path(376,585,[533,253],[653,253],[493,585]),0xd7fff7,0.13)
        fill(path(523,585,[683,253],[708,253],[548,585]),pearl,0.11)
        if n >= 128 {
            fill(path(404,521,[465,521],[465,504],[491,490],[515,501],[515,513],
                      [533,513],[533,501],[539,501],[548,451],[557,501],[563,501],[563,515],
                      [583,517],[591,527],[642,540],[711,523],[749,532],[779,509],[850,493],
                      [850,611],[404,611]),0x103841,0.78)
            fill(path(403,535,[550,512,730,550,849,563],[849,615],[403,615]),night,0.8)
        }
    }
    fill(path(404,642,[404,634,416,635],[503,646],[519,648,548,678],
              [558,691,536,690],[414,679],[404,678,404,670]),0x2d4d56)
    fill(path(840,638,[840,630,830,631],[761,641],[747,643,723,668],
              [715,679,732,678],[831,666],[840,665,840,657]),0x2d4d56)
    if n >= 128 {
        fill(disc(485,665,11),0xfff6d8)
        fill(disc(516,669,6),gold)
        fill(disc(775,657,9),0xfff6d8)
        fill(disc(750,661,5),gold)
    }
    for (x,y,r): (CGFloat,CGFloat,CGFloat) in [(439,659,21),(812,651,18)] {
        let radius: CGFloat = n <= 32 ? 30 : r
        glow(x,y,55,0xffb332,0.42)
        fill(disc(x,y,radius),gold)
        fill(disc(x,y,radius-4),0xfffee1)
    }
}

func draw(_ n: Int) {
    coast(n)
    // Roof collector and contact wire.
    if n > 32 { stroke(path(89,275,[949,97]),4,night) }
    stroke(path(399,211,[611,167]),n <= 32 ? 28 : 14,night)
    stroke(path(507,189,[425,268],[536,336]),n <= 32 ? 32 : 18,night)
    let side = path(54,556,[422,253],[462,239,538,259],[536,789],[55,646])
    wash(side,[0x007055,0x00916e,0x005345],across:true)
    clipped(side) {
        fill(path(50,534,[485,180],[486,335],[60,574]),gold)
        fill(path(59,566,[459,293],[480,651],[54,622]),night)
        let panes: [(CGFloat,CGFloat)] = n <= 32 ? [(92,180),(213,321)] :
            [(106,131),(139,164),(174,209),(222,265),(280,334)]
        for (start,stop) in panes {
            func top(_ x:CGFloat) -> CGFloat { 599 - 0.60*x }
            func bottom(_ x:CGFloat) -> CGFloat { 610 + 0.032*x }
            wash(path(start,top(start),[stop,top(stop)],[stop+7,bottom(stop)],[start+7,bottom(start)]),
                 [0x125065,0x43838a,0xe9ae69])
        }
        for x:CGFloat in n <= 32 ? [] : [165,266,335] {
            fill(path(x,615-0.68*x,[x+x*0.04,615-0.71*x],[x+10+x*0.04,656+x*0.29],[x+10,656+x*0.29]),night)
        }
        fill(path(327,386,[434,315],[516,786],[338,786]),night)
        wash(path(351,395,[410,359],[405,627],[351,624]),[0x1d5260,0x66aca8,0xffcc79])
        fill(path(351,640,[477,654],[513,793],[351,790]),0xc7d5c9)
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
