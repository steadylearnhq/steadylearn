-- Create "saved_courses" table
CREATE TABLE "saved_courses" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" timestamptz NULL,
  "user_id" uuid NOT NULL,
  "course_id" uuid NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "fk_saved_courses_course" FOREIGN KEY ("course_id") REFERENCES "courses" ("id") ON UPDATE NO ACTION ON DELETE CASCADE,
  CONSTRAINT "fk_saved_courses_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON UPDATE NO ACTION ON DELETE CASCADE
);
-- Create index "idx_saved_courses_course_id" to table: "saved_courses"
CREATE INDEX "idx_saved_courses_course_id" ON "saved_courses" ("course_id");
-- Create index "idx_saved_courses_user_course" to table: "saved_courses"
CREATE UNIQUE INDEX "idx_saved_courses_user_course" ON "saved_courses" ("user_id", "course_id") WHERE (deleted_at IS NULL);
