import { describe, it, expect, vi } from 'vitest';
import { HAND_WINDOW_MS, REPORT_EVERY_MS, reportHandScrolling } from '../../services/handScroll';

/**
 * LT-764: a framed site keeps telling the signup that a hand scrolls it
 * (throttled, the glide after the finger included); the site's own scrolling
 * never counts, and a page that is not framed listens to nothing.
 */
const framedWindow = () => {
  const target = new EventTarget() as EventTarget & { self: unknown; top: unknown };
  target.self = target;
  target.top = {};
  return target as unknown as Window;
};

const setup = () => {
  const win = framedWindow();
  let t = 1_000;
  const report = vi.fn();
  const stop = reportHandScrolling(win, report, () => t);
  const fire = (type: string, init?: KeyboardEventInit) =>
    win.dispatchEvent(type === 'keydown' ? new KeyboardEvent('keydown', init) : new Event(type));
  const at = (ms: number) => { t = 1_000 + ms; };
  return { win, report, stop, fire, at };
};

describe('reporting hand scrolling to the signup (LT-764)', () => {
  it('reports a moving finger at once and keeps reporting, at most once per throttle step', () => {
    const { report, fire, at } = setup();
    fire('touchmove');
    expect(report).toHaveBeenCalledTimes(1);
    at(50); fire('touchmove'); fire('scroll');
    expect(report).toHaveBeenCalledTimes(1);
    at(REPORT_EVERY_MS); fire('touchmove');
    expect(report).toHaveBeenCalledTimes(2);
    at(REPORT_EVERY_MS * 2 + 10); fire('scroll');
    expect(report).toHaveBeenCalledTimes(3);
  });

  it('counts the glide after the finger lifts, up to the hand window', () => {
    const { report, fire, at } = setup();
    fire('touchmove');
    fire('touchend');
    at(1_200); fire('scroll');
    at(HAND_WINDOW_MS); fire('scroll');
    expect(report).toHaveBeenCalledTimes(3);
    at(HAND_WINDOW_MS + 500); fire('scroll');
    expect(report).toHaveBeenCalledTimes(3);
  });

  it('never counts the site scrolling itself: no hand, or a tap before it', () => {
    const { report, fire, at } = setup();
    fire('scroll');
    at(400); fire('scroll');
    expect(report).not.toHaveBeenCalled();
    fire('wheel');
    expect(report).toHaveBeenCalledTimes(1);
    fire('click');
    at(900); fire('scroll');
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('a touch that does not move is not a scroll', () => {
    const { report, fire } = setup();
    fire('touchstart');
    fire('touchend');
    expect(report).not.toHaveBeenCalled();
  });

  it('scroll keys count, other keys and typing in a field do not', () => {
    const { report, fire } = setup();
    fire('keydown', { key: 'a' });
    expect(report).not.toHaveBeenCalled();
    fire('keydown', { key: 'PageDown' });
    expect(report).toHaveBeenCalledTimes(1);
    const typing = setup();
    const input = document.createElement('input');
    const typed = new KeyboardEvent('keydown', { key: ' ' });
    Object.defineProperty(typed, 'target', { value: input });
    typing.win.dispatchEvent(typed);
    expect(typing.report).not.toHaveBeenCalled();
  });

  it('stops listening when cleaned up', () => {
    const { report, stop, fire } = setup();
    stop();
    fire('touchmove');
    fire('wheel');
    expect(report).not.toHaveBeenCalled();
  });

  it('adds no listeners on a page that is not framed', () => {
    const win = new EventTarget() as EventTarget & { self: unknown; top: unknown };
    win.self = win;
    win.top = win;
    const add = vi.spyOn(win, 'addEventListener');
    const report = vi.fn();
    reportHandScrolling(win as unknown as Window, report);
    win.dispatchEvent(new Event('touchmove'));
    expect(add).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });
});
