ALTER TABLE public.course_weeks
  ALTER COLUMN is_active SET DEFAULT true;

UPDATE public.course_weeks
SET is_active = true
WHERE NOT is_active;

ALTER TABLE public.assignments
  ADD COLUMN IF NOT EXISTS attachment_key TEXT,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'assignments_attachment_pair_check'
      AND conrelid = 'public.assignments'::regclass
  ) THEN
    ALTER TABLE public.assignments
      ADD CONSTRAINT assignments_attachment_pair_check CHECK (
        (attachment_key IS NULL AND attachment_name IS NULL)
        OR (
          attachment_key IS NOT NULL
          AND attachment_name IS NOT NULL
          AND char_length(btrim(attachment_name)) BETWEEN 1 AND 255
        )
      );
  END IF;
END;
$$;

DROP POLICY IF EXISTS student_course_schedules_teacher_read
  ON public.student_course_schedules;
CREATE POLICY student_course_schedules_teacher_read
  ON public.student_course_schedules
  FOR SELECT TO authenticated
  USING (public.is_course_teacher(course_id));
