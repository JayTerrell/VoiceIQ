CREATE OR REPLACE FUNCTION voice_iq_plan_slot_series_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE plan_user uuid; series_user uuid; part_user uuid; part_series uuid; part_idx int; part_angle uuid; source_angle uuid;
BEGIN
 IF NEW.series_id IS NULL AND NEW.part_id IS NULL THEN RETURN NEW; END IF;
 SELECT user_id INTO plan_user FROM voice_iq_plans WHERE id=NEW.plan_id;
 SELECT user_id,source_angle_id INTO series_user,source_angle FROM voice_iq_series WHERE id=NEW.series_id;
 SELECT p.user_id,p.series_id,p.part_index,p.angle_id INTO part_user,part_series,part_idx,part_angle FROM voice_iq_series_parts AS p WHERE p.id=NEW.part_id;
 IF plan_user IS DISTINCT FROM NEW.user_id OR series_user IS DISTINCT FROM NEW.user_id OR part_user IS DISTINCT FROM NEW.user_id OR part_series IS DISTINCT FROM NEW.series_id OR part_idx IS DISTINCT FROM NEW.part_index OR NEW.angle_id IS DISTINCT FROM COALESCE(part_angle,source_angle) THEN RAISE EXCEPTION 'plan slot series relationship mismatch'; END IF;
 RETURN NEW;
END $$;