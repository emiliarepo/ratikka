// Used subset of the pinned host API. Electron is supplied by the release
// archive and is not an npm dependency of the browser game or its compiler.
declare module 'electron' {
  interface Cancellable {preventDefault(): void}
  interface Navigation extends Cancellable {url: string}
  interface Input {
    type: string
    code: string
    control: boolean
    meta: boolean
    isAutoRepeat: boolean
  }
  interface SentInput {
    type: 'keyDown'|'keyUp'
    keyCode: string
    modifiers: ('control'|'meta')[]
  }
  interface WebContents {
    on(event:'will-frame-navigate', listener:(event:Navigation)=>void): this
    on(event:'will-redirect', listener:(event:Cancellable)=>void): this
    on(event:'before-input-event', listener:(event:Cancellable,input:Input)=>void): this
    on(event:'console-message', listener:(event:{level:string;message:string})=>void): this
    setWindowOpenHandler(handle:(details:{url:string})=>{action:'deny'}): void
    getURL(): string
    readonly mainFrame:{executeJavaScript(code:string,userGesture?:boolean):Promise<unknown>}
    executeJavaScript(code:string,userGesture?:boolean): Promise<unknown>
    setFrameRate(rate:number): void
    capturePage(): Promise<{toPNG():Buffer}>
    sendInputEvent(event:SentInput): void
  }
  export class BrowserWindow {
    constructor(options:{
      parent?:BrowserWindow;width:number;height:number;show:boolean;backgroundColor:string;icon:string
      webPreferences:{
        sandbox:boolean;contextIsolation:boolean;nodeIntegration:boolean;nodeIntegrationInWorker:boolean
        webSecurity:boolean;devTools:boolean;offscreen:boolean;backgroundThrottling:boolean
      }
    })
    static getAllWindows(): BrowserWindow[]
    readonly webContents:WebContents
    loadURL(url:string): Promise<void>
    close(): void
    isDestroyed(): boolean
    isFullScreen(): boolean
    setFullScreen(full:boolean): void
    destroy(): void
  }
  export const app: {
    enableSandbox():void
    whenReady():Promise<void>
    getVersion():string
    on(event:'window-all-closed', listener:()=>void):unknown
    on(event:'web-contents-created', listener:(_event:unknown,wc:WebContents)=>void):unknown
    quit():void
    exit(code?:number):void
    on(event:'child-process-gone', listener:(_event:unknown,gone:{type:string;reason:string})=>void):unknown
    commandLine:{appendSwitch(name:string,value?:string):void;removeSwitch(name:string):void}
    setActivationPolicy(policy:'prohibited'):void
    getGPUFeatureStatus():{webgl:string}
  }
  export const shell: {openExternal(url:string):Promise<void>}
  export const Menu: {setApplicationMenu(menu:null):void}
  export const protocol: {
    registerSchemesAsPrivileged(schemes:{scheme:string;privileges:{
      standard:boolean;secure:boolean;supportFetchAPI:boolean;corsEnabled:boolean
    }}[]):void
  }
  export const session: {defaultSession:{
    protocol:{handle(scheme:string, handler:(request:{url:string;method:string})=>Promise<Response>):void}
    webRequest:{onBeforeRequest(listener:(details:{url:string},done:(response:{cancel:boolean})=>void)=>void):void}
    setPermissionCheckHandler(handler:(wc:WebContents|null,permission:string)=>boolean):void
    setPermissionRequestHandler(handler:(wc:WebContents,permission:string,done:(allowed:boolean)=>void)=>void):void
  }}
}
