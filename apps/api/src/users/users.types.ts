import type { GlobalRole } from "@/auth/global.permissions";

export type IFindAllUsersScope = {
  loggedUserId: string;
  loggedUserRole: GlobalRole;
};

export type IUpdateUserScope = {
  userId: string;
  userRole: GlobalRole;
};
