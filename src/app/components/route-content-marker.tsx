"use client";

import { useEffect } from "react";
import { recordRouteContentStage } from "./performance-metrics";

export function RouteContentMarker({
  route,
  feature,
  stage = "first-content",
}: {
  route: string;
  feature: string;
  stage?: "first-content" | "primary-complete";
}) {
  useEffect(() => {
    recordRouteContentStage(route, stage, feature);
  }, [feature, route, stage]);

  return null;
}
