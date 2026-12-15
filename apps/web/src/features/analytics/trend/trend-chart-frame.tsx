import type { ReactElement } from "react";
import { ResponsiveContainer } from "recharts";

type TrendChartFrameProps = {
  /** The chart to size. */
  children: ReactElement;
};

/**
 * The room a trend chart is drawn in: a fixed height where the page scrolls,
 * and whatever height its card has left where the page fits the window. The
 * chart is positioned over the frame so its own size never sets the card's.
 */
export function TrendChartFrame({ children }: TrendChartFrameProps) {
  return (
    <div className="relative h-72 lg:h-auto lg:min-h-36 lg:flex-1">
      <div className="absolute inset-0">
        <ResponsiveContainer height="100%" width="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
