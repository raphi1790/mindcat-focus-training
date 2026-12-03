// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HoldToExit from "./HoldToExit";

describe("HoldToExit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("rendert Schließen-Symbol mit Hilfetext", () => {
    const onExit = vi.fn();
    render(<HoldToExit onExit={onExit} />);

    expect(screen.getByText("✕")).toBeDefined();
    expect(
      screen.getByTitle("3 Sekunden gedrückt halten, um zu beenden (oder Escape halten)")
    ).toBeDefined();
  });

  it("Pointer gedrückt halten löst nach 3000ms onExit aus", () => {
    const onExit = vi.fn();
    render(<HoldToExit onExit={onExit} />);

    const button = screen.getByText("✕").parentElement!;

    fireEvent.pointerDown(button, { button: 0 });
    expect(onExit).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(onExit).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("Pointer vorzeitig loslassen oder abbrechen (pointerCancel) bricht den Exit-Vorgang ab", () => {
    const onExit = vi.fn();
    render(<HoldToExit onExit={onExit} />);

    const button = screen.getByText("✕").parentElement!;

    fireEvent.pointerDown(button, { button: 0 });
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    fireEvent.pointerUp(button);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onExit).not.toHaveBeenCalled();

    fireEvent.pointerDown(button, { button: 0 });
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    fireEvent.pointerCancel(button);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onExit).not.toHaveBeenCalled();
  });

  it("Kontextmenü wird verhindert (Long-Press-Schutz) und Rechtsklick startet keinen Hold", () => {
    const onExit = vi.fn();
    render(<HoldToExit onExit={onExit} />);

    const button = screen.getByText("✕").parentElement!;

    const contextEvent = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    fireEvent(button, contextEvent);
    expect(contextEvent.defaultPrevented).toBe(true);

    fireEvent.pointerDown(button, { button: 2 });
    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(onExit).not.toHaveBeenCalled();
  });

  it("Escape-Taste gedrückt halten löst nach 3000ms onExit aus", () => {
    const onExit = vi.fn();
    render(<HoldToExit onExit={onExit} />);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onExit).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("Escape vorzeitig loslassen bricht den Exit-Vorgang ab", () => {
    const onExit = vi.fn();
    render(<HoldToExit onExit={onExit} />);

    fireEvent.keyDown(window, { key: "Escape" });
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    fireEvent.keyUp(window, { key: "Escape" });

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onExit).not.toHaveBeenCalled();
  });

  it("Fenster-Fokusverlust (blur) bricht den laufenden Hold sofort ab", () => {
    const onExit = vi.fn();
    render(<HoldToExit onExit={onExit} />);

    // Start hold via Escape
    fireEvent.keyDown(window, { key: "Escape" });
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    // Window blur event fires (e.g. user Alt-Tabs or OS dialog opens)
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });

    // Timer expires
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(onExit).not.toHaveBeenCalled();
  });

  it("Tab-Wechsel (visibilitychange) bricht den laufenden Hold sofort ab", () => {
    const onExit = vi.fn();
    render(<HoldToExit onExit={onExit} />);

    fireEvent.keyDown(window, { key: "Escape" });
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(onExit).not.toHaveBeenCalled();
  });

  it("Arcade-Kombination: Select+Start (Buttons 8 & 9) für 3s löst onExit aus", () => {
    const onExit = vi.fn();
    const buttons = Array.from({ length: 10 }, (_, i) => ({ pressed: i === 8 || i === 9 }));
    const mockGamepad = { axes: [0, 0], buttons } as unknown as Gamepad;

    Object.defineProperty(navigator, "getGamepads", {
      value: () => [mockGamepad],
      configurable: true,
      writable: true,
    });

    render(<HoldToExit onExit={onExit} />);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(onExit).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("Arcade-Kombination: Polling auf gleichzeitiges Drücken von Button 0 & 1 für 3s", () => {
    const onExit = vi.fn();

    const buttons = [
      { pressed: true },
      { pressed: true },
      { pressed: false },
      { pressed: false },
    ];

    const mockGamepad = {
      axes: [0, 0],
      buttons,
    } as unknown as Gamepad;

    Object.defineProperty(navigator, "getGamepads", { value: () => [mockGamepad], configurable: true, writable: true });

    render(<HoldToExit onExit={onExit} />);

    // rAF loop polls gamepads and starts hold
    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(onExit).not.toHaveBeenCalled();

    // After 3000ms of holding combo, onExit is called
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("Arcade-Kombination: Loslassen von Button 0 oder 1 bricht den Hold ab", () => {
    const onExit = vi.fn();

    const buttons = [
      { pressed: true },
      { pressed: true },
    ];

    const mockGamepad = {
      axes: [0, 0],
      buttons,
    } as unknown as Gamepad;

    Object.defineProperty(navigator, "getGamepads", { value: () => [mockGamepad], configurable: true, writable: true });

    render(<HoldToExit onExit={onExit} />);

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    // Release button 1
    buttons[1]!.pressed = false;

    act(() => {
      vi.advanceTimersByTime(100);
    });

    // Continue time past 3000ms
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(onExit).not.toHaveBeenCalled();
  });
});
