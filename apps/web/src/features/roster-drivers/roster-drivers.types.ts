import type {
  RosterDriverCandidatesResponseDtoOutput,
  RosterDriverListResponseDtoOutput,
  RosterDriverPerformanceResponseDtoOutput,
  RosterDriverPositionsResponseDtoOutput,
  RosterDriverResponseDtoOutput,
} from "@roadvant/api-client";

export type RosterDriver = RosterDriverResponseDtoOutput;

export type RosterDriverListItem =
  RosterDriverListResponseDtoOutput["data"][number];

export type RosterDriverAvailability = RosterDriver["availability"];

export type RosterDriverAvailabilityStatus = RosterDriverAvailability["status"];

export type RosterDriverPerformance = RosterDriverPerformanceResponseDtoOutput;

export type RosterDriverCandidates = RosterDriverCandidatesResponseDtoOutput;

export type RosterDriverCandidate = RosterDriverCandidates["data"][number];

export type CandidateFeasibility = RosterDriverCandidate["feasibility"];

/** A current driver with where they are, as far as it is known. */
export type RosterDriverOnMap =
  RosterDriverPositionsResponseDtoOutput["data"][number];

export type RosterDriverPosition = NonNullable<RosterDriverOnMap["position"]>;

/** A driver the map can draw. */
export type PlacedRosterDriver = RosterDriverOnMap & {
  position: RosterDriverPosition;
};
