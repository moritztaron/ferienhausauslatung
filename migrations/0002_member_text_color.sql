-- Schriftfarbe pro Person für die Belegungsbalken. NULL = automatisch (gut lesbar zur Personenfarbe).
ALTER TABLE members ADD COLUMN text_color TEXT;
