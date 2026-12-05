"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type FormEvent as ReactFormEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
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
  pathname: string;
  node: ReactNode;
};

type ShellOutlet = {
  register: (node: ReactNode | null, pathname: string) => () => void;
};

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

function NavigationLoadingPreview() {
  return (
    <section className="route-loading navigation-route-loading" aria-hidden="true">
      <header className="route-loading-heading">
        <div className="route-loading-title">
          <span className="loading-placeholder route-loading-kicker" />
          <span className="loading-placeholder route-loading-headline" />
        </div>
        <span className="loading-placeholder route-loading-meta" />
      </header>
      <div className="route-loading-tabs">
        <span className="loading-placeholder" />
        <span className="loading-placeholder" />
        <span className="loading-placeholder" />
      </div>
      <div className="route-loading-posts">
        {[0, 1, 2].map((item) => (
          <article className="route-loading-post" key={item}>
            <span className="loading-placeholder route-loading-avatar" />
            <div className="route-loading-copy">
              <span className="loading-placeholder route-loading-author" />
              <span className="loading-placeholder route-loading-line" />
              <span className="loading-placeholder route-loading-line route-loading-line-short" />
              <span className="loading-placeholder route-loading-actions" />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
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
  const currentHref = `${pathname}${search ? `?${search}` : ""}`;
  const [contextEntry, setContextEntry] = useState<ShellContextEntry | null>(null);
  const [pendingRoute, setPendingRoute] = useState<{ href: string; label: string } | null>(null);
  const outlet = useMemo<ShellOutlet>(() => ({
    register(node, route) {
      if (!node) return () => undefined;
      const token = {};
      setContextEntry({ token, pathname: route, node });
      return () => setContextEntry((current) => current?.token === token ? null : current);
    },
  }), []);
  const active = getActivePage(pathname, profile.username);
  const activeContext = contextEntry?.pathname === pathname ? contextEntry.node : null;
  const activePendingRoute = pendingRoute?.href === currentHref ? null : pendingRoute;
  const pendingActive = activePendingRoute ? getActivePage(activePendingRoute.href, profile.username) : null;
  const visibleActive = pendingActive ?? active;
  const handleNavigation = (event: ReactMouseEvent<HTMLElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest("a[href]");
    if (!(anchor instanceof HTMLAnchorElement) || anchor.target || anchor.hasAttribute("download")) return;
    const destination = new URL(anchor.href);
    const destinationHref = `${destination.pathname}${destination.search}`;
    if (destination.origin !== window.location.origin || destinationHref === currentHref) return;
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
    const destinationHref = `${destination.pathname}${queryString ? `?${queryString}` : ""}`;
    if (destinationHref === currentHref) return;
    setPendingRoute({
      href: destinationHref,
      label: getNavigationLabel(destination.pathname),
    });
  };

  useEffect(() => {
    if (!activePendingRoute) return;
    const timeout = window.setTimeout(() => setPendingRoute(null), 8000);
    return () => window.clearTimeout(timeout);
  }, [activePendingRoute]);

  useEffect(() => {
    if (!nestedOutlet) return;
    return nestedOutlet.register(context ?? null, pathname);
  }, [context, nestedOutlet, pathname]);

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

  return (
    <ShellOutletContext.Provider value={outlet}>
      <main
        className="app-shell"
        data-page={pathname}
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
        <CampuslyBuddy pathname={pathname} key={pathname} />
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
          <div className="campusly-page-stage" key={pathname} aria-busy={activePendingRoute ? true : undefined}>
            {activePendingRoute ? <NavigationLoadingPreview /> : children}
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
