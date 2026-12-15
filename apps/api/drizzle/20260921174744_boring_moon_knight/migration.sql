DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "members"
    GROUP BY "organization_id", "user_id"
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot add members_organizationId_userId_uidx: duplicate organization memberships exist';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "members"
    WHERE "role" = 'owner'
    GROUP BY "organization_id"
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot add members_one_owner_per_organization_uidx: organizations with multiple owners exist';
  END IF;
END $$;--> statement-breakpoint
ALTER TYPE "organization_role" ADD VALUE IF NOT EXISTS 'manager' BEFORE 'member';--> statement-breakpoint
CREATE UNIQUE INDEX "members_organizationId_userId_uidx" ON "members" ("organization_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "members_one_owner_per_organization_uidx" ON "members" ("organization_id") WHERE "role" = 'owner';
