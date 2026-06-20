CREATE EXTENSION IF NOT EXISTS "citext";--> statement-breakpoint
CREATE TYPE "public"."accommodation_type" AS ENUM('hotel', 'airbnb', 'guest_house', 'apartment');--> statement-breakpoint
CREATE TYPE "public"."age_band" AS ENUM('adult', 'child');--> statement-breakpoint
CREATE TYPE "public"."ai_generation_kind" AS ENUM('invitation_text', 'story', 'rsvp_questions', 'website_copy', 'faq', 'reminder_message');--> statement-breakpoint
CREATE TYPE "public"."ai_generation_status" AS ENUM('queued', 'generating', 'ready', 'applied', 'failed');--> statement-breakpoint
CREATE TYPE "public"."campaign_type" AS ENUM('save_the_date', 'invitation', 'reminder', 'custom');--> statement-breakpoint
CREATE TYPE "public"."channel" AS ENUM('whatsapp', 'email');--> statement-breakpoint
CREATE TYPE "public"."crm_client_status" AS ENUM('lead', 'active', 'closed');--> statement-breakpoint
CREATE TYPE "public"."crm_task_status" AS ENUM('todo', 'in_progress', 'done');--> statement-breakpoint
CREATE TYPE "public"."gallery_moderation_mode" AS ENUM('auto', 'manual');--> statement-breakpoint
CREATE TYPE "public"."locale" AS ENUM('ro', 'en', 'de', 'it', 'fr');--> statement-breakpoint
CREATE TYPE "public"."magic_link_purpose" AS ENUM('rsvp', 'gallery', 'info', 'all');--> statement-breakpoint
CREATE TYPE "public"."media_type" AS ENUM('photo', 'video');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('newlywed', 'planner');--> statement-breakpoint
CREATE TYPE "public"."menu_kind" AS ENUM('standard', 'vegetarian', 'vegan', 'child', 'custom');--> statement-breakpoint
CREATE TYPE "public"."message_status" AS ENUM('queued', 'sent', 'delivered', 'failed', 'bounced');--> statement-breakpoint
CREATE TYPE "public"."moderation_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."org_role" AS ENUM('owner', 'member');--> statement-breakpoint
CREATE TYPE "public"."page_section_type" AS ENUM('hero', 'story', 'countdown', 'event_details', 'schedule', 'dress_code', 'gifts', 'accommodation', 'faq', 'contact');--> statement-breakpoint
CREATE TYPE "public"."page_template" AS ENUM('classic', 'modern', 'minimal', 'floral');--> statement-breakpoint
CREATE TYPE "public"."payment_kind" AS ENUM('advance', 'installment', 'final');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('planned', 'paid', 'overdue');--> statement-breakpoint
CREATE TYPE "public"."registry_contribution_status" AS ENUM('pending', 'confirmed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."registry_item_status" AS ENUM('active', 'hidden', 'archived');--> statement-breakpoint
CREATE TYPE "public"."registry_kind" AS ENUM('cash', 'gift', 'honeymoon_fund');--> statement-breakpoint
CREATE TYPE "public"."room_assignment_status" AS ENUM('planned', 'confirmed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."rsvp_status" AS ENUM('pending', 'confirmed', 'declined');--> statement-breakpoint
CREATE TYPE "public"."table_kind" AS ENUM('regular', 'couple', 'vip');--> statement-breakpoint
CREATE TYPE "public"."table_shape" AS ENUM('round', 'rectangle', 'custom');--> statement-breakpoint
CREATE TYPE "public"."timeline_kind" AS ENUM('ceremony', 'welcome_drinks', 'dinner', 'first_dance', 'cake', 'bouquet_toss', 'custom');--> statement-breakpoint
CREATE TYPE "public"."timeline_visibility" AS ENUM('public', 'planner_only');--> statement-breakpoint
CREATE TYPE "public"."vendor_category" AS ENUM('photography', 'videography', 'dj_band', 'photo_booth', 'sweet_corner', 'candy_bar', 'flowers', 'decor', 'hotel', 'airbnb', 'transportation', 'fireworks', 'cake', 'planner', 'makeup', 'hair', 'other');--> statement-breakpoint
CREATE TYPE "public"."vendor_document_kind" AS ENUM('contract', 'invoice', 'receipt');--> statement-breakpoint
CREATE TYPE "public"."venue_price_band" AS ENUM('budget', 'moderate', 'premium', 'luxury');--> statement-breakpoint
CREATE TYPE "public"."venue_type" AS ENUM('restaurant', 'wedding_venue', 'event_hall', 'garden', 'hotel');--> statement-breakpoint
CREATE TYPE "public"."wedding_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" "citext" NOT NULL,
	"password_hash" text NOT NULL,
	"name" text NOT NULL,
	"locale" "locale" DEFAULT 'ro' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guest_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"label" text NOT NULL,
	"primary_contact_name" text,
	"primary_contact_phone" text,
	"primary_contact_email" text,
	"invitation_code" text NOT NULL,
	"invited_headcount" integer,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"guest_group_id" uuid NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"phone" text,
	"email" text,
	"age_band" "age_band" DEFAULT 'adult' NOT NULL,
	"is_primary_contact" boolean DEFAULT false NOT NULL,
	"is_attending" boolean,
	"table_id" uuid,
	"seat_number" integer,
	"menu_id" uuid,
	"dietary" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rsvps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"guest_group_id" uuid NOT NULL,
	"status" "rsvp_status" DEFAULT 'pending' NOT NULL,
	"responded_at" timestamp with time zone,
	"message" text,
	"needs_accommodation" boolean DEFAULT false NOT NULL,
	"needs_transport" boolean DEFAULT false NOT NULL,
	"source" text DEFAULT 'magic_link' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wedding_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wedding_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "member_role" NOT NULL,
	"invited_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weddings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"couple_names" text NOT NULL,
	"event_date" timestamp with time zone,
	"default_locale" "locale" DEFAULT 'ro' NOT NULL,
	"currency" text DEFAULT 'RON' NOT NULL,
	"status" "wedding_status" DEFAULT 'draft' NOT NULL,
	"visibility" text DEFAULT 'unlisted' NOT NULL,
	"created_by" uuid NOT NULL,
	"organization_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weddings_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "guest_groups" ADD CONSTRAINT "guest_groups_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_guest_group_id_guest_groups_id_fk" FOREIGN KEY ("guest_group_id") REFERENCES "public"."guest_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_guest_group_id_guest_groups_id_fk" FOREIGN KEY ("guest_group_id") REFERENCES "public"."guest_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedding_members" ADD CONSTRAINT "wedding_members_wedding_id_weddings_id_fk" FOREIGN KEY ("wedding_id") REFERENCES "public"."weddings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedding_members" ADD CONSTRAINT "wedding_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedding_members" ADD CONSTRAINT "wedding_members_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weddings" ADD CONSTRAINT "weddings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "guest_groups_wedding_idx" ON "guest_groups" USING btree ("wedding_id");--> statement-breakpoint
CREATE UNIQUE INDEX "guest_groups_code_idx" ON "guest_groups" USING btree ("wedding_id","invitation_code");--> statement-breakpoint
CREATE INDEX "guests_wedding_idx" ON "guests" USING btree ("wedding_id");--> statement-breakpoint
CREATE INDEX "guests_group_idx" ON "guests" USING btree ("guest_group_id");--> statement-breakpoint
CREATE INDEX "guests_table_idx" ON "guests" USING btree ("table_id");--> statement-breakpoint
CREATE INDEX "guests_menu_idx" ON "guests" USING btree ("menu_id");--> statement-breakpoint
CREATE INDEX "rsvps_wedding_idx" ON "rsvps" USING btree ("wedding_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rsvps_group_idx" ON "rsvps" USING btree ("guest_group_id");--> statement-breakpoint
CREATE INDEX "rsvps_status_idx" ON "rsvps" USING btree ("wedding_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "wedding_members_unique" ON "wedding_members" USING btree ("wedding_id","user_id");--> statement-breakpoint
CREATE INDEX "wedding_members_wedding_idx" ON "wedding_members" USING btree ("wedding_id");--> statement-breakpoint
CREATE INDEX "wedding_members_user_idx" ON "wedding_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "weddings_slug_idx" ON "weddings" USING btree ("slug");