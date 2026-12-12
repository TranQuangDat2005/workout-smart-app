CREATE TABLE IF NOT EXISTS assistant_usage(
  day TEXT NOT NULL,
  owner INTEGER NOT NULL REFERENCES account(id),
  count INTEGER NOT NULL,
  PRIMARY KEY(day,owner)
);
