"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowRight, X } from "lucide-react";

type BuddyTip = {
  title: string;
  message: string;
  action: string;
  href: string;
};

type BuddyRideDialogue = {
  pickup: string;
  return: string;
};

type BuddyPhysics = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  angularVelocity: number;
  squash: number;
  phase: "idle" | "held" | "dragging" | "flight" | "return";
  lastFrame: number | null;
  home: { left: number; top: number; width: number; height: number } | null;
  lastImpactAt: number;
};

const initialPhysics: BuddyPhysics = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  rotation: 0,
  angularVelocity: 0,
  squash: 0,
  phase: "idle",
  lastFrame: null,
  home: null,
  lastImpactAt: -10000,
};

const buddyRideDialogues: BuddyRideDialogue[] = [
  {
    pickup: "A field trip? I call the window seat.",
    return: "Excellent route. Back to base for my next mission.",
  },
  {
    pickup: "Pip taxi, ready for takeoff. Where to?",
    return: "Scenic route approved. Parking at my usual spot.",
  },
  {
    pickup: "I know a shortcut past the library. Lead on!",
    return: "Shortcut confirmed. Back to my lookout.",
  },
  {
    pickup: "Adventure mode: on. I packed absolutely no snacks.",
    return: "A+ adventure. Returning to my perch.",
  },
  {
    pickup: "Wings? Yes. Directions? Surprisingly excellent.",
    return: "Drop-off complete. I’ll be here for the next one.",
  },
  {
    pickup: "Is this how birds get campus tours?",
    return: "Tour complete! Filing that under excellent trips.",
  },
];

function getBuddyTip(pathname: string): BuddyTip {
  if (pathname.startsWith("/messages")) {
    return {
      title: "A small hello can go a long way.",
      message: "Meet more people from your campus and find someone new to talk to.",
      action: "Meet classmates",
      href: "/explore",
    };
  }
  if (pathname.startsWith("/communities")) {
    return {
      title: "Find your corner of campus.",
      message: "Shared interests are a pretty good place to start making friends.",
      action: "Explore classmates",
      href: "/explore",
    };
  }
  if (pathname.startsWith("/study")) {
    return {
      title: "Studying is better together.",
      message: "Find classmates who are working toward the same goals.",
      action: "Find a study buddy",
      href: "/explore",
    };
  }
  if (pathname.startsWith("/notifications")) {
    return {
      title: "Keep a good conversation going.",
      message: "Your next campus connection could be just one message away.",
      action: "Open messages",
      href: "/messages",
    };
  }
  if (pathname.startsWith("/opportunities")) {
    return {
      title: "Big things start with people.",
      message: "Explore the campus community and find people who share your interests.",
      action: "Meet classmates",
      href: "/explore",
    };
  }
  if (pathname.startsWith("/explore")) {
    return {
      title: "There’s a group for your kind of curious.",
      message: "Browse campus communities and find a place to join in.",
      action: "Browse communities",
      href: "/communities",
    };
  }
  return {
    title: "Your people are closer than you think.",
    message: "Take a look around campus and find someone on your wavelength.",
    action: "Meet classmates",
    href: "/explore",
  };
}

export function CampuslyBuddy({ pathname }: { pathname: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isPhysicsActive, setIsPhysicsActive] = useState(false);
  const [reaction, setReaction] = useState<string | null>(null);
  const [origin, setOrigin] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reactionRef = useRef<HTMLDivElement>(null);
  const physicsRef = useRef<BuddyPhysics>({ ...initialPhysics });
  const animationFrameRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleRef = useRef(true);
  const startPhysicsLoopRef = useRef<() => void>(() => undefined);
  const resizeHandlerRef = useRef<() => void>(() => undefined);
  const activeDialogueRef = useRef<BuddyRideDialogue | null>(null);
  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    velocityX: number;
    velocityY: number;
    previousPhase: BuddyPhysics["phase"];
    clickTarget: HTMLElement | null;
    moved: boolean;
  } | null>(null);
  const dialogueIndexRef = useRef(0);
  const suppressClickRef = useRef(false);
  const tip = getBuddyTip(pathname);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => {
      mediaQuery.removeEventListener("change", updatePreference);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(([entry]) => {
          visibleRef.current = entry.isIntersecting;
          if (!entry.isIntersecting && animationFrameRef.current !== null) {
            cancelAnimationFrame(animationFrameRef.current);
            animationFrameRef.current = null;
            physicsRef.current.lastFrame = null;
          } else if (entry.isIntersecting) {
            resizeHandlerRef.current();
            startPhysicsLoopRef.current();
          }
        });
    observer?.observe(container);

    function handleVisibilityChange() {
      if (document.hidden && animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
        physicsRef.current.lastFrame = null;
      } else if (!document.hidden) {
        startPhysicsLoopRef.current();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
      if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    };
  }, []);

  function showReaction(text: string, duration = 1250) {
    setReaction(text);
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = setTimeout(() => {
      setReaction(null);
      reactionTimerRef.current = null;
    }, duration);
  }

  function updateReactionPosition() {
    const trigger = triggerRef.current;
    const bubble = reactionRef.current;
    if (!trigger || !bubble) return;
    const bounds = trigger.getBoundingClientRect();
    const bubbleWidth = bubble.offsetWidth;
    const bubbleHeight = bubble.offsetHeight;
    const preferredTop = bounds.top - bubbleHeight - 10;
    bubble.style.left = `${Math.max(12, Math.min(bounds.left + bounds.width / 2 - bubbleWidth / 2, window.innerWidth - bubbleWidth - 12))}px`;
    bubble.style.top = `${Math.max(12, Math.min(preferredTop >= 12 ? preferredTop : bounds.bottom + 8, window.innerHeight - bubbleHeight - 12))}px`;
  }

  function applyPhysicsTransform() {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const physics = physicsRef.current;
    const speed = Math.hypot(physics.vx, physics.vy);
    const stretch = Math.min(0.28, speed / 4200 + physics.squash);
    const verticalMotion = Math.abs(physics.vy) > Math.abs(physics.vx);
    const scaleX = verticalMotion ? 1 - stretch * 0.55 : 1 + stretch;
    const scaleY = verticalMotion ? 1 + stretch : 1 - stretch * 0.55;
    trigger.style.transform =
      `translate3d(${physics.x}px, ${physics.y}px, 0) rotate(${physics.rotation}rad) scale(${scaleX}, ${scaleY})`;
    updateReactionPosition();
  }

  function startPhysicsLoop() {
    if (
      animationFrameRef.current !== null ||
      !visibleRef.current ||
      document.hidden ||
      (physicsRef.current.phase !== "flight" && physicsRef.current.phase !== "return")
    ) return;

    const frame = (timestamp: number) => {
      animationFrameRef.current = null;
      const physics = physicsRef.current;
      if (
        !visibleRef.current ||
        document.hidden ||
        (physics.phase !== "flight" && physics.phase !== "return")
      ) {
        physics.lastFrame = null;
        return;
      }

      const elapsed = physics.lastFrame === null ? 0 : (timestamp - physics.lastFrame) / 1000;
      const delta = Math.min(Math.max(elapsed, 0), 0.032);
      physics.lastFrame = timestamp;

      if (delta > 0) {
        if (physics.phase === "flight") {
          physics.vy += (prefersReducedMotion ? 360 : 1500) * delta;
          const airResistance = Math.exp(-0.52 * delta);
          physics.vx *= airResistance;
          physics.vy *= airResistance;
          physics.angularVelocity *= Math.exp(-1.15 * delta);
          physics.x += physics.vx * delta;
          physics.y += physics.vy * delta;
          physics.rotation += physics.angularVelocity * delta;
          physics.squash *= Math.exp(-10 * delta);

          const home = physics.home;
          if (home) {
            const maxX = Math.max(8, window.innerWidth - 8 - home.width - home.left);
            const minX = Math.min(8 - home.left, maxX);
            const maxY = Math.max(8, window.innerHeight - 8 - home.height - home.top);
            const minY = Math.min(8 - home.top, maxY);
            const restitution = prefersReducedMotion ? 0.24 : 0.52;
            let impactSpeed = 0;
            if (physics.x < minX) {
              physics.x = minX;
              impactSpeed = Math.max(impactSpeed, Math.abs(physics.vx));
              physics.vx = Math.abs(physics.vx) * restitution;
            } else if (physics.x > maxX) {
              physics.x = maxX;
              impactSpeed = Math.max(impactSpeed, Math.abs(physics.vx));
              physics.vx = -Math.abs(physics.vx) * restitution;
            }
            if (physics.y < minY) {
              physics.y = minY;
              impactSpeed = Math.max(impactSpeed, Math.abs(physics.vy));
              physics.vy = Math.abs(physics.vy) * restitution;
            } else if (physics.y > maxY) {
              physics.y = maxY;
              impactSpeed = Math.max(impactSpeed, Math.abs(physics.vy));
              physics.vy = -Math.abs(physics.vy) * restitution;
            }
            if (impactSpeed > 190) {
              physics.squash = Math.min(0.34, 0.08 + impactSpeed / 2600);
              physics.angularVelocity += Math.sign(physics.vx || physics.vy) * Math.min(2.4, impactSpeed / 650);
              if (impactSpeed > 280 && timestamp - physics.lastImpactAt > 650) {
                showReaction(impactSpeed > 720 ? "OWWW!" : "OOP!");
                physics.lastImpactAt = timestamp;
              }
            }
          }

          if (Math.hypot(physics.vx, physics.vy) < 24) {
            physics.phase = "return";
            physics.lastFrame = timestamp;
            if (activeDialogueRef.current) showReaction(activeDialogueRef.current.return, 1500);
          }
        } else {
          physics.vx += (-88 * physics.x - 18 * physics.vx) * delta;
          physics.vy += (-88 * physics.y - 18 * physics.vy) * delta;
          physics.angularVelocity += (-95 * physics.rotation - 19 * physics.angularVelocity) * delta;
          physics.x += physics.vx * delta;
          physics.y += physics.vy * delta;
          physics.rotation += physics.angularVelocity * delta;
          physics.squash *= Math.exp(-12 * delta);
          if (
            Math.abs(physics.x) < 0.7 &&
            Math.abs(physics.y) < 0.7 &&
            Math.hypot(physics.vx, physics.vy) < 2.2 &&
            Math.abs(physics.rotation) < 0.025 &&
            Math.abs(physics.angularVelocity) < 0.08
          ) {
            physics.x = 0;
            physics.y = 0;
            physics.vx = 0;
            physics.vy = 0;
            physics.rotation = 0;
            physics.angularVelocity = 0;
            physics.squash = 0;
            physics.phase = "idle";
            physics.lastFrame = null;
            physics.home = null;
            const trigger = triggerRef.current;
            if (trigger) {
              trigger.style.removeProperty("transform");
              trigger.style.removeProperty("will-change");
            }
            setIsPhysicsActive(false);
            setOrigin(null);
            activeDialogueRef.current = null;
          }
        }
        applyPhysicsTransform();
      }

      if (physics.phase === "flight" || physics.phase === "return") {
        animationFrameRef.current = requestAnimationFrame(frame);
      }
    };

    animationFrameRef.current = requestAnimationFrame(frame);
  }
  useEffect(() => {
    startPhysicsLoopRef.current = startPhysicsLoop;
  });

  useEffect(() => {
    if (!isOpen) return;

    function dismissOnOutsidePointer(event: PointerEvent) {
      const container = containerRef.current;
      if (container && event.target instanceof Node && !container.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    }

    document.addEventListener("pointerdown", dismissOnOutsidePointer);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOnOutsidePointer);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [isOpen]);

  function getClickThroughTarget(x: number, y: number) {
    const trigger = triggerRef.current;
    const container = containerRef.current;
    const previousPointerEvents = trigger?.style.pointerEvents;
    const previousContainerPointerEvents = container?.style.pointerEvents;
    if (container) container.style.pointerEvents = "none";
    if (trigger) trigger.style.pointerEvents = "none";
    try {
      for (const element of document.elementsFromPoint(x, y)) {
        if (containerRef.current?.contains(element)) continue;
        const target = element.closest<HTMLElement>('button, a[href], [role="button"], [role="link"]');
        if (
          target &&
          !containerRef.current?.contains(target) &&
          !target.matches(":disabled") &&
          target.getAttribute("aria-disabled") !== "true" &&
          getComputedStyle(target).pointerEvents !== "none"
        ) {
          return target;
        }
      }
    } finally {
      if (trigger) trigger.style.pointerEvents = previousPointerEvents ?? "";
      if (container) container.style.pointerEvents = previousContainerPointerEvents ?? "";
    }
    return null;
  }

  function suppressNextTriggerClick() {
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    const physics = physicsRef.current;
    const previousPhase = physics.phase;
    if (previousPhase === "flight" || previousPhase === "return") {
      if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
      physics.phase = "held";
      physics.lastFrame = null;
    }
    const now = performance.now();
    gestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startOffsetX: physics.x,
      startOffsetY: physics.y,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: now,
      velocityX: 0,
      velocityY: 0,
      previousPhase,
      clickTarget: isOpen || previousPhase !== "idle" ? null : getClickThroughTarget(event.clientX, event.clientY),
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const sampleTime = performance.now();
    const sampleDelta = (sampleTime - gesture.lastTime) / 1000;
    if (sampleDelta > 0 && sampleDelta < 0.2) {
      gesture.velocityX = (event.clientX - gesture.lastX) / sampleDelta;
      gesture.velocityY = (event.clientY - gesture.lastY) / sampleDelta;
    }
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    gesture.lastTime = sampleTime;
    const rawX = event.clientX - gesture.startX;
    const rawY = event.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(rawX, rawY) < 6) return;

    if (!gesture.moved) {
      gesture.moved = true;
      const nextDialogue = buddyRideDialogues[dialogueIndexRef.current % buddyRideDialogues.length];
      dialogueIndexRef.current += 1;
      activeDialogueRef.current = nextDialogue;
      const bounds = containerRef.current?.getBoundingClientRect() ?? event.currentTarget.getBoundingClientRect();
      if (!physicsRef.current.home) {
        physicsRef.current.home = {
          left: bounds.left - physicsRef.current.x,
          top: bounds.top - physicsRef.current.y,
          width: bounds.width,
          height: bounds.height,
        };
        setOrigin(physicsRef.current.home);
      }
      if (physicsRef.current.phase === "held") physicsRef.current.phase = "dragging";
      setIsPhysicsActive(true);
      setIsOpen(false);
      setIsDragging(true);
      showReaction(nextDialogue.pickup, 1800);
    }

    const physics = physicsRef.current;
    const home = physics.home;
    if (!home) return;
    const maxX = Math.max(8, window.innerWidth - 8 - home.width - home.left);
    const minX = Math.min(8 - home.left, maxX);
    const maxY = Math.max(8, window.innerHeight - 8 - home.height - home.top);
    const minY = Math.min(8 - home.top, maxY);
    const distanceScale = prefersReducedMotion ? 0.55 : 1;
    physics.x = Math.max(minX, Math.min(gesture.startOffsetX + rawX * distanceScale, maxX));
    physics.y = Math.max(minY, Math.min(gesture.startOffsetY + rawY * distanceScale, maxY));
    physics.rotation = Math.max(-0.45, Math.min(physics.vx * 0.0015, 0.45));
    applyPhysicsTransform();
  }

  function finishPointerGesture(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    if (!gesture.moved) {
      if (gesture.previousPhase === "flight" || gesture.previousPhase === "return") {
        physicsRef.current.phase = gesture.previousPhase;
        startPhysicsLoop();
      }
      if (event.type === "pointerup" && gesture.clickTarget?.isConnected) {
        suppressNextTriggerClick();
        gesture.clickTarget.click();
      }
      return;
    }

    suppressNextTriggerClick();
    if (event.type === "pointerup") {
      const dropTarget = getClickThroughTarget(event.clientX, event.clientY);
      if (dropTarget?.isConnected) dropTarget.click();
    }
    const releaseTime = performance.now();
    const sampleDelta = (releaseTime - gesture.lastTime) / 1000;
    if (
      Math.hypot(event.clientX - gesture.lastX, event.clientY - gesture.lastY) > 0.5 &&
      sampleDelta > 0 &&
      sampleDelta < 0.2
    ) {
      gesture.velocityX = (event.clientX - gesture.lastX) / sampleDelta;
      gesture.velocityY = (event.clientY - gesture.lastY) / sampleDelta;
    }
    const sampleAge = Math.max(0, releaseTime - gesture.lastTime);
    const freshness = Math.exp(-sampleAge / 70);
    const throwScale = prefersReducedMotion ? 0.32 : 1;
    const physics = physicsRef.current;
    physics.vx = Math.max(-1900, Math.min(gesture.velocityX * freshness * throwScale, 1900));
    physics.vy = Math.max(-1900, Math.min(gesture.velocityY * freshness * throwScale, 1900));
    physics.rotation = Math.max(-0.45, Math.min(physics.vx * 0.0015, 0.45));
    const speed = Math.hypot(physics.vx, physics.vy);
    physics.angularVelocity = Math.max(-9, Math.min((physics.vx * 0.005) + (physics.vy * 0.002), 9));
    physics.phase = "flight";
    physics.lastFrame = null;
    setIsDragging(false);
    physics.squash = Math.min(0.18, speed / 5000);
    if (speed > (prefersReducedMotion ? 280 : 340)) {
      showReaction(speed > (prefersReducedMotion ? 440 : 420) ? "AAAAAAAHHHHH!" : "WHEEE!");
    } else if (activeDialogueRef.current) {
      showReaction(activeDialogueRef.current.return, 1500);
    }
    applyPhysicsTransform();
    startPhysicsLoop();
  }

  function handleResize() {
    const physics = physicsRef.current;
    const container = containerRef.current;
    const trigger = triggerRef.current;
    if (!physics.home || !container || !trigger) return;
    const containerStyles = container.style.cssText;
    const triggerTransform = trigger.style.transform;
    container.style.cssText = "";
    trigger.style.transform = "none";
    const bounds = trigger.getBoundingClientRect();
    container.style.cssText = containerStyles;
    trigger.style.transform = triggerTransform;
    if (bounds.width === 0 || bounds.height === 0) return;
    physics.home = { left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height };
    setOrigin(physics.home);
    const maxX = Math.max(8, window.innerWidth - 8 - bounds.width - bounds.left);
    const minX = Math.min(8 - bounds.left, maxX);
    const maxY = Math.max(8, window.innerHeight - 8 - bounds.height - bounds.top);
    const minY = Math.min(8 - bounds.top, maxY);
    physics.x = Math.max(minX, Math.min(physics.x, maxX));
    physics.y = Math.max(minY, Math.min(physics.y, maxY));
    applyPhysicsTransform();
  }

  useEffect(() => {
    resizeHandlerRef.current = handleResize;
  });

  useEffect(() => {
    const resize = () => resizeHandlerRef.current();
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("orientationchange", resize);
    };
  }, []);

  const containerStyle: CSSProperties | undefined = isPhysicsActive && origin
    ? {
        position: "fixed",
        left: origin.left,
        top: origin.top,
        right: "auto",
        bottom: "auto",
        width: origin.width,
        height: origin.height,
        zIndex: 10000,
      }
    : undefined;

  return (
    <div
      className={`campusly-buddy${isOpen ? " campusly-buddy-open" : ""}${isPhysicsActive ? " campusly-buddy-moving" : ""}${isDragging ? " campusly-buddy-dragging" : ""}`}
      ref={containerRef}
      style={containerStyle}
    >
      {reaction && (
        <div
          className="campusly-buddy-reaction"
          role="status"
          aria-live="polite"
          ref={reactionRef}
        >
          {reaction}
        </div>
      )}
      <section
        className="campusly-buddy-card"
        id="campusly-buddy-card"
        aria-labelledby="campusly-buddy-title"
        hidden={!isOpen}
      >
        <div className="campusly-buddy-card-header">
          <p className="campusly-buddy-kicker">A NOTE FROM PIP</p>
          <button
            className="campusly-buddy-close"
            type="button"
            aria-label="Close Pip's tip"
            onClick={() => {
              setIsOpen(false);
              triggerRef.current?.focus();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <h2 id="campusly-buddy-title">{tip.title}</h2>
        <p className="campusly-buddy-message">{tip.message}</p>
        <Link className="campusly-buddy-action" href={tip.href} onClick={() => setIsOpen(false)}>
          {tip.action}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </section>
      <button
        type="button"
        ref={triggerRef}
        aria-label={isOpen ? "Close Pip's campus tip" : "Drag Pip for a ride or ask for a campus tip"}
        aria-expanded={isOpen}
        aria-controls="campusly-buddy-card"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerGesture}
        onPointerCancel={finishPointerGesture}
        onLostPointerCapture={finishPointerGesture}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          setIsOpen((open) => !open);
        }}
        className="campusly-buddy-trigger"
      >
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <defs>
            <radialGradient id="pip-body-gradient" cx="25" cy="19" r="48" gradientUnits="userSpaceOnUse">
              <stop stopColor="#9ce0b7" />
              <stop offset=".55" stopColor="#4a9b70" />
              <stop offset="1" stopColor="#20533d" />
            </radialGradient>
            <linearGradient id="pip-wing-gradient" x1="8" y1="22" x2="63" y2="47" gradientUnits="userSpaceOnUse">
              <stop stopColor="#c5efcf" />
              <stop offset=".55" stopColor="#79c28e" />
              <stop offset="1" stopColor="#34785b" />
            </linearGradient>
            <linearGradient id="pip-belly-gradient" x1="25" y1="32" x2="47" y2="57" gradientUnits="userSpaceOnUse">
              <stop stopColor="#fff9e9" />
              <stop offset="1" stopColor="#e7d8b8" />
            </linearGradient>
            <radialGradient id="pip-lantern-gradient" cx="32%" cy="24%" r="76%">
              <stop stopColor="#fff9b0" />
              <stop offset=".58" stopColor="#ffd66c" />
              <stop offset="1" stopColor="#e7963d" />
            </radialGradient>
            <radialGradient id="pip-aura-gradient">
              <stop stopColor="#d2ef9b" stopOpacity=".46" />
              <stop offset="1" stopColor="#d2ef9b" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse className="campusly-buddy-shadow" cx="36" cy="64" rx="13" ry="3" />
          <circle className="campusly-buddy-aura" cx="36" cy="37" r="29" />
          <ellipse className="campusly-buddy-orbit" cx="36" cy="38" rx="27" ry="12" transform="rotate(-24 36 38)" />
          <circle className="campusly-buddy-orbit-dot" cx="11" cy="27" r="2.4" />
          <g className="campusly-buddy-wings">
            <path className="campusly-buddy-wing campusly-buddy-wing-left" d="M22 34C14 23 8 22 8 29c0 8 6 15 16 16l5-5-7-6Z" />
            <path className="campusly-buddy-wing campusly-buddy-wing-right" d="M50 34c8-11 14-12 14-5 0 8-6 15-16 16l-5-5 7-6Z" />
          </g>
          <g className="campusly-buddy-body-layer">
            <path className="campusly-buddy-antenna" d="M36 19c0-4 2-6 5-8" />
            <circle className="campusly-buddy-lantern" cx="42" cy="9" r="4" />
            <ellipse className="campusly-buddy-body" cx="36" cy="39" rx="19" ry="22" />
            <ellipse className="campusly-buddy-belly" cx="36" cy="45" rx="11" ry="13" />
            <path className="campusly-buddy-gloss" d="M23 32c2-9 7-14 14-15-5 4-7 9-7 14-3-1-5-1-7 1Z" />
            <ellipse className="campusly-buddy-cheek" cx="25" cy="41" rx="3" ry="1.7" />
            <ellipse className="campusly-buddy-cheek" cx="47" cy="41" rx="3" ry="1.7" />
            <g className="campusly-buddy-eyes">
              <ellipse className="campusly-buddy-eye" cx="30" cy="36" rx="3.4" ry="4.1" />
              <ellipse className="campusly-buddy-eye" cx="42" cy="36" rx="3.4" ry="4.1" />
              <circle className="campusly-buddy-pupil" cx="30.6" cy="36.2" r="1.7" />
              <circle className="campusly-buddy-pupil" cx="42.6" cy="36.2" r="1.7" />
              <circle className="campusly-buddy-eye-glint" cx="31.2" cy="35.2" r=".75" />
              <circle className="campusly-buddy-eye-glint" cx="43.2" cy="35.2" r=".75" />
            </g>
            <path className="campusly-buddy-beak" d="m33 41 3 3 3-3-3-1.6-3 1.6Z" />
            <path className="campusly-buddy-feet" d="M30 59v3m12-3v3m-14 0h5m7 0h5" />
            <circle className="campusly-buddy-badge" cx="36" cy="52" r="3.2" />
            <path className="campusly-buddy-badge-mark" d="m36 49.8.65 1.5 1.6.1-1.25 1.05.4 1.55-1.4-.85-1.4.85.4-1.55-1.25-1.05 1.6-.1.65-1.5Z" />
          </g>
        </svg>
        <span className="visually-hidden">{isOpen ? "Close Pip's tip" : "Drag Pip for a ride or tap for a campus tip"}</span>
      </button>
    </div>
  );
}
