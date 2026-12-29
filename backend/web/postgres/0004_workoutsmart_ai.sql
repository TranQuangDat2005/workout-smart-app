CREATE TABLE ws_plan (
 id text PRIMARY KEY,
 name text NOT NULL,
 amount integer NOT NULL CHECK (amount BETWEEN 0 AND 100000000),
 days integer NOT NULL CHECK (days BETWEEN 1 AND 3660),
 daily integer CHECK (daily BETWEEN 0 AND 1000000),
 monthly integer CHECK (monthly BETWEEN 0 AND 10000000),
 output_tokens integer NOT NULL DEFAULT 4096 CHECK (output_tokens BETWEEN 64 AND 8192),
 routes jsonb NOT NULL DEFAULT '[]',
 rag boolean NOT NULL DEFAULT true,
 listed boolean NOT NULL DEFAULT false,
 CHECK ((id='free' AND amount=0 AND listed) OR (id<>'free' AND amount>=2000))
);
CREATE UNIQUE INDEX ws_plan_name ON ws_plan(lower(name));
INSERT INTO ws_plan(id,name,amount,days,daily,monthly,listed) VALUES
 ('free','Free',0,30,NULL,NULL,true),
 ('plus','Plus',49000,30,30,750,false),
 ('pro','Pro',99000,30,100,2500,false),
 ('premium','Premium',199000,30,300,7500,false);

ALTER TABLE account ADD COLUMN plan_id text REFERENCES ws_plan(id), ADD COLUMN plan_until timestamptz;
CREATE TABLE ws_coach (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 brand text NOT NULL DEFAULT 'WorkoutSmart AI',
 prompt text NOT NULL DEFAULT '',
 enabled boolean NOT NULL DEFAULT true
);
INSERT INTO ws_coach DEFAULT VALUES;
CREATE TABLE ws_article(
 id uuid PRIMARY KEY, title text NOT NULL, content text NOT NULL, enabled boolean NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ws_payment (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 mode text NOT NULL DEFAULT 'off' CHECK(mode IN ('off','demo','live')),
 origin text NOT NULL DEFAULT '', sealed text, minutes integer NOT NULL DEFAULT 15
);
INSERT INTO ws_payment DEFAULT VALUES;
CREATE SEQUENCE ws_code START 10000001;
CREATE TABLE ws_order (
 code bigint PRIMARY KEY DEFAULT nextval('ws_code'), owner integer NOT NULL REFERENCES account(id),
 plan text NOT NULL REFERENCES ws_plan(id), label text NOT NULL, amount integer NOT NULL,
 days integer NOT NULL, mode text NOT NULL CHECK(mode IN ('demo','live','grant')),
 state text NOT NULL CHECK(state IN ('creating','pending','paid','failed','cancelled')),
 link_id text UNIQUE, checkout text, reference text UNIQUE, created_at timestamptz NOT NULL DEFAULT now(),
 deadline timestamptz NOT NULL, paid_at timestamptz, actor integer REFERENCES account(id)
);
CREATE INDEX ws_order_owner ON ws_order(owner,code DESC);
CREATE INDEX ws_order_open ON ws_order(state,deadline) WHERE state IN ('creating','pending');
CREATE INDEX assistant_usage_month ON assistant_usage(owner,day);
