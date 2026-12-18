-- One Strava activity belongs to one planned session.
CREATE UNIQUE INDEX IF NOT EXISTS strava_links_activity_idx ON strava_links (activity_id);
