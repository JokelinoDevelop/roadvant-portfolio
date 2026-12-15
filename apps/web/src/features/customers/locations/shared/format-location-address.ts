import type { CustomerLocation } from "../../customers.types";

/** "1 Dock Rd, Atlanta, GA 30301, US", skipping parts that are not set. */
export function formatLocationAddress(
  location: Pick<
    CustomerLocation,
    "street" | "city" | "region" | "postalCode" | "country"
  >
) {
  const regionLine = [location.region, location.postalCode]
    .filter(Boolean)
    .join(" ");

  return [location.street, location.city, regionLine, location.country]
    .filter(Boolean)
    .join(", ");
}
