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
  const [isReturning, setIsReturning] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [origin, setOrigin] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [dialogue, setDialogue] = useState<BuddyRideDialogue | null>(null);
  const [reactionPhase, setReactionPhase] = useState<"pickup" | "return" | null>(null);
  const [reactionPosition, setReactionPosition] = useState<{ left: number; top: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    bounds: { left: number; top: number; right: number; bottom: number; width: number; height: number };
    clickTarget: HTMLElement | null;
    moved: boolean;
  } | null>(null);
  const dialogueIndexRef = useRef(0);
  const suppressClickRef = useRef(false);
  const returnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tip = getBuddyTip(pathname);

  useEffect(() => {
    return () => {
      if (returnTimerRef.current) clearTimeout(returnTimerRef.current);
    };
  }, []);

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

  function getReactionPosition(left: number, top: number, width: number, height: number) {
    const bubbleWidth = Math.min(240, window.innerWidth - 24);
    const bubbleHeight = 42;
    const preferredTop = top - 52;
    return {
      left: Math.max(12, Math.min(left + width / 2 - bubbleWidth / 2, window.innerWidth - bubbleWidth - 12)),
      top: Math.max(
        12,
        Math.min(preferredTop >= 12 ? preferredTop : top + height + 8, window.innerHeight - bubbleHeight - 12),
      ),
    };
  }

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
    const bounds = event.currentTarget.getBoundingClientRect();
    gestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      bounds: {
        left: bounds.left,
        top: bounds.top,
        right: bounds.right,
        bottom: bounds.bottom,
        width: bounds.width,
        height: bounds.height,
      },
      clickTarget: isOpen ? null : getClickThroughTarget(event.clientX, event.clientY),
      moved: false,
    };
    if (returnTimerRef.current) clearTimeout(returnTimerRef.current);
    setIsReturning(false);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const rawX = event.clientX - gesture.startX;
    const rawY = event.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(rawX, rawY) < 6) return;

    if (!gesture.moved) {
      gesture.moved = true;
      const nextDialogue = buddyRideDialogues[dialogueIndexRef.current % buddyRideDialogues.length];
      dialogueIndexRef.current += 1;
      setOrigin({
        left: gesture.bounds.left,
        top: gesture.bounds.top,
        width: gesture.bounds.width,
        height: gesture.bounds.height,
      });
      setIsOpen(false);
      setIsDragging(true);
      setDialogue(nextDialogue);
      setReactionPhase("pickup");
    }

    const x = Math.max(
      8 - gesture.bounds.left,
      Math.min(rawX, window.innerWidth - 8 - gesture.bounds.right),
    );
    const y = Math.max(
      8 - gesture.bounds.top,
      Math.min(rawY, window.innerHeight - 8 - gesture.bounds.bottom),
    );
    setDragOffset({ x, y });
    setReactionPosition(getReactionPosition(
      gesture.bounds.left + x,
      gesture.bounds.top + y,
      gesture.bounds.width,
      gesture.bounds.height,
    ));
  }

  function finishPointerGesture(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    if (!gesture.moved) {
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
    setIsDragging(false);
    setIsReturning(true);
    setReactionPhase("return");
    returnTimerRef.current = setTimeout(() => {
      setIsReturning(false);
      setDragOffset({ x: 0, y: 0 });
      setDialogue(null);
      setReactionPhase(null);
      setReactionPosition(null);
      setOrigin(null);
      returnTimerRef.current = null;
    }, 680);
  }

  const containerStyle: CSSProperties | undefined = (isDragging || isReturning) && origin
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
  const triggerStyle: CSSProperties & { "--pip-return-x"?: string; "--pip-return-y"?: string } = {};
  if (isDragging) {
    triggerStyle.transform = `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) scale(1.12) rotate(-8deg)`;
  } else if (isReturning) {
    triggerStyle["--pip-return-x"] = `${dragOffset.x}px`;
    triggerStyle["--pip-return-y"] = `${dragOffset.y}px`;
  }

  return (
    <div
      className={`campusly-buddy${isOpen ? " campusly-buddy-open" : ""}${isDragging ? " campusly-buddy-dragging" : ""}`}
      ref={containerRef}
      style={containerStyle}
    >
      {dialogue && reactionPhase && reactionPosition && (
        <div
          className={`campusly-buddy-reaction${isReturning ? " campusly-buddy-reaction-returning" : ""}`}
          role="status"
          aria-live="polite"
          style={{ left: reactionPosition.left, top: reactionPosition.top }}
        >
          {dialogue[reactionPhase]}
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
        className={`campusly-buddy-trigger${isReturning ? " campusly-buddy-returning" : ""}`}
        style={triggerStyle}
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
