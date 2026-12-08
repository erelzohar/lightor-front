import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import SiteLighty3D from '../../components/SiteLighty/SiteLighty3D';
import SiteLighty from '../../components/SiteLighty/SiteLighty';
import { resetVisitorPassForTests } from '../../services/visitorPass';

/**
 * LT-761 (Erel: "yes, build it for Lighty"): the corner button's 3D Lighty
 * moves a few seconds when he appears and then stands still, asking for no
 * frames, until a hover, a press, keyboard focus or his hello moves him
 * again. The chat's Lighty, whom the visitor is talking to, keeps moving.
 *
 * three.js runs for real here - the mixer, its loop events and crossfades -
 * on a stand-in model with the real clips' lengths (lighty-support.glb: idle
 * 4.03 s, wave 5.37 s, talk 4 s, drag 3.67 s) and one bone whose place tells
 * the pose; only the drawing (WebGL), the model's file and the frames are
 * faked. Frames come at 60 a second of a clock the test moves.
 */

const world = vi.hoisted(() => ({
  renderers: [] as Array<{ domElement: HTMLCanvasElement; render: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn>; forceContextLoss: ReturnType<typeof vi.fn> }>,
  bones: [] as Array<{ position: { x: number; y: number; z: number } }>,
  loads: [] as Array<() => void>,
  resizes: [] as Array<() => void>,
  // His light (part 2): each room environment rendered for him, and each room it was rendered from.
  envs: [] as Array<{ texture: unknown; dispose: ReturnType<typeof vi.fn> }>,
  rooms: [] as Array<{ dispose: ReturnType<typeof vi.fn> }>,
}));

vi.mock('three', async (importOriginal) => {
  const three = await importOriginal<typeof import('three')>();
  class FakeRenderer {
    domElement = document.createElement('canvas');
    outputColorSpace = '';
    toneMapping = 0;
    render = vi.fn();
    dispose = vi.fn();
    forceContextLoss = vi.fn();
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    constructor() { world.renderers.push(this); }
  }
  class FakePMREM {
    fromScene() {
      const env = { texture: new three.Texture(), dispose: vi.fn() };
      world.envs.push(env);
      return env;
    }
    dispose() {}
  }
  return { ...three, WebGLRenderer: FakeRenderer, PMREMGenerator: FakePMREM };
});
vi.mock('three/examples/jsm/environments/RoomEnvironment.js', () => ({
  RoomEnvironment: class { dispose = vi.fn(); constructor() { world.rooms.push(this); } },
}));
vi.mock('three/examples/jsm/libs/meshopt_decoder.module.js', () => ({ MeshoptDecoder: {} }));
// The model: one bone. Idle sways it along x and stands it back at 0 where the
// clip loops; the wave lifts it along z; the drag pushes it along y.
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const { AnimationClip, Group, Object3D, VectorKeyframeTrack } = await vi.importActual<typeof import('three')>('three');
  const f = Math.fround;
  const clip = (name: string, frames: number, at: (k: number) => [number, number, number]) => {
    const keys = [1, Math.round((frames + 1) / 2), frames];
    return new AnimationClip(name, f(frames / 30), [
      new VectorKeyframeTrack('bone.position', keys.map((k) => f(k / 30)), keys.flatMap((_, i) => at(i))),
    ]);
  };
  return {
    GLTFLoader: class {
      setMeshoptDecoder() { return this; }
      load(_url: string, onLoad: (gltf: unknown) => void) {
        const scene = new Group();
        const bone = new Object3D();
        bone.name = 'bone';
        scene.add(bone);
        world.bones.push(bone);
        const animations = [
          clip('idle', 121, (i) => [i === 1 ? 1 : 0, 0, 0]),
          clip('wave', 161, (i) => [0, 0, i === 1 ? 1 : 0]),
          clip('talk', 120, (i) => [i === 1 ? 0.5 : 0, 0, 0]),
          clip('drag', 110, (i) => [0, i === 1 ? 1 : 0.5, 0]),
        ];
        world.loads.push(() => onLoad({ scene, animations }));
      }
    },
  };
});

// For the corner button with the real SiteLighty around him.
vi.mock('../../services/SiteAssistantService', () => ({ default: { ask: vi.fn(), report: vi.fn() } }));
vi.mock('../../services/AuthService', () => ({ default: { handshake: vi.fn().mockResolvedValue(true) } }));
vi.mock('@marsidev/react-turnstile', () => ({ Turnstile: (): null => null }));
vi.mock('react-router-dom', async (actual) => ({ ...(await actual<typeof import('react-router-dom')>()), useNavigate: () => vi.fn() }));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (key: string) => key, language: 'en' }),
}));

// The frames: asked for through requestAnimationFrame, given at 60 a second.
let pending = new Map<number, FrameRequestCallback>();
let asked = 0;
let seq = 0;
let clock = 1000;
const step = (ms = 1000 / 60) => {
  clock += ms;
  const due = [...pending.values()];
  pending = new Map();
  for (const cb of due) cb(clock);
};
const run = (secs: number, ms = 1000 / 60) => act(() => { for (let i = 0, n = Math.round((secs * 1000) / ms); i < n; i++) step(ms); });
/** Frames asked for over `secs` (and how many draws), counted from now. */
const count = (secs: number, renderer = world.renderers[world.renderers.length - 1]) => {
  const a = asked, d = renderer.render.mock.calls.length;
  run(secs);
  return { asked: asked - a, drawn: renderer.render.mock.calls.length - d };
};
const loaded = async () => {
  await waitFor(() => expect(world.loads.length).toBeGreaterThan(0));
  act(() => { world.loads.shift()?.(); });
};
const bone = () => world.bones[world.bones.length - 1].position;

beforeEach(() => {
  world.renderers.length = 0;
  world.bones.length = 0;
  world.loads.length = 0;
  world.resizes.length = 0;
  world.envs.length = 0;
  world.rooms.length = 0;
  pending = new Map();
  asked = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { asked += 1; pending.set(++seq, cb); return seq; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { pending.delete(id); });
  vi.stubGlobal('WebGLRenderingContext', function WebGLRenderingContext() {});
  vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { world.resizes.push(cb); } observe() {} disconnect() {} });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the corner button's Lighty rests (LT-761)", () => {
  it('moves one idle cycle when he appears, then stands at its loop point and asks for no frames', async () => {
    render(<SiteLighty3D rests />);
    await loaded();
    run(2);
    expect(bone().x).toBeGreaterThan(0.9); // mid-sway
    run(1.9);
    expect(pending.size).toBe(1); // 3.9 s: still moving
    run(0.3);
    expect(pending.size).toBe(0);
    expect(bone().x).toBe(0); // the idle's loop point: its first pose
    expect(count(20)).toEqual({ asked: 0, drawn: 0 });
  });

  it('stands exactly at the loop point on a slow phone too, whose frame passes it by up to 0.1 s', async () => {
    render(<SiteLighty3D rests />);
    await loaded();
    run(4.05, 100);
    expect(pending.size).toBe(1);
    run(0.1, 100); // the frame that wraps lands 0.07 s into the next cycle
    expect(pending.size).toBe(0);
    expect(bone().x).toBe(0);
  });

  it("never rests as the chat's Lighty, who greets and idles while the visitor talks to him", async () => {
    render(<SiteLighty3D greet />);
    await loaded();
    expect(bone().z).toBe(0);
    run(2.7);
    expect(bone().z).toBeGreaterThan(0.9); // waving
    const { asked: a, drawn } = count(30);
    expect(a).toBe(30 * 60);
    expect(drawn).toBe(30 * 30);
    expect(pending.size).toBe(1);
  });

  it('a wake picks up from where he stands, with no jump, moves another cycle and rests again', async () => {
    const { rerender } = render(<SiteLighty3D rests wakeKey={0} />);
    await loaded();
    run(4.2);
    expect(pending.size).toBe(0);
    const drawn = world.renderers[0].render.mock.calls.length;
    rerender(<SiteLighty3D rests wakeKey={1} />);
    expect(pending.size).toBe(1);
    step();
    expect(bone().x).toBe(0); // the first frame after a rest moves nothing
    expect(world.renderers[0].render.mock.calls.length).toBe(drawn + 1);
    run(2);
    expect(bone().x).toBeGreaterThan(0.9);
    run(2.1);
    expect(pending.size).toBe(0);
    expect(bone().x).toBe(0);
    expect(count(10).asked).toBe(0);
  });

  it('his hello (waveKey) wakes him: a wave, crossfaded from where he stands, one idle cycle, rest', async () => {
    const { rerender } = render(<SiteLighty3D rests waveKey={0} />);
    await loaded();
    run(4.2);
    expect(pending.size).toBe(0);
    rerender(<SiteLighty3D rests waveKey={1} />);
    expect(pending.size).toBe(1);
    step();
    expect(bone().z).toBe(0); // the wave starts from the rest pose
    run(0.15);
    expect(bone().z).toBeGreaterThan(0); // fading in, not a jump to the wave
    expect(bone().z).toBeLessThan(0.2);
    run(2.5);
    expect(bone().z).toBeGreaterThan(0.9);
    run(6.5); // 9.2 s: the wave (5.4 s) done, the idle cycle under way
    expect(pending.size).toBe(1);
    expect(bone().z).toBe(0);
    run(0.6);
    expect(pending.size).toBe(0);
    expect(bone().x).toBe(0);
    expect(count(10).asked).toBe(0);
  });

  it('picked up, he throws his tantrum the whole time he is held; put down, one idle cycle and rest', async () => {
    const { rerender } = render(<SiteLighty3D rests dragging={false} />);
    await loaded();
    run(4.2);
    expect(pending.size).toBe(0);
    rerender(<SiteLighty3D rests dragging />);
    const held = count(30);
    expect(held.asked).toBe(30 * 60);
    expect(held.drawn).toBe(30 * 30);
    expect(bone().y).toBeGreaterThan(0.4); // the drag clip
    rerender(<SiteLighty3D rests dragging={false} />);
    run(3.9);
    expect(pending.size).toBe(1);
    run(0.3);
    expect(pending.size).toBe(0);
    expect(bone()).toMatchObject({ x: 0, y: 0, z: 0 });
  });

  it('woken while moving, he goes on to the first loop point at least 2 s later, never cut mid-move', async () => {
    const { rerender } = render(<SiteLighty3D rests wakeKey={0} />);
    await loaded();
    run(1);
    rerender(<SiteLighty3D rests wakeKey={1} />); // 3 s left of the cycle: enough
    run(3.2);
    expect(pending.size).toBe(0);
    rerender(<SiteLighty3D rests wakeKey={2} />);
    run(3);
    rerender(<SiteLighty3D rests wakeKey={3} />); // 1 s left: one more cycle
    run(1.2);
    expect(pending.size).toBe(1);
    run(3.6);
    expect(pending.size).toBe(1);
    run(0.4);
    expect(pending.size).toBe(0);
    expect(bone().x).toBe(0);
  });

  it('a resize while he rests draws him once, and asks for no frame', async () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(104);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(120);
    render(<SiteLighty3D rests />);
    await loaded();
    run(4.2);
    expect(pending.size).toBe(0);
    const drawn = world.renderers[0].render.mock.calls.length;
    act(() => { world.resizes[0](); });
    expect(world.renderers[0].render.mock.calls.length).toBe(drawn + 1);
    expect(pending.size).toBe(0);
  });

  it('a WebGL context given back while he rests (a phone that put the page away) is drawn again once', async () => {
    render(<SiteLighty3D rests />);
    await loaded();
    const canvas = world.renderers[0].domElement;
    let drawn = world.renderers[0].render.mock.calls.length;
    act(() => { canvas.dispatchEvent(new Event('webglcontextrestored')); });
    expect(world.renderers[0].render.mock.calls.length).toBe(drawn); // moving: the next frame draws him anyway
    run(4.2);
    expect(pending.size).toBe(0);
    drawn = world.renderers[0].render.mock.calls.length;
    act(() => { canvas.dispatchEvent(new Event('webglcontextrestored')); });
    expect(world.renderers[0].render.mock.calls.length).toBe(drawn + 1);
    expect(pending.size).toBe(0);
  });

  const lose = () => act(() => { world.renderers[0].domElement.dispatchEvent(new Event('webglcontextlost')); });
  const giveBack = () => act(() => { world.renderers[0].domElement.dispatchEvent(new Event('webglcontextrestored')); });

  it('a context lost and given back makes his light again (no black silhouette): the old one let go as it is lost, and at rest he is drawn once with the new', async () => {
    render(<SiteLighty3D rests />);
    await loaded();
    run(4.2);
    expect(pending.size).toBe(0);
    expect(world.envs).toHaveLength(1);
    const drawn = world.renderers[0].render.mock.calls.length;
    lose();
    expect(world.envs[0].dispose).toHaveBeenCalledTimes(1);
    expect(world.envs).toHaveLength(1);
    giveBack();
    expect(world.envs).toHaveLength(2);
    expect(world.envs[0].dispose).toHaveBeenCalledTimes(1); // not again, on the context that came back
    expect(world.envs[1].dispose).not.toHaveBeenCalled();
    expect(world.renderers[0].render.mock.calls.length).toBe(drawn + 1);
    const [scene] = world.renderers[0].render.mock.calls[drawn] as [{ environment: unknown }];
    expect(scene.environment).toBe(world.envs[1].texture);
    expect(pending.size).toBe(0);
  });

  it("the chat's Lighty gets his light made again too, and his next frame draws with it", async () => {
    render(<SiteLighty3D greet />);
    await loaded();
    run(1);
    lose();
    giveBack();
    expect(world.envs).toHaveLength(2);
    expect(world.envs[0].dispose).toHaveBeenCalledTimes(1);
    run(0.1);
    const calls = world.renderers[0].render.mock.calls as Array<[{ environment: unknown }]>;
    expect(calls[calls.length - 1][0].environment).toBe(world.envs[1].texture);
  });

  it('over many losses only the newest light is kept, each room it came from let go, and the last goes when he leaves', async () => {
    const { unmount } = render(<SiteLighty3D rests />);
    await loaded();
    run(4.2);
    for (let i = 0; i < 5; i++) { lose(); giveBack(); }
    expect(world.envs).toHaveLength(6);
    expect(world.envs.slice(0, 5).every((env) => env.dispose.mock.calls.length === 1)).toBe(true);
    expect(world.envs[5].dispose).not.toHaveBeenCalled();
    expect(world.rooms).toHaveLength(6);
    expect(world.rooms.every((room) => room.dispose.mock.calls.length === 1)).toBe(true);
    unmount();
    expect(world.envs[5].dispose).toHaveBeenCalledTimes(1);
  });

  it('lets his WebGL context go when he leaves while resting', async () => {
    const { unmount } = render(<SiteLighty3D rests />);
    await loaded();
    run(4.2);
    unmount();
    expect(world.renderers[0].forceContextLoss).toHaveBeenCalledTimes(1);
    expect(world.renderers[0].dispose).toHaveBeenCalledTimes(1);
    expect(pending.size).toBe(0);
  });
});

describe('the corner button wakes him, the chat keeps him moving (LT-761)', () => {
  beforeEach(() => {
    resetVisitorPassForTests();
    sessionStorage.clear();
    // No hello in these: each wake is the test's own.
    sessionStorage.setItem('lighty.teaser.shown', '1');
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => { cb(); return 1; });
    vi.stubGlobal('cancelIdleCallback', () => {});
  });

  const lighty = () => screen.getByLabelText('assistant.open');
  const appearAndRest = async () => {
    render(<SiteLighty businessName="Dana Studio" leadsSite={false} />);
    await loaded();
    run(4.2);
    expect(pending.size).toBe(0);
  };

  it('a mouse over him wakes him for a cycle; so does a pen', async () => {
    await appearAndRest();
    fireEvent.pointerEnter(lighty(), { pointerType: 'mouse' });
    expect(pending.size).toBe(1);
    run(4.1);
    expect(pending.size).toBe(0);
    fireEvent.pointerLeave(lighty(), { pointerType: 'mouse' });
    fireEvent.pointerEnter(lighty(), { pointerType: 'pen' });
    expect(pending.size).toBe(1);
  });

  it('keyboard focus wakes him', async () => {
    await appearAndRest();
    act(() => { lighty().focus(); });
    expect(pending.size).toBe(1);
    run(4.1);
    expect(pending.size).toBe(0);
  });

  it('a press wakes him (a finger or a mouse), and a drag keeps him moving until he is let go', async () => {
    await appearAndRest();
    // A finger's enter comes with its press: the press is what wakes him.
    fireEvent.pointerEnter(lighty(), { pointerType: 'touch' });
    expect(pending.size).toBe(0);
    act(() => { fireEvent.pointerDown(lighty(), { pointerId: 1, pointerType: 'touch', button: 0, buttons: 1, clientX: 930, clientY: 740 }); });
    expect(pending.size).toBe(1);
    run(4.1);
    expect(pending.size).toBe(0);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 908, top: 692, right: 988, bottom: 788, width: 80, height: 96, x: 908, y: 692, toJSON: () => ({}) } as DOMRect);
    act(() => { fireEvent.pointerDown(lighty(), { pointerId: 2, pointerType: 'mouse', button: 0, buttons: 1, clientX: 930, clientY: 740 }); });
    act(() => { fireEvent.pointerMove(lighty(), { pointerId: 2, pointerType: 'mouse', buttons: 1, clientX: 700, clientY: 500 }); });
    expect(count(20)).toEqual({ asked: 20 * 60, drawn: 20 * 30 });
    act(() => { fireEvent.pointerUp(lighty(), { pointerId: 2, pointerType: 'mouse', button: 0, clientX: 700, clientY: 500 }); });
    run(4.3);
    expect(pending.size).toBe(0);
  });

  it("the chat's Lighty moves the whole time it is open; closed, the button's comes back, moves a cycle and rests", async () => {
    await appearAndRest();
    fireEvent.click(lighty());
    expect(screen.getByRole('dialog')).toBeTruthy();
    await loaded(); // the chat's Lighty
    const chat = world.renderers[world.renderers.length - 1];
    expect(world.renderers[0].forceContextLoss).toHaveBeenCalledTimes(1); // the button's let go
    expect(count(20, chat)).toEqual({ asked: 20 * 60, drawn: 20 * 30 });
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chat.forceContextLoss).toHaveBeenCalledTimes(1);
    await loaded(); // the button's, back
    run(3.9);
    expect(pending.size).toBe(1);
    run(0.3);
    expect(pending.size).toBe(0);
    expect(count(10)).toEqual({ asked: 0, drawn: 0 });
    expect(world.renderers.filter((r) => r.forceContextLoss.mock.calls.length === 0)).toHaveLength(1);
  });
});
