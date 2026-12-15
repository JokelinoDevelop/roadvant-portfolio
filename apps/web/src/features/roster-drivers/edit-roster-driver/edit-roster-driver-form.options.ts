import type { RosterDriver } from "../roster-drivers.types";
import type { RosterDriverFieldsValues } from "../shared/roster-driver-fields-schema";

/** The editor starts from the driver's saved values. */
export function editRosterDriverDefaultValues(
  driver: RosterDriver
): RosterDriverFieldsValues {
  return {
    name: driver.name,
    email: driver.email,
    phone: driver.phone ?? "",
    truckNumber: driver.truckNumber ?? "",
    trailerNumber: driver.trailerNumber ?? "",
    notes: driver.notes ?? "",
    homeStreet: driver.homeBase?.street ?? "",
    homeCity: driver.homeBase?.city ?? "",
    homeRegion: driver.homeBase?.region ?? "",
    homePostalCode: driver.homeBase?.postalCode ?? "",
    homeCountry: driver.homeBase?.country ?? "US",
  };
}
