package services

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"steadylearn-api/src/core"
	"steadylearn-api/src/models"
)

// ErrAlreadyStarted is a course saved for later by a member already enrolled
// in it.
var ErrAlreadyStarted = errors.New("course already started")

// SaveCourse saves a course in the catalog for later. Saving it again is a
// no-op. Any member may save a course that is not free: only taking it needs a
// subscription. Like Enroll, it creates the member's local row if it is
// missing.
func SaveCourse(ctx context.Context, userId uuid.UUID, slug string) error {
	return core.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		course, err := findCatalogCourse(tx, slug)
		if err != nil {
			return err
		}

		_, err = liveEnrollment(tx, userId, course.Id)
		if err == nil {
			return ErrAlreadyStarted
		}
		if !errors.Is(err, ErrNotEnrolled) {
			return err
		}

		if err := ensureUser(tx, userId); err != nil {
			return err
		}

		saved := models.SavedCourse{BaseModel: models.BaseModel{Id: uuid.New()}, UserId: userId, CourseId: course.Id}
		if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Omit(clause.Associations).Create(&saved).Error; err != nil {
			return fmt.Errorf("failed to save course: %w", err)
		}
		return nil
	})
}

// UnsaveCourse removes a course in the catalog from the ones the member saved.
// Removing one they had not saved is a no-op.
func UnsaveCourse(ctx context.Context, userId uuid.UUID, slug string) error {
	db := core.DB.WithContext(ctx)

	course, err := findCatalogCourse(db, slug)
	if err != nil {
		return err
	}
	return removeSaved(db, userId, course.Id)
}

// removeSaved soft-deletes the member's saved row for the course, if any.
func removeSaved(db *gorm.DB, userId uuid.UUID, courseId uuid.UUID) error {
	err := db.Exec(`UPDATE saved_courses SET deleted_at = now() WHERE user_id = ? AND course_id = ? AND deleted_at IS NULL`,
		userId, courseId).Error
	if err != nil {
		return fmt.Errorf("failed to remove saved course: %w", err)
	}
	return nil
}

// getSavedCourses is the slugs of the courses in the catalog the member saved
// for later, most recently saved first. A save that raced with enrolling can
// leave a live row on a started course, so those are left out. With none it is
// an empty list, not nil, which would drop the field from the response.
func getSavedCourses(ctx context.Context, userId uuid.UUID) ([]string, error) {
	slugs := []string{}
	err := core.DB.WithContext(ctx).Raw(`
SELECT c.slug
FROM saved_courses s
JOIN courses c ON c.id = s.course_id AND c.deleted_at IS NULL AND c.published_at <= @now
JOIN domains d ON d.id = c.domain_id AND d.deleted_at IS NULL
WHERE s.user_id = @user AND s.deleted_at IS NULL AND NOT EXISTS (
	SELECT 1 FROM enrollments e
	WHERE e.user_id = s.user_id AND e.course_id = s.course_id AND e.deleted_at IS NULL
)
ORDER BY s.created_at DESC, c.slug`,
		map[string]any{"user": userId, "now": time.Now()}).Scan(&slugs).Error
	if err != nil {
		return nil, fmt.Errorf("failed to list saved courses: %w", err)
	}
	return slugs, nil
}
