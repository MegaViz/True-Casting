-- Custom staff roles can no longer hold the "team" section (it granted team.manage, which lets a
-- member create Super Admins). The permission is ignored at runtime; this removes the stale value.
UPDATE staff_roles SET sections = array_remove(sections, 'team') WHERE NOT is_system AND 'team' = ANY (sections);
