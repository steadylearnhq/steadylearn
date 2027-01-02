package controllers

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"steadylearn-api/src/services"
)

// SaveCourse handles saving a course for later
// @Summary Save a course for later
// @Description Save a course in the catalog for later, whether or not it is free: saving needs no subscription. Idempotent. Enrolling in the course takes it off the list; a 409 means the caller is already enrolled in it.
// @Tags saved
// @Produce json
// @Security BearerAuth
// @Param id path string true "Course slug" example(replication-consensus)
// @Success 204
// @Failure 401 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Failure 409 {object} map[string]string
// @Failure 500 {object} map[string]string
// @Router /v1/courses/{id}/saved [put]
func SaveCourse(c *gin.Context) {
	userId := c.MustGet("user_id").(uuid.UUID)
	slug := c.Param("id")

	err := services.SaveCourse(c.Request.Context(), userId, slug)
	switch {
	case errors.Is(err, services.ErrCourseNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": "Course not found"})
	case errors.Is(err, services.ErrAlreadyStarted):
		c.JSON(http.StatusConflict, gin.H{"error": "Course already started"})
	case err != nil:
		slog.ErrorContext(c.Request.Context(), "SaveCourse failed", "user_id", userId, "course", slug, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save the course"})
	default:
		c.Status(http.StatusNoContent)
	}
}

// UnsaveCourse handles removing a course from the saved ones
// @Summary Remove a saved course
// @Description Take a course in the catalog off the caller's saved ones. Idempotent.
// @Tags saved
// @Produce json
// @Security BearerAuth
// @Param id path string true "Course slug" example(replication-consensus)
// @Success 204
// @Failure 401 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Failure 500 {object} map[string]string
// @Router /v1/courses/{id}/saved [delete]
func UnsaveCourse(c *gin.Context) {
	userId := c.MustGet("user_id").(uuid.UUID)
	slug := c.Param("id")

	err := services.UnsaveCourse(c.Request.Context(), userId, slug)
	switch {
	case errors.Is(err, services.ErrCourseNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": "Course not found"})
	case err != nil:
		slog.ErrorContext(c.Request.Context(), "UnsaveCourse failed", "user_id", userId, "course", slug, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to remove the saved course"})
	default:
		c.Status(http.StatusNoContent)
	}
}
