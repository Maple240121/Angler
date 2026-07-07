CREATE TABLE "action_results" (
	"player_id" text NOT NULL,
	"client_action_id" text NOT NULL,
	"result_hash" text NOT NULL,
	"response" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "action_results_player_id_client_action_id_pk" PRIMARY KEY("player_id","client_action_id")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"module" text NOT NULL,
	"event" text NOT NULL,
	"actor_id" text,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"actor_id" text,
	"severity" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fishing_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"player_id" text NOT NULL,
	"slot_id" text DEFAULT 'slot_1' NOT NULL,
	"status" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"duration_seconds" integer NOT NULL,
	"rod_power" integer NOT NULL,
	"rod_level" integer DEFAULT 0 NOT NULL,
	"bait_item_id" text,
	"seed" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory" (
	"player_id" text NOT NULL,
	"item_id" text NOT NULL,
	"quality" text NOT NULL,
	"quality_score" integer DEFAULT 0 NOT NULL,
	"affix_id" text DEFAULT 'none' NOT NULL,
	"quantity" integer NOT NULL,
	"item_hash" text NOT NULL,
	CONSTRAINT "inventory_player_id_item_id_quality_quality_score_affix_id_pk" PRIMARY KEY("player_id","item_id","quality","quality_score","affix_id")
);
--> statement-breakpoint
CREATE TABLE "market_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"season_id" text NOT NULL,
	"weather_kind" text NOT NULL,
	"prices" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" text PRIMARY KEY NOT NULL,
	"nickname" text NOT NULL,
	"color" text NOT NULL,
	"tags" jsonb NOT NULL,
	"coins" integer NOT NULL,
	"online" boolean DEFAULT false NOT NULL,
	"stats" jsonb NOT NULL,
	"progression" jsonb DEFAULT '{"fishingLevel":1,"farmingLevel":1,"rodLevel":0,"unlockedRodSlots":1,"activeCharms":[],"guideCompleted":[]}'::jsonb NOT NULL,
	"server_revision" integer NOT NULL,
	"save_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plots" (
	"id" text NOT NULL,
	"player_id" text NOT NULL,
	"status" text NOT NULL,
	"plot_coeff_basis_points" integer NOT NULL,
	"unlock_cost" integer NOT NULL,
	"seed_id" text,
	"crop_id" text,
	"quality" text,
	"quality_score" integer,
	"affix_id" text,
	"planted_at" timestamp with time zone,
	"ready_at" timestamp with time zone,
	"harvest_qty" integer,
	"stealable_qty" integer,
	"stolen_by" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "plots_player_id_id_pk" PRIMARY KEY("player_id","id")
);
--> statement-breakpoint
ALTER TABLE "action_results" ADD CONSTRAINT "action_results_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fishing_tasks" ADD CONSTRAINT "fishing_tasks_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plots" ADD CONSTRAINT "plots_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;