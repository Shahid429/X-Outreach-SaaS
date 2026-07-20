-- Remove the reply-tracking feature: the conversations table was only ever
-- written to on outbound sends (never on inbound replies), so "has_reply" in
-- the UI never reflected an actual reply. Dropping it as part of removing the
-- unimplemented reply-tracking feature entirely.
DROP TABLE IF EXISTS conversations;
