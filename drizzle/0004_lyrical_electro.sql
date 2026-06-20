CREATE TABLE "wedding_page_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"wedding_page_id" uuid NOT NULL,
	"type" "page_section_type" NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_visible" boolean DEFAULT true NOT NULL,
	"content" jsonb,
	"media_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wedding_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"template" "page_template" DEFAULT 'classic' NOT NULL,
	"theme_tokens" jsonb,
	"seo" jsonb,
	"og_image_key" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wedding_page_sections" ADD CONSTRAINT "wedding_page_sections_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedding_page_sections" ADD CONSTRAINT "wedding_page_sections_wedding_page_id_wedding_pages_id_fk" FOREIGN KEY ("wedding_page_id") REFERENCES "public"."wedding_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedding_pages" ADD CONSTRAINT "wedding_pages_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wedding_page_sections_wedding_idx" ON "wedding_page_sections" USING btree ("wedding_id");--> statement-breakpoint
CREATE UNIQUE INDEX "wedding_page_sections_type_idx" ON "wedding_page_sections" USING btree ("wedding_page_id","type");--> statement-breakpoint
CREATE INDEX "wedding_page_sections_order_idx" ON "wedding_page_sections" USING btree ("wedding_page_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "wedding_pages_wedding_idx" ON "wedding_pages" USING btree ("wedding_id");