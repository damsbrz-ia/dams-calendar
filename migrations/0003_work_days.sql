-- Private days recognized from a planning. No original documents or names stored.
CREATE TABLE IF NOT EXISTS work_days (
 owner TEXT NOT NULL, date_local TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('rest','opening','closing','swing','unknown')),
 start_at TEXT, end_at TEXT, event_id TEXT NOT NULL UNIQUE,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(owner,date_local),
 CHECK((kind='rest' AND start_at IS NULL AND end_at IS NULL) OR
 (kind!='rest' AND start_at IS NOT NULL AND end_at IS NOT NULL AND end_at>start_at))
);
CREATE TRIGGER IF NOT EXISTS work_days_insert AFTER INSERT ON work_days WHEN new.kind!='rest' BEGIN
 INSERT INTO events(id,owner,title,start_at,end_at,category,notes,locked,created_at,updated_at)
 VALUES(new.event_id,new.owner,CASE new.kind WHEN 'opening' THEN 'Travail · Ouverture' WHEN 'closing' THEN 'Travail · Fermeture' WHEN 'swing' THEN 'Travail · Swing' ELSE 'Travail · Type à préciser' END,new.start_at,new.end_at,'work','',0,new.updated_at,new.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS work_days_update AFTER UPDATE ON work_days BEGIN
 UPDATE events SET deleted_at=new.updated_at,updated_at=new.updated_at,revision=revision+1
 WHERE id=new.event_id AND owner=new.owner AND new.kind='rest' AND deleted_at IS NULL AND locked=0;
 INSERT INTO events(id,owner,title,start_at,end_at,category,notes,locked,created_at,updated_at)
 SELECT new.event_id,new.owner,CASE new.kind WHEN 'opening' THEN 'Travail · Ouverture' WHEN 'closing' THEN 'Travail · Fermeture' WHEN 'swing' THEN 'Travail · Swing' ELSE 'Travail · Type à préciser' END,new.start_at,new.end_at,'work','',0,new.updated_at,new.updated_at WHERE new.kind!='rest'
 ON CONFLICT(id) DO UPDATE SET title=excluded.title,start_at=excluded.start_at,end_at=excluded.end_at,category='work',deleted_at=NULL,updated_at=excluded.updated_at,revision=events.revision+1 WHERE events.owner=new.owner AND events.locked=0;
END;
CREATE TABLE IF NOT EXISTS work_preferences (
 owner TEXT PRIMARY KEY NOT NULL,
 display_name TEXT NOT NULL CHECK(length(display_name)<=100),
 open_before TEXT NOT NULL DEFAULT '', close_after TEXT NOT NULL DEFAULT '',
 commute_minutes INTEGER NOT NULL DEFAULT 0 CHECK(commute_minutes BETWEEN 0 AND 240)
);
UPDATE app_meta SET value='3' WHERE key='schema_version' AND value='2';
