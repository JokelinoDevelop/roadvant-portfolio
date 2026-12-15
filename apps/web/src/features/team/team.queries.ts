import {
  OrganizationInvitations,
  OrganizationMembers,
} from "@roadvant/api-client";
import type { ListOrganizationMembersResponseOutput } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import type { TeamMemberListQueryParams } from "./team.types";

type ListMembersParams = {
  query?: TeamMemberListQueryParams;
  organizationId: string;
};

export const teamKeys = {
  all: ["team"] as const,

  invitationList: (organizationId: string) =>
    [...teamKeys.invitationLists(), organizationId] as const,

  invitationLists: () => [...teamKeys.invitations(), "list"] as const,

  invitations: () => [...teamKeys.all, "invitations"] as const,

  listMembers: (params: ListMembersParams) =>
    [...teamKeys.members(params.organizationId), params.query] as const,

  listsMembers: () => [...teamKeys.all, "members"] as const,

  members: (organizationId: string) =>
    [...teamKeys.listsMembers(), organizationId] as const,
};

export const teamQueries = {
  listInvitationsOfActiveOrg: (organizationId: string) =>
    queryOptions({
      queryFn: async ({ signal }) => {
        const { data } = await OrganizationInvitations.list({
          signal,
          throwOnError: true,
        });

        return data;
      },
      queryKey: teamKeys.invitationList(organizationId),
      staleTime: 5 * 60 * 1000, // milliseconds
    }),
  listMembersOfActiveOrg: (
    organizationId: string,
    query?: TeamMemberListQueryParams
  ) =>
    queryOptions({
      placeholderData: (
        previous: ListOrganizationMembersResponseOutput | undefined,
        previousQuery
      ) =>
        previousQuery?.queryKey[2] === organizationId ? previous : undefined,
      queryFn: async ({ signal }) => {
        const { data } = await OrganizationMembers.list({
          query,
          signal,
          throwOnError: true,
        });

        return data;
      },
      queryKey: teamKeys.listMembers({ organizationId, query }),
      staleTime: 5 * 60 * 1000, // milliseconds
    }),
};
