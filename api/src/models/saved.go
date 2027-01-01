package models

import "github.com/google/uuid"

// SavedCourse is a course a member saved for later. A member has at most one
// live row per course. Removing it, or starting the course, soft-deletes the
// row.
type SavedCourse struct {
	BaseModel
	UserId   uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_saved_courses_user_course,where:deleted_at IS NULL"`
	User     User      `gorm:"constraint:OnDelete:CASCADE"`
	CourseId uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_saved_courses_user_course;index"`
	Course   Course    `gorm:"constraint:OnDelete:CASCADE"`
}
