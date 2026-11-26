-- Remove DEFAULT 'Central' from bacentas.center_name so bacentas are independent by default
-- They only become a Center when explicitly combined together by leadership.
ALTER TABLE bacentas ALTER COLUMN center_name DROP DEFAULT;

-- Clear any dummy 'Central' placeholders so existing bacentas start as standalone bacentas
UPDATE bacentas SET center_name = NULL WHERE center_name = 'Central';

