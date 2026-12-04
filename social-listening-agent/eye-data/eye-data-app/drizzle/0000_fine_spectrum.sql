CREATE TABLE "session_briefs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"brief_version" integer DEFAULT 1 NOT NULL,
	"sentiment_distribution" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"top_risks" text[] DEFAULT '{}' NOT NULL,
	"top_opportunities" text[] DEFAULT '{}' NOT NULL,
	"recommended_actions" text[] DEFAULT '{}' NOT NULL,
	"confidence_note" text NOT NULL,
	"coverage" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"what_changed_24h" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_briefs_session_version" UNIQUE("session_id","brief_version")
);
--> statement-breakpoint
CREATE TABLE "session_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_narratives" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"narrative_id" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"sentiment_lean" text NOT NULL,
	"confidence" double precision DEFAULT 0 NOT NULL,
	"momentum" text NOT NULL,
	"post_count" integer DEFAULT 0 NOT NULL,
	"top_post_ids" text[] DEFAULT '{}' NOT NULL,
	"icon_key" text NOT NULL,
	"narrative_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_narratives_session_narrative" UNIQUE("session_id","narrative_id")
);
--> statement-breakpoint
CREATE TABLE "session_post_analysis" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"post_id" text NOT NULL,
	"sentiment_label" text NOT NULL,
	"sentiment_confidence" double precision DEFAULT 0 NOT NULL,
	"key_takeaway" text NOT NULL,
	"risk_tags" text[] DEFAULT '{}' NOT NULL,
	"opportunity_tags" text[] DEFAULT '{}' NOT NULL,
	"narrative_candidates" text[] DEFAULT '{}' NOT NULL,
	"icon_key" text NOT NULL,
	"evidence_quality" double precision DEFAULT 0 NOT NULL,
	"classifier_meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"analysis_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_post_analysis_session_post" UNIQUE("session_id","post_id")
);
--> statement-breakpoint
CREATE TABLE "session_posts" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"post_id" text NOT NULL,
	"evidence_id" text,
	"platform" text NOT NULL,
	"author" text,
	"url" text NOT NULL,
	"title" text,
	"excerpt" text,
	"posted_at" timestamp with time zone,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"relevance_score" double precision DEFAULT 0 NOT NULL,
	"recency_score" double precision DEFAULT 0 NOT NULL,
	"engagement_score" double precision DEFAULT 0 NOT NULL,
	"text_richness_score" double precision DEFAULT 0 NOT NULL,
	"rank_score" double precision DEFAULT 0 NOT NULL,
	"deep_rank" integer,
	"is_deep" boolean DEFAULT false NOT NULL,
	"raw" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_posts_session_post" UNIQUE("session_id","post_id")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"topic" text NOT NULL,
	"status" text NOT NULL,
	"step" text NOT NULL,
	"progress" double precision DEFAULT 0 NOT NULL,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_session_id_unique" UNIQUE("session_id")
);
--> statement-breakpoint
ALTER TABLE "session_briefs" ADD CONSTRAINT "session_briefs_session_id_sessions_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("session_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_events" ADD CONSTRAINT "session_events_session_id_sessions_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("session_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_narratives" ADD CONSTRAINT "session_narratives_session_id_sessions_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("session_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_post_analysis" ADD CONSTRAINT "session_post_analysis_session_id_sessions_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("session_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_posts" ADD CONSTRAINT "session_posts_session_id_sessions_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("session_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_session_briefs_session" ON "session_briefs" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "idx_session_events_session_created" ON "session_events" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_session_narratives_session" ON "session_narratives" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "idx_session_post_analysis_session" ON "session_post_analysis" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "idx_session_posts_session_rank" ON "session_posts" USING btree ("session_id","rank_score");--> statement-breakpoint
CREATE INDEX "idx_sessions_created_desc" ON "sessions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sessions_status" ON "sessions" USING btree ("status");