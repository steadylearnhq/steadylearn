package main

import (
	"fmt"
	"io"
	"os"

	"ariga.io/atlas-provider-gorm/gormschema"

	"steadylearn-api/src/models"
)

func main() {
	stmts, err := gormschema.New("postgres").Load(
		&models.User{},
		&models.Domain{},
		&models.Course{},
		&models.CourseBreakIt{},
		&models.CourseRequirement{},
		&models.CourseOutcome{},
		&models.CoursePrerequisite{},
		&models.CourseModule{},
		&models.Lesson{},
		&models.LessonStage{},
		&models.Enrollment{},
		&models.LessonCompletion{},
		&models.CourseFeedback{},
		&models.SavedCourse{},
		&models.Subscription{},
		&models.CreemWebhookEvent{},
	)
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to load gorm schema: %v\n", err)
		os.Exit(1)
	}
	if _, err := io.WriteString(os.Stdout, stmts); err != nil {
		fmt.Fprintf(os.Stderr, "failed to write schema: %v\n", err)
		os.Exit(1)
	}
}
