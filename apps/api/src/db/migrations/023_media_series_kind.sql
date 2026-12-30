ALTER TABLE media_items
  DROP CONSTRAINT IF EXISTS media_items_kind_check;

ALTER TABLE media_items
  ADD CONSTRAINT media_items_kind_check CHECK (kind IN ('movie', 'series', 'game'));
