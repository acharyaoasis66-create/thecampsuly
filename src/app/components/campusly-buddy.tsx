"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";

type BuddyTip = {
  title: string;
  message: string;
  action: string;
  href: string;
};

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
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tip = getBuddyTip(pathname);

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

  return (
    <div className="campusly-buddy" ref={containerRef}>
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
        className="campusly-buddy-trigger"
        type="button"
        ref={triggerRef}
        aria-label={isOpen ? "Close Pip, your Campusly buddy" : "Meet Pip, your Campusly buddy"}
        aria-expanded={isOpen}
        aria-controls="campusly-buddy-card"
        onClick={() => setIsOpen((open) => !open)}
      >
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <ellipse className="campusly-buddy-shadow" cx="32" cy="53" rx="18" ry="3.5" />
          <path
            className="campusly-buddy-body"
            d="M15 31c0-12 7-21 17-21 8 0 14 5 16 13l8 3c1 0 1 2 0 3l-8 3v5c0 11-7 18-17 18S15 47 15 37v-6Z"
          />
          <path className="campusly-buddy-belly" d="M25 35c1-5 5-8 10-8 4 0 7 2 9 6v5c0 7-5 12-11 12-7 0-11-5-11-12v-2l3-1Z" />
          <path className="campusly-buddy-wing" d="M17 31c5-4 11-2 14 3-2 7-7 10-14 8v-6c0-2 0-4 0-5Z" />
          <path className="campusly-buddy-cap" d="M19 18c4-7 11-10 19-8l5 8H19Z" />
          <path className="campusly-buddy-cap-brim" d="M17 18h29c2 0 3 1 3 2s-1 3-3 3H22c-3 0-5-2-5-5Z" />
          <circle className="campusly-buddy-eye" cx="41" cy="27" r="2.2" />
          <circle className="campusly-buddy-eye-glint" cx="41.7" cy="26.3" r=".65" />
          <path className="campusly-buddy-beak" d="m49 27 7 2-7 3v-5Z" />
          <path className="campusly-buddy-feet" d="M25 55v2m11-2v2" />
          <path className="campusly-buddy-satchel" d="M43 40c5 1 8 4 8 9v3h-8v-6c0-2-1-4-3-5l3-1Z" />
          <path className="campusly-buddy-satchel-mark" d="M45 47h4" />
        </svg>
        <span className="visually-hidden">{isOpen ? "Close Pip's tip" : "Open Pip's campus tip"}</span>
      </button>
    </div>
  );
}
