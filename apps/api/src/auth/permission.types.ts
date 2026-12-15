import type { Statements } from "better-auth/plugins/access";

type PermissionMap<TStatement extends Statements> = {
  [TResource in keyof TStatement]: TStatement[TResource][number][];
};

export type PermissionRequirement<TStatement extends Statements> = {
  [TResource in keyof PermissionMap<TStatement>]-?: Pick<
    PermissionMap<TStatement>,
    TResource
  > &
    Partial<Omit<PermissionMap<TStatement>, TResource>>;
}[keyof PermissionMap<TStatement>];
