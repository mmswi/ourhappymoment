CREATE TABLE "registry_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"registry_item_id" uuid NOT NULL,
	"guest_id" uuid,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'RON' NOT NULL,
	"message" text,
	"status" "registry_contribution_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "registry_contributions_amount_positive" CHECK ("registry_contributions"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "registry_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"kind" "registry_kind" NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"target_minor" integer,
	"received_minor" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'RON' NOT NULL,
	"url" text,
	"image_key" text,
	"status" "registry_item_status" DEFAULT 'active' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "registry_items_target_positive" CHECK ("registry_items"."target_minor" is null or "registry_items"."target_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "registry_contributions" ADD CONSTRAINT "registry_contributions_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_contributions" ADD CONSTRAINT "registry_contributions_registry_item_id_registry_items_id_fk" FOREIGN KEY ("registry_item_id") REFERENCES "public"."registry_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_contributions" ADD CONSTRAINT "registry_contributions_guest_id_guests_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."guests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_items" ADD CONSTRAINT "registry_items_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "registry_contributions_wedding_idx" ON "registry_contributions" USING btree ("wedding_id");--> statement-breakpoint
CREATE INDEX "registry_contributions_item_idx" ON "registry_contributions" USING btree ("registry_item_id","status");--> statement-breakpoint
CREATE INDEX "registry_items_wedding_idx" ON "registry_items" USING btree ("wedding_id","sort_order");