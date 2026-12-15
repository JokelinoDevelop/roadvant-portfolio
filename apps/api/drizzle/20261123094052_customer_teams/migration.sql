CREATE TYPE "customer_access" AS ENUM('all', 'teams');--> statement-breakpoint
CREATE TABLE "invitation_customer_access" (
	"invitation_id" uuid PRIMARY KEY,
	"access" "customer_access" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitation_teams" (
	"invitation_id" uuid,
	"team_id" uuid,
	"organization_id" uuid NOT NULL,
	CONSTRAINT "invitation_teams_pk" PRIMARY KEY("invitation_id","team_id")
);
--> statement-breakpoint
CREATE TABLE "member_customer_access" (
	"organization_id" uuid,
	"user_id" uuid,
	"access" "customer_access" NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_customer_access_pk" PRIMARY KEY("organization_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "team_activity_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" uuid,
	"details" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_customers" (
	"team_id" uuid,
	"organization_id" uuid NOT NULL,
	"customer_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_customers_pk" PRIMARY KEY("team_id","customer_id")
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"team_id" uuid,
	"organization_id" uuid NOT NULL,
	"user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_members_pk" PRIMARY KEY("team_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teams_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "teams_name_nonblank_check" CHECK (length(btrim("name")) > 0)
);
--> statement-breakpoint
CREATE INDEX "invitation_teams_organization_team_idx" ON "invitation_teams" ("organization_id","team_id");--> statement-breakpoint
CREATE INDEX "member_customer_access_updated_by_idx" ON "member_customer_access" ("updated_by");--> statement-breakpoint
CREATE INDEX "team_activity_organization_time_idx" ON "team_activity_events" ("organization_id","occurred_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "team_activity_actor_idx" ON "team_activity_events" ("actor_id");--> statement-breakpoint
CREATE INDEX "team_customers_organization_customer_idx" ON "team_customers" ("organization_id","customer_id");--> statement-breakpoint
CREATE INDEX "team_members_organization_user_idx" ON "team_members" ("organization_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teams_organization_name_uidx" ON "teams" ("organization_id",lower("name"));--> statement-breakpoint
CREATE INDEX "teams_created_by_idx" ON "teams" ("created_by");--> statement-breakpoint
ALTER TABLE "invitation_customer_access" ADD CONSTRAINT "invitation_customer_access_invitation_id_invitations_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invitation_teams" ADD CONSTRAINT "invitation_teams_invitation_id_invitations_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invitation_teams" ADD CONSTRAINT "invitation_teams_organization_team_fk" FOREIGN KEY ("organization_id","team_id") REFERENCES "teams"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "member_customer_access" ADD CONSTRAINT "member_customer_access_updated_by_users_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "member_customer_access" ADD CONSTRAINT "member_customer_access_organization_member_fk" FOREIGN KEY ("organization_id","user_id") REFERENCES "members"("organization_id","user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_activity_events" ADD CONSTRAINT "team_activity_events_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_activity_events" ADD CONSTRAINT "team_activity_events_actor_id_users_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "team_customers" ADD CONSTRAINT "team_customers_organization_team_fk" FOREIGN KEY ("organization_id","team_id") REFERENCES "teams"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_customers" ADD CONSTRAINT "team_customers_organization_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "customers"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_organization_team_fk" FOREIGN KEY ("organization_id","team_id") REFERENCES "teams"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_organization_member_fk" FOREIGN KEY ("organization_id","user_id") REFERENCES "members"("organization_id","user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");