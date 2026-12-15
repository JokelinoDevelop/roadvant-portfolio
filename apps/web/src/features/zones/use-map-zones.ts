import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { MapZone } from "@/components/map/zone-layers";

import { zonesQueries } from "./zones.queries";

const NO_ZONES: MapZone[] = [];

/** The company's zones for a map, loaded once the legend turns them on. */
export function useMapZones(organizationId: string) {
  const [visible, setVisible] = useState(false);

  const { data } = useQuery({
    ...zonesQueries.list(organizationId),
    enabled: visible,
  });

  return { visible, handleVisibleChange: setVisible, zones: data ?? NO_ZONES };
}
