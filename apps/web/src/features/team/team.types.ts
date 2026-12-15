import type {
  ListOrganizationInvitationsResponseDtoOutput,
  ListOrganizationMembersResponseOutput,
  OrganizationMembersControllerListData,
} from "@roadvant/api-client";

export type TeamMember = ListOrganizationMembersResponseOutput["data"][number];

export type TeamMemberRole = TeamMember["role"];

export type TeamInvitation =
  ListOrganizationInvitationsResponseDtoOutput[number];

export type TeamMemberListQueryParams =
  OrganizationMembersControllerListData["query"];
