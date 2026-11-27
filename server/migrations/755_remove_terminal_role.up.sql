-- Fork: retire the terminal-only member role and the web terminal's usage
-- table. Members holding the role are removed with the same cleanup the app's
-- member removal (handler.revokeMember) runs for a member without runtimes.
-- A terminal member that owns or is shared a runtime needs the app's runtime
-- revocation, so the migration refuses rather than leave it half-revoked:
-- remove that member from Settings first, then rerun.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM member m
        JOIN agent_runtime r ON r.workspace_id = m.workspace_id
            AND (r.owner_id = m.user_id OR m.user_id = ANY(r.shared_with))
        WHERE m.role = 'terminal'
    ) THEN
        RAISE EXCEPTION 'a terminal-role member owns or is shared a runtime; remove that member from workspace settings before migrating';
    END IF;
END $$;

CREATE TEMP TABLE retired_terminal_member ON COMMIT DROP AS
SELECT id, workspace_id, user_id FROM member WHERE role = 'terminal';

UPDATE app_action_request r
SET status = 'cancelled', updated_at = now()
FROM retired_terminal_member t
WHERE r.workspace_id = t.workspace_id AND r.approver_user_id = t.user_id
  AND r.status = 'pending';

DELETE FROM channel_user_binding b
USING retired_terminal_member t
WHERE b.workspace_id = t.workspace_id AND b.multica_user_id = t.user_id;

DELETE FROM agent_invocation_target ait
USING agent a, retired_terminal_member t
WHERE ait.agent_id = a.id AND a.workspace_id = t.workspace_id
  AND ait.target_type = 'member' AND ait.target_id = t.user_id;

DELETE FROM quick_action q
USING retired_terminal_member t
WHERE q.workspace_id = t.workspace_id AND q.created_by_id = t.user_id
  AND q.visibility = 'private';

DELETE FROM pinned_item p
USING issue_view v, retired_terminal_member t
WHERE p.item_type = 'view' AND p.workspace_id = t.workspace_id AND p.item_id = v.id
  AND v.workspace_id = t.workspace_id AND v.owner_id = t.user_id
  AND v.visibility = 'private';

DELETE FROM issue_view v
USING retired_terminal_member t
WHERE v.workspace_id = t.workspace_id AND v.owner_id = t.user_id
  AND v.visibility = 'private';

DELETE FROM issue_view_preference p
USING retired_terminal_member t
WHERE p.workspace_id = t.workspace_id AND p.user_id = t.user_id;

DELETE FROM issue_subscriber s
USING issue i, retired_terminal_member t
WHERE s.issue_id = i.id AND i.workspace_id = t.workspace_id
  AND s.user_type = 'member' AND s.user_id = t.user_id;

DELETE FROM autopilot_subscriber s
USING autopilot a, retired_terminal_member t
WHERE s.autopilot_id = a.id AND a.workspace_id = t.workspace_id
  AND s.user_type = 'member' AND s.user_id = t.user_id;

DELETE FROM autopilot_collaborator c
USING autopilot a, retired_terminal_member t
WHERE c.autopilot_id = a.id AND a.workspace_id = t.workspace_id
  AND c.user_type = 'member' AND c.user_id = t.user_id;

DELETE FROM project_member pm
USING retired_terminal_member t
WHERE pm.workspace_id = t.workspace_id AND pm.user_id = t.user_id;

DELETE FROM project_subscriber ps
USING retired_terminal_member t
WHERE ps.workspace_id = t.workspace_id AND ps.user_id = t.user_id;

DELETE FROM member m
USING retired_terminal_member t
WHERE m.id = t.id;

DELETE FROM workspace_invitation WHERE role = 'terminal';

-- Same role whitelists as 699.
ALTER TABLE member
    DROP CONSTRAINT IF EXISTS member_role_check,
    ADD CONSTRAINT member_role_check
    CHECK (role IN ('owner', 'admin', 'member', 'guest')) NOT VALID;

ALTER TABLE workspace_invitation
    DROP CONSTRAINT IF EXISTS workspace_invitation_role_check,
    ADD CONSTRAINT workspace_invitation_role_check
    CHECK (role IN ('admin', 'member', 'guest')) NOT VALID;

DROP TABLE IF EXISTS terminal_session_usage;
