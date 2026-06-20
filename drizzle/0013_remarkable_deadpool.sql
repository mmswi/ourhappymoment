CREATE TABLE "saved_venues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"venue_id" uuid NOT NULL,
	"notes" text,
	"saved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "venues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"type" "venue_type" NOT NULL,
	"city" text NOT NULL,
	"address" text,
	"lat" double precision,
	"lng" double precision,
	"capacity_min" integer,
	"capacity_max" integer,
	"price_band" "venue_price_band",
	"is_indoor" boolean DEFAULT false NOT NULL,
	"is_outdoor" boolean DEFAULT false NOT NULL,
	"rating" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "saved_venues" ADD CONSTRAINT "saved_venues_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_venues" ADD CONSTRAINT "saved_venues_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_venues" ADD CONSTRAINT "saved_venues_saved_by_users_id_fk" FOREIGN KEY ("saved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "saved_venues_wedding_idx" ON "saved_venues" USING btree ("wedding_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_venues_unique" ON "saved_venues" USING btree ("wedding_id","venue_id");--> statement-breakpoint
CREATE INDEX "venues_city_idx" ON "venues" USING btree ("city");--> statement-breakpoint
CREATE INDEX "venues_capacity_idx" ON "venues" USING btree ("capacity_min","capacity_max");--> statement-breakpoint
CREATE INDEX "venues_flags_idx" ON "venues" USING btree ("price_band","is_indoor","is_outdoor");