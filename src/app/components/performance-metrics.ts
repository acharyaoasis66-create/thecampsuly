type NavigationMeasurement = {
  sequence: number;
  route: string;
  visit: "first-visit" | "repeat-visit";
  startedAt: number;
  startMark: string;
  pathname: string;
  search: string;
  recordedStages: Set<string>;
};

const visitedRoutes = new Set<string>();
let activeNavigation: NavigationMeasurement | null = null;
let latestNavigation: NavigationMeasurement | null = null;
let navigationSequence = 0;
let interactionSequence = 0;
const recentMeasures: string[] = [];

function recordMeasure(name: string, options: PerformanceMeasureOptions) {
  performance.measure(name, options);
  recentMeasures.push(name);
  if (recentMeasures.length > 100) {
    const expired = recentMeasures.shift();
    if (expired) {
      performance.clearMeasures(expired);
      performance.clearMarks(expired);
    }
  }
}

function routeLabel(pathname: string, search: string) {
  if (pathname === "/home") {
    const mode = new URLSearchParams(search).get("feed");
    return mode === "following" || mode === "campus" ? mode : "home";
  }
  if (pathname.startsWith("/messages/")) return "message-thread";
  if (pathname === "/messages") return "messages-inbox";
  if (pathname.startsWith("/profile/")) return "profile";
  if (pathname.startsWith("/communities")) return "communities";
  if (pathname.startsWith("/study")) return "study";
  if (pathname.startsWith("/opportunities")) return "opportunities";
  if (pathname.startsWith("/post/")) return "post";
  if (pathname === "/explore") return "explore";
  if (pathname === "/notifications") return "notifications";
  return "other";
}

function markAndMeasure(name: string, startMark: string, detail?: object) {
  performance.mark(name);
  recordMeasure(name, {
    start: startMark,
    end: name,
    detail,
  });
}

export function recordOptimisticFeedback(feature: string) {
  const sequence = ++interactionSequence;
  const startMark = `campusly:interaction:${sequence}:${feature}:optimistic`;
  const visibleMark = `campusly:interaction:${sequence}:${feature}:visible`;
  performance.mark(startMark);
  requestAnimationFrame(() => {
    markAndMeasure(visibleMark, startMark);
    performance.clearMarks(startMark);
    performance.clearMarks(visibleMark);
  });
}

export async function measureClientOperation<T>(
  feature: string,
  operation: string,
  run: () => PromiseLike<T>,
  hasError: (result: T) => boolean = () => false,
): Promise<T> {
  const sequence = ++interactionSequence;
  const name = `campusly:interaction:${sequence}:${feature}:${operation}:server-confirmation`;
  const startedAt = performance.now();
  let outcome: "success" | "failure" = "success";

  try {
    const result = await run();
    if (hasError(result)) outcome = "failure";
    return result;
  } catch (error) {
    outcome = "failure";
    throw error;
  } finally {
    recordMeasure(name, {
      start: startedAt,
      end: performance.now(),
      detail: { outcome },
    });
  }
}

export function beginRouteNavigation(pathname: string, search: string) {
  if (activeNavigation) performance.clearMarks(activeNavigation.startMark);
  const route = routeLabel(pathname, search);
  const visit = visitedRoutes.has(route) ? "repeat-visit" : "first-visit";
  const sequence = ++navigationSequence;
  const startMark = `campusly:navigation:${sequence}:${route}:${visit}:start`;
  performance.mark(startMark);
  const shellMark = `campusly:navigation:${sequence}:${route}:persistent-shell`;
  performance.mark(shellMark);
  recordMeasure(shellMark, {
    start: startMark,
    end: shellMark,
    detail: { alreadyMounted: true },
  });
  activeNavigation = {
    sequence,
    route,
    visit,
    startedAt: performance.now(),
    startMark,
    pathname,
    search,
    recordedStages: new Set(),
  };
  latestNavigation = activeNavigation;

  requestAnimationFrame(() => {
    if (activeNavigation?.startMark !== startMark) return;
    markAndMeasure(`campusly:navigation:${sequence}:${route}:immediate-feedback`, startMark);
  });
}

export function recordRouteContentStage(
  route: string,
  stage: "first-content" | "primary-complete",
  feature: string,
  outcome: "success" | "failure" = "success",
) {
  const navigation = latestNavigation;
  if (
    !navigation
    || navigation.route !== route
    || performance.now() - navigation.startedAt > 30_000
  ) return;
  const stageKey = `${stage}:${feature}`;
  if (navigation.recordedStages.has(stageKey)) return;
  navigation.recordedStages.add(stageKey);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (latestNavigation !== navigation) return;
    const name = `campusly:navigation:${navigation.sequence}:${route}:${stage}:${feature}`;
    performance.mark(name);
    recordMeasure(name, {
      start: navigation.startedAt,
      end: name,
      detail: { visit: navigation.visit, outcome },
    });
  }));
}

export function recordCachedRouteShown(pathname: string, search: string) {
  const navigation = activeNavigation;
  if (!navigation || navigation.route !== routeLabel(pathname, search)) return;
  const sequence = navigationSequence;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (activeNavigation !== navigation) return;
    markAndMeasure(
      `campusly:navigation:${sequence}:${navigation.route}:cached-content-visible`,
      navigation.startMark,
      { visit: navigation.visit, source: "in-memory-route-cache" },
    );
  }));
}

function measureRouteResponseWindow(navigation: NavigationMeasurement, sequence: number, endMark: string) {
  const expectedSearch = new URLSearchParams(navigation.search);
  expectedSearch.sort();
  const requests = performance.getEntriesByType("resource").filter(
    (entry): entry is PerformanceResourceTiming => {
    if (entry.startTime < navigation.startedAt - 10_000 || entry.startTime > performance.now()) return false;
    if (!("transferSize" in entry)) return false;
    try {
      const requestUrl = new URL(entry.name);
      if (requestUrl.origin !== location.origin || requestUrl.pathname !== navigation.pathname) return false;
      const requestSearch = new URLSearchParams(requestUrl.search);
      requestSearch.delete("_rsc");
      requestSearch.sort();
      return requestSearch.toString() === expectedSearch.toString() && requestUrl.searchParams.has("_rsc");
    } catch {
      return false;
    }
  });
  const beforeInitiation = requests.filter((entry) => entry.startTime < navigation.startedAt);
  const afterInitiation = requests.filter((entry) => entry.startTime >= navigation.startedAt);
  recordMeasure(`campusly:navigation:${sequence}:${navigation.route}:rsc-window`, {
    start: navigation.startMark,
    end: endMark,
    detail: {
      requestCount: requests.length,
      requestsStartedBeforeNavigation: beforeInitiation.length,
      requestsStartedAfterNavigation: afterInitiation.length,
      requests: requests.map((entry) => ({
        durationMs: Math.round(entry.duration * 100) / 100,
        startOffsetMs: Math.round((entry.startTime - navigation.startedAt) * 100) / 100,
        transferBytes: entry.transferSize,
        encodedBytes: entry.encodedBodySize,
        decodedBytes: entry.decodedBodySize,
        initiatorType: entry.initiatorType,
      })),
      summedRequestDurationMs: Math.round(requests.reduce((sum, entry) => sum + entry.duration, 0) * 100) / 100,
      reportedTransferBytes: requests.reduce((sum, entry) => sum + entry.transferSize, 0),
      zeroTransferCount: requests.filter((entry) => entry.transferSize === 0).length,
    },
  });
}

export function completeRouteContent(pathname: string, search: string) {
  const route = routeLabel(pathname, search);
  const navigation = activeNavigation?.route === route ? activeNavigation : null;
  visitedRoutes.add(route);

  if (!navigation) {
    if (visitedRoutes.size === 1) {
      const navEntry = performance.getEntriesByType("navigation")[0];
      const start = navEntry?.startTime ?? 0;
      recordMeasure(`campusly:route:${route}:initial-client-commit`, {
        start,
        end: performance.now(),
      });
    }
    return;
  }

  const sequence = navigationSequence;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (activeNavigation !== navigation) return;
    const contentMark = `campusly:navigation:${sequence}:${route}:content-visible`;
    markAndMeasure(contentMark, navigation.startMark, { visit: navigation.visit });
    measureRouteResponseWindow(navigation, sequence, contentMark);
    performance.clearMarks(navigation.startMark);
    performance.clearMarks(contentMark);
    activeNavigation = null;
  }));
}

export function cancelRouteNavigation() {
  if (activeNavigation) performance.clearMarks(activeNavigation.startMark);
  activeNavigation = null;
  latestNavigation = null;
}

export function observeClientPerformance() {
  const observers: PerformanceObserver[] = [];
  const supported = PerformanceObserver.supportedEntryTypes;

  if (supported.includes("largest-contentful-paint")) {
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        recordMeasure("campusly:page:lcp", {
          start: 0,
          end: entry.startTime,
          detail: { startTimeMs: Math.round(entry.startTime * 100) / 100 },
        });
      }
    });
    observer.observe({ type: "largest-contentful-paint", buffered: true });
    observers.push(observer);
  }

  if (supported.includes("longtask")) {
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        recordMeasure("campusly:client:long-task", {
          start: entry.startTime,
          end: entry.startTime + entry.duration,
          detail: { durationMs: Math.round(entry.duration * 100) / 100 },
        });
      }
    });
    observer.observe({ type: "longtask", buffered: true });
    observers.push(observer);
  }

  return () => observers.forEach((observer) => observer.disconnect());
}

export async function measurePrimaryFeedImageDecode(image: HTMLImageElement) {
  const startedAt = performance.now();
  let decodeSucceeded = true;
  try {
    await image.decode();
  } catch {
    decodeSucceeded = false;
  }
  const resource = performance.getEntriesByType("resource").find(
    (entry): entry is PerformanceResourceTiming => (
      "transferSize" in entry && entry.name === image.currentSrc
    ),
  );
  const endedAt = performance.now();
  recordMeasure("campusly:feed:first-image-decode", {
    start: startedAt,
    end: endedAt,
    detail: {
      decodeDurationMs: Math.round((endedAt - startedAt) * 100) / 100,
      transferBytes: resource?.transferSize ?? 0,
      encodedBytes: resource?.encodedBodySize ?? 0,
      decodedBytes: resource?.decodedBodySize ?? 0,
      resourceTimingAvailable: Boolean(resource?.transferSize),
      decodeSucceeded,
    },
  });
}
