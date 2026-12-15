import { DeliveryPlanning } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import { deliveriesKeys } from "../deliveries.queries";

type Point = { latitude: number; longitude: number };

export const deliveryPlanningKeys = {
  all: (organizationId: string) =>
    [...deliveriesKeys.all, "planning", organizationId] as const,
  nextLoadNumber: (organizationId: string) =>
    [...deliveryPlanningKeys.all(organizationId), "next-load-number"] as const,
  addressSearch: (organizationId: string, query: string) =>
    [
      ...deliveryPlanningKeys.all(organizationId),
      "address-search",
      query,
    ] as const,
  routeEstimate: (organizationId: string, points: string) =>
    [
      ...deliveryPlanningKeys.all(organizationId),
      "route-estimate",
      points,
    ] as const,
  recentCustomers: (organizationId: string) =>
    [...deliveryPlanningKeys.all(organizationId), "recent-customers"] as const,
  recentLanes: (organizationId: string, customerId: string) =>
    [
      ...deliveryPlanningKeys.all(organizationId),
      "recent-lanes",
      customerId,
    ] as const,
};

/** Points as the route estimate takes them: `lat,lng;lat,lng`. */
export function routePointsParam(points: readonly Point[]) {
  return points
    .map(
      ({ latitude, longitude }) =>
        `${latitude.toFixed(5)},${longitude.toFixed(5)}`
    )
    .join(";");
}

export const deliveryPlanningQueries = {
  /** The customers booked for most recently, offered before searching. */
  recentCustomers: (organizationId: string) =>
    queryOptions({
      queryKey: deliveryPlanningKeys.recentCustomers(organizationId),
      staleTime: 60_000,
      queryFn: async ({ signal }) => {
        const { data } = await DeliveryPlanning.recentCustomers({
          signal,
          throwOnError: true,
        });

        return data.data;
      },
    }),
  /** The lanes a customer books most, most recent first. */
  recentLanes: (organizationId: string, customerId: string) =>
    queryOptions({
      queryKey: deliveryPlanningKeys.recentLanes(organizationId, customerId),
      enabled: Boolean(customerId),
      staleTime: 60_000,
      queryFn: async ({ signal }) => {
        const { data } = await DeliveryPlanning.recentLanes({
          query: { customerId },
          signal,
          throwOnError: true,
        });

        return data.data;
      },
    }),
  /** Read once per opening: the suggestion is a starting point the user can change. */
  nextLoadNumber: (organizationId: string) =>
    queryOptions({
      queryKey: deliveryPlanningKeys.nextLoadNumber(organizationId),
      staleTime: 0,
      gcTime: 0,
      queryFn: async ({ signal }) => {
        const { data } = await DeliveryPlanning.nextLoadNumber({
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),

  /** Addresses for typed text; the API caches them, so they keep for the session. */
  addressSearch: (organizationId: string, query: string) =>
    queryOptions({
      queryKey: deliveryPlanningKeys.addressSearch(organizationId, query),
      enabled: query.length >= 3,
      staleTime: Number.POSITIVE_INFINITY,
      retry: false,
      queryFn: async ({ signal }) => {
        const { data } = await DeliveryPlanning.searchAddresses({
          query: { query },
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),

  /** Miles and drive time per leg; roads do not change while a load is planned. */
  routeEstimate: (organizationId: string, points: readonly Point[]) => {
    const param = routePointsParam(points);

    return queryOptions({
      queryKey: deliveryPlanningKeys.routeEstimate(organizationId, param),
      enabled: points.length >= 2,
      staleTime: Number.POSITIVE_INFINITY,
      queryFn: async ({ signal }) => {
        const { data } = await DeliveryPlanning.estimateRoute({
          query: { points: param },
          signal,
          throwOnError: true,
        });

        return data;
      },
    });
  },
};
