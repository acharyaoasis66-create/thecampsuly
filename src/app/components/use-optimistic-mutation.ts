"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type OptimisticMutationResult<T> = {
  error?: string;
  value?: T;
};

type Options<T> = {
  onChange?: (value: T, previous: T) => void;
  onError?: (error: string, value: T) => void;
  onClearError?: () => void;
};

const noFailedValue = Symbol("no-failed-value");

export function useOptimisticMutation<T>(
  initialValue: T,
  persist: (value: T) => Promise<OptimisticMutationResult<T>>,
  options: Options<T> = {},
) {
  const [value, setValue] = useState(initialValue);
  const [pending, setPending] = useState(false);
  const valueRef = useRef(initialValue);
  const confirmedRef = useRef(initialValue);
  const targetRef = useRef(initialValue);
  const failedTargetRef = useRef<T | typeof noFailedValue>(noFailedValue);
  const versionRef = useRef(0);
  const runningRef = useRef(false);
  const mountedRef = useRef(true);
  const persistRef = useRef(persist);
  const optionsRef = useRef(options);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    persistRef.current = persist;
    optionsRef.current = options;
  });

  const publish = useCallback((next: T) => {
    const previous = valueRef.current;
    valueRef.current = next;
    if (mountedRef.current) setValue(next);
    if (mountedRef.current && !Object.is(previous, next)) optionsRef.current.onChange?.(next, previous);
  }, []);

  const drain = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    if (mountedRef.current) setPending(true);
    try {
      while (true) {
        const requestVersion = versionRef.current;
        const requestedValue = targetRef.current;
        let result: OptimisticMutationResult<T>;
        try {
          result = await persistRef.current(requestedValue);
        } catch (error) {
          result = {
            error: error instanceof Error ? error.message : "The change could not be saved.",
          };
        }

        if (result.error) {
          if (requestVersion === versionRef.current) {
            failedTargetRef.current = requestedValue;
            publish(confirmedRef.current);
            if (mountedRef.current) optionsRef.current.onError?.(result.error, requestedValue);
          }
        } else {
          const confirmedValue = Object.prototype.hasOwnProperty.call(result, "value")
            ? result.value as T
            : requestedValue;
          confirmedRef.current = confirmedValue;
          failedTargetRef.current = noFailedValue;
          if (requestVersion === versionRef.current) {
            publish(confirmedValue);
            if (mountedRef.current) optionsRef.current.onClearError?.();
          }
        }

        if (requestVersion === versionRef.current) break;
      }
    } finally {
      runningRef.current = false;
      if (mountedRef.current) setPending(false);
    }
  }, [publish]);

  const update = useCallback((next: T | ((current: T) => T)) => {
    const resolved = typeof next === "function"
      ? (next as (current: T) => T)(valueRef.current)
      : next;
    targetRef.current = resolved;
    failedTargetRef.current = noFailedValue;
    versionRef.current += 1;
    publish(resolved);
    if (mountedRef.current) optionsRef.current.onClearError?.();
    void drain();
    return resolved;
  }, [drain, publish]);

  const retry = useCallback(() => {
    if (failedTargetRef.current === noFailedValue || runningRef.current) return;
    const target = failedTargetRef.current;
    failedTargetRef.current = noFailedValue;
    targetRef.current = target;
    versionRef.current += 1;
    publish(target);
    if (mountedRef.current) optionsRef.current.onClearError?.();
    void drain();
  }, [drain, publish]);

  return { value, pending, update, retry };
}
