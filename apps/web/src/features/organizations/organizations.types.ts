import type {
  OrganizationsControllerFindAllResponse,
  OrganizationsControllerFindAllData,
  OrganizationsControllerFindOverviewResponse,
} from "@roadvant/api-client";

export type Organization =
  OrganizationsControllerFindAllResponse["data"][number];

export type OrganizationListQueryParams =
  OrganizationsControllerFindAllData["query"];

export type OrganizationOverview = OrganizationsControllerFindOverviewResponse;

export type OrganizationMember = OrganizationOverview["members"][number];
