CREATE TABLE consumer_state_head (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  generation TEXT NOT NULL,
  revision INTEGER NOT NULL,
  saved_at TEXT NOT NULL
);

CREATE TABLE consumer_state_segments (
  generation TEXT NOT NULL,
  segment_key TEXT NOT NULL,
  part_index INTEGER NOT NULL,
  is_array INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (generation, segment_key, part_index)
);
