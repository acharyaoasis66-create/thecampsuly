"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent as ReactFormEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import {
  Compass,
  GraduationCap,
  Home,
  MessageCircle,
  Bell,
  BriefcaseBusiness,
  UsersRound,
  UserRound,
  LogOut,
  Search,
} from "lucide-react";
import { signOut } from "../actions";
import { Avatar } from "./avatar";
import { CampuslyBuddy } from "./campusly-buddy";
import { PostComposer } from "./post-composer";
import {
  beginRouteNavigation,
  cancelRouteNavigation,
  completeRouteContent,
  observeClientPerformance,
  recordCachedRouteShown,
} from "./performance-metrics";
import { ThemeToggle } from "./theme-toggle";

type ActivePage = "home" | "explore" | "communities" | "study" | "opportunities" | "messages" | "notifications" | "profile" | null;
type ShellProfile = {
  id: string;
  username: string;
  full_name: string;
  institution_name: string | null;
  course: string | null;
  avatar_url: string | null;
  is_public: boolean;
};

export interface AppShellProps {
  profile: ShellProfile;
  active: ActivePage;
  children: ReactNode;
  context?: ReactNode;
}

type ShellContextEntry = {
  token: object;
  href: string;
  node: ReactNode;
};

type CachedRouteNode = {
  fromHref: string;
  href: string;
  node: ReactNode;
  userId: string;
};

type CachedRouteEntry = {
  expiresAt: number;
  node: ReactNode;
};

type ShellOutlet = {
  register: (node: ReactNode | null, href: string) => () => void;
};

function routeHref(pathname: string, search: string) {
  const params = new URLSearchParams(search);
  params.sort();
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ""}`;
}

const ShellOutletContext = createContext<ShellOutlet | null>(null);

function getActivePage(pathname: string, username: string): ActivePage {
  if (pathname === "/home" || pathname.startsWith("/home/")) return "home";
  if (pathname === "/explore" || pathname.startsWith("/explore/")) return "explore";
  if (pathname === "/communities" || pathname.startsWith("/communities/")) return "communities";
  if (pathname === "/study" || pathname.startsWith("/study/")) return "study";
  if (pathname === "/opportunities" || pathname.startsWith("/opportunities/")) return "opportunities";
  if (pathname === "/messages" || pathname.startsWith("/messages/")) return "messages";
  if (pathname === "/notifications" || pathname.startsWith("/notifications/")) return "notifications";
  if (pathname === `/profile/${username}`) return "profile";
  return null;
}

function getNavigationLabel(pathname: string) {
  const section = pathname.split("/").filter(Boolean)[0];
  return ({
    home: "Home",
    explore: "Explore",
    communities: "Communities",
    study: "Study",
    opportunities: "Opportunities",
    messages: "Messages",
    notifications: "Notifications",
    profile: "Profile",
    post: "Post",
  } as Record<string, string>)[section ?? ""] ?? "page";
}

export function AppShell({
  profile,
  children,
  context,
}: AppShellProps) {
  const nestedOutlet = useContext(ShellOutletContext);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const currentHref = routeHref(pathname, search);
  const [contextEntry, setContextEntry] = useState<ShellContextEntry | null>(null);
  const [pendingRoute, setPendingRoute] = useState<{ href: string; label: string } | null>(null);
  const [instantRoute, setInstantRoute] = useState<CachedRouteNode | null>(null);
  const routeCacheRef = useRef<{ userId: string; entries: Map<string, CachedRouteEntry> }>({
    userId: profile.id,
    entries: new Map(),
  });
  const outlet = useMemo<ShellOutlet>(() => ({
    register(node, href) {
      if (!node) return () => undefined;
      const token = {};
      setContextEntry({ token, href, node });
      return () => setContextEntry((current) => current?.token === token ? null : current);
    },
  }), []);
  const active = getActivePage(pathname, profile.username);
  const cachedRouteActive = instantRoute?.userId === profile.id
    && pendingRoute?.href === instantRoute.href
    && (
      currentHref === instantRoute.fromHref
      || (currentHref === instantRoute.href && contextEntry?.href !== currentHref)
    );
  const activeContext = !cachedRouteActive && contextEntry?.href === currentHref ? contextEntry.node : null;
  const activePendingRoute = pendingRoute?.href === currentHref ? null : pendingRoute;
  const navigationPending = Boolean(activePendingRoute || cachedRouteActive);
  const pendingActive = activePendingRoute ? getActivePage(activePendingRoute.href, profile.username) : null;
  const visibleActive = pendingActive ?? active;
  const handleNavigation = (event: ReactMouseEvent<HTMLElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest("a[href]");
    if (!(anchor instanceof HTMLAnchorElement) || anchor.target || anchor.hasAttribute("download")) return;
    const destination = new URL(anchor.href);
    const destinationHref = routeHref(destination.pathname, destination.search);
    if (destination.origin !== window.location.origin || destinationHref === currentHref) return;
    beginRouteNavigation(destination.pathname, destination.search);
    if (routeCacheRef.current.userId !== profile.id) {
      routeCacheRef.current = { userId: profile.id, entries: new Map() };
    }
    const cachedEntry = routeCacheRef.current.entries.get(destinationHref);
    if (cachedEntry && cachedEntry.expiresAt <= Date.now()) {
      routeCacheRef.current.entries.delete(destinationHref);
    }
    const cachedNode = cachedEntry && cachedEntry.expiresAt > Date.now() ? cachedEntry.node : null;
    setInstantRoute(cachedNode
      ? { fromHref: currentHref, href: destinationHref, node: cachedNode, userId: profile.id }
      : null);
    if (cachedNode) recordCachedRouteShown(destination.pathname, destination.search);
    setPendingRoute({
      href: destinationHref,
      label: getNavigationLabel(destination.pathname),
    });
  };

  const handleFormNavigation = (event: ReactFormEvent<HTMLElement>) => {
    if (!(event.target instanceof HTMLFormElement) || event.target.method.toLowerCase() !== "get") return;
    const form = event.target;
    const destination = new URL(form.action, window.location.origin);
    if (destination.origin !== window.location.origin) return;
    const query = new URLSearchParams(destination.search);
    new FormData(form).forEach((value, key) => {
      if (typeof value === "string") query.append(key, value);
    });
    const queryString = query.toString();
    const destinationHref = routeHref(destination.pathname, queryString);
    if (destinationHref === currentHref) return;
    setPendingRoute({
      href: destinationHref,
      label: getNavigationLabel(destination.pathname),
    });
  };

  useEffect(() => {
    let cache = routeCacheRef.current;
    if (cache.userId !== profile.id) cache = { userId: profile.id, entries: new Map() };
    if (contextEntry?.href !== currentHref) {
      routeCacheRef.current = cache;
      return;
    }
    cache.entries.delete(currentHref);
    cache.entries.set(currentHref, { node: children, expiresAt: Date.now() + 5 * 60_000 });
    while (cache.entries.size > 6) {
      const oldest = cache.entries.keys().next().value;
      if (oldest === undefined) break;
      cache.entries.delete(oldest);
    }
    routeCacheRef.current = cache;
  }, [children, contextEntry, currentHref, profile.id]);

  useEffect(() => {
    if (!navigationPending) return;
    const timeout = window.setTimeout(() => {
      cancelRouteNavigation();
      setPendingRoute(null);
      setInstantRoute(null);
    }, 8000);
    return () => window.clearTimeout(timeout);
  }, [navigationPending]);

  useEffect(() => {
    const clearPendingNavigation = () => {
      cancelRouteNavigation();
      setPendingRoute(null);
      setInstantRoute(null);
    };
    window.addEventListener("popstate", clearPendingNavigation);
    return () => window.removeEventListener("popstate", clearPendingNavigation);
  }, []);

  useEffect(() => {
    if (!nestedOutlet) return;
    const unregister = nestedOutlet.register(context ?? null, currentHref);
    completeRouteContent(pathname, search);
    return unregister;
  }, [context, currentHref, nestedOutlet, pathname, search]);

  useEffect(() => {
    if (nestedOutlet) return;
    return observeClientPerformance();
  }, [nestedOutlet]);

  if (nestedOutlet) return <>{children}</>;

  const actualItems = [
    { label: "Home", href: "/home", icon: Home, key: "home" as const },
    { label: "Explore", href: "/explore", icon: Compass, key: "explore" as const },
    { label: "Communities", href: "/communities", icon: UsersRound, key: "communities" as const },
    { label: "Study", href: "/study", icon: GraduationCap, key: "study" as const },
    { label: "Opportunities", href: "/opportunities", icon: BriefcaseBusiness, key: "opportunities" as const },
    { label: "Messages", href: "/messages", icon: MessageCircle, key: "messages" as const },
    { label: "Notifications", href: "/notifications", icon: Bell, key: "notifications" as const },
    { label: "Profile", href: `/profile/${profile.username}`, icon: UserRound, key: "profile" as const },
  ];
  const visibleChildren = cachedRouteActive ? instantRoute.node : children;
  const visiblePathname = cachedRouteActive
    ? instantRoute.href.split("?")[0] ?? pathname
    : pathname;

  return (
    <ShellOutletContext.Provider value={outlet}>
      <main
        className="app-shell"
        data-page={visiblePathname}
        data-route={pathname.startsWith("/messages/")
          ? "message-thread"
          : pathname === "/messages" ? "messages-inbox" : undefined}
        data-navigating={activePendingRoute ? "true" : undefined}
        onClickCapture={handleNavigation}
        onSubmitCapture={handleFormNavigation}
      >
        <aside className="app-rail">
          <Link className="wordmark" href="/" aria-label="Campusly home">campusly<span>.</span></Link>
          <p className="rail-caption">YOUR CAMPUS, TOGETHER</p>
          <nav className="app-navigation" aria-label="Main navigation">
            {actualItems.map(({ label, href, icon: Icon, key }) => (
              <Link
                className={`nav-item${visibleActive === key ? " nav-active" : ""}${pendingActive === key ? " nav-pending" : ""}`}
                href={href}
                key={label}
                prefetch={key === "home" || key === "explore" || key === "messages" || key === "notifications" || key === "profile"}
                aria-current={visibleActive === key ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              </Link>
            ))}
          </nav>
          <PostComposer userId={profile.id} isPublic={profile.is_public} />
          <div className="rail-bottom">
            <ThemeToggle />
            <Link className="profile-link" href={`/profile/${profile.username}`} aria-label={`View profile, ${profile.full_name}`}>
              <Avatar name={profile.full_name} src={profile.avatar_url} size="small" />
              <span><strong>{profile.full_name}</strong><small>@{profile.username}</small></span>
            </Link>
            <form action={signOut}>
              <button className="quiet-button" type="submit"><LogOut size={16} /> Log out</button>
            </form>
          </div>
        </aside>
        <CampuslyBuddy pathname={pathname} />
        <section className="feed-column">
          <header className="mobile-app-header">
            <Link className="mobile-search" href="/explore" aria-label="Search students and posts">
              <Search size={18} strokeWidth={1.8} />
            </Link>
            <Link className="mobile-search" href="/notifications" aria-label="Notifications">
              <Bell size={18} strokeWidth={1.8} />
            </Link>
            <Link className="mobile-search" href="/messages" aria-label="Messages">
              <MessageCircle size={18} strokeWidth={1.8} />
            </Link>
            <ThemeToggle />
            <form action={signOut}>
              <button className="quiet-button" type="submit"><LogOut size={16} /> Log out</button>
            </form>
          </header>
          <div className="campusly-page-stage" key={visiblePathname}>
            {visibleChildren}
          </div>
        </section>
        <aside className="context-rail">
          <div className="campusly-aside-stage" key={pathname}>{activeContext}</div>
        </aside>
        <nav className="mobile-navigation" aria-label="Mobile navigation">
          <Link className={`mobile-nav-item${visibleActive === "home" ? " mobile-nav-active" : ""}`} href="/home" aria-current={visibleActive === "home" ? "page" : undefined}>
            <Home size={18} /><span>Home</span>
          </Link>
          <Link className={`mobile-nav-item${visibleActive === "explore" ? " mobile-nav-active" : ""}`} href="/explore" aria-current={visibleActive === "explore" ? "page" : undefined}>
            <Compass size={18} /><span>Explore</span>
          </Link>
          <Link className={`mobile-nav-item${visibleActive === "study" ? " mobile-nav-active" : ""}`} href="/study" aria-current={visibleActive === "study" ? "page" : undefined}>
            <GraduationCap size={18} /><span>Study</span>
          </Link>
          <Link className={`mobile-nav-item${visibleActive === "opportunities" ? " mobile-nav-active" : ""}`} href="/opportunities" aria-current={visibleActive === "opportunities" ? "page" : undefined}>
            <BriefcaseBusiness size={18} /><span>Opportunities</span>
          </Link>
          <Link className={`mobile-nav-item${visibleActive === "profile" ? " mobile-nav-active" : ""}`} href={`/profile/${profile.username}`} aria-current={visibleActive === "profile" ? "page" : undefined}>
            <UserRound size={18} /><span>Profile</span>
          </Link>
        </nav>
        {activePendingRoute && (
          <div className="navigation-feedback" role="status" aria-live="polite">
            Opening {activePendingRoute.label}
          </div>
        )}
      </main>
    </ShellOutletContext.Provider>
  );
}
