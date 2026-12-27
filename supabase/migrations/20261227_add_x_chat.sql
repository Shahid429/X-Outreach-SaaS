-- X Chat (encrypted messages): what X said about how a lead can be reached when
-- it was imported. Only a starting point for sending - if it's out of date, X
-- refuses the message and the sender switches channel.
-- NULL means X wasn't asked (X Chat was off, or the lead predates this column).
ALTER TABLE leads ADD COLUMN IF NOT EXISTS chat_type text
  CHECK (chat_type IN ('encrypted', 'unencrypted', 'none'));
