ALTER TABLE ws_plan ADD COLUMN rpm integer CHECK(rpm BETWEEN 0 AND 10000),
 ADD COLUMN token_cap integer CHECK(token_cap BETWEEN 0 AND 1000000000);
CREATE TABLE ws_meter (
 owner integer NOT NULL REFERENCES account(id),
 month text NOT NULL,
 minute text NOT NULL,
 calls integer NOT NULL,
 tokens bigint NOT NULL CHECK(tokens>=0),
 PRIMARY KEY(owner,month)
);
