use super::*;
use std::sync::Arc;
use winit::{
    application::ApplicationHandler,
    dpi::PhysicalSize,
    event::{ElementState, WindowEvent},
    event_loop::{ActiveEventLoop, EventLoop},
    keyboard::{KeyCode, PhysicalKey},
    platform::pump_events::{EventLoopExtPumpEvents, PumpStatus},
    window::{Window, WindowId, WindowLevel},
};

pub struct Display {
    events: EventLoop<()>,
    state: Controls,
    pub surface: Surface<'static>,
    config: Option<SurfaceConfiguration>,
}
struct Controls {
    window: Option<Arc<Window>>,
    passive: bool,
    resized: bool,
    pub focused: bool,
    view: Option<&'static str>,
    rate: f64,
    paused: bool,
}
impl ApplicationHandler for Controls {
    fn resumed(&mut self, events: &ActiveEventLoop) {
        if self.window.is_some() {
            return;
        }
        let mut attrs = Window::default_attributes()
            .with_title("RATIKKA • Matka")
            .with_resizable(false)
            .with_inner_size(PhysicalSize::new(W, H))
            .with_active(false);
        if self.passive {
            attrs = attrs.with_window_level(WindowLevel::AlwaysOnBottom)
        }
        self.window = Some(Arc::new(events.create_window(attrs).unwrap()));
    }
    fn window_event(&mut self, events: &ActiveEventLoop, _: WindowId, event: WindowEvent) {
        match event {
            WindowEvent::CloseRequested => events.exit(),
            WindowEvent::Focused(true) => {
                self.focused = true;
                if self.passive {
                    events.exit()
                }
            }
            WindowEvent::Resized(_) => self.resized = true,
            WindowEvent::KeyboardInput { event, .. }
                if event.state == ElementState::Pressed && !event.repeat =>
            {
                use KeyCode::*;
                if let PhysicalKey::Code(k) = event.physical_key {
                    match k {
                        Escape => events.exit(),
                        Space => self.paused = !self.paused,
                        ArrowUp => self.rate = (self.rate * 2.).min(32.),
                        ArrowDown => self.rate = (self.rate / 2.).max(0.125),
                        Digit1 => self.view = Some("front"),
                        Digit2 => self.view = Some("wide"),
                        Digit3 => self.view = Some("follow"),
                        Digit4 => self.view = Some("cab"),
                        Digit5 => self.view = Some("saloon"),
                        _ => (),
                    }
                }
            }
            _ => (),
        }
    }
}
impl Display {
    pub fn new(instance: &Instance, passive: bool) -> Self {
        let mut builder = EventLoop::builder();
        #[cfg(target_os = "macos")]
        {
            use winit::platform::macos::{ActivationPolicy, EventLoopBuilderExtMacOS};
            builder.with_activate_ignoring_other_apps(false);
            if passive {
                builder
                    .with_activation_policy(ActivationPolicy::Prohibited)
                    .with_default_menu(false);
            }
        }
        let mut events = builder.build().unwrap();
        let mut state = Controls {
            window: None,
            passive,
            resized: false,
            focused: false,
            view: None,
            rate: 1.,
            paused: false,
        };
        while state.window.is_none() {
            if let PumpStatus::Exit(_) =
                events.pump_app_events(Some(std::time::Duration::from_millis(16)), &mut state)
            {
                panic!("window closed")
            }
        }
        let surface = instance
            .create_surface(state.window.clone().unwrap())
            .unwrap();
        Self {
            events,
            state,
            surface,
            config: None,
        }
    }
    pub fn configure(&mut self, d: &Device, a: &Adapter) -> TextureFormat {
        let mut config = self.surface.get_default_config(a, W, H).unwrap();
        config.format = self
            .surface
            .get_capabilities(a)
            .formats
            .into_iter()
            .find(TextureFormat::is_srgb)
            .expect("sRGB surface");
        config.present_mode = PresentMode::Fifo;
        self.surface.configure(d, &config);
        let format = config.format;
        self.config = Some(config);
        format
    }
    pub fn pump(&mut self, d: &Device, view: &mut &str) -> Option<f64> {
        if let PumpStatus::Exit(_) = self
            .events
            .pump_app_events(Some(std::time::Duration::ZERO), &mut self.state)
        {
            return None;
        }
        if self.state.resized {
            let size = self.state.window.as_ref().unwrap().inner_size();
            if (size.width, size.height) != (W, H) {
                return None;
            }
            self.surface.configure(d, self.config.as_ref().unwrap());
            self.state.resized = false;
        }
        if let Some(v) = self.state.view {
            *view = v
        }
        Some(if self.state.paused {
            0.
        } else {
            self.state.rate
        })
    }
    pub fn acquire(&self, d: &Device) -> SurfaceTexture {
        match self.surface.get_current_texture() {
            Ok(frame) => frame,
            Err(SurfaceError::Lost | SurfaceError::Outdated) => {
                self.surface.configure(d, self.config.as_ref().unwrap());
                self.surface.get_current_texture().unwrap()
            }
            Err(e) => panic!("surface acquisition: {e}"),
        }
    }
    pub fn present(&self, frame: SurfaceTexture) {
        self.state.window.as_ref().unwrap().pre_present_notify();
        frame.present()
    }
    pub fn focused(&self) -> bool {
        self.state.focused
    }
}
