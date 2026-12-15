import { useEffect, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";

const COUNT_UP_MS = 900;

/** Fast start, gentle landing. */
function easeOutCubic(progress: number) {
  return 1 - (1 - progress) ** 3;
}

/**
 * A number that counts up from zero to `target` once it is known, for stat
 * tiles. Reduced motion shows the final value at once.
 */
export function useCountUp(target: number | null) {
  const reduceMotion = useReducedMotion();
  const [displayed, setDisplayed] = useState(0);

  useEffect(() => {
    if (target === null || reduceMotion) {
      return;
    }

    const startedAt = Date.now();

    let frame = requestAnimationFrame(function step() {
      const progress = Math.min(1, (Date.now() - startedAt) / COUNT_UP_MS);

      setDisplayed(target * easeOutCubic(progress));

      if (progress < 1) {
        frame = requestAnimationFrame(step);
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, target]);

  return reduceMotion ? (target ?? 0) : displayed;
}
