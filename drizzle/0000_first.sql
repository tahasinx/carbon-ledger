CREATE TABLE "api_keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone,
	CONSTRAINT "api_keys_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "bills" (
	"id" serial PRIMARY KEY NOT NULL,
	"meter_id" integer NOT NULL,
	"no" text NOT NULL,
	"from_day" date NOT NULL,
	"to_day" date NOT NULL,
	"amount" double precision NOT NULL,
	"cost" integer NOT NULL,
	"file_id" integer,
	"user_id" integer,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "bills_meter_id_no_unique" UNIQUE("meter_id","no"),
	CONSTRAINT "bill_goes_forward" CHECK ("bills"."to_day" > "bills"."from_day")
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" serial PRIMARY KEY NOT NULL,
	"ref" text NOT NULL,
	"source" text NOT NULL,
	"year" integer NOT NULL,
	"kwh" double precision NOT NULL,
	CONSTRAINT "certificates_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "company" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"name" text NOT NULL,
	"warming" text DEFAULT 'AR6' NOT NULL,
	"currency" text DEFAULT 'BDT' NOT NULL,
	"cooling_base" double precision DEFAULT 24 NOT NULL,
	CONSTRAINT "one_company" CHECK ("company"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "counters" (
	"prefix" text PRIMARY KEY NOT NULL,
	"last" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"site_id" integer NOT NULL,
	"factor_key" text NOT NULL,
	"day" date NOT NULL,
	"amount" double precision NOT NULL,
	"estimated" boolean DEFAULT false NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"file_id" integer,
	"user_id" integer,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "factors" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"scope" integer NOT NULL,
	"unit" text NOT NULL,
	"valid_from" date NOT NULL,
	"co2" double precision DEFAULT 0 NOT NULL,
	"ch4" double precision DEFAULT 0 NOT NULL,
	"n2o" double precision DEFAULT 0 NOT NULL,
	"other" double precision DEFAULT 0 NOT NULL,
	"kwh" double precision DEFAULT 0 NOT NULL,
	"renewable" boolean DEFAULT false NOT NULL,
	"source" text NOT NULL,
	"link" text DEFAULT '' NOT NULL,
	CONSTRAINT "factors_key_valid_from_unique" UNIQUE("key","valid_from"),
	CONSTRAINT "known_scope" CHECK ("factors"."scope" between 1 and 3)
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"size" integer NOT NULL,
	"sha" text NOT NULL,
	"content" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hours" (
	"meter_id" integer NOT NULL,
	"day" date NOT NULL,
	"hour" integer NOT NULL,
	"amount" double precision NOT NULL,
	CONSTRAINT "hours_meter_id_day_hour_pk" PRIMARY KEY("meter_id","day","hour")
);
--> statement-breakpoint
CREATE TABLE "log" (
	"id" serial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"user_id" integer,
	"doc" text NOT NULL,
	"action" text NOT NULL,
	"params" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "measures" (
	"id" serial PRIMARY KEY NOT NULL,
	"meter_id" integer NOT NULL,
	"name" text NOT NULL,
	"promised" double precision NOT NULL,
	"cost" integer NOT NULL,
	"status" text DEFAULT 'idea' NOT NULL,
	"since" date
);
--> statement-breakpoint
CREATE TABLE "meters" (
	"id" serial PRIMARY KEY NOT NULL,
	"site_id" integer NOT NULL,
	"name" text NOT NULL,
	"number" text NOT NULL,
	"factor_key" text NOT NULL,
	"parent_id" integer,
	"digits" integer DEFAULT 6 NOT NULL,
	"multiplier" double precision DEFAULT 1 NOT NULL,
	"every_days" integer DEFAULT 31 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "meters_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "output" (
	"product_id" integer NOT NULL,
	"month" text NOT NULL,
	"amount" double precision NOT NULL,
	CONSTRAINT "output_product_id_month_pk" PRIMARY KEY("product_id","month")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" serial PRIMARY KEY NOT NULL,
	"site_id" integer NOT NULL,
	"name" text NOT NULL,
	"unit" text NOT NULL,
	"share" double precision NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "readings" (
	"id" serial PRIMARY KEY NOT NULL,
	"meter_id" integer NOT NULL,
	"day" date NOT NULL,
	"value" double precision NOT NULL,
	"swap" boolean DEFAULT false NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"user_id" integer,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sites" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"place" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "statements" (
	"id" serial PRIMARY KEY NOT NULL,
	"year" integer NOT NULL,
	"version" integer NOT NULL,
	"content" jsonb NOT NULL,
	"hash" text NOT NULL,
	"before" text,
	"reason" text DEFAULT '' NOT NULL,
	"user_id" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "statements_year_version_unique" UNIQUE("year","version")
);
--> statement-breakpoint
CREATE TABLE "targets" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"base_year" integer NOT NULL,
	"year" integer NOT NULL,
	"cut" double precision NOT NULL,
	"scopes" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"failed_logins" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"password_changed_at" timestamp with time zone,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "weather" (
	"site_id" integer NOT NULL,
	"day" date NOT NULL,
	"mean" double precision NOT NULL,
	CONSTRAINT "weather_site_id_day_pk" PRIMARY KEY("site_id","day")
);
--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_meter_id_meters_id_fk" FOREIGN KEY ("meter_id") REFERENCES "public"."meters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hours" ADD CONSTRAINT "hours_meter_id_meters_id_fk" FOREIGN KEY ("meter_id") REFERENCES "public"."meters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log" ADD CONSTRAINT "log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "measures" ADD CONSTRAINT "measures_meter_id_meters_id_fk" FOREIGN KEY ("meter_id") REFERENCES "public"."meters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meters" ADD CONSTRAINT "meters_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "output" ADD CONSTRAINT "output_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readings" ADD CONSTRAINT "readings_meter_id_meters_id_fk" FOREIGN KEY ("meter_id") REFERENCES "public"."meters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readings" ADD CONSTRAINT "readings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statements" ADD CONSTRAINT "statements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weather" ADD CONSTRAINT "weather_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entries_day_index" ON "entries" USING btree ("day");--> statement-breakpoint
CREATE INDEX "log_doc_index" ON "log" USING btree ("doc");--> statement-breakpoint
CREATE INDEX "meters_site_id_index" ON "meters" USING btree ("site_id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_reading_a_day" ON "readings" USING btree ("meter_id","day","swap");