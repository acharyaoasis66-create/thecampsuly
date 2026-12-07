import "server-only";

export type QueryDependency = "sequential" | "parallel";

export async function measureServerOperation<T>(
  route: string,
  operation: string,
  dependency: QueryDependency,
  run: () => PromiseLike<T>,
  hasError: (result: T) => boolean = () => false,
): Promise<T> {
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
    console.info("[campusly-performance]", JSON.stringify({
      side: "server",
      route,
      operation,
      dependency,
      durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
      outcome,
    }));
  }
}
