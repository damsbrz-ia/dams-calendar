CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL CHECK(end_at > start_at),
  category TEXT NOT NULL CHECK(category IN ('work','sleep','appointment','sport','leisure','task')),
  notes TEXT NOT NULL DEFAULT '' CHECK(length(notes)<=1000),
  locked INTEGER NOT NULL DEFAULT 0 CHECK(locked IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS events_owner_start ON events(owner,start_at,end_at) WHERE deleted_at IS NULL;
CREATE TABLE IF NOT EXISTS event_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL, owner TEXT NOT NULL,
  operation TEXT NOT NULL, revision INTEGER NOT NULL,
  snapshot TEXT NOT NULL, recorded_at TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS event_history_insert AFTER INSERT ON events BEGIN
 INSERT INTO event_history(event_id,owner,operation,revision,snapshot,recorded_at)
 VALUES(new.id,new.owner,'create',new.revision,json_object('title',new.title,'start_at',new.start_at,'end_at',new.end_at,'category',new.category,'notes',new.notes,'locked',new.locked),new.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS event_history_update AFTER UPDATE ON events BEGIN
 INSERT INTO event_history(event_id,owner,operation,revision,snapshot,recorded_at)
 VALUES(new.id,new.owner,CASE WHEN new.deleted_at IS NOT NULL AND old.deleted_at IS NULL THEN 'delete' ELSE 'update' END,new.revision,
 json_object('title',new.title,'start_at',new.start_at,'end_at',new.end_at,'category',new.category,'notes',new.notes,'locked',new.locked),new.updated_at);
END;
UPDATE app_meta SET value='2' WHERE key='schema_version' AND value='1';
