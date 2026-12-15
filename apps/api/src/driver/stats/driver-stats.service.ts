import { Injectable } from "@nestjs/common";

import { METERS_PER_MILE } from "@/deliveries/delivery/load-details";
import { currentDrivingDistance } from "@/deliveries/routing/route-key";

import { DriverStatsRepository } from "./driver-stats.repository";

type TimedStop = {
  appointmentStart: Date | null;
  appointmentEnd: Date | null;
  arrivedAt: Date | null;
};

@Injectable()
export class DriverStatsService {
  constructor(private readonly stats: DriverStatsRepository) {}

  /**
   * The driver's month so far: completed deliveries, the miles they cover and
   * the share of arrivals that met their appointment window.
   */
  async getMonthToDate(driverId: string, now: Date = new Date()) {
    const completed = await this.stats.listCompletedThisMonth(driverId, now);
    const stops = await this.stats.listStops(completed.map(({ id }) => id));

    let meters = 0;

    for (const delivery of completed) {
      const route = stops.filter((stop) => stop.deliveryId === delivery.id);
      meters += currentDrivingDistance(delivery, route) ?? 0;
    }

    return {
      completedDeliveries: completed.length,
      miles: Math.round(meters / METERS_PER_MILE),
      onTimeRate: onTimeRate(stops),
    };
  }
}

/**
 * Share of arrived stops that were not late, as 0–1. Matches the stop timing
 * the broker sees: late only after the window's end, so arriving early is on
 * time. Stops without a window or an arrival are not counted; null when no
 * stop qualifies.
 */
function onTimeRate(stops: TimedStop[]) {
  const timed = stops.filter(
    (stop): stop is TimedStop & { arrivedAt: Date } =>
      stop.arrivedAt !== null &&
      (stop.appointmentStart !== null || stop.appointmentEnd !== null)
  );

  if (timed.length === 0) {
    return null;
  }

  const onTime = timed.filter(
    (stop) =>
      stop.appointmentEnd === null || stop.arrivedAt <= stop.appointmentEnd
  ).length;

  return onTime / timed.length;
}
