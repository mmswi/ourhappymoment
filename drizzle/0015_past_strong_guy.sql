CREATE TABLE "attendance_predictions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expected_min" integer NOT NULL,
	"expected_max" integer NOT NULL,
	"expected_point" integer NOT NULL,
	"no_show_probability_percent" integer NOT NULL,
	"confidence" text NOT NULL,
	"meal_estimates" jsonb,
	"accommodation_estimate" integer DEFAULT 0 NOT NULL,
	"model" text NOT NULL,
	"inputs" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attendance_predictions" ADD CONSTRAINT "attendance_predictions_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attendance_predictions_wedding_idx" ON "attendance_predictions" USING btree ("wedding_id","computed_at");