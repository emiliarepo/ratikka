import AppKit
import WebKit
import UniformTypeIdentifiers
import Darwin

final class BundleHandler: NSObject, WKURLSchemeHandler {
    static let home = URL(string: "ratikka://app/index.html")!
    private let root = Bundle.main.resourceURL!.resolvingSymlinksInPath().appendingPathComponent("web")
    private let mime = [
        "js": "text/javascript", "mjs": "text/javascript", "json": "application/json",
        "html": "text/html", "css": "text/css", "svg": "image/svg+xml",
        "mp3": "audio/mpeg", "png": "image/png", "webp": "image/webp", "woff2": "font/woff2", "ttf": "font/ttf",
        "wasm": "application/wasm", "glb": "model/gltf-binary", "gz": "application/gzip",
        "rc": "application/octet-stream"
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "app", url.port == nil,
              let path = URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedPath.removingPercentEncoding,
              !path.contains("\0"), !path.contains("\\"),
              !path.split(separator: "/").contains("..") else {
            task.didFailWithError(URLError(.noPermissionsToReadFile))
            return
        }
        let file = root.appendingPathComponent(path).resolvingSymlinksInPath()
        guard file.path.hasPrefix(root.path + "/"),
              (try? file.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true,
              let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: nil, headerFields: nil)!)
            task.didFinish()
            return
        }
        let ext = file.pathExtension.lowercased()
        let type = mime[ext] ?? UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
        let headers = [
            "Content-Type": type, "Content-Length": String(data.count),
            "Content-Security-Policy": "default-src 'self' data: blob: 'unsafe-inline' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; form-action 'none'"
        ]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class Launcher: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    let journey = CommandLine.arguments.contains("--journey")
    let smoke = CommandLine.arguments.contains("--smoke") || CommandLine.arguments.contains("--journey")
    let snapshot: String? = {
        let args = CommandLine.arguments
        guard let i = args.firstIndex(of: "--snapshot"), i + 1 < args.count else { return nil }
        return args[i + 1]
    }()
    var testing: Bool { smoke || snapshot != nil }
    var window: NSWindow!
    var view: WKWebView!

    func applicationDidFinishLaunching(_ notification: Notification) {
        if !testing { menus() }
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleHandler(), forURLScheme: "ratikka")
        config.mediaTypesRequiringUserActionForPlayback = testing ? .all : []
        if testing {
            config.websiteDataStore = .nonPersistent()
            config.preferences.inactiveSchedulingPolicy = .none
            // WebKit suspends display callbacks for an unordered window.
            let frames = WKUserScript(source: """
                if (document.hidden) {
                    window.requestAnimationFrame = fn => setTimeout(() => fn(performance.now()), 16);
                    window.cancelAnimationFrame = clearTimeout;
                }
                """, injectionTime: .atDocumentStart, forMainFrameOnly: true)
            config.userContentController.addUserScript(frames)
        }
        view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 800), configuration: config)
        view.navigationDelegate = self
        view.underPageBackgroundColor = NSColor(srgbRed: 0, green: 0.18, blue: 0.16, alpha: 1)
        windowSetup()
        let url = journey ? BundleHandler.home.appending(queryItems: [URLQueryItem(name: "qa", value: "journey")]) : BundleHandler.home
        view.load(URLRequest(url: url))
    }

    private func windowSetup() {
        window = NSWindow(contentRect: view.frame, styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "RATIKKA"
        window.contentView = view
        window.isReleasedWhenClosed = false
        window.center()
        if testing {
            DispatchQueue.main.asyncAfter(deadline: .now() + 90) { self.fail("Timeout") }
        } else {
            window.acceptsMouseMovedEvents = true
            window.contentMinSize = NSSize(width: 720, height: 450)
            window.setFrameAutosaveName("RATIKKA")
            window.collectionBehavior = .fullScreenPrimary
            window.makeKeyAndOrderFront(nil)
            window.makeFirstResponder(view)
            NSApp.activate()
        }
    }

    private func menus() {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = bar.addItem(withTitle: title, action: nil, keyEquivalent: "")
            let submenu = NSMenu(title: title)
            item.submenu = submenu
            return submenu
        }
        let main = menu("RATIKKA")
        main.addItem(withTitle: "About RATIKKA", action: #selector(NSApp.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        main.addItem(.separator())
        main.addItem(withTitle: "Hide RATIKKA", action: #selector(NSApp.hide(_:)), keyEquivalent: "h")
        main.addItem(withTitle: "Hide Others", action: #selector(NSApp.hideOtherApplications(_:)), keyEquivalent: "h").keyEquivalentModifierMask = [.command, .option]
        main.addItem(withTitle: "Show All", action: #selector(NSApp.unhideAllApplications(_:)), keyEquivalent: "")
        main.addItem(.separator())
        main.addItem(withTitle: "Quit RATIKKA", action: #selector(NSApp.terminate(_:)), keyEquivalent: "q")
        let display = menu("View")
        display.addItem(withTitle: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f").keyEquivalentModifierMask = [.control, .command]
        let windows = menu("Window")
        windows.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windows.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = windows
        NSApp.mainMenu = bar
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        // Only explicit clicks from the bundled credits can leave this app.
        if action.navigationType == .linkActivated, let link = url {
            if link.scheme == "ratikka" && link.host == "app" && link.path == "/data.html" {
                NSWorkspace.shared.open(URL(string: "https://ratikka-helsinki.emialis.chatgpt.site/data.html")!)
                return decisionHandler(.cancel)
            }
            if link.absoluteString == "https://github.com/emiliarepo/ratikka" {
                if !testing { NSWorkspace.shared.open(link) }
                return decisionHandler(.cancel)
            }
            if link.scheme == "https", let host = link.host,
               ["creativecommons.org", "www.openstreetmap.org", "opendatacommons.org"].contains(host) {
                NSWorkspace.shared.open(link)
                return decisionHandler(.cancel)
            }
        }
        decisionHandler(url?.scheme == "ratikka" && url?.host == "app" ? .allow : .cancel)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func fail(_ message: String) -> Never {
        fputs(message + "\n", stderr)
        exit(1)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if smoke {
            if journey { runJourney() }
            poll()
        }
        else if testing { DispatchQueue.main.asyncAfter(deadline: .now() + 5) { self.capture() } }
    }

    private func runJourney() {
        // Run against the shipping modules in a non-persistent, hidden WebKit view.
        view.evaluateJavaScript("""
        (async () => {
          const until = async ok => {
            const start = Date.now()
            while (!ok()) {
              if (Date.now() - start > 24000) throw Error('Journey state timed out')
              await new Promise(resolve => setTimeout(resolve, 50))
            }
          }
          const check = (v, label) => { if (!v) throw Error(label) }
          await until(() => window.ratikka && window.__ratikkaSmoke?.startsWith('PASS'))
          const app=window.ratikka, stage=app.stage, g=app.game
          app.setting('muted', true)
          const tap = s => document.querySelector(s).click()
          tap('[data-do="about"]')
          const project=document.querySelector('#page a[href="https://github.com/emiliarepo/ratikka"]')
          check(!!project && project.target==='_blank', 'Credits link')
          app.back()
          tap('[data-do="ride"]')
          tap('[data-do="launch"]')
          await until(() => app.playing && !app.loading)
          check(g.mode === 'ride', 'Board scheduled trip')
          app.action('seats')
          check(document.querySelectorAll('[data-seat]').length === 68, 'Passenger seats')
          const seat=[...document.querySelectorAll('[data-seat]:enabled')].find(
            button=>Number(button.dataset.seat)!==g.seat)
          check(!!seat, 'Available passenger seat')
          const chosen=Number(seat.dataset.seat)
          seat.click()
          check(g.seat===chosen && g.view==='saloon', 'Choose seat')
          app.action('take')
          check(g.mode === 'drive', 'Take the cab')
          if(!g.train.open) g.train.toggleDoors()
          await until(() => g.train.doors > .98)
          app.action('transfer')
          check(g.walking, 'Alight')
          app.action('board')
          check(g.mode==='drive', 'Return to the cab')
          app.action('doors')
          await until(() => g.train.doors===0 && !g.train.interlock)
          const from=g.train.s
          app.input.keys.KeyW=true
          await until(() => g.train.s>from+2)
          app.input.keys.KeyW=false
          const gl=stage.gl
          stage.frame(0,{})
          check(!gl.isContextLost() && !gl.getError(), 'WebGL')
          check(!stage.city.failed.size, 'Missing tile')
          window.__journeyResult='PASS ride, seat, take over, alight, board, drive · '+stage.city.active.size+' tiles'
        })().catch(e=>{window.__journeyResult='FAIL '+e.message})
        undefined
        """) { _, error in
            if let error { self.fail(error.localizedDescription) }
        }
    }

    func poll() {
        let status = journey ? "window.__journeyResult || (window.__ratikkaSmoke?.startsWith('FAIL') ? window.__ratikkaSmoke : '')" : "window.__ratikkaSmoke || ''"
        view.evaluateJavaScript(status) { value, error in
            if let error { self.fail(error.localizedDescription) }
            if let result = value as? String, !result.isEmpty {
                guard result.hasPrefix("PASS ") else { self.fail(result) }
                print(result)
                self.capture()
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.poll() }
            }
        }
    }

    func capture() {
        guard let snapshot else { exit(0) }
        view.takeSnapshot(with: nil) { image, error in
            guard let tiff = image?.tiffRepresentation,
                  let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:])
            else { self.fail(error?.localizedDescription ?? "Snapshot failed") }
            do { try png.write(to: URL(fileURLWithPath: snapshot), options: .atomic) }
            catch { self.fail(error.localizedDescription) }
            exit(0)
        }
    }
}

let app = NSApplication.shared
let launcher = Launcher()
app.setActivationPolicy(launcher.testing ? .prohibited : .regular)
app.delegate = launcher
app.run()
