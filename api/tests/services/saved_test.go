package services_test

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"steadylearn-api/src/core"
	"steadylearn-api/src/models"
	"steadylearn-api/src/services"
)

// savedRows counts the learner's saved rows for the course: the live ones, and
// all of them, removed ones included.
func savedRows(t *testing.T, userId uuid.UUID, course models.Course) (live, all int) {
	t.Helper()
	require.NoError(t, core.DB.Raw(`
SELECT count(*) FILTER (WHERE deleted_at IS NULL), count(*)
FROM saved_courses WHERE user_id = ? AND course_id = ?`, userId, course.Id).Row().Scan(&live, &all))
	return live, all
}

func assertSaved(t *testing.T, want bool, userId uuid.UUID, course models.Course, msg string) {
	t.Helper()
	live, _ := savedRows(t, userId, course)
	if want {
		assert.Equal(t, 1, live, msg)
	} else {
		assert.Zero(t, live, msg)
	}
}

func TestSaveAndUnsaveCourse(t *testing.T) {
	useEmptyCatalog(t)
	ctx := context.Background()
	course := addSyllabusCourse(t, addDomain(t, "dist", 1), "course")
	userId := uuid.New()

	// The learner has no local row yet.
	_, err := services.GetUserById(ctx, userId)
	require.ErrorIs(t, err, services.ErrUserNotFound)

	steps := []struct {
		name      string
		change    func(context.Context, uuid.UUID, string) error
		live, all int
	}{
		{"remove before saving, a no-op", services.UnsaveCourse, 0, 0},
		{"save", services.SaveCourse, 1, 1},
		{"save again, a no-op", services.SaveCourse, 1, 1},
		{"remove", services.UnsaveCourse, 0, 1},
		{"remove again, a no-op", services.UnsaveCourse, 0, 1},
		{"save after removing", services.SaveCourse, 1, 2},
	}
	for _, step := range steps {
		require.NoError(t, step.change(ctx, userId, "course"), step.name)
		live, all := savedRows(t, userId, course)
		assert.Equal(t, step.live, live, step.name)
		assert.Equal(t, step.all, all, step.name)
	}

	_, err = services.GetUserById(ctx, userId)
	require.NoError(t, err, "saving sets up the user")
}

func TestSavePaidCourse(t *testing.T) {
	useEmptyCatalog(t)
	ctx := context.Background()
	course := addPaidCourse(t, addDomain(t, "dist", 1), "paid")
	userId := uuid.New()

	require.NoError(t, services.SaveCourse(ctx, userId, "paid"))
	assertSaved(t, true, userId, course, "saving needs no subscription")

	_, _, err := services.Enroll(ctx, userId, "paid")
	require.ErrorIs(t, err, services.ErrSubscriptionRequired)
	assertSaved(t, true, userId, course, "a refused enrollment leaves it saved")
}

func TestSaveOutsideTheCatalog(t *testing.T) {
	useEmptyCatalog(t)
	dist := addDomain(t, "dist", 1)
	addCourse(t, dist, models.Course{Slug: "draft"})
	future := time.Now().Add(24 * time.Hour)
	addCourse(t, dist, models.Course{Slug: "scheduled", PublishedAt: &future})

	for _, slug := range []string{"draft", "scheduled", "missing"} {
		t.Run(slug, func(t *testing.T) {
			assert.ErrorIs(t, services.SaveCourse(context.Background(), uuid.New(), slug), services.ErrCourseNotFound)
			assert.ErrorIs(t, services.UnsaveCourse(context.Background(), uuid.New(), slug), services.ErrCourseNotFound)
		})
	}
}

func TestStartingACourseRemovesItFromSaved(t *testing.T) {
	useEmptyCatalog(t)
	ctx := context.Background()
	course := addSyllabusCourse(t, addDomain(t, "dist", 1), "course")
	userId := uuid.New()

	require.NoError(t, services.SaveCourse(ctx, userId, "course"))
	_, _, err := services.Enroll(ctx, userId, "course")
	require.NoError(t, err)
	assertSaved(t, false, userId, course, "enrolling removes it")

	require.ErrorIs(t, services.SaveCourse(ctx, userId, "course"), services.ErrAlreadyStarted)
	assertSaved(t, false, userId, course, "a started course is not saved")

	// What a save that raced with enrolling leaves behind.
	require.NoError(t, core.DB.Omit("User", "Course").
		Create(&models.SavedCourse{BaseModel: base(), UserId: userId, CourseId: course.Id}).Error)
	require.NoError(t, services.Unenroll(ctx, userId, "course"))
	assertSaved(t, false, userId, course, "unenrolling doesn't bring it back")

	require.NoError(t, services.SaveCourse(ctx, userId, "course"))
	assertSaved(t, true, userId, course, "a course no longer taken can be saved")
}

func TestSavedCoursesAreTheMembersOwn(t *testing.T) {
	useEmptyCatalog(t)
	ctx := context.Background()
	dist := addDomain(t, "dist", 1)
	course := addSyllabusCourse(t, dist, "course")
	other := addSyllabusCourse(t, dist, "other")
	userId, otherId := uuid.New(), uuid.New()
	for _, id := range []uuid.UUID{userId, otherId} {
		require.NoError(t, services.SaveCourse(ctx, id, "course"))
		require.NoError(t, services.SaveCourse(ctx, id, "other"))
	}

	require.NoError(t, services.UnsaveCourse(ctx, otherId, "course"))
	assertSaved(t, true, otherId, other, "removing one course leaves the rest saved")

	_, _, err := services.Enroll(ctx, otherId, "other")
	require.NoError(t, err)
	require.NoError(t, services.Unenroll(ctx, otherId, "other"))

	assertSaved(t, false, otherId, course, "the other member removed it")
	assertSaved(t, false, otherId, other, "the other member started it")
	assertSaved(t, true, userId, course, "the member's own save stays")
	assertSaved(t, true, userId, other, "the member's own save stays")
}
